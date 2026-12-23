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
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { NPCController } = await import('../src/game/npcs/NPCController.ts');
const { Group, Mesh, BoxGeometry, Vector3 } = await import('three');

function wallAtX2() {
  const wall = new Mesh(new BoxGeometry(1, 1, 4));
  wall.position.set(2.5, 0.5, 0); // faces at x = 2 and x = 3
  const root = new Group();
  root.add(wall);
  const nav = new NavigationManager();
  nav.buildFromRoots([root]);
  return nav;
}

test('a vehicle driving at a wall from outside keeps its full margin', () => {
  const nav = wallAtX2();
  let x = 0;
  for (let i = 0; i < 100; i++) [x] = nav.resolveMovement(x, 0, x + 0.1, 0, 0.45);
  assert.ok(x < 2 - 0.45, `stopped at ${x}`);
  // Even already inside the margin, a vehicle gets no closer
  assert.equal(nav.resolveMovement(1.7, 0, 1.8, 0, 0.45)[0], 1.7);
});

test('a walker inside the margin or the wall can get out, never through', () => {
  const nav = wallAtX2();
  assert.ok(nav.resolveMovement(1.9, 0, 1.8, 0, 0.24, true)[0] < 1.9);
  assert.equal(nav.resolveMovement(1.9, 0, 2.1, 0, 0.24, true)[0], 1.9);
  let x = 2.2;
  for (let i = 0; i < 50; i++) [x] = nav.resolveMovement(x, 0, x - 0.1, 0, 0.24, true);
  assert.ok(x < 2, `still inside at ${x}`);
});

test('the heading toward a talk partner is dropped when the talk ends', () => {
  const def = {
    id: 't', name: 't', archetype: 't', spawn: [0, 0], walkSpeed: 1.4, defaultEmotion: 'neutral',
    schedule: [{ action: 'walk', target: [6, 0], duration: 1 }],
  };
  const npc = new NPCController(def, new Group(), []);
  const nav = new NavigationManager();
  nav.buildFromRoots([]);
  const away = new Vector3(100, 0, 100);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) npc.update(0.05, nav, [], 1, away, []);
  };
  run(1);
  npc.beginTalk(new Vector3(npc.position.x - 3, 0, npc.position.z)); // partner is behind
  run(1);
  npc.endTalk();
  run(1);
  assert.equal(npc.fsm.state, 'walking');
  const walkingYaw = npc.group.rotation.y;
  npc.fsm.transition('waiting'); // stopped for traffic
  run(1);
  assert.ok(Math.abs(npc.group.rotation.y - walkingYaw) < 0.05, 'turned back to the old talk partner');
});
