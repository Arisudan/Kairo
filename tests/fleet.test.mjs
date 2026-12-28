import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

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
const { AIR_WING, FLEET, footOf, HANGAR, HELIPORT, onCraft, RAMP_FLEET } = await import('../src/data/airportFleet.ts');
const plan = await import('../src/data/airportPlan.ts');
const { Fleet } = await import('../src/game/vehicles/Fleet.ts');
const { FleetScene } = await import('../src/game/vehicles/FleetScene.ts');
const { Airspace, groundAt, hullIn } = await import('../src/game/vehicles/flight/airspace.ts');
const { AircraftController } = await import('../src/game/vehicles/flight/AircraftController.ts');
const { HelicopterController } = await import('../src/game/vehicles/flight/HelicopterController.ts');
const { HANDS_OFF } = await import('../src/game/vehicles/flight/pilot.ts');
const { overlap } = await import('../src/game/vehicles/footprint.ts');
const { Runway } = await import('../src/game/transport/AirportOps.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { isOnLand } = await import('../src/game/world/land.ts');
const { surfaces } = await import('../src/game/airport/surfaces.ts');
const { interior, Instruments, steps } = await import('../src/game/airport/interiors.ts');
const { AirBase } = await import('../src/game/airport/airbase.ts');

const { solids } = buildDistricts(new Group());
const wing = FLEET.filter((s) => s.handling.kind === 'wing');
const rotor = FLEET.filter((s) => s.handling.kind === 'rotor');

/** The fleet in the real airport, with a host that does everything at once. */
function world(fade = (then) => then()) {
  const space = new Airspace();
  space.add(solids.map((s) => ({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, y0: 0, y1: s.height })));
  space.add([{ ...plan.TERMINAL, y0: 0, y1: 13 }]);
  const said = [];
  const out = [];
  const runway = new Runway();
  const fleet = new Fleet(runway, space, { say: (m) => said.push(m), fade, footing: (at) => isOnLand(at.x, at.z, 0.25), route: () => [], alight: (at) => out.push(at) });
  const person = { x: 0, y: 0, z: 0 };
  const run = (seconds, keys = {}, each) => {
    for (let t = 0; t < seconds; t += 1 / 20) {
      if (each?.() === true) return t;
      runway.update(1 / 20);
      fleet.update(1 / 20, { ...HANDS_OFF, ...(typeof keys === 'function' ? keys() : keys) }, person);
    }
    return seconds;
  };
  const board = (id, action) => {
    const craft = fleet.crafts.find((c) => c.spec.id === id);
    const foot = fleet.footIn(craft);
    Object.assign(person, foot);
    assert.ok(fleet.choose(craft, action, foot), `${id} cannot be boarded: ${said.at(-1)}`);
    run(12, {}, () => fleet.seated);
    assert.ok(fleet.seated, `${id}: never reached the seat`);
    return craft;
  };
  return { fleet, space, said, out, run, board, person, runway };
}

test('every craft has a place of its own, clear of the others and of everything built', () => {
  const { fleet, space } = world();
  assert.equal(new Set(FLEET.map((s) => s.id)).size, FLEET.length);
  assert.equal(new Set(FLEET.map((s) => s.stand)).size, FLEET.length);
  assert.deepEqual([wing.filter((s) => s.category === 'commercial').length, wing.filter((s) => s.category === 'fighter').length, rotor.length], [5, 5, 3]);
  for (const c of fleet.crafts) {
    assert.equal(space.hits(c.spec, c.pose), false, `${c.spec.id} stands in something`);
    assert.ok(isOnLand(c.pose.x, c.pose.z, 0));
    for (const o of fleet.crafts) {
      if (o === c) continue;
      for (const a of c.spec.hulls) for (const b of o.spec.hulls) {
        const [p, q] = [hullIn(c.pose, a), hullIn(o.pose, b)];
        assert.ok(overlap({ ...p, halfWidth: p.halfWidth + 1.5, halfLength: p.halfLength + 1.5 }, q) <= 0, `${c.spec.id} is within 1.5 m of ${o.spec.id}`);
      }
    }
    // Someone can stand at the foot of its steps.
    const foot = fleet.footIn(c);
    assert.ok(!solids.some((s) => foot.x > s.minX && foot.x < s.maxX && foot.z > s.minZ && foot.z < s.maxZ), `${c.spec.id}: the way aboard is blocked`);
  }
});

test('fast jets and helicopters are kept in their own hangars, away from the terminal', () => {
  AIR_WING.hangars.forEach((x, i) => {
    const jet = FLEET.find((s) => s.stand === `Hangar ${i + 1}`);
    assert.equal(jet.category, 'fighter');
    assert.equal(jet.home.x, x);
    assert.ok(jet.span < HANGAR.door - 4, `${jet.id} does not fit through its door`);
    assert.ok(Math.abs(jet.home.z - (HANGAR.minZ + HANGAR.maxZ) / 2) + jet.length / 2 < (HANGAR.maxZ - HANGAR.minZ) / 2 - 1);
    assert.ok(plan.TERMINAL.minX - x > 300);
  });
  HELIPORT.bays.forEach((x, i) => {
    const heli = FLEET.find((s) => s.stand === `Bay ${i + 1}`);
    assert.equal(heli.category, 'helicopter');
    assert.equal(heli.home.x, x);
    assert.ok(heli.span < 18 && heli.span / 2 + 0.5 < HELIPORT.building.door / 2);
  });
});

test('hangar doors open for people and craft, close behind them, and are solid when shut', () => {
  const { fleet, person, run } = world();
  const door = fleet.doors.find((d) => d.id === 'hangar-3');
  const inDoorway = { x: door.x, z: door.z, yaw: 0, halfWidth: 1, halfLength: 2 };
  assert.ok(fleet.hitsCar(inDoorway, { ...inDoorway, z: door.z - 8 }), 'a car drives through a shut door');
  Object.assign(person, { x: door.x, z: door.z - 10 });
  run(6);
  assert.equal(door.open, 1);
  assert.ok(!fleet.hitsCar(inDoorway, { ...inDoorway, z: door.z - 8 }));
  assert.equal(fleet.doors.find((d) => d.id === 'hangar-1').open, 0, 'the others stay shut');
  Object.assign(person, { x: 0, z: 0 });
  run(6);
  assert.equal(door.open, 0);
});

test('what is offered depends on the craft, on where it is and on who asks', () => {
  const { fleet, said, run, person } = world();
  const of = (id) => fleet.crafts.find((c) => c.spec.id === id);
  const names = (c) => fleet.choices(c).map((o) => o.action);
  assert.deepEqual(names(of('kairo-auralis')), ['enter', 'pilot', 'passenger', 'inspect']);
  assert.deepEqual(names(of('wing-zephrin')), ['enter', 'pilot', 'inspect'], 'a single-seater takes no passengers');
  assert.equal(fleet.choose(of('wing-zephrin'), 'pilot', person), false);
  assert.match(said.at(-1), /guard post/);
  fleet.signIn();
  assert.ok(fleet.choose(of('wing-zephrin'), 'pilot', fleet.footIn(of('wing-zephrin'))));
  run(12, {}, () => fleet.seated);
  assert.ok(fleet.piloting);
  assert.deepEqual(names(of('wing-zephrin')), ['stand', 'exit']);
  assert.equal(fleet.state(of('wing-zephrin')), 'occupied');
});

test('every craft is boarded on foot and left on foot, beside its steps', () => {
  for (const spec of FLEET) {
    const { fleet, board, out, run } = world();
    fleet.cleared = true;
    const craft = board(spec.id, 'enter');
    assert.equal(fleet.role, 'seated');
    const seat = fleet.seat.place;
    assert.ok(Math.hypot(seat.x - craft.pose.x, seat.z - craft.pose.z) < spec.length / 2);
    assert.ok(fleet.choose(craft, 'exit', seat));
    run(12, {}, () => !fleet.aboard);
    assert.equal(fleet.aboard, false);
    const foot = onCraft(craft.pose, footOf(spec));
    assert.ok(Math.hypot(out[0].x - foot.x, out[0].z - foot.z) < 1.5, `${spec.id}: put down away from its steps`);
  }
});

const flat = { ground: () => ({ y: 0, water: false, rough: false }), hits: () => false };
test('aeroplanes gather speed, need it to fly, turn, and land again', () => {
  for (const spec of wing) {
    const c = new AircraftController(spec.handling);
    const heard = [];
    const run = (s, keys) => { for (let i = 0; i < s * 60; i++) heard.push(...c.update(1 / 60, { ...HANDS_OFF, ...(typeof keys === 'function' ? keys() : keys) }, flat)); };
    c.place({ x: 0, y: 0, z: 0, yaw: 0 });
    run(1, { power: 1 });
    assert.ok(c.speed < 3, `${spec.id} leaps to ${c.speed} m/s in a second`);
    run(6, { climb: 1 });
    assert.ok(c.onGround && c.speed <= spec.handling.taxi * 1.05, `${spec.id} taxies at ${c.speed}`);
    run(1.5, { power: -1, brake: true });
    run(45, () => ({ power: 1, climb: c.onGround && c.speed > c.rotate ? 1 : 0 }));
    assert.ok(heard.includes('airborne') && c.pose.y > 60, `${spec.id} is at ${c.pose.y} m`);
    const before = c.pose.yaw;
    run(8, { turn: 1 });
    assert.ok(c.pose.yaw < before - 0.25, `${spec.id} does not turn right`);
    run(5, {});
    run(240, () => ({ power: c.onGround || c.speed > c.rotate * 1.15 ? -1 : 1, climb: c.onGround ? 0 : c.rise > -5 ? -0.4 : 0.3, brake: c.onGround }));
    assert.ok(c.onGround && c.speed < 0.5 && c.gear, `${spec.id} did not land and stop`);
    assert.ok(!heard.includes('accident'), `${spec.id} crashed`);
  }
});

test('helicopters start, hover where they are left, fly each way and set down', () => {
  for (const spec of rotor) {
    const c = new HelicopterController(spec.handling);
    const heard = [];
    const run = (s, keys) => { for (let i = 0; i < s * 60; i++) heard.push(...c.update(1 / 60, { ...HANDS_OFF, ...keys }, flat)); };
    c.place({ x: 0, y: 0, z: 0, yaw: 0 });
    run(1, { climb: 1 });
    assert.ok(c.onGround && c.spin < 0.5, 'it cannot lift off before its rotor is up to speed');
    run(14, { climb: 1 });
    run(6, {});
    const y = c.pose.y;
    run(10, {});
    assert.ok(y > 15 && Math.abs(c.pose.y - y) < 1 && c.speed < 0.5, `${spec.id} does not hold its hover`);
    run(6, { power: 1 });
    assert.ok(c.pose.z > 30);
    run(12, {});
    const [x, yaw] = [c.pose.x, c.pose.yaw];
    run(4, { slide: 1 });
    assert.ok(c.pose.x < x - 4, 'right is towards -x when facing +z');
    run(12, {});
    run(3, { turn: 1 });
    assert.ok(c.pose.yaw < yaw - 0.5);
    run(8, {});
    run(60, { climb: -1 });
    assert.ok(c.onGround && heard.includes('landed') && !heard.includes('accident'), `${spec.id}: ${heard}`);
  }
});

test('passengers are carried through nothing solid and let off at the other end', () => {
  for (const spec of FLEET.filter((s) => s.passenger)) {
    const { fleet, space, board, run, out } = world();
    const craft = board(spec.id, 'passenger');
    assert.equal(craft.travel?.to, spec.route, spec.id);
    let [top, last, jumps] = [0, null, 0];
    const took = run(900, {}, () => {
      top = Math.max(top, craft.pose.y);
      if (last && Math.hypot(craft.pose.x - last.x, craft.pose.z - last.z) > 12) jumps++;
      last = { x: craft.pose.x, z: craft.pose.z };
      assert.equal(space.hits(spec, craft.pose), false, `${spec.id} goes through something at ${JSON.stringify(craft.pose)}`);
      return !fleet.aboard;
    });
    assert.ok(took < 600 && top > 40, `${spec.id}: ${took} s, ${top} m`);
    assert.equal(jumps, 0, `${spec.id} jumps`);
    assert.equal(out.length, 1);
    if (spec.route === 'tour') assert.ok(craft.home, `${spec.id} did not come back to its stand`);
    else {
      assert.ok(out[0].x > 350 && isOnLand(out[0].x, out[0].z, 0), `${spec.id} left its passenger at ${out[0].x},${out[0].z}`);
      // And home again.
      board(spec.id, 'passenger');
      assert.equal(craft.travel?.to, 'mainland');
      run(600, {}, () => !fleet.aboard);
      assert.ok(out[1].z < -600, `${spec.id} did not fly back`);
    }
  }
});

test('nothing is flown through: a jet stops at its hangar wall and a helicopter starts outside', () => {
  const jet = world();
  jet.fleet.cleared = true;
  const zephrin = jet.board('wing-zephrin', 'pilot');
  jet.run(14, { power: 0.5, turn: 1 });
  assert.equal(jet.space.hits(zephrin.spec, zephrin.pose), false);
  const heli = world();
  const sival = heli.board('heli-sival', 'pilot');
  heli.run(12, { climb: 1 });
  assert.equal(sival.spin, 0, 'its rotor turns under the roof');
  heli.run(60, { power: 1 }, () => sival.pose.z < HELIPORT.building.minZ - 14);
  heli.run(14, { climb: 1 });
  assert.ok(sival.airborne && sival.pose.y > 10);
});

test('an aircraft in the sea stays there and is brought home with its pilot', () => {
  const { fleet, board, run, out, said } = world();
  fleet.cleared = true;
  const craft = board('wing-isken', 'pilot');
  craft.control.launch({ x: 0, y: 40, z: -1700, yaw: Math.PI }, 70);
  run(60, { climb: -1 }, () => !fleet.aboard);
  assert.ok(craft.home && !fleet.aboard && out.length === 1);
  assert.ok(said.some((m) => /rescue boat/.test(m)));
});

test('an aircraft left on the runway does not close it for good', () => {
  const { fleet, runway, board, run, person } = world();
  const craft = board('kairo-solenne', 'pilot');
  craft.control.place({ x: 100, z: -877, yaw: Math.PI / 2 });
  run(1);
  fleet.choose(craft, 'exit', person);
  run(10, {}, () => !fleet.aboard);
  const flight = {};
  assert.equal(runway.claim(flight), false, 'someone lands on top of it');
  Object.assign(person, { x: 0, z: -600 });
  run(60);
  assert.ok(craft.home);
  assert.equal(runway.claim(flight), true);
});

test('someone who lands where nobody can walk is brought back, not left there', () => {
  const { fleet, board, run, out, said } = world();
  const craft = board('heli-sival', 'pilot');
  const at = { x: -50, z: -1210 };
  assert.ok(groundAt(at.x, at.z).y > 5 && !isOnLand(at.x, at.z, 0), 'this is not the headland');
  craft.control.place({ ...at, y: groundAt(at.x, at.z).y, yaw: 0 });
  run(1);
  const safe = fleet.safeSpot;
  assert.ok(isOnLand(safe.x, safe.z, 0.25), 'a game saved here would start on the headland');
  assert.ok(fleet.choose(craft, 'exit', at));
  assert.equal(fleet.aboard, false);
  assert.ok(craft.home && isOnLand(out.at(-1).x, out.at(-1).z, 0.25), said.at(-1));
});

test('a fade that ends after the player has gone elsewhere changes nothing', () => {
  const dark = [];
  const { fleet, out } = world((then) => dark.push(then));
  const craft = fleet.crafts.find((c) => c.spec.id === 'kairo-lumera');
  assert.ok(fleet.choose(craft, 'pilot', { x: 0, y: 0, z: 0 }, true));
  fleet.quit();
  dark.pop()();
  assert.equal(fleet.aboard, false);
  assert.equal(fleet.role, 'seated');
  // The same for one who lands on the headland, gets out, and travels away before it is dark.
  const heli = fleet.crafts.find((c) => c.spec.id === 'heli-sival');
  fleet.craft = heli;
  heli.control.place({ x: -50, z: -1210, y: groundAt(-50, -1210).y, yaw: 0 });
  heli.follow();
  assert.ok(fleet.choose(heli, 'exit', { x: 0, y: 0, z: 0 }));
  fleet.quit();
  dark.pop()();
  assert.equal(out.length, 0);
});

test('a pilot on the taxiway lets a waiting flight go first, and has the runway from the link on', () => {
  const { runway, board, run } = world();
  const craft = board('kairo-solenne', 'pilot');
  craft.control.place({ x: 100, z: -792, yaw: Math.PI / 2 });
  run(1);
  const flight = {};
  assert.equal(runway.claim(flight), true, 'both wait for each other');
  runway.release(flight);
  craft.control.place({ x: 585, z: -835, yaw: Math.PI });
  run(1);
  assert.equal(runway.claim(flight), false);
});

test('the airport\'s vehicles start clear of craft and buildings', () => {
  const { fleet } = world();
  for (const v of RAMP_FLEET) {
    const at = { x: v.x, z: v.z, yaw: v.yaw, halfWidth: 1.3, halfLength: 2.6 };
    assert.ok(fleet.solids().every((h) => h.y0 > 1.8 || overlap(at, h) <= 0), `${v.id} stands in an aircraft`);
    assert.ok(!solids.some((s) => v.x > s.minX - 1 && v.x < s.maxX + 1 && v.z > s.minZ - 1 && v.z < s.maxZ + 1), `${v.id} stands in something`);
  }
});

const count = (root) => {
  const total = { meshes: 0, triangles: 0 };
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    total.meshes++;
    total.triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
    assert.ok(o.geometry.getAttribute('position').array.every(Number.isFinite), `${o.name} has broken vertices`);
  });
  return total;
};

test('building the air base logs no errors, with or without doors to hang', (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  new AirBase(world().fleet.doors).finish(surfaces(true));
  assert.equal(errors.mock.callCount(), 0);
});

test('the hangars, cabins and models stay within their budgets', () => {
  const s = surfaces(true);
  const { fleet } = world();
  const base = count(new AirBase(fleet.doors).finish(s).group);
  console.log(`hangars: ${base.meshes} meshes, ${Math.round(base.triangles)} triangles`);
  // The doors move, so each leaf is meshes of its own; only one side of the airport is ever near.
  assert.ok(base.triangles < 45_000, `${base.triangles}`);
  const live = new Instruments();
  for (const spec of FLEET) {
    const inside = count(interior(s, spec, live).group);
    assert.ok(inside.triangles > 200 && inside.triangles < 14_000 && inside.meshes < 24, `${spec.id}: ${JSON.stringify(inside)}`);
    assert.ok(count(steps(s, spec)).triangles > 20);
  }
  const dir = new URL('../public/models/vehicles/fleet/', import.meta.url);
  let bytes = 0;
  for (const file of readdirSync(dir)) {
    const at = new URL(file, dir);
    bytes += statSync(at).size;
    const glb = readFileSync(at);
    const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    const triangles = (name) => json.nodes.filter((n) => name.test(n.name) && n.mesh !== undefined).flatMap((n) => json.meshes[n.mesh].primitives).reduce((sum, p) => sum + json.accessors[p.indices].count / 3, 0);
    assert.ok(triangles(/^Far$/) > 300 && triangles(/^Far$/) < 800, `${file} has no simple version for the distance`);
    // Without its paint the simple version is drawn black.
    assert.ok(json.meshes[json.nodes.find((n) => n.name === 'Far').mesh].primitives.every((p) => p.attributes.COLOR_0 !== undefined), `${file}: the simple version has lost its paint`);
    assert.ok(triangles(/./) < 12_000, `${file}: ${triangles(/./)} triangles`);
    assert.equal(json.images, undefined);
  }
  assert.ok(bytes < 3_500_000, `${bytes} bytes`);
});

test('models are fetched only when someone comes near, one at a time', async () => {
  const { fleet } = world();
  const asked = [];
  const scene = new FleetScene(fleet, { loadAsync: async (url) => { asked.push(url); return { scene: new Group() }; } }, '');
  const traffic = { cars: [] };
  scene.update(0.05, { x: 0, y: 2, z: 200 }, null, traffic);
  assert.equal(asked.length, 0);
  for (let i = 0; i < 40; i++) {
    const before = asked.length;
    scene.update(0.05, { x: -570, y: 2, z: -700 }, null, traffic);
    assert.ok(asked.length <= before + 1);
    await new Promise((done) => setImmediate(done));
  }
  assert.ok(asked.length >= 5 && !asked.some((u) => /sival|tulva|orrin/.test(u)), asked.join());
  assert.ok(groundAt(0, -877).y > 0 && !groundAt(0, -877).rough);
});

test('the sticks, levers and pedals on a flight deck follow the pilot', () => {
  const s = surfaces(true);
  const live = new Instruments();
  const reading = { speed: 0, height: 0, heading: 0, pitch: 0, roll: 0, power: 1, rise: 0, gear: true, hands: { power: 1, turn: 1, climb: 1, slide: 1, brake: false, free: false } };
  for (const id of ['kairo-lumera', 'wing-isken', 'heli-sival']) {
    const made = interior(s, FLEET.find((spec) => spec.id === id), live);
    const pose = () => {
      const out = [];
      made.deck.traverse((o) => { if (/^(Stick|Yoke|Wheel|Throttle|Collective|Pedal)$/.test(o.name)) out.push([o.name, o.position.z, o.rotation.x, o.rotation.z].join()); });
      return out;
    };
    made.move({ ...reading, power: 0.5, hands: undefined });
    const rest = pose();
    assert.ok(rest.length >= 3, `${id}: no controls to move`);
    made.move(reading);
    assert.ok(pose().every((at, i) => at !== rest[i]), `${id}: a control stayed still: ${pose()}`);
  }
});

test('a jet sat in before its model has loaded still gets its nose cut away', async () => {
  const { fleet, board } = world();
  fleet.cleared = true;
  const jet = board('wing-isken', 'pilot');
  const { x, y, z } = jet.spec.pilot;
  // One triangle through the seat, one far behind it.
  const nose = new BufferGeometry().setFromPoints([
    [x - 0.2, y - 0.6, z], [x + 0.2, y - 0.6, z], [x, y - 0.6, z + 0.5],
    [x - 0.2, y - 0.6, z - 6], [x + 0.2, y - 0.6, z - 6], [x, y - 0.6, z - 5.5],
  ].map((at) => new Vector3(...at)));
  const body = new Mesh(nose, new MeshStandardMaterial());
  // The jet's model is held back; the others that come first are empty and arrive at once.
  let arrive;
  const scene = new FleetScene(fleet, { loadAsync: (url) => url.endsWith(`/${jet.spec.model}.glb`)
    ? new Promise((done) => { arrive = () => done({ scene: new Group().add(body) }); })
    : Promise.resolve({ scene: new Group() }) }, '');
  scene.dress(surfaces(true));
  const sit = () => scene.update(0.05, jet.pose, 'eyes', { cars: [] });
  const drawn = () => body.geometry.index?.count ?? body.geometry.getAttribute('position').count;
  for (let i = 0; i < FLEET.length && !arrive; i++) {
    sit();
    await new Promise((done) => setImmediate(done));
  }
  assert.ok(arrive, 'the model was never asked for');
  arrive();
  await new Promise((done) => setImmediate(done));
  sit();
  assert.equal(drawn(), 3, 'the triangle through the seat is still drawn');
  scene.update(0.05, jet.pose, null, { cars: [] });
  assert.equal(body.geometry, nose, 'the whole model is not put back on leaving');
});
