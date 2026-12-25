import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { CITY_ROAD_LANES } from '../src/game/vehicles/RoadNetwork.ts';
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
