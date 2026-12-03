// The install steps, plus the state checks that `check` and `uninstall` share with them.
// Every piece is built under a temp name and renamed into place only when it is complete.
import { copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  exists,
  fetchVerified,
  fileArtifact,
  listFiles,
  pluginArtifact,
  readJsonFile,
  removeTemps,
  renameWithRetry,
  replaceDir,
  sha256File,
  sha256FileOrNull,
  tempPath,
  unpackZip,
  writeFileAtomic,
} from './artifacts.mjs';
import {
  addMcpEntry,
  claudeInstallHints,
  describeEntry,
  entryPointsInto,
  readMcpEntry,
  removeMcpEntry,
  sameEntry,
} from './claude.mjs';
import { NETWORK_HINT, SetupError, findCommand, outputTail, runCommand } from './env.mjs';

export const SKILLS = ['figma-build', 'figma-codegen', 'designmate-system', 'designmate-screens'];
const FIGWRIGHT_SKILLS = ['figma-build', 'figma-codegen'];
const NPM_CI = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'];
const RUNTIME_FILES = ['package.json', 'package-lock.json'];
const REPO_HINT = 'Get the complete Designmate folder, then run setup again.';

const entryFile = (runtimeDir) => join(runtimeDir, 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs');

// Where each installed piece lives.
export function layout(cfg, version) {
  const runtime = join(cfg.home, 'mcp', version);
  const plugin = join(cfg.home, 'figwright-plugin', version);
  return {
    runtime,
    entry: entryFile(runtime),
    plugin,
    manifest: join(plugin, 'manifest.json'),
    record: join(cfg.home, 'install.json'),
  };
}

export const skillDir = (cfg, name) => join(cfg.skillsDir, name);

// Backups of skills Designmate replaced. Outside the skills folder, because Claude Code loads
// every skill folder in it. Uninstall leaves this folder alone.
export const backupRoot = (cfg) => join(dirname(cfg.skillsDir), 'designmate-skill-backups');

export function figmaMissing(cfg) {
  return [
    `Figma desktop was not found at ${cfg.figmaApp}.`,
    'The Figwright plugin runs in the Figma desktop app: https://www.figma.com/downloads/',
  ];
}

function foreignEntryError(cfg, entry) {
  return new SetupError(
    `A different 'figwright' MCP server is already registered in ${cfg.claudeJson}:`,
    describeEntry(entry),
    'Designmate will not replace it on its own. To replace it, run setup again with -Force (setup.ps1) or --force (setup.sh).',
  );
}

// Checks everything install needs, before anything is changed. Returns the commands to run and
// the skill specs (which also proves the repo's skills and themes are there).
export async function preflight(ctx) {
  const { cfg, lock, out, force } = ctx;
  for (const name of RUNTIME_FILES) {
    const file = join(cfg.repoRoot, 'mcp', name);
    if (!(await exists(file))) throw new SetupError(`${file} is missing.`, REPO_HINT);
  }
  const specs = await skillSpecs(cfg, lock);
  out.ok(`Node ${process.versions.node}: ${process.execPath}`);
  const claude = findCommand(cfg.claude);
  if (!claude) {
    throw new SetupError(`Claude Code is needed, but the '${cfg.claude}' command was not found.`, ...claudeInstallHints());
  }
  out.ok(`Claude Code: ${claude}`);
  const npm = findCommand(cfg.npm);
  if (!npm) {
    throw new SetupError(
      `npm is needed, but the '${cfg.npm}' command was not found. npm comes with Node.js.`,
      'Install Node.js from https://nodejs.org/en/download, then run setup again.',
    );
  }
  out.ok(`npm: ${npm}`);
  if (await exists(cfg.figmaApp)) out.ok(`Figma desktop: ${cfg.figmaApp}`);
  else out.warn(...figmaMissing(cfg));
  const entry = await readMcpEntry(cfg.claudeJson);
  if (entry && !force && !entryPointsInto(entry, cfg.home)) throw foreignEntryError(cfg, entry);
  return { claude, npm, specs };
}

// Cleans up after an interrupted run: the temp entries this tool names `.tmp-*`.
export async function removeLeftoverTemps(cfg) {
  for (const dir of [cfg.home, join(cfg.home, 'mcp'), join(cfg.home, 'figwright-plugin')]) await removeTemps(dir);
  await removeTemps(cfg.skillsDir, SKILLS);
}

async function installedVersion(runtimeDir) {
  try {
    const pkg = await readJsonFile(join(runtimeDir, 'node_modules', '@figwright', 'mcp', 'package.json'));
    return pkg && typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null; // an unreadable package.json counts as not installed
  }
}

async function sameFile(a, b) {
  const [left, right] = await Promise.all([sha256FileOrNull(a), sha256FileOrNull(b)]);
  return left !== null && left === right;
}

// Is the MCP server folder complete, with the locked version, installed from the current mcp/?
export async function runtimeState(cfg, version) {
  const { runtime, entry } = layout(cfg, version);
  const installed = await installedVersion(runtime);
  if (!installed || !(await exists(entry))) return { status: 'missing', detail: entry };
  if (installed !== version) {
    return { status: 'wrong', detail: `${runtime} holds @figwright/mcp ${installed}, not ${version}.` };
  }
  for (const name of RUNTIME_FILES) {
    if (!(await sameFile(join(runtime, name), join(cfg.repoRoot, 'mcp', name)))) {
      return { status: 'wrong', detail: `${join(runtime, name)} differs from Designmate's mcp/${name}.` };
    }
  }
  return { status: 'ok', detail: runtime };
}

// Figwright's MCP server: Designmate's mcp/ lock installed with `npm ci` (no install scripts).
export async function installRuntime(ctx, npm) {
  const { cfg, lock, out } = ctx;
  const { version } = lock.figwright;
  const { runtime, entry } = layout(cfg, version);
  if ((await runtimeState(cfg, version)).status === 'ok') {
    out.skip(`Figwright MCP server ${version} is already installed: ${runtime}`);
    return entry;
  }
  const temp = tempPath(runtime);
  try {
    await mkdir(temp, { recursive: true });
    for (const name of RUNTIME_FILES) await copyFile(join(cfg.repoRoot, 'mcp', name), join(temp, name));
    const result = await runCommand(npm, NPM_CI, { cwd: temp });
    if (result.code !== 0) {
      throw new SetupError(
        `npm ci failed (exit code ${result.code}) while installing the Figwright MCP server.`,
        ...outputTail(result),
        NETWORK_HINT,
      );
    }
    const installed = await installedVersion(temp);
    if (installed !== version || !(await exists(entryFile(temp)))) {
      throw new SetupError(`npm installed @figwright/mcp ${installed || '(nothing)'}, but the lock says ${version}.`);
    }
    await replaceDir(temp, runtime);
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  }
  out.done(`Figwright MCP server ${version}: ${runtime}`);
  return entry;
}

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

// A plugin folder is complete when manifest.json parses and the files it names exist.
export async function pluginComplete(dir) {
  let manifest;
  try {
    manifest = await readJsonFile(join(dir, 'manifest.json'));
  } catch {
    return false; // an unreadable manifest counts as incomplete
  }
  if (!manifest || typeof manifest.main !== 'string') return false;
  const ui = manifest.ui || [];
  const files = [manifest.main, ...(typeof ui === 'string' ? [ui] : Object.values(ui))];
  for (const file of files) {
    if (typeof file !== 'string' || !(await isFile(join(dir, file)))) return false;
  }
  return true;
}

// The Figma plugin: the release zip, verified against the lock, unpacked into place.
export async function installPlugin(ctx) {
  const { cfg, lock, out } = ctx;
  const { version } = lock.figwright;
  const { plugin, manifest } = layout(cfg, version);
  if (await pluginComplete(plugin)) {
    out.skip(`Figma plugin ${version} is already in place: ${manifest}`);
    return manifest;
  }
  const zip = tempPath(`${plugin}.zip`);
  try {
    await fetchVerified(pluginArtifact(lock, cfg.offlineDir), zip);
    await unpackZip(zip, plugin, async (dir) => {
      if (!(await pluginComplete(dir))) {
        throw new SetupError('The plugin zip does not hold a complete Figma plugin (manifest.json and the files it names).');
      }
    });
  } finally {
    await rm(zip, { force: true });
  }
  out.done(`Figma plugin ${version}: ${manifest}`);
  return manifest;
}

const sourceFile = async (rel, from) => ({ rel, from, sha256: await sha256File(from) });

// Designmate's own skill from the repo; designmate-system also carries the repo's themes.
async function repoSkillFiles(cfg, name) {
  const dir = join(cfg.repoRoot, 'skills', name);
  if (!(await exists(join(dir, 'SKILL.md')))) throw new SetupError(`${join(dir, 'SKILL.md')} is missing.`, REPO_HINT);
  const files = await Promise.all((await listFiles(dir)).map((rel) => sourceFile(rel, join(dir, ...rel.split('/')))));
  if (name !== 'designmate-system') return files;
  const themesDir = join(cfg.repoRoot, 'themes');
  const listed = await readdir(themesDir).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const themes = listed.filter((file) => file.endsWith('.tokens.json')).sort();
  if (themes.length === 0) throw new SetupError(`No *.tokens.json themes were found in ${themesDir}.`, REPO_HINT);
  const themeFiles = await Promise.all(themes.map((file) => sourceFile(`themes/${file}`, join(themesDir, file))));
  return [...files.filter((file) => !file.rel.startsWith('themes/')), ...themeFiles];
}

// What each skill folder must hold: relative path, expected SHA-256, and where the file comes
// from (`from`: a repo file; `lockPath`: a verified Figwright download).
export async function skillSpecs(cfg, lock) {
  const { entries } = lock.figwright.files;
  const license = entries.find((entry) => entry.path === 'LICENSE');
  const specs = FIGWRIGHT_SKILLS.map((name) => {
    const prefix = `skills/${name}/`;
    const files = entries
      .filter((entry) => entry.path.startsWith(prefix) && entry.path !== `${prefix}LICENSE`)
      .map((entry) => ({ rel: entry.path.slice(prefix.length), sha256: entry.sha256, lockPath: entry.path }));
    // Figwright's MIT licence travels with every copy of its skills.
    files.push({ rel: 'LICENSE', sha256: license.sha256, lockPath: license.path });
    return { name, figwright: true, files };
  });
  for (const name of ['designmate-system', 'designmate-screens']) {
    specs.push({ name, figwright: false, files: await repoSkillFiles(cfg, name) });
  }
  return specs;
}

// Compares an installed skill folder with its spec. Extra files (such as .DS_Store) are ignored.
export async function skillState(cfg, spec) {
  const dir = skillDir(cfg, spec.name);
  if (!(await exists(dir))) return { exists: false, same: false, missing: [], wrong: [] };
  const missing = [];
  const wrong = [];
  for (const file of spec.files) {
    const path = join(dir, ...file.rel.split('/'));
    const actual = await sha256FileOrNull(path);
    if (actual === null) missing.push(path);
    else if (actual !== file.sha256) wrong.push(path);
  }
  return { exists: true, same: missing.length === 0 && wrong.length === 0, missing, wrong };
}

// install.json, or null when it is missing or unreadable (setup then compares files instead).
export async function readInstallRecord(cfg) {
  let record;
  try {
    record = await readJsonFile(join(cfg.home, 'install.json'));
  } catch {
    return null;
  }
  return record && record.schema === 1 && Array.isArray(record.skills) ? record : null;
}

// Every Figwright file in the lock, each verified, in a temp folder the caller removes.
async function fetchFigwrightFiles(cfg, lock) {
  const staging = tempPath(join(cfg.home, 'figwright-files'));
  try {
    for (const entry of lock.figwright.files.entries) {
      await fetchVerified(fileArtifact(lock, entry, cfg.offlineDir), join(staging, ...entry.path.split('/')));
    }
    return staging;
  } catch (error) {
    await rm(staging, { recursive: true, force: true, maxRetries: 3 });
    throw error;
  }
}

function timestamp(date) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
    + `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

// Moves a skill folder to <backups>/<name>-<yyyymmddHHMMSS> and returns that path.
async function backupSkill(cfg, name) {
  const root = backupRoot(cfg);
  const stamp = timestamp(new Date());
  let backup = join(root, `${name}-${stamp}`);
  for (let n = 2; await exists(backup); n += 1) backup = join(root, `${name}-${stamp}-${n}`);
  await mkdir(root, { recursive: true });
  await renameWithRetry(skillDir(cfg, name), backup);
  return backup;
}

// The four skills. Same files: skip. Different and installed by Designmate: replace.
// Different and not Designmate's: move it to the backups folder first.
export async function installSkills(ctx, specs) {
  const { cfg, lock, out } = ctx;
  const record = await readInstallRecord(cfg);
  const recorded = new Set(record ? record.skills : []);
  const states = await Promise.all(specs.map((spec) => skillState(cfg, spec)));
  const needsFigwright = specs.some((spec, index) => spec.figwright && !states[index].same);
  const staging = needsFigwright ? await fetchFigwrightFiles(cfg, lock) : null;
  try {
    for (const [index, spec] of specs.entries()) {
      const dir = skillDir(cfg, spec.name);
      const state = states[index];
      if (state.same) {
        out.skip(`Skill ${spec.name} is up to date: ${dir}`);
        continue;
      }
      const temp = tempPath(dir);
      const ours = recorded.has(spec.name);
      try {
        for (const file of spec.files) {
          const target = join(temp, ...file.rel.split('/'));
          await mkdir(dirname(target), { recursive: true });
          await copyFile(file.from || join(staging, ...file.lockPath.split('/')), target);
        }
        if (state.exists && !ours) {
          const backup = await backupSkill(cfg, spec.name);
          out.warn(`${dir} was different from the copy Designmate installs.`, `Your copy was moved to ${backup}`);
        }
        await replaceDir(temp, dir);
      } finally {
        await rm(temp, { recursive: true, force: true, maxRetries: 3 });
      }
      out.done(`${state.exists && ours ? 'Updated skill' : 'Skill'} ${spec.name}: ${dir}`);
    }
  } finally {
    if (staging) await rm(staging, { recursive: true, force: true, maxRetries: 3 });
  }
}

// The user-scope 'figwright' MCP entry, written only through the claude CLI. Its command is
// ctx.node (see nodeCommand in env.mjs).
export async function registerServer(ctx, claude, entry) {
  const { cfg, out, force, node } = ctx;
  const expected = { command: node, args: [entry] };
  const existing = await readMcpEntry(cfg.claudeJson);
  if (existing && sameEntry(existing, expected)) {
    out.skip("The 'figwright' MCP server is already registered for Claude Code.");
    return;
  }
  // Designmate's own older entry (another version, another Node) is updated without --force.
  const foreign = Boolean(existing) && !entryPointsInto(existing, cfg.home);
  if (foreign && !force) throw foreignEntryError(cfg, existing);
  if (existing) await removeMcpEntry(claude);
  await addMcpEntry(claude, expected.command, expected.args);
  if (!sameEntry(await readMcpEntry(cfg.claudeJson), expected)) {
    throw new SetupError(
      `'claude mcp add' finished, but ${cfg.claudeJson} does not show the new 'figwright' entry.`,
      'Check it with: claude mcp get figwright',
    );
  }
  if (foreign) out.warn(`Replaced the 'figwright' MCP server entry that ran: ${describeEntry(existing)}`);
  const verb = existing && !foreign ? 'Updated' : 'Registered';
  out.done(`${verb} the 'figwright' MCP server for Claude Code (user scope): ${describeEntry(expected)}`);
}

export async function writeInstallRecord(ctx, entry) {
  const { cfg, lock, node } = ctx;
  const record = {
    schema: 1,
    figwright: lock.figwright.version,
    installedAt: new Date().toISOString(),
    node,
    entry,
    skills: [...SKILLS],
  };
  await writeFileAtomic(join(cfg.home, 'install.json'), `${JSON.stringify(record, null, 2)}\n`);
}

export function printNextSteps(out, manifest) {
  out.done(
    'Designmate is installed. Next steps:',
    '1. In Figma desktop, choose Plugins > Development > Import plugin from manifest...',
    `   and pick this file: ${manifest}`,
    '2. Start a new Claude Code session, so it loads the figwright MCP server.',
    '3. Open a Figma file, run Plugins > Development > Figwright, and try this prompt:',
    '   "Build the Designmate design system in my open Figma file with the violet theme."',
  );
}
