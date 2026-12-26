import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3, Vector3 } from 'three';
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

const { applyCarModel, createStylizedCarMesh, TrafficManager, VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');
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

for (const [kind, length, height] of [['schoolbus', 7.5, 2.8], ['police', 4.6, 2]]) {
  test(`the ${kind} model is real size, fits its collision box and faces +Z`, async () => {
    assert.ok(statSync(fileOf(kind)).size < 400 * 1024);
    const car = createStylizedCarMesh(0xffffff, kind);
    applyCarModel(car, await load(kind));
    const box = new Box3().setFromObject(car.group);
    const [halfWidth, , halfLength] = VEHICLES[kind].halfExtents;
    assert.ok(Math.abs(box.max.z - box.min.z - length) < 0.35, `length ${box.max.z - box.min.z}`);
    assert.ok(Math.abs(box.max.y - height) < 0.15, `height ${box.max.y}`);
    assert.ok(Math.abs(box.min.y) < 0.01, 'wheels rest on the ground');
    assert.ok(box.max.z < halfLength + 0.2 && box.max.x < halfWidth + 0.2);
    assert.deepEqual(car.wheels.map((w) => [Math.sign(w.position.x), Math.sign(w.position.z)]), [[-1, 1], [1, 1], [-1, -1], [1, -1]]);
    for (const wheel of car.wheels) assert.ok(Math.abs(wheel.position.y - VEHICLES[kind].wheelRadius) < 0.001);
    assert.equal(car.beacons?.length ?? 0, kind === 'police' ? 2 : 0);
  });
}

const drive = (traffic, seconds, player = new Vector3(0, 0, 500), each = () => {}) => {
  for (let t = 0; t < seconds; t += 0.05) {
    traffic.update(0.05, { syncKinematicVehicle() {} }, player);
    each();
  }
};
const start = () => {
  const traffic = new TrafficManager();
  traffic.init({ syncKinematicVehicle() {} });
  const of = (kind) => traffic.cars.find((c) => c.kind === kind);
  return { traffic, bus: of('schoolbus'), police: of('police') };
};

test('the bus and the police car complete the port, town and airport loop without touching', () => {
  const { traffic, bus, police } = start();
  const seen = new Set();
  let closest = Infinity;
  drive(traffic, 110, undefined, () => {
    for (const [name, x, z] of [['port', 108, -30], ['town', 15, -43], ['airport', 58, -141]]) {
      for (const c of [bus, police]) if (Math.hypot(c.position.x - x, c.position.z - z) < 6) seen.add(`${c.kind} ${name}`);
    }
    closest = Math.min(closest, bus.position.distanceTo(police.position));
  });
  assert.equal(seen.size, 6, [...seen].join());
  // Passing each other on opposite sides of the street is as near as they get.
  assert.ok(closest > 2.7, `${closest} m apart`);
});

test('a vehicle stops behind the one in front instead of driving through it', () => {
  const { traffic, bus, police } = start();
  drive(traffic, 12);
  const back = new Vector3(Math.sin(bus.yaw), 0, Math.cos(bus.yaw));
  police.position.copy(bus.position).addScaledVector(back, -14);
  police.yaw = bus.yaw;
  police.wpIdx = bus.wpIdx;
  const blocker = bus.position.clone().addScaledVector(back, 6);
  drive(traffic, 6, blocker);
  const gap = bus.position.distanceTo(police.position) - VEHICLES.schoolbus.halfExtents[2] - VEHICLES.police.halfExtents[2];
  assert.ok(gap > 1.5 && gap < 4, `${gap} m between bumpers`);
  assert.ok(blocker.distanceTo(bus.position) > VEHICLES.schoolbus.halfExtents[2], 'the bus stopped before the player');
});
