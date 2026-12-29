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
const { along, RailSim } = await import('../src/game/transport/RailSim.ts');
const plan = await import('../src/data/railPlan.ts');
const { CROSSING, fouls } = plan;
const { TrafficManager, VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');
const { Vector3 } = await import('three');

/** Runs the network for `seconds`, calling `see` after every step. */
function run(sim, seconds, input = {}, see) {
  for (let t = 0; t < seconds; t += 0.05) {
    sim.step(0.05, input);
    see?.(t);
  }
}
const train = (sim, id) => sim.trains.find((t) => t.plan.id === id);

test('every train reaches every one of its stops and opens its doors there', () => {
  const sim = new RailSim(plan.RAIL_PLANS);
  const seen = new Map(sim.trains.map((t) => [t.plan.id, new Set()]));
  run(sim, 900, {}, () => {
    for (const t of sim.trains) {
      if (t.phase === 'dwell') seen.get(t.plan.id).add(t.stop);
      if (t.doors > 0) assert.ok(t.speed === 0 && Math.abs(t.s - t.plan.stops[t.stop].s) < 0.01, `${t.plan.id} has its doors open on the move`);
    }
  });
  for (const t of sim.trains) assert.equal(seen.get(t.plan.id).size, t.plan.stops.length, `${t.plan.id} missed a stop`);
});

test('only one train is out on the sea line at a time, and they take turns', () => {
  const sim = new RailSim(plan.RAIL_PLANS);
  const trips = { express: 0, local: 0 };
  const out = {};
  run(sim, 900, {}, () => {
    const away = ['express', 'local'].filter((id) => {
      const t = train(sim, id);
      return !(t.stop === 0 && t.phase !== 'running') && !(t.phase === 'closing' && t.stop === 0);
    });
    assert.ok(away.length <= 1, `${away.join(' and ')} are both out`);
    for (const id of ['express', 'local']) {
      if (away.includes(id) && !out[id]) trips[id]++;
      out[id] = away.includes(id);
    }
  });
  assert.ok(trips.express >= 2 && trips.local >= 2, JSON.stringify(trips));
});

test('metro trains on one track never run into each other', () => {
  const sim = new RailSim(plan.RAIL_PLANS);
  run(sim, 900, {}, () => {
    for (const a of sim.trains) {
      for (const b of sim.trains) {
        if (a === b || a.plan.line !== b.plan.line) continue;
        const gap = (b.s - a.s + a.plan.line.total) % a.plan.line.total;
        assert.ok(gap > plan.METRO_LENGTH + 2, `${a.plan.id} is ${gap.toFixed(1)} m behind ${b.plan.id}`);
      }
    }
  });
});

test('the west train stops short of someone on its line', () => {
  const sim = new RailSim(plan.RAIL_PLANS);
  const person = { x: -90, z: -112 };
  const t = train(sim, 'west');
  run(sim, 200, { person }, () => {
    const at = along(t.plan.line, t.s);
    assert.ok(at.x - plan.LONG_LENGTH / 2 > person.x - 1, `ran over them: rear at ${(at.x - plan.LONG_LENGTH / 2).toFixed(1)}`);
  });
  assert.ok(t.held);
});

test('road traffic never meets a train on the level crossing', () => {
  const traffic = new TrafficManager();
  const phys = { syncKinematicVehicle() {} };
  traffic.init(phys);
  const sim = new RailSim(plan.RAIL_PLANS);
  const west = train(sim, 'west');
  const far = new Vector3(900, 0, 900);
  let crossed = 0;
  let passes = 0;
  let there = false;
  run(sim, 2400, { fouled: () => traffic.cars.some((c) => fouls(c.position.x, c.position.z, VEHICLES[c.kind].halfExtents[2])) }, (t) => {
    traffic.crossingClosed = sim.crossings.get('road').closed;
    traffic.update(0.05, phys, far);
    crossed += traffic.cars.filter((c) => fouls(c.position.x, c.position.z, 0)).length;
    const x = along(west.plan.line, west.s).x;
    const onIt = x + plan.LONG_LENGTH / 2 > CROSSING.minX && x - plan.LONG_LENGTH / 2 < CROSSING.maxX;
    if (onIt && !there) passes++;
    there = onIt;
    if (!onIt) return;
    assert.equal(sim.crossings.get('road').barrier, 1, 'barriers up under the train');
    for (const c of traffic.cars) {
      const half = VEHICLES[c.kind].halfExtents[2];
      assert.ok(!(c.position.x > CROSSING.minX && c.position.x < CROSSING.maxX && Math.abs(c.position.z + 112) < 1.4 + half),
        `${c.id} on the line at ${t.toFixed(0)} s`);
    }
  });
  assert.ok(passes >= 6 && crossed > 0, `${passes} trains, ${crossed} car steps on the crossing`);
});

test('the Island trains cross the cargo road only behind lowered barriers, and wait for a car on it', () => {
  const box = plan.CROSSINGS.find((c) => c.id === 'cargo').box;
  const trains = ['express', 'local'];
  const onIt = (sim, id) => {
    const t = train(sim, id);
    const x = along(t.plan.line, t.s).x;
    return x + plan.LONG_LENGTH / 2 > box.minX && x - plan.LONG_LENGTH / 2 < box.maxX;
  };
  const clearRoad = new RailSim(plan.RAIL_PLANS);
  const passed = new Set();
  run(clearRoad, 600, {}, () => {
    for (const id of trains.filter((t) => onIt(clearRoad, t))) {
      passed.add(id);
      assert.equal(clearRoad.crossings.get('cargo').barrier, 1, `${id}: barriers up under the train`);
    }
  });
  assert.deepEqual([...passed].sort(), trains);

  const car = { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 };
  assert.ok(fouls(car.x, car.z, 1.8, 'cargo') && !fouls(car.x, car.z, 1.8));
  const blocked = new RailSim(plan.RAIL_PLANS);
  run(blocked, 600, { fouled: (id) => fouls(car.x, car.z, 1.8, id) }, () => {
    for (const id of trains) assert.ok(!onIt(blocked, id), `${id} ran into the car`);
  });
});
