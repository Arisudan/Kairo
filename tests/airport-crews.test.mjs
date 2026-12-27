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
const { AirportOps } = await import('../src/game/transport/AirportOps.ts');
const { Dispatch } = await import('../src/game/transport/Dispatch.ts');
const { CARGO_RUNS, DELIVERY_RUNS, deliveryRun } = await import('../src/data/deliveryRuns.ts');
const { CREW_BASE, STANDS, STAND_Z } = await import('../src/data/airportPlan.ts');
const { isOnLand } = await import('../src/game/world/land.ts');

test('crews turn out for an emergency, reach the aircraft and go home again', () => {
  const tour = new AirportOps();
  const dispatch = new Dispatch();
  const calls = [];
  let reached = false;
  for (let t = 0; t < 400; t += 0.1) {
    const flight = tour.update(0.1);
    dispatch.update(0.1, flight, null);
    const call = dispatch.announcement();
    if (call) calls.push(call);
    const { x, z } = dispatch.poses.fire;
    if (dispatch.emergency && flight.atGate !== null) reached ||= Math.hypot(x - STANDS[1], z - STAND_Z) < 25;
  }
  assert.ok(reached, 'the fire truck never reached the stand');
  assert.equal(dispatch.emergency, false);
  assert.equal(calls.length, 2, calls.join(' | '));
  assert.ok(Math.hypot(dispatch.poses.fire.x - CREW_BASE.x, dispatch.poses.fire.z - CREW_BASE.z) < 0.5);
});

test('security drives up to a trespasser without running them over, then goes back', () => {
  const dispatch = new Dispatch();
  const parked = new AirportOps().update(0.1);
  const intruder = { x: 0, z: -792 };
  for (let t = 0; t < 20; t += 0.1) dispatch.update(0.1, parked, intruder);
  const near = Math.hypot(dispatch.poses.security.x - intruder.x, dispatch.poses.security.z - intruder.z);
  assert.ok(near > 3 && near < 6, `${near.toFixed(1)} m away`);
  for (let t = 0; t < 20; t += 0.1) dispatch.update(0.1, parked, null);
  assert.ok(Math.hypot(dispatch.poses.security.x - CREW_BASE.x, dispatch.poses.security.z - (CREW_BASE.z + 12)) < 0.5);
});

test('every cargo contract is a known run that ends on land and costs no planks', () => {
  for (const run of CARGO_RUNS) {
    assert.equal(deliveryRun(run.id), run, run.id);
    assert.ok(isOnLand(run.x, run.z), run.id);
    assert.equal(run.planks, 0);
    assert.ok(!DELIVERY_RUNS.some((other) => other.id === run.id));
  }
});
