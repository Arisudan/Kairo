import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { Railway } = await import('../src/game/transport/Railway.ts');
const { RAIL_PLANS } = await import('../src/data/railPlan.ts');

// Stops with no passenger exit yet: freight yards and quays, and the M1 stations, which live in metroPlan.ts.
const NO_EXIT = /^(goods-|m1-)/;

test('every passenger stop of every train resolves to a finite exit point', () => {
  const rail = new Railway(false);
  for (const plan of RAIL_PLANS) {
    for (const stop of plan.stops) {
      const spot = rail.exit(stop.id);
      if (NO_EXIT.test(stop.id)) continue;
      assert.ok(spot, `${plan.id} stop ${stop.id} has no exit`);
      assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.z), `${plan.id} stop ${stop.id} exit is not finite`);
    }
  }
});

test('an unknown stop id gives null instead of throwing', () => {
  const rail = new Railway(false);
  assert.equal(rail.exit('no-such-stop'), null);
});

test('stops with no exit yet return null rather than throwing', () => {
  const rail = new Railway(false);
  for (const plan of RAIL_PLANS) for (const stop of plan.stops) {
    if (NO_EXIT.test(stop.id)) assert.equal(rail.exit(stop.id), null, `${stop.id} should be null until it has an exit`);
  }
});
