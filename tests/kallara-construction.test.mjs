import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { KallaraPhysics } from '../src/game/kallara/physics/KallaraPhysics.ts';
import { ConstructionSystem } from '../src/game/kallara/building/ConstructionSystem.ts';
import { isComplete, materialLines, progress } from '../src/game/kallara/building/construction.ts';
import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';
import { KallaraSaveManager } from '../src/game/kallara/persistence/KallaraSaveSchema.ts';

const physics = async () => {
  const p = new KallaraPhysics();
  await p.init();
  return p;
};

function setup(p, { height = () => 2, obstacles = [] } = {}) {
  const fires = [];
  const system = new ConstructionSystem({
    scene: new Scene(),
    physics: p,
    height,
    obstacles: () => obstacles,
    createFire: (x, z) => {
      const fire = { position: new Vector3(x, 2, z), lit: true, disposed: false, toggle() { return (this.lit = !this.lit); }, update() {}, dispose() { this.disposed = true; } };
      fires.push(fire);
      return fire;
    },
  });
  return { system, fires };
}

/** Player at the origin looking down -Z, eye height 1.7 above flat ground. */
const player = () => new Vector3(0, 3.7, 0);

function build(system, type, pos = player(), yaw = 0) {
  assert.ok(system.startPlacement(type));
  system.updateGhost(pos, yaw);
  assert.equal(system.placementValid, true, system.placementReason);
  return system.place();
}

function supply(items) {
  const inv = new KallaraInventorySystem(undefined, 200);
  for (const [id, n] of Object.entries(items)) assert.ok(inv.addItem(id, n));
  return inv;
}

test('a blueprint is placed where the ghost was shown, with the chosen rotation', async () => {
  const { system } = setup(await physics());
  system.startPlacement('defensive_wall');
  system.rotate(2);
  system.updateGhost(player(), 0);
  const site = system.place();
  assert.deepEqual(site.state.position.map((n) => Math.round(n * 100) / 100), [0, 2, -3.8]);
  assert.ok(Math.abs(site.state.yaw - Math.PI / 6) < 1e-9);
  assert.equal(system.placing, null);
});

test('cancelling leaves nothing behind, and unbuildable recipes are refused', async () => {
  const p = await physics();
  const { system } = setup(p);
  system.startPlacement('campfire');
  assert.equal(system.cancelPlacement(), true);
  assert.equal(system.place(), null);
  assert.equal(system.sites.length, 0);
  assert.equal(p.colliderCount, 0);
  assert.equal(system.startPlacement('small_cabin'), false);
});

test('placement is rejected on water, slopes, obstacles and other structures', async () => {
  const p = await physics();
  const reason = (options, type = 'temporary_shelter') => {
    const { system } = setup(p, options);
    system.startPlacement(type);
    system.updateGhost(player(), 0);
    assert.equal(system.place(), null);
    return system.placementReason;
  };
  assert.equal(reason({ height: () => -0.5 }), 'Too close to water');
  assert.equal(reason({ height: (x) => 4 + x * 0.6 }), 'Ground is too steep');
  assert.equal(reason({ height: (x, z) => (Math.hypot(x, z + 3.8) < 0.5 ? 2.6 : 2) }), 'Ground is too uneven');
  assert.equal(reason({ obstacles: [{ x: 0.5, z: -3.8, radius: 0.4 }] }), 'Something is in the way');

  const { system } = setup(p);
  build(system, 'temporary_shelter');
  system.startPlacement('campfire');
  system.updateGhost(player(), 0);
  assert.equal(system.placementReason, 'Overlaps another structure');
  assert.equal(system.place(), null);
});

test('materials are taken one at a time, only as needed, and never twice', async () => {
  const { system } = setup(await physics());
  const site = build(system, 'campfire');
  const inv = supply({ stick: 6 });
  for (let i = 0; i < 10; i++) system.contribute(site, inv);
  assert.equal(inv.getCount('stick'), 2, 'only the four required sticks are used');
  assert.deepEqual(materialLines(site.state).map((l) => [l.item, l.contributed, l.remaining]), [['stick', 4, 0], ['small_stone', 0, 4]]);
  assert.equal(progress(site.state), 0.5);
  assert.equal(isComplete(site.state), false);
  assert.equal(system.contribute(site, new KallaraInventorySystem()), null);
});

test('the model gains solid parts with every unit, and only the finished structure collides', async () => {
  const p = await physics();
  const { system } = setup(p);
  const site = build(system, 'temporary_shelter');
  const inv = supply({ log: 4 });
  const solid = () => site.group.children.filter((m) => m.userData.built).length;
  let previous = solid();
  assert.equal(previous, 0);
  for (let i = 0; i < 4; i++) {
    assert.equal(p.colliderCount, 0);
    assert.equal(system.contribute(site, inv), 'log');
    assert.ok(solid() > previous, `unit ${i + 1} added parts`);
    previous = solid();
  }
  assert.equal(solid(), site.group.children.length);
  assert.equal(p.colliderCount, 5);
  assert.equal(inv.getCount('log'), 0);
});

test('a finished wall stops a body and a sight line until it is dismantled', async () => {
  const p = await physics();
  const { system } = setup(p);
  const site = build(system, 'defensive_wall');
  const inv = supply({ log: 5 });
  for (let i = 0; i < 5; i++) system.contribute(site, inv);

  const pos = new Vector3(0, 3.7, -2);
  for (let i = 0; i < 120; i++) {
    pos.z -= 0.12;
    p.resolveHorizontalPushout(pos, 0.42, 2, 3.8);
  }
  assert.ok(pos.z > -3.8, `stopped on the near side (z=${pos.z})`);
  const eyes = [new Vector3(0, 3.5, -1), new Vector3(0, 3.5, -7)];
  assert.equal(p.segmentBlocked(...eyes), true);

  assert.deepEqual(system.remove(site), {});
  assert.equal(p.colliderCount, 0);
  assert.equal(p.segmentBlocked(...eyes), false);
});

test('removing an unfinished blueprint refunds exactly what went in', async () => {
  const { system, fires } = setup(await physics());
  const site = build(system, 'campfire');
  const inv = supply({ stick: 4, small_stone: 4 });
  for (let i = 0; i < 3; i++) system.contribute(site, inv);
  assert.deepEqual(system.remove(site), { stick: 3 });
  assert.equal(fires.length, 0);

  const second = build(system, 'campfire');
  const more = supply({ stick: 4, small_stone: 4 });
  for (let i = 0; i < 8; i++) system.contribute(second, more);
  assert.equal(fires.length, 1);
  assert.deepEqual(system.remove(second), {});
  assert.equal(fires[0].disposed, true);
});

test('partial and finished structures survive a save and reload', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  try {
    const { system } = setup(await physics());
    const half = build(system, 'temporary_shelter');
    const wall = build(system, 'defensive_wall', new Vector3(20, 3.7, 0), 0.4);
    const holder = build(system, 'log_holder', new Vector3(-20, 3.7, 0));
    const inv = supply({ log: 6, stick: 6 });
    system.contribute(half, inv);
    system.contribute(half, inv);
    for (let i = 0; i < 6; i++) system.contribute(holder, inv);
    const logs = supply({ log: 5 });
    for (let i = 0; i < 5; i++) system.contribute(wall, logs);
    assert.equal(system.storeLog(holder, inv), true);

    const save = new KallaraSaveManager(3);
    save.data.environmentalChanges.builtStructures = system.serialize();
    save.data.inventory.items = inv.toRecord();
    save.save();

    const reloaded = new KallaraSaveManager(3).data;
    const p = await physics();
    const { system: next } = setup(p);
    next.restore(reloaded.environmentalChanges.builtStructures);
    next.restore(reloaded.environmentalChanges.builtStructures);
    assert.deepEqual(next.serialize(), system.serialize());
    assert.equal(progress(next.sites[0].state), 0.5);
    assert.equal(next.sites[0].group.children.filter((m) => m.userData.built).length, half.group.children.filter((m) => m.userData.built).length);
    assert.equal(p.colliderCount, 2, 'the finished wall and holder collide again');
    assert.deepEqual(reloaded.inventory.items, { log: 3 });
  } finally {
    delete globalThis.localStorage;
  }
});

test('a save written before construction still loads', async () => {
  const { system } = setup(await physics());
  system.restore([{ id: 'old', type: 'temporary_shelter', position: [0, 2, 0], yaw: 0 }]);
  assert.equal(progress(system.sites[0].state), 0);
});

test('every structure can be worked on from where it was placed', async () => {
  const p = await physics();
  for (const type of ['temporary_shelter', 'campfire', 'defensive_wall', 'log_holder']) {
    const { system } = setup(p);
    const site = build(system, type);
    assert.equal(system.nearest(player(), true), site, type);
    assert.equal(system.nearest(new Vector3(0, 3.7, 6), true), null, `${type} is out of reach from 10 m`);
  }
});
