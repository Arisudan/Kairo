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

const { inPath, overlap } = await import('../src/game/vehicles/footprint.ts');
const { footprintOf, TrafficManager } = await import('../src/game/vehicles/TrafficManager.ts');
const { OBSTACLE_SPEED, YIELD_GAP } = await import('../src/game/vehicles/speeds.ts');
const { ARCHETYPE, CELL, CrowdSim, STRIDE } = await import('../src/game/crowd/CrowdSim.ts');
const { JUNCTIONS } = await import('../src/game/traffic/junctions.ts');
const { IntersectionSystem } = await import('../src/game/traffic/signals.ts');
const { Vector3 } = await import('three');

const phys = { syncKinematicVehicle() {} };
const nowhere = new Vector3(5000, 0, 5000);
const DT = 1 / 15;

/** One sedan crawling east from x = 10 along z = 20, round a long loop. */
function creeping(speed = 1) {
  const traffic = new TrafficManager();
  const lane = { speed, waypoints: [[10, 20], [60, 20], [60, 60], [10, 60]].map(([x, z]) => new Vector3(x, 0.16, z)) };
  const car = traffic.addParked(phys, { id: 'car', kind: 'sedan', x: 10, z: 20, yaw: Math.PI / 2 });
  Object.assign(car, { parked: false, airside: false, lane, wpIdx: 1, speed });
  return { traffic, car };
}

/** How far a point is inside the car itself; more than 0 means it has been driven over. */
const under = (car, p) => overlap(footprintOf(car), { x: p.x, z: p.z, yaw: 0, halfWidth: 0.2, halfLength: 0.2 });

test('in a car\'s path: ahead of its nose and no wider than it, never behind', () => {
  const car = { x: 0, z: 0, yaw: Math.PI / 2, halfWidth: 1.1, halfLength: 2.2 };
  assert.ok(inPath(car, 2.2 + 0.9, 0, YIELD_GAP));
  assert.ok(!inPath(car, 2.2 + 1.1, 0, YIELD_GAP));
  assert.ok(!inPath(car, -2.5, 0, YIELD_GAP));
  assert.ok(!inPath(car, 2.5, 1.5, YIELD_GAP));
});

test('a creeping driver stops short of someone and carries on once they have gone', () => {
  const { traffic, car } = creeping();
  let person = { x: 18, z: 20 };
  traffic.someoneOnFoot = (hit) => !!person && hit(person.x, person.z);
  for (let t = 0; t < 30; t += DT) {
    traffic.update(DT, phys, nowhere);
    assert.ok(under(car, person) <= 0, `drove into them at t=${t.toFixed(1)}`);
  }
  assert.ok(car.yielding && car.vx === 0 && car.position.x < 18 - 2.2);
  // While waiting, its box reaches over them, which is what asks them out of the way.
  const [box] = traffic.standingBoxes();
  assert.ok(box.maxX > person.x - 0.3);
  person = null;
  for (let t = 0; t < 10; t += DT) traffic.update(DT, phys, nowhere);
  assert.ok(!car.yielding && car.position.x > 22);
});

test('at the speed people get out of the way, the driver does not stop for them', () => {
  const { traffic, car } = creeping(OBSTACLE_SPEED + 3);
  traffic.someoneOnFoot = () => true;
  car.pace = car.speed;
  traffic.update(DT, phys, nowhere);
  assert.ok(!car.yielding && car.vx > OBSTACLE_SPEED);
});

// The traffic and the townspeople together, stepped as the game steps them.
for (const [name, zoneAt, desk] of [
  // Just ahead of the standing car's nose (x = 12.2), and outside the room its box keeps.
  ['sitting just ahead of a car pulling away', [13, 26], [13, 20]],
  ['walking across in front of it', [22, 6], [22, 36]],
]) {
  test(`someone ${name} is never driven into, and neither waits for ever`, () => {
    const atDesk = desk[1] === 20;
    const cols = 70;
    const grid = { minX: 0, minZ: 0, size: 1, cols, rows: cols, cells: new Uint8Array(cols * cols).fill(CELL.OPEN), gates: new Uint8Array(cols * cols) };
    const sim = new CrowdSim(grid, [{ id: 'd', kind: 'desk', x: desk[0], z: desk[1], yaw: 0, archetypes: [ARCHETYPE.COMMUTER], anim: 3, seconds: 600 }],
      [{ id: 't', x: zoneAt[0], z: zoneAt[1], radius: 0, count: 1, mix: [1, 0, 0, 0] }]);
    const person = () => ({ x: sim.buffer[0 * STRIDE], z: sim.buffer[1], shown: sim.buffer[5] });
    const { traffic, car } = creeping();
    car.pace = 0;
    traffic.someoneOnFoot = (hit) => !!person().shown && hit(person().x, person().z);
    const input = () => ({ x: 20, z: 20, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16).fill(3), crossingClosed: false, standing: traffic.standingBoxes() });
    // Give them time to get where they are going before the car sets off.
    car.parked = true;
    if (atDesk) for (let t = 0; t < 40; t += DT) sim.step(DT, { ...input(), standing: [] });
    car.parked = false;
    let waited = 0;
    for (let t = 0; t < 60; t += DT) {
      sim.step(DT, input());
      traffic.update(DT, phys, nowhere);
      if (person().shown) assert.ok(under(car, person()) <= 0, `drove into them at t=${t.toFixed(1)}`);
      if (car.yielding) waited += DT;
    }
    if (atDesk) assert.ok(waited > 0, 'the car never had to stop');
    assert.ok(waited < 8, `waited ${waited.toFixed(1)} s`);
    assert.ok(car.position.x > 45 || car.position.z > 25, `the car only reached ${car.position.x.toFixed(1)}`);
  });
}

// All the game's traffic, with someone stepping in front of each driver as it creeps and taking
// two seconds to get out of the way: at lane joins and junctions nothing may lock up.
test('ten minutes of traffic stopping for people: nothing touches and nothing is stuck', () => {
  const traffic = new TrafficManager();
  traffic.init(phys);
  const signals = new IntersectionSystem(JUNCTIONS);
  traffic.signals = signals.state;
  const last = new Map(traffic.cars.map((c) => [c.id, { x: c.position.x, z: c.position.z, time: 0 }]));
  const people = new Map();
  let stops = 0;
  let longest = 0;
  const dt = 0.05;
  for (let time = dt; time < 600; time += dt) {
    signals.step(dt);
    traffic.someoneOnFoot = (hit) => [...people.values()].some((p) => p.until > time && hit(p.x, p.z));
    for (const c of traffic.cars) {
      if ((c.pace ?? 0) >= OBSTACLE_SPEED || (people.get(c)?.next ?? 0) > time) continue;
      const nose = footprintOf(c).halfLength + YIELD_GAP / 2;
      people.set(c, { x: c.position.x + Math.sin(c.yaw) * nose, z: c.position.z + Math.cos(c.yaw) * nose, until: time + 2, next: time + 9 });
      stops++;
    }
    traffic.update(dt, phys, new Vector3(60, 0, -90));
    for (const [i, c] of traffic.cars.entries()) {
      const was = last.get(c.id);
      if (Math.hypot(c.position.x - was.x, c.position.z - was.z) > 5) last.set(c.id, { x: c.position.x, z: c.position.z, time });
      else longest = Math.max(longest, time - was.time);
      for (const other of traffic.cars.slice(i + 1)) {
        assert.ok(overlap(footprintOf(c), footprintOf(other)) <= 0.01, `${c.id} touched ${other.id}`);
      }
    }
  }
  assert.ok(stops > 50, `only ${stops} stops`);
  assert.ok(longest < 60, `a vehicle stood for ${longest.toFixed(0)} s`);
  console.log(`  ${stops} people stepped out; longest stand ${longest.toFixed(1)} s`);
});
