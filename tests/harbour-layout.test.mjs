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
const { placeFishingBerths, navigationMarks, distanceToLand, distanceToPath } = await import('../src/game/harbour/layout.ts');
const { ALL_LAND, PORT_LAND } = await import('../src/game/world/land.ts');
const { FERRY_PATH } = await import('../src/game/transport/TransportManager.ts');

// Open water for the fishing harbour, checked against the land and the ferry route.
const ZONE = { minX: 120, maxX: 200, minZ: 30, maxZ: 90 };
const LANDS = [...ALL_LAND, PORT_LAND];
const plan = { seed: 7, zone: ZONE, count: 12 };

test('the same seed gives the same harbour layout', () => {
  assert.deepEqual(placeFishingBerths(plan), placeFishingBerths(plan));
});

test('fishing berths fill the zone and keep clear of land and the ferry route', () => {
  const berths = placeFishingBerths(plan);
  assert.equal(berths.length, plan.count);
  const reach = Math.hypot(9, 3.2) / 2;
  for (const b of berths) {
    assert.ok(b.x >= ZONE.minX && b.x <= ZONE.maxX && b.z >= ZONE.minZ && b.z <= ZONE.maxZ, 'berth outside its zone');
    for (const land of LANDS) assert.ok(distanceToLand(b.x, b.z, land) >= reach + 8, `berth ${b.x.toFixed(1)}, ${b.z.toFixed(1)} too close to land`);
    assert.ok(distanceToPath(b.x, b.z, FERRY_PATH) >= reach + 8, `berth ${b.x.toFixed(1)}, ${b.z.toFixed(1)} blocks the ferry route`);
  }
});

test('no two fishing berths overlap', () => {
  const berths = placeFishingBerths(plan);
  for (let i = 0; i < berths.length; i++) {
    for (let j = i + 1; j < berths.length; j++) {
      const d = Math.hypot(berths[i].x - berths[j].x, berths[i].z - berths[j].z);
      assert.ok(d > 2 * Math.hypot(9, 3.2) / 2, 'two berths overlap');
    }
  }
});

test('navigation marks come in red and green pairs, clear of land', () => {
  const channel = [[150, 30], [150, 90], [190, 90]];
  const marks = navigationMarks(channel);
  const red = marks.filter((m) => m.colour === 'red').length;
  assert.equal(red * 2, marks.length, 'every red mark needs a green partner');
  for (const m of marks) assert.ok(distanceToLand(m.x, m.z, PORT_LAND) > 3 || m.z > PORT_LAND.maxZ, 'a mark sits on the port quay');
});

test('red marks sit on the left of travel (port), green on the right', () => {
  // Travelling +z: left is +x, so red must have larger x than the channel.
  const marks = navigationMarks([[150, 30], [150, 90]]);
  for (const m of marks.filter((m) => m.colour === 'red')) assert.ok(m.x > 150, 'red mark on the right of travel');
  for (const m of marks.filter((m) => m.colour === 'green')) assert.ok(m.x < 150, 'green mark on the left of travel');
});
