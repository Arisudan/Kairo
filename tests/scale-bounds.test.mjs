import { CROSS_STREET, FRONT_STREET, LANE, PARKING_BAY } from '../src/data/roadPlan.ts';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import {
  BUILDING_M,
  CHARACTER_HEIGHT_M,
  CHARACTER_MODEL_SCALE,
  CITY_MODEL_SCALE,
  RESIDENT_HEIGHT_M,
  SCALE_TOLERANCE,
  STREET_M,
  VEHICLE_LENGTH_M,
  VEHICLE_MODEL_SCALE,
} from '../src/game/world/scale.ts';

// Reads the glTF JSON only, so textured and skinned models measure without a browser.
function readGltf(path) {
  const bytes = readFileSync(new URL(`../public/models/${path}`, import.meta.url));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
}

// The size of everything in the model, or of the nodes whose names match.
function measure(path, only = /./) {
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
    if (node.mesh !== undefined && only.test(node.name ?? '')) {
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const { min, max } = gltf.accessors[primitive.attributes.POSITION];
        box.union(new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(world));
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root, new Matrix4());
  assert.ok(!box.isEmpty(), `${path} has no geometry matching ${only}`);
  return box.getSize(new Vector3());
}

// Misses the uniform city enlargement cannot fix; street and planting assets will. A listed
// check is a todo only while out of range; in range, or unmeasurable, it passes or fails.
const KNOWN_MISSES = new Set([
  'kerb height',
  'entrance riser height',
  'streetlight height',
  'mature tree height',
]);

// Standing height as rendered: skinned vertices follow their joints, not their node bounds.
function skinnedHeight(path) {
  const bytes = readFileSync(new URL(`../public/models/${path}`, import.meta.url));
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = readGltf(path);
  const bin = bytes.subarray(28 + jsonLength);
  const world = [];
  const visit = (index, parent) => {
    const node = gltf.nodes[index];
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3(...(node.translation ?? [0, 0, 0])),
          new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
          new Vector3(...(node.scale ?? [1, 1, 1])),
        );
    world[index] = parent.clone().multiply(local);
    for (const child of node.children ?? []) visit(child, world[index]);
  };
  for (const root of gltf.scenes[gltf.scene ?? 0].nodes) visit(root, new Matrix4());
  const read = (index) => {
    const a = gltf.accessors[index];
    const view = gltf.bufferViews[a.bufferView];
    const [size, method, unit] = { 5121: [1, 'readUInt8', 255], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] }[a.componentType];
    const width = { VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const stride = view.byteStride || width * size;
    const offset = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, k) =>
      Array.from({ length: width }, (_, j) => bin[method](offset + k * stride + j * size) / (a.normalized ? unit : 1)));
  };
  const box = new Box3();
  const point = new Vector3();
  const influence = new Vector3();
  gltf.nodes.forEach((node, index) => {
    if (node.mesh === undefined || !world[index]) return;
    const skin = node.skin === undefined ? null : gltf.skins[node.skin];
    let joints;
    if (skin) {
      const inverse = read(skin.inverseBindMatrices);
      joints = skin.joints.map((j, k) => world[j].clone().multiply(new Matrix4().fromArray(inverse[k])));
    }
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const positions = read(primitive.attributes.POSITION);
      const bones = skin && read(primitive.attributes.JOINTS_0);
      const weights = skin && read(primitive.attributes.WEIGHTS_0);
      positions.forEach((v, k) => {
        if (skin) {
          point.set(0, 0, 0);
          for (let m = 0; m < 4; m++) {
            if (weights[k][m]) point.addScaledVector(influence.set(...v).applyMatrix4(joints[bones[k][m]]), weights[k][m]);
          }
        } else point.set(...v).applyMatrix4(world[index]);
        box.expandByPoint(point);
      });
    }
  });
  return box.max.y - box.min.y;
}

function check(label, target, read) {
  const [min, max] = Array.isArray(target)
    ? target
    : [target * (1 - SCALE_TOLERANCE), target * (1 + SCALE_TOLERANCE)];
  test(`${label} is ${[target].flat().join('-')} m`, (t) => {
    const actual = read();
    const inRange = actual >= min && actual <= max;
    const report = `measured ${actual.toFixed(3)} m, want ${min.toFixed(3)}-${max.toFixed(3)} m`;
    t.diagnostic(report);
    if (!inRange && KNOWN_MISSES.has(label)) t.todo(`Phase 1: ${report}`);
    assert.ok(inRange, report);
  });
}

for (const [path, height] of Object.entries(CHARACTER_HEIGHT_M)) check(`${path} height`, height, () => skinnedHeight(path) * CHARACTER_MODEL_SCALE[path]);
for (const path of ['npc_base', 'npc_female_casual', 'npc_female_res', 'npc_male_eng', 'npc_male_senior', 'npc_male_survival']) {
  check(`${path} height`, RESIDENT_HEIGHT_M, () => skinnedHeight(`npcs/${path}.glb`) * CHARACTER_MODEL_SCALE[`npcs/${path}.glb`]);
}
for (const [path, length] of Object.entries(VEHICLE_LENGTH_M)) check(`${path} length`, length, () => measure(path).z * VEHICLE_MODEL_SCALE[path.slice(9, -4)]);

const city = (part) => measure('engineering.glb', part).multiplyScalar(CITY_MODEL_SCALE);
check('door height', BUILDING_M.doorHeight, () => city(/^CS_Door/).y);
check('kerb height', STREET_M.kerbHeight, () => city(/^ENG_Curb/).y);
check('entrance riser height', STREET_M.stairRiserHeight, () => city(/^HQ_Step/).y);
check('railing height', STREET_M.railingHeight, () => city(/^Bal_/).y);
check('streetlight height', STREET_M.streetlightHeight, () => city(/^SL_/).y);
check('mature tree height', STREET_M.matureTreeHeight, () => city(/^ASSET_Tree_Oak_/).y);
check('front street lane width', STREET_M.laneWidth, () => (FRONT_STREET.maxZ - FRONT_STREET.minZ - PARKING_BAY) / 2);
check('cross street lane width', STREET_M.laneWidth, () => (CROSS_STREET.maxX - CROSS_STREET.minX) / 2);
check('arterial lane width', STREET_M.laneWidth, () => LANE);

// Targets with no separate part in any model to measure yet.
test(`storey height is ${BUILDING_M.storeyHeight.join('-')} m, or ${BUILDING_M.tallStoreyHeight} m`, { todo: 'no storey part to measure' });
test(`a two-storey house is ${BUILDING_M.twoStoreyHouseHeight.join('-')} m`, { todo: 'houses are built in code' });
test(`pavement width is ${STREET_M.pavementWidth.join('-')} m`, { todo: 'no pavement part to measure' });

test('the city models load and carry no drone parts', () => {
  for (const path of ['engineering.glb', 'robotics.glb']) {
    assert.ok(measure(path).x > 1);
    const names = readGltf(path).nodes.map((node) => node.name ?? '');
    assert.deepEqual(names.filter((name) => /UAV|Quadrotor|Drone|Cage_|TestCage/i.test(name)), [], path);
  }
});

test('no drone or helipad remnant in the sources or models, apart from the save migration key', () => {
  const root = new URL('../', import.meta.url);
  const hits = [];
  for (const dir of ['src', 'scripts', 'public']) {
    for (const file of readdirSync(new URL(dir, root), { recursive: true })) {
      const path = `${dir}/${String(file).replaceAll('\\', '/')}`;
      if (!/\.(ts|mjs|js|astro|json|css|glb|svg|md|html)$/.test(path)) continue;
      let text = readFileSync(new URL(path, root)).toString('latin1');
      // Skip binary model data: only the glTF JSON names things.
      if (path.endsWith('.glb')) text = JSON.stringify(readGltf(path.replace('public/models/', '')));
      text = text.replaceAll('bld_uav_hangar', '');
      // The smoke test names the removed pin to check that it stays gone.
      if (path === 'scripts/qa_smoke.mjs') text = text.replaceAll('data-id="drone15"', '');
      // The owner asked for one in the start screen's picture (30 December 2026), and nowhere else.
      if (path === 'src/pages/index.astro') text = text.replaceAll(`entry-drone" src={art + 'drone.webp'}`, '');
      if (path === 'src/styles/world.css') text = text.replaceAll('.entry-drone', '');
      const found = text.match(/drone|uav|quadrotor|helipad/i);
      if (found) hits.push(`${path}: ${found[0]}`);
    }
  }
  assert.deepEqual(hits, []);
});
