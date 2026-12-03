// Moving to a new Figwright version: setup says what to reopen, and removes the superseded
// mcp/<old version> folder, best-effort.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isAscii, lines, makeSandbox, VERSION } from './helpers.mjs';

const OLD = '0.8.0';
const isWindows = process.platform === 'win32';

// A machine where setup last installed Figwright 0.8.0: its server folder, install.json and the
// MCP entry all name 0.8.0. The lock now says 0.8.1.
async function installedOld(t) {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const first = await sb.run(['install']);
  assert.equal(first.code, 0, first.stdout);
  const oldRuntime = join(sb.paths.home, 'mcp', OLD);
  renameSync(join(sb.paths.home, 'mcp', VERSION), oldRuntime);
  const oldEntry = join(oldRuntime, 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs');
  const record = sb.readRecord();
  record.figwright = OLD;
  record.entry = oldEntry;
  record.plugin.version = OLD;
  sb.writeRecord(record);
  const data = sb.readClaudeJson();
  data.mcpServers.figwright.args = [oldEntry];
  sb.writeClaudeJson(data);
  return { sb, oldRuntime };
}

test('an upgrade says to reopen the plugin and start a new session, and removes the old server', async (t) => {
  const { sb, oldRuntime } = await installedOld(t);
  const { code, stdout, stderr } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.equal(stderr, '');
  assert.ok(isAscii(stdout), stdout);

  const out = lines(stdout);
  const at = out.findIndex((line) => line.startsWith('[warn]') && line.includes(`from ${OLD} to ${VERSION}`));
  assert.ok(at >= 0, stdout);
  const block = out.slice(at, at + 3).join('\n');
  assert.match(block, /Figwright plugin/, 'reopen the plugin in Figma');
  assert.match(block, /new Claude Code session/);
  assert.ok(out.findIndex((line) => line.startsWith('[done] Designmate is installed')) > at, 'after everything else');

  assert.ok(!existsSync(oldRuntime), 'the superseded server folder is gone');
  assert.ok(out.some((line) => line.startsWith('[done]') && line.includes(oldRuntime)), stdout);
  assert.ok(existsSync(sb.entry), 'the new server is in place');
  assert.deepEqual(sb.readClaudeJson().mcpServers.figwright.args, [sb.entry]);
  const record = sb.readRecord();
  assert.equal(record.figwright, VERSION);
  assert.equal(record.plugin.version, VERSION);
  assert.equal((await sb.run(['check'])).code, 0);

  const again = await sb.run(['install']);
  assert.equal(again.code, 0, again.stdout);
  assert.doesNotMatch(again.stdout, /updated from/, 'no upgrade, no warning');
});

// Holds a folder the way a running server does on Windows: as a process's current folder, which
// Windows will not delete. Elsewhere a read-only folder does the same. Returns the release, which
// is safe to call twice.
async function holdFolder(dir) {
  if (isWindows) {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: dir, stdio: 'ignore' });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    return async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const closed = new Promise((resolve) => child.once('close', resolve));
      child.kill();
      await closed;
    };
  }
  writeFileSync(join(dir, 'busy.txt'), 'in use\n');
  chmodSync(dir, 0o555);
  return async () => chmodSync(dir, 0o755);
}

test('an old server folder that cannot be removed gets a warning, and the install still succeeds', async (t) => {
  if (!isWindows && process.getuid && process.getuid() === 0) {
    t.skip('root can delete from a read-only folder');
    return;
  }
  const { sb, oldRuntime } = await installedOld(t);
  const busy = join(oldRuntime, 'node_modules', '@figwright', 'mcp');
  mkdirSync(busy, { recursive: true });
  const release = await holdFolder(busy);
  try {
    const { code, stdout } = await sb.run(['install']);
    assert.equal(code, 0, stdout);
    const out = lines(stdout);
    const at = out.findIndex((line) => line.startsWith('[warn]') && line.includes(oldRuntime));
    assert.ok(at >= 0, stdout);
    assert.match(out.slice(at, at + 2).join('\n'), /Close Claude Code, then run setup again/);
    assert.ok(existsSync(oldRuntime), 'it is still there');
    assert.equal(sb.readRecord().figwright, VERSION, 'the install itself finished');
  } finally {
    await release(); // before the sandbox is removed
  }

  // As the warning says: once the folder is free, running setup again removes it.
  const again = await sb.run(['install']);
  assert.equal(again.code, 0, again.stdout);
  assert.ok(!existsSync(oldRuntime), again.stdout);
  assert.doesNotMatch(again.stdout, /updated from/, 'the upgrade was already reported');
});
