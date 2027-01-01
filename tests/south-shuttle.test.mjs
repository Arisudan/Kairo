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

const DT = 0.05;

test('the south shuttle is its own train, kept out of the M1 until it is drawn', () => {
  assert.ok(!plan.M1_TRAINS.some((t) => t.id === plan.SOUTH_TRAIN.id));
  assert.equal(plan.SOUTH_STOPS.length, 2);
});

test('the south shuttle runs out and back between its buffers, stopping at the platform both ways', () => {
  const sim = new RailSim([plan.SOUTH_TRAIN]);
  const [train] = sim.trains;
  const loop = plan.SOUTH_TRAIN.line.total;
  const stopped = new Set();
  const half = loop / 2;
  let onOut = false, onBack = false;
  let minS = Infinity, maxS = -Infinity;
  for (let t = 0; t < 600; t += DT) {
    sim.step(DT);
    if (train.phase === 'dwell') stopped.add(train.stop);
    minS = Math.min(minS, train.s);
    maxS = Math.max(maxS, train.s);
    assert.ok(train.s >= 0 && train.s <= loop, `train left its track at ${train.s}`);
    // Out runs the first half of the loop, back the second: visiting both is a turn at each buffer.
    if (train.s < half) onOut = true;
    else onBack = true;
  }
  assert.deepEqual([...stopped].sort(), [0, 1], 'it must stop at the platform in both directions');
  assert.ok(onOut && onBack, 'it must run out and come back');
  assert.ok(minS < 1 && maxS > loop - 1, `it must reach both buffers: ${minS.toFixed(1)}..${maxS.toFixed(1)}`);
});

test('the south shuttle runs in the rail network, and the metro draws its cars', async () => {
  const rail = await import('../src/data/railPlan.ts');
  assert.ok(rail.RAIL_PLANS.some((t) => t.id === plan.SOUTH_TRAIN.id), 'the shuttle is not in the rail network');
  const { Metro } = await import('../src/game/transport/metro/Metro.ts');
  const sim = new RailSim(rail.RAIL_PLANS);
  const metro = new Metro(sim);
  assert.equal(metro.shuttle.length, 1, 'the metro must draw the shuttle');
});
