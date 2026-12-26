import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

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

const { overlap } = await import('../src/game/vehicles/footprint.ts');
const { TrafficManager } = await import('../src/game/vehicles/TrafficManager.ts');
const { VehicleController } = await import('../src/game/vehicles/VehicleController.ts');
const { Group, Vector3 } = await import('three');

const lane = { waypoints: [new Vector3(0, 0, 0), new Vector3(0, 0, 200)], speed: 8 };
const car = (id, x, z, over = {}) => ({
  id, kind: 'sedan', group: new Group(), wheels: [], lane, wpIdx: 1, position: new Vector3(x, 0, z), yaw: 0,
  speed: 8, vx: 0, vz: 0, occupiedByPlayer: false, ...over,
});
const phys = { syncKinematicVehicle() {} };
const openRoad = { resolveMovement: (_x, _z, nx, nz) => [nx, nz] };
const gas = { throttle: 1, steer: 0, brake: false };
const run = (seconds, step) => { for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60); };

test('footprints overlap only when they touch, whatever their headings', () => {
  const at = (x, z, yaw) => ({ x, z, yaw, halfWidth: 1.1, halfLength: 2.2 });
  assert.ok(overlap(at(0, 0, 0), at(0, 4.3, 0)) > 0);
  assert.ok(overlap(at(0, 0, 0), at(0, 4.5, 0)) <= 0);
  assert.ok(overlap(at(0, 0, 0), at(3.2, 0, Math.PI / 2)) > 0);
  assert.ok(overlap(at(0, 0, 0), at(2.3, 0, 0)) <= 0);
});

test('the car the player drives stops at another car and can back away', () => {
  const traffic = new TrafficManager();
  const mine = car('mine', 0, 0);
  const other = car('other', 0, 12, { parked: true });
  traffic.cars.push(mine, other);
  const wheel = new VehicleController({ emit() {} });
  wheel.enter(mine);
  run(4, (dt) => {
    wheel.update(dt, gas, openRoad, phys, traffic);
    assert.ok(mine.position.z <= other.position.z - 4.4 + 1e-6, `drove into the car at ${mine.position.z}`);
  });
  assert.ok(mine.position.z > 6, 'it should get close first');
  const stopped = mine.position.z;
  run(1, (dt) => wheel.update(dt, { throttle: -1, steer: 0, brake: false }, openRoad, phys, traffic));
  assert.ok(mine.position.z < stopped - 1);
});

test('traffic stops behind a car left across its lane, and it drives off once the player has gone', () => {
  const traffic = new TrafficManager();
  const driver = car('driver', 0, 0);
  const left = car('left', 0, 30, { parked: true, yaw: Math.PI / 2 });
  traffic.cars.push(driver, left);
  run(10, (dt) => traffic.update(dt, phys, new Vector3(2, 0, 30)));
  assert.ok(driver.position.z < 30 - 2.2 - 1.1, `drove through the parked car: ${driver.position.z}`);
  assert.ok(driver.position.z > 15, 'it should pull up close');
  run(30, (dt) => traffic.update(dt, phys, new Vector3(2, 0, 30)));
  assert.equal(left.parked, true, 'it must not move while the player is beside it');
  run(5, (dt) => traffic.update(dt, phys, new Vector3(500, 0, 500)));
  assert.equal(left.parked, false);
});

const parkedFor = (traffic, c, seconds = 25) => {
  const far = new Vector3(500, 0, 500);
  run(seconds, (dt) => { c.blocking = c.parked; traffic.update(dt, phys, far); });
};
const east = { waypoints: [new Vector3(100, 0, 0), new Vector3(100, 0, 200)], speed: 5 };

test('a car left in another lane joins the nearest one, not the one it came from', () => {
  const traffic = new TrafficManager();
  const left = car('left', 95, 50, { parked: true });
  traffic.cars.push(left, car('there', 100, 150, { lane: east }));
  parkedFor(traffic, left);
  assert.equal(left.parked, false);
  assert.equal(left.lane, east);
  assert.equal(left.speed, east.speed);
  assert.ok(Math.abs(left.position.x - 100) < 1, `not on the lane: ${left.position.x}`);
});

test('a car with no safe way to a lane stays parked', () => {
  for (const [x, solid] of [[50, () => false], [5, (px) => px < 3]]) {
    const traffic = new TrafficManager();
    traffic.solid = solid;
    const left = car('left', x, 50, { parked: true });
    traffic.cars.push(left);
    parkedFor(traffic, left);
    assert.equal(left.parked, true);
    assert.equal(left.position.x, x);
  }
});

test('a car does not rejoin through another vehicle', () => {
  const traffic = new TrafficManager();
  const left = car('left', 6, 50, { parked: true });
  traffic.cars.push(left, car('wall', 3, 50, { parked: true }));
  parkedFor(traffic, left);
  assert.equal(left.parked, true);
});
