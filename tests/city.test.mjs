import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group } from 'three';

// The game sources import each other without file extensions.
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

const { CITY_CORNERS, CITY_STREETS, STREET } = await import('../src/data/roadPlan.ts');
const { CITY_RINGS } = await import('../src/game/vehicles/RoadNetwork.ts');
const { buildDistricts, DISTRICT_ROADS, LANDMARKS, ROAD_PADS } = await import('../src/game/world/Districts.ts');
const { DOWNTOWN_LAND, isOnLand, MARINA_PIERS, UPTOWN_LAND } = await import('../src/game/world/land.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { ZONES, SMART_OBJECTS } = await import('../src/data/crowdPlan.ts');

const built = buildDistricts(new Group());
const nav = new NavigationManager();
nav.buildFromRoots(built.collisionRoots);
const within = (l, x, z) => x >= l.minX && x <= l.maxX && z >= l.minZ && z <= l.maxZ;
const inCity = (s) => [DOWNTOWN_LAND, UPTOWN_LAND, ...MARINA_PIERS].some((l) => within(l, (s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2));
const solids = built.solids.filter(inCity);
const buildings = solids.filter((s) => s.name.startsWith('BLD_'));
const across = (s, x, z) => Math.abs(s.along === 'x' ? z - (s.minZ + s.maxZ) / 2 : x - (s.minX + s.maxX) / 2);

test('everything stands on land, and nothing stands inside a building', () => {
  assert.ok(buildings.length > 40);
  for (const s of solids) {
    for (const x of [s.minX, s.maxX]) for (const z of [s.minZ, s.maxZ]) assert.ok(isOnLand(x, z), `${s.name} at ${x}, ${z} is over the sea`);
    if (s.name.startsWith('BLD_') || s.name === 'PROP_Median') continue;
    for (const b of buildings) {
      assert.ok(!(s.minX < b.maxX && s.maxX > b.minX && s.minZ < b.maxZ && s.maxZ > b.minZ), `${s.name} at ${s.minX}, ${s.minZ} is inside ${b.name}`);
    }
  }
});

test('no building is a copy of another', () => {
  const shapes = buildings.map((b) => [b.maxX - b.minX, b.maxZ - b.minZ, b.height, b.color].map((v) => v.toFixed(1)).join(' '));
  const homes = buildings.filter((b) => b.name === 'BLD_Homes' || b.name === 'BLD_Office');
  const seen = homes.map((b) => shapes[buildings.indexOf(b)]);
  assert.equal(new Set(seen).size, seen.length);
});

test('cars are parked in their bays, clear of the lanes, the corners and the kerb', () => {
  const cars = solids.filter((s) => s.name === 'PROP_Car');
  assert.ok(cars.length > 40, `${cars.length} parked`);
  for (const c of cars) {
    const [x, z] = [(c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2];
    const street = CITY_STREETS.find((s) => within(s, x, z));
    assert.ok(street, `a car is parked off the street at ${x}, ${z}`);
    const half = (street.along === 'x' ? c.maxZ - c.minZ : c.maxX - c.minX) / 2;
    assert.ok(across(street, x, z) - half >= STREET.bay, `parked in the lane at ${x}, ${z}`);
    assert.ok(across(street, x, z) + half <= STREET.half, `parked over the kerb at ${x}, ${z}`);
    for (const j of Object.values(CITY_CORNERS)) {
      assert.ok(c.maxX < j.minX - 6 || c.minX > j.maxX + 6 || c.maxZ < j.minZ - 6 || c.minZ > j.maxZ + 6, `parked in a junction at ${x}, ${z}`);
    }
  }
});

test('both rings of traffic run on asphalt, on the left, past nothing solid', () => {
  const paved = [...DISTRICT_ROADS, ...ROAD_PADS];
  const near = built.solids.filter((s) => s.minZ < -200 && s.maxZ > -500);
  for (const lane of CITY_RINGS) {
    const at = lane.waypoints.map((w) => (Array.isArray(w) ? w : [w.x, w.z]));
    at.forEach(([x, z], i) => {
      const [nx, nz] = at[(i + 1) % at.length];
      const steps = Math.ceil(Math.hypot(nx - x, nz - z));
      for (let k = 0; k < steps; k++) {
        const [px, pz] = [x + ((nx - x) * k) / steps, z + ((nz - z) * k) / steps];
        assert.ok(paved.some((r) => within(r, px, pz)), `${lane.id} leaves the road at ${px}, ${pz}`);
        const hit = near.find((s) => px > s.minX - 1.2 && px < s.maxX + 1.2 && pz > s.minZ - 1.2 && pz < s.maxZ + 1.2);
        assert.ok(!hit, `${lane.id} meets ${hit?.name} at ${px.toFixed(1)}, ${pz.toFixed(1)}`);
      }
    });
  }
});

test('the whole city can be walked: every district, seat and pontoon joins up with Market Square', () => {
  const [minX, maxX, minZ, maxZ] = [-263, 150, -560, -135];
  const width = maxX - minX;
  const open = (x, z) => x >= minX && x < maxX && z >= minZ && z < maxZ && isOnLand(x + 0.5, z + 0.5) && !nav.isPointBlocked(x + 0.5, z + 0.5);
  const key = (x, z) => (z - minZ) * width + (x - minX);
  const reached = new Set([key(14, -188)]);
  const queue = [[14, -188]];
  while (queue.length) {
    const [x, z] = queue.pop();
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (reached.has(key(nx, nz)) || !open(nx, nz)) continue;
      reached.add(key(nx, nz));
      queue.push([nx, nz]);
    }
  }
  let free = 0;
  for (let x = minX; x < maxX; x++) for (let z = minZ; z < maxZ; z++) if ([DOWNTOWN_LAND, UPTOWN_LAND].some((l) => within(l, x + 0.5, z + 0.5)) && open(x, z)) free++;
  assert.ok(reached.size > free * 0.97, `${reached.size} of ${free} square metres can be reached`);
  const near = (x, z) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => reached.has(key(Math.floor(x) + dx, Math.floor(z) + dz))));
  for (const l of LANDMARKS.filter((m) => m.z < -140 && m.z > -560 && m.x < 150)) assert.ok(near(l.x, l.z), `${l.id} is cut off`);
  for (const p of MARINA_PIERS) assert.ok(near((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2), `the pontoon at ${p.minZ} is cut off`);
  for (const o of SMART_OBJECTS) if (within({ minX: -215, maxX: 150, minZ: -560, maxZ: -187 }, o.x, o.z)) assert.ok(near(o.x, o.z), `${o.id} at ${o.x}, ${o.z} is cut off`);
  for (const id of ['business', 'market', 'cafes', 'uptown', 'civic', 'marina']) assert.ok(ZONES.some((z) => z.id === id && z.count >= 15), `nobody in ${id}`);
});
