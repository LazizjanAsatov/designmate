// scripts/list-tools.mjs, run only against the fake server in fake-mcp-server.mjs. Never against
// the real Figwright server: that one opens the relay port the Figma plugin connects to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO, isAscii, lines } from './helpers.mjs';
import { fixturePath, listTools } from '../../scripts/list-tools.mjs';

const FAKE_SERVER = join(REPO, 'tests', 'setup', 'fake-mcp-server.mjs');
const FAKE_VERSION = '9.8.7';
// The fake server's two pages, sorted, without the repeated name, one per line.
const EXPECTED = 'alpha_tool\ncreate_frame\nping\nzeta_tool\n';

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'designmate-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}

// The environment for a child process, without this machine's DESIGNMATE_* or FAKE_MCP_* values.
function cleanEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!/^(DESIGNMATE_|FAKE_MCP_)/i.test(key)) env[key] = value;
  }
  return { ...env, ...extra };
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

// A copy of the repo's scripts with a lock for FAKE_VERSION, and the fake server where setup would
// have installed that version. So the CLI runs with its own defaults and writes into the copy.
function makeCliSandbox(t) {
  const dir = tempDir(t);
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'scripts', 'setup'), { recursive: true });
  copyFileSync(join(REPO, 'scripts', 'list-tools.mjs'), join(repo, 'scripts', 'list-tools.mjs'));
  for (const name of readdirSync(join(REPO, 'scripts', 'setup'))) {
    copyFileSync(join(REPO, 'scripts', 'setup', name), join(repo, 'scripts', 'setup', name));
  }
  const lock = JSON.parse(readFileSync(join(REPO, 'designmate.lock.json'), 'utf8'));
  lock.figwright.version = FAKE_VERSION;
  writeFileSync(join(repo, 'designmate.lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  const home = join(dir, 'user', '.designmate');
  const entry = join(home, 'mcp', FAKE_VERSION, 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs');
  mkdirSync(dirname(entry), { recursive: true });
  copyFileSync(FAKE_SERVER, entry);
  const run = (args, extra = {}) =>
    spawnSync(process.execPath, [join(repo, 'scripts', 'list-tools.mjs'), ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: cleanEnv({ DESIGNMATE_HOME: home, ...extra }),
      timeout: 60_000,
    });
  return { dir, home, entry, run, fixture: join(repo, 'tests', 'fixtures', `figwright-tools-${FAKE_VERSION}.txt`) };
}

test('listTools initializes, then pages tools/list by cursor, and returns the names sorted and unique', async (t) => {
  const dir = tempDir(t);
  const log = join(dir, 'messages.log');
  const pidFile = join(dir, 'pid');
  const result = await listTools(FAKE_SERVER, { env: cleanEnv({ FAKE_MCP_LOG: log, FAKE_MCP_PID_FILE: pidFile }) });
  assert.deepEqual(result.names, ['alpha_tool', 'create_frame', 'ping', 'zeta_tool']);
  assert.deepEqual(result.server, { name: 'fake-figwright', version: '9.8.7' });

  const messages = lines(readFileSync(log, 'utf8')).map((line) => JSON.parse(line));
  assert.deepEqual(
    messages.map((message) => message.method),
    ['initialize', 'notifications/initialized', 'tools/list', 'tools/list'],
  );
  assert.ok(messages.every((message) => message.jsonrpc === '2.0'));
  assert.equal(messages[0].params.protocolVersion, '2025-06-18');
  assert.equal(messages[1].id, undefined, 'notifications/initialized is a notification');
  assert.deepEqual(messages[2].params, {});
  assert.deepEqual(messages[3].params, { cursor: 'page-2' });
  assert.equal(isRunning(Number(readFileSync(pidFile, 'utf8'))), false, 'the server was stopped');
});

test('listTools gives up after its timeout with a clear error, and stops the server', async (t) => {
  const dir = tempDir(t);
  const pidFile = join(dir, 'pid');
  await assert.rejects(
    listTools(FAKE_SERVER, { timeoutMs: 1500, env: cleanEnv({ FAKE_MCP_MODE: 'silent', FAKE_MCP_PID_FILE: pidFile }) }),
    (error) => {
      assert.match(error.message, /did not answer within 1\.5 seconds/);
      assert.ok(error.message.includes(FAKE_SERVER), error.message);
      return true;
    },
  );
  assert.ok(existsSync(pidFile), 'the server had started');
  assert.equal(isRunning(Number(readFileSync(pidFile, 'utf8'))), false, 'the server was stopped');
});

test('listTools reports a server that stops early, with the end of what it wrote to stderr', async () => {
  await assert.rejects(
    listTools(FAKE_SERVER, { env: cleanEnv({ FAKE_MCP_MODE: 'crash' }) }),
    /stopped \(exit code 3\)[\s\S]*the relay port is taken/,
  );
});

test('listTools reports an error answer from the server', async () => {
  await assert.rejects(listTools(FAKE_SERVER, { env: cleanEnv({ FAKE_MCP_MODE: 'error' }) }), /tools\/list[\s\S]*fake failure/);
});

test('fixturePath names the tool list after the version', () => {
  assert.equal(fixturePath('1.2.3'), join(REPO, 'tests', 'fixtures', 'figwright-tools-1.2.3.txt'));
});

test('list-tools writes the tool list for the locked version, from the server setup installed', (t) => {
  const sb = makeCliSandbox(t);
  const result = sb.run([]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(sb.fixture, 'utf8'), EXPECTED);
  assert.ok(result.stdout.includes(sb.entry), result.stdout);
  assert.match(result.stdout, /Wrote 4 tool names to tests[\\/]fixtures[\\/]figwright-tools-9\.8\.7\.txt/);
  assert.ok(isAscii(result.stdout + result.stderr));
});

test('list-tools takes another server entry as an argument', (t) => {
  const sb = makeCliSandbox(t);
  rmSync(sb.home, { recursive: true, force: true });
  const other = join(sb.dir, 'other', 'index.mjs');
  mkdirSync(dirname(other), { recursive: true });
  copyFileSync(FAKE_SERVER, other);
  const result = sb.run([join('other', 'index.mjs')]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(sb.fixture, 'utf8'), EXPECTED);
  assert.ok(result.stdout.includes(other), result.stdout);
});

test('list-tools says to run setup first when the locked server is not installed', (t) => {
  const sb = makeCliSandbox(t);
  rmSync(sb.home, { recursive: true, force: true });
  const result = sb.run([]);
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(sb.entry), result.stderr);
  assert.match(result.stderr, /Run setup first/);
  assert.equal(existsSync(sb.fixture), false);
});

test('list-tools keeps the old tool list when the server fails', (t) => {
  const sb = makeCliSandbox(t);
  mkdirSync(dirname(sb.fixture), { recursive: true });
  writeFileSync(sb.fixture, 'old_tool\n');
  const result = sb.run([], { FAKE_MCP_MODE: 'crash' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Error: .*stopped \(exit code 3\)/m);
  assert.equal(readFileSync(sb.fixture, 'utf8'), 'old_tool\n');
  assert.ok(isAscii(result.stdout + result.stderr));
});
