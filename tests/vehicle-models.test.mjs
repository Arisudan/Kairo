import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3 } from 'three';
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

const { applyCarModel, createStylizedCarMesh } = await import('../src/game/vehicles/TrafficManager.ts');
const fileOf = (kind) => new URL(`../public/models/vehicles/${kind}.glb`, import.meta.url);
const load = async (kind) => {
  const bytes = readFileSync(fileOf(kind));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return (await new GLTFLoader().parseAsync(data, '')).scene;
};

for (const [kind, length] of [['sedan', 1.38], ['taxi', 1.24], ['van', 1.55]]) {
  test(`the ${kind} model replaces the placeholder at the same size, facing +Z, with four wheels`, async () => {
    assert.ok(statSync(fileOf(kind)).size < 150 * 1024);
    const car = createStylizedCarMesh(0xffffff, kind);
    applyCarModel(car, await load(kind));

    const box = new Box3().setFromObject(car.group);
    assert.ok(Math.abs(box.max.z - box.min.z - length) < 0.02, `length ${box.max.z - box.min.z}`);
    assert.ok(box.max.x - box.min.x <= 0.77);
    assert.ok(Math.abs(box.min.y) < 0.01, 'wheels rest on the ground');
    // Front left, front right, rear left, rear right; "left" is -x and the front is +z.
    assert.deepEqual(car.wheels.map((w) => [Math.sign(w.position.x), Math.sign(w.position.z)]), [[-1, 1], [1, 1], [-1, -1], [1, -1]]);
    for (const wheel of car.wheels) assert.ok(Math.abs(wheel.position.y - 0.12) < 0.001);
  });
}

test('a model without its wheels is rejected and the placeholder stays', async () => {
  const car = createStylizedCarMesh(0xffffff, 'sedan');
  const parts = car.group.children.length;
  const model = await load('sedan');
  model.getObjectByName('Wheel_RR').removeFromParent();
  assert.throws(() => applyCarModel(car, model), /wheel/);
  assert.equal(car.group.children.length, parts);
});
