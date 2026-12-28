import test from 'node:test';
import assert from 'node:assert/strict';
import { DEADZONE, DEFAULT_TOUCH_PREFS, parseTouchPrefs, stickVector } from '../src/game/ui/touchInput.ts';

test('a resting thumb moves nobody, and movement starts from nothing', () => {
  for (const dx of [0, 40 * DEADZONE * 0.9]) assert.equal(stickVector(dx, 0, 40).x, 0);
  assert.ok(stickVector(40 * (DEADZONE + 0.01), 0, 40).x < 0.02);
  assert.deepEqual(stickVector(0, 0, 40), { x: 0, y: 0, knobX: 0, knobY: 0, sprint: false });
});

test('a diagonal is no faster than straight, and up is forward', () => {
  const s = stickVector(400, -400, 40);
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-9);
  assert.ok(s.x > 0 && s.y > 0);
  assert.ok(Math.abs(Math.hypot(s.knobX, s.knobY) - 40) < 1e-9);
  assert.equal(s.sprint, true);
  assert.equal(stickVector(20, 0, 40).sprint, false);
});

test('stored touch settings are kept within range, and damage falls back to the defaults', () => {
  for (const raw of [null, '', '{', 'null', '7']) assert.deepEqual(parseTouchPrefs(raw), DEFAULT_TOUCH_PREFS);
  assert.deepEqual(parseTouchPrefs(JSON.stringify({ size: 9, opacity: 0, look: 'fast', invertY: true })),
    { ...DEFAULT_TOUCH_PREFS, size: 1.3, opacity: 0.4, invertY: true });
});
