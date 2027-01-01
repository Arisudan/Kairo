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
const { NPCController } = await import('../src/game/npcs/NPCController.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { inCar, wayOut, CAR_CLEARANCE } = await import('../src/game/npcs/standingCars.ts');
const { NPC_REGISTRY } = await import('../src/game/npcs/NPCRegistry.ts');
const { Group, Vector3 } = await import('three');

const nav = new NavigationManager();
nav.buildFromRoots([]);
const far = new Vector3(500, 0, 500);
const near = new Vector3(3, 0, 9);
/** A car across the corridor z = 6, with its middle at (x, z). */
const car = (x, z = 6, halfX = 1, halfZ = 2.2) => ({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
/** Physically inside the metal, not just inside the margin. */
const inside = (o, p) => p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ;

function resident(spawn, target) {
  const def = {
    ...NPC_REGISTRY[0],
    spawn,
    schedule: [
      { action: 'walk', target, duration: 1 },
      { action: 'wait', target, duration: 600 },
    ],
  };
  return new NPCController(def, new Group(), []);
}

/** Runs the walk; `boxes` may be a function of time. Fails if anyone walks into a car. */
function run(npcs, boxes, seconds, { player = far, dt = 1 / 30, vehicles = [] } = {}) {
  for (let t = 0; t < seconds; t += dt) {
    const standing = typeof boxes === 'function' ? boxes(t) : boxes;
    for (const n of npcs) {
      const before = { x: n.position.x, z: n.position.z };
      const others = npcs.filter((o) => o !== n).map((o) => o.position);
      const distance = Math.hypot(player.x - n.position.x, player.z - n.position.z);
      n.update(dt, nav, others, distance, player, vehicles, standing);
      for (const o of standing) {
        assert.ok(inside(o, before) || !inside(o, n.position), `walked into a car at t=${t.toFixed(2)}`);
      }
    }
  }
}
const arrived = (n, [x, z]) => Math.hypot(n.position.x - x, n.position.z - z) < 0.7;

test('a resident walks round a standing car', () => {
  const n = resident([-1.5, 6], [10.5, 6]);
  run([n], [car(4)], 30, { player: near });
  assert.ok(arrived(n, [10.5, 6]), `ended at ${n.position.x}, ${n.position.z}`);
});

test('distant residents, updating less often, still walk round it', () => {
  const n = resident([-1.5, 6], [10.5, 6]);
  run([n], [car(4)], 60);
  assert.ok(arrived(n, [10.5, 6]), `ended at ${n.position.x}, ${n.position.z}`);
});

test('two residents going opposite ways both get past', () => {
  const a = resident([-1.5, 6], [10.5, 6]);
  const b = resident([10.5, 6], [-1.5, 6]);
  run([a, b], [car(4)], 45, { player: near });
  assert.ok(arrived(a, [10.5, 6]) && arrived(b, [-1.5, 6]), `${a.position.x}, ${b.position.x}`);
});

test('a destination under a car is waited for, then given up, without going in', () => {
  const n = resident([-1.5, 6], [4, 6]);
  run([n], [car(4)], 40, { player: near });
  assert.equal(n.fsm.state, 'waiting');
  assert.ok(!inCar([car(4)], n.position.x, n.position.z));
});

test('a waiting resident carries on once the car leaves', () => {
  const n = resident([-1.5, 6], [4, 6]);
  run([n], (t) => (t < 8 ? [car(4)] : []), 25, { player: near });
  assert.ok(arrived(n, [4, 6]), `ended at ${n.position.x}, ${n.position.z}`);
});

test('a car that stops over someone, reversed in or not, is stepped out of and left alone', () => {
  const n = resident([0, 6], [0, 6]);
  const over = car(0.2);
  run([n], [], 2, { player: near });
  run([n], [over], 4, { player: near });
  assert.ok(!inCar([over], n.position.x, n.position.z), `still at ${n.position.x}, ${n.position.z}`);
  const settled = n.position.clone();
  run([n], [over], 3, { player: near });
  assert.ok(n.position.distanceTo(settled) < 1e-6, 'jitters after getting out');
});

test('a car in motion is not treated as standing', () => {
  const n = resident([-1.5, 6], [10.5, 6]);
  run([n], [], 0.2, { player: near, vehicles: [{ id: 'm', x: n.position.x + 1, z: 6, vx: -3, vz: 0 }] });
  assert.equal(n.fsm.state, 'stumbling');
});

test('the way out avoids a second car and blocked ground', () => {
  const boxes = [car(0, 0), car(2.4, 0)];
  const spot = wayOut(boxes, { x: 0.9, z: 0 }, () => true);
  assert.ok(spot && !inCar(boxes, spot.x, spot.z));
  assert.equal(wayOut(boxes, { x: 0.9, z: 0 }, () => false), null);
  assert.equal(wayOut(boxes, { x: -1 - CAR_CLEARANCE - 0.1, z: 0 }, () => true), null);
});

test('a car parked just off the walk does not turn anyone aside', () => {
  // Its near side is 0.5 m from the corridor, outside the room a resident keeps (0.3 m).
  const trail = (box) => {
    const n = resident([-1.5, 6], [10.5, 6]);
    const at = [];
    run([n], () => {
      at.push([n.position.x, n.position.z]);
      return box;
    }, 30, { player: near });
    assert.ok(arrived(n, [10.5, 6]), `ended at ${n.position.x}, ${n.position.z}`);
    return at;
  };
  const open = trail([]);
  for (const z of [6 + 1.5, 6 - 1.5]) assert.deepEqual(trail([car(4, z, 2.2, 1)]), open);
});
