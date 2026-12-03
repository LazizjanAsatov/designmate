// Reads a W3C Design Tokens (DTCG) JSON file and resolves every alias.
// Returns { name, tokens: Map<path, { type, value, extensions }> }.
import fs from 'node:fs';
import path from 'node:path';

const ALIAS = /^\{([^{}]+)\}$/;

function collect(node, trail, inheritedType, out) {
  if (node === null || typeof node !== 'object' || Array.isArray(node)) return;
  const type = node.$type ?? inheritedType;
  if ('$value' in node) {
    out.set(trail.join('.'), { type, value: node.$value, extensions: node.$extensions });
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    collect(child, [...trail, key], type, out);
  }
}

function resolveValue(value, owner, raw, stack) {
  if (typeof value === 'string') {
    const m = ALIAS.exec(value);
    if (!m) return value;
    const target = m[1];
    const entry = raw.get(target);
    if (!entry) throw new Error(`Unknown alias {${target}} used by ${owner}. No token has the path ${target}.`);
    if (stack.includes(target)) {
      throw new Error(`Alias loop: ${[...stack, target].join(' -> ')}`);
    }
    return resolveValue(entry.value, target, raw, [...stack, target]);
  }
  if (Array.isArray(value)) return value.map((v) => resolveValue(v, owner, raw, stack));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, resolveValue(v, owner, raw, stack)]),
    );
  }
  return value;
}

export function loadTheme(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error(`Cannot read ${file} as JSON: ${e.message}`);
  }
  const raw = new Map();
  collect(json, [], undefined, raw);
  const tokens = new Map();
  for (const [p, entry] of raw) {
    tokens.set(p, {
      type: entry.type,
      value: resolveValue(entry.value, p, raw, [p]),
      extensions: entry.extensions,
    });
  }
  const name = path.basename(file).replace(/\.tokens\.json$/i, '').replace(/\.json$/i, '');
  return { name, tokens };
}
