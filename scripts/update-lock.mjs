#!/usr/bin/env node
// Maintainer tool: lock a new Figwright version.
//
//   node scripts/update-lock.mjs <version>        (for example: 0.8.1)
//
// Resolves the tag's commit and lists Figwright's files at that commit (GitHub API), downloads
// LICENSE, skills/figma-build/**, skills/figma-codegen/** and the release's plugin zip, and writes
// designmate.lock.json with each file's size and SHA-256. Then it pins mcp/package.json to the
// version and refreshes mcp/package-lock.json with npm (no install scripts run).
// Setup itself never calls this; it only reads the lock.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileUrl, readJsonFile } from './setup/artifacts.mjs';
import { findCommand, outputTail, runCommand } from './setup/env.mjs';

const REPO = 'awdr74100/figwright';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REQUIRED = ['LICENSE', 'skills/figma-build/SKILL.md', 'skills/figma-codegen/SKILL.md'];
const HEADERS = { 'user-agent': 'designmate-update-lock' };

const isLocked = (path) =>
  path === 'LICENSE' || path.startsWith('skills/figma-build/') || path.startsWith('skills/figma-codegen/');

const describe = (bytes) => ({ bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });

// listFiles(commit) returns every file path in Figwright's repo at the commit.
// fetchBytes(url) returns the bytes at url.
export async function buildLock({ version, commit, listFiles, fetchBytes }) {
  const baseUrl = `https://raw.githubusercontent.com/${REPO}/${commit}/`;
  const paths = [...new Set((await listFiles(commit)).filter(isLocked))].sort();
  for (const path of REQUIRED) {
    if (!paths.includes(path)) throw new Error(`Figwright ${version} (${commit}) has no ${path}.`);
  }
  const entries = [];
  for (const path of paths) entries.push({ path, ...describe(await fetchBytes(fileUrl(baseUrl, path))) });
  const url = `https://github.com/${REPO}/releases/download/v${version}/figwright-plugin-v${version}.zip`;
  return {
    schema: 1,
    figwright: { version, commit, plugin: { url, ...describe(await fetchBytes(url)) }, files: { baseUrl, entries } },
  };
}

async function fetchBytes(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`Download failed: ${url} (HTTP ${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

async function github(path) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    headers: { ...HEADERS, accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`GitHub API ${path}: HTTP ${response.status}`);
  return response.json();
}

async function resolveCommit(version) {
  const { sha } = await github(`commits/v${version}`);
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error(`Could not resolve tag v${version} to a commit.`);
  return sha;
}

async function listRepoFiles(commit) {
  const { tree, truncated } = await github(`git/trees/${commit}?recursive=1`);
  if (truncated) throw new Error('GitHub returned a truncated file list.');
  return tree.filter((item) => item.type === 'blob').map((item) => item.path);
}

async function main([version]) {
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
    console.error('Usage: node scripts/update-lock.mjs <version>   (for example: 0.8.1)');
    return 1;
  }
  const commit = await resolveCommit(version);
  console.log(`Figwright v${version} is commit ${commit}.`);
  const lock = await buildLock({ version, commit, listFiles: listRepoFiles, fetchBytes });
  await writeFile(join(ROOT, 'designmate.lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`Wrote designmate.lock.json: the plugin zip and ${lock.figwright.files.entries.length} files.`);

  const pkgPath = join(ROOT, 'mcp', 'package.json');
  const pkg = await readJsonFile(pkgPath);
  if (!pkg) throw new Error(`${pkgPath} is missing.`);
  pkg.dependencies = { ...pkg.dependencies, '@figwright/mcp': version };
  await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  const npm = findCommand('npm');
  if (!npm) throw new Error('npm was not found.');
  const result = await runCommand(npm, ['install', '--package-lock-only', '--ignore-scripts'], { cwd: join(ROOT, 'mcp') });
  if (result.code !== 0) {
    throw new Error(`npm install --package-lock-only failed:\n${outputTail(result).join('\n')}`);
  }
  console.log(`Pinned mcp/package.json to ${version} and refreshed mcp/package-lock.json.`);
  console.log('Next: run npm test, then test a real install end to end (docs/MAINTAINING.md).');
  return 0;
}

const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && samePath(resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`Error: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
