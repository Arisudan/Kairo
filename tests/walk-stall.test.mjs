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
globalThis.document = { dispatchEvent: () => true };
const { CharacterController } = await import('../src/game/characters/CharacterController.ts');
const { Vector3 } = await import('three');

const still = { forward: 0, right: 0, run: false, jump: false };
// Stands in for anything the walking grid does not know about, such as a waiting car at x = 1.
const openNav = { findPath: () => [], resolveMovement: (x, z, nx, nz) => [nx, nz] };
const blockedAtX1 = { ...openNav, resolveMovement: (x, z, nx, nz) => [Math.min(nx, 1), nz] };

function walk(c, nav, seconds, dt = 0.05) {
  for (let t = 0; t < seconds; t += dt) c.update(dt, nav, still, 0);
}

function walker() {
  const c = new CharacterController('');
  c.position.set(0, 0.16, 0);
  c.yaw = Math.PI / 2;
  return c;
}

test('a walk that something blocks ends instead of pushing forever', () => {
  const c = walker();
  c.setPath([new Vector3(5, 0.16, 0)]);
  walk(c, blockedAtX1, 5);
  assert.equal(c.path.length, 0);
  assert.ok(Math.abs(c.position.x - 1) < 1e-9, `stopped at ${c.position.x}`);
});

test('a clear walk with several waypoints still arrives', () => {
  const c = walker();
  c.setPath([new Vector3(3, 0.16, 0), new Vector3(3, 0.16, 4), new Vector3(0, 0.16, 4)]);
  walk(c, openNav, 8);
  assert.equal(c.path.length, 0);
  assert.ok(Math.hypot(c.position.x, c.position.z - 4) < 0.3, `ended at ${c.position.x}, ${c.position.z}`);
});

test('a new path after a blocked one gets its own time to make progress', () => {
  const c = walker();
  c.setPath([new Vector3(5, 0.16, 0)]);
  walk(c, blockedAtX1, 5);
  c.setPath([new Vector3(-2, 0.16, 0)]);
  walk(c, blockedAtX1, 3);
  assert.ok(Math.abs(c.position.x + 2) < 0.3, `ended at ${c.position.x}`);
});

test('only a blocked walk is reported as blocked', () => {
  const c = walker();
  c.setPath([new Vector3(3, 0.16, 0)]);
  walk(c, openNav, 4);
  assert.equal(c.pathBlocked, false, 'arriving is not being blocked');
  c.setPath([new Vector3(8, 0.16, 0)]);
  walk(c, { ...openNav, resolveMovement: (x, z, nx, nz) => [Math.min(nx, 4), nz] }, 5);
  assert.equal(c.pathBlocked, true);
});

test('a new path, or dropping the walk, clears the blocked report', () => {
  const c = walker();
  for (const next of [() => c.setPath([new Vector3(-2, 0.16, 0)]), () => c.clearPath()]) {
    c.position.set(0, 0.16, 0);
    c.yaw = Math.PI / 2;
    c.setPath([new Vector3(5, 0.16, 0)]);
    walk(c, blockedAtX1, 5);
    assert.equal(c.pathBlocked, true);
    next();
    assert.equal(c.pathBlocked, false);
  }
});

// A van across the way: the walker is stopped by its face, and only findPath with the boxes gets round it.
const van = { minX: 1.3, maxX: 3.5, minZ: -2, maxZ: 2 };
function vanWorld() {
  let box = van;
  const inside = (x, z) => box && x > box.minX - 0.27 && x < box.maxX + 0.27 && z > box.minZ - 0.27 && z < box.maxZ + 0.27;
  return {
    remove: () => { box = null; },
    boxes: () => (box ? [box] : []),
    nav: { findPath: () => [], resolveMovement: (x, z, nx, nz) => (inside(nx, nz) ? [x, z] : [nx, nz]) },
  };
}

test('a walk held up by a vehicle is routed round it', () => {
  const c = walker();
  const world = vanWorld();
  c.vehicleBoxes = world.boxes;
  const asked = [];
  const nav = {
    ...world.nav,
    findPath: (from, to, extra) => {
      if (!extra) return []; // the other explorer strolling
      asked.push(extra);
      return [new Vector3(0.6, 0.16, 2.8), new Vector3(4.2, 0.16, 2.8), to.clone()];
    },
  };
  c.setPath([new Vector3(5, 0.16, 0)]);
  walk(c, nav, 8);
  assert.deepEqual(asked, [[van]]);
  assert.equal(c.pathBlocked, false);
  assert.ok(Math.hypot(c.position.x - 5, c.position.z) < 0.3, `ended at ${c.position.x}, ${c.position.z}`);
});

test('with no way round, a walk waits for the vehicle to move and then finishes', () => {
  const c = walker();
  const world = vanWorld();
  c.vehicleBoxes = world.boxes;
  c.setPath([new Vector3(5, 0.16, 0)]);
  walk(c, world.nav, 4);
  assert.equal(c.pathBlocked, false);
  world.remove();
  walk(c, world.nav, 4);
  assert.equal(c.path.length, 0);
  assert.ok(Math.abs(c.position.x - 5) < 0.3, `ended at ${c.position.x}`);
});

test('a vehicle that never moves ends the walk in the end', () => {
  const c = walker();
  const world = vanWorld();
  c.vehicleBoxes = world.boxes;
  c.setPath([new Vector3(5, 0.16, 0)]);
  walk(c, world.nav, 20);
  assert.equal(c.path.length, 0);
  assert.equal(c.pathBlocked, true);
});

test('the walking grid routes round an extra box, and only when given it', async () => {
  const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
  const nav = new NavigationManager();
  nav.buildFromRoots([]);
  const from = new Vector3(13.75, 0.16, -4);
  const to = new Vector3(13.75, 0.16, 6);
  const parked = { minX: 12.65, maxX: 14.85, minZ: -0.4, maxZ: 4 };
  assert.equal(nav.findPath(from, to).length, 1, 'clear ground is a straight walk');
  const route = [from, ...nav.findPath(from, to, [parked])];
  assert.ok(route.length > 2);
  assert.ok(route.at(-1).distanceTo(to) < 1e-6);
  for (let i = 1; i < route.length; i++) {
    for (let t = 0; t <= 1; t += 0.02) {
      const { x, z } = route[i - 1].clone().lerp(route[i], t);
      assert.ok(x < 12.38 || x > 15.12 || z < -0.67 || z > 4.27, `leg ${i} touches the car at ${x}, ${z}`);
    }
  }
});

test('a light push on the stick walks slower, and keys and diagonals keep their pace', () => {
  const pace = (input) => {
    const c = walker();
    for (let i = 0; i < 40; i++) c.update(0.05, openNav, { ...still, ...input }, 0);
    return c.speed;
  };
  assert.ok(Math.abs(pace({ forward: 0.5 }) - 1.55) < 0.01, `half a push walks at ${pace({ forward: 0.5 })}`);
  assert.ok(pace({ forward: 0.06 }) > 0.9, 'a light push glides');
  for (const input of [{ forward: 1 }, { right: -1 }, { forward: 1, right: 1 }]) assert.ok(Math.abs(pace(input) - 3.1) < 0.01);
  assert.ok(Math.abs(pace({ forward: 1, run: true }) - 6.2) < 0.01);
});
