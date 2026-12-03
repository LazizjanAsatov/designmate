// A 'figwright' server set for one project, in local scope (.claude.json -> projects) or project
// scope (<project>/.mcp.json), wins over Designmate's user-scope entry in that project. Setup and
// check warn about each one that differs. They never change it, and the warnings never change the
// exit code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nodeCommand } from '../../scripts/setup/env.mjs';
import { isAscii, lines, makeSandbox } from './helpers.mjs';

const NPX_ENTRY = { command: 'npx', args: ['-y', '@figwright/mcp@latest'] };

// Each [warn] line with the indented lines under it, as one string.
function warnings(stdout) {
  const blocks = [];
  let current = null;
  for (const line of lines(stdout)) {
    if (line.startsWith('[')) {
      current = line.startsWith('[warn]') ? [line] : null;
      if (current) blocks.push(current);
    } else if (current) {
      current.push(line.trim());
    }
  }
  return blocks.map((block) => block.join('\n'));
}

const scopeWarnings = (stdout) => warnings(stdout).filter((block) => /scope\)/.test(block));

function setUp(t) {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  const base = join(sb.root, 'projects');
  const dirs = {
    local: join(base, 'local app'),
    shared: join(base, 'shared-app'),
    same: join(base, 'same-app'),
    gone: join(base, 'gone-app'),
    broken: join(base, 'broken-app'),
  };
  for (const name of ['local', 'shared', 'same', 'broken']) mkdirSync(dirs[name], { recursive: true });
  const designmate = { type: 'stdio', command: nodeCommand(), args: [sb.entry], env: {} };
  const files = {
    shared: join(dirs.shared, '.mcp.json'),
    same: join(dirs.same, '.mcp.json'),
    broken: join(dirs.broken, '.mcp.json'),
  };
  writeFileSync(files.shared, `${JSON.stringify({ mcpServers: { figwright: NPX_ENTRY } }, null, 2)}\n`);
  writeFileSync(files.same, `${JSON.stringify({ mcpServers: { figwright: designmate, other: NPX_ENTRY } }, null, 2)}\n`);
  writeFileSync(files.broken, '{ "mcpServers": ');
  const claudeJson = {
    numStartups: 3,
    projects: {
      // Claude Code writes Windows project paths with forward slashes.
      [dirs.local.replace(/\\/g, '/')]: { allowedTools: [], mcpServers: { figwright: NPX_ENTRY } },
      [dirs.shared]: { allowedTools: [], mcpServers: {} },
      [dirs.same]: { mcpServers: { figwright: designmate } },
      [dirs.gone]: { mcpServers: { figwright: NPX_ENTRY } },
      [dirs.broken]: {},
    },
  };
  sb.writeClaudeJson(claudeJson);
  const before = Object.fromEntries(Object.entries(files).map(([name, file]) => [name, readFileSync(file, 'utf8')]));
  return { sb, dirs, files, claudeJson, before };
}

function assertTwoWarnings(stdout, { dirs, files }) {
  const found = scopeWarnings(stdout);
  assert.equal(found.length, 2, stdout);
  const local = found.find((block) => block.includes('(local scope)'));
  assert.ok(local, stdout);
  assert.ok(local.includes(resolve(dirs.local)), 'names the project folder');
  assert.match(local, /overrides Designmate's server/);
  assert.ok(local.includes('npx -y @figwright/mcp@latest'), 'says what it runs');
  assert.ok(local.includes('claude mcp remove figwright -s local'), 'says how to remove it');
  const project = found.find((block) => block.includes('(project scope)'));
  assert.ok(project, stdout);
  assert.ok(project.includes(files.shared), 'names the .mcp.json file in the project folder');
  assert.match(project, /overrides Designmate's server/);
  assert.match(project, /delete the 'figwright' entry from that \.mcp\.json file/);
  for (const name of ['same', 'gone', 'broken']) {
    assert.ok(!found.some((block) => block.includes(dirs[name])), `no warning for ${name}`);
  }
}

test('setup warns about figwright entries for single projects and changes none of them', async (t) => {
  const setup = setUp(t);
  const { sb, claudeJson, files, before } = setup;
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.ok(isAscii(stdout), stdout);
  assertTwoWarnings(stdout, setup);

  const after = sb.readClaudeJson();
  assert.deepEqual(after.projects, claudeJson.projects, 'local-scope entries are left alone');
  assert.deepEqual(after.mcpServers.figwright.args, [sb.entry], "Designmate's own entry is registered");
  for (const [name, file] of Object.entries(files)) assert.equal(readFileSync(file, 'utf8'), before[name], file);
  assert.ok(!sb.claudeCalls().some((call) => call.includes('local') || call.includes('project')), 'no other scope is touched');
});

test('check shows the same warnings and still passes', async (t) => {
  const setup = setUp(t);
  const { sb } = setup;
  assert.equal((await sb.run(['install'])).code, 0);
  const { code, stdout } = await sb.run(['check']);
  assert.equal(code, 0, stdout);
  assertTwoWarnings(stdout, setup);
  assert.match(stdout, /Everything Designmate installs is in place/);
});

test('an unreadable .claude.json projects list gives no warnings and no failure', async (t) => {
  const sb = makeSandbox();
  t.after(() => sb.cleanup());
  sb.writeClaudeJson({ projects: 'not an object', mcpServers: {} });
  const { code, stdout } = await sb.run(['install']);
  assert.equal(code, 0, stdout);
  assert.deepEqual(scopeWarnings(stdout), []);
});
