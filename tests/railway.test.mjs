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
    // Along the line, not by x: the West Line now turns north just east of the crossing.
    const { from, to } = west.plan.crossings.find((c) => c.id === 'road');
    const onIt = west.s + plan.LONG_LENGTH / 2 > from && west.s - plan.LONG_LENGTH / 2 < to;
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

test('a lowered barrier stops a car at either crossing from both sides, without holding the train', () => {
  const half = 1.8;
  for (const { id, box } of plan.CROSSINGS) {
    for (const side of [1, -1]) {
      const edge = side === 1 ? box.maxZ : box.minZ;
      const car = { x: box.minX + 2.5, z: edge + side * 9, yaw: side === 1 ? Math.PI : 0, halfWidth: 0.9, halfLength: half };
      let lowered = 1;
      const drive = () => {
        for (let i = 0; i < 200; i++) {
          const pose = { ...car, z: car.z - side * 0.2 };
          if (!plan.barrierStops(pose, car, () => lowered)) car.z = pose.z;
        }
      };
      drive();
      const nose = (car.z - edge) * side - half;
      assert.ok(nose > plan.BARRIER_OFFSET - 0.01 && nose < plan.BARRIER_OFFSET + 0.3, `${id}: stops at the arm`);
      assert.ok(!plan.fouls(car.x, car.z, half, id), `${id}: a waiting car does not hold the train`);
      lowered = 0;
      drive();
      assert.ok((car.z - (side === 1 ? box.minZ : box.maxZ)) * side < -plan.BARRIER_OFFSET, `${id}: drives over once it lifts`);
    }
    const caught = { x: box.minX + 2.5, z: (box.minZ + box.maxZ) / 2, yaw: 0, halfWidth: 0.9, halfLength: half };
    for (let z = caught.z; z < box.maxZ + 6; z += 0.2) {
      assert.ok(!plan.barrierStops({ ...caught, z: z + 0.2 }, { ...caught, z }, () => 1), `${id}: a car between the arms can leave`);
    }
  }
});

test('an arm that comes down on a car does not hold it there while the train waits', () => {
  const half = 1.8;
  for (const { id, box } of plan.CROSSINGS) {
    for (const side of [1, -1]) {
      const edge = side === 1 ? box.maxZ : box.minZ;
      // Nose half a metre past the arm line, the middle of the car still outside it.
      const start = edge + side * (plan.BARRIER_OFFSET - 0.5 + half);
      const car = { x: box.minX + 2.5, z: start, yaw: side === 1 ? Math.PI : 0, halfWidth: 0.9, halfLength: half };
      assert.ok(plan.fouls(car.x, car.z, half, id), `${id}: the train waits for this car`);
      for (let i = 0; i < 200; i++) {
        const pose = { ...car, z: car.z - side * 0.2 };
        if (!plan.barrierStops(pose, car, () => 1)) car.z = pose.z;
      }
      assert.ok(!plan.fouls(car.x, car.z, half, id), `${id}: it drives on and clears the line`);
    }
  }
});

test('a car under an arm that the train is not waiting for is still held', () => {
  const half = 1.8;
  for (const { id, box } of plan.CROSSINGS) {
    for (const side of [1, -1]) {
      const edge = side === 1 ? box.maxZ : box.minZ;
      // Nose touching the outer part of the arm, short of the line the train watches.
      const z = edge + side * (plan.BARRIER_OFFSET + half);
      const car = { x: box.minX + 2.5, z, yaw: side === 1 ? Math.PI : 0, halfWidth: 0.9, halfLength: half };
      assert.ok(!plan.fouls(car.x, car.z, half, id), `${id}: the train does not wait for this car`);
      assert.ok(plan.barrierStops({ ...car, z: z - side * 0.2 }, car, () => 1), `${id}: it may not drive on`);
      assert.ok(!plan.barrierStops({ ...car, z: z + side * 0.2 }, car, () => 1), `${id}: it may back away`);
    }
  }
});
