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
const { AirportOps, TO_ISLAND, TO_MAINLAND } = await import('../src/game/transport/AirportOps.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { PASSENGERS } = await import('../src/game/npcs/Passengers.ts');
const { islandAt } = await import('../src/game/map/mapModel.ts');
const plan = await import('../src/data/airportPlan.ts');

const districts = buildDistricts(new Group());
const nav = new NavigationManager();
nav.buildFromRoots(districts.collisionRoots);

const at = (p) => new Vector3(p.x, 0.16, p.z);
const walk = (from, to) => {
  const points = [at(from), ...nav.findPath(at(from), at(to))];
  const end = points.at(-1);
  assert.ok(Math.hypot(end.x - to.x, end.z - to.z) < 1.5, `no way to ${to.x},${to.z}`);
  return points;
};

test('from the forecourt you walk in, check in, pass security and reach the gate', () => {
  walk({ x: 8, z: -594 }, plan.CHECK_IN);
  const points = walk(plan.CHECK_IN, plan.GATE);
  // The only way through the security screen is its arch.
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if ((a.z - plan.SECURITY.z) * (b.z - plan.SECURITY.z) >= 0) continue;
    const x = a.x + ((b.x - a.x) * (plan.SECURITY.z - a.z)) / (b.z - a.z);
    assert.ok(x > plan.SECURITY.gap.minX && x < plan.SECURITY.gap.maxX, `crossed the screen at ${x}`);
  }
});

test('on the island you can walk from the aircraft to the jetty', () => {
  walk(plan.ISLAND_BOARD, { x: 365, z: 101.8 });
});

test('every passenger can walk their round', () => {
  for (const p of PASSENGERS) {
    let from = { x: p.spawn[0], z: p.spawn[1] };
    for (const step of [...p.schedule, p.schedule[0]]) {
      const to = { x: step.target[0], z: step.target[1] };
      assert.ok(!nav.isPointBlocked(to.x, to.z), `${p.name} is sent into something at ${step.target}`);
      if (step.action === 'walk') walk(from, to);
      from = to;
    }
  }
});

for (const [name, legs, island, stand] of [
  ['to the island', TO_ISLAND, 'contributor_island', plan.ISLAND_STAND],
  ['home', TO_MAINLAND, 'main_city', { x: plan.STANDS[2], z: plan.STAND_Z }],
]) {
  test(`the flight ${name} climbs, lands and parks nose south, keeping to paving on the ground`, () => {
    const ops = new AirportOps(legs, false);
    const paved = [plan.RUNWAY, plan.TAXIWAY, plan.APRON, plan.ISLAND_STRIP, plan.ISLAND_APRON, ...plan.CONNECTORS];
    let state;
    let top = 0;
    let t = 0;
    let last;
    do {
      state = ops.update(0.05);
      t += 0.05;
      top = Math.max(top, state.y);
      if (last) assert.ok(Math.hypot(state.x - last.x, state.z - last.z) < 5, `jumped to ${state.x},${state.z}`);
      last = state;
      if (state.y > 0.01) continue;
      assert.ok(paved.some((a) => state.x >= a.minX && state.x <= a.maxX && state.z >= a.minZ && state.z <= a.maxZ),
        `off the paving at ${state.x},${state.z} in ${state.phase}`);
    } while (!state.done && t < 400);
    assert.ok(state.done && t > 30 && t < 200, `${t} s`);
    assert.ok(top > 40);
    assert.equal(islandAt(state.x, state.z), island);
    assert.ok(Math.hypot(state.x - stand.x, state.z - stand.z) < 0.5);
    assert.ok(Math.cos(state.yaw) > 0.99, `parked facing ${state.yaw}`);
  });

  test(`the flight ${name} can be skipped`, () => {
    const ops = new AirportOps(legs, false);
    ops.update(1);
    ops.skip();
    let state;
    for (let i = 0; i < 20 && !state?.done; i++) state = ops.update(0.1);
    assert.ok(state.done && Math.hypot(state.x - stand.x, state.z - stand.z) < 0.5);
  });
}
