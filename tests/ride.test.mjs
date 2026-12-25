import test from 'node:test';
import assert from 'node:assert/strict';
import { RideManager } from '../src/game/transport/RideManager.ts';
import { ferryRoute, FERRY_PATH } from '../src/game/transport/TransportManager.ts';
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
  for (let i = 0; i < 100 && !state?.finished; i++) state = rides.update(1 / 60);
  assert.ok(state.finished);
  assert.ok(Math.abs(state.player.x - route.to.x) < 1e-6);
});
