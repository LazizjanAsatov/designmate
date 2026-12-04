import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const skillsDir = path.join(root, 'skills');
const SKILLS = ['designmate-system', 'designmate-screens'];
const TOOL_SHAPE = /^[a-z]+(_[a-z0-9]+)+$/;

// The tool names of the locked Figwright version, written by scripts/list-tools.mjs.
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'designmate.lock.json'), 'utf8')).figwright;
const fixture = path.join(root, 'tests', 'fixtures', `figwright-tools-${version}.txt`);
const tools = new Set(
  fs.existsSync(fixture)
    ? fs
        .readFileSync(fixture, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [],
);

const read = (p) => fs.readFileSync(p, 'utf8');

function listFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  assert.ok(m, 'SKILL.md starts with a frontmatter block');
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return fields;
}

const backticked = (text) => [...text.matchAll(/`([^`\r\n]+)`/g)].map((m) => m[1].trim());

test(`the tool fixture for Figwright ${version} is there`, () => {
  assert.ok(
    fs.existsSync(fixture),
    `${path.relative(root, fixture)} is missing. Run setup, then node scripts/list-tools.mjs (docs/MAINTAINING.md).`,
  );
  assert.ok(tools.size >= 100, `only ${tools.size} tool names`);
});

for (const name of SKILLS) {
  const dir = path.join(skillsDir, name);
  const skillFile = path.join(dir, 'SKILL.md');

  test(`${name}: frontmatter name matches the folder`, () => {
    assert.ok(fs.existsSync(skillFile), `${skillFile} exists`);
    assert.equal(frontmatter(read(skillFile)).name, name);
  });

  test(`${name}: description is 1-1024 chars and mentions Figma`, () => {
    const { description } = frontmatter(read(skillFile));
    assert.ok(description && description.length >= 1 && description.length <= 1024);
    assert.match(description, /Figma/);
  });

  test(`${name}: its first step stops on Figwright's version notice and never downloads a release`, () => {
    const text = read(skillFile).replace(/\r\n/g, '\n');
    const m = text.match(/^## Before you (?:start|design)\n([\s\S]*?)(?=^## )/m);
    assert.ok(m, 'section "## Before you start" (or "design") exists');
    assert.match(m[1], /plugin and server versions differ/);
    assert.match(m[1], /run Designmate's setup again, then close and reopen the Figwright/);
    assert.match(m[1], /Never download Figwright releases/);
  });

  test(`${name}: "Figwright tools used" lists at least 3 tools`, () => {
    const text = read(skillFile).replace(/\r\n/g, '\n');
    const m = text.match(/^## Figwright tools used\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
    assert.ok(m, 'section "## Figwright tools used" exists');
    const listed = backticked(m[1]).filter((t) => TOOL_SHAPE.test(t));
    assert.ok(listed.length >= 3, `found ${listed.length} tools`);
    for (const t of listed) assert.ok(tools.has(t), `${t} is a Figwright tool`);
  });

  test(`${name}: every snake_case identifier in backticks is a Figwright tool`, () => {
    const files = listFiles(dir).filter((f) => f.endsWith('.md'));
    assert.ok(files.length >= 2, 'has SKILL.md and at least one reference');
    for (const f of files) {
      for (const id of backticked(read(f))) {
        if (TOOL_SHAPE.test(id)) {
          assert.ok(tools.has(id), `${path.relative(root, f)}: unknown tool \`${id}\``);
        }
      }
    }
  });

  test(`${name}: every relative link resolves`, () => {
    for (const f of listFiles(dir).filter((x) => x.endsWith('.md'))) {
      const text = read(f);
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = m[1];
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        const clean = target.split('#')[0];
        if (!clean) continue;
        const resolved = path.resolve(path.dirname(f), clean);
        assert.ok(fs.existsSync(resolved), `${path.relative(root, f)}: broken link ${target}`);
      }
    }
  });
}

test('required reference files exist', () => {
  for (const rel of [
    'designmate-system/references/variables.md',
    'designmate-system/references/components.md',
    'designmate-system/references/figwright-notes.md',
    'designmate-screens/references/patterns.md',
    'designmate-screens/references/checklist.md',
    'designmate-screens/references/figwright-notes.md',
  ]) {
    assert.ok(fs.existsSync(path.join(skillsDir, rel)), `${rel} exists`);
  }
});

// designmate-system makes one text style per type token, and its step 3 names them.
test('designmate-system: step 3 lists the type tokens of every shipped theme', () => {
  const text = read(path.join(skillsDir, 'designmate-system', 'SKILL.md'));
  const m = text.match(/^3\. \*\*Text styles\.\*\*.*?\(([^)]+)\)/m);
  assert.ok(m, 'step 3 "Text styles" lists the styles in brackets');
  const listed = m[1].split(',').map((s) => s.trim()).sort();
  const themesDir = path.join(root, 'themes');
  const themes = fs.readdirSync(themesDir).filter((f) => f.endsWith('.tokens.json'));
  assert.ok(themes.length >= 2, `found ${themes.length} themes`);
  for (const file of themes) {
    const { type } = JSON.parse(read(path.join(themesDir, file)));
    const keys = Object.keys(type).filter((k) => !k.startsWith('$')).sort();
    assert.deepEqual(listed, keys, `themes/${file}: its type tokens differ from SKILL.md step 3`);
  }
});

// The Figma component names must stay the same wherever designmate-system lists all of them:
// the frontmatter description, and the intro, the headings and "Order of building" of components.md.
test('designmate-system: every full list of components names the same 17', () => {
  const skill = read(path.join(skillsDir, 'designmate-system', 'SKILL.md'));
  const doc = read(path.join(skillsDir, 'designmate-system', 'references', 'components.md')).replace(/\r\n/g, '\n');
  const names = (list) => list.replace(/\s+/g, ' ').split(',').map((s) => s.trim()).filter(Boolean);
  const lists = {};

  const desc = frontmatter(skill).description.match(/core components \(([^)]+)\)/);
  assert.ok(desc, 'the SKILL.md description lists the core components in brackets');
  lists['the SKILL.md description'] = names(desc[1]);

  const intro = doc.match(/with these exact names:([^.]+)\./);
  assert.ok(intro, 'the components.md intro lists "these exact names"');
  lists['the components.md intro'] = names(intro[1]);

  // Every ## heading between "How to build any component" and "Order of building" is a component.
  const headings = [...doc.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  const from = headings.indexOf('How to build any component');
  const to = headings.indexOf('Order of building');
  assert.ok(from >= 0 && to > from, 'components.md has "How to build any component" before "Order of building"');
  lists['the components.md headings'] = headings.slice(from + 1, to);

  const order = doc.match(/^## Order of building\n+([^.]+)\./m);
  assert.ok(order, 'components.md "Order of building" starts with the list of components');
  lists['components.md "Order of building"'] = names(order[1]);

  for (const [where, list] of Object.entries(lists)) {
    assert.equal(list.length, 17, `${where}: ${list.length} components, not 17`);
    assert.equal(new Set(list).size, 17, `${where}: a component is listed twice`);
  }
  const expected = [...lists['the components.md intro']].sort();
  for (const [where, list] of Object.entries(lists)) {
    assert.deepEqual([...list].sort(), expected, `${where}: the names differ from the components.md intro`);
  }
});

// A re-run finds the Specimen's bands by name, so SKILL.md and components.md must name the same three.
test('designmate-system: SKILL.md and components.md name the same three Specimen bands', () => {
  const bands = ['Band / Colour', 'Band / Shadow, spacing and radius', 'Band / Type'];
  for (const rel of ['SKILL.md', 'references/components.md']) {
    const text = read(path.join(skillsDir, 'designmate-system', rel));
    const named = [...new Set(backticked(text).filter((t) => t.startsWith('Band / ')))].sort();
    assert.deepEqual(named, bands, `${rel}: the bands it names differ from the three fixed ones`);
    assert.ok(text.includes('`Bands`'), `${rel}: names the frame \`Bands\``);
  }
});

// designmate-screens sets component properties by name. So every component in components.md lists its
// properties, and every property name that patterns.md puts in backticks is one that components.md names.
test('designmate-system: every component lists its properties, and patterns.md uses only those names', () => {
  const doc = read(path.join(skillsDir, 'designmate-system', 'references', 'components.md')).replace(/\r\n/g, '\n');
  const sections = doc.split(/^## /m).slice(1).map((s) => ({ name: s.slice(0, s.indexOf('\n')).trim(), body: s }));
  const from = sections.findIndex((s) => s.name === 'How to build any component');
  const to = sections.findIndex((s) => s.name === 'Order of building');
  assert.ok(from >= 0 && to > from, 'components.md has "How to build any component" before "Order of building"');
  for (const { name, body } of sections.slice(from + 1, to)) {
    assert.ok(
      /^\| Property \| Type \| Default \|$/m.test(body) || /^- Properties: none\./m.test(body),
      `components.md "${name}": no property table and no "Properties: none."`,
    );
  }

  const patterns = read(path.join(skillsDir, 'designmate-screens', 'references', 'patterns.md'));
  const used = new Set();
  for (const t of backticked(patterns)) {
    for (const part of t.split(/,\s*/)) {
      const n = part.split('=')[0].trim();
      if (/^[A-Z][a-z]+( [a-z]+)*$/.test(n)) used.add(n);
    }
  }
  assert.ok(used.size >= 8, `found only ${used.size} property names in patterns.md`);
  for (const n of used) assert.ok(doc.includes(`\`${n}\``), `patterns.md uses \`${n}\`, which components.md does not name`);
});

// Each skill is installed on its own, so each carries a copy of the notes. Edit both the same way.
test('the two figwright-notes.md files are byte-identical', () => {
  const [system, screens] = SKILLS.map((name) =>
    fs.readFileSync(path.join(skillsDir, name, 'references', 'figwright-notes.md')),
  );
  assert.ok(system.equals(screens), 'skills/*/references/figwright-notes.md differ: make both copies the same');
});
