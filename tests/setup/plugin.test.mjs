// The Figma plugin lives in one stable folder, ~/.designmate/figwright-plugin/, so the Figma import
// is done once per computer. install.json records what was installed, and check compares with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { folderDigest, isAscii, lines, makeSandbox, VERSION } from './helpers.mjs';

const CHANGED = 'Figwright plugin files changed since setup; run setup again.';

async function installed(t) {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  return sb;
}

const pluginLine = (stdout) => lines(stdout).find((line) => /^\[\w+\] .*(Figma plugin|Figwright plugin)/.test(line));

test('a changed plugin file fails check, and setup puts the locked plugin back', async (t) => {
  const sb = await installed(t);
  const code = join(sb.paths.plugin, 'dist', 'code.js');
  const original = readFileSync(code, 'utf8');
  // What Figwright's own notice suggests: copy a newer plugin over the imported one.
  appendFileSync(code, '// a newer, unlocked plugin\n');

  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);
  const out = lines(check.stdout);
  const at = out.indexOf(`[wrong] ${CHANGED}`);
  assert.ok(at >= 0, check.stdout);
  assert.ok(out[at + 1].includes(sb.paths.plugin), 'the folder is named');

  const install = await sb.run(['install']);
  assert.equal(install.code, 0, install.stdout);
  assert.match(pluginLine(install.stdout), /^\[done\] Figma plugin /, install.stdout);
  assert.equal(readFileSync(code, 'utf8'), original);
  assert.equal(sb.readRecord().plugin.digest, folderDigest(sb.paths.plugin));
  const after = await sb.run(['check']);
  assert.equal(after.code, 0, after.stdout);
});

test('an added plugin file fails check too', async (t) => {
  const sb = await installed(t);
  writeFileSync(join(sb.paths.plugin, 'dist', 'extra.js'), 'figma.notify("not locked");\n');
  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);
  assert.ok(check.stdout.includes(`[wrong] ${CHANGED}`), check.stdout);
});

test('folder files from Finder or Explorer do not count as a changed plugin', async (t) => {
  const sb = await installed(t);
  writeFileSync(join(sb.paths.plugin, '.DS_Store'), 'Finder view settings');
  writeFileSync(join(sb.paths.plugin, 'dist', 'desktop.ini'), '[.ShellClassInfo]\r\n');
  const check = await sb.run(['check']);
  assert.equal(check.code, 0, check.stdout);
  const install = await sb.run(['install']);
  assert.match(pluginLine(install.stdout), /^\[skip\] Figma plugin /, install.stdout);
});

test('a plugin recorded from another zip fails check, and setup re-installs it', async (t) => {
  const sb = await installed(t);
  const record = sb.readRecord();
  record.plugin.zipSha256 = 'f'.repeat(64);
  sb.writeRecord(record);

  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);
  assert.match(check.stdout, /^\[wrong\] .*different zip/m, check.stdout);

  const install = await sb.run(['install']);
  assert.equal(install.code, 0, install.stdout);
  assert.match(pluginLine(install.stdout), /^\[done\] Figma plugin /, install.stdout);
  assert.equal(sb.readRecord().plugin.zipSha256, sb.readLock().figwright.plugin.sha256);
});

test('a plugin of another version is re-installed', async (t) => {
  const sb = await installed(t);
  const record = sb.readRecord();
  record.plugin.version = '0.8.0';
  sb.writeRecord(record);

  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);
  assert.match(check.stdout, /^\[wrong\] .*0\.8\.0.*0\.8\.1/m, check.stdout);
  const install = await sb.run(['install']);
  assert.match(pluginLine(install.stdout), /^\[done\] Figma plugin /, install.stdout);
  assert.equal(sb.readRecord().plugin.version, VERSION);
});

test('a missing manifest.json is put back', async (t) => {
  const sb = await installed(t);
  renameSync(sb.paths.manifest, join(sb.paths.home, 'manifest.json.moved'));
  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);
  assert.ok(lines(check.stdout).some((line) => line.startsWith('[missing]') && line.includes(sb.paths.manifest)), check.stdout);
  const install = await sb.run(['install']);
  assert.equal(install.code, 0, install.stdout);
  assert.ok(existsSync(sb.paths.manifest));
});

test("the old per-version plugin folder is replaced, with a warning to import the plugin again", async (t) => {
  const sb = await installed(t);
  // The layout Designmate used first: figwright-plugin/<version>/manifest.json, and an install.json
  // that does not record the plugin.
  const old = join(sb.paths.home, 'old-plugin');
  renameSync(sb.paths.plugin, old);
  mkdirSync(sb.paths.plugin);
  cpSync(old, join(sb.paths.plugin, VERSION), { recursive: true });
  const record = sb.readRecord();
  delete record.plugin;
  sb.writeRecord(record);
  const check = await sb.run(['check']);
  assert.equal(check.code, 2, check.stdout);

  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.ok(isAscii(stdout), stdout);
  assert.deepEqual(readdirSync(sb.paths.plugin).sort(), ['dist', 'manifest.json'], 'the version folder is gone');
  const out = lines(stdout);
  const at = out.findIndex((line) => line.startsWith('[warn]') && line.includes('moved'));
  assert.ok(at >= 0, stdout);
  assert.ok(out[at].includes(sb.paths.manifest), 'the warning names the new path');
  const details = out.slice(at, at + 5).join('\n');
  assert.match(details, /import/i);
  assert.match(details, /Plugins > Manage plugins/);
  assert.ok(out.findIndex((line) => line.startsWith('[done] Designmate is installed')) > at, 'warned before the next steps');
  assert.ok(sb.readRecord().plugin, 'install.json now records the plugin');

  const again = await sb.run(['install']);
  assert.equal(again.code, 0, again.stdout);
  assert.doesNotMatch(again.stdout, /moved/, 'warned once');
  assert.equal((await sb.run(['check'])).code, 0);
});

test('a run that stops after the move still warns on the next run', async (t) => {
  const sb = await installed(t);
  const record = sb.readRecord();
  delete record.plugin; // install.json as the first layout's setup wrote it
  sb.writeRecord(record);
  mkdirSync(join(sb.paths.plugin, VERSION)); // and its version folder
  // Designmate's own older entry, so setup registers again, and `claude mcp add` fails: this run
  // ends after the plugin moved, before install.json is written.
  const data = sb.readClaudeJson();
  data.mcpServers.figwright.args = [join(sb.paths.home, 'mcp', '0.8.0', 'node_modules', '@figwright', 'mcp', 'dist', 'index.mjs')];
  sb.writeClaudeJson(data);
  const failed = await sb.run(['install'], { FAKE_CLAUDE_FAIL: '1' });
  assert.equal(failed.code, 1, failed.stdout);
  assert.ok(!existsSync(join(sb.paths.plugin, VERSION)), 'the plugin moved in the failed run');

  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.ok(lines(stdout).some((line) => line.startsWith('[warn]') && line.includes('moved')), stdout);
});
