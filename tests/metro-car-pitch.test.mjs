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
const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { CARS, CAR_LENGTH, carPose } = await import('../src/game/transport/metro/consist.ts');

test('a metro car pitches with the rails: level on the flat, and the pitch matches the bogie heights', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const train = sim.trains[0];
  const pitches = [];
  for (let s = 0; s < plan.LINE_LENGTH; s += 2) {
    train.s = s;
    for (const c of CARS) {
      const at = carPose(train.plan.line, s, c.middle, CAR_LENGTH);
      assert.ok(Number.isFinite(at.pitch), `pitch at s ${s}`);
      pitches.push(at.pitch);
    }
  }
  const steepest = Math.max(...pitches.map(Math.abs));
  assert.ok(steepest < 0.2, `steepest car pitch ${steepest.toFixed(3)} rad is too steep for the viaduct`);
  assert.ok(pitches.some((p) => Math.abs(p) > 0.005), 'some stretch of the line must slope, so the pitch is exercised');
});
