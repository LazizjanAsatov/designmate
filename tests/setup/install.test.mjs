import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { delimiter, dirname, join } from 'node:path';
import { nodeCommand, nodeHasEnvProxy } from '../../scripts/setup/env.mjs';
import { folderDigest, isAscii, lines, makeSandbox, readdirOrEmpty, SKILLS, VERSION } from './helpers.mjs';

const NPX_ENTRY = { command: 'npx', args: ['-y', '@figwright/mcp@latest'] };
const PROXY_LINE =
  'A proxy is set. Recent Node versions use it only when NODE_USE_ENV_PROXY=1 is set too: set it and run setup again.';
const OLD_NODE_PROXY_LINE =
  `A proxy is set, but Node ${process.versions.node} cannot use it for downloads. Install Node 24 LTS (or 22.21 or later), then run setup again.`;
const NO_PROXY_LINE = 'If your company uses a proxy, ask IT for its address, set HTTPS_PROXY to it, and run setup again.';
const DIALOG_LINE = {
  darwin: 'In the file dialog, press Cmd+Shift+G, paste the path and press Enter.',
  win32: 'Paste the path into the File name box and press Enter.',
}[process.platform];
const noTemps = (dir) => readdirOrEmpty(dir).filter((name) => name.startsWith('.tmp-'));
const isAdd = (call) => call[0] === 'mcp' && call[1] === 'add';
const isRemove = (call) => call[0] === 'mcp' && call[1] === 'remove';

// The registered Node must be this same Node. Compared by real path, because for a Homebrew Node
// setup registers the stable link to it (<prefix>/opt/<formula>/bin/node).
function assertThisNode(command) {
  assert.equal(realpathSync.native(command), realpathSync.native(process.execPath), command);
}

function sandbox(t, options) {
  const sb = makeSandbox(options);
  t.after(() => sb.cleanup());
  return sb;
}

// Serves the sandbox's fake artifacts over local HTTP. The plugin URL redirects first, like
// GitHub release downloads do.
async function serveArtifacts(t, sb, { pluginStatus = 200 } = {}) {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === `/releases/figwright-plugin-v${VERSION}.zip`) {
      if (pluginStatus !== 200) res.writeHead(pluginStatus).end();
      else res.writeHead(302, { location: '/assets/plugin.zip' }).end();
    } else if (pathname === '/assets/plugin.zip') {
      res.end(readFileSync(sb.paths.zip));
    } else if (pathname.startsWith('/raw/')) {
      const file = join(sb.paths.offline, 'files', ...pathname.slice('/raw/'.length).split('/'));
      if (existsSync(file)) res.end(readFileSync(file));
      else res.writeHead(404).end();
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const lock = JSON.parse(readFileSync(sb.paths.lock, 'utf8'));
  lock.figwright.plugin.url = `${base}/releases/figwright-plugin-v${VERSION}.zip`;
  lock.figwright.files.baseUrl = `${base}/raw/`;
  writeFileSync(sb.paths.lock, JSON.stringify(lock, null, 2));
  return lock;
}

test('fresh install', async (t) => {
  const sb = sandbox(t);
  const { code, stdout, stderr } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.equal(stderr, '', 'no warnings or stack traces');
  assert.ok(isAscii(stdout), stdout);

  // One stable folder, with no version in its path, so the Figma import survives upgrades.
  const { manifest } = sb.paths;
  assert.equal(manifest, join(sb.paths.home, 'figwright-plugin', 'manifest.json'));
  assert.ok(existsSync(manifest));
  assert.ok(existsSync(join(sb.paths.plugin, 'dist', 'code.js')));
  assert.ok(!existsSync(join(sb.paths.plugin, VERSION)), 'no version folder');
  for (const name of SKILLS) assert.ok(existsSync(join(sb.paths.skills, name)), name);
  assert.ok(existsSync(join(sb.paths.skills, 'figma-build', 'LICENSE')));
  assert.ok(existsSync(join(sb.paths.skills, 'figma-codegen', 'LICENSE')));
  assert.ok(existsSync(join(sb.paths.skills, 'designmate-system', 'themes', 'violet.tokens.json')));
  assert.ok(existsSync(join(sb.paths.skills, 'designmate-system', 'references', 'variables.md')));
  assert.ok(!existsSync(join(sb.paths.skills, 'designmate-system', 'themes', 'README.md')));

  const add = sb.claudeCalls().at(-1);
  assert.deepEqual(add.slice(0, 6), ['mcp', 'add', '--scope', 'user', 'figwright', '--']);
  assert.deepEqual(add.slice(7), [sb.entry]);
  assertThisNode(add[6]);
  assert.deepEqual(sb.npmCalls().map((call) => call.args), [
    ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
  ]);

  const record = JSON.parse(readFileSync(join(sb.paths.home, 'install.json'), 'utf8'));
  assert.deepEqual([...record.skills].sort(), [...SKILLS].sort());
  assert.equal(record.schema, 1);
  assert.equal(record.figwright, VERSION);
  assert.equal(record.node, add[6], 'install.json names the registered Node');
  assert.equal(record.entry, sb.entry);
  assert.ok(!Number.isNaN(Date.parse(record.installedAt)));
  // What check compares the plugin with: its version, the verified zip and a digest of its files.
  assert.deepEqual(record.plugin, {
    version: VERSION,
    zipSha256: sb.readLock().figwright.plugin.sha256,
    digest: folderDigest(sb.paths.plugin),
  });

  assert.ok(stdout.includes(manifest), stdout);
  if (DIALOG_LINE) {
    const out = lines(stdout).map((line) => line.trim());
    const at = out.indexOf(manifest);
    assert.ok(at > 0, `the manifest path has a line of its own: ${stdout}`);
    assert.equal(out[at + 1], DIALOG_LINE, 'how to paste the path comes right under it');
  }
  assert.doesNotMatch(stdout, /moved|updated from/i, 'a fresh install has nothing to re-import or reopen');
});

test('install twice is idempotent', async (t) => {
  const sb = sandbox(t);
  assert.equal((await sb.run(['install'])).code, 0);
  const second = await sb.run(['install']);
  assert.equal(second.code, 0, second.stdout);
  assert.match(second.stdout, /\[skip\].*figwright/);
  assert.equal(sb.claudeCalls().filter(isAdd).length, 1);
  assert.equal(sb.npmCalls().length, 1, 'the installed MCP server is reused');
  assert.ok(!existsSync(sb.paths.backups), 'no skill was backed up');
});

test('corrupted zip fails cleanly', async (t) => {
  const sb = sandbox(t);
  const good = readFileSync(sb.paths.zip);
  const bad = Buffer.from(good);
  bad[Math.floor(bad.length / 2)] ^= 0xff;
  writeFileSync(sb.paths.zip, bad);

  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 1, stdout);
  assert.match(stdout, /SHA-256 mismatch/);
  assert.ok(!existsSync(sb.paths.plugin));
  assert.deepEqual(noTemps(sb.paths.home), [], 'no partial download or unpacked files left');
  assert.equal(sb.claudeCalls().filter(isAdd).length, 0, 'nothing is registered');

  // A re-run verifies again and succeeds once the file is right.
  writeFileSync(sb.paths.zip, good);
  const rerun = await sb.run(['install']);
  assert.equal(rerun.code, 0, rerun.stdout);
  assert.ok(existsSync(sb.paths.manifest));
});

test('foreign figwright entry refused', async (t) => {
  const sb = sandbox(t);
  sb.writeClaudeJson({ numStartups: 3, mcpServers: { figwright: NPX_ENTRY } });
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 1, stdout);
  assert.match(stdout, /different 'figwright'/);
  assert.equal(sb.claudeCalls().filter((call) => isAdd(call) || isRemove(call)).length, 0);
  assert.deepEqual(sb.readClaudeJson().mcpServers.figwright, NPX_ENTRY);
  assert.ok(!existsSync(sb.paths.home), 'nothing is installed before refusing');
});

test('--force replaces it', async (t) => {
  const sb = sandbox(t);
  sb.writeClaudeJson({ numStartups: 3, mcpServers: { figwright: NPX_ENTRY } });
  const { code, stdout } = await sb.run(['install', '--force']);
  assert.equal(code, 0, stdout);
  const calls = sb.claudeCalls().filter((call) => isAdd(call) || isRemove(call));
  assert.deepEqual(calls.map((call) => call[1]), ['remove', 'add']);
  assert.deepEqual(calls[0], ['mcp', 'remove', 'figwright', '--scope', 'user']);
  const entry = sb.readClaudeJson().mcpServers.figwright;
  assert.deepEqual(entry.args, [sb.entry]);
  assertThisNode(entry.command);
});

test('own older entry is updated without --force', async (t) => {
  const sb = sandbox(t);
  const older = join(sb.paths.home, 'mcp', '0.8.0', 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs');
  sb.writeClaudeJson({ mcpServers: { figwright: { type: 'stdio', command: process.execPath, args: [older], env: {} } } });
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.deepEqual(sb.claudeCalls().map((call) => call[1]), ['remove', 'add']);
  assert.deepEqual(sb.readClaudeJson().mcpServers.figwright.args, [sb.entry]);
});

test('paths with spaces survive', async (t) => {
  const sb = sandbox(t, { folder: 'Some One' });
  assert.ok(sb.paths.home.includes('Some One'));
  assert.ok(sb.env.DESIGNMATE_CLAUDE.includes('Some One'), 'the claude command path has a space too');
  const { code, stdout, stderr } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.equal(stderr, '');

  const add = sb.claudeCalls().find(isAdd);
  assert.ok(add.includes(sb.entry), `entry path is one argument: ${JSON.stringify(add)}`);
  assert.equal(add.at(-1), sb.entry);
  assertThisNode(add.at(-2));
  const entry = sb.readClaudeJson().mcpServers.figwright;
  assert.deepEqual([entry.command, ...entry.args], add.slice(-2));
  assert.ok(existsSync(sb.entry));
});

test('the MCP entry ignores node links on PATH', async (t) => {
  const sb = makeSandbox();
  // A link to this Node's folder, first on PATH, like nvm-windows' C:\Program Files\nodejs or an
  // fnm multishell folder. Such links later lead to another Node or disappear, so setup must not
  // register them. On Windows it is a junction, which needs no admin.
  const linked = join(sb.root, 'linked-node');
  symlinkSync(dirname(process.execPath), linked, 'junction');
  t.after(() => {
    unlinkSync(linked); // the link only, before the sandbox folder is removed
    sb.cleanup();
  });
  const pathKey = Object.keys(sb.env).find((key) => key.toUpperCase() === 'PATH') || 'PATH';
  const env = { [pathKey]: `${linked}${delimiter}${sb.env[pathKey] || ''}` };

  const first = await sb.run(['install'], env);
  assert.equal(first.code, 0, first.stdout);
  const entry = sb.readClaudeJson().mcpServers.figwright;
  assert.deepEqual([entry.command, ...entry.args], [nodeCommand(), sb.entry]);
  assert.equal(JSON.parse(readFileSync(join(sb.paths.home, 'install.json'), 'utf8')).node, nodeCommand());

  // Install and check compare with that same path.
  const second = await sb.run(['install'], env);
  assert.equal(second.code, 0, second.stdout);
  assert.equal(sb.claudeCalls().filter(isAdd).length, 1, 'the entry is not registered again');
  const check = await sb.run(['check'], env);
  assert.equal(check.code, 0, check.stdout);
});

// nodeCommand() with a pretend file system, so the Homebrew rule is tested on any machine.
const CELLAR_NODE = '/opt/homebrew/Cellar/node/24.15.0/bin/node';
const OPT_NODE = '/opt/homebrew/opt/node/bin/node';

test('a Homebrew Node is registered by its stable opt path', () => {
  // Homebrew keeps <prefix>/opt/<formula> pointing at the current version across `brew upgrade`.
  const cases = [
    [CELLAR_NODE, OPT_NODE],
    ['/usr/local/Cellar/node@22/22.12.0/bin/node', '/usr/local/opt/node@22/bin/node'],
    ['/home/linuxbrew/.linuxbrew/Cellar/node/24.15.0_1/bin/node', '/home/linuxbrew/.linuxbrew/opt/node/bin/node'],
  ];
  for (const [execPath, opt] of cases) {
    const realpath = (path) => (path === opt ? execPath : path);
    assert.equal(nodeCommand({ execPath, exists: (path) => path === opt, realpath }), opt, execPath);
  }
});

test('a Homebrew Node keeps its own path unless the opt path exists and leads to it', () => {
  const missing = nodeCommand({ execPath: CELLAR_NODE, exists: () => false, realpath: () => CELLAR_NODE });
  assert.equal(missing, CELLAR_NODE, 'the opt path is missing');
  const newer = '/opt/homebrew/Cellar/node/25.0.0/bin/node';
  const elsewhere = nodeCommand({
    execPath: CELLAR_NODE,
    exists: () => true,
    realpath: (path) => (path === OPT_NODE ? newer : path),
  });
  assert.equal(elsewhere, CELLAR_NODE, 'the opt path leads to another version');
  const unreadable = nodeCommand({
    execPath: CELLAR_NODE,
    exists: () => true,
    realpath: () => {
      throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
    },
  });
  assert.equal(unreadable, CELLAR_NODE, 'the opt path cannot be resolved');
});

test('other Node installs keep their own path', () => {
  // Every lookup would succeed here: only a Homebrew Cellar path is ever swapped.
  for (const execPath of [
    'C:\\Program Files\\nodejs\\node.exe', // the Windows installer, or nvm-windows' link
    'C:\\nvm4w\\nodejs\\node.exe', // nvm-windows' newer link
    'C:\\Users\\me\\AppData\\Local\\nvm\\v22.12.0\\node.exe', // an nvm-windows version folder
    'C:\\Users\\me\\AppData\\Local\\fnm_multishells\\4242_1764000000000\\node.exe', // fnm on Windows
    '/Users/me/.local/state/fnm_multishells/4242_1764000000000/bin/node', // fnm on macOS
    '/Users/me/.nvm/versions/node/v22.12.0/bin/node', // nvm
    '/usr/local/bin/node', // the macOS installer
  ]) {
    assert.equal(nodeCommand({ execPath, exists: () => true, realpath: () => execPath }), execPath, execPath);
  }
});

test('existing different skill is backed up', async (t) => {
  const sb = sandbox(t);
  const mine = join(sb.paths.skills, 'figma-build', 'SKILL.md');
  mkdirSync(dirname(mine), { recursive: true });
  writeFileSync(mine, 'my own figma-build skill\n');

  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  // Outside the skills folder, because Claude Code loads every skill folder in it.
  const backups = readdirOrEmpty(sb.paths.backups);
  assert.equal(backups.length, 1, backups.join(', '));
  assert.match(backups[0], /^figma-build-\d{14}$/);
  const backup = join(sb.paths.backups, backups[0]);
  assert.equal(readFileSync(join(backup, 'SKILL.md'), 'utf8'), 'my own figma-build skill\n');
  assert.deepEqual(readdirSync(sb.paths.skills).filter((name) => name.includes('.backup-')), []);
  assert.match(stdout, /^\[warn\]/m);
  assert.ok(stdout.includes(backup), `the warning names the backup: ${stdout}`);
  assert.equal(
    readFileSync(mine, 'utf8'),
    readFileSync(join(sb.paths.offline, 'files', 'skills', 'figma-build', 'SKILL.md'), 'utf8'),
  );
});

test('missing claude CLI is explained', async (t) => {
  const sb = sandbox(t);
  const { code, stdout } = await sb.run(['install'], {
    DESIGNMATE_CLAUDE: join(sb.root, 'nowhere', 'claude.cmd'),
  });
  assert.equal(code, 1, stdout);
  assert.match(stdout, /Claude Code/);
  assert.match(stdout, /https:\/\/claude\.ai\/install\.(ps1|sh)/);
  assert.ok(!existsSync(sb.paths.home), 'nothing is installed');
});

test('incomplete repo is refused before anything changes', async (t) => {
  const sb = sandbox(t);
  rmSync(join(sb.paths.repo, 'themes'), { recursive: true });
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 1, stdout);
  assert.match(stdout, /^\[error\].*themes/m);
  assert.ok(!existsSync(sb.paths.home), 'nothing is installed');
  assert.deepEqual(sb.npmCalls(), []);
});

test('npm failure is explained', async (t) => {
  const sb = sandbox(t);
  const { code, stdout } = await sb.run(['install'], { FAKE_NPM_FAIL: '1' });
  assert.equal(code, 1, stdout);
  assert.match(stdout, /^\[error\].*npm/m);
  assert.match(stdout, /registry\.npmjs\.org/);
  // npm could not connect (ECONNREFUSED) and no proxy variable is set.
  assert.ok(lines(stdout).some((line) => line.trim() === NO_PROXY_LINE), stdout);
  assert.deepEqual(readdirOrEmpty(join(sb.paths.home, 'mcp')), [], 'no half-installed MCP server');
  assert.equal(sb.claudeCalls().filter(isAdd).length, 0);
});

test('setup says the MCP server install can take a minute, only when it runs npm', async (t) => {
  const sb = sandbox(t);
  const slow = 'Installing the Figwright MCP server. This can take a minute.';
  const first = await sb.run(['install']);
  assert.equal(first.code, 0, first.stdout);
  const out = lines(first.stdout);
  const at = out.findIndex((line) => line.trim() === slow);
  assert.ok(at > 0, first.stdout);
  assert.match(out[at - 1], /^\[ok\] npm: /, 'a detail line under [ok] npm');
  assert.match(out[at + 1], /^\[done\] Figwright MCP server /, 'right before npm ci runs');
  const second = await sb.run(['install']);
  assert.ok(!second.stdout.includes(slow), 'no npm ci, no wait');
});

test('downloads follow redirects and are verified', async (t) => {
  const sb = sandbox(t);
  await serveArtifacts(t, sb);
  const { code, stdout } = await sb.run(['install'], { DESIGNMATE_OFFLINE_DIR: undefined });
  assert.equal(code, 0, stdout);
  assert.ok(existsSync(sb.paths.manifest));
  assert.equal(
    readFileSync(join(sb.paths.skills, 'figma-codegen', 'LICENSE'), 'utf8'),
    readFileSync(join(sb.paths.offline, 'files', 'LICENSE'), 'utf8'),
  );
});

test('download failure is explained', async (t) => {
  const sb = sandbox(t);
  const lock = await serveArtifacts(t, sb, { pluginStatus: 404 });
  const { code, stdout } = await sb.run(['install'], { DESIGNMATE_OFFLINE_DIR: undefined });
  assert.equal(code, 1, stdout);
  assert.ok(stdout.includes(lock.figwright.plugin.url), stdout);
  assert.match(stdout, /ask IT to allow github\.com, \*\.githubusercontent\.com and registry\.npmjs\.org/);
  assert.ok(!stdout.includes(NO_PROXY_LINE), 'the server answered (HTTP 404), so it is not a proxy problem');
  assert.ok(!existsSync(sb.paths.plugin));
  assert.deepEqual(noTemps(sb.paths.home), []);
});

test('download failure with a proxy set explains the proxy line for this Node', async (t) => {
  const sb = sandbox(t);
  // A closed local port: the download fails at once, with no outside network.
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  const lock = JSON.parse(readFileSync(sb.paths.lock, 'utf8'));
  lock.figwright.plugin.url = `http://127.0.0.1:${port}/figwright-plugin-v${VERSION}.zip`;
  writeFileSync(sb.paths.lock, JSON.stringify(lock, null, 2));
  const online = { DESIGNMATE_OFFLINE_DIR: undefined };
  const proxy = `http://127.0.0.1:${port}`;

  const direct = await sb.run(['install'], online);
  assert.equal(direct.code, 1, direct.stdout);
  assert.match(direct.stdout, /ask IT to allow/);
  assert.doesNotMatch(direct.stdout, /NODE_USE_ENV_PROXY/, 'no proxy variable, no proxy line');
  // It could not connect and no proxy is set: a proxy set only in the system settings is likely.
  assert.ok(lines(direct.stdout).some((line) => line.trim() === NO_PROXY_LINE), direct.stdout);

  // Node can use a proxy for downloads only from 24.0 and 22.21 on.
  const expected = nodeHasEnvProxy(process.versions.node) ? PROXY_LINE : OLD_NODE_PROXY_LINE;
  const proxied = await sb.run(['install'], { ...online, HTTPS_PROXY: proxy });
  assert.equal(proxied.code, 1, proxied.stdout);
  const out = lines(proxied.stdout);
  const it = out.findIndex((line) => line.includes('ask IT to allow'));
  assert.ok(it > 0, proxied.stdout);
  assert.equal((out[it + 1] || '').trim(), expected, 'the proxy line comes right after the IT line');
  assert.ok(!proxied.stdout.includes(NO_PROXY_LINE), 'a proxy is set');

  const enabled = await sb.run(['install'], { ...online, HTTPS_PROXY: proxy, NODE_USE_ENV_PROXY: '1' });
  assert.equal(enabled.code, 1, enabled.stdout);
  assert.doesNotMatch(enabled.stdout, /NODE_USE_ENV_PROXY=1 is set too/, 'already set, so no line about setting it');
});

test('node version gate', async () => {
  const { nodeVersionOk } = await import('../../scripts/setup/env.mjs');
  for (const version of ['18.20.4', '20.18.1', '21.7.3', '22.11.0', 'v19.9.0', '', 'banana']) {
    assert.equal(nodeVersionOk(version), false, version);
  }
  for (const version of ['20.19.0', 'v20.19.5', '22.12.0', '23.0.0', '24.15.0', '25.1.0']) {
    assert.equal(nodeVersionOk(version), true, version);
  }
});
