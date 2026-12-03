// The lock, the pinned MCP package and the tool-name fixture. Everything here follows the version in
// designmate.lock.json, so these tests keep passing after `node scripts/update-lock.mjs <version>`
// once the maintainer steps in docs/MAINTAINING.md are done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readText = (path) => readFileSync(join(root, path), 'utf8');
const readJson = (path) => JSON.parse(readText(path));
const lines = (text) => text.split(/\r?\n/).filter((line) => line.length > 0);

const lock = readJson('designmate.lock.json');
const { version } = lock.figwright;
const FIGWRIGHT_SKILLS = ['figma-build', 'figma-codegen'];

test('the lock pins one Figwright version, its plugin zip and its files at one commit', () => {
  assert.equal(lock.schema, 1);
  const fw = lock.figwright;
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.match(fw.commit, /^[0-9a-f]{40}$/);
  assert.match(fw.plugin.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(fw.plugin.bytes) && fw.plugin.bytes > 0);
  assert.ok(fw.plugin.url.startsWith('https://github.com/awdr74100/figwright/releases/download/'), fw.plugin.url);
  assert.ok(fw.plugin.url.endsWith(`/v${version}/figwright-plugin-v${version}.zip`), fw.plugin.url);
  assert.ok(fw.files.baseUrl.startsWith('https://raw.githubusercontent.com/awdr74100/figwright/'), fw.files.baseUrl);
  assert.ok(fw.files.baseUrl.endsWith(`/${fw.commit}/`), 'files are fetched at the pinned commit');
});

test("the lock's files are Figwright's LICENSE and its two skills, sorted and unique", () => {
  const entries = lock.figwright.files.entries;
  for (const entry of entries) {
    assert.ok(
      entry.path === 'LICENSE' || FIGWRIGHT_SKILLS.some((name) => entry.path.startsWith(`skills/${name}/`)),
      `unexpected path ${entry.path}`,
    );
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    assert.ok(Number.isInteger(entry.bytes) && entry.bytes > 0, `bad size for ${entry.path}`);
  }
  const paths = entries.map((entry) => entry.path);
  assert.ok(paths.includes('LICENSE'), 'LICENSE is locked');
  for (const name of FIGWRIGHT_SKILLS) {
    assert.ok(paths.includes(`skills/${name}/SKILL.md`), `skills/${name}/SKILL.md is locked`);
  }
  assert.deepEqual(paths, [...paths].sort(), 'entries are sorted by path');
  assert.equal(new Set(paths).size, paths.length, 'entries are unique');
});

test('mcp/ pins exactly the locked version, with npm registry hashes and no install scripts', () => {
  const pkg = readJson('mcp/package.json');
  assert.deepEqual(pkg.dependencies, { '@figwright/mcp': version });

  const npmLock = readJson('mcp/package-lock.json');
  assert.equal(npmLock.lockfileVersion, 3);
  assert.equal(npmLock.packages[''].dependencies['@figwright/mcp'], version);
  assert.equal(npmLock.packages['node_modules/@figwright/mcp'].version, version);
  const packages = Object.entries(npmLock.packages).filter(([name]) => name !== '');
  assert.ok(packages.length > 0);
  for (const [name, entry] of packages) {
    assert.match(entry.integrity || '', /^sha\d+-\S+$/, `${name} has an integrity hash`);
    assert.ok((entry.resolved || '').startsWith('https://registry.npmjs.org/'), `${name} comes from the npm registry`);
  }
  const withInstallScripts = packages.filter(([, entry]) => entry.hasInstallScript).map(([name]) => name);
  assert.deepEqual(withInstallScripts, []);
});

test('shell scripts stay LF', () => {
  const rules = lines(readText('.gitattributes')).map((line) => line.trim());
  assert.ok(rules.includes('*.sh text eol=lf'));
});

test('the tool-name fixture for the locked version is sane', () => {
  const fixture = `tests/fixtures/figwright-tools-${version}.txt`;
  assert.ok(
    existsSync(join(root, fixture)),
    `${fixture} is missing. Run setup, then node scripts/list-tools.mjs (docs/MAINTAINING.md).`,
  );
  const names = lines(readText(fixture));
  assert.ok(names.length >= 100, `only ${names.length} tool names`);
  for (const name of ['ping', 'create_frame', 'create_variable']) {
    assert.ok(names.includes(name), `missing ${name}`);
  }
  assert.deepEqual(names, [...names].sort(), 'names are sorted');
  assert.equal(new Set(names).size, names.length, 'names are unique');
});
