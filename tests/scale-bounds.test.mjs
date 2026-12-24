import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { CHARACTER_HEIGHT_M, SCALE_TOLERANCE, VEHICLE_LENGTH_M } from '../src/game/world/scale.ts';

// Reads the glTF JSON only, so textured and skinned models measure without a browser.
function readGltf(path) {
  const bytes = readFileSync(new URL(`../public/models/${path}`, import.meta.url));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
}

function measure(path) {
  const gltf = readGltf(path);
  const box = new Box3();
  const visit = (index, parent) => {
    const node = gltf.nodes[index];
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3(...(node.translation ?? [0, 0, 0])),
          new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
          new Vector3(...(node.scale ?? [1, 1, 1])),
        );
    const world = parent.clone().multiply(local);
    if (node.mesh !== undefined) {
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const { min, max } = gltf.accessors[primitive.attributes.POSITION];
        box.union(new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(world));
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root, new Matrix4());
  assert.ok(!box.isEmpty(), `${path} has no geometry`);
  return box.getSize(new Vector3());
}

const check = (path, axis, target) =>
  // Known failures until Phase 1 resizes the world: reported, but they do not fail the run.
  test(`${path} is ${target} m along ${axis}`, { todo: 'Phase 1: real-world scale' }, () => {
    const actual = measure(path)[axis];
    assert.ok(Math.abs(actual - target) <= target * SCALE_TOLERANCE, `measured ${actual.toFixed(3)} m`);
  });

for (const [path, height] of Object.entries(CHARACTER_HEIGHT_M)) check(path, 'y', height);
for (const [path, length] of Object.entries(VEHICLE_LENGTH_M)) check(path, 'z', length);

test('the city models load and carry no drone parts', () => {
  for (const path of ['engineering.glb', 'robotics.glb']) {
    assert.ok(measure(path).x > 1);
    const names = readGltf(path).nodes.map((node) => node.name ?? '');
    assert.deepEqual(names.filter((name) => /UAV|Quadrotor|Drone|Cage_|TestCage/i.test(name)), [], path);
  }
});
