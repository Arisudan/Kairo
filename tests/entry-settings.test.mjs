import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSettings, pixelRatioFor } from '../src/game/entry/settings.ts';

test('only known settings are read from storage', () => {
  assert.deepEqual(parseSettings('{"muted":false,"quality":"low","currency":9}'), { muted: false, quality: 'low' });
  assert.deepEqual(parseSettings('{"muted":"no","quality":"ultra"}'), {});
  assert.deepEqual(parseSettings('null'), {});
  assert.deepEqual(parseSettings('{oops'), {});
  assert.deepEqual(parseSettings(null), {});
});

test('lower graphics settings draw fewer pixels', () => {
  assert.equal(pixelRatioFor('high', 3, false), 2);
  assert.equal(pixelRatioFor('high', 3, true), 1.5);
  assert.equal(pixelRatioFor('medium', 3, false), 1.25);
  assert.equal(pixelRatioFor('low', 3, false), 1);
});
