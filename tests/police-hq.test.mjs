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
const { Group } = await import('three');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { POLICE_HQ, POLICE_LAMPS } = await import('../src/data/policePlan.ts');
const { CITY_STREETS, MAIN_ROAD, AIRPORT_ROAD, ROAD_LAMPS } = await import('../src/data/roadPlan.ts');

const overlaps = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;

test('the police headquarters is built on its plot', () => {
  const { solids } = buildDistricts(new Group());
  const hq = solids.find((s) => s.name === 'BLD_PoliceHQ');
  assert.ok(hq, 'no BLD_PoliceHQ solid');
  assert.equal(hq.minX, POLICE_HQ.minX);
  assert.equal(hq.maxZ, POLICE_HQ.maxZ);
});

test('nothing else is built on the police headquarters plot or its forecourt', () => {
  const { solids } = buildDistricts(new Group());
  const plot = { minX: POLICE_HQ.minX, maxX: POLICE_HQ.maxX, minZ: POLICE_HQ.minZ, maxZ: POLICE_HQ.maxZ + 5 };
  const clash = solids.filter((s) => s.name !== 'BLD_PoliceHQ' && overlaps(s, plot));
  assert.deepEqual(clash.map((s) => s.name), [], 'a building stands on the plot');
  for (const road of [...CITY_STREETS, MAIN_ROAD, AIRPORT_ROAD]) {
    assert.ok(!overlaps(road, plot, 2), 'a road runs through the plot');
  }
});

test('the headquarters forecourt has its lamps in the road lamp list', () => {
  for (const lamp of POLICE_LAMPS) {
    assert.ok(ROAD_LAMPS.some((l) => l.x === lamp.x && l.z === lamp.z), `lamp at ${lamp.x},${lamp.z} is missing`);
  }
});
