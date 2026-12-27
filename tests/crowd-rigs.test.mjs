import assert from 'node:assert/strict';
import { test } from 'node:test';

const { pickNear, SLACK } = await import('../src/game/crowd/pickNear.ts');

const at = (...pairs) => new Map(pairs);

test('the nearest people in range get the detailed figures, up to the limit', () => {
  assert.deepEqual(pickNear(at([1, 9], [2, 3], [3, 20], [4, 6]), [], 2, 14), [2, 4]);
});

test('someone who has one keeps it just past the range, and nobody nearer takes it', () => {
  assert.deepEqual(pickNear(at([1, 14 + SLACK], [2, 1]), [1], 1, 14), [1]);
  assert.deepEqual(pickNear(at([1, 14 + SLACK + 0.1], [2, 1]), [1], 1, 14), [2]);
  assert.deepEqual(pickNear(at([2, 1]), [1], 2, 14), [2], 'someone who went indoors');
});

const { registerHooks } = await import('node:module');
registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const THREE = await import('three');
const { CrowdRigs, MAX_BUILT, MAX_RIGS } = await import('../src/game/crowd/CrowdRigs.ts');

function bundle() {
  const scene = new THREE.Group();
  const bone = new THREE.Bone();
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Jacket' }));
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  scene.add(mesh);
  return { scene, animations: [] };
}

test('a long walk past the whole town keeps a small pool, dressed for whoever wears it', () => {
  const rigs = new CrowdRigs(new Map(['a', 'b', 'c'].map((k) => [k, bundle()])));
  for (let first = 0; first + MAX_RIGS <= 266; first += MAX_RIGS) {
    const near = Array.from({ length: MAX_RIGS }, (_, i) => first + i);
    rigs.choose(new Map(near.map((id) => [id, 1])));
    for (const id of near) rigs.place(id, { x: id, y: 0, z: 0, yaw: 0, anim: 0, speed: 0, shirt: id + 1, trousers: 2, skin: 3 }, 0.016);
    assert.ok(rigs.built <= MAX_BUILT, `${rigs.built} figures held`);
    const shown = rigs.group.children.filter((root) => root.visible);
    assert.equal(shown.length, MAX_RIGS);
    for (const root of shown) {
      assert.equal(root.children[0].children[0].material.color.getHex(), root.position.x + 1);
    }
  }
  assert.equal(rigs.group.children.length, rigs.built);
});
