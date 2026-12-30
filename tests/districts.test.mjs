import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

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
const { CITY_STREETS } = await import('../src/data/roadPlan.ts');
const { buildDistricts, LANDMARKS, DISTRICT_ROADS } = await import('../src/game/world/Districts.ts');
const land = await import('../src/game/world/land.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { TRANSPORT_TERMINALS } = await import('../src/game/transport/TransportManager.ts');
const { getIslandConfig } = await import('../src/game/islands/IslandRegistry.ts');
const { Group, Vector3 } = await import('three');

const built = buildDistricts(new Group());
const nav = new NavigationManager();
nav.buildFromRoots(built.collisionRoots);
const town = new Vector3(15, 0.16, 6);
const reaches = (x, z) => {
  const end = nav.findPath(town, new Vector3(x, 0.16, z)).at(-1);
  return !!end && Math.hypot(end.x - x, end.z - z) < 2;
};

test('every new district can be walked to from the town', () => {
  for (const { id, x, z } of LANDMARKS) {
    assert.ok(!nav.isPointBlocked(x, z), `${id} marker is not on open ground`);
    assert.ok(reaches(x, z), `${id} cannot be reached`);
  }
});

test('the island is far out to sea, and the bridge is the only way across on foot', () => {
  const nearest = Math.min(...land.ISLAND.map((i) => Math.min(...land.MAINLAND.map((m) =>
    Math.hypot(Math.max(0, i.minX - m.maxX, m.minX - i.maxX), Math.max(0, i.minZ - m.maxZ, m.minZ - i.maxZ))))));
  assert.ok(nearest > 180, `only ${nearest} m of sea`);
  const [x, , z] = getIslandConfig('contributor_island').spawn;
  assert.ok(!nav.isPointBlocked(x, z), 'the island spawn is on land');
  assert.ok(reaches(x, z), 'the bridge does not reach the island');
  const walled = new NavigationManager();
  walled.buildFromRoots(built.collisionRoots);
  const gate = [{ minX: 250, maxX: 252, minZ: -60, maxZ: -30 }];
  const end = walled.findPath(town, new Vector3(x, 0.16, z), gate).at(-1);
  assert.ok(!end || Math.hypot(end.x - x, end.z - z) > 2, 'there is a second way across');
});

test('both ferry terminals and the island spawn stand on open ground', () => {
  for (const t of TRANSPORT_TERMINALS) {
    assert.ok(!nav.isPointBlocked(t.position.x, t.position.z), t.id);
  }
  assert.deepEqual(TRANSPORT_TERMINALS.map((t) => t.to).filter(Boolean).sort(), ['contributor_island', 'main_city']);
});

test('buildings are solid and roads are clear end to end', () => {
  for (const s of built.solids) {
    assert.ok(nav.isPointBlocked((s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2), `${s.name} can be walked through`);
    if (s.name === 'PROP_Median') continue; // between the lanes; see road-plan.test.mjs
    if (s.name === 'PROP_Car' && CITY_STREETS.some((r) => s.minX > r.minX && s.maxX < r.maxX && s.minZ > r.minZ && s.maxZ < r.maxZ)) continue; // in a bay; see city.test.mjs
    for (const r of DISTRICT_ROADS) {
      assert.ok(!(s.minX < r.maxX && s.maxX > r.minX && s.minZ < r.maxZ && s.maxZ > r.minZ), `${s.name} at ${s.minX},${s.minZ} stands in a road`);
    }
  }
  for (const r of DISTRICT_ROADS) {
    assert.ok(land.isOnLand((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2));
  }
});
