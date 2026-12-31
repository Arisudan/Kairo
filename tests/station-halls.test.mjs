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

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('every metro stop without a full station has its own station house', () => {
  const houses = rail.METRO_STOPS.filter((m) => m.id !== 'central');
  assert.equal(rail.STATION_HALLS.length, houses.length);
  assert.deepEqual(rail.STATION_HALLS.map((h) => h.id), houses.map((m) => m.id));
});

test('the Central station footprint is clear of every building', async () => {
  const { Group } = await import('three');
  const { buildDistricts } = await import('../src/game/world/Districts.ts');
  const { solids } = buildDistricts(new Group());
  for (const b of rail.STATION_FOOTPRINTS) {
    // The metro's own station parts (PROP_Metro*) are the station, not the houses it must clear.
    const clash = solids.filter((s) => s.height > 2.5 && !s.name.startsWith('PROP_Metro') && overlaps(s, b));
    assert.deepEqual(clash.map((s) => s.name), [], 'a building stands in the Central station footprint');
  }
});

test('each station house stands beyond its stair, not on the platform', () => {
  for (const h of rail.STATION_HALLS) {
    const m = rail.METRO_STOPS.find((s) => s.id === h.id);
    const beyond = (h.x - m.entrance.x) * h.ux + (h.z - m.entrance.z) * h.uz;
    assert.ok(beyond >= 6.5, `${h.id} station house is ${beyond.toFixed(1)} m beyond its entrance`);
  }
});

test('no station house stands on the airport shuttle track', () => {
  const track = { minX: -75 - 4.65, maxX: -75 + 4.65, minZ: -590, maxZ: -143 };
  for (const h of rail.STATION_HALLS) assert.ok(!overlaps(h.aabb, track), `${h.id} station house is on the shuttle track`);
});

test('no two station houses overlap', () => {
  rail.STATION_HALLS.forEach((a, i) => rail.STATION_HALLS.slice(i + 1).forEach((b) => {
    assert.ok(!overlaps(a.aabb, b.aabb), `${a.id} and ${b.id} overlap`);
  }));
});

test('the M1 vault crown covers the ring track over the Central hub by 2 m', () => {
  const crown = 22.5;
  assert.ok(crown >= rail.HUB_RING_HEIGHT + 2, `crown ${crown} m must sit 2 m above the ring ${rail.HUB_RING_HEIGHT} m`);
});

test('the hub deck sits inside the vault shell and under the ring', () => {
  // The shell at the deck's edge (4.5 m out from the centre line), with the vault's own curve.
  const [half, foot, rise] = [10.6, 7.7, 14.8];
  const t = Math.asin(Math.min(1, (4.5 / half) ** (1 / 0.82)));
  const shell = foot + Math.cos(t) ** 0.82 * rise;
  const d = rail.HUB_DECK;
  assert.ok(d.top < shell - 1, `deck top ${d.top} m must sit at least 1 m under the shell ${shell.toFixed(2)} m at its edge`);
  assert.ok(d.top < rail.HUB_RING_HEIGHT, 'the ring track must sit on the deck');
  for (const b of rail.STATION_FOOTPRINTS) for (const z of d.pillarZ) assert.ok(z < b.minZ || z > b.maxZ, 'a pillar stands in the hall');
});
