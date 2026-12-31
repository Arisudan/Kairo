import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3, BoxGeometry, Color, Group, Matrix4, Mesh, Vector3 } from 'three';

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

const { CITY_MODEL_SCALE } = await import('../src/game/world/scale.ts');
const plan = await import('../src/data/roadPlan.ts');
const { BRIDGE_ROUTE, TOWN_ROUTE, CITY_ROAD_LANES, CITY_RINGS } = await import('../src/game/vehicles/RoadNetwork.ts');
const { VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');
const { PhysicsWorld } = await import('../src/game/physics/PhysicsWorld.ts');
const { VehicleController } = await import('../src/game/vehicles/VehicleController.ts');
const { overlap } = await import('../src/game/vehicles/footprint.ts');
const { buildDistricts, DISTRICT_ROADS, ROAD_PADS } = await import('../src/game/world/Districts.ts');
const { NORTH_QUARTER_STREETS } = await import('../src/game/world/NorthQuarter.ts');
const { NavigationManager } = await import('../src/game/navigation/NavigationManager.ts');
const { BRIDGE, BRIDGE_CORNERS, isOnLand } = await import('../src/game/world/land.ts');
const { crosswalk } = await import('../src/game/traffic/signals.ts');
const { JUNCTIONS } = await import('../src/game/traffic/junctions.ts');
const { clearTownStreets, parkedCars, SIGNS } = await import('../src/game/world/Roads.ts');

const { ARTERIAL, MAIN_Z, AIRPORT_X, MEDIANS, MAIN_ROAD, AIRPORT_ROAD } = plan;
const built = buildDistricts(new Group());
const nav = new NavigationManager();
nav.buildFromRoots(built.collisionRoots);
const paved = [...DISTRICT_ROADS, ...ROAD_PADS, ...NORTH_QUARTER_STREETS, ...BRIDGE, ...BRIDGE_CORNERS];
const over = (r, x, z, pad = 0) => x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad;
const meets = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const widest = Math.max(...['sedan', 'van', 'schoolbus', 'police'].map((k) => VEHICLES[k].halfExtents[0]));

test('each lane of a divided road takes the widest traffic with room on both sides', () => {
  for (const lane of [ARTERIAL.inner, ARTERIAL.outer]) {
    assert.ok(lane - widest - ARTERIAL.median >= 0.8, 'too near the median');
    assert.ok(ARTERIAL.half - lane - widest >= 0.9, 'too near the kerb');
  }
  assert.ok(ARTERIAL.outer - ARTERIAL.inner - 2 * widest >= 1, 'side by side too close');
  assert.ok(2 * (plan.FORECOURT_LANE - widest) >= 1, 'the forecourt meets oncoming traffic too closely');
});

test('medians stand between the lanes and leave every junction, crossing, turn and the railway open', () => {
  assert.ok(MEDIANS.length > 8);
  for (const m of MEDIANS) {
    const [mid, across] = m.along === 'x' ? [MAIN_Z, [m.minZ, m.maxZ]] : [AIRPORT_X, [m.minX, m.maxX]];
    assert.deepEqual(across.map((v) => Math.round(Math.abs(v - mid) * 100) / 100), [ARTERIAL.median, ARTERIAL.median]);
    const open = [...JUNCTIONS.flatMap((j) => [j.box, ...j.approaches.map((a) => crosswalk(j, a))]), plan.LEVEL_CROSSING, ...plan.PADS];
    for (const r of open) assert.ok(!meets(m, r), `median at ${m.minX}, ${m.minZ} blocks ${JSON.stringify(r)}`);
  }
});

/** Every half metre of a route, with its heading. */
const along = (lane) => lane.waypoints.flatMap((from, i) => {
  const to = lane.waypoints[(i + 1) % lane.waypoints.length];
  const steps = Math.max(1, Math.ceil(from.distanceTo(to) / 0.5));
  const yaw = Math.atan2(to.x - from.x, to.z - from.z);
  return Array.from({ length: steps }, (_, k) => ({ at: from.clone().lerp(to, k / steps), yaw }));
});

test('nothing solid comes within 30 cm of any traffic, medians included', () => {
  for (const [lane, kinds] of [[TOWN_ROUTE, ['schoolbus', 'police']], [BRIDGE_ROUTE, ['sedan', 'van']]]) {
    const near = built.solids.map((s) => ({
      name: s.name, x: (s.minX + s.maxX) / 2, z: (s.minZ + s.maxZ) / 2, yaw: 0, halfWidth: (s.maxX - s.minX) / 2, halfLength: (s.maxZ - s.minZ) / 2,
    }));
    for (const kind of kinds) {
      const [halfWidth, , halfLength] = VEHICLES[kind].halfExtents;
      for (const { at, yaw } of along(lane)) {
        const car = { x: at.x, z: at.z, yaw, halfWidth: halfWidth + 0.3, halfLength };
        const hit = near.find((s) => Math.abs(s.x - at.x) < s.halfWidth + 6 && Math.abs(s.z - at.z) < s.halfLength + 6 && overlap(car, s) > 0);
        assert.equal(hit, undefined, `${kind} on ${lane.id} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)} meets ${hit?.name}`);
      }
    }
  }
});

test('all traffic stays on asphalt', () => {
  for (const { at } of along(BRIDGE_ROUTE)) assert.ok(paved.some((r) => over(r, at.x, at.z, 0.01)), `off the road at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
});

test('lamps and signs stand off the carriageway, on land', () => {
  const carriageway = (x, z) => paved.some((r) => over(r, x, z)) && !MEDIANS.some((m) => over(m, x, z)) && !BRIDGE.some((r) => over(r, x, z));
  for (const l of plan.ROAD_LAMPS) {
    if (l.x > 150 && l.z < -100) continue; // on the cargo road's own edge
    assert.ok(!carriageway(l.x, l.z), `lamp in the road at ${l.x.toFixed(1)}, ${l.z.toFixed(1)}`);
    assert.ok(isOnLand(l.x, l.z), `lamp in the sea at ${l.x}, ${l.z}`);
  }
  for (const s of SIGNS) assert.ok(!carriageway(s.x, s.z) && isOnLand(s.x, s.z), `sign at ${s.x}, ${s.z}`);
});

/** Drives a player's car along `points` with the game's own steering and collisions. */
function drive(kind, start, yaw, points, { reverse = false } = {}) {
  const wheel = new VehicleController({ emit() {} });
  const car = { id: 'x', kind, position: new Vector3(start[0], 0.17, start[1]), yaw, vx: 0, vz: 0, wheels: [], group: new Group() };
  wheel.enter(car);
  const phys = { syncKinematicVehicle() {} };
  let bumps = 0;
  let offRoad = 0;
  let t = 0;
  for (const [x, z] of points) {
    const limit = t + 60;
    while (Math.hypot(x - car.position.x, z - car.position.z) > 2.5) {
      if ((t += 1 / 30) > limit) return { arrived: false, at: [car.position.x, car.position.z], bumps, offRoad, t };
      const want = Math.atan2(x - car.position.x, z - car.position.z) + (reverse ? Math.PI : 0);
      const off = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw));
      const cruise = Math.abs(off) > 0.5 ? 4 : 9;
      const speed = Math.abs(wheel.forwardSpeed);
      const push = speed < cruise ? 0.7 : 0;
      const before = car.position.clone();
      // Turning the wheel one way swings the nose the other way in reverse.
      wheel.update(1 / 30, { throttle: reverse ? -push : push, steer: Math.max(-1, Math.min(1, -off * 2.5)) * (reverse ? -1 : 1), brake: false }, nav, phys);
      if (speed > 1 && car.position.distanceTo(before) < speed / 30 * 0.4) bumps++;
      if (!paved.some((r) => over(r, car.position.x, car.position.z))) offRoad++;
    }
  }
  return { arrived: true, bumps, offRoad, t, yaw: car.yaw };
}
const clean = (name, run) => {
  assert.ok(run.arrived, `${name}: stuck at ${run.at?.map((v) => v.toFixed(1))}`);
  assert.equal(run.bumps, 0, `${name}: hit something`);
  assert.equal(run.offRoad, 0, `${name}: left the road`);
};
const { inner, outer } = ARTERIAL;
const W = [MAIN_Z + inner, MAIN_Z + outer];
const E = [MAIN_Z - inner, MAIN_Z - outer];
const N = [AIRPORT_X - inner, AIRPORT_X - outer];
const S = [AIRPORT_X + inner, AIRPORT_X + outer];

test('a player can drive the whole network both ways, from the park to the island and out to the airport', () => {
  for (const kind of ['sedan', 'van', 'schoolbus']) {
    clean(`${kind} eastbound`, drive(kind, [-110, E[1]], Math.PI / 2, [[-20, E[1]], [120, E[1]], [158, -46], [338, -46], [345, -39], [345, 82], [350, 88], [365, 88]]));
    clean(`${kind} westbound`, drive(kind, [165, -40.2], -Math.PI / 2, [[130, W[1]], [20, W[1]], [-110, W[1]]]));
    clean(`${kind} north to the terminal and back`, drive(kind, [N[0], -60], Math.PI,
      [[N[0], -300], [N[0], -585], [-32, -593.7], [40, -593.7], [56, -595], [58, -583], [40, -588.6], [-28, -588.6], [S[0], -578], [S[0], -300], [S[0], -60]]));
  }
});

test('a player can turn every way at the junctions, reverse, and turn round through the gaps', () => {
  clean('west to north (right)', drive('sedan', [-10, W[0]], -Math.PI / 2, [[-34, W[0]], [N[0], -46], [N[0], -70]]));
  clean('south to east (left)', drive('sedan', [S[1], -80], 0, [[S[1], -56], [-24, E[1]], [0, E[1]]]));
  clean('south to west (right)', drive('sedan', [S[0], -80], 0, [[S[0], -46], [-44, W[0]], [-60, W[0]]]));
  clean('east to north (left)', drive('sedan', [-70, E[1]], Math.PI / 2, [[-48, E[1]], [N[1], -56], [N[1], -80]]));
  clean('west into the side street (left)', drive('sedan', [40, W[1]], -Math.PI / 2, [[19, W[1]], [13.9, -32], [13.9, -20]]));
  clean('side street to east (right)', drive('sedan', [13.9, -20], Math.PI, [[13.9, -38], [22, E[0]], [40, E[0]]]));
  clean('reverse along the main road', drive('sedan', [60, W[1]], -Math.PI / 2, [[100, W[1]]], { reverse: true }));
  for (const z of plan.TURN_GAPS.airport) {
    clean(`turn round at ${z}`, drive('sedan', [N[0], z + 40], Math.PI, [[N[0], z + 3], [AIRPORT_X, z - 1.5], [S[0], z + 3], [S[0], z + 40]]));
  }
  for (const x of plan.TURN_GAPS.main) clean(`turn round at ${x}`, drive('van', [x + 40, W[0]], -Math.PI / 2, [[x + 3, W[0]], [x - 1.5, MAIN_Z], [x + 3, E[0]], [x + 30, E[0]]]));
});

test('a player can drive from the main road over the railway to the cargo port and back', () => {
  for (const kind of ['sedan', 'van', 'schoolbus']) {
    clean(`${kind} out`, drive(kind, [120, E[0]], Math.PI / 2, [[146, E[0]], [153.5, -56], [153.5, -200], [153.5, -276], [162, -285], [240, -285]]));
    clean(`${kind} back`, drive(kind, [240, -284], -Math.PI / 2, [[166, -284], [157, -281], [156.5, -268], [158.5, -200], [158.5, -60], [152, W[0]], [130, W[0]]]));
  }
});

test('a median stops a car driven at it, and lets it back away', () => {
  const m = MEDIANS.find((r) => r.along === 'x' && r.maxX - r.minX > 20);
  const x = (m.minX + m.maxX) / 2;
  const wheel = new VehicleController({ emit() {} });
  const car = { id: 'x', kind: 'sedan', position: new Vector3(x, 0.17, W[1]), yaw: Math.PI, vx: 0, vz: 0, wheels: [], group: new Group() };
  wheel.enter(car);
  for (let i = 0; i < 90; i++) wheel.update(1 / 30, { throttle: 1, steer: 0, brake: false }, nav, { syncKinematicVehicle() {} });
  assert.ok(car.position.z > MAIN_Z + ARTERIAL.median + 1, `drove into the median: ${car.position.z}`);
  for (let i = 0; i < 60; i++) wheel.update(1 / 30, { throttle: -1, steer: 0, brake: false }, nav, { syncKinematicVehicle() {} });
  assert.ok(car.position.z > W[0] + 1.5, 'stuck against the median');
});

test('the old town streets take traffic both ways, clear of the parked cars', () => {
  assert.equal(plan.SIDE_STREET.minZ, MAIN_ROAD.maxZ);
  assert.equal(AIRPORT_ROAD.maxZ, MAIN_ROAD.minZ);
  assert.deepEqual([plan.CROSS_STREET.minX, plan.CROSS_STREET.maxX], [plan.SIDE_STREET.minX, plan.SIDE_STREET.maxX]);
  const { east, west, north, south } = plan.TOWN_LANES;
  const [half] = VEHICLES.van.halfExtents;
  assert.ok(west - east - 2 * half >= 0.8 && south - north - 2 * half >= 0.8, 'oncoming traffic too close');
  for (const { to } of plan.TOWN_CARS) {
    assert.ok(to[1] - 1.1 > plan.FRONT_STREET.minZ && to[1] + 1.1 <= plan.FRONT_STREET.minZ + plan.PARKING_BAY + 0.01, `car at ${to} is outside its bay`);
    assert.ok(east - half - (to[1] + 1.1) >= 0.5, 'traffic brushes the parked cars');
  }
  // Eastbound on the town side and northbound on the west: keeping left, like the rest of the network.
  for (const { at, yaw } of along(CITY_ROAD_LANES[0])) if (Math.sin(yaw) > 0.99) assert.ok(Math.abs(at.z - east) < 0.01);
  for (const { at, yaw } of along(CITY_ROAD_LANES[1])) if (Math.cos(yaw) < -0.99) assert.ok(Math.abs(at.x - north) < 0.01);
});

test('the old model gives up its streets, and its parked cars go to their bays', () => {
  const root = new Group();
  root.scale.setScalar(3);
  const mesh = (name, x, z) => {
    const m = new Mesh(new BoxGeometry(0.5, 0.3, 0.3));
    m.name = name;
    m.position.set(x / 3, 0.2, z / 3);
    root.add(m);
    return m;
  };
  mesh('ENG_Road_Front_Asphalt', 0, 14);
  const [first, other] = [mesh('ASSET_Car_Navy_Body.001', -7.5, 12.8), mesh('ASSET_Car_Navy_Body.002', 40, -10)];
  const nose = mesh('ASSET_Car_Navy_Headlight', -6, 12.8);
  clearTownStreets([root]);
  root.updateWorldMatrix(true, true);
  assert.ok(!root.getObjectByName('ENG_Road_Front_Asphalt'));
  const at = new Box3().setFromObject(first).union(new Box3().setFromObject(nose)).getCenter(new Vector3());
  assert.ok(Math.hypot(at.x - plan.TOWN_CARS[0].to[0], at.z - plan.TOWN_CARS[0].to[1]) < 0.01, `parked at ${at.x}, ${at.z}`);
  assert.ok(Math.abs(other.getWorldPosition(new Vector3()).x - 40) < 1e-6, 'a car elsewhere was moved');
});

test('every parked car has its own name and its own body, lying along the car as drawn', async () => {
  const root = new Group();
  root.scale.setScalar(3);
  for (const { from: [x, z], turn } of plan.TOWN_CARS) {
    // As modelled: along the street it stood in, so the one that gets turned starts out across the others.
    const body = new Mesh(turn ? new BoxGeometry(0.55, 0.3, 1.2) : new BoxGeometry(1.2, 0.3, 0.55));
    body.name = 'ASSET_Car_Navy_Body';
    body.position.set(x / 3, 0.2, z / 3);
    root.add(body);
  }
  clearTownStreets([root]);
  const cars = parkedCars([root]);
  assert.equal(cars.length, plan.TOWN_CARS.length);
  assert.equal(new Set(cars.map((c) => c.id)).size, cars.length, 'two parked cars share a name');
  const phys = new PhysicsWorld();
  await phys.init();
  for (const c of cars) phys.syncKinematicVehicle(c.id, c.x, c.y, c.z, c.yaw);
  phys.world.step();
  const box = new Box3();
  cars.forEach((c, i) => {
    const { body, halfExtents: [long, , wide] } = phys.vehicleBodies.get(c.id);
    const [at, turned] = [body.translation(), body.rotation()];
    const [x, z] = plan.TOWN_CARS[i].to;
    assert.ok(Math.hypot(at.x - x, at.z - z) < 0.01, `${c.id}'s body is at ${at.x}, ${at.z}, not ${x}, ${z}`);
    const drawn = box.setFromObject(root.getObjectByName(c.id)).getSize(new Vector3());
    const yaw = 2 * Math.atan2(turned.y, turned.w);
    const across = Math.abs(Math.cos(yaw)) * long + Math.abs(Math.sin(yaw)) * wide;
    assert.equal(across > 1.5, drawn.x > drawn.z, `${c.id}'s body lies across it`);
  });
  phys.dispose?.();
});

/**
 * A city model as the game loads it: its real node tree and sizes, each mesh stood in for by the
 * box of its own vertices (textures and buffers are not needed for the ground plan).
 */
function cityModel(name) {
  const bytes = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  const nodes = gltf.nodes.map((node) => {
    let object = new Group();
    if (node.mesh !== undefined) {
      const bounds = new Box3();
      for (const { attributes } of gltf.meshes[node.mesh].primitives) {
        const { min, max } = gltf.accessors[attributes.POSITION];
        bounds.union(new Box3(new Vector3(...min), new Vector3(...max)));
      }
      const size = bounds.getSize(new Vector3());
      const middle = bounds.getCenter(new Vector3());
      object = new Mesh(new BoxGeometry(size.x, size.y, size.z).translate(middle.x, middle.y, middle.z));
    }
    object.name = node.name ?? '';
    if (node.matrix) new Matrix4().fromArray(node.matrix).decompose(object.position, object.quaternion, object.scale);
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    return object;
  });
  gltf.nodes.forEach((node, i) => (node.children ?? []).forEach((child) => nodes[i].add(nodes[child])));
  const root = new Group();
  root.scale.setScalar(CITY_MODEL_SCALE);
  for (const i of gltf.scenes[gltf.scene ?? 0].nodes) root.add(nodes[i]);
  root.updateWorldMatrix(true, true);
  return root;
}

test('the real city models keep no parked car in a traffic lane, and each has a Rapier body', async () => {
  const roots = ['engineering', 'robotics'].map(cityModel);
  const modelRoads = () => roots.flatMap((root) => root.getObjectsByProperty('isMesh', true).filter((o) => /Road.*Asphalt/.test(o.name)));
  assert.ok(modelRoads().length >= 3);
  clearTownStreets(roots);
  // So the only asphalt on screen is the drawn one, which the lane test below reads.
  assert.deepEqual(modelRoads().map((o) => o.name), []);
  const carMeshes = [];
  for (const root of roots) root.traverse((o) => { if (o.isMesh && /^ASSET_(Car|Van)/.test(o.name)) carMeshes.push(o); });
  assert.ok(carMeshes.length > 0, 'the models have no parked cars to check');
  const cars = parkedCars(roots);
  assert.equal(new Set(cars.map((c) => c.id)).size, cars.length, 'two parked cars share a name');
  // The four that stood on the old streets each get a body. A fifth, the robotics van, stands in a
  // yard well off any road and is left to the walking and driving footprints.
  assert.equal(cars.length, plan.TOWN_CARS.length);
  for (const mesh of carMeshes) {
    if (cars.some((c) => c.id === mesh.parent.name)) continue;
    const { x, z } = new Box3().setFromObject(mesh).getCenter(new Vector3());
    assert.ok(!paved.some((r) => over(r, x, z, 2)), `${mesh.name} stands by a road without a body, at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  const phys = new PhysicsWorld();
  await phys.init();
  for (const c of cars) phys.syncKinematicVehicle(c.id, c.x, c.y, c.z, c.yaw);
  phys.world.step();
  for (const root of roots) for (const c of cars) {
    const car = root.getObjectByName(c.id);
    if (!car) continue;
    const drawn = new Box3().setFromObject(car);
    const at = phys.vehicleBodies.get(c.id).body.translation();
    const middle = drawn.getCenter(new Vector3());
    assert.ok(Math.hypot(at.x - middle.x, at.z - middle.z) < 0.3, `${c.id}'s body is at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}, drawn at ${middle.x.toFixed(1)}, ${middle.z.toFixed(1)}`);
    assert.ok(drawn.max.z < plan.TOWN_LANES.east - VEHICLES.van.halfExtents[0], `${c.id} reaches into the lane at z ${drawn.max.z.toFixed(1)}`);
  }
});

test('the drawn asphalt, not only the plan, lies under every lane', () => {
  const built = buildDistricts(new Group()).group;
  // The asphalt is either a vertex-coloured part of the Roads mesh or, with its scan, the Surface_Roads mesh made only of asphalt.
  const asphalt = new Color(0x565a60);
  const triangles = [];
  const add = (a, b, c, area) => { if (Math.abs(area) > 1e-6) triangles.push([a, b, c, area]); }; // the sides of slabs have none from above
  const roads = built.getObjectByName('Roads');
  const position = roads.geometry.getAttribute('position');
  const color = roads.geometry.getAttribute('color');
  for (let i = 0; i < position.count; i += 3) {
    if (Math.abs(color.getX(i) - asphalt.r) > 1e-4 || Math.abs(color.getZ(i) - asphalt.b) > 1e-4) continue;
    const [a, b, c] = [0, 1, 2].map((k) => ({ x: position.getX(i + k), y: position.getY(i + k), z: position.getZ(i + k) }));
    add(a, b, c, (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));
  }
  const scanned = built.getObjectByName('Surface_Roads_565a60');
  if (scanned) {
    const p = scanned.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => ({ x: p.getX(i + k), y: p.getY(i + k), z: p.getZ(i + k) }));
      add(a, b, c, (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));
    }
  }
  assert.ok(triangles.length > 0);
  const paints = (x, z) => triangles.some(([a, b, c, area]) => [[a, b], [b, c], [c, a]]
    .every(([p, q]) => ((q.x - p.x) * (z - p.z) - (x - p.x) * (q.z - p.z)) / area >= -1e-4));
  // Not these: the North Quarter lays its own asphalt, and the bridge is imported.
  const elsewhere = (x, z) => [...NORTH_QUARTER_STREETS, ...BRIDGE, ...BRIDGE_CORNERS].some((r) => over(r, x, z, 0.01)) || x > MAIN_ROAD.maxX;
  for (const lane of [...CITY_ROAD_LANES, TOWN_ROUTE, BRIDGE_ROUTE, ...CITY_RINGS]) {
    // The old town's traffic is also checked out to both sides of its widest vehicle.
    const sides = CITY_ROAD_LANES.includes(lane) ? [-widest, 0, widest] : [0];
    let checked = 0;
    for (const { at, yaw } of along(lane)) {
      if (elsewhere(at.x, at.z)) continue;
      checked++;
      for (const side of sides) {
        const x = at.x + Math.cos(yaw) * side;
        const z = at.z - Math.sin(yaw) * side;
        assert.ok(paints(x, z), `${lane.id} has no asphalt at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    assert.ok(checked > 50, `${lane.id} was hardly checked`);
  }
});

test('no building stands in the metro station, its walls or its lift', () => {
  const metro = built.solids.filter((s) => s.name.startsWith('PROP_Metro'));
  assert.ok(metro.length > 0);
  for (const b of built.solids.filter((s) => s.name.startsWith('BLD_'))) {
    for (const m of metro) assert.ok(b.maxX <= m.minX || b.minX >= m.maxX || b.maxZ <= m.minZ || b.minZ >= m.maxZ, `${b.name} overlaps ${m.name}`);
  }
});
