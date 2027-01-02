import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const rail = await import('../src/data/railPlan.ts');
const { along } = await import('../src/game/transport/RailSim.ts');
const { TERMINAL, UPPER, RAIL_HALL, STAFF_DOOR } = await import('../src/data/airportPlan.ts');

const at = (id) => along(rail.SHUTTLE_LINE, rail.SHUTTLE_STOPS.find((s) => s.id === id).s);

test('the airport shuttle is one of the rail trains', () => {
  assert.equal(rail.SHUTTLE_TRAINS.length, 1);
  assert.ok(rail.RAIL_PLANS.includes(rail.SHUTTLE_TRAINS[0]));
});

test('the shuttle stops on the second floor inside the terminal', () => {
  const p = at('shuttle-terminal');
  assert.ok(p.x > TERMINAL.minX && p.x < TERMINAL.maxX, `x ${p.x} is off the terminal`);
  assert.ok(Math.abs(p.z - RAIL_HALL.z) <= RAIL_HALL.halfWidth, `z ${p.z} is off the rail hall`);
  assert.ok(p.y > UPPER.y && p.y < UPPER.y + 1, `height ${p.y} is not the second floor (${UPPER.y})`);
});

test('the shuttle track runs clear of every building; low fences and walls are passed on the viaduct', async () => {
  const { Group } = await import('three');
  const { buildDistricts } = await import('../src/game/world/Districts.ts');
  const { solids } = buildDistricts(new Group());
  const pts = rail.SHUTTLE_TOP;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const m = 2;
    // Low fences and walls are passed on the viaduct; only buildings count.
    const hits = solids.filter((s) => s.height > 2.5 && s.minX < Math.max(ax, bx) + m && s.maxX > Math.min(ax, bx) - m
      && s.minZ < Math.max(az, bz) + m && s.maxZ > Math.min(az, bz) - m);
    assert.deepEqual(hits.map((s) => s.name), [], `leg ${i} runs into a building`);
  }
});

test('the shuttle also stops at the Airport Road stop on the metro ring', () => {
  const stop = rail.METRO_STOPS.find((m) => m.id === 'airport');
  const p = at('shuttle-road');
  assert.ok(Math.hypot(p.x - stop.at[0], p.z - stop.at[1]) < 20, `shuttle stop ${p.x},${p.z} is away from ${stop.at}`);
});

test('the shuttle track bends in curves, never kinks', () => {
  const pts = rail.SHUTTLE_TOP;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
    const b = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    assert.ok(turn < 0.3, `a ${(turn * 180 / Math.PI).toFixed(0)} degree kink at (${pts[i][0].toFixed(0)}, ${pts[i][1].toFixed(0)})`);
  }
});

test('the shuttle calls at the outside airport gate station on both legs', () => {
  const gates = rail.SHUTTLE_STOPS.filter((s) => s.id.startsWith('shuttle-outside'));
  assert.equal(gates.length, 2);
  for (const s of gates) {
    const p = along(rail.SHUTTLE_LINE, s.s);
    assert.ok(Math.hypot(p.x - rail.OUTSIDE_STATION.x, p.z - rail.OUTSIDE_STATION.z) < 4, `${s.id} is ${p.x},${p.z}, not at the gate`);
  }
});

test('the gate station hall stands clear of every building, beside the Kairo Arena latitude', async () => {
  const { Group } = await import('three');
  const { buildDistricts } = await import('../src/game/world/Districts.ts');
  const { solids } = buildDistricts(new Group());
  const { x, z } = rail.OUTSIDE_STATION;
  const hall = { minX: -279.5, maxX: -266.5, minZ: z - 15, maxZ: z + 11 };
  const clash = solids.filter((s) => s.height > 2.5 && s.minX < hall.maxX && s.maxX > hall.minX && s.minZ < hall.maxZ && s.maxZ > hall.minZ);
  assert.deepEqual(clash.map((s) => s.name), []);
  const arena = solids.find((s) => s.name === 'BLD_Arena');
  assert.ok(Math.abs((arena.minZ + arena.maxZ) / 2 - z) < 25, 'the gate is not level with the Arena');
});

test('the staff walkway passes through a door in the terminal west wall into the upper gallery', () => {
  assert.ok(STAFF_DOOR.minZ <= -652.4 && STAFF_DOOR.maxZ >= -651.6, 'the door does not take both lanes');
});

test('every shuttle stop lies on its line', () => {
  for (const s of rail.SHUTTLE_STOPS) {
    assert.ok(s.s > 0 && s.s < rail.SHUTTLE_LINE.total, `${s.id} is off the line`);
  }
});
