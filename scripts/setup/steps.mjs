// The install steps, plus the state checks that `check` and `uninstall` share with them.
// Every piece is built under a temp name and renamed into place only when it is complete.
import { copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  VERSION,
  exists,
  fetchVerified,
  fileArtifact,
  folderDigest,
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
  readProjectEntries,
  removeMcpEntry,
  sameEntry,
} from './claude.mjs';
import { SetupError, findCommand, networkErrorCode, networkHints, outputTail, runCommand } from './env.mjs';

export const SKILLS = ['figma-build', 'figma-codegen', 'designmate-system', 'designmate-screens'];
const FIGWRIGHT_SKILLS = ['figma-build', 'figma-codegen'];
const NPM_CI = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'];
const RUNTIME_FILES = ['package.json', 'package-lock.json'];
const REPO_HINT = 'Get the complete Designmate folder, then run setup again.';
export const FORCE_HINT =
  'Designmate will not replace it on its own. To replace it, run setup again with -Force (setup.ps1) or --force (setup.sh).';

const entryFile = (runtimeDir) => join(runtimeDir, 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs');

// Where each installed piece lives. The MCP server has a folder per version. The Figma plugin has
// one stable folder, replaced in place on upgrade: Figma remembers a plugin by its manifest path,
// so the import stays valid across upgrades.
export function layout(cfg, version) {
  const runtime = join(cfg.home, 'mcp', version);
  const plugin = join(cfg.home, 'figwright-plugin');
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
    FORCE_HINT,
  );
}

// A 'figwright' entry for one project (local scope, or the project's .mcp.json) wins over
// Designmate's user-scope entry in that project. Warn about each one that differs from
// `expected`. Never change them: they are other settings.
export async function warnOtherScopes(cfg, out, expected) {
  for (const { scope, project, file, entry } of await readProjectEntries(cfg.claudeJson)) {
    if (sameEntry(entry, expected)) continue;
    const runs = `In that project it overrides Designmate's server. It runs: ${describeEntry(entry)}`;
    if (scope === 'local') {
      out.warn(
        `A different 'figwright' MCP server is registered for one project (local scope): ${project}`,
        runs,
        'To remove it, run this in that folder: claude mcp remove figwright -s local',
      );
    } else {
      out.warn(
        `A different 'figwright' MCP server is set in ${file} (project scope).`,
        runs,
        "To remove it, delete the 'figwright' entry from that .mcp.json file.",
      );
    }
  }
}

// Checks everything install needs, before anything is changed. Returns the commands to run and
// the skill specs (which also proves the repo's skills and themes are there).
export async function preflight(ctx) {
  const { cfg, lock, out, force, node } = ctx;
  const { version } = lock.figwright;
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
  if (await exists(cfg.figmaApp)) out.ok(`Figma desktop: ${cfg.figmaApp}`);
  else out.warn(...figmaMissing(cfg));
  const entry = await readMcpEntry(cfg.claudeJson);
  if (entry && !force && !entryPointsInto(entry, cfg.home)) throw foreignEntryError(cfg, entry);
  await warnOtherScopes(cfg, out, { command: node, args: [layout(cfg, version).entry] });
  const npm = findCommand(cfg.npm);
  if (!npm) {
    throw new SetupError(
      `npm is needed, but the '${cfg.npm}' command was not found. npm comes with Node.js.`,
      'Install Node.js from https://nodejs.org/en/download, then run setup again.',
    );
  }
  // Last, so this line sits right above the wait for `npm ci`.
  const slow = (await runtimeState(cfg, version)).status === 'ok'
    ? []
    : ['Installing the Figwright MCP server. This can take a minute.'];
  out.ok(`npm: ${npm}`, ...slow);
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
        ...networkHints(networkErrorCode(`${result.stdout}\n${result.stderr}`), { npm: true }),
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

// Is the Figma plugin folder the one the lock names, unchanged since setup put it there? Compares
// it with what install.json (`record`) says was installed: the plugin version, the verified zip's
// SHA-256 and a digest of the unpacked files. Returns { status: 'ok' | 'missing' | 'wrong', lines }.
export async function pluginState(cfg, lock, record) {
  const { version } = lock.figwright;
  const { plugin, manifest } = layout(cfg, version);
  if (!(await exists(manifest))) return { status: 'missing', lines: [`Figma plugin ${version}: ${manifest}`] };
  const saved = record && record.plugin;
  if (!saved || typeof saved !== 'object') {
    return {
      status: 'wrong',
      lines: [`install.json does not record the Figma plugin, so its files cannot be checked: ${plugin}`],
    };
  }
  if (saved.version !== version) {
    return { status: 'wrong', lines: [`The Figma plugin in ${plugin} is ${saved.version}, but the lock says ${version}.`] };
  }
  if (saved.zipSha256 !== lock.figwright.plugin.sha256) {
    return { status: 'wrong', lines: [`The Figma plugin in ${plugin} came from a different zip than the lock names.`] };
  }
  if ((await folderDigest(plugin)) !== saved.digest) {
    return { status: 'wrong', lines: ['Figwright plugin files changed since setup; run setup again.', plugin] };
  }
  return { status: 'ok', lines: [`Figma plugin ${version}: ${manifest}`] };
}

// Version folders from Designmate's first plugin layout, figwright-plugin/<version>/.
async function oldPluginLayout(plugin) {
  try {
    const items = await readdir(plugin, { withFileTypes: true });
    return items.some((item) => item.isDirectory() && VERSION.test(item.name));
  } catch {
    return false;
  }
}

// The Figma plugin: the release zip, verified against the lock, unpacked to a temp folder, checked,
// then put in place of the plugin folder. `record` is install.json from before this run.
// Returns { manifest, digest, moved }: moved is true when the plugin left the first layout's
// version folder, so the Figma import must be done again, once.
export async function installPlugin(ctx, record) {
  const { cfg, lock, out } = ctx;
  const { version } = lock.figwright;
  const { plugin, manifest } = layout(cfg, version);
  if ((await pluginState(cfg, lock, record)).status === 'ok') {
    out.skip(`Figma plugin ${version} is already in place: ${manifest}`);
    return { manifest, digest: record.plugin.digest, moved: false };
  }
  // An install.json without plugin details was written by the first layout's setup. It stays that
  // way until a run succeeds, so a run that stops after the move still warns next time.
  const moved = (await oldPluginLayout(plugin)) || Boolean(record && !record.plugin);
  const zip = tempPath(`${plugin}.zip`);
  let digest = null;
  try {
    await fetchVerified(pluginArtifact(lock, cfg.offlineDir), zip);
    await unpackZip(zip, plugin, async (dir) => {
      if (!(await pluginComplete(dir))) {
        throw new SetupError('The plugin zip does not hold a complete Figma plugin (manifest.json and the files it names).');
      }
      digest = await folderDigest(dir);
    });
  } finally {
    await rm(zip, { force: true });
  }
  out.done(`Figma plugin ${version}: ${manifest}`);
  return { manifest, digest, moved };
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

// install.json. `plugin` records what check compares the plugin folder with.
export async function writeInstallRecord(ctx, entry, pluginDigest) {
  const { cfg, lock, node } = ctx;
  const { version } = lock.figwright;
  const record = {
    schema: 1,
    figwright: version,
    installedAt: new Date().toISOString(),
    node,
    entry,
    plugin: { version, zipSha256: lock.figwright.plugin.sha256, digest: pluginDigest },
    skills: [...SKILLS],
  };
  await writeFileAtomic(join(cfg.home, 'install.json'), `${JSON.stringify(record, null, 2)}\n`);
}

// After a successful install: removes superseded mcp/<version> folders. Best effort: on Windows a
// server that still runs (in an open Claude Code session) holds its files. Every successful run
// tries again, so the warning's advice works.
export async function removeOldRuntimes({ cfg, lock, out }) {
  const root = join(cfg.home, 'mcp');
  let names;
  try {
    names = await readdir(root);
  } catch {
    return; // no mcp folder
  }
  const old = names.filter((name) => VERSION.test(name) && name !== lock.figwright.version).sort();
  for (const name of old) {
    const dir = join(root, name);
    try {
      // No retries: a running server keeps its files, and retries in nested folders add up.
      await rm(dir, { recursive: true, force: true, maxRetries: 0 });
      out.done(`Removed the old Figwright MCP server ${name}: ${dir}`);
    } catch {
      out.warn(`Could not remove the old Figwright MCP server folder: ${dir}`, 'Close Claude Code, then run setup again to remove it.');
    }
  }
}

// What changed for the person at the computer: a plugin that moved must be imported again, once;
// after an upgrade the plugin must be reopened and Claude Code restarted. `before` is install.json
// from before this run.
export function warnAfterUpdate({ lock, out }, before, plugin) {
  const { version } = lock.figwright;
  if (plugin.moved) {
    out.warn(
      `The Figma plugin moved to a folder that stays the same from now on: ${plugin.manifest}`,
      'Import it into Figma again, once, from this path (step 1 below).',
      'Figma may refuse because a plugin with the same ID exists, or list Figwright twice.',
      'If so, remove the old one under Plugins > Manage plugins, then import again.',
    );
  }
  if (before && typeof before.figwright === 'string' && before.figwright !== version) {
    out.warn(
      `Figwright was updated from ${before.figwright} to ${version}.`,
      'In Figma, close the Figwright plugin and open it again, so it loads the new plugin.',
      'Start a new Claude Code session, so it uses the new MCP server.',
    );
  }
}

// How to put a path into the file dialog. macOS hides ~/.designmate, a folder whose name starts
// with a dot, so browsing to it does not work there.
const DIALOG_HINTS = {
  darwin: 'In the file dialog, press Cmd+Shift+G, paste the path and press Enter.',
  win32: 'Paste the path into the File name box and press Enter.',
};

export function printNextSteps(out, manifest, platform = process.platform) {
  const dialog = DIALOG_HINTS[platform];
  out.done(
    'Designmate is installed. Next steps:',
    '1. Once per computer, import the plugin. In Figma desktop, choose',
    '   Plugins > Development > Import plugin from manifest... and pick this file:',
    `   ${manifest}`,
    ...(dialog ? [`   ${dialog}`] : []),
    '2. Start a new Claude Code session, so it loads the figwright MCP server.',
    '3. Open a Figma file, run Plugins > Development > Figwright, and try this prompt:',
    '   "Build the Designmate design system in my open Figma file with the violet theme."',
  );
}
