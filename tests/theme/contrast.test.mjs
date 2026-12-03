import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio } from '../../scripts/theme/contrast.mjs';

test('black on white is 21:1', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) <= 0.01);
});

test('#777777 on white is about 4.48:1', () => {
  assert.ok(Math.abs(contrastRatio('#777777', '#ffffff') - 4.48) <= 0.01);
});

test('order of the two colours does not matter', () => {
  assert.equal(contrastRatio('#123456', '#fedcba'), contrastRatio('#fedcba', '#123456'));
});

test('short hex and upper case are accepted', () => {
  assert.ok(Math.abs(contrastRatio('#000', '#FFF') - 21) <= 0.01);
});
