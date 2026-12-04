// Removing a folder that a program still holds, such as the files of a running Figwright server:
// a few quick tries of the whole removal, then setup's advice. A pretend rm and sleep stand in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removePath, removeWithRetry } from '../../scripts/setup/artifacts.mjs';

const path = join(tmpdir(), 'designmate-no-such-folder', 'mcp');

// An rm that fails with `codes` in turn and then succeeds, and a sleep that only counts.
function pretend(...codes) {
  const fake = { calls: [], waits: [] };
  fake.remove = async (target, options) => {
    fake.calls.push(options);
    const code = codes[fake.calls.length - 1];
    if (code) throw Object.assign(new Error(`${code}: pretend`), { code });
  };
  fake.wait = async (ms) => {
    fake.waits.push(ms);
  };
  return fake;
}

test('a file that stays locked: 3 tries in all, under 2 s of waits, then the advice to close programs', async () => {
  const fake = pretend('EPERM', 'EPERM', 'EPERM', 'EPERM', 'EPERM', 'EPERM');
  await assert.rejects(removePath(path, fake), (error) => {
    assert.equal(error.name, 'SetupError');
    assert.equal(error.message, `Could not remove ${path}: EPERM.`);
    assert.match(error.hints.join('\n'), /Close programs that may be using it \(such as Claude Code or Figma\)/);
    return true;
  });
  assert.equal(fake.calls.length, 3);
  // No maxRetries: a recursive rm would apply it again at every folder level.
  for (const options of fake.calls) assert.deepEqual(options, { recursive: true, force: true });
  assert.ok(fake.waits.reduce((sum, ms) => sum + ms, 0) < 2000, `waits: ${fake.waits.join(', ')} ms`);
});

test('a brief lock: the next try removes it', async () => {
  const fake = pretend('EBUSY');
  await removePath(path, fake);
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.waits.length, 1);
});

test('an error that waiting cannot fix is thrown at once', async () => {
  const fake = pretend('ENAMETOOLONG');
  await assert.rejects(removeWithRetry(path, fake), { code: 'ENAMETOOLONG' });
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(fake.waits, []);
});
