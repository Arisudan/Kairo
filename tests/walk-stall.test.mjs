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
