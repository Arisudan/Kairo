import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { CITY_ROAD_LANES, TOWN_ROUTE } from '../src/game/vehicles/RoadNetwork.ts';
import { buildDistricts, DISTRICT_ROADS, ROAD_PADS } from '../src/game/world/Districts.ts';
import { NORTH_QUARTER_STREETS } from '../src/game/world/NorthQuarter.ts';
import { CITY_MODEL_SCALE } from '../src/game/world/scale.ts';

/** Ground-plan boxes of the asphalt in both city models, at the size the game shows them. */
function asphalt() {
  return ['engineering', 'robotics'].flatMap((name) => {
    const bytes = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    return gltf.nodes.filter((node) => /Road.*Asphalt/.test(node.name ?? '')).map((node) => {
      const matrix = new Matrix4().compose(
        new Vector3(...(node.translation ?? [0, 0, 0])),
        new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(node.scale ?? [1, 1, 1])),
      );
      const box = new Box3();
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const { min, max } = gltf.accessors[primitive.attributes.POSITION];
        box.union(new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(matrix));
      }
      box.min.multiplyScalar(CITY_MODEL_SCALE);
      box.max.multiplyScalar(CITY_MODEL_SCALE);
      return box;
    });
  });
}

test('traffic drives on the asphalt, not on the pavement', () => {
  const roads = asphalt();
  assert.ok(roads.length >= 3);
  for (const lane of CITY_ROAD_LANES) {
    lane.waypoints.forEach((from, i) => {
      const to = lane.waypoints[(i + 1) % lane.waypoints.length];
      for (let t = 0; t <= 1; t += 0.02) {
        const { x, z } = from.clone().lerp(to, t);
        assert.ok(roads.some((r) => x >= r.min.x && x <= r.max.x && z >= r.min.z && z <= r.max.z), `${lane.id} leaves the road at ${x.toFixed(1)}, ${z.toFixed(1)}`);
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
