// The three commands. Each returns its exit code: 0 success, 1 error, 2 check found problems.
import { readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { exists, loadLock, removePath, removeTemps, sha256FileOrNull } from './artifacts.mjs';
import {
  claudeInstallHints,
  describeEntry,
  entryPointsInto,
  readMcpEntry,
  removeMcpEntry,
  sameEntry,
} from './claude.mjs';
import { SetupError, findCommand, nodeCommand, resolveEnv } from './env.mjs';
import {
  FORCE_HINT,
  SKILLS,
  backupRoot,
  figmaMissing,
  installPlugin,
  installRuntime,
  installSkills,
  layout,
  pluginState,
  preflight,
  printNextSteps,
  readInstallRecord,
  registerServer,
  removeLeftoverTemps,
  removeOldRuntimes,
  runtimeState,
  skillDir,
  skillSpecs,
  skillState,
  warnAfterUpdate,
  warnOtherScopes,
  writeInstallRecord,
} from './steps.mjs';

// What Designmate puts in DESIGNMATE_HOME. Uninstall removes only these.
const HOME_ENTRIES = ['mcp', 'figwright-plugin', 'install.json'];

export async function main(command, { force = false, out }) {
  // node: the Node path for the MCP entry, used alike to register, compare and record it.
  const ctx = { cfg: resolveEnv(process.env, homedir()), node: nodeCommand(), out, force, lock: null };
  if (command === 'install') return install(ctx);
  if (command === 'check') return check(ctx);
  if (command === 'uninstall') return uninstall(ctx);
  throw new SetupError(`Unknown command: ${command}`);
}

async function install(ctx) {
  ctx.lock = await loadLock(ctx.cfg.lockPath);
  // What the last successful run installed, read before anything changes.
  const before = await readInstallRecord(ctx.cfg);
  const { claude, npm, specs } = await preflight(ctx);
  await removeLeftoverTemps(ctx.cfg);
  const entry = await installRuntime(ctx, npm);
  const plugin = await installPlugin(ctx, before);
  await installSkills(ctx, specs);
  // Registered last, so Claude Code never points at a half-installed setup.
  await registerServer(ctx, claude, entry);
  await writeInstallRecord(ctx, entry, plugin.digest);
  await removeOldRuntimes(ctx);
  warnAfterUpdate(ctx, before, plugin);
  printNextSteps(ctx.out, plugin.manifest);
  return 0;
}

// Designmate's entry whose Node is gone, such as after a Node upgrade removed a versioned path.
async function nodeGone(entry, cfg) {
  return entryPointsInto(entry, cfg.home) && Boolean(entry.command) && isAbsolute(entry.command)
    && !(await exists(entry.command));
}

// Reports each piece as [ok], [missing] or [wrong]. Changes nothing. Its [warn] lines are not
// problems: they do not change the exit code.
async function check({ cfg, node, out }) {
  const lock = await loadLock(cfg.lockPath);
  const { version } = lock.figwright;
  const where = layout(cfg, version);
  const record = await readInstallRecord(cfg);
  let problems = 0;
  const missing = (...lines) => {
    problems += 1;
    out.missing(...lines);
  };
  const wrong = (...lines) => {
    problems += 1;
    out.wrong(...lines);
  };

  out.ok(`Node ${process.versions.node}: ${process.execPath}`);
  const claude = findCommand(cfg.claude);
  if (claude) out.ok(`Claude Code: ${claude}`);
  else missing(`Claude Code (the '${cfg.claude}' command).`, ...claudeInstallHints());

  const runtime = await runtimeState(cfg, version);
  if (runtime.status === 'ok') out.ok(`Figwright MCP server ${version}: ${where.runtime}`);
  else if (runtime.status === 'missing') missing(`Figwright MCP server ${version}: ${runtime.detail}`);
  else wrong(`Figwright MCP server: ${runtime.detail}`);

  const plugin = await pluginState(cfg, lock, record);
  if (plugin.status === 'ok') out.ok(...plugin.lines);
  else if (plugin.status === 'missing') missing(...plugin.lines);
  else wrong(...plugin.lines);

  for (const spec of await skillSpecs(cfg, lock)) {
    const dir = skillDir(cfg, spec.name);
    const state = await skillState(cfg, spec);
    if (!state.exists) missing(`Skill ${spec.name}: ${dir}`);
    for (const file of state.missing) missing(file);
    for (const file of state.wrong) wrong(`${file} is not the copy Designmate installs.`);
    if (state.same) out.ok(`Skill ${spec.name}: ${dir}`);
  }

  const expected = { command: node, args: [where.entry] };
  const entry = await readMcpEntry(cfg.claudeJson);
  if (!entry) missing(`The 'figwright' MCP server entry in ${cfg.claudeJson}`);
  else if (sameEntry(entry, expected)) out.ok(`The 'figwright' MCP server entry: ${describeEntry(entry)}`);
  else if (await nodeGone(entry, cfg)) {
    wrong(
      `The 'figwright' MCP server entry runs a Node that no longer exists: ${entry.command}`,
      'Run setup again to register the Node you have now.',
    );
  } else {
    // Setup replaces Designmate's own older entry by itself, but anyone else's only when forced.
    const force = entryPointsInto(entry, cfg.home) ? [] : [FORCE_HINT];
    wrong(`The 'figwright' MCP server entry runs: ${describeEntry(entry)}`, `Setup registers: ${describeEntry(expected)}`, ...force);
  }
  await warnOtherScopes(cfg, out, expected);

  if (!(await exists(where.record))) missing(`Install record: ${where.record}`);
  else if (record) out.ok(`Install record: ${where.record}`);
  else wrong(`Install record is not valid: ${where.record}`);

  if (await exists(cfg.figmaApp)) out.ok(`Figma desktop: ${cfg.figmaApp}`);
  else out.warn(...figmaMissing(cfg));

  if (problems === 0) {
    out.ok('Everything Designmate installs is in place.');
    return 0;
  }
  const many = problems > 1;
  out.warn(`Found ${problems} problem${many ? 's' : ''}. Run setup again to fix ${many ? 'them' : 'it'}.`);
  return 2;
}

// Removes only what Designmate installed. A failed step is reported and the others still run.
async function uninstall(ctx) {
  let failed = false;
  for (const step of [removeServerEntry, removeSkills, removeHome]) {
    try {
      await step(ctx);
    } catch (error) {
      failed = true;
      ctx.out.fail(error);
    }
  }
  if (failed) {
    ctx.out.error('Uninstall did not finish. Fix the problem above, then run it again.');
    return 1;
  }
  ctx.out.done('Designmate is uninstalled.');
  return 0;
}

async function removeServerEntry({ cfg, out }) {
  const entry = await readMcpEntry(cfg.claudeJson);
  if (!entry) {
    out.skip(`There is no 'figwright' MCP server entry in ${cfg.claudeJson}.`);
    return;
  }
  if (!entryPointsInto(entry, cfg.home)) {
    out.skip(`The 'figwright' MCP server entry was not added by Designmate, so it stays: ${describeEntry(entry)}`);
    return;
  }
  const claude = findCommand(cfg.claude);
  if (!claude) {
    throw new SetupError(
      `Claude Code (the '${cfg.claude}' command) was not found, so the 'figwright' MCP server entry stays.`,
      'Remove it later with: claude mcp remove figwright --scope user',
    );
  }
  await removeMcpEntry(claude);
  out.done("Removed the 'figwright' MCP server entry from Claude Code.");
}

// Without install.json, a skill folder counts as Designmate's only when its SKILL.md is exactly
// the one setup installs: the repo copy for designmate-*, the locked file for figma-*.
async function matchesInstalledCopy(ctx, name) {
  const { cfg } = ctx;
  const installed = await sha256FileOrNull(join(skillDir(cfg, name), 'SKILL.md'));
  if (installed === null) return false;
  if (name.startsWith('designmate-')) {
    return installed === (await sha256FileOrNull(join(cfg.repoRoot, 'skills', name, 'SKILL.md')));
  }
  ctx.lock = ctx.lock || (await loadLock(cfg.lockPath));
  const locked = ctx.lock.figwright.files.entries.find((item) => item.path === `skills/${name}/SKILL.md`);
  return installed === locked.sha256;
}

async function removeSkills(ctx) {
  const { cfg, out } = ctx;
  await removeTemps(cfg.skillsDir, SKILLS);
  const record = await readInstallRecord(cfg);
  for (const name of SKILLS) {
    const dir = skillDir(cfg, name);
    if (!(await exists(dir))) {
      out.skip(`Skill ${name} is not installed.`);
    } else if (record && !record.skills.includes(name)) {
      out.skip(`${dir} is not in Designmate's install record, so it stays.`);
    } else if (!record && !(await matchesInstalledCopy(ctx, name))) {
      out.skip(`${dir} does not match the copy Designmate installs, so it stays.`);
    } else {
      await removePath(dir);
      out.done(`Removed skill ${name}: ${dir}`);
    }
  }
  const backups = backupRoot(cfg);
  if (await exists(backups)) out.skip(`Skill backups stay where they are: ${backups}`);
}

async function removeHome({ cfg, out }) {
  if (!(await exists(cfg.home))) {
    out.skip(`${cfg.home} does not exist.`);
    return;
  }
  await removeTemps(cfg.home);
  for (const name of HOME_ENTRIES) await removePath(join(cfg.home, name));
  const left = await readdir(cfg.home);
  if (left.length > 0) {
    out.skip(`${cfg.home} also holds files Designmate did not put there, so it stays: ${left.join(', ')}`);
    return;
  }
  await removePath(cfg.home);
  out.done(`Removed ${cfg.home}`);
}
