import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The game imports without file extensions; let Node follow them.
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
const { PhysicsWorld } = await import('../src/game/physics/PhysicsWorld.ts');
const { CharacterController } = await import('../src/game/characters/CharacterController.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { Vector3 } = await import('three');

const FLOOR = 0.16;
const DT = 1 / 60;

/** A real controller on real Rapier colliders, stepped at a fixed rate. */
async function scene(boxes) {
  const phys = new PhysicsWorld();
  await phys.init();
  phys.buildStatic(boxes, FLOOR);
  const nav = new NavigationManager();
  nav.buildFromRoots([]);
  const player = new CharacterController('');
  player.attachPhysics(phys);
  const run = (seconds, input = {}, each = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      player.update(DT, nav, { forward: 0, right: 0, run: false, jump: false, ...input }, 0);
      phys.step(DT);
      each();
    }
  };
  return { player, run };
}

test('walking off a ledge falls to the ground instead of carrying on through the air', async () => {
  const { player, run } = await scene([{ x: 0, y: FLOOR + 0.4, z: 0, hx: 1, hy: 0.4, hz: 1 }]);
  player.teleport(new Vector3(0, FLOOR + 0.82, 0));
  run(0.5);
  assert.ok(player.position.y > FLOOR + 0.75, `standing on the box, at ${player.position.y}`);
  run(2, { forward: 1 });
  assert.ok(player.position.z < -2, `walked clear of the box, at ${player.position.z}`);
  assert.ok(player.position.y < FLOOR + 0.1, `left in the air at ${player.position.y}`);
});

test('walking on flat ground never counts as falling', async () => {
  const { player, run } = await scene([]);
  player.teleport(new Vector3(0, FLOOR, 0));
  run(0.5);
  let highest = 0;
  let lowest = Infinity;
  run(2, { forward: 1, run: true }, () => {
    highest = Math.max(highest, player.position.y);
    lowest = Math.min(lowest, player.position.y);
  });
  assert.ok(highest - lowest < 0.05, `height moved between ${lowest} and ${highest}`);
});

/** Jumps once from the floor and reports how high the feet got and for how long they were up. */
async function jump(boxes) {
  const { player, run } = await scene(boxes);
  player.teleport(new Vector3(0, FLOOR, 0));
  run(0.5);
  let apex = 0;
  let airborne = 0;
  const watch = () => {
    const rise = player.position.y - FLOOR;
    apex = Math.max(apex, rise);
    if (rise > 0.1) airborne += DT;
  };
  run(DT, { jump: true }, watch);
  run(1.5, {}, watch);
  return { apex, airborne, landed: player.position.y - FLOOR < 0.1 };
}

test('a jump that hits a ceiling comes straight back down', async () => {
  // The capsule is 1.78 m tall: this ceiling leaves 0.3 m of headroom.
  const open = await jump([]);
  const roofed = await jump([{ x: 0, y: FLOOR + 2.08 + 0.2, z: 0, hx: 2, hy: 0.2, hz: 2 }]);
  assert.ok(open.apex > 0.75, `the jump only reached ${open.apex.toFixed(2)} m in the open`);
  assert.ok(roofed.apex > 0.2, `the jump never got going: ${roofed.apex.toFixed(2)} m`);
  assert.ok(roofed.apex < 0.4, `the ceiling did not stop the climb: ${roofed.apex.toFixed(2)} m`);
  assert.ok(roofed.airborne < 0.4, `hung under the ceiling for ${roofed.airborne.toFixed(2)} s`);
  assert.ok(open.landed && roofed.landed);
});
