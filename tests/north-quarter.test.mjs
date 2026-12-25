import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const quarter = await import('../src/game/world/NorthQuarter.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { CameraManager } = await import('../src/game/camera/CameraManager.ts');
const { BoxGeometry, Group, Mesh, Vector3 } = await import('three');

const bytes = readFileSync(new URL('../public/models/district_architecture.glb', import.meta.url));
const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));

/** A stand-in kit with the shipped model's root names. */
function build() {
  const kit = new Group();
  for (const index of gltf.scenes[0].nodes) {
    const root = new Group();
    root.name = gltf.nodes[index].name;
    kit.add(root);
  }
  return quarter.buildNorthQuarter(new Group(), kit);
}

test('every building of the shipped kit is placed, on land and clear of the streets', () => {
  const placed = quarter.NORTH_QUARTER_BUILDINGS;
  assert.deepEqual(placed.map((p) => p.root).sort(), gltf.scenes[0].nodes.map((i) => gltf.nodes[i].name).sort());
  const boxes = placed.map((p) => {
    const [south, north] = p.turned ? [p.back, p.front] : [p.front, p.back];
    return { name: p.root, minX: p.x - p.width / 2, maxX: p.x + p.width / 2, minZ: p.z - north, maxZ: p.z + south };
  });
  const overlaps = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
  const land = quarter.NORTH_QUARTER_LAND;
  boxes.forEach((a, i) => {
    assert.ok(a.minX >= land.minX && a.maxX <= land.maxX && a.minZ >= land.minZ && a.maxZ <= land.maxZ, `${a.name} is off the land`);
    for (const street of quarter.NORTH_QUARTER_STREETS) assert.ok(!overlaps(a, street), `${a.name} stands in a street`);
    for (const b of boxes.slice(i + 1)) assert.ok(!overlaps(a, b), `${a.name} overlaps ${b.name}`);
  });
});

test('the quarter can be walked to from the city, and its buildings cannot be walked through', () => {
  const nav = new NavigationManager();
  nav.buildFromRoots(build().collisionRoots);
  const path = nav.findPath(new Vector3(15, 0.16, 6), new Vector3(15, 0.16, -44));
  assert.ok(path.length > 0);
  assert.ok(path.at(-1).distanceTo(new Vector3(15, 0.16, -44)) < 1);
  assert.ok(nav.isPointBlocked(15, -58), 'the town hall is solid');
  assert.ok(nav.isPointBlocked(90, -44), 'open water east of the quarter');
});

test('the follow camera stays outside the quarter buildings, above head height too', () => {
  const kit = new Group();
  for (const p of quarter.NORTH_QUARTER_BUILDINGS) {
    const root = new Group();
    root.name = p.root;
    const wall = new Mesh(new BoxGeometry(p.width, 10, p.front + p.back));
    wall.name = `${p.root}_cream`;
    wall.position.set(0, 5, (p.front - p.back) / 2);
    root.add(wall);
    kit.add(root);
  }
  const scene = new Group();
  const { cameraRoots } = quarter.buildNorthQuarter(scene, kit);
  scene.updateMatrixWorld(true);
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) });
  const camera = new CameraManager();
  camera.setMode('adventure');
  camera.tpYaw = Math.PI; // the camera sits north of the player, where the town hall is
  camera.tpPitch = 0.5;
  const player = new Vector3(15, 0.16, -46);
  for (let i = 0; i < 120; i++) camera.update(0.05, player, cameraRoots);
  const hall = quarter.NORTH_QUARTER_BUILDINGS.find((p) => p.root === 'BLD_CivicTownHall');
  assert.ok(camera.persp.position.z > hall.z + hall.front - 0.5, `camera is inside the town hall at z=${camera.persp.position.z}`);
});

test('street furniture leaves the streets, the walking strip and the buildings clear', () => {
  const nav = new NavigationManager();
  nav.buildFromRoots(build().collisionRoots);
  const inside = (p, a) => p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
  for (const item of quarter.NORTH_QUARTER_FURNITURE) {
    assert.ok(quarter.NORTH_QUARTER_SIDEWALKS.some((s) => inside(item, s)), `${item.kind} at ${item.x} is off the sidewalk`);
    assert.ok(!quarter.NORTH_QUARTER_STREETS.some((s) => inside(item, s)), `${item.kind} at ${item.x} is in the road`);
    assert.ok(nav.isPointBlocked(item.x, item.z), `${item.kind} at ${item.x} can be walked through`);
  }
  // A 1.5 m lane along the building side of every sidewalk touches no collider at all:
  // no building, tree or furniture, anywhere along its length.
  const lanes = quarter.NORTH_QUARTER_SIDEWALKS.map((s) => {
    if (s.maxX - s.minX > s.maxZ - s.minZ) {
      return s.minZ < -43 ? { ...s, maxZ: s.minZ + 1.5 } : { ...s, minZ: s.maxZ - 1.5 };
    }
    return s.minX < 15 ? { ...s, maxX: s.minX + 1.5 } : { ...s, minX: s.maxX - 1.5 };
  });
  const EPS = 1e-6;
  for (const lane of lanes) {
    const hit = nav.getObstacles().find((o) =>
      o.minX < lane.maxX - EPS && o.maxX > lane.minX + EPS && o.minZ < lane.maxZ - EPS && o.maxZ > lane.minZ + EPS);
    assert.equal(hit, undefined, `lane ${JSON.stringify(lane)} is narrowed by ${JSON.stringify(hit)}`);
  }
});
