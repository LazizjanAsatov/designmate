// Test sandbox for the setup CLI (scripts/setup.mjs).
//
// makeSandbox() builds a fresh folder under the system temp dir with:
//   repo/      a fake repo root: copies of scripts/setup.mjs, scripts/setup/ and the real mcp/,
//              plus tiny fake skills/ and themes/ (the real ones are written by other tasks)
//   offline/   fake Figwright artifacts: a real small plugin zip and a small file per locked path
//   designmate.lock.json  a lock that matches those fake artifacts
//   bin/       a fake `claude` and a fake `npm`
//   user/      where setup installs to
// Every DESIGNMATE_* override points into the sandbox, so tests never touch the real
// ~/.claude, ~/.claude.json or ~/.designmate, never run the real claude or npm, and never
// use the network. Proxy settings are left out too, so no run depends on this machine's network.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VERSION = '0.8.1';
export const SKILLS = ['figma-build', 'figma-codegen', 'designmate-system', 'designmate-screens'];

const isWindows = process.platform === 'win32';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export const lines = (text) => text.split(/\r?\n/).filter((line) => line.length > 0);

// Everything setup prints must be plain ASCII.
export const isAscii = (text) => /^[\x00-\x7f]*$/.test(text);

export function readdirOrEmpty(dir) {
  return existsSync(dir) ? readdirSync(dir) : [];
}

// The plugin digest, worked out here independently of setup: the SHA-256 of the "<path> <sha256>"
// lines of every file (forward slashes, sorted by path, each line ending in a newline), leaving out
// the files Finder and Explorer add to folders a person opens.
export function folderDigest(dir) {
  const files = [];
  const walk = (parts) => {
    for (const item of readdirSync(join(dir, ...parts), { withFileTypes: true })) {
      if (item.isDirectory()) walk([...parts, item.name]);
      else if (item.isFile() && !['.ds_store', 'thumbs.db', 'desktop.ini'].includes(item.name.toLowerCase())) {
        files.push([...parts, item.name].join('/'));
      }
    }
  };
  walk([]);
  const text = files.sort().map((rel) => `${rel} ${sha256(readFileSync(join(dir, ...rel.split('/'))))}\n`).join('');
  return sha256(text);
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const item of readdirSync(from, { withFileTypes: true })) {
    if (item.name === 'node_modules') continue;
    const source = join(from, item.name);
    const target = join(to, item.name);
    if (item.isDirectory()) copyTree(source, target);
    else if (item.isFile()) copyFileSync(source, target);
  }
}

// Same rule as setup: the system bsdtar, which reads and writes zips. Never Git Bash's GNU tar.
function systemTar() {
  return isWindows
    ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : '/usr/bin/tar';
}

function makeZip(sourceDir, zipPath) {
  mkdirSync(dirname(zipPath), { recursive: true });
  const result = spawnSync(
    systemTar(),
    ['-a', '-cf', zipPath, '-C', sourceDir, 'manifest.json', 'dist'],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(`tar could not make ${zipPath}: ${result.stderr || result.error}`);
}

// A command setup can run: a Node script behind a .cmd (Windows) or an executable shell script.
function makeCommand(binDir, name, main) {
  const script = join(binDir, `${name}.mjs`);
  write(script, `(${main.toString()})();\n`);
  if (isWindows) {
    const shim = join(binDir, `${name}.cmd`);
    write(shim, `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`);
    return shim;
  }
  const shim = join(binDir, name);
  write(shim, `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`);
  chmodSync(shim, 0o755);
  return shim;
}

// Fake `claude`: logs its argv as one JSON line and edits the fake .claude.json the way
// `claude mcp add --scope user` and `claude mcp remove --scope user` do.
// FAKE_CLAUDE_FAIL makes `mcp add` fail, so a run can stop after everything but registering.
async function fakeClaude() {
  const { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const { dirname } = await import('node:path');
  const args = process.argv.slice(2);
  appendFileSync(process.env.FAKE_CLAUDE_LOG, `${JSON.stringify(args)}\n`);
  const file = process.env.DESIGNMATE_CLAUDE_JSON;
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
  const save = (data) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2));
  };
  if (args[0] === 'mcp' && args[1] === 'add' && process.env.FAKE_CLAUDE_FAIL) {
    console.error('fake claude: could not add the server');
    process.exit(1);
  } else if (args[0] === 'mcp' && args[1] === 'add') {
    const split = args.indexOf('--');
    const scope = args[args.indexOf('--scope') + 1];
    if (split < 2 || scope !== 'user') {
      console.error('fake claude: unexpected mcp add call');
      process.exit(1);
    }
    const name = args[split - 1];
    const data = load();
    data.mcpServers = data.mcpServers || {};
    if (data.mcpServers[name]) {
      console.error(`MCP server ${name} already exists in user config`);
      process.exit(1);
    }
    data.mcpServers[name] = { type: 'stdio', command: args[split + 1], args: args.slice(split + 2), env: {} };
    save(data);
    console.log(`Added stdio MCP server ${name} to user config`);
  } else if (args[0] === 'mcp' && args[1] === 'remove') {
    const name = args[2];
    const data = load();
    if (!data.mcpServers || !data.mcpServers[name]) {
      console.error(`No MCP server found with name: ${name}`);
      process.exit(1);
    }
    delete data.mcpServers[name];
    save(data);
    console.log(`Removed MCP server ${name} from user config`);
  }
}

// Fake `npm`: logs its argv and cwd; on `ci` it creates the installed @figwright/mcp package.
// FAKE_NPM_FAIL makes it fail like npm does when the registry cannot be reached.
async function fakeNpm() {
  const { appendFileSync, existsSync, mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const args = process.argv.slice(2);
  appendFileSync(process.env.FAKE_NPM_LOG, `${JSON.stringify({ args, cwd: process.cwd() })}\n`);
  if (process.env.FAKE_NPM_FAIL) {
    console.error('npm error code ECONNREFUSED');
    process.exit(1);
  }
  if (args[0] !== 'ci') return;
  if (!existsSync('package.json') || !existsSync('package-lock.json')) {
    console.error('npm error The `npm ci` command can only install with an existing package-lock.json');
    process.exit(1);
  }
  const pkg = join('node_modules', '@figwright', 'mcp');
  mkdirSync(join(pkg, 'dist'), { recursive: true });
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@figwright/mcp', version: '0.8.1' }));
  writeFileSync(join(pkg, 'dist', 'index.mjs'), '// fake Figwright MCP server\n');
}

function makeFakeRepo(repo) {
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  copyFileSync(join(REPO, 'scripts', 'setup.mjs'), join(repo, 'scripts', 'setup.mjs'));
  copyTree(join(REPO, 'scripts', 'setup'), join(repo, 'scripts', 'setup'));
  copyTree(join(REPO, 'mcp'), join(repo, 'mcp'));
  write(join(repo, 'skills', 'designmate-system', 'SKILL.md'), '---\nname: designmate-system\n---\nFake system skill.\n');
  write(join(repo, 'skills', 'designmate-system', 'references', 'variables.md'), 'Fake reference.\n');
  write(join(repo, 'skills', 'designmate-screens', 'SKILL.md'), '---\nname: designmate-screens\n---\nFake screens skill.\n');
  write(join(repo, 'themes', 'neutral.tokens.json'), '{ "color": { "neutral": {} } }\n');
  write(join(repo, 'themes', 'violet.tokens.json'), '{ "color": { "primary": {} } }\n');
  write(join(repo, 'themes', 'README.md'), 'Not a theme file.\n');
}

// Fake Figwright artifacts in an offline folder, laid out as DESIGNMATE_OFFLINE_DIR expects,
// and a lock that matches them. File paths come from the real lock.
function makeArtifacts(base, offline) {
  const realLock = JSON.parse(readFileSync(join(REPO, 'designmate.lock.json'), 'utf8'));
  const commit = 'f'.repeat(40);
  const entries = realLock.figwright.files.entries.map(({ path }) => {
    const content = path === 'LICENSE'
      ? 'MIT License\n\nCopyright (c) 2026-present Fake Figwright\n'
      : `Fake Figwright file: ${path}\n`;
    write(join(offline, 'files', ...path.split('/')), content);
    return { path, bytes: Buffer.byteLength(content), sha256: sha256(content) };
  });

  const pluginSource = join(base, 'plugin-source');
  write(join(pluginSource, 'manifest.json'), '{ "name": "Fake Figwright", "id": "fake", "api": "1.0.0", "main": "dist/code.js" }\n');
  write(join(pluginSource, 'dist', 'code.js'), 'figma.closePlugin();\n');
  const zip = join(offline, `figwright-plugin-v${VERSION}.zip`);
  makeZip(pluginSource, zip);
  const zipBytes = readFileSync(zip);

  const lock = {
    schema: 1,
    figwright: {
      version: VERSION,
      commit,
      plugin: {
        // .invalid never resolves: if setup ignored the offline folder, the test would fail.
        url: `https://example.invalid/figwright/releases/download/v${VERSION}/figwright-plugin-v${VERSION}.zip`,
        bytes: zipBytes.length,
        sha256: sha256(zipBytes),
      },
      files: { baseUrl: `https://example.invalid/figwright/${commit}/`, entries },
    },
  };
  const lockPath = join(base, 'designmate.lock.json');
  write(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  return { zip, lockPath };
}

export function makeSandbox(options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'designmate-test-'));
  try {
    return buildSandbox(root, options);
  } catch (error) {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    throw error;
  }
}

function buildSandbox(root, { folder = 'sandbox' }) {
  const base = join(root, folder);
  const repo = join(base, 'repo');
  const offline = join(base, 'offline');
  const bin = join(base, 'bin');
  const user = join(base, 'user');

  makeFakeRepo(repo);
  const { zip, lockPath } = makeArtifacts(base, offline);
  const claude = makeCommand(bin, 'claude', fakeClaude);
  const npm = makeCommand(bin, 'npm', fakeNpm);
  const figmaApp = join(base, 'Figma', isWindows ? 'Figma.exe' : 'Figma.app');
  write(figmaApp, 'fake Figma desktop\n');

  const home = join(user, '.designmate');
  const paths = {
    repo,
    offline,
    zip,
    lock: lockPath,
    figmaApp,
    home,
    // The plugin's one stable folder, replaced in place on upgrade.
    plugin: join(home, 'figwright-plugin'),
    manifest: join(home, 'figwright-plugin', 'manifest.json'),
    record: join(home, 'install.json'),
    skills: join(user, '.claude', 'skills'),
    backups: join(user, '.claude', 'designmate-skill-backups'),
    claudeJson: join(user, '.claude.json'),
    claudeLog: join(base, 'claude.log'),
    npmLog: join(base, 'npm.log'),
  };

  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!/^(DESIGNMATE_.*|CLAUDE_CONFIG_DIR|HTTPS?_PROXY|NODE_USE_ENV_PROXY)$/.test(key.toUpperCase())) env[key] = value;
  }
  Object.assign(env, {
    DESIGNMATE_HOME: paths.home,
    DESIGNMATE_SKILLS_DIR: paths.skills,
    DESIGNMATE_CLAUDE: claude,
    DESIGNMATE_CLAUDE_JSON: paths.claudeJson,
    DESIGNMATE_NPM: npm,
    DESIGNMATE_LOCK: lockPath,
    DESIGNMATE_OFFLINE_DIR: offline,
    DESIGNMATE_FIGMA_APP: figmaApp,
    FAKE_CLAUDE_LOG: paths.claudeLog,
    FAKE_NPM_LOG: paths.npmLog,
  });

  const readLog = (file) => (existsSync(file) ? lines(readFileSync(file, 'utf8')).map((line) => JSON.parse(line)) : []);

  return {
    root,
    env,
    paths,
    // The MCP entry file setup registers.
    entry: join(paths.home, 'mcp', VERSION, 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs'),
    // Runs `node <repo>/scripts/setup.mjs ...args`. In extraEnv, `undefined` unsets a variable.
    run(args, extraEnv = {}) {
      const childEnv = { ...env, ...extraEnv };
      for (const key of Object.keys(childEnv)) if (childEnv[key] === undefined) delete childEnv[key];
      return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [join(repo, 'scripts', 'setup.mjs'), ...args], {
          cwd: base,
          env: childEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
        child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, stdout, stderr }));
      });
    },
    claudeCalls: () => readLog(paths.claudeLog),
    npmCalls: () => readLog(paths.npmLog),
    readClaudeJson: () => JSON.parse(readFileSync(paths.claudeJson, 'utf8')),
    writeClaudeJson: (data) => write(paths.claudeJson, JSON.stringify(data, null, 2)),
    readRecord: () => JSON.parse(readFileSync(paths.record, 'utf8')),
    writeRecord: (data) => write(paths.record, `${JSON.stringify(data, null, 2)}\n`),
    readLock: () => JSON.parse(readFileSync(lockPath, 'utf8')),
    cleanup: () => rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}
