import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The game sources import each other without file extensions.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { Ferry } = await import('../src/game/transport/Ferry.ts');
const { ferryBerth, FERRY_DOOR, FERRY_GANGWAY, FERRY_SEAT } = await import('../src/game/transport/TransportManager.ts');
const { onVehicle } = await import('../src/game/transport/RideManager.ts');

const file = new URL('../public/models/vehicles/ferry.glb', import.meta.url);
const parse = () => {
  const bytes = readFileSync(file);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const authored = async () => {
  const ferry = new Ferry();
  await ferry.load({ loadAsync: parse }, '');
  assert.ok(ferry.group.getObjectByName('Ferry_Boat'), 'the model replaced the boxes');
  return ferry;
};
const firstHit = (root, from, direction, far = Infinity) => {
  root.updateMatrixWorld(true);
  return new Raycaster(from, direction, 0, far).intersectObject(root, true)[0];
};

test('the ferry model is small, 18 m long and 7 m wide at the deck', async () => {
  assert.ok(statSync(file).size < 600 * 1024);
  const { scene } = await parse();
  const size = new Box3().setFromObject(scene.getObjectByName('Ferry_Boat')).getSize(new Vector3());
  assert.ok(Math.abs(size.z - 18) < 0.3, `length ${size.z}`);
  assert.ok(size.x >= 7 && size.x < 7.7, `width ${size.x}`);
});

test('the ferry looks the same from both ends', async () => {
  const boat = (await parse()).scene.getObjectByName('Ferry_Boat');
  boat.updateMatrixWorld(true);
  const points = new Set();
  const key = (x, y, z) => [x, y, z].map((n) => Math.round(n * 50) + 0).join();
  const all = [];
  boat.traverse((o) => {
    const at = o.geometry?.getAttribute('position');
    for (let i = 0; at && i < at.count; i++) {
      all.push(new Vector3().fromBufferAttribute(at, i));
      for (const dx of [-0.01, 0, 0.01]) for (const dy of [-0.01, 0, 0.01]) for (const dz of [-0.01, 0, 0.01]) {
        points.add(key(at.getX(i) + dx, at.getY(i) + dy, at.getZ(i) + dz));
      }
    }
  });
  const odd = all.filter((p) => !points.has(key(-p.x, p.y, -p.z)));
  // Only square caps on round parts may differ.
  assert.ok(odd.length < all.length * 0.01, `${odd.length} of ${all.length} points have no twin`);
});

test('the deck, doorways and seat are where the ride puts the passenger', async () => {
  const { scene } = await parse();
  const boat = scene.getObjectByName('Ferry_Boat');
  const down = new Vector3(0, -1, 0);
  for (const side of [-1, 1]) {
    for (const x of [FERRY_DOOR.x, FERRY_GANGWAY.hinge.x - 0.2]) {
      const deck = firstHit(boat, new Vector3(side * x, 2, 0), down);
      assert.ok(Math.abs(deck.point.y - FERRY_DOOR.y) < 0.03, `deck at ${deck.point.y}`);
    }
    // Nothing between the gangway and the aisle, at knee and head height.
    for (const y of [FERRY_DOOR.y + 0.5, FERRY_DOOR.y + 1.8]) for (const z of [-0.4, 0, 0.4]) {
      assert.equal(firstHit(boat, new Vector3(side * 4, y, z), new Vector3(-side, 0, 0), 2.5), undefined);
    }
  }
  const bench = firstHit(boat, new Vector3(FERRY_SEAT.x, 3, FERRY_SEAT.z), down);
  assert.ok(Math.abs(bench.point.y - FERRY_SEAT.y - 0.45) < 0.03, `bench at ${bench.point.y}`);
});

for (const kind of ['model', 'placeholder']) {
  test(`the ${kind} gangway comes down on the pier and folds on the far side`, async () => {
    const ferry = kind === 'model' ? await authored() : new Ferry();
    for (const island of ['main_city', 'contributor_island']) {
      ferry.moor(island);
      const { vehicle, gangway } = ferryBerth(island);
      for (const [x, y] of [[6.6, 0.24], [5.1, 0.8], [3.7, 1.33]]) {
        const at = onVehicle(vehicle, { x: gangway.side * x, y, z: 0.1 });
        const hit = firstHit(ferry.group, new Vector3(at.x, 1.9 + y, at.z), new Vector3(0, -1, 0));
        assert.ok(hit && Math.abs(hit.point.y - y) < 0.06, `${island}: tread at ${hit?.point.y}, expected ${y}`);
      }
      const far = onVehicle(vehicle, { x: -gangway.side * 5, y: 5, z: 0.1 });
      assert.equal(firstHit(ferry.group, new Vector3(far.x, 5, far.z), new Vector3(0, -1, 0)), undefined);
    }
  });
}

test('a model that fails to load leaves the boxes', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const ferry = new Ferry();
  await ferry.load({ loadAsync: async () => { throw new Error('offline'); } }, '');
  assert.ok(ferry.group.getObjectByName('PLACEHOLDER_Ferry'));
});
