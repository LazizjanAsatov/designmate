#!/usr/bin/env node
// Usage: node scripts/build-theme.mjs <theme.tokens.json> --out <dir>
// Writes tokens.css, tailwind-theme.css and tokens.py into <dir>.
import fs from 'node:fs';
import path from 'node:path';
import { loadTheme } from './theme/load.mjs';
import { toCss, toTailwind, toPython } from './theme/emit.mjs';

const usage = 'Usage: node scripts/build-theme.mjs <theme.tokens.json> --out <dir>';

function main(argv) {
  let file = null;
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') out = argv[++i];
    else if (!file) file = argv[i];
    else return fail(`Unexpected argument: ${argv[i]}\n${usage}`);
  }
  if (!file || !out) return fail(usage);
  if (!fs.existsSync(file)) return fail(`Theme file not found: ${file}`);

  let theme;
  try {
    theme = loadTheme(file);
  } catch (e) {
    return fail(`[error] ${e.message}`);
  }
  fs.mkdirSync(out, { recursive: true });
  const files = {
    'tokens.css': toCss(theme),
    'tailwind-theme.css': toTailwind(theme),
    'tokens.py': toPython(theme),
  };
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(out, name), text);
    console.log(`[done] wrote ${path.join(out, name)}`);
  }
  return 0;
}

function fail(msg) {
  console.error(msg);
  return 1;
}

process.exitCode = main(process.argv.slice(2));
