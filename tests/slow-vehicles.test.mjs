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
const { TrafficManager } = await import('../src/game/vehicles/TrafficManager.ts');
const { MOVING_SPEED, OBSTACLE_SPEED, SWEEP_SECONDS } = await import('../src/game/vehicles/speeds.ts');
const { CELL, CrowdSim, STRIDE } = await import('../src/game/crowd/CrowdSim.ts');
const { inCar } = await import('../src/game/npcs/standingCars.ts');
const { Group, Vector3 } = await import('three');

const car = (vx, vz, over = {}) => ({
  id: 'c', kind: 'sedan', group: new Group(), wheels: [], position: new Vector3(0, 0, 0), yaw: 0,
  speed: 8, vx, vz, occupiedByPlayer: false, ...over,
});
const boxes = (...cars) => {
  const traffic = new TrafficManager();
  traffic.cars.push(...cars);
  return traffic.standingBoxes();
};
const [still] = boxes(car(0, 0));

test('stopped, creeping and reversing cars take up ground; faster ones do not', () => {
  for (const speed of [0, MOVING_SPEED - 0.01, MOVING_SPEED, MOVING_SPEED + 0.01, OBSTACLE_SPEED - 0.01]) {
    for (const [vx, vz] of [[0, speed], [0, -speed], [speed, 0], [-speed, 0]]) assert.equal(boxes(car(vx, vz)).length, 1, `${vx}, ${vz}`);
  }
  for (const speed of [OBSTACLE_SPEED, 8]) {
    for (const [vx, vz] of [[0, speed], [0, -speed], [speed, 0]]) assert.equal(boxes(car(vx, vz)).length, 0, `${vx}, ${vz}`);
  }
});

test('the box reaches the way the car is going, forwards or back, and nowhere else', () => {
  const [ahead] = boxes(car(0, 1));
  assert.deepEqual(ahead, { ...still, maxZ: still.maxZ + SWEEP_SECONDS });
  const [back] = boxes(car(0, -1));
  assert.deepEqual(back, { ...still, minZ: still.minZ - SWEEP_SECONDS });
});

test('the car the player is driving counts too, so long as it is slow', () => {
  assert.equal(boxes(car(0, 1, { occupiedByPlayer: true })).length, 1);
  assert.equal(boxes(car(0, 5, { occupiedByPlayer: true })).length, 0);
});

// An open field of 40 by 40 one-metre cells, and one commuter walking east along z = 20.
const cols = 40;
const grid = { minX: 0, minZ: 0, size: 1, cols, rows: cols, cells: new Uint8Array(cols * cols).fill(CELL.OPEN), gates: new Uint8Array(cols * cols) };
const zone = [{ id: 't', x: 5, z: 20, radius: 0, count: 1, mix: [1, 0, 0, 0] }];
const bench = [{ id: 'b', kind: 'desk', x: 30.5, z: 20.5, yaw: 0, archetypes: [0], anim: 3, seconds: 600 }];

/** Walks the person while `drive(t, p)` says how the car stands; fails if they walk into it. */
function run(drive, seconds) {
  const sim = new CrowdSim(grid, bench, zone);
  const input = (standing, vehicles = new Float32Array(0)) =>
    ({ x: 10, z: 10, hour: 12, vehicles, signals: new Uint8Array(16).fill(3), crossingClosed: false, standing });
  sim.step(0, input([]));
  const at = () => ({ x: sim.buffer[0 * STRIDE], z: sim.buffer[0 * STRIDE + 1] });
  const traffic = new TrafficManager();
  let steppedOut = true;
  for (let t = 0; t < seconds; t += 1 / 15) {
    const c = drive(t, at());
    traffic.cars = c ? [c] : [];
    const standing = traffic.standingBoxes();
    const before = at();
    sim.step(1 / 15, input(standing, c ? Float32Array.of(c.position.x, c.position.z, c.vx, c.vz) : new Float32Array(0)));
    const inside = (p) => standing.some((o) => p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ);
    // A car may roll over someone; nobody may walk into one.
    if (!inside(before)) assert.ok(!inside(at()), `walked into the car at t=${t.toFixed(1)}`);
    else steppedOut = false;
    if (!inCar(standing, at().x, at().z)) steppedOut = true;
  }
  return { end: at(), steppedOut };
}
const atBench = (p) => Math.hypot(p.x - 30.5, p.z - 20.5) < 0.1;

for (const [name, vz] of [['creeping', 0.8], ['reversing', -0.8]]) {
  test(`a car ${name} across the walk is not walked into`, () => {
    const start = 20 - vz * 14;
    const { end } = run((t) => car(0, vz, { position: new Vector3(18, 0, start + vz * t) }), 60);
    assert.ok(atBench(end), `ended at ${end.x}, ${end.z}`);
  });
}

test('a car creeping up to someone is stepped away from', () => {
  let z = null;
  const { steppedOut, end } = run((t, p) => {
    if (t < 6) return null;
    z ??= p.z - 3;
    z += 1 / 15;
    return car(0, 1, { position: new Vector3(p.x, 0, z) });
  }, 20);
  assert.ok(steppedOut, `still under it at ${end.x}, ${end.z}`);
});

test('a car that stops and starts across the walk holds nobody up for good', () => {
  const { end } = run((t) => {
    if (t > 40) return null;
    const vz = Math.floor(t) % 2 ? 0 : OBSTACLE_SPEED - 0.1;
    return car(0, vz, { position: new Vector3(18, 0, 16 + Math.floor((t + 1) / 2) * 0.2) });
  }, 90);
  assert.ok(atBench(end), `ended at ${end.x}, ${end.z}`);
});
