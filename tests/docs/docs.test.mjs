import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const docFiles = ['README.md'];
const docsDir = join(root, 'docs');
if (existsSync(docsDir)) {
  for (const f of readdirSync(docsDir)) if (f.endsWith('.md')) docFiles.push('docs/' + f);
}

function stripCode(text) {
  return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
}

test('the four doc files exist', () => {
  for (const f of ['README.md', 'docs/GUIDE.md', 'docs/PROMPTS.md', 'docs/MAINTAINING.md']) {
    assert.ok(existsSync(join(root, f)), `${f} is missing`);
  }
});

test('every relative link in README.md and docs/*.md resolves (links inside code blocks and inline code are ignored)', () => {
  const problems = [];
  for (const rel of docFiles) {
    const text = stripCode(read(rel));
    const re = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = re.exec(text))) {
      let target = m[1];
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      target = decodeURIComponent(target.split('#')[0]);
      if (!target) continue;
      const abs = resolve(dirname(join(root, rel)), target);
      if (!existsSync(abs)) problems.push(`${rel}: ${m[1]}`);
    }
  }
  assert.deepEqual(problems, [], 'broken links:\n' + problems.join('\n'));
});

test('README has the required words', () => {
  const text = read('README.md');
  for (const s of ['setup.ps1', 'setup.sh', 'Import plugin from manifest', 'Figwright', 'MIT']) {
    assert.ok(text.includes(s), `README.md lacks "${s}"`);
  }
});

test('no doc recommends npx -y @figwright/mcp@latest', () => {
  for (const rel of docFiles) {
    assert.ok(!read(rel).includes('npx -y @figwright/mcp@latest'), `${rel} mentions it`);
  }
});

test('PROMPTS.md has 8 to 12 prompts', () => {
  const n = (read('docs/PROMPTS.md').match(/^### /gm) || []).length;
  assert.ok(n >= 8 && n <= 12, `found ${n} prompts`);
});
