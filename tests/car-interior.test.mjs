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
const { CABINS, driveReadout } = await import('../src/game/vehicles/interior/specs.ts');
const { VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');

test('every road vehicle has a cabin that fits inside it, with the eye under the roof', () => {
  for (const [kind, spec] of Object.entries(VEHICLES)) {
    const cabin = CABINS[kind];
    assert.ok(cabin, `${kind} has no cabin`);
    const [halfWidth, , halfLength] = spec.halfExtents;
    assert.ok(cabin.width / 2 <= halfWidth && cabin.screen <= halfLength, `${kind}: cabin is bigger than the vehicle`);
    assert.ok(cabin.eye.y < cabin.roof - 0.15 && Math.abs(cabin.eye.x) < cabin.width / 2 - 0.2, `${kind}: eye is outside the cabin`);
    assert.ok(cabin.eye.z < cabin.screen - 0.8, `${kind}: eye is up against the glass`);
  }
});

test('the dashboard reads the car it is in', () => {
  assert.deepEqual(driveReadout(0), { kmh: 0, gear: 'N' });
  assert.deepEqual(driveReadout(12.5), { kmh: 45, gear: 'D' });
  assert.deepEqual(driveReadout(-3), { kmh: 11, gear: 'R' });
});
