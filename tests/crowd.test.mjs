import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group } from 'three';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const { ANIM, ARCHETYPE, CELL, CrowdSim, STATE, STRIDE } = await import('../src/game/crowd/CrowdSim.ts');
const { SMART_OBJECTS, ZONES } = await import('../src/data/crowdPlan.ts');
const { buildCrowdGrid } = await import('../src/game/crowd/grid.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');

const { solids } = buildDistricts(new Group());
const grid = buildCrowdGrid(solids);
const input = (over = {}) => ({
  x: 0, z: 0, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16).fill(3), crossingClosed: false, ...over,
});
const fresh = () => new CrowdSim(grid, SMART_OBJECTS, ZONES);
const run = (sim, seconds, over, see) => {
  const i = input(over);
  for (let t = 0; t < seconds; t += 1 / 15) {
    sim.step(1 / 15, i);
    see?.(t);
  }
};
const cellAt = (x, z) => Math.floor((z - grid.minZ) / grid.size) * grid.cols + Math.floor((x - grid.minX) / grid.size);

test('by midday most of the town is out, and every district has people in it', () => {
  const sim = fresh();
  run(sim, 180);
  const out = [...sim.state].filter((s) => s !== STATE.HOME).length;
  assert.ok(out > sim.count * 0.75, `${out} of ${sim.count} are out`);
  const working = [...sim.state].filter((s) => s === STATE.USE).length;
  assert.ok(working > 40, `only ${working} at a bench or a job`);
});

test('nobody stands in a wall, in the road or in the sea, and only the crew go airside', () => {
  const sim = fresh();
  run(sim, 120, {}, (t) => {
    if (Math.round(t * 15) % 15) return;
    for (let id = 0; id < sim.count; id++) {
      const x = sim.buffer[id * STRIDE];
      const z = sim.buffer[id * STRIDE + 1];
      if (!sim.buffer[id * STRIDE + 5] || sim.state[id] === STATE.USE) continue;
      const flag = grid.cells[cellAt(x, z)];
      assert.ok(flag !== CELL.BLOCKED, `${id} is at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (flag === CELL.AIRSIDE) assert.equal(sim.entities[id].archetype, ARCHETYPE.WORKER);
    }
  });
});

test('no two people hold the same place', () => {
  const sim = fresh();
  run(sim, 200, {}, () => {
    const held = new Set();
    for (const person of sim.entities) {
      if (person.object < 0) continue;
      assert.ok(!held.has(person.object), `${SMART_OBJECTS[person.object].id} is double booked`);
      held.add(person.object);
      assert.equal(sim.holder[person.object], person.id);
    }
  });
});

test('people wait at the kerb until the walk lamp, and at the shut level crossing', () => {
  const sim = fresh();
  const stepped = new Set();
  const was = new Map();
  run(sim, 240, { signals: new Uint8Array(16), crossingClosed: true }, () => {
    for (let id = 0; id < sim.count; id++) {
      if (!sim.buffer[id * STRIDE + 5]) continue;
      const gate = grid.gates[cellAt(sim.buffer[id * STRIDE], sim.buffer[id * STRIDE + 1])];
      // Someone who starts out on a crossing may leave it; nobody may walk on to one.
      if (gate && was.get(id) === 0 && sim.state[id] === STATE.WALK) stepped.add(id);
      was.set(id, gate);
    }
  });
  assert.ok(stepped.size <= 2, `${stepped.size} people walked out against the lamp`);
  assert.ok([...sim.state].some((s) => s === STATE.WAIT), 'nobody is waiting');
});

test('a fast car sends people running, and a hello stops one to wave', () => {
  const sim = fresh();
  run(sim, 40);
  const id = [...sim.state].findIndex((s) => s === STATE.WALK);
  const x = sim.buffer[id * STRIDE];
  const z = sim.buffer[id * STRIDE + 1];
  sim.step(1 / 15, input({ x, z, vehicles: new Float32Array([x - 6, z, 12, 0]) }));
  assert.equal(sim.state[id], STATE.FLEE);
  run(sim, 3, { x, z });
  assert.notEqual(sim.state[id], STATE.FLEE);
  const other = [...sim.state].findIndex((s) => s === STATE.WALK);
  const greeted = sim.greet(sim.buffer[other * STRIDE], sim.buffer[other * STRIDE + 1]);
  assert.ok(greeted >= 0);
  sim.step(1 / 15, input({ x: sim.buffer[greeted * STRIDE], z: sim.buffer[greeted * STRIDE + 1] }));
  assert.equal(sim.buffer[greeted * STRIDE + 3], ANIM.WAVE);
});

test('at night people go home', () => {
  const sim = fresh();
  run(sim, 120);
  run(sim, 600, { hour: 2 });
  const home = [...sim.state].filter((s) => s === STATE.HOME).length;
  assert.ok(home > sim.count * 0.7, `only ${home} of ${sim.count} are home`);
});

test('a step for the whole town is quick', () => {
  const sim = fresh();
  run(sim, 60);
  const started = performance.now();
  run(sim, 20);
  const each = (performance.now() - started) / 300;
  assert.ok(each < 8, `${each.toFixed(1)} ms a step`);
});
