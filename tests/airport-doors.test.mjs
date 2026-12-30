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
const { AirportDoors } = await import('../src/game/airport/entranceDoors.ts');
const { ENTRANCE_DOORS, TERMINAL, ATRIUM } = await import('../src/data/airportPlan.ts');

/** Runs the doors on for `seconds`, in steps short enough to be taken whole (`update` takes at most a second at once). */
const run = (doors, seconds, actor) => { for (let t = 0; t < seconds; t += 0.5) doors.update(0.5, actor); };
const walker = (x, z) => ({ id: 'player', x, y: 0, z, radius: 0.35 });

test('the terminal has its landside door in the south face, in the middle hall', () => {
  assert.equal(ENTRANCE_DOORS.length, 1);
  const [spec] = ENTRANCE_DOORS;
  assert.equal(spec.z, TERMINAL.maxZ);
  assert.equal(spec.x, ATRIUM.x);
  assert.ok(spec.width <= TERMINAL.maxX - TERMINAL.minX);
});

test('the door opens for someone who walks up to it, and shuts again once they have gone', () => {
  const doors = new AirportDoors();
  const id = ENTRANCE_DOORS[0].id;
  assert.equal(doors.system.state(id), 'closed');
  run(doors, 2, walker(40, -598.5)); // outside, 1.5 m from the threshold, inside its 2.5 m sensor
  assert.equal(doors.system.state(id), 'open');
  assert.equal(doors.system.openness(id), 1);
  run(doors, 10, walker(40, -598.5)); // still there, so it stays open
  assert.equal(doors.system.state(id), 'open');
  run(doors, 10, null); // nobody near: it waits out its hold, then closes
  assert.equal(doors.system.state(id), 'closed');
});

test('someone far off does not open it', () => {
  const doors = new AirportDoors();
  run(doors, 5, walker(200, -580));
  assert.equal(doors.system.state(ENTRANCE_DOORS[0].id), 'closed');
});

test('shut, the two leaves cover the whole opening, with their collision boxes under them', () => {
  const doors = new AirportDoors();
  const leaves = doors.colliders();
  assert.equal(leaves.length, 2);
  assert.deepEqual(leaves.map((l) => l.key), ['door:terminal_landside_main:0', 'door:terminal_landside_main:1']);
  const covered = leaves.reduce((sum, l) => sum + 2 * l.halfExtents[0], 0);
  assert.ok(Math.abs(covered - ENTRANCE_DOORS[0].width) < 1e-6, `leaves cover ${covered} m of ${ENTRANCE_DOORS[0].width} m`);
  for (const l of leaves) assert.ok(l.halfExtents[1] > 1.5 && l.y > 0, 'a leaf stands from the ground up');
});

test('open, the leaves draw away from the opening and their collision boxes follow', () => {
  const doors = new AirportDoors();
  run(doors, 3, walker(40, -598.5));
  const open = doors.colliders();
  const span = open.reduce((sum, l) => sum + 2 * l.halfExtents[0], 0);
  assert.ok(span <= ENTRANCE_DOORS[0].width + 1e-6, 'open leaves never cover more than the opening');
  assert.equal(doors.group.children.length, 2);
  const [a, b] = doors.group.children;
  assert.ok(Math.abs(a.position.x - 40) > 1 && Math.abs(b.position.x - 40) > 1, 'both leaves have slid clear of the middle');
});
