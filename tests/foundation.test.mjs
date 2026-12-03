import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readText = (path) => readFileSync(join(root, path), 'utf8');
const readJson = (path) => JSON.parse(readText(path));
const lines = (text) => text.split(/\r?\n/).filter((line) => line.length > 0);

test('lock pins figwright 0.8.1', () => {
  const lock = readJson('designmate.lock.json');
  assert.equal(lock.schema, 1);
  const fw = lock.figwright;
  assert.equal(fw.version, '0.8.1');
  assert.match(fw.commit, /^[0-9a-f]{40}$/);
  assert.match(fw.plugin.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(fw.plugin.bytes) && fw.plugin.bytes > 0);
  assert.ok(fw.plugin.url.endsWith(`/v${fw.version}/figwright-plugin-v${fw.version}.zip`));
  assert.ok(fw.files.baseUrl.endsWith(`/${fw.commit}/`), 'files are fetched at the pinned commit');

  const entries = fw.files.entries;
  assert.equal(entries.length, 13);
  for (const entry of entries) {
    assert.ok(
      entry.path === 'LICENSE' ||
        entry.path.startsWith('skills/figma-build/') ||
        entry.path.startsWith('skills/figma-codegen/'),
      `unexpected path ${entry.path}`,
    );
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    assert.ok(Number.isInteger(entry.bytes) && entry.bytes > 0, `bad size for ${entry.path}`);
  }
  const paths = entries.map((entry) => entry.path);
  assert.deepEqual(paths, [...paths].sort(), 'entries are sorted by path');
  assert.ok(paths.includes('LICENSE'));
});

test('mcp package pins exactly 0.8.1', () => {
  const version = readJson('designmate.lock.json').figwright.version;
  const pkg = readJson('mcp/package.json');
  assert.deepEqual(pkg.dependencies, { '@figwright/mcp': version });

  const lock = readJson('mcp/package-lock.json');
  assert.equal(lock.lockfileVersion, 3);
  assert.equal(lock.packages[''].dependencies['@figwright/mcp'], version);
  assert.equal(lock.packages['node_modules/@figwright/mcp'].version, version);
  const withInstallScripts = Object.entries(lock.packages)
    .filter(([, pkgEntry]) => pkgEntry.hasInstallScript)
    .map(([name]) => name);
  assert.deepEqual(withInstallScripts, []);
});

test('shell scripts stay LF', () => {
  const rules = lines(readText('.gitattributes')).map((line) => line.trim());
  assert.ok(rules.includes('*.sh text eol=lf'));
});

test('tool fixture is sane', () => {
  const names = lines(readText('tests/fixtures/figwright-tools-0.8.1.txt'));
  assert.ok(names.length >= 100, `only ${names.length} tool names`);
  for (const name of ['ping', 'create_frame', 'create_variable']) {
    assert.ok(names.includes(name), `missing ${name}`);
  }
  assert.deepEqual(names, [...names].sort(), 'names are sorted');
  assert.equal(new Set(names).size, names.length, 'names are unique');
});
