// The Claude Code side. Setup reads the 'figwright' entry from .claude.json, but changes it only
// through the `claude` CLI, because that file holds many other settings.
import { stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { readJsonFile } from './artifacts.mjs';
import { SetupError, outputTail, runCommand } from './env.mjs';

export const SERVER = 'figwright';

// The 'figwright' entry ({ command, args }) in an object with an mcpServers list, or null.
function serverIn(data) {
  const entry = data && typeof data === 'object' && data.mcpServers && data.mcpServers[SERVER];
  if (!entry || typeof entry !== 'object') return null;
  return {
    command: typeof entry.command === 'string' ? entry.command : null,
    args: Array.isArray(entry.args) ? entry.args.map(String) : [],
  };
}

// The user-scope 'figwright' entry ({ command, args }), or null when there is none.
export async function readMcpEntry(claudeJsonPath) {
  return serverIn(await readJsonFile(claudeJsonPath));
}

async function isFolder(path) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

// 'figwright' entries that apply to one project only. In that project Claude Code uses them, not
// the user-scope entry: local scope (.claude.json -> projects[<folder>].mcpServers) and project
// scope (<folder>/.mcp.json). Returns [{ scope, project, file?, entry }]. Projects whose folder is
// gone, and files that cannot be read or are not JSON, are skipped without a word.
export async function readProjectEntries(claudeJsonPath) {
  let data;
  try {
    data = await readJsonFile(claudeJsonPath);
  } catch {
    return [];
  }
  const projects = data && data.projects && typeof data.projects === 'object' ? data.projects : {};
  const found = [];
  for (const [key, settings] of Object.entries(projects)) {
    if (!isAbsolute(key) || !(await isFolder(key))) continue;
    const project = resolve(key);
    const local = serverIn(settings);
    if (local) found.push({ scope: 'local', project, entry: local });
    const file = join(project, '.mcp.json');
    let shared = null;
    try {
      shared = serverIn(await readJsonFile(file));
    } catch {
      shared = null; // unreadable, or not JSON
    }
    if (shared) found.push({ scope: 'project', project, file, entry: shared });
  }
  return found;
}

function samePath(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const norm = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path));
  return norm(a) === norm(b);
}

export function sameEntry(entry, expected) {
  return (
    Boolean(entry) &&
    samePath(entry.command, expected.command) &&
    entry.args.length === expected.args.length &&
    entry.args.every((arg, index) => samePath(arg, expected.args[index]))
  );
}

function isInside(path, dir) {
  const rel = relative(resolve(dir), resolve(path));
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

// Designmate's entry runs a file inside DESIGNMATE_HOME. Anything else belongs to someone else.
export function entryPointsInto(entry, dir) {
  return [entry.command, ...entry.args].some((part) => typeof part === 'string' && isAbsolute(part) && isInside(part, dir));
}

export function describeEntry(entry) {
  if (!entry.command) return '(an entry that does not run a command)';
  return [entry.command, ...entry.args].map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(' ');
}

export function claudeInstallHints() {
  return process.platform === 'win32'
    ? ['Install Claude Code with this PowerShell command, then run setup again:', 'irm https://claude.ai/install.ps1 | iex']
    : ['Install Claude Code with this Terminal command, then run setup again:', 'curl -fsSL https://claude.ai/install.sh | bash'];
}

async function runClaude(claude, args) {
  const result = await runCommand(claude, args);
  if (result.code !== 0) {
    throw new SetupError(`'claude ${args.slice(0, 2).join(' ')}' failed (exit code ${result.code}).`, ...outputTail(result));
  }
}

export function addMcpEntry(claude, command, args) {
  return runClaude(claude, ['mcp', 'add', '--scope', 'user', SERVER, '--', command, ...args]);
}

export function removeMcpEntry(claude) {
  return runClaude(claude, ['mcp', 'remove', SERVER, '--scope', 'user']);
}
