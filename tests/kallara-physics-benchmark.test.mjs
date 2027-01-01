import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';

test('Rapier3D WASM rigid-body stress benchmark (50, 100, 250, 500, 1000 bodies)', async () => {
  await RAPIER.init({});
  const counts = [50, 100, 250, 500, 1000];
  const results = [];

  for (const n of counts) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0));

    for (let i = 0; i < n; i++) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation((i % 10) * 1.2, 2 + Math.floor(i / 10) * 1.2, 0),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4).setFriction(0.8), body);
    }

    const t0 = performance.now();
    for (let s = 0; s < 60; s++) {
      world.step();
    }
    const totalMs = performance.now() - t0;
    results.push({ bodies: n, avgStepMs: Number((totalMs / 60).toFixed(3)) });
    world.free();
  }

  console.log('RAPIER_BENCHMARK:', JSON.stringify(results));
  assert.equal(results.length, 5);
});
