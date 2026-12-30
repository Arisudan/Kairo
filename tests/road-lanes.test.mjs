import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group } from 'three';
import { CROSS_STREET, FRONT_STREET } from '../src/data/roadPlan.ts';
import { CITY_ROAD_LANES, TOWN_ROUTE } from '../src/game/vehicles/RoadNetwork.ts';
import { buildDistricts, DISTRICT_ROADS, ROAD_PADS } from '../src/game/world/Districts.ts';
import { NORTH_QUARTER_STREETS } from '../src/game/world/NorthQuarter.ts';

test('traffic drives on the asphalt, not on the pavement', () => {
  const roads = [FRONT_STREET, CROSS_STREET];
  for (const lane of CITY_ROAD_LANES) {
    lane.waypoints.forEach((from, i) => {
      const to = lane.waypoints[(i + 1) % lane.waypoints.length];
      for (let t = 0; t <= 1; t += 0.02) {
        const { x, z } = from.clone().lerp(to, t);
        assert.ok(roads.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ), `${lane.id} leaves the road at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    });
  }
});

/** Every half metre or so of the bus route, with the way it is heading. */
function alongRoute() {
  const points = TOWN_ROUTE.waypoints;
  return points.flatMap((from, i) => {
    const to = points[(i + 1) % points.length];
    const heading = to.clone().sub(from).normalize();
    const steps = Math.max(1, Math.ceil(from.distanceTo(to) / 0.5));
    return Array.from({ length: steps }, (_, k) => ({ at: from.clone().lerp(to, k / steps), heading }));
  });
}

test('the whole school bus stays on the asphalt and clear of anything solid', () => {
  const roads = [...DISTRICT_ROADS, ...ROAD_PADS, ...NORTH_QUARTER_STREETS];
  const { solids } = buildDistricts(new Group());
  for (const { at, heading } of alongRoute()) {
    for (const forward of [-3.7, 0, 3.7]) for (const side of [-1.15, 1.15]) {
      const x = at.x + heading.x * forward - heading.z * side;
      const z = at.z + heading.z * forward + heading.x * side;
      const where = `${x.toFixed(1)}, ${z.toFixed(1)}`;
      // On bends the straight body overhangs a little; the middle never does.
      const slack = forward ? 0.9 : 0.05;
      assert.ok(roads.some((r) => x >= r.minX - slack && x <= r.maxX + slack && z >= r.minZ - slack && z <= r.maxZ + slack), `off the road at ${where}`);
      assert.ok(!solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ), `inside something at ${where}`);
    }
  }
});

test('the bus route has no sharp corners and keeps left on the street', () => {
  const points = TOWN_ROUTE.waypoints;
  points.forEach((p, i) => {
    const a = points[(i + points.length - 1) % points.length];
    const b = points[(i + 1) % points.length];
    const turn = p.clone().sub(a).angleTo(b.clone().sub(p));
    assert.ok(turn < 0.35, `turns ${turn.toFixed(2)} rad at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  });
  const middle = -43.15;
  const street = alongRoute().filter(({ at }) => at.x > -25 && at.x < 90 && at.z > -47);
  assert.ok(street.length > 200);
  for (const { at, heading } of street) assert.equal(Math.sign(at.z - middle), -Math.sign(heading.x));
});
