import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRINT_SECONDS, stamina } from '../src/game/characters/locomotion.ts';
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

test('breath runs out after a long sprint and comes back with rest', () => {
  let breath = { level: 1, spent: false };
  for (let t = 0; t < SPRINT_SECONDS + 1; t += 0.1) breath = stamina(breath.level, breath.spent, true, 0.1);
  assert.ok(breath.spent && breath.level < 0.25);
  for (let t = 0; t < 2; t += 0.1) breath = stamina(breath.level, breath.spent, false, 0.1);
  assert.ok(!breath.spent && breath.level >= 0.25);
});

test('the later settings are kept within range too', () => {
  assert.deepEqual(parseTouchPrefs('{"stick":9,"lift":-4,"sprintHold":"yes"}'), { ...DEFAULT_TOUCH_PREFS, stick: 1.5, lift: 0 });
});

test('a more sensitive stick answers the same thumb more strongly, the same way and within its ring', () => {
  const [low, usual, high] = [0.6, 1, 1.5].map((sensitivity) => stickVector(12, -16, 40, sensitivity));
  const strength = (s) => Math.hypot(s.x, s.y);
  assert.ok(strength(low) < strength(usual) && strength(usual) < strength(high));
  assert.deepEqual(usual, stickVector(12, -16, 40));
  for (const s of [low, usual, high]) assert.ok(Math.abs(s.x / s.y - 12 / 16) < 1e-9 && s.x > 0, 'the direction changed');
  // Full speed takes the travel divided by the setting, and the knob never leaves its ring.
  for (const sensitivity of [0.6, 1.5]) {
    assert.ok(strength(stickVector(40 / sensitivity - 0.5, 0, 40, sensitivity)) < 1);
    assert.equal(strength(stickVector(40 / sensitivity + 0.5, 0, 40, sensitivity)), 1);
    assert.equal(stickVector(400, 0, 40, sensitivity).knobX, 40);
    assert.equal(stickVector((40 / sensitivity) * DEADZONE * 0.9, 0, 40, sensitivity).x, 0, 'a resting thumb moved someone');
  }
});
