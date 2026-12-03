import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { lines, makeSandbox, readdirOrEmpty, SKILLS } from './helpers.mjs';

const NPX_ENTRY = { command: 'npx', args: ['-y', '@figwright/mcp@latest'] };
const isRemove = (call) => call[0] === 'mcp' && call[1] === 'remove';

async function installed(t) {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  return sb;
}

test('check after install', async (t) => {
  const sb = await installed(t);
  const { code, stdout, stderr } = await sb.run(['check']);
  assert.equal(code, 0, stdout);
  assert.equal(stderr, '');
  assert.doesNotMatch(stdout, /^\[(missing|wrong)\]/m);
  assert.match(stdout, /^\[ok\]/m);
});

test('check finds a deleted skill file', async (t) => {
  const sb = await installed(t);
  const file = join(sb.paths.skills, 'figma-build', 'SKILL.md');
  rmSync(file);
  const { code, stdout } = await sb.run(['check']);
  assert.equal(code, 2, stdout);
  assert.ok(lines(stdout).some((line) => line.startsWith('[missing]') && line.includes(file)), stdout);
});

test('check finds a registered Node that no longer exists', async (t) => {
  const sb = await installed(t);
  const data = sb.readClaudeJson();
  const gone = join(sb.root, 'old-node', basename(process.execPath));
  data.mcpServers.figwright.command = gone;
  sb.writeClaudeJson(data);

  const { code, stdout } = await sb.run(['check']);
  assert.equal(code, 2, stdout);
  const out = lines(stdout);
  const at = out.findIndex((line) => line.startsWith('[wrong]') && line.includes(gone));
  assert.ok(at >= 0, stdout);
  assert.match(out.slice(at, at + 2).join('\n'), /run setup again/i, stdout);

  // Running setup again fixes it, without --force.
  const install = await sb.run(['install']);
  assert.equal(install.code, 0, install.stdout);
  const after = await sb.run(['check']);
  assert.equal(after.code, 0, after.stdout);
});

test('check with a foreign entry says setup needs -Force or --force to replace it', async (t) => {
  const sb = await installed(t);
  const data = sb.readClaudeJson();
  data.mcpServers.figwright = NPX_ENTRY;
  sb.writeClaudeJson(data);

  const { code, stdout } = await sb.run(['check']);
  assert.equal(code, 2, stdout);
  const out = lines(stdout);
  const at = out.findIndex((line) => line.startsWith('[wrong]') && line.includes('npx -y @figwright/mcp@latest'));
  assert.ok(at >= 0, stdout);
  const block = out.slice(at, at + 4).join('\n');
  assert.ok(block.includes('-Force (setup.ps1)') && block.includes('--force (setup.sh)'), stdout);
});

test('check warns but passes without Figma', async (t) => {
  const sb = await installed(t);
  const { code, stdout } = await sb.run(['check'], {
    DESIGNMATE_FIGMA_APP: join(sb.root, 'no-figma', 'Figma.exe'),
  });
  assert.equal(code, 0, stdout);
  assert.match(stdout, /^\[warn\]/m);
});

test('uninstall removes only ours', async (t) => {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const mine = join(sb.paths.skills, 'my-skill');
  mkdirSync(mine, { recursive: true });
  writeFileSync(join(mine, 'SKILL.md'), 'my own skill\n');
  assert.equal((await sb.run(['install'])).code, 0);

  const { code, stdout } = await sb.run(['uninstall']);
  assert.equal(code, 0, stdout);
  assert.ok(existsSync(join(mine, 'SKILL.md')));
  for (const name of SKILLS) assert.ok(!existsSync(join(sb.paths.skills, name)), name);
  assert.ok(!existsSync(sb.paths.home));
  assert.ok(sb.claudeCalls().some(isRemove));
  assert.equal(sb.readClaudeJson().mcpServers.figwright, undefined);
  assert.doesNotMatch(stdout, /designmate-skill-backups/, 'no backups, so no backups line');
});

test('uninstall leaves skill backups alone', async (t) => {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const mine = join(sb.paths.skills, 'figma-build', 'SKILL.md');
  mkdirSync(dirname(mine), { recursive: true });
  writeFileSync(mine, 'my own figma-build skill\n');
  assert.equal((await sb.run(['install'])).code, 0);
  const [backup] = readdirOrEmpty(sb.paths.backups);
  assert.ok(backup, 'install moved the different skill to the backups folder');

  const { code, stdout } = await sb.run(['uninstall']);
  assert.equal(code, 0, stdout);
  assert.equal(readFileSync(join(sb.paths.backups, backup, 'SKILL.md'), 'utf8'), 'my own figma-build skill\n');
  assert.equal(lines(stdout).filter((line) => line.includes(sb.paths.backups)).length, 1, stdout);
});

test('uninstall leaves a foreign entry', async (t) => {
  const sb = await installed(t);
  const data = sb.readClaudeJson();
  data.mcpServers.figwright = NPX_ENTRY;
  sb.writeClaudeJson(data);

  const { code, stdout } = await sb.run(['uninstall']);
  assert.equal(code, 0, stdout);
  assert.ok(!sb.claudeCalls().some(isRemove));
  assert.match(stdout, /^\[skip\]/m);
  assert.deepEqual(sb.readClaudeJson().mcpServers.figwright, NPX_ENTRY);
});

test('uninstall twice is safe', async (t) => {
  const sb = await installed(t);
  assert.equal((await sb.run(['uninstall'])).code, 0);
  const second = await sb.run(['uninstall']);
  assert.equal(second.code, 0, second.stdout);
  assert.equal(second.stderr, '');
});

test('uninstall without install.json removes only unchanged skills', async (t) => {
  const sb = await installed(t);
  rmSync(join(sb.paths.home, 'install.json'));
  rmSync(join(sb.paths.skills, 'figma-codegen'), { recursive: true });
  const edited = join(sb.paths.skills, 'designmate-screens', 'SKILL.md');
  writeFileSync(edited, 'edited by me\n');

  const { code, stdout } = await sb.run(['uninstall']);
  assert.equal(code, 0, stdout);
  assert.equal(readFileSync(edited, 'utf8'), 'edited by me\n');
  assert.match(stdout, /^\[skip\].*designmate-screens/m);
  for (const name of ['figma-build', 'figma-codegen', 'designmate-system']) {
    assert.ok(!existsSync(join(sb.paths.skills, name)), name);
  }
  assert.ok(!existsSync(sb.paths.home));
});
