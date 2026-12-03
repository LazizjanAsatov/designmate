import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadTheme } from '../../scripts/theme/load.mjs';
import { contrastRatio } from '../../scripts/theme/contrast.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCALE = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const ROLES = [
  'bg', 'surface', 'surface-muted', 'border', 'border-strong', 'text', 'text-secondary',
  'text-tertiary', 'primary', 'primary-hover', 'primary-soft', 'on-primary', 'success',
  'success-soft', 'warning', 'warning-soft', 'danger', 'danger-soft', 'info', 'info-soft',
  'idle', 'idle-soft',
];
const TYPES = ['display', 'h1', 'h2', 'h3', 'body', 'body-strong', 'small', 'caption', 'number', 'kpi'];
const SPACES = ['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16'];
const SIZES = ['sm', 'md', 'lg', 'xl', 'full'];

const required = [
  'color.neutral.0',
  ...SCALE.map((s) => `color.neutral.${s}`),
  ...SCALE.map((s) => `color.primary.${s}`),
  ...ROLES.map((r) => `role.${r}`),
  'font.family.sans',
  ...TYPES.map((t) => `type.${t}`),
  ...SPACES.map((s) => `space.${s}`),
  ...SIZES.map((s) => `radius.${s}`),
  ...['sm', 'md', 'lg'].map((s) => `shadow.${s}`),
];

const pairs = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text-secondary', 'surface', 4.5],
  ['text-tertiary', 'surface', 3.0],
  ['on-primary', 'primary', 4.5],
  ['primary', 'surface', 4.5],
  ['border-strong', 'surface', 3.0],
  ...['success', 'warning', 'danger', 'info', 'idle'].map((n) => [n, `${n}-soft`, 4.5]),
];

for (const name of ['neutral', 'violet']) {
  const theme = loadTheme(path.join(root, 'themes', `${name}.tokens.json`));
  const val = (p) => theme.tokens.get(p).value;

  test(`${name}: name comes from the file`, () => {
    assert.equal(theme.name, name);
  });

  test(`${name}: every required token exists`, () => {
    const missing = required.filter((p) => !theme.tokens.has(p));
    assert.deepEqual(missing, []);
  });

  test(`${name}: every role resolves to a hex colour`, () => {
    for (const r of ROLES) {
      assert.match(val(`role.${r}`), /^#[0-9a-f]{6}$/i, `role.${r}`);
    }
  });

  test(`${name}: contrast pairs pass`, () => {
    for (const [fg, bg, min] of pairs) {
      const ratio = contrastRatio(val(`role.${fg}`), val(`role.${bg}`));
      assert.ok(ratio >= min, `${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
    }
  });

  test(`${name}: font stack starts with Inter`, () => {
    assert.equal(val('font.family.sans')[0], 'Inter');
    assert.deepEqual(val('font.family.sans'), ['Inter', 'Segoe UI', 'system-ui', 'sans-serif']);
  });

  test(`${name}: space scale is the 4-pt scale`, () => {
    const px = SPACES.map((s) => val(`space.${s}`));
    assert.deepEqual(px, ['0px', '4px', '8px', '12px', '16px', '20px', '24px', '32px', '40px', '48px', '64px']);
  });

  // Amounts in tables (number) and KPI figures (kpi) line up only with tabular figures.
  test(`${name}: only the number and kpi types use tabular numbers`, () => {
    const tabular = [...theme.tokens]
      .filter(([p, tok]) => p.startsWith('type.') && tok.extensions?.designmate?.tabularNums === true)
      .map(([p]) => p)
      .sort();
    assert.deepEqual(tabular, ['type.kpi', 'type.number']);
  });

  // designmate-screens allows no text under 12 px, so no text style may start below it.
  test(`${name}: no type token is under 12px`, () => {
    const types = [...theme.tokens].filter(([p]) => p.startsWith('type.'));
    assert.ok(types.length >= TYPES.length, `found ${types.length} type tokens`);
    for (const [p, tok] of types) {
      const size = tok.value.fontSize;
      assert.match(size, /^\d+(\.\d+)?px$/, `${p} fontSize is ${size}`);
      assert.ok(parseFloat(size) >= 12, `${p} is ${size}, under 12px`);
    }
  });
}

test('violet: primary is one of the two team purples', () => {
  const theme = loadTheme(path.join(root, 'themes', 'violet.tokens.json'));
  assert.ok(['#5b4193', '#5f489e'].includes(theme.tokens.get('role.primary').value.toLowerCase()));
});
