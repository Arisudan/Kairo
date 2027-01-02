import assert from 'node:assert/strict';
import { test } from 'node:test';

const { ambienceMix, surfaceAt } = await import('../src/game/kallara/audio/soundscape.ts');

test('birds by day, insects by night, neither drowns the other', () => {
  const day = ambienceMix(12, 'clear', false);
  const night = ambienceMix(23, 'clear', false);
  assert.ok(day.amb_birds > 0 && day.amb_night === 0);
  assert.ok(night.amb_night > 0 && night.amb_birds === 0);
});

test('rain is heard in rain and storm only, and a cave muffles it', () => {
  assert.equal(ambienceMix(12, 'clear', false).amb_rain, 0);
  assert.ok(ambienceMix(12, 'storm', false).amb_rain_heavy > 0);
  assert.ok(ambienceMix(12, 'rain', true).amb_rain < ambienceMix(12, 'rain', false).amb_rain / 5);
});

test('a footstep sounds like the ground under it', () => {
  assert.equal(surfaceAt('beach', 1.8, null), 'sand');
  assert.equal(surfaceAt('forest', 5, null), 'leaves');
  assert.equal(surfaceAt('rock', 40, null), 'stone');
  assert.equal(surfaceAt('lake', 4, 6), 'water');
});
