import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Box3, Group, Mesh, Vector3 } from 'three';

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
const { AirportScene, BUILD_WITHIN, indoors } = await import('../src/game/airport/AirportScene.ts');
const { Bridges, RETRACT } = await import('../src/game/airport/bridges.ts');
const { surfaces } = await import('../src/game/airport/surfaces.ts');
const { hallAt, HALF, MID_Z, reach, ROOFS, roofTop, roofUnder } = await import('../src/game/airport/roofline.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { cast, onRoute, ROUTES } = await import('../src/game/airport/Travellers.ts');
const { hillHeight } = await import('../src/game/airport/hills.ts');
const { AIRPORT_LAND } = await import('../src/game/world/land.ts');
const { AirportOps } = await import('../src/game/transport/AirportOps.ts');
const plan = await import('../src/data/airportPlan.ts');

/** The exported airliner's description, which holds where its forward left door is. */
const airliner = (() => {
  const file = readFileSync(new URL('../public/models/vehicles/airliner.glb', import.meta.url));
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
})();
const vertices = (root, each) => {
  root.updateMatrixWorld(true);
  const at = new Vector3();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    // Built meshes keep their matrices fixed, so read them where their parents put them.
    const position = o.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) each(at.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld), o);
  });
};
const near = { x: 50, y: 2, z: -680 };
const far = { x: 0, y: 10, z: 0 };
const gone = [false, false, false];
const here = [true, true, true];

test('every bridge meets its aircraft door, and the moving ones draw back when it leaves', () => {
  const door = airliner.nodes.find((n) => n.name === 'DoorPort').translation;
  assert.ok(airliner.nodes.some((n) => n.name === 'Gear'), 'the undercarriage has to be its own node');
  const bridges = new Bridges(surfaces(true));
  for (let gate = 0; gate < 3; gate++) {
    const stand = plan.STANDS[gate];
    const reachOf = () => {
      bridges.group.updateMatrixWorld(true);
      return new Box3().setFromObject(bridges.heads[gate]);
    };
    bridges.update(0, here);
    const gap = reachOf().min.x - (stand + door[0]);
    assert.ok(gap > -0.05 && gap < 0.1, `gate ${gate}: ${gap} m off the fuselage`);
    const { door: cab } = plan.bridgeAt(stand);
    assert.ok(Math.abs(cab.z - (plan.STAND_Z + door[2])) < 0.1, 'cab is not level with the door');
    assert.ok(Math.abs(cab.floor - (0.17 + door[1])) < 0.1, 'cab floor is not at the sill');
    for (let i = 0; i < 80; i++) bridges.update(0.05, gone);
    assert.ok(reachOf().min.x > stand + door[0] + 0.4, 'did not draw back');
    assert.ok(reachOf().min.y > 2, 'a part that touches the ground moves off its collision box');
    assert.ok(bridges.heads[gate].position.x - stand <= RETRACT);
    for (let i = 0; i < 80; i++) bridges.update(0.05, here);
    assert.ok(Math.abs(bridges.heads[gate].position.x - stand) < 1e-6, 'did not dock again');
  }
});

test('no bridge enters a parked fuselage', () => {
  const bridges = new Bridges(surfaces(true));
  bridges.update(0, here);
  vertices(bridges.group, (p) => {
    for (const x of plan.STANDS) {
      assert.ok(!(Math.abs(p.x - x) < 1.7 && p.y > 1.75 && p.y < 5 && Math.abs(p.z - plan.STAND_Z) < 15.5), `inside the aircraft at ${p.toArray()}`);
    }
  });
});

test('the roofs cover the halls, overlap without touching, and clear the aircraft', () => {
  for (const hall of ROOFS) for (let x = hall.minX; x <= hall.maxX; x += 2) for (let z = plan.TERMINAL.minZ; z <= plan.TERMINAL.maxZ; z += 5) {
    assert.ok(roofUnder(hall, x, z) > 8.5, `${hall.id}: only ${roofUnder(hall, x, z)} m high at ${x},${z}`);
    assert.ok(roofTop(hall, x, z) - roofUnder(hall, x, z) > 0.5);
  }
  const [west, centre, east] = ROOFS;
  for (const side of [west, east]) for (let x = Math.max(centre.roof0, side.roof0); x <= Math.min(centre.roof1, side.roof1); x += 1) {
    for (const z of [plan.TERMINAL.minZ, MID_Z, plan.TERMINAL.maxZ]) assert.ok(roofUnder(centre, x, z) > roofTop(side, x, z), `the roofs meet at ${x}`);
  }
  // The nose of a parked aircraft is 16 m ahead of its stand.
  for (let x = centre.roof0; x < centre.roof1; x += 4) assert.ok(MID_Z - HALF - reach(hallAt(x), x) > plan.STAND_Z + 16 + 5);
});

test('everything the airport stands on the ground is solid, and the ways through stay open', () => {
  const { solids } = buildDistricts(new Group());
  const inside = (x, z) => solids.find((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
  for (const row of [plan.AIRSIDE_COLUMNS, plan.LANDSIDE_COLUMNS, plan.HALL_COLUMNS, plan.MASTS, plan.HALL_TREES, plan.KERB_TREES]) {
    for (const x of row.xs) assert.ok(inside(x, row.z), `nothing solid at ${x},${row.z}`);
  }
  for (const [x, z] of plan.LAWN_TREES) assert.ok(inside(x, z), `the tree at ${x},${z} can be walked through`);
  for (const v of plan.PARKED_VEHICLES) assert.ok(inside(v.x, v.z), `the ${v.kind} at ${v.x} can be walked through`);
  for (const stand of plan.STANDS) {
    const { rotunda, drive, stairs } = plan.bridgeAt(stand);
    assert.ok(inside(rotunda.x, rotunda.z) && inside(drive.x, drive.z) && inside((stairs.minX + stairs.maxX) / 2, stairs.minZ + 1));
  }
  for (const spot of [plan.CHECK_IN, plan.GATE, plan.BAGGAGE, plan.CARGO_DESK, plan.RAMP_POST, plan.CREW_BASE]) assert.equal(inside(spot.x, spot.z), undefined);
  // The doors, and the service road down its whole length.
  for (const x of [8, 30]) for (let z = -596.5; z > -606; z -= 0.5) assert.equal(inside(x, z), undefined, `the door at ${x} is blocked at ${z}`);
  const lane = (plan.SERVICE_ROAD.minZ + plan.SERVICE_ROAD.maxZ) / 2;
  for (let x = plan.SERVICE_ROAD.minX; x < plan.SERVICE_ROAD.maxX; x += 0.5) for (const z of [lane - 2.4, lane, lane + 1]) assert.equal(inside(x, z), undefined, `the service road is blocked at ${x},${z}`);
});

test('travellers stand, sit and walk clear of everything solid, and phones have fewer', () => {
  const { solids } = buildDistricts(new Group());
  const inside = (x, z) => solids.find((s) => x > s.minX - 0.15 && x < s.maxX + 0.15 && z > s.minZ - 0.15 && z < s.maxZ + 0.15);
  const people = cast(false);
  assert.ok(people.length > 120 && people.length < 260, `${people.length} people`);
  assert.ok(cast(true).length < people.length / 2);
  for (const p of people) {
    if (p.pose === 'sit') assert.equal(inside(p.x, p.z)?.name ?? 'PROP_Bench', 'PROP_Bench');
    if (p.pose === 'stand') assert.equal(inside(p.x, p.z), undefined, `someone stands inside ${inside(p.x, p.z)?.name} at ${p.x},${p.z}`);
  }
  ROUTES.forEach((route, i) => {
    if (route.y > 1) return;
    for (let along = 0; along < 700; along += 0.4) {
      const { x, z } = onRoute(i, along);
      assert.equal(inside(x, z), undefined, `route ${i} goes through ${inside(x, z)?.name} at ${x},${z}`);
    }
  });
});

test('the headland stands clear of the flight paths and leaves the sea on both sides', () => {
  const { minX, maxX, minZ, maxZ } = plan.HEADLAND;
  assert.ok(maxZ < plan.RUNWAY.minZ - 150 && maxZ < AIRPORT_LAND.minZ - 100, 'no water before the hills');
  assert.ok(minX > plan.RUNWAY.minX && maxX < plan.RUNWAY.maxX, 'no sea beside the hills');
  let top = 0;
  for (let x = minX; x <= maxX; x += 5) for (let z = minZ; z <= maxZ; z += 5) top = Math.max(top, hillHeight(x, z));
  assert.ok(top > 50 && top < 95, `${top} m high`);
  for (let x = minX; x <= maxX; x += 10) for (const z of [minZ, maxZ]) assert.ok(hillHeight(x, z) < -0.4, `a cliff at the edge, ${x}`);
  const ops = new AirportOps();
  for (let t = 0; t < 400; t += 0.1) {
    const s = ops.update(0.1);
    if (s.visible) assert.ok(s.z > maxZ + 100, `flies over the hills at ${s.x},${s.z}`);
  }
});

test('nothing is made until someone comes near, and then one part a frame', () => {
  let ready = 0;
  const airport = new AirportScene(true, () => ready++);
  const count = () => { let n = 0; airport.group.traverse((o) => { n += Number(o instanceof Mesh); }); return n; };
  for (let i = 0; i < 50; i++) airport.update(0.05, far, { ...far, z: 590 - BUILD_WITHIN + 400 }, here, 12);
  assert.equal(count(), 0);
  let frames = 0;
  while (!airport.built && frames < 60) {
    airport.update(0.05, near, near, here, 12);
    frames++;
  }
  assert.ok(airport.built && frames > 8 && frames < 30, `${frames} frames`);
  assert.equal(ready, 1);
  assert.ok(count() > 20);
  airport.update(0.05, { x: 0, y: 2, z: 900 }, { x: 0, y: 2, z: 900 }, here, 12);
  assert.equal(airport.group.visible, false, 'still drawn from across the map');
});

test('the roof lifts for a view from above, and stays on for a view from within', () => {
  const airport = new AirportScene(true).finish();
  const inside = { x: 10, y: 0.2, z: -630 };
  const seen = (person, eye) => { airport.update(0.05, person, eye, here, 12); return airport.upper.visible; };
  assert.equal(seen(inside, { x: 82, y: 60, z: -558 }), false, 'the roof hides someone inside from above');
  assert.equal(seen(inside, { x: 16, y: 4, z: -626 }), true, 'no ceiling over the hall');
  assert.equal(seen(near, { x: 60, y: 5, z: -688 }), true);
  assert.ok(indoors(inside) && !indoors(near));
  // The follow camera is kept in by walls as tall as the glass, not only by the sill.
  for (const name of ['BLD_TerminalNorth', 'BLD_TerminalSouth', 'BLD_Gallery']) assert.ok(airport.cameraRoots.some((o) => o.name === name));
});

test('the airport stays within its draw and triangle budget', () => {
  const airport = new AirportScene(false).finish();
  const total = { meshes: 0, casters: 0, triangles: 0 };
  airport.group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    total.meshes++;
    total.casters += Number(o.castShadow);
    total.triangles += ((o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3) * (o.isInstancedMesh ? o.count : 1);
    const position = o.geometry.getAttribute('position').array;
    assert.ok(position.every(Number.isFinite), `${o.name} has broken vertices`);
  });
  console.log(`airport: ${total.meshes} meshes (${total.casters} cast shadows), ${Math.round(total.triangles)} triangles`);
  assert.ok(total.meshes <= 130, `${total.meshes} meshes`);
  // 200,000 before the interior was fitted out and the headland added; the town's props gave up 320,000 in return.
  assert.ok(total.triangles <= 230_000, `${total.triangles} triangles`);
});
