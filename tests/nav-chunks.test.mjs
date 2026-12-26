import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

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
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { Mesh, BoxGeometry, Vector3 } = await import('three');

const at = (x, z) => new Vector3(x, 0.16, z);
const fresh = () => {
  const nav = new NavigationManager();
  nav.buildFromRoots([]);
  return nav;
};

test('chunks are made only where a walk goes, and again after the buildings change', () => {
  const nav = fresh();
  assert.equal(nav.chunkCount, 0);
  assert.ok(nav.findPath(at(10, 10), at(20, 10)).length);
  assert.equal(nav.chunkCount, 1);
  nav.setBuildingRoots([]);
  assert.equal(nav.chunkCount, 0);
});

test('a route crosses a chunk edge and goes round a wall that straddles it', () => {
  const nav = fresh();
  // x = 0 is a chunk edge; the wall lies across it, between the two ends.
  const wall = new Mesh(new BoxGeometry(10, 2, 1));
  wall.position.set(0, 1, 9);
  nav.setBuildingRoots([wall]);
  const from = at(0, 5);
  const path = nav.findPath(from, at(0, 13));
  assert.ok(path.length > 1, 'no way round');
  assert.ok(path.some((p) => Math.abs(p.x) > 5), 'went through the wall');
  assert.ok(Math.hypot(path.at(-1).x, path.at(-1).z - 13) < 0.5);
  let last = from;
  for (const p of path) {
    for (let t = 0; t <= 1; t += 0.02) {
      assert.ok(!nav.isPointBlocked(last.x + (p.x - last.x) * t, last.z + (p.z - last.z) * t, 0.2));
    }
    last = p;
  }
});

test('a vehicle standing in the way is routed round without changing the grid', () => {
  const nav = fresh();
  const van = { minX: -2, maxX: 2, minZ: 8, maxZ: 10 };
  const path = nav.findPath(at(0, 5), at(0, 13), [van]);
  assert.ok(path.some((p) => Math.abs(p.x) > 2), 'drove through the van');
  assert.equal(nav.findPath(at(0, 5), at(0, 13)).length, 1);
});

test('a place across the sea is reached by way of the bridge, without a long wait', () => {
  const nav = fresh();
  const started = performance.now();
  const path = nav.findPath(at(0, 5), at(365, 101.8));
  assert.ok(performance.now() - started < 3000, 'the search took too long');
  assert.ok(path.length > 1 && Math.hypot(path.at(-1).x - 365, path.at(-1).z - 101.8) < 1, 'no route');
  assert.ok(path.some((p) => p.x > 200 && p.z < -38), 'did not go by the bridge');
});
