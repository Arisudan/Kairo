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
const rail = await import('../src/data/railPlan.ts');
const { along } = await import('../src/game/transport/RailSim.ts');
const { TERMINAL } = await import('../src/data/airportPlan.ts');

const at = (id) => along(rail.SHUTTLE_LINE, rail.SHUTTLE_STOPS.find((s) => s.id === id).s);

test('the airport shuttle is one of the rail trains', () => {
  assert.equal(rail.SHUTTLE_TRAINS.length, 1);
  assert.ok(rail.RAIL_PLANS.includes(rail.SHUTTLE_TRAINS[0]));
});

test('the shuttle stops by the airport terminal', () => {
  const p = at('shuttle-terminal');
  assert.ok(p.x > TERMINAL.minX && p.x < TERMINAL.maxX, `x ${p.x} is off the terminal`);
  assert.ok(Math.abs(p.z - TERMINAL.maxZ) < 30, `z ${p.z} is more than 30 m from the terminal`);
});

test('the shuttle also stops at the Airport Road stop on the metro ring', () => {
  const stop = rail.METRO_STOPS.find((m) => m.id === 'airport');
  const p = at('shuttle-road');
  assert.ok(Math.hypot(p.x - stop.at[0], p.z - stop.at[1]) < 20, `shuttle stop ${p.x},${p.z} is away from ${stop.at}`);
});

test('every shuttle stop lies on its line', () => {
  for (const s of rail.SHUTTLE_STOPS) {
    assert.ok(s.s > 0 && s.s < rail.SHUTTLE_LINE.total, `${s.id} is off the line`);
  }
});
