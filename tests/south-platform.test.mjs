import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const plan = await import('../src/data/metroPlan.ts');
const { walkwayStep, onWalkway } = await import('../src/game/transport/metro/walkways.ts');

const central = plan.STATIONS[0];
const { FLOOR, PLATFORM, SOUTH_PLATFORM, SOUTH_STAIR } = plan;

test('a walker on the ground at the stair foot is taken up to the south platform', () => {
  // The ground plate at the foot of the stair, on the far side from the hall.
  let p = { x: central.x + (SOUTH_STAIR.u0 + SOUTH_STAIR.u1) / 2, y: FLOOR, z: central.z + SOUTH_STAIR.foot + 0.3 };
  assert.ok(onWalkway(p), 'the foot of the stair must take the walker on');
  const step = (dx, dz) => {
    const next = walkwayStep(p, dx, dz, 0.1);
    assert.ok(next, `the walker was stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} (y ${p.y.toFixed(2)})`);
    return next;
  };
  const platformMid = (SOUTH_PLATFORM.v0 + SOUTH_PLATFORM.v1) / 2;
  for (let i = 0; i < 2000 && p.z > central.z + platformMid; i++) p = step(0, -0.1);
  assert.ok(Math.abs(p.y - SOUTH_PLATFORM.top) < 0.05, `the platform is at ${p.y}, not ${SOUTH_PLATFORM.top}`);
  // Along the platform, away from the stair, at the platform's height.
  for (let i = 0; i < 300 && p.x > central.x - 20; i++) p = step(-0.1, 0);
  assert.ok(Math.abs(p.y - SOUTH_PLATFORM.top) < 0.05, `the platform is not level: ${p.y}`);
  assert.ok(onWalkway(p));
});
