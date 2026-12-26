import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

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
globalThis.document = { dispatchEvent: () => true };
const { CharacterController } = await import('../src/game/characters/CharacterController.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { BEACH_DUNES, PARK_HILL, terrainHeight, isOnRaisedGround } = await import('../src/game/world/terrain.ts');
const { BEACH_LAND, HOSPITAL_LAND, isOnLand } = await import('../src/game/world/land.ts');
const { Vector3 } = await import('three');
const { default: RAPIER } = await import('@dimforge/rapier3d-compat');

const nav = new NavigationManager();
nav.buildFromRoots([]);
const still = { forward: 0, right: 0, run: false, jump: false };
// Physics that moves the capsule freely, as the oversized ground slabs let it at the coast.
const freePhysics = (c) => ({
  teleports: [],
  move(delta) { return { position: c.position.clone().add(delta), grounded: c.position.y <= 0.161, hitWall: false }; },
  teleport(p) { this.teleports.push(p.clone()); },
  setEnabled() {},
});

function walker(x, z, physics) {
  const c = new CharacterController('');
  c.position.set(x, 0.16, z);
  if (physics) {
    c.phys = { isReady: true };
    c.charPhys = freePhysics(c);
  }
  return c;
}

test('keyboard walking with physics stops at the water', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4]) {
    const c = walker(20, 58, true);
    for (let t = 0; t < 40; t += 0.05) c.update(0.05, nav, { ...still, forward: 1, run: true }, yaw);
    assert.ok(isOnLand(c.position.x, c.position.z, 0.19), `${yaw}: ended at sea, ${c.position.x}, ${c.position.z}`);
  }
});

test('the dunes are on the beach and gentle enough to walk', () => {
  for (const m of BEACH_DUNES) {
    assert.ok(m.x - m.rx >= BEACH_LAND.minX && m.x + m.rx <= BEACH_LAND.maxX);
    assert.ok(m.z - m.rz >= BEACH_LAND.minZ && m.z + m.rz <= BEACH_LAND.maxZ);
    for (let z = m.z - m.rz; z < m.z + m.rz; z += 0.1) {
      assert.ok(Math.abs(terrainHeight(m.x, z + 0.1) - terrainHeight(m.x, z)) < 0.05);
    }
  }
});

for (const physics of [false, true]) {
  test(`walking over a dune follows its height, physics ${physics}`, () => {
    const dune = BEACH_DUNES[0];
    const c = walker(dune.x - dune.rx - 1, dune.z, physics);
    let highest = 0;
    for (let t = 0; t < 8; t += 0.02) {
      c.update(0.02, nav, { ...still, forward: 1 }, -Math.PI / 2);
      assert.ok(Math.abs(c.position.y - 0.16 - terrainHeight(c.position.x, c.position.z)) < 1e-6);
      highest = Math.max(highest, c.position.y);
    }
    assert.ok(highest > 0.16 + dune.height - 0.05, `crest ${highest}`);
    assert.ok(c.position.x > dune.x + dune.rx, `crossed to ${c.position.x}`);
  });

  test(`a jump on a dune lands on it, physics ${physics}`, () => {
    const dune = BEACH_DUNES[0];
    const c = walker(dune.x, dune.z, physics);
    c.update(0.02, nav, still, 0);
    c.update(0.02, nav, { ...still, jump: true }, 0);
    assert.ok(c.position.y > 0.16 + dune.height);
    for (let t = 0; t < 2; t += 0.02) c.update(0.02, nav, still, 0);
    assert.ok(Math.abs(c.position.y - 0.16 - dune.height) < 1e-6, `landed at ${c.position.y}`);
  });
}

test('cars stop at a dune, walkers do not', () => {
  const dune = BEACH_DUNES[0];
  const start = dune.x - dune.rx - 3;
  let car = start;
  let person = start;
  for (let i = 0; i < 200; i++) {
    [car] = nav.resolveMovement(car, dune.z, car + 0.1, dune.z, 1.2);
    [person] = nav.resolveMovement(person, dune.z, person + 0.1, dune.z, 0.28, true);
  }
  assert.ok(!isOnRaisedGround(car, dune.z, 1.19), `car at ${car}`);
  assert.ok(person > dune.x);
});

test('the park hill is inside the west district and no steeper than 30 degrees', () => {
  const m = PARK_HILL;
  assert.ok(m.x - m.rx >= HOSPITAL_LAND.minX && m.x + m.rx <= HOSPITAL_LAND.maxX);
  assert.ok(m.z - m.rz >= HOSPITAL_LAND.minZ && m.z + m.rz <= HOSPITAL_LAND.maxZ);
  for (let z = m.z - m.rz; z < m.z + m.rz; z += 0.1) {
    assert.ok(Math.abs(terrainHeight(m.x, z + 0.1) - terrainHeight(m.x, z)) < 0.1 * Math.tan(Math.PI / 6));
  }
});

test('walking with real physics goes up the park hill and down the far side', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(60, 0.25, 40).setTranslation(PARK_HILL.x, 0.16 - 0.25, 0));
  world.step();
  // South of the pavilion, so no post is in the way.
  const z = PARK_HILL.z + 4;
  const c = walker(PARK_HILL.x - PARK_HILL.rx - 1, z);
  c.attachPhysics({ isReady: true, R: RAPIER, world, castRay: () => null });
  let highest = 0;
  for (let t = 0; t < 45; t += 1 / 60) {
    c.update(1 / 60, nav, { ...still, forward: 1, run: true }, -Math.PI / 2);
    assert.ok(Math.abs(c.position.y - 0.16 - terrainHeight(c.position.x, c.position.z)) < 0.05, `left the ground at ${c.position.x}`);
    highest = Math.max(highest, c.position.y);
    if (c.position.x > PARK_HILL.x + PARK_HILL.rx + 1) break;
  }
  assert.ok(highest > 0.16 + terrainHeight(PARK_HILL.x, z) - 0.05, `crest ${highest}`);
  assert.ok(c.position.x > PARK_HILL.x + PARK_HILL.rx, `stopped at ${c.position.x}`);
});

// Real Rapier: the stand-in above has no autostep, so it cannot show this.
for (const top of [0.3, 0.45, 0.55]) {
  test(`physics walking still steps onto a box with its top at ${top}`, async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const slab = (hx, hy, hz, x, y, z) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
    slab(20, 0.25, 20, 0, 0.16 - 0.25, 0); // ground
    slab(1, (top - 0.16) / 2, 2, 3, (top + 0.16) / 2, 0);
    world.step();
    const c = walker(0, 0);
    c.attachPhysics({ isReady: true, R: RAPIER, world, castRay: () => null });
    let highest = 0;
    for (let t = 0; t < 4; t += 1 / 60) {
      c.update(1 / 60, nav, { ...still, forward: 1 }, -Math.PI / 2);
      if (c.position.x > 2.2 && c.position.x < 3.8) highest = Math.max(highest, c.position.y);
    }
    assert.ok(highest > top - 0.03, `rose only to ${highest}`);
    assert.ok(c.position.x > 4, `stopped at ${c.position.x}`);
  });
}

const { PhysicsWorld } = await import('../src/game/physics/PhysicsWorld.ts');

async function mounds() {
  const phys = new PhysicsWorld();
  await phys.init();
  phys.buildStaticFromRoots([]);
  phys.world.step();
  return phys;
}

test('a ray straight down lands on the drawn surface of every mound', async () => {
  const phys = await mounds();
  for (const m of [...BEACH_DUNES, PARK_HILL]) {
    for (const [dx, dz] of [[0, 0], [0.4, 0.2], [-0.5, -0.3]]) {
      const x = m.x + dx * m.rx;
      const z = m.z + dz * m.rz;
      const hit = phys.castRay(new Vector3(x, 12, z), new Vector3(0, -1, 0), 20);
      assert.ok(Math.abs(hit.point.y - 0.16 - terrainHeight(x, z)) < 0.05, `${x}, ${z}: ${hit.point.y}`);
    }
  }
  phys.dispose();
});

test('a falling body rests on the park hill, not inside it', async () => {
  const phys = await mounds();
  const { x, z } = PARK_HILL;
  const body = phys.world.createRigidBody(phys.R.RigidBodyDesc.dynamic().setTranslation(x, 8, z));
  phys.world.createCollider(phys.R.ColliderDesc.cuboid(0.2, 0.15, 0.15), body);
  for (let i = 0; i < 240; i++) phys.world.step();
  const y = body.translation().y;
  assert.ok(y > 0.16 + PARK_HILL.height - 0.05, `sank to ${y}`);
  phys.dispose();
});

test('walking with the mound colliders in place still follows the hill both ways', async () => {
  const phys = await mounds();
  const z = PARK_HILL.z + 4;
  for (const side of [-1, 1]) {
    const c = walker(PARK_HILL.x + side * (PARK_HILL.rx + 1), z);
    c.attachPhysics(phys);
    for (let t = 0; t < 45; t += 1 / 60) {
      c.update(1 / 60, nav, { ...still, forward: 1, run: true }, side * Math.PI / 2);
      assert.ok(Math.abs(c.position.y - 0.16 - terrainHeight(c.position.x, c.position.z)) < 0.05, `left the ground at ${c.position.x}`);
      if (side * (c.position.x - PARK_HILL.x) < -(PARK_HILL.rx + 1)) break;
    }
    assert.ok(side * (c.position.x - PARK_HILL.x) < -PARK_HILL.rx, `stopped at ${c.position.x}`);
  }
  phys.dispose();
});
