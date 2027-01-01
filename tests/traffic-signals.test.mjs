import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group, Vector3 } from 'three';

registerHooks({
  resolve: (spec, context, next) => {
    try {
      return next(spec, context);
    } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const signals = await import('../src/game/traffic/signals.ts');
const { JUNCTIONS } = await import('../src/game/traffic/junctions.ts');
const { TrafficManager, VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');
const { CROSSINGS } = await import('../src/game/traffic/SignalLights.ts');
const { CROSSERS } = await import('../src/game/npcs/Passengers.ts');
const { BRIDGE_ROUTE, CITY_RINGS, TOWN_ROUTE } = await import('../src/game/vehicles/RoadNetwork.ts');
const { IntersectionSystem, SIGNAL, STRIDE, EW, NS, WALK, MODES, mustStop, linkLane, laneLengths } = signals;

const open = (s) => s === SIGNAL.GREEN || s === SIGNAL.YELLOW;
function run(system, seconds, each) {
  for (let t = 0; t < seconds; t += 0.05) {
    system.step(0.05);
    each?.(t);
  }
}

test('crossing traffic is never let through together, and walkers only when both are red', () => {
  const system = new IntersectionSystem(JUNCTIONS);
  const seen = JUNCTIONS.map(() => new Set());
  run(system, 200, () => {
    for (let j = 0; j < JUNCTIONS.length; j++) {
      const [ew, ns, walk] = system.state.subarray(j * STRIDE, j * STRIDE + 3);
      assert.ok(!(open(ew) && open(ns)), `${JUNCTIONS[j].id} opened both ways`);
      if (walk === SIGNAL.WALK) assert.ok(!open(ew) && !open(ns), `${JUNCTIONS[j].id} walks into traffic`);
      seen[j].add(`${ew}${ns}${walk}`);
    }
  });
  for (const [j, states] of seen.entries()) {
    assert.ok(states.has('200') && states.has('100') && states.has('003'), `${JUNCTIONS[j].id}: ${[...states]}`);
  }
});

test('the same steps give the same signals', () => {
  const a = new IntersectionSystem(JUNCTIONS);
  const b = new IntersectionSystem(JUNCTIONS);
  run(a, 77);
  run(b, 77);
  assert.deepEqual(a.state, b.state);
});

test('priority turns the wanted road green through yellow and all red; a fault flashes red', () => {
  const system = new IntersectionSystem(JUNCTIONS);
  run(system, 1);
  system.override(0, MODES.PRIORITY, 1);
  let conflict = false;
  run(system, 12, () => { conflict ||= open(system.state[EW]) && open(system.state[NS]); });
  assert.ok(!conflict);
  assert.equal(system.state[NS], SIGNAL.GREEN);
  run(system, 60);
  assert.equal(system.state[NS], SIGNAL.GREEN, 'held');
  system.override(0, MODES.FAULT);
  const lamps = new Set();
  run(system, 3, () => lamps.add(system.state[EW]));
  assert.deepEqual([...lamps].sort(), [SIGNAL.RED, SIGNAL.OFF]);
  system.override(0, MODES.AUTO);
  run(system, 60);
  assert.ok([SIGNAL.RED, SIGNAL.YELLOW, SIGNAL.GREEN].includes(system.state[EW]));
});

test('drivers stop on red, carry on over the line, and clear a yellow they cannot stop for', () => {
  assert.equal(mustStop(SIGNAL.RED, 10, 8), true);
  assert.equal(mustStop(SIGNAL.GREEN, 10, 8), false);
  assert.equal(mustStop(SIGNAL.RED, -1, 8), false);
  assert.equal(mustStop(SIGNAL.YELLOW, 20, 8), true);
  assert.equal(mustStop(SIGNAL.YELLOW, 3, 8), false);
});

test('each lane is given a stop line at every junction it drives into', () => {
  // The bridge traffic turns back before the terminal, so only the bus meets the crossing there.
  for (const [lane, met] of [[TOWN_ROUTE, [0, 1, 2, 3, 4, 5]], [BRIDGE_ROUTE, [0, 1, 2, 4, 5]], [CITY_RINGS[0], [4, 5, 6, 7, 8, 9]], [CITY_RINGS[1], [4, 5, 6, 7, 8, 9]]]) {
    const links = linkLane(lane.waypoints, JUNCTIONS);
    const total = laneLengths(lane.waypoints).at(-1);
    assert.ok(links.length >= 6, `${lane.id}: ${links.length}`);
    assert.ok(links.every((l) => l.stopAt >= 0 && l.stopAt < total));
    assert.deepEqual([...new Set(links.map((l) => l.junction))].sort(), met, lane.id);
  }
});

function town(state) {
  const traffic = new TrafficManager();
  traffic.init({ syncKinematicVehicle() {} });
  traffic.signals = state;
  return traffic;
}
const away = new Vector3(0, 0, 60);

test('with every signal red, traffic queues behind the lines and nobody is inside a crossing junction', () => {
  const state = new Uint8Array(JUNCTIONS.length * STRIDE);
  const traffic = town(state);
  for (let t = 0; t < 300; t += 0.05) traffic.update(0.05, { syncKinematicVehicle() {} }, away);
  const onMain = traffic.cars.filter((c) => c.lane === TOWN_ROUTE || c.lane === BRIDGE_ROUTE);
  for (const c of onMain) {
    assert.ok(Math.abs(c.pace) < 0.3, `${c.id} is still moving at ${c.pace}`);
    const nose = VEHICLES[c.kind].halfExtents[2];
    const x = c.position.x + Math.sin(c.yaw) * nose;
    const z = c.position.z + Math.cos(c.yaw) * nose;
    for (const { box, id } of JUNCTIONS) {
      assert.ok(!(x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ), `${c.id} stopped inside ${id}`);
    }
  }
});

test('with the signals cycling, traffic keeps flowing for five minutes', () => {
  const system = new IntersectionSystem(JUNCTIONS);
  const traffic = town(system.state);
  const travelled = new Map(traffic.cars.map((c) => [c.id, 0]));
  for (let t = 0; t < 300; t += 0.05) {
    system.step(0.05);
    traffic.update(0.05, { syncKinematicVehicle() {} }, away);
    for (const c of traffic.cars) travelled.set(c.id, travelled.get(c.id) + Math.hypot(c.vx, c.vz) * 0.05);
  }
  for (const [id, metres] of travelled) assert.ok(metres > 300, `${id} only managed ${metres.toFixed(0)} m`);
});

test('walkers wait at the kerb until the walk lamp, and finish a crossing they have started', () => {
  const state = new Uint8Array(JUNCTIONS.length * STRIDE);
  const zone = CROSSINGS[0];
  const kerb = { x: (zone.minX + zone.maxX) / 2, z: zone.maxZ + 0.3 };
  const on = { x: kerb.x, z: zone.maxZ - 0.4 };
  assert.equal(signals.waitsAtKerb(CROSSINGS, state, kerb, on), true);
  state[zone.junction * STRIDE + WALK] = SIGNAL.WALK;
  assert.equal(signals.waitsAtKerb(CROSSINGS, state, kerb, on), false);
  state[zone.junction * STRIDE + WALK] = SIGNAL.RED;
  assert.equal(signals.waitsAtKerb(CROSSINGS, state, on, { x: on.x, z: on.z - 1 }), false);
});

test('each crossing walker walks over a zebra', () => {
  for (const p of CROSSERS) {
    const [a, b] = [p.schedule[0].target, p.schedule[1].target];
    assert.ok(CROSSINGS.some((c) => p.spawn[0] > c.minX && p.spawn[0] < c.maxX && c.minZ < Math.max(a[1], b[1]) && c.maxZ > Math.min(a[1], b[1])),
      `${p.name} crosses away from the zebra`);
  }
});

test('police priority does not clear a fault', () => {
  const system = new signals.IntersectionSystem(JUNCTIONS);
  system.override(0, signals.MODES.FAULT);
  system.override(0, signals.MODES.PRIORITY, 0);
  system.step(0.05);
  assert.equal(system.state[signals.MODE], signals.MODES.FAULT);
});

test('a road with no approach is never given priority', () => {
  const j = JUNCTIONS.findIndex((x) => x.id === 'airport_crossing');
  const system = new signals.IntersectionSystem(JUNCTIONS);
  system.override(j, signals.MODES.PRIORITY, 1);
  system.step(0.05);
  assert.equal(system.state[j * STRIDE + signals.MODE], signals.MODES.AUTO);
});
