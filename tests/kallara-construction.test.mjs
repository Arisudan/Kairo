import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { BUILDING_RECIPES } from '../src/game/kallara/building/BuildingRecipes.ts';
import { ConstructionSystem, LOG_HOLDER_CAPACITY } from '../src/game/kallara/building/ConstructionSystem.ts';
import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';
import { KallaraPhysics } from '../src/game/kallara/physics/KallaraPhysics.ts';

const START = new Vector3(0, 3.5, 1484);

async function setup() {
  const physics = new KallaraPhysics();
  await physics.init();
  const lit = [];
  const build = new ConstructionSystem(new Scene(), physics, (s) => lit.push(s.id));
  return { physics, build, lit };
}

function place(build, id, pos = START, yaw = 0) {
  assert.equal(build.beginPlacement(id), true);
  build.updateGhost(pos, yaw);
  return build.place();
}

/** Counts parts drawn as built rather than as blueprint. */
const solidParts = (s) => s.group.children.filter((m) => m.castShadow).length;

for (const recipe of BUILDING_RECIPES.filter((r) => r.available)) {
  test(`${recipe.id}: every unit is spent once and shows progress, then the structure is solid`, async () => {
    const { build, physics } = await setup();
    const s = place(build, recipe.id);
    assert.ok(s);
    assert.equal(physics.colliderCount, 0, 'a blueprint does not block');
    const total = Object.values(recipe.requirements).reduce((a, b) => a + b, 0);
    const inv = new KallaraInventorySystem({}, 500);
    for (const [item, n] of Object.entries(recipe.requirements)) {
      for (let i = 0; i < n + 1; i++) inv.addItem(item, 1); // one spare of each
    }
    let shown = solidParts(s);
    assert.equal(shown, 0);
    for (let i = 0; i < total; i++) {
      assert.equal(s.completed, false);
      assert.ok(build.contribute(s, inv));
      assert.ok(solidParts(s) > shown, `unit ${i + 1} is visible`);
      shown = solidParts(s);
    }
    assert.equal(s.completed, true);
    assert.equal(solidParts(s), s.group.children.length);
    assert.ok(physics.colliderCount > 0);
    assert.equal(build.contribute(s, inv), null, 'a finished structure takes nothing more');
    for (const item of Object.keys(recipe.requirements)) assert.equal(inv.getCount(item), 1, `${item} spare is kept`);
  });
}

test('contributing without the material changes nothing', async () => {
  const { build } = await setup();
  const s = place(build, 'defensive_wall');
  assert.equal(build.contribute(s, new KallaraInventorySystem({ stick: 5 })), null);
  assert.deepEqual(s.contributed, {});
});

test('placement is refused on water, on another blueprint and on a collider', async () => {
  const { build, physics } = await setup();
  assert.match(build.checkPlacement('campfire', 0, 1700), /water/);
  assert.ok(place(build, 'campfire'));
  assert.equal(place(build, 'campfire'), null, 'same spot');
  assert.match(build.invalidReason, /Overlaps/);
  physics.addStaticCylinder('tree', 6, 2, 1470, 2, 0.5);
  assert.match(build.checkPlacement('defensive_wall', 6.3, 1470), /in the way/);
  assert.equal(build.structures.length, 1);
});

test('cancelling leaves no blueprint, and unfinished recipes cannot be placed', async () => {
  const { build } = await setup();
  build.beginPlacement('campfire');
  build.cancelPlacement();
  assert.equal(build.place(), null);
  assert.equal(build.beginPlacement('small_cabin'), false);
  assert.equal(build.structures.length, 0);
});

test('partial and finished structures survive a save and reload exactly', async () => {
  const a = await setup();
  const inv = new KallaraInventorySystem({}, 500);
  for (let i = 0; i < 12; i++) inv.addItem('stick', 1);
  for (let i = 0; i < 5; i++) inv.addItem('log', 1);
  const wall = place(a.build, 'defensive_wall');
  a.build.contribute(wall, inv);
  a.build.contribute(wall, inv);
  const holder = place(a.build, 'log_holder', new Vector3(8, 3.5, 1480), 1.1);
  for (let i = 0; i < 6; i++) a.build.contribute(holder, inv);
  assert.equal(a.build.storeLog(holder, inv), true);
  const saved = JSON.parse(JSON.stringify(a.build.serialize()));

  const b = await setup();
  b.build.restore(saved);
  assert.deepEqual(b.build.serialize(), saved);
  assert.equal(b.build.structures[0].completed, false);
  assert.equal(solidParts(b.build.structures[0]), solidParts(wall));
  assert.equal(b.build.structures[1].completed, true);
  assert.equal(b.build.structures[1].storedLogs, 1);
  const added = place(b.build, 'campfire', new Vector3(-6, 3.5, 1484));
  assert.ok(!saved.some((s) => s.id === added.id), 'new ids do not collide with restored ones');
});

test('a damaged save cannot create extra materials or break loading', async () => {
  const { build } = await setup();
  build.restore([
    { id: 's1', type: 'log_holder', position: [0, 1.8, 1480], yaw: 0, contributed: { stick: 999 }, storedLogs: 1e6 },
    { id: 's2', type: 'castle', position: [0, 0, 0], yaw: 0 },
    { id: 's3', type: 'campfire', position: [NaN, 0, 0], yaw: 0 },
    { id: 's4', type: 'campfire', position: [9, 1.5, 1480], yaw: 0 },
  ]);
  assert.deepEqual(build.structures.map((s) => s.id), ['s1', 's4']);
  assert.equal(build.structures[0].storedLogs, LOG_HOLDER_CAPACITY);
  assert.equal(build.structures[1].completed, false);
});

test('storing and taking logs never creates or loses one', async () => {
  const { build } = await setup();
  build.restore([{ id: 's1', type: 'log_holder', position: [0, 1.8, 1480], yaw: 0, contributed: { stick: 6 } }]);
  const [h] = build.structures;
  const inv = new KallaraInventorySystem({ log: 3 });
  for (let i = 0; i < 5; i++) build.storeLog(h, inv);
  assert.deepEqual([h.storedLogs, inv.getCount('log')], [3, 0]);
  for (let i = 0; i < 5; i++) build.takeLog(h, inv);
  assert.deepEqual([h.storedLogs, inv.getCount('log')], [0, 3]);
});

test('a finished wall stops a body at any rotation', async () => {
  for (const yaw of [0, 0.7, 1.9]) {
    const { build, physics } = await setup();
    build.restore([{ id: 's1', type: 'defensive_wall', position: [0, 1.8, 1480], yaw, contributed: { log: 5 } }]);
    const nx = Math.sin(yaw);
    const nz = Math.cos(yaw);
    const p = new Vector3(nx * 2, 0, 1480 + nz * 2);
    for (let i = 0; i < 200; i++) {
      p.x -= nx * 0.05;
      p.z -= nz * 0.05;
      physics.resolveHorizontalPushout(p, 0.42, 2.1, 3.5);
    }
    assert.ok(p.x * nx + (p.z - 1480) * nz >= 0.6, `stopped at yaw ${yaw}`);
    assert.equal(physics.segmentBlocked(nx * 3, 1480 + nz * 3, -nx * 3, 1480 - nz * 3, 3), true);
  }
});
