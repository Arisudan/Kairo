import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headingTo, angleDiff, turnToward, approachSpeed, alignment, steerAround, smoothPath } from '../src/game/characters/locomotion.ts';

test('heading points a +Z rig along travel in all eight directions', () => {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const yaw = headingTo(Math.sin(a), Math.cos(a));
    assert.ok(Math.abs(angleDiff(yaw, a)) < 1e-9);
  }
  assert.equal(headingTo(0, 1), 0);
});

test('turning takes the short way and respects the rate limit', () => {
  const next = turnToward(3.0, -3.0, 0.016, 10);
  assert.ok(angleDiff(3.0, next) > 0, 'wraps through pi, not the long way');
  for (const dt of [0.016, 0.1, 0.5]) {
    assert.ok(Math.abs(angleDiff(0, turnToward(0, Math.PI - 0.01, dt, 8))) <= 8 * dt + 1e-9);
  }
  let yaw = 0;
  for (let i = 0; i < 200; i++) yaw = turnToward(yaw, 2.5, 0.016, 10);
  assert.ok(Math.abs(angleDiff(yaw, 2.5)) < 1e-3);
});

test('speed accelerates and brakes independently of frame size', () => {
  let a = 0;
  for (let i = 0; i < 10; i++) a = approachSpeed(a, 3, 0.01, 12, 18);
  assert.ok(Math.abs(a - approachSpeed(0, 3, 0.1, 12, 18)) < 1e-9);
  assert.equal(approachSpeed(3, 0, 1, 12, 18), 0);
  assert.equal(alignment(0, Math.PI), 0);
});

test('walkers meeting head on pass each other and keep progressing', () => {
  const a = { x: 0, z: 0 };
  const b = { x: 4, z: 0.001 };
  let closest = Infinity;
  for (let i = 0; i < 200; i++) {
    const [ax, az] = steerAround(a, 1, 0, [{ ...b }]);
    const [bx, bz] = steerAround(b, -1, 0, [{ ...a }]);
    assert.ok(ax > 0 && bx < 0, 'never pushed backwards');
    a.x += ax * 0.03; a.z += az * 0.03;
    b.x += bx * 0.03; b.z += bz * 0.03;
    closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
  }
  assert.ok(a.x > b.x, 'passed');
  assert.ok(closest > 0.5, `closest ${closest}`);
});

test('smoothing removes only waypoints with a clear straight line', () => {
  const path = [{ x: 1, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 1 }];
  assert.deepEqual(smoothPath({ x: 0, z: 0 }, path, () => true), [{ x: 2, z: 1 }]);
  assert.deepEqual(smoothPath({ x: 0, z: 0 }, path, () => false), path);
});
