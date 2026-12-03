import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildLock } from '../../scripts/update-lock.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const COMMIT = 'a'.repeat(40);
const RAW = `https://raw.githubusercontent.com/awdr74100/figwright/${COMMIT}/`;
const PLUGIN_URL = 'https://github.com/awdr74100/figwright/releases/download/v9.8.7/figwright-plugin-v9.8.7.zip';

// Everything in the upstream repo at the commit; only LICENSE and the two skills get locked.
const REPO_FILES = {
  'skills/figma-codegen/SKILL.md': 'codegen skill\n',
  'README.md': 'not locked\n',
  'skills/figma-build/references/write-rules.md': 'write rules\n',
  'LICENSE': 'MIT License\n',
  'skills/figma-build/SKILL.md': 'build skill\n',
  'skills/other/SKILL.md': 'not locked\n',
};
const PLUGIN = Buffer.from('fake plugin zip bytes');

function fakeFetch(files) {
  const fetched = [];
  const fetchBytes = async (url) => {
    fetched.push(url);
    if (url === PLUGIN_URL) return PLUGIN;
    const path = url.slice(RAW.length);
    if (!url.startsWith(RAW) || !(path in files)) throw new Error(`unexpected fetch ${url}`);
    return Buffer.from(files[path]);
  };
  return { fetched, fetchBytes };
}

test('buildLock hashes and sorts the locked files', async () => {
  const { fetched, fetchBytes } = fakeFetch(REPO_FILES);
  const lock = await buildLock({
    version: '9.8.7',
    commit: COMMIT,
    listFiles: async () => Object.keys(REPO_FILES),
    fetchBytes,
  });

  assert.equal(lock.schema, 1);
  assert.equal(lock.figwright.version, '9.8.7');
  assert.equal(lock.figwright.commit, COMMIT);
  assert.deepEqual(lock.figwright.plugin, { url: PLUGIN_URL, bytes: PLUGIN.length, sha256: sha256(PLUGIN) });
  assert.equal(lock.figwright.files.baseUrl, RAW);

  const locked = [
    'LICENSE',
    'skills/figma-build/SKILL.md',
    'skills/figma-build/references/write-rules.md',
    'skills/figma-codegen/SKILL.md',
  ];
  assert.deepEqual(
    lock.figwright.files.entries,
    locked.map((path) => ({ path, bytes: Buffer.byteLength(REPO_FILES[path]), sha256: sha256(REPO_FILES[path]) })),
  );
  assert.ok(!fetched.some((url) => url.endsWith('README.md') || url.includes('skills/other/')));
});

test('buildLock refuses a tag without LICENSE', async () => {
  const files = { ...REPO_FILES };
  delete files.LICENSE;
  const { fetchBytes } = fakeFetch(files);
  await assert.rejects(
    buildLock({ version: '9.8.7', commit: COMMIT, listFiles: async () => Object.keys(files), fetchBytes }),
    /LICENSE/,
  );
});
