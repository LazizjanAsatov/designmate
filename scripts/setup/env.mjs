// Where things are and how to run them: settings from the DESIGNMATE_* variables, the Node
// version gate, and running other programs the same way on Windows and macOS.
//
// Keep this file free of newer Node syntax and APIs: setup.mjs loads it before the version
// check, so an old Node still gets a clear message instead of a crash.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, realpathSync, statSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NODE_RANGE = '^20.19.0 || >=22.12.0';
export const NETWORK_HINT =
  'If your company network blocks it, ask IT to allow github.com, *.githubusercontent.com and registry.npmjs.org.';
export const PROXY_HINT =
  'A proxy is set. Recent Node versions use it only when NODE_USE_ENV_PROXY=1 is set too: set it and run setup again.';
const NO_PROXY_HINT = 'If your company uses a proxy, ask IT for its address, set HTTPS_PROXY to it, and run setup again.';
const PROXY_VARS = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy'];

// Certificate errors that mean something on the network inspects HTTPS (or blocks it with its own
// page), and errors that mean no connection was made. 'TIMEOUT' stands for a download timeout.
const TLS_CODES = [
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_GET_ISSUER_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_UNTRUSTED',
];
const CONNECT_CODES = [
  'TIMEOUT',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
];

// The repo root is the parent of scripts/, found from this file's own location.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const isWindows = process.platform === 'win32';

// An error with a plain message and optional lines of advice printed under it.
export class SetupError extends Error {
  constructor(message, ...hints) {
    super(message);
    this.name = 'SetupError';
    this.hints = hints;
  }
}

// { major, minor } of a version such as '24.15.0' or 'v22.12.0', or null.
function versionParts(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(version).trim());
  return match ? { major: Number(match[1]), minor: Number(match[2]) } : null;
}

// Figwright's engines range: 20.19+ on 20, never 21, 22.12+ on 22, any 23 or later.
export function nodeVersionOk(version) {
  const parts = versionParts(version);
  if (!parts) return false;
  if (parts.major === 20) return parts.minor >= 19;
  if (parts.major === 22) return parts.minor >= 12;
  return parts.major >= 23;
}

// Can this Node send its own downloads through HTTPS_PROXY (with NODE_USE_ENV_PROXY=1)?
// Node's CLI docs: "Added in: v24.0.0, v22.21.0". npm does not need it.
export function nodeHasEnvProxy(version) {
  const parts = versionParts(version);
  return Boolean(parts) && (parts.major >= 24 || (parts.major === 22 && parts.minor >= 21));
}

// Can this Node trust the certificates installed on the computer (NODE_USE_SYSTEM_CA=1)?
// Node's CLI docs: "Added in: v24.6.0, v22.19.0".
export function nodeHasSystemCa(version) {
  const parts = versionParts(version);
  if (!parts) return false;
  return parts.major >= 25 || (parts.major === 24 && parts.minor >= 6) || (parts.major === 22 && parts.minor >= 19);
}

// Environment variable lookup; names are case-insensitive on Windows. Empty counts as unset.
function getVar(env, name) {
  if (env[name]) return env[name];
  if (!isWindows) return null;
  const key = Object.keys(env).find((candidate) => candidate.toUpperCase() === name.toUpperCase());
  return key && env[key] ? env[key] : null;
}

function inspectionHints(version) {
  const lines = ['Your network probably inspects HTTPS, so Node does not trust the certificate it was shown.'];
  if (nodeHasSystemCa(version)) {
    lines.push(
      'Set NODE_USE_SYSTEM_CA=1, which trusts the certificates installed on this computer,',
      "or set NODE_EXTRA_CA_CERTS to the path of IT's root certificate (a .pem file).",
    );
  } else {
    lines.push(
      "Set NODE_EXTRA_CA_CERTS to the path of IT's root certificate (a .pem file).",
      'Or install Node 24.6 or later (or 22.19 or later) and set NODE_USE_SYSTEM_CA=1,',
      'which trusts the certificates installed on this computer.',
    );
  }
  lines.push('Then run setup again.');
  return lines;
}

// Advice under a failed download. `code` is the error behind it ('TIMEOUT', ECONNREFUSED,
// SELF_SIGNED_CERT_IN_CHAIN, ...), or null, for example for an HTTP error.
// options.npm: the failure was npm's. npm reads the proxy variables itself, on any Node, while
// Node's own fetch uses them only with NODE_USE_ENV_PROXY=1, on Node 24 or 22.21 and later.
export function networkHints(code, options) {
  const opts = options || {};
  const env = opts.env || process.env;
  const version = opts.version || process.versions.node;
  if (TLS_CODES.indexOf(code) >= 0) return inspectionHints(version);
  const hints = [NETWORK_HINT];
  const proxySet = PROXY_VARS.some((name) => getVar(env, name));
  const noConnection = CONNECT_CODES.indexOf(code) >= 0;
  if (!proxySet) {
    if (noConnection) hints.push(NO_PROXY_HINT);
  } else if (!opts.npm && !nodeHasEnvProxy(version)) {
    hints.push(
      `A proxy is set, but Node ${version} cannot use it for downloads. Install Node 24 LTS (or 22.21 or later), then run setup again.`,
    );
  } else if (!opts.npm && !getVar(env, 'NODE_USE_ENV_PROXY')) {
    hints.push(PROXY_HINT);
  }
  return hints;
}

// The first certificate or connection error code named in a program's output, such as npm's
// "npm error code ECONNREFUSED". Null when there is none.
export function networkErrorCode(text) {
  const codes = TLS_CODES.concat(CONNECT_CODES).filter((code) => code !== 'TIMEOUT');
  for (const code of codes) {
    if (new RegExp(`\\b${code}\\b`).test(text)) return code;
  }
  return null;
}

export function resolveEnv(env, homedir) {
  const pathVar = (name, fallback) => resolve(getVar(env, name) || fallback);
  const offlineDir = getVar(env, 'DESIGNMATE_OFFLINE_DIR');
  const claudeConfigDir = getVar(env, 'CLAUDE_CONFIG_DIR');
  const defaultFigma = isWindows
    ? join(getVar(env, 'LOCALAPPDATA') || join(homedir, 'AppData', 'Local'), 'Figma', 'Figma.exe')
    : '/Applications/Figma.app';
  return {
    home: pathVar('DESIGNMATE_HOME', join(homedir, '.designmate')),
    skillsDir: pathVar('DESIGNMATE_SKILLS_DIR', join(homedir, '.claude', 'skills')),
    claude: getVar(env, 'DESIGNMATE_CLAUDE') || 'claude',
    claudeJson: pathVar('DESIGNMATE_CLAUDE_JSON', join(claudeConfigDir || homedir, '.claude.json')),
    npm: getVar(env, 'DESIGNMATE_NPM') || 'npm',
    lockPath: pathVar('DESIGNMATE_LOCK', join(REPO_ROOT, 'designmate.lock.json')),
    offlineDir: offlineDir ? resolve(offlineDir) : null,
    figmaApp: pathVar('DESIGNMATE_FIGMA_APP', defaultFigma),
    repoRoot: REPO_ROOT,
  };
}

// The system bsdtar, which can read zips. Never a `tar` from PATH: on Windows that can be
// Git Bash's GNU tar, which cannot.
export function systemTar() {
  return isWindows ? join(getVar(process.env, 'SystemRoot') || 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';
}

function isRunnable(file) {
  try {
    if (!statSync(file).isFile()) return false;
    if (!isWindows) accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// Finds a command the way a shell does: a path as given, or a search of PATH (with PATHEXT on
// Windows, so `npm` finds npm.cmd). Returns its absolute path, or null.
export function findCommand(command, env = process.env) {
  const extensions = isWindows
    ? (getVar(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD').toLowerCase().split(';').filter(Boolean)
    : [];
  const candidates = (base) => {
    if (!isWindows || extensions.some((ext) => base.toLowerCase().endsWith(ext))) return [base];
    return extensions.map((ext) => base + ext);
  };
  const hasDir = isAbsolute(command) || command.includes('/') || (isWindows && command.includes('\\'));
  const bases = hasDir
    ? [resolve(command)]
    : (getVar(env, 'PATH') || '')
        .split(delimiter)
        .map((dir) => dir.trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean)
        .map((dir) => resolve(dir, command));
  for (const base of bases) {
    for (const file of candidates(base)) if (isRunnable(file)) return file;
  }
  return null;
}

// Homebrew's Node: <prefix>/Cellar/<formula>/<version>/bin/node, a folder `brew upgrade` removes.
const HOMEBREW_NODE = /^(.+)\/Cellar\/([^/]+)\/[^/]+\/bin\/node$/;

// The Node that Claude Code runs the MCP server with: this Node's own path. The one exception is
// Homebrew, whose <prefix>/opt/<formula> link follows `brew upgrade`: its bin/node is used when it
// exists and leads to this same Node. Never `node` from PATH: version switchers (nvm-windows, fnm)
// put links there that later lead to another Node or disappear.
// `exists` and `realpath` can be replaced, so tests can check the Homebrew rule on any machine.
export function nodeCommand({ execPath = process.execPath, exists = existsSync, realpath = realpathSync.native } = {}) {
  const match = HOMEBREW_NODE.exec(execPath);
  if (!match) return execPath;
  const optNode = `${match[1]}/opt/${match[2]}/bin/node`;
  try {
    return exists(optNode) && realpath(optNode) === realpath(execPath) ? optNode : execPath;
  } catch {
    return execPath; // a path that cannot be resolved is not used
  }
}

// One command line for cmd.exe with every part in double quotes. Parts with " or % (or a line
// break) are refused: cmd.exe changes them even inside quotes.
export function windowsCommandLine(parts) {
  return parts
    .map((part) => {
      if (/["%\r\n]/.test(part)) {
        throw new SetupError(
          `Setup cannot pass this safely to ${parts[0]}, because it contains " or %: ${part}`,
          'Use folders whose paths have no " or % characters.',
        );
      }
      // A backslash right before the closing quote would escape it, so double trailing ones.
      return `"${part.replace(/(\\+)$/, '$1$1')}"`;
    })
    .join(' ');
}

// Runs a program and collects its output. stdin is closed, so it can never wait for input.
// On Windows an .exe runs directly; anything else (npm.cmd, claude.cmd) goes through cmd.exe as
// one pre-quoted command line. Passing an args array with shell: true would print a warning
// (DEP0190) and leave the quoting to chance.
export function runCommand(file, args, { cwd } = {}) {
  const options = { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true };
  return new Promise((resolvePromise, reject) => {
    let child;
    try {
      child = isWindows && !/\.exe$/i.test(file)
        ? spawn(windowsCommandLine([file, ...args]), { ...options, shell: true })
        : spawn(file, args, options);
    } catch (error) {
      reject(error instanceof SetupError ? error : new SetupError(`Could not run ${file}: ${error.message}`));
      return;
    }
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', (error) => reject(new SetupError(`Could not run ${file}: ${error.message}`)));
    child.on('close', (code) => {
      resolvePromise({
        code: code === null ? 1 : code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    });
  });
}

// The last lines a failed program printed, to show under an [error] line.
export function outputTail(result, count = 12) {
  const text = result.stderr.trim() ? result.stderr : result.stdout;
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .slice(-count);
}
