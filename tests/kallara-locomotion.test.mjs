import test from 'node:test';
import assert from 'node:assert/strict';
import { KallaraLocomotion } from '../src/game/kallara/player/KallaraLocomotion.ts';

test('locomotion transitions through idle, walk, jog, sprint, airborne, and landing by velocity', () => {
  const loco = new KallaraLocomotion();
  assert.equal(loco.update(0.016, 0.0, 0, true, 0, 0).state, 'idle');
  assert.equal(loco.update(0.016, 2.5, 0, true, 1, 0).state, 'walk');
  assert.equal(loco.update(0.016, 4.5, 0, true, 1, 0).state, 'jog');
  assert.equal(loco.update(0.016, 6.5, 0, true, 1, 0).state, 'sprint');
  assert.equal(loco.update(0.016, 4.0, 2.0, false, 1, 0).state, 'airborne');

  const landed = loco.update(0.016, 2.0, -5.0, true, 1, 0);
  assert.equal(landed.state, 'landing');
  assert.ok(landed.landingDip > 0.04);
});
