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
const { PhysicsWorld, colliderBoxes } = await import('../src/game/physics/PhysicsWorld.ts');
const { CharacterController } = await import('../src/game/characters/CharacterController.ts');
const { BoxGeometry, Group, Mesh, Vector3 } = await import('three');

test('boxes measured before Rapier loads still collide once it has', async () => {
  const root = new Group();
  const house = new Mesh(new BoxGeometry(4, 2, 4));
  house.position.set(3, 1, 0);
  root.add(house);
  const boxes = colliderBoxes([root]);
  assert.equal(boxes.length, 1);
  root.remove(house); // batching takes the source meshes away

  const phys = new PhysicsWorld();
  await phys.init();
  phys.buildStatic(boxes);
  phys.world.step();
  const hit = phys.castRay(new Vector3(-3, 1, 0), new Vector3(1, 0, 0), 10);
  assert.ok(hit && Math.abs(hit.point.x - 1) < 0.01, `the wall should be at x=1: ${hit?.point.x}`);
});

test('physics arriving during a ride or a drive leaves the explorer capsule off', async () => {
  const phys = new PhysicsWorld();
  await phys.init();
  for (const [how, expected] of [['walk', true], ['drive', false], ['ride', false]]) {
    const c = new CharacterController('');
    if (how === 'drive') c.setDriving(true);
    if (how === 'ride') c.ride(0.016, { x: 0, y: 0.16, z: 0 }, 0);
    c.attachPhysics(phys);
    assert.equal(c.charPhys.active, expected, how);
  }
});
