import test from 'node:test';
import assert from 'node:assert/strict';
import { onVehicle, RideManager } from '../src/game/transport/RideManager.ts';
import { ferryRoute, FERRY_DOOR, FERRY_PATH } from '../src/game/transport/TransportManager.ts';
import { isOnLand } from '../src/game/world/land.ts';

const sail = (route, each) => {
  const rides = new RideManager();
  assert.ok(rides.start(route));
  const phases = [];
  for (let i = 0; i < 6000; i++) {
    const state = rides.update(1 / 60);
    if (phases.at(-1) !== state.phase) phases.push(state.phase);
    each?.(state, rides);
    if (state.finished) return { state, phases, seconds: (i + 1) / 60, rides };
  }
  assert.fail('the ferry never arrived');
};

for (const to of ['contributor_island', 'main_city']) {
  test(`the ferry carries the passenger to ${to}`, () => {
    const route = ferryRoute(to);
    const { state, phases, seconds, rides } = sail(route);
    assert.deepEqual(phases, ['boarding', 'riding', 'arriving', 'idle']);
    assert.ok(seconds > 15 && seconds < 45, `crossing took ${seconds} s`);
    assert.ok(Math.hypot(state.player.x - route.to.x, state.player.z - route.to.z) < 1e-6);
    assert.equal(rides.active, false);
    assert.equal(rides.departure, null);
  });
}

test('the passenger walks through a cabin doorway, on the pier side, and sits', () => {
  for (const to of ['contributor_island', 'main_city']) {
    const route = ferryRoute(to);
    const nearest = [Infinity, Infinity];
    sail(route, (state) => {
      if (state.phase === 'riding') assert.ok(state.seated);
      if (state.phase !== 'boarding' && state.phase !== 'arriving') return;
      assert.equal(state.seated, false);
      const dock = state.phase === 'boarding' ? route.from : route.to;
      const doors = [-1, 1].map((side) => onVehicle(state.vehicle, { ...FERRY_DOOR, x: side * FERRY_DOOR.x }));
      const [door] = doors.sort((a, b) => Math.hypot(a.x - dock.x, a.z - dock.z) - Math.hypot(b.x - dock.x, b.z - dock.z));
      const i = state.phase === 'boarding' ? 0 : 1;
      nearest[i] = Math.min(nearest[i], Math.hypot(state.player.x - door.x, state.player.z - door.z));
    });
    assert.ok(nearest.every((d) => d < 0.15), `${to}: missed the doorway by ${nearest}`);
  }
});

test('the ferry keeps to open water', () => {
  for (let i = 1; i < FERRY_PATH.length; i++) {
    const [ax, az] = FERRY_PATH[i - 1];
    const [bx, bz] = FERRY_PATH[i];
    for (let k = 0; k <= 1; k += 0.005) {
      const x = ax + (bx - ax) * k;
      const z = az + (bz - az) * k;
      assert.equal(isOnLand(x, z), false, `ferry path is on land at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
});

test('a ride remembers where it left from, refuses a second start and can be skipped', () => {
  const rides = new RideManager();
  const route = ferryRoute('contributor_island');
  rides.start(route);
  for (let i = 0; i < 300; i++) rides.update(1 / 60);
  assert.equal(rides.start(ferryRoute('main_city')), false);
  assert.deepEqual(rides.departure, route.from);
  rides.skip();
  let state;
  for (let i = 0; i < 200 && !state?.finished; i++) state = rides.update(1 / 60);
  assert.ok(state.finished);
  assert.ok(Math.abs(state.player.x - route.to.x) < 1e-6);
});

test('a ride offers outside, seat and cabin views, and hands the camera back', async () => {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) });
  const { CameraManager } = await import('../src/game/camera/CameraManager.ts');
  const { Vector3 } = await import('three');
  const camera = new CameraManager();
  camera.setMode('adventure');
  const vehicle = { x: 100, z: 50, yaw: 1 };
  const player = new Vector3(100, 1.4, 50);
  const frame = () => { camera.setRide(vehicle); camera.update(1 / 60, player, []); };

  frame();
  assert.equal(camera.rideView, 'outside');
  assert.equal(camera.isAtEyes(), false);
  assert.ok(camera.persp.position.distanceTo(player) > 12);
  camera.cycleThirdPersonPreset();
  frame();
  assert.equal(camera.rideView, 'seat');
  assert.equal(camera.isAtEyes(), true);
  assert.ok(Math.hypot(camera.persp.position.x - 100, camera.persp.position.z - 50) < 1e-6);
  camera.cycleThirdPersonPreset();
  frame();
  assert.equal(camera.rideView, 'cabin');
  assert.equal(camera.isAtEyes(), false);
  const away = camera.persp.position.distanceTo(player);
  assert.ok(away > 3 && away < 6, `cabin camera is ${away} m from the passenger`);
  camera.cycleThirdPersonPreset();
  assert.equal(camera.rideView, 'outside');

  camera.setRide(null);
  assert.equal(camera.rideView, null);
  camera.update(1, player, []);
  assert.ok(camera.persp.position.distanceTo(player) < 10);
});
