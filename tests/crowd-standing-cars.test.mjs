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
const { ARCHETYPE, CELL, CrowdSim, STATE, STRIDE } = await import('../src/game/crowd/CrowdSim.ts');
const { inCar } = await import('../src/game/npcs/standingCars.ts');

// An open field of 40 by 40 one-metre cells, and one commuter in it.
const cols = 40;
const grid = { minX: 0, minZ: 0, size: 1, cols, rows: cols, cells: new Uint8Array(cols * cols).fill(CELL.OPEN), gates: new Uint8Array(cols * cols) };
const zone = [{ id: 't', x: 5, z: 20, radius: 0, count: 1, mix: [1, 0, 0, 0] }];
const bench = [{ id: 'b', kind: 'desk', x: 30.5, z: 20.5, yaw: 0, archetypes: [ARCHETYPE.COMMUTER], anim: 3, seconds: 600 }];
const input = (standing, over = {}) => ({
  x: 0, z: 0, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16).fill(3), crossingClosed: false, standing, ...over,
});
/** A car across the walk, with its middle at (x, z). */
const car = (x, z = 20, halfX = 1, halfZ = 2.2) => ({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
const at = (sim, id = 0) => ({ x: sim.buffer[id * STRIDE], z: sim.buffer[id * STRIDE + 1] });
const inside = (o, p) => p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ;

/** Steps the person; `cars` may be a function of time. Fails if they walk into one. */
function run(sim, cars, seconds, over, see) {
  sim.step(0, input([]));
  for (let t = 0; t < seconds; t += 1 / 15) {
    const standing = typeof cars === 'function' ? cars(t) : cars;
    const before = at(sim);
    sim.step(1 / 15, input(standing, over));
    for (const o of standing) assert.ok(inside(o, before) || !inside(o, at(sim)), `walked into a car at t=${t.toFixed(1)}`);
    see?.(t);
  }
}
const fresh = (object = bench) => new CrowdSim(grid, object, zone);
const atBench = (sim) => Math.hypot(at(sim).x - 30.5, at(sim).z - 20.5) < 0.1;
// Watch from nearby, so that the person thinks on every step.
const near = { x: 10, z: 10 };

test('the walk passes where the car will stand', () => {
  const sim = fresh();
  let crossed = false;
  run(sim, [], 40, near, () => { crossed ||= inside(car(18), at(sim)); });
  assert.ok(crossed && atBench(sim));
});

test('someone walks round a standing car', () => {
  const sim = fresh();
  run(sim, [car(18)], 60, near);
  assert.ok(atBench(sim), `ended at ${at(sim).x}, ${at(sim).z}`);
});

test('distant people, updating less often, still walk round it', () => {
  const sim = fresh();
  run(sim, [car(18)], 90, { x: 500, z: 500 });
  assert.ok(atBench(sim), `ended at ${at(sim).x}, ${at(sim).z}`);
});

test('a car stopping over someone is stepped out of', () => {
  const sim = fresh();
  let parked = null;
  run(sim, (t) => {
    if (t >= 6 && !parked) parked = car(at(sim).x, at(sim).z);
    return parked ? [parked] : [];
  }, 12, near);
  assert.ok(parked && !inCar([parked], at(sim).x, at(sim).z), `still at ${at(sim).x}, ${at(sim).z}`);
});

test('a place under a car is given up, and its holder freed, without going in', () => {
  const sim = fresh();
  let gaveUp = false;
  run(sim, [car(30.5, 20.5)], 60, near, () => { gaveUp ||= sim.state[0] === STATE.USE && sim.holder[0] === -1; });
  assert.ok(gaveUp);
});

test('once the car drives off they go on their way', () => {
  const sim = fresh();
  // Shuts the whole field from side to side.
  const wall = car(18, 20, 1, 40);
  let held = 0;
  run(sim, (t) => (t < 20 ? [wall] : []), 90, near, (t) => { if (t < 20) held = Math.max(held, at(sim).x); });
  assert.ok(held < wall.minX, `got to ${held}`);
  assert.ok(atBench(sim), `ended at ${at(sim).x}, ${at(sim).z}`);
});

test('many people and several cars: nobody walks in, and the town keeps moving', () => {
  const crowd = new CrowdSim(grid, [], [{ id: 't', x: 20, z: 20, radius: 15, count: 60, mix: [1, 0, 0, 0] }]);
  const cars = [car(12), car(20, 14, 2.2, 1), car(28, 26)];
  const inCars = () => new Set([...Array(crowd.count).keys()].filter((id) => cars.some((o) => inside(o, at(crowd, id)))));
  let walked = 0;
  let before = null;
  for (let t = 0; t < 90; t += 1 / 15) {
    const standing = t < 20 ? [] : cars;
    const was = before;
    const covered = was ? inCars() : new Set();
    crowd.step(1 / 15, input(standing, near));
    before = [...Array(crowd.count).keys()].map((id) => at(crowd, id));
    if (t < 25) continue;
    for (const id of inCars()) assert.ok(covered.has(id), `${id} walked into a car at t=${t.toFixed(1)}`);
    before.forEach((p, id) => { walked += Math.hypot(p.x - was[id].x, p.z - was[id].z); });
  }
  assert.equal(inCars().size, 0);
  assert.ok(walked > 500, `only ${walked.toFixed(0)} m walked`);
});

test('on a long walk, the way round a car rejoins the old route', () => {
  const wide = 200;
  const open = { minX: 0, minZ: 0, size: 1, cols: wide, rows: wide, cells: new Uint8Array(wide * wide).fill(CELL.OPEN), gates: new Uint8Array(wide * wide) };
  const sim = new CrowdSim(open, [{ ...bench[0], x: 150.5 }], zone);
  const searches = [];
  const find = sim.findPath.bind(sim);
  sim.findPath = (...args) => { searches.push(args); return find(...args); };
  run(sim, [car(40)], 200, near);
  assert.ok(Math.hypot(at(sim).x - 150.5, at(sim).z - 20.5) < 0.1, `ended at ${at(sim).x}, ${at(sim).z}`);
  const detours = searches.filter((args) => args[3]?.length);
  assert.ok(detours.length > 0);
  // Each goes only just past the car, not to the far end of the walk, and is bounded.
  for (const [, to, , , limit] of detours) assert.ok((to % wide) < 50 && limit < wide * wide, `searched to column ${to % wide}, ${limit} cells`);
});
