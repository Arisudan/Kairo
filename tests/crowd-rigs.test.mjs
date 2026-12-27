import assert from 'node:assert/strict';
import { test } from 'node:test';

const { pickNear, SLACK } = await import('../src/game/crowd/pickNear.ts');

const at = (...pairs) => new Map(pairs);

test('the nearest people in range get the detailed figures, up to the limit', () => {
  assert.deepEqual(pickNear(at([1, 9], [2, 3], [3, 20], [4, 6]), [], 2, 14), [2, 4]);
});

test('someone who has one keeps it just past the range, and nobody nearer takes it', () => {
  assert.deepEqual(pickNear(at([1, 14 + SLACK], [2, 1]), [1], 1, 14), [1]);
  assert.deepEqual(pickNear(at([1, 14 + SLACK + 0.1], [2, 1]), [1], 1, 14), [2]);
  assert.deepEqual(pickNear(at([2, 1]), [1], 2, 14), [2], 'someone who went indoors');
});
