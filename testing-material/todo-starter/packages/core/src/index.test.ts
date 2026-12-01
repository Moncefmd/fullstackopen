import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidPriority } from './index.ts';

test('isValidPriority accepts low, medium, and high', () => {
  assert.equal(isValidPriority('low'), true);
  assert.equal(isValidPriority('medium'), true);
  assert.equal(isValidPriority('high'), true);
  assert.equal(isValidPriority('urgent'), false);
});
