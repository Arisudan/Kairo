// Deterministic movement scenarios on the real resident and navigation classes.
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
const { NPCController } = await import('../src/game/npcs/NPCController.ts');
const { gait } = await import('../src/game/characters/locomotion.ts');
const { Group, Mesh, BoxGeometry, Vector3 } = await import('three');

function navWith(walls) {
  const root = new Group();
  for (const [x, z, w, d] of walls) {
    const wall = new Mesh(new BoxGeometry(w, 1, d));
    wall.position.set(x, 0.5, z);
    root.add(wall);
  }
  const nav = new NavigationManager();
  nav.buildFromRoots([root]);
  return nav;
}

const walker = (id, from, to) =>
  new NPCController(
    {
      id, name: id, archetype: 'test', spawn: from, walkSpeed: 1.3, defaultEmotion: 'neutral',
      schedule: [
        { action: 'walk', target: to, duration: 1 },
        { action: 'wait', target: to, duration: 60 },
      ],
    },
    new Group(),
    [],
  );

/** Seeded, so uneven frame times repeat exactly. */
function frames(seed) {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return 0.008 + (s / 2147483647) * 0.092;
  };
}

function simulate(npcs, nav, seconds, { dt = frames(7), playerAt = () => new Vector3(0, 0, 3) } = {}) {
  let closest = Infinity;
  let skate = 0;
  for (let t = 0; t < seconds; ) {
    const step = dt();
    t += step;
    const before = npcs.map((n) => ({ x: n.position.x, z: n.position.z }));
    const player = playerAt(t);
    npcs.forEach((npc, i) => {
      npc.update(step, nav, before.filter((_, j) => j !== i), Math.hypot(player.x - npc.position.x, player.z - npc.position.z), player, []);
      const dx = npc.position.x - before[i].x;
      const dz = npc.position.z - before[i].z;
      // Sideways travel relative to the body
      if (Math.hypot(dx, dz) > 0.005) {
        const off = Math.atan2(dx, dz) - npc.group.rotation.y;
        skate = Math.max(skate, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))));
      }
      assert.ok([npc.position.x, npc.position.y, npc.position.z, npc.group.rotation.y].every(Number.isFinite));
    });
    for (let i = 0; i < npcs.length; i++)
      for (let j = i + 1; j < npcs.length; j++)
        closest = Math.min(closest, npcs[i].position.distanceTo(npcs[j].position));
  }
  const sum = (key) => npcs.reduce((a, n) => a + n[key], 0);
  return {
    closest: Number(closest.toFixed(2)),
    arrivals: sum('destinationsReached'),
    stuck: sum('stuckCount'),
    repaths: sum('repathCount'),
    worstSkate: Number(skate.toFixed(3)),
  };
}

test('corridor: two residents meet head on and both get through', (t) => {
  // 2.2 wide between wall faces
  const nav = navWith([[0, 1.35, 8, 0.5], [0, -1.35, 8, 0.5]]);
  const result = simulate([walker('a', [-3, 0], [3, 0]), walker('b', [3, 0], [-3, 0])], nav, 20);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.arrivals, 2);
  assert.equal(result.stuck, 0);
  assert.ok(result.closest > 0.4, `overlap: ${result.closest}`);
  assert.ok(result.worstSkate < 0.05, `skated ${result.worstSkate} rad`);
});

test('crowd: eight residents cross through the same point', (t) => {
  const nav = navWith([]);
  const npcs = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const p = [Math.cos(a) * 3.5, Math.sin(a) * 3.5];
    return walker(`c${i}`, p, [-p[0], -p[1]]);
  });
  const result = simulate(npcs, nav, 30);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.arrivals, 8);
  assert.equal(result.stuck, 0);
  assert.ok(result.closest > 0.3, `overlap: ${result.closest}`);
});

test('level of detail: far, near and switching residents arrive alike', (t) => {
  const nav = navWith([[0, 2, 0.6, 3]]);
  const cases = {
    near: () => new Vector3(0, 0, 0),
    far: () => new Vector3(200, 0, 200),
    switching: (time) => (Math.floor(time / 0.7) % 2 ? new Vector3(200, 0, 200) : new Vector3(0, 0, -3)),
  };
  for (const [name, playerAt] of Object.entries(cases)) {
    const result = simulate([walker('l', [-4, 2], [4, 2])], nav, 25, { playerAt });
    t.diagnostic(`${name} ${JSON.stringify(result)}`);
    assert.equal(result.arrivals, 1, name);
    assert.equal(result.stuck, 0, name);
  }
});

test('tight corner: a route round a wall end is completed', (t) => {
  const nav = navWith([[0, 0, 0.4, 3]]);
  const result = simulate([walker('k', [-0.8, 0], [0.8, 0])], nav, 25);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.arrivals, 1);
  assert.equal(result.stuck, 0);
});

test('walk clips play at the speed the body moves', () => {
  const natural = { Player_Walk: 1.73, Player_FastWalk: 2.8, Player_Run: 4.35 };
  for (const speed of [1, 1.3, 2, 2.4, 3.1, 3.2, 4.3, 5.6]) {
    const { clip, timeScale } = gait(speed);
    assert.ok(Math.abs(natural[clip] * timeScale - speed) < 0.05, `${speed}: ${clip} x${timeScale}`);
  }
});
