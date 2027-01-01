import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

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
const { isOnLand, SHORES, shorePoint, WORLD_BOUNDS } = await import('../src/game/world/land.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { ISLAND_TERMINAL_LAND } = await import('../src/data/metroPlan.ts');
const { FERRY_PATH } = await import('../src/game/transport/TransportManager.ts');
const { Group, Vector3 } = await import('three');

const nav = new NavigationManager();
nav.buildFromRoots(buildDistricts(new Group()).collisionRoots);

test('the coast is irregular and closed at its corners', () => {
  for (const s of SHORES) {
    assert.equal(s.points[0][1], 0);
    assert.equal(s.points.at(-1)[1], 0);
    s.points.slice(1).forEach(([along], i) => assert.ok(along > s.points[i][0], `${s.side} goes backwards`));
    assert.ok(new Set(s.points.map(([, reach]) => reach)).size > 2, `${s.side} is straight`);
  }
});

test('each cape is land with sea beyond it', () => {
  for (const s of SHORES) {
    for (const [along, reach] of s.points.slice(1, -1)) {
      if (reach < 2) continue;
      assert.ok(isOnLand(...shorePoint(s, along, reach - 0.5)), `${s.side} at ${along} is not land`);
      const [x, z] = shorePoint(s, along, reach);
      // The metro terminal is built out from the island's south shore, over these capes.
      const built = x > ISLAND_TERMINAL_LAND.minX && x < ISLAND_TERMINAL_LAND.maxX && z > ISLAND_TERMINAL_LAND.minZ && z < ISLAND_TERMINAL_LAND.maxZ;
      if (!built) assert.ok(!isOnLand(...shorePoint(s, along, reach + 0.5)), `${s.side} at ${along} has no sea`);
      assert.ok(x >= WORLD_BOUNDS.minX && x <= WORLD_BOUNDS.maxX && z >= WORLD_BOUNDS.minZ && z <= WORLD_BOUNDS.maxZ);
    }
  }
});

test('the beach shore can be walked to from the town', () => {
  const end = nav.findPath(new Vector3(15, 0.16, 6), new Vector3(-3, 0.16, 76)).at(-1);
  assert.ok(end && Math.hypot(end.x + 3, end.z - 76) < 2);
});

test('the ferry stays at sea between the two berths', () => {
  for (let i = 1; i < FERRY_PATH.length; i++) {
    const [ax, az] = FERRY_PATH[i - 1];
    const [bx, bz] = FERRY_PATH[i];
    const length = Math.hypot(bx - ax, bz - az);
    // The hull is 18 m by 7 m about its middle, lying along the leg it is sailing.
    const [fx, fz] = [(bx - ax) / length, (bz - az) / length];
    for (let t = 0; t <= length; t += 1) {
      for (const along of [-9, 0, 9]) for (const across of [-3.5, 3.5]) {
        const x = ax + fx * t + fx * along - fz * across;
        const z = az + fz * t + fz * along + fx * across;
        for (const s of SHORES) {
          const sideways = s.side === 'west' || s.side === 'east';
          const [a, b] = [s.points[0][0], s.points.at(-1)[0]];
          const where = sideways ? z : x;
          if (where < a || where > b) continue;
          const i2 = s.points.findIndex(([p]) => p >= where);
          const [p0, r0] = s.points[Math.max(0, i2 - 1)];
          const [p1, r1] = s.points[i2];
          const reach = p1 === p0 ? r0 : r0 + ((r1 - r0) * (where - p0)) / (p1 - p0);
          const out = ((sideways ? x : z) - s.base) * (s.side === 'west' || s.side === 'north' ? -1 : 1);
          assert.ok(!(out >= 0 && out <= reach), `hull at ${x.toFixed(1)},${z.toFixed(1)} is aground`);
        }
      }
    }
  }
});

test('the navigation grid opens exactly the cells that are on land', () => {
  const bare = new NavigationManager();
  bare.buildFromRoots([]);
  const { cols, rows, originX, originZ } = bare; // private only to TypeScript
  let wrong = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const land = isOnLand(originX + (c + 0.5) * 0.5, originZ + (r + 0.5) * 0.5, 0.28);
      if (bare.cellBlocked(c, r) === land) wrong++;
    }
  }
  assert.ok(cols * rows > 0);
  assert.equal(wrong, 0);
});
