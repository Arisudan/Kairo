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
const { ENTRANCE_DOORS, TERMINAL } = await import('../src/data/airportPlan.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { PhysicsWorld } = await import('../src/game/physics/PhysicsWorld.ts');
const { CharacterPhysics } = await import('../src/game/physics/CharacterPhysics.ts');
const { SaveManager } = await import('../src/game/save/SaveManager.ts');
const { Group, Vector3 } = await import('three');
const walls = buildDistricts(new Group()).solids.filter((s) => s.name === 'BLD_TerminalWall');

/** Runs the doors on for `seconds`, in steps short enough to be taken whole (`update` takes at most a second at once). */
const run = (doors, seconds, actor) => { for (let t = 0; t < seconds; t += 0.5) doors.update(0.5, actor ? [actor] : []); };
const walker = (x, z) => ({ id: 'player', x, y: 0, z, radius: 0.35 });

test('the door fills the gap the terminal wall leaves for the departures entrance', () => {
  assert.equal(ENTRANCE_DOORS.length, 1);
  const [spec] = ENTRANCE_DOORS;
  const [left, right] = [spec.x - spec.width / 2, spec.x + spec.width / 2];
  const south = walls.filter((w) => w.maxZ === TERMINAL.maxZ);
  assert.ok(south.every((w) => w.maxX <= left + 1e-6 || w.minX >= right - 1e-6), 'no wall across the opening');
  assert.ok(south.some((w) => Math.abs(w.maxX - left) < 1e-6) && south.some((w) => Math.abs(w.minX - right) < 1e-6), 'wall meets both jambs');
  assert.ok(south.every((w) => spec.z > w.minZ && spec.z < w.maxZ), 'the leaves hang within the thickness of the wall');
});

/** Walks a player-sized capsule north from the road towards the hall, with the door shut or opened for them. */
async function walkIn(opens) {
  const phys = new PhysicsWorld();
  await phys.init();
  phys.buildStatic(walls.map((w) => ({ x: (w.minX + w.maxX) / 2, y: 1.1, z: (w.minZ + w.maxZ) / 2, hx: (w.maxX - w.minX) / 2, hy: 1.1, hz: (w.maxZ - w.minZ) / 2 })), 0.16);
  const doors = new AirportDoors();
  const at = new Vector3(8, 0.2, -594);
  const player = new CharacterPhysics(phys, at);
  for (let i = 0; i < 120; i++) { // 4 s at a run, 5 m/s
    doors.update(1 / 30, opens ? [walker(at.x, at.z)] : []);
    for (const leaf of doors.colliders()) phys.syncKinematicBox(leaf.key, leaf);
    phys.step(1 / 30);
    at.copy(player.move(new Vector3(0, -0.02, -5 / 30)).position);
  }
  return at.z;
}

test('shut, the leaves stop a body; opening for it, they let it run through into the hall', async () => {
  assert.ok(await walkIn(false) > TERMINAL.maxZ - 0.25, 'stopped at the shut door');
  assert.ok(await walkIn(true) < TERMINAL.maxZ - 5, 'ran through the open door');
});

test('someone standing in the doorway holds it open', () => {
  const doors = new AirportDoors();
  const { id, x, z } = ENTRANCE_DOORS[0];
  run(doors, 20, walker(x, z));
  assert.equal(doors.system.state(id), 'open');
});

test('the door opens for someone who walks up to it, and shuts again once they have gone', () => {
  const doors = new AirportDoors();
  const id = ENTRANCE_DOORS[0].id;
  assert.equal(doors.system.state(id), 'closed');
  run(doors, 2, walker(8, -598.5)); // outside, inside its sensor
  assert.equal(doors.system.state(id), 'open');
  assert.equal(doors.system.openness(id), 1);
  run(doors, 10, walker(8, -598.5)); // still there, so it stays open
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
  run(doors, 3, walker(8, -598.5));
  const open = doors.colliders();
  const span = open.reduce((sum, l) => sum + 2 * l.halfExtents[0], 0);
  assert.ok(span <= ENTRANCE_DOORS[0].width + 1e-6, 'open leaves never cover more than the opening');
  assert.equal(doors.group.children.length, 2);
  const [a, b] = doors.group.children;
  assert.ok(Math.abs(a.position.x - 8) > 1 && Math.abs(b.position.x - 8) > 1, 'both leaves have slid clear of the middle');
});

test('the door opens for someone coming out of the hall, and never shuts on whoever is still in it', () => {
  const doors = new AirportDoors();
  const id = ENTRANCE_DOORS[0].id;
  const resident = { ...walker(8, -603), id: 'resident' };
  assert.ok(doors.near(resident.x, resident.z), 'the game passes them on to the door');
  run(doors, 2, resident);
  assert.equal(doors.system.state(id), 'open');
  doors.update(1, [walker(200, -580), { ...walker(8, ENTRANCE_DOORS[0].z), id: 'townsperson' }]);
  run(doors, 10, { ...walker(8, ENTRANCE_DOORS[0].z), id: 'townsperson' });
  assert.equal(doors.system.state(id), 'open');
  assert.equal(doors.near(200, -580), false);
});

test('a door is saved and comes back as it stood; old and damaged saves leave it shut', () => {
  const id = ENTRANCE_DOORS[0].id;
  const first = new AirportDoors();
  run(first, 3, walker(8, -598.5));
  const load = (doors) => {
    globalThis.localStorage = { getItem: (k) => (k === 'kairo_save_v1' ? JSON.stringify({ version: 6, doors }) : null), setItem() {}, removeItem() {} };
    return new SaveManager(new Set(), new Set(), new Set(), new Set()).data.doors;
  };
  const kept = load(first.system.serialize());
  assert.deepEqual(kept, { [id]: { locked: false, open: 1 } });
  const again = new AirportDoors();
  again.system.restore(kept);
  assert.equal(again.system.state(id), 'open');
  assert.equal(load(undefined), undefined);
  assert.equal(load({ gone: { locked: true, open: 0 }, [id]: { locked: 'yes', open: null } }), undefined);
  delete globalThis.localStorage;
});
