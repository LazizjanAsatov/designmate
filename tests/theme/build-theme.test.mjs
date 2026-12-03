import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadTheme } from '../../scripts/theme/load.mjs';
import { toCss, toTailwind, toPython } from '../../scripts/theme/emit.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const cli = path.join(root, 'scripts', 'build-theme.mjs');
const violetPath = path.join(root, 'themes', 'violet.tokens.json');
const violet = loadTheme(violetPath);

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'designmate-theme-'));
}

test('toCss writes --dm- custom properties', () => {
  const css = toCss(violet);
  assert.match(css, /:root \{/);
  assert.ok(css.includes('--dm-bg: #'));
  assert.ok(css.includes('--dm-space-4: 16px'));
  assert.ok(css.includes('--dm-color-neutral-500: #'));
  assert.ok(css.includes('--dm-radius-md: '));
  assert.ok(css.includes('--dm-shadow-md: '));
  assert.ok(css.includes('--dm-type-body-size: 14px'));
  assert.ok(css.includes('--dm-type-body-line-height: '));
  assert.ok(css.includes('--dm-type-body-weight: '));
  assert.ok(css.includes('--dm-type-body-letter-spacing: '));
  assert.ok(css.includes('--dm-font-sans: Inter, "Segoe UI", system-ui, sans-serif;'));
});

test('toTailwind writes a Tailwind v4 @theme block', () => {
  const tw = toTailwind(violet);
  assert.ok(tw.includes('@theme {'));
  assert.ok(tw.includes('--color-primary: var(--dm-primary);'));
  assert.ok(tw.includes('--color-background: var(--dm-bg);'));
  assert.ok(tw.includes('--color-destructive: var(--dm-danger);'));
  assert.ok(tw.includes('--font-sans: var(--dm-font-sans);'));
});

test('toPython writes constants and a TOKENS dict', () => {
  const py = toPython(violet);
  assert.ok(py.includes('PRIMARY = "#'));
  assert.ok(py.includes('SPACE_4 = 16'));
  assert.ok(py.includes('COLOR_NEUTRAL_500 = "#'));
  assert.ok(py.includes('TOKENS = {'));
});

function findPython() {
  for (const exe of ['python', 'python3', 'py']) {
    const r = spawnSync(exe, ['--version'], { encoding: 'utf8' });
    if (!r.error && r.status === 0 && /Python 3/.test(`${r.stdout}${r.stderr}`)) return exe;
  }
  return null;
}

test('tokens.py runs and has a TOKENS dict with PRIMARY', (t) => {
  const py = findPython();
  if (!py) {
    t.skip('no working python found (python, python3 and py all failed)');
    return;
  }
  const dir = tempDir();
  try {
    const file = path.join(dir, 'tokens.py');
    fs.writeFileSync(file, toPython(violet));
    const r = spawnSync(
      py,
      ['-I', '-c', 'import sys, runpy; ns = runpy.run_path(sys.argv[1]); print("PRIMARY" in ns["TOKENS"], ns["SPACE_4"])', file],
      { encoding: 'utf8' },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), 'True 16');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI writes the three files', () => {
  const dir = tempDir();
  try {
    const out = path.join(dir, 'nested', 'violet');
    const r = spawnSync(process.execPath, [cli, violetPath, '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    for (const f of ['tokens.css', 'tailwind-theme.css', 'tokens.py']) {
      assert.ok(fs.existsSync(path.join(out, f)), `${f} missing`);
    }
    assert.ok(fs.readFileSync(path.join(out, 'tokens.css'), 'utf8').includes('--dm-bg: #'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI without arguments prints usage and exits 1', () => {
  const r = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(`${r.stdout}${r.stderr}`, /Usage/);
});

test('unknown alias exits 1 and names the missing path', () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, 'bad.tokens.json');
    fs.writeFileSync(
      file,
      JSON.stringify({ role: { bg: { $type: 'color', $value: '{color.nope.500}' } } }),
    );
    const r = spawnSync(process.execPath, [cli, file, '--out', path.join(dir, 'out')], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.ok(`${r.stdout}${r.stderr}`.includes('color.nope.500'));
    assert.ok(!fs.existsSync(path.join(dir, 'out', 'tokens.css')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
