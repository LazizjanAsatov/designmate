// Figwright's artifacts and the file work around them: the lock, verified downloads (or copies
// from an offline folder), unpacking the plugin zip, and helpers that keep every change atomic:
// build under a temp name next to the target, then rename it into place.
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { SetupError, networkHints, outputTail, runCommand, systemTar } from './env.mjs';

const DOWNLOAD_TIMEOUT_MS = 120_000;
const SHA256 = /^[0-9a-f]{64}$/;
export const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const REQUIRED_FILES = ['LICENSE', 'skills/figma-build/SKILL.md', 'skills/figma-codegen/SKILL.md'];
const RETRY_CODES = ['EPERM', 'EACCES', 'EBUSY'];
// A removal gets 3 tries in all, with these waits between them (1.5 s), on the errors that a short
// wait can fix: Node's own retry codes for rm, plus EACCES.
const REMOVE_WAITS_MS = [500, 1000];
const REMOVE_RETRY_CODES = ['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY', 'EMFILE', 'ENFILE'];
const BUSY_HINT = 'Close programs that may be using it (such as Claude Code or Figma), then run setup again.';
// Files Finder and Explorer add to a folder a person opens. They are not part of what was unpacked.
const FOLDER_SETTINGS_FILES = ['.ds_store', 'thumbs.db', 'desktop.ini'];

export async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// Parsed JSON, or null when the file does not exist. Tolerates a byte order mark and CRLF.
export async function readJsonFile(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new SetupError(`Could not read ${path}: ${error.message}`);
  }
  try {
    return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (error) {
    throw new SetupError(`${path} is not valid JSON: ${error.message}`);
  }
}

export function sha256File(path) {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolvePromise(hash.digest('hex')));
  });
}

// The file's SHA-256, or null when there is no such file.
export async function sha256FileOrNull(path) {
  try {
    return await sha256File(path);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return null;
    throw error;
  }
}

// A lock path ('skills/figma-build/SKILL.md') must stay inside the folder it is copied to.
export function safeRelativePath(path) {
  return (
    typeof path === 'string' &&
    path.length > 0 &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && !/[\\:]/.test(part))
  );
}

function lockProblem(lock) {
  const fw = lock && lock.figwright;
  const artifactOk = (item) => Number.isInteger(item?.bytes) && item.bytes > 0 && SHA256.test(item?.sha256 ?? '');
  if (lock?.schema !== 1) return 'schema must be 1';
  if (!VERSION.test(fw?.version ?? '')) return 'figwright.version is not a version number';
  if (!artifactOk(fw.plugin) || !/^https?:\/\//.test(fw.plugin.url ?? '')) {
    return 'figwright.plugin needs url, bytes and sha256';
  }
  if (typeof fw.files?.baseUrl !== 'string' || !fw.files.baseUrl.endsWith('/')) {
    return 'figwright.files.baseUrl must end with /';
  }
  if (!Array.isArray(fw.files.entries)) return 'figwright.files.entries must be a list';
  for (const entry of fw.files.entries) {
    if (!safeRelativePath(entry?.path) || !artifactOk(entry)) return `bad file entry ${JSON.stringify(entry?.path)}`;
  }
  const paths = fw.files.entries.map((entry) => entry.path);
  const missing = REQUIRED_FILES.find((path) => !paths.includes(path));
  return missing ? `${missing} is not listed` : null;
}

export async function loadLock(path) {
  const lock = await readJsonFile(path);
  if (lock === null) throw new SetupError(`The lock file was not found: ${path}`);
  const problem = lockProblem(lock);
  if (problem) throw new SetupError(`${path} is not a valid Designmate lock file: ${problem}.`);
  return lock;
}

export function fileUrl(baseUrl, path) {
  return baseUrl + path.split('/').map(encodeURIComponent).join('/');
}

// Where to get each artifact. With DESIGNMATE_OFFLINE_DIR set, it is read from there instead.
export function pluginArtifact(lock, offlineDir) {
  const { url, bytes, sha256 } = lock.figwright.plugin;
  const offlinePath = offlineDir ? join(offlineDir, basename(new URL(url).pathname)) : null;
  return { url, bytes, sha256, offlinePath };
}

export function fileArtifact(lock, entry, offlineDir) {
  return {
    url: fileUrl(lock.figwright.files.baseUrl, entry.path),
    bytes: entry.bytes,
    sha256: entry.sha256,
    offlinePath: offlineDir ? join(offlineDir, 'files', ...entry.path.split('/')) : null,
  };
}

// A unique temp name next to `target`, so the final rename stays on the same disk. The pattern
// (`.tmp-<name>-<pid>-<8 hex>`) lets a later run clean up after an interrupted one.
export function tempPath(target) {
  return join(dirname(target), `.tmp-${basename(target)}-${process.pid}-${randomBytes(4).toString('hex')}`);
}

const TEMP_NAME = /^\.tmp-(.+)-\d+-[0-9a-f]{8}$/;

// Removes temp entries left in `dir` by an interrupted run (only those for `names`, if given).
export async function removeTemps(dir, names) {
  let items;
  try {
    items = await readdir(dir);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return;
    throw error;
  }
  for (const item of items) {
    const match = TEMP_NAME.exec(item);
    if (match && (!names || names.includes(match[1]))) await removePath(join(dir, item));
  }
}

// Windows can briefly lock new files (virus scanners, search indexing): retry for a few seconds.
export async function renameWithRetry(from, to) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (process.platform !== 'win32' || !RETRY_CODES.includes(error.code) || attempt >= 10) throw error;
      await sleep(attempt * 100);
    }
  }
}

// Removes a file or a folder tree, and tries the whole removal again after a brief lock (a virus
// scanner, search indexing). Never pass rm's own `maxRetries`: a recursive rm applies it again at
// every folder level, so the tries and the waits multiply with depth. With 5, a file that a running
// Figwright server keeps open 6 levels down in mcp/ meant about 4 hours of waits before uninstall
// gave up. `remove` and `wait` stand in for rm and sleep in tests.
export async function removeWithRetry(path, { remove = rm, wait = sleep } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await remove(path, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!REMOVE_RETRY_CODES.includes(error.code) || attempt >= REMOVE_WAITS_MS.length) throw error;
      await wait(REMOVE_WAITS_MS[attempt]);
    }
  }
}

// removeWithRetry, with setup's advice when something still holds the path.
export async function removePath(path, options) {
  try {
    await removeWithRetry(path, options);
  } catch (error) {
    throw new SetupError(`Could not remove ${path}: ${error.code || error.message}.`, BUSY_HINT);
  }
}

// Puts the finished folder `from` at `to`, replacing whatever is there.
export async function replaceDir(from, to) {
  await removePath(to);
  try {
    await renameWithRetry(from, to);
  } catch (error) {
    // On Windows a folder another program still has open can linger for a moment after removal.
    throw new SetupError(`Could not put the new files in ${to}: ${error.code || error.message}.`, BUSY_HINT);
  }
}

export async function writeFileAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true });
  const temp = tempPath(path);
  try {
    await writeFile(temp, content);
    await renameWithRetry(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

// Every file under `dir`, as sorted '/'-separated paths relative to it.
export async function listFiles(dir) {
  const files = [];
  const walk = async (parts) => {
    for (const item of await readdir(join(dir, ...parts), { withFileTypes: true })) {
      if (item.isDirectory()) await walk([...parts, item.name]);
      else if (item.isFile()) files.push([...parts, item.name].join('/'));
    }
  };
  await walk([]);
  return files.sort();
}

// One SHA-256 for everything in a folder: the SHA-256 of its "<relative/path> <file sha256>" lines,
// with forward slashes, sorted by path, each line ending in a newline. Folder-settings files that
// Finder and Explorer add are left out. Null when the folder does not exist.
export async function folderDigest(dir) {
  let files;
  try {
    files = await listFiles(dir);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
    throw error;
  }
  const hash = createHash('sha256');
  for (const rel of files) {
    if (FOLDER_SETTINGS_FILES.includes(basename(rel).toLowerCase())) continue;
    hash.update(`${rel} ${await sha256File(join(dir, ...rel.split('/')))}\n`);
  }
  return hash.digest('hex');
}

// The code behind a failed fetch: 'TIMEOUT', a system code such as ECONNREFUSED, or a certificate
// code such as UNABLE_TO_GET_ISSUER_CERT_LOCALLY. Null when there is none.
export function fetchErrorCode(error) {
  if (error?.name === 'TimeoutError' || error?.cause?.name === 'TimeoutError') return 'TIMEOUT';
  for (let cause = error?.cause; cause; cause = cause.cause) {
    if (typeof cause.code === 'string') return cause.code;
    const inner = Array.isArray(cause.errors) ? cause.errors.find((item) => typeof item?.code === 'string') : null;
    if (inner) return inner.code;
  }
  return null;
}

function downloadError(url, error) {
  const code = fetchErrorCode(error);
  const reason = code === 'TIMEOUT' ? 'it timed out' : code || error.cause?.message || error.message;
  return new SetupError(`Could not download ${url}: ${reason}.`, ...networkHints(code));
}

// Downloads `url` (following redirects) to `to`, refusing more bytes than the lock expects.
async function download(url, maxBytes, to) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  } catch (error) {
    throw downloadError(url, error);
  }
  if (!response.ok) throw new SetupError(`Could not download ${url}: HTTP ${response.status}.`, ...networkHints(null));
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response.body ?? []) {
      size += chunk.byteLength;
      if (size > maxBytes) {
        throw new SetupError(
          `The download is bigger than the ${maxBytes} bytes in the lock: ${url}`,
          'It was not used. Run setup again to retry.',
        );
      }
      chunks.push(chunk);
    }
  } catch (error) {
    throw error instanceof SetupError ? error : downloadError(url, error);
  }
  await writeFile(to, Buffer.concat(chunks));
}

// Gets one artifact into `dest`: downloaded (or copied from the offline folder) to a temp file,
// checked against the lock's SHA-256, then renamed into place. On any failure the temp file is
// removed and `dest` is left as it was.
export async function fetchVerified({ url, bytes, sha256, offlinePath }, dest) {
  await mkdir(dirname(dest), { recursive: true });
  const temp = tempPath(dest);
  try {
    if (offlinePath) {
      await copyFile(offlinePath, temp).catch((error) => {
        throw new SetupError(`Could not read ${offlinePath} (DESIGNMATE_OFFLINE_DIR): ${error.code || error.message}.`);
      });
    } else {
      await download(url, bytes, temp);
    }
    const actual = await sha256File(temp);
    if (actual !== sha256) {
      const { size } = await stat(temp);
      throw new SetupError(
        `SHA-256 mismatch for ${offlinePath || url}: expected ${sha256} (${bytes} bytes), got ${actual} (${size} bytes).`,
        'The file was not used. Run setup again to retry.',
      );
    }
    await renameWithRetry(temp, dest);
  } finally {
    await rm(temp, { force: true });
  }
}

// Unpacks a zip into a temp folder next to `destDir`, lets `verify(folder)` check the result, then
// renames it into place. On any failure the temp folder is removed and `destDir` is untouched.
// tar runs from the parent folder with short relative names, so user folder names (spaces,
// non-English letters) never reach tar's own argument handling.
export async function unpackZip(zipPath, destDir, verify) {
  const parent = dirname(destDir);
  const temp = tempPath(destDir);
  await mkdir(temp, { recursive: true });
  try {
    const tar = systemTar();
    const result = await runCommand(tar, ['-xf', relative(parent, zipPath), '-C', basename(temp)], { cwd: parent });
    if (result.code !== 0) throw new SetupError(`Could not unpack ${zipPath} with ${tar}.`, ...outputTail(result));
    await verify(temp);
    await replaceDir(temp, destDir);
  } finally {
    await removeWithRetry(temp);
  }
}
