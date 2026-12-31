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
const plan = await import('../src/data/metroPlan.ts');
const rail = await import('../src/data/railPlan.ts');
const { along, RailSim } = await import('../src/game/transport/RailSim.ts');
const { CabDrive } = await import('../src/game/transport/CabDrive.ts');
const { CARS, CAR_LENGTH, carPose, dockedAt, fits, SEATS, seatPose } = await import('../src/game/transport/metro/consist.ts');
const { DOOR_US, onWalkway, walkwayStep } = await import('../src/game/transport/metro/walkways.ts');
const { MetroRide } = await import('../src/game/transport/metro/MetroRide.ts');
const { Passengers } = await import('../src/game/transport/metro/Passengers.ts');
const { deckHalf, flightHazards, PIERS, SLIM, TOWER } = await import('../src/game/transport/metro/MetroLine.ts');
const { frameAt, MetroWay } = await import('../src/game/transport/metro/MetroWay.ts');
const land = await import('../src/game/world/land.ts');
const { DISTRICT_ROADS } = await import('../src/game/world/Districts.ts');
const { FERRY_PATH } = await import('../src/game/transport/TransportManager.ts');

const DT = 0.05;
const [central, island] = plan.STATIONS;
const run = (sim, seconds, see) => { for (let t = 0; t < seconds; t += DT) { sim.step(DT); if (see?.(t)) return t; } return null; };
const cars = (t) => CARS.map((c) => carPose(t.plan.line, t.s, c.middle, CAR_LENGTH));
/** Points down the middle of a car, for measuring how close two trains come. */
const body = (t) => cars(t).flatMap((p) => [-9, -4.5, 0, 4.5, 9].map((d) => [p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d]));

test('two tracks run unbroken from the mainland to the island, clear of each other', () => {
  for (const track of [plan.TRACK_A, plan.TRACK_B]) {
    const [first, last] = [track.points[0], track.points.at(-1)];
    assert.ok(Math.abs(first[0] - (central.x - 35)) < 1 && Math.abs(last[0] - (island.x + 35)) < 1);
    for (let i = 1; i < track.points.length; i++) {
      const [a, b] = [track.points[i - 1], track.points[i]];
      const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
      assert.ok(run > 0.5 && run < 3.2, `a gap of ${run} m`);
      assert.ok(Math.abs(b[2] - a[2]) / run < 0.06, 'too steep');
    }
  }
  for (const [x, z] of plan.TRACK_A.points) {
    const near = Math.min(...plan.TRACK_B.points.map(([bx, bz]) => Math.hypot(bx - x, bz - z)));
    assert.ok(near > 4, `the tracks are ${near.toFixed(2)} m apart`);
  }
});

test('trains run both ways without meeting, pass each other and stop at their marks', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const seen = new Map(sim.trains.map((t) => [t, new Set()]));
  let last = sim.trains.map(cars);
  run(sim, 700, () => {
    const [a, b] = sim.trains.map(body);
    const gap = Math.min(...a.map(([x, z]) => Math.min(...b.map(([u, v]) => Math.hypot(x - u, z - v)))));
    assert.ok(gap > 3.1, `the trains come within ${gap.toFixed(2)} m`);
    sim.trains.forEach((t, i) => {
      if (t.doors > 0) assert.ok(t.speed === 0 && Math.abs(t.s - t.plan.stops[t.stop].s) < 0.01);
      if (t.phase === 'dwell') seen.get(t).add(t.stop);
      // Every car goes on from where it was: nothing jumps, not even where the train turns back.
      const now = cars(t);
      for (const p of now) assert.ok(Math.min(...last[i].map((q) => Math.hypot(p.x - q.x, p.z - q.z))) < 1.3, 'a car jumped');
      last[i] = now;
    });
  });
  for (const set of seen.values()) assert.equal(set.size, 2);
});

test('no section ever holds two trains, even when one is stopped on the line', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const check = () => {
    for (const section of plan.SECTIONS) {
      const inside = sim.trains.filter((t) => sim.occupant(section, plan.M1_RING, sim.trains.find((o) => o !== t)) === t);
      assert.ok(inside.length < 2, `two trains in ${section.id}`);
    }
  };
  run(sim, 60, check);
  // Someone drives one train out and leaves it standing.
  const stopped = sim.trains[0];
  stopped.manual = () => { stopped.speed = 0; };
  run(sim, 400, check);
  assert.ok(sim.trains[1].speed < 0.01, 'the other train should be waiting behind it');
});

test('without traction power no train leaves, and one under way rolls to a stop', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  run(sim, 40);
  assert.ok(sim.trains.every((t) => t.speed > 5));
  sim.live = false;
  run(sim, 200);
  assert.ok(sim.trains.every((t) => t.speed < 0.01));
  const where = sim.trains.map((t) => t.s);
  run(sim, 60);
  assert.deepEqual(sim.trains.map((t) => t.s), where);
  sim.live = true;
  run(sim, 120);
  assert.ok(sim.trains.some((t, i) => t.s !== where[i]));

  const still = new RailSim(plan.M1_TRAINS);
  still.live = false;
  run(still, 120);
  assert.ok(still.trains.every((t) => t.phase === 'dwell' && t.held));
  still.live = true;
  still.trains[0].raise = false;
  run(still, 60);
  assert.equal(still.trains[0].phase, 'dwell', 'left with its pantograph down');
  assert.notEqual(still.trains[1].s, plan.M1_STOPS[1].s);
});

test('the train doors meet the platform gates at both stations', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  for (const t of sim.trains) {
    const station = dockedAt(t);
    const doors = CARS.flatMap((c) => {
      const at = carPose(t.plan.line, t.s, c.middle, CAR_LENGTH);
      return c.doors.map((d) => at.x + Math.sin(at.yaw) * d - station.x);
    }).sort((a, b) => a - b);
    doors.forEach((u, i) => assert.ok(Math.abs(u - DOOR_US[i]) < 0.06, `door ${i} is ${(u - DOOR_US[i]).toFixed(2)} m off`));
    const edge = Math.abs(cars(t)[0].z - station.z) - 1.45;
    assert.ok(edge - plan.PLATFORM.halfWidth > 0.05 && edge - plan.PLATFORM.halfWidth < 0.25, `the gap is ${edge - plan.PLATFORM.halfWidth}`);
    assert.ok(Math.abs(cars(t)[0].y + 1.1 - plan.PLATFORM.top) < 0.01);
  }
});

test('stairs and the up escalator lead from the hall to the platform, and the down one back', () => {
  for (const station of plan.STATIONS) {
    for (const lane of plan.LANES) {
      const down = lane.id === 'down';
      let p = { x: station.x + (down ? plan.RISE.top + 0.5 : plan.RISE.foot - 0.5), y: down ? plan.PLATFORM.top : plan.FLOOR, z: station.z + (lane.v0 + lane.v1) / 2 };
      for (let i = 0; i < 400 && p; i++) {
        const next = walkwayStep(p, (down ? -1 : 1) * 3 * DT, 0, DT);
        if (next && Math.abs(next.y - p.y) > 0.3) assert.fail('a step too high');
        if (!next) break;
        p = next;
        if (!down && p.y > plan.PLATFORM.top - 0.01) break;
      }
      assert.ok(down ? p.y < 0.5 : p.y > plan.PLATFORM.top - 0.05, `${lane.id} ends at ${p.y}`);
    }
    // Nobody walks off the platform or down the well.
    let seed = 3;
    let p = { x: station.x + 11, y: plan.PLATFORM.top, z: station.z };
    for (let i = 0; i < 6000; i++) {
      seed = (seed * 16807) % 2147483647;
      const a = (seed / 2147483647) * Math.PI * 2;
      p = walkwayStep(p, Math.sin(a) * 0.3, Math.cos(a) * 0.3, DT) ?? p;
      assert.ok(Math.abs(p.z - station.z) < plan.PLATFORM.halfWidth && Math.abs(p.x - station.x) < plan.PLATFORM.halfLength);
      assert.ok(onWalkway(p));
    }
  }
});

test('the player walks aboard, sits, rides over the bridge and walks off on the island', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const ride = new MetroRide(sim, sim.trains);
  sim.step(DT);
  let p = { x: central.x + DOOR_US[6], y: plan.PLATFORM.top, z: central.z + 3 };
  for (let i = 0; i < 100 && !ride.aboard; i++) p = ride.step(p, 0, 2 * DT, DT) ?? p;
  assert.ok(ride.aboard, 'did not get aboard');
  const seat = SEATS.findIndex((s) => s.sit && Math.hypot(s.u - ride.at.u, s.v - ride.at.v) < 3);
  ride.sit(seat);
  let before = null;
  let highest = 0;
  const t = run(sim, 120, () => {
    const moved = ride.carry(DT, 0, 0);
    assert.ok('on' in moved);
    if (before) assert.ok(Math.hypot(moved.on.x - before.x, moved.on.z - before.z) < 1.3, 'the seat jumped');
    before = moved.on;
    highest = Math.max(highest, moved.on.y);
    return ride.train.stop === 1 && dockedAt(ride.train);
  });
  assert.ok(t !== null && highest > 12, `never reached the island over the bridge (${highest})`);
  ride.stand();
  assert.ok(fits(ride.at), 'stood up into something');
  // Along to a door and out onto the platform.
  let off = null;
  for (let i = 0; i < 3000 && !off; i++) {
    const door = DOOR_US.map((d) => island.x + d).reduce((a, b) => (Math.abs(b - before.x) < Math.abs(a - before.x) ? b : a));
    const aim = Math.abs(door - before.x) > 0.2 ? [Math.sign(door - before.x) * 1.5, 0] : [0, -island.side * 1.5];
    const moved = ride.carry(DT, ...aim);
    if ('off' in moved) off = moved.off; else before = moved.on;
  }
  assert.ok(off && Math.abs(off.x - island.x) < 32 && Math.abs(off.z - island.z) < 4.5 && !ride.aboard);
  assert.ok(onWalkway(off));
});

test('a driver takes the train from the mainland to the island, and cannot get out on the way', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const train = sim.trains[0];
  const cab = new CabDrive(sim, train);
  run(sim, 8);
  assert.ok(cab.canLeave);
  cab.power(1); cab.power(1); cab.power(1); cab.power(1); cab.power(1);
  assert.ok(cab.notch <= 0, 'took power with the doors open');
  cab.doors();
  run(sim, 3);
  let top = 0;
  run(sim, 240, () => {
    const room = cab.distance;
    const want = Math.min(cab.limit - 0.5, Math.sqrt(2 * 0.7 * Math.max(0, room - 0.6)));
    const notch = train.speed < want - 0.4 ? 4 : train.speed > want ? -3 : 0;
    while (cab.notch < notch) { const was = cab.notch; cab.power(1); if (cab.notch === was) break; }
    while (cab.notch > notch) cab.power(-1);
    if (cab.warning !== null) cab.acknowledge();
    top = Math.max(top, train.speed);
    if (train.speed > 1) assert.ok(!cab.canLeave, 'could get out on the move');
    return room < 3 && train.speed === 0;
  });
  assert.ok(top > 9, `only reached ${top}`);
  cab.doors();
  run(sim, 4);
  assert.equal(train.s, plan.M1_STOPS[1].s);
  assert.equal(dockedAt(train), island);
  assert.ok(cab.finished().score > 40);
  assert.ok(cab.canLeave);
  // And back again under the timetable.
  cab.leave();
  assert.ok(run(sim, 140, () => dockedAt(train) === central) !== null);
});

test('lowering the pantograph takes the power away, and only while standing', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const cab = new CabDrive(sim, sim.trains[0]);
  cab.graph();
  run(sim, 5);
  assert.equal(sim.trains[0].pantograph, 0);
  assert.equal(cab.powered, false);
  cab.doors();
  run(sim, 4);
  cab.notch = 0;
  cab.power(1);
  assert.equal(cab.notch, 0);
  cab.graph();
  run(sim, 5);
  assert.ok(cab.powered);
});

test('a train left with its pantograph folded goes back to the timetable', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const [left, other] = sim.trains;
  const cab = new CabDrive(sim, left);
  cab.graph();
  run(sim, 5);
  assert.equal(left.pantograph, 0);
  assert.ok(cab.canLeave);
  cab.leave();
  assert.ok(run(sim, 140, () => dockedAt(left) === island) !== null, 'it never reached the island');
  assert.ok(run(sim, 140, () => dockedAt(other) === central) !== null, 'the train behind it was blocked');
});

test('passengers come in, board, ride to the other station and leave, never through a wall', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const passengers = new Passengers(sim.trains);
  const rode = new Set();
  const left = new Set();
  const last = new Map();
  run(sim, 900, () => {
    passengers.step(DT);
    for (const p of passengers.people) {
      const at = passengers.place(p);
      const was = last.get(p.id);
      if (at && was) assert.ok(Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) < 1.5, `${p.phase} jumped ${JSON.stringify([was, at])}`);
      last.set(p.id, at);
      if (p.phase === 'riding' && p.train.speed > 5) rode.add(p.id);
      if (p.phase === 'leaving' && rode.has(p.id)) left.add(p.id);
      if (at && !p.train) assert.ok(Math.abs(at.z - plan.STATIONS[p.station].z) < 9);
    }
    for (const t of sim.trains) {
      const seats = passengers.people.filter((p) => p.train === t).map((p) => p.seat);
      assert.equal(new Set(seats).size, seats.length, 'two people in one seat');
      assert.ok(!seats.includes(-1));
    }
  });
  assert.ok(rode.size > 20 && left.size > 20, `${rode.size} rode, ${left.size} left`);
});

test('the viaduct keeps its feet out of the road and the ferry has a way through', () => {
  for (const s of [...PIERS, ...plan.PYLONS]) {
    const f = frameAt(plan.CENTRE, s);
    for (const r of [...DISTRICT_ROADS, ...land.BRIDGE]) {
      const d = Math.hypot(Math.max(r.minX - f.x, 0, f.x - r.maxX), Math.max(r.minZ - f.z, 0, f.z - r.maxZ));
      assert.ok(d > 2.8, `a pier stands ${d.toFixed(1)} m from a road at ${f.x.toFixed(0)}, ${f.z.toFixed(0)}`);
    }
    for (let i = 1; i < FERRY_PATH.length; i++) {
      const [[ax, az], [bx, bz]] = [FERRY_PATH[i - 1], FERRY_PATH[i]];
      const t = Math.min(1, Math.max(0, ((f.x - ax) * (bx - ax) + (f.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      assert.ok(Math.hypot(ax + (bx - ax) * t - f.x, az + (bz - az) * t - f.z) > 9, `the ferry meets the pier at ${f.x.toFixed(0)}, ${f.z.toFixed(0)}`);
    }
  }
  assert.ok(SLIM.from > plan.STATION_S[0] + 100 && SLIM.to < plan.STATION_S[1] - 100);
  assert.ok(deckHalf(plan.LINE_LENGTH / 2) > plan.HALF_GAP + 1.45 + 1);
});

test('the metro crosses clear above the road bridge and the island railway', () => {
  for (const [x, z, y] of plan.CENTRE.points) {
    if (land.BRIDGE.some((b) => x > b.minX - 6 && x < b.maxX + 6 && z > b.minZ - 6 && z < b.maxZ + 6)) assert.ok(y - 2.7 > 5, `only ${y} m over the road`);
  }
  const sea = rail.LONG_TRAINS[1].line;
  for (let s = 0; s < sea.total; s += 2) {
    const at = along(sea, s);
    // Where it comes within 9 m of the metro's island leg it must be 3 m or more above or below it (the bridge, or under the ramp).
    const [near, over] = plan.CENTRE.points.reduce((best, [x, z, y = 0]) => {
      const d = Math.hypot(x - at.x, z - at.z);
      return d < best[0] ? [d, y] : best;
    }, [Infinity, 0]);
    if (near <= 9) assert.ok(Math.abs(at.y - over) > 3, `the island railway passes ${near.toFixed(1)} m from the metro, ${(at.y - over).toFixed(1)} m above it`);
  }
});

test('no flight carrying passengers comes near the bridge or the stations, and a pilot who flies into them hits them', async () => {
  const { AirportOps, TO_ISLAND, TO_MAINLAND } = await import('../src/game/transport/AirportOps.ts');
  const routes = await import('../src/game/vehicles/flight/routes.ts');
  const { Airspace } = await import('../src/game/vehicles/flight/airspace.ts');
  const { FLEET } = await import('../src/data/airportFleet.ts');
  const space = new Airspace();
  space.add(flightHazards());
  const far = { heading: 0, pitch: 0, roll: 0 };
  const widest = FLEET.filter((c) => c.category === 'commercial').sort((a, b) => b.length - a.length)[0];
  const { x, z } = widest.home;
  for (const [name, legs] of Object.entries({ TO_ISLAND, TO_MAINLAND, island: routes.islandLegs(x, z), mainland: routes.mainlandLegs(x, z), tour: routes.tourLegs(x, z) })) {
    const ops = new AirportOps(legs, false);
    let f = ops.update(0.05);
    for (let t = 0; !f.done && t < 600; f = ops.update(0.05), t += 0.05) {
      // The biggest airliner, with 5 m to spare below it.
      assert.ok(!space.hits(widest, { ...far, ...f, y: f.y - 5 }), `${name}: ${f.phase} at ${f.x.toFixed(0)},${f.y.toFixed(0)},${f.z.toFixed(0)}`);
    }
    assert.ok(f.done, `${name} never arrived`);
  }
  for (const heli of FLEET.filter((c) => c.category === 'helicopter')) {
    for (const { way, towed } of [routes.toIslandPad(heli.home.x, heli.home.z), routes.toHeliport(heli.home.x)]) {
      const route = new routes.HeliRoute(way, 0, heli.handling, towed);
      for (let t = 0; !route.done && t < 900; t += 0.05) {
        route.update(0.05);
        assert.ok(!space.hits(heli, route.pose), `${heli.id} at ${Object.values(route.pose).slice(0, 3).map(Math.round)}`);
      }
      assert.ok(route.done);
    }
  }
  const jet = FLEET.find((c) => c.category === 'fighter');
  const at = (s, up, across = 0) => { const f = frameAt(plan.CENTRE, s); return { ...far, x: f.x + f.right[0] * across, y: f.y + up, z: f.z + f.right[1] * across, yaw: f.yaw + Math.PI / 2 }; };
  const [first, second] = plan.PYLONS;
  assert.ok(space.hits(jet, at((first + second) / 2, 2)), 'flew through the wires');
  assert.ok(space.hits(jet, at(first + 12, 12)), 'flew through the stays');
  assert.ok(space.hits(jet, at(second, 20)), 'flew through a pylon');
  assert.ok(!space.hits(jet, at((first + second) / 2, 14)), 'cannot pass above the wires between the pylons');
  assert.ok(!space.hits(jet, at(first, TOWER + 6)), 'cannot pass over the pylons');
});

test('a helicopter that bumps into the bridge is stopped, and can climb or back away again', async () => {
  const { HelicopterController } = await import('../src/game/vehicles/flight/HelicopterController.ts');
  const { HANDS_OFF } = await import('../src/game/vehicles/flight/pilot.ts');
  const { Airspace } = await import('../src/game/vehicles/flight/airspace.ts');
  const { FLEET } = await import('../src/data/airportFleet.ts');
  const space = new Airspace();
  space.add(flightHazards());
  for (const spec of FLEET.filter((c) => c.category === 'helicopter')) {
    for (const [way, hands] of [['up', { climb: 1 }], ['back', { power: -1 }], ['up while turning', { climb: 1, turn: 1 }]]) {
      const heli = new HelicopterController(spec.handling);
      heli.place({ x: 300, y: 13, z: 6, yaw: -Math.PI / 2 });
      Object.assign(heli, { onGround: false, running: true, spin: 1, ready: true });
      const world = { ground: () => ({ y: -1.2, water: true, rough: true }), hits: (p) => space.hits(spec, p) };
      let bumped = false;
      for (let t = 0; t < 40; t += 0.05) {
        const heard = heli.update(0.05, { ...HANDS_OFF, power: heli.speed < 4 ? 0.4 : 0 }, world);
        assert.ok(!heard.includes('accident') && !space.hits(spec, heli.pose));
        bumped ||= heard.includes('bumped');
      }
      const { x, y } = heli.pose;
      assert.ok(bumped && x > 268, `${spec.id} was not stopped: ${x}`);
      for (let t = 0; t < 12; t += 0.05) heli.update(0.05, { ...HANDS_OFF, ...hands }, world);
      assert.ok(way === 'back' ? heli.pose.x > x + 10 : heli.pose.y > y + 15, `${spec.id} is stuck going ${way}: ${JSON.stringify(heli.pose)}`);
    }
  }
});

test('a desk worked by touch never names a key', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const cab = new CabDrive(sim, sim.trains[0], true);
  cab.notch = 0;
  cab.power(1);
  cab.graph();
  run(sim, 5);
  cab.doors();
  run(sim, 4);
  cab.notch = 0;
  cab.power(1);
  let said = 0;
  for (let text = cab.message(); text !== null; text = cab.message()) {
    said++;
    assert.doesNotMatch(text, /\([A-Z]\)|\b[A-Z] (shuts|gives|brakes)|Press [A-Z]\b/);
  }
  assert.ok(said >= 4, `${said} messages`);
});

test('a seat moves smoothly through the island U-turn', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const t = sim.trains[0];
  const turn = plan.M1_RING.legs[1].base;
  let last = null;
  for (let s = turn - 30; s < turn + 30; s += 0.25) {
    t.s = s;
    const now = seatPose(t, { u: 12, v: 0.4 });
    // A seat 12 m out on the 6.1 m-radius U swings about twice as fast as the train: at most ~0.5 m per 0.25 m of track.
    if (last) assert.ok(Math.hypot(now.x - last.x, now.z - last.z) < 0.5, `seat jumped at ${s}`);
    last = now;
  }
});

test('the view behind a player on the platform stays off the tracks', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const ride = new MetroRide(sim, sim.trains);
  for (const station of plan.STATIONS) for (const v of [-3.9, 0, 3.9]) for (let yaw = 0; yaw < 6.3; yaw += 0.2) {
    const p = { x: station.x + 20, y: plan.PLATFORM.top, z: station.z + v };
    const back = ride.boom(p, yaw);
    // At the very edge the view closes up on the player, but no closer than their shoulder.
    assert.ok(back === 1.4 || Math.abs(v + Math.cos(yaw) * back) <= plan.PLATFORM.halfWidth + 0.11);
  }
  assert.equal(ride.boom({ x: 0, y: 0.16, z: 0 }, 1), null);
});

test('a viaduct laid piece by piece ends up the same as one laid at once', async () => {
  const looks = new Proxy({}, { get: () => undefined });
  const plans = { centre: plan.CENTRE, from: 0.5, to: plan.LINE_LENGTH - 0.5, half: deckHalf, tracks: [plan.TRACK_A, plan.TRACK_B], links: plan.CROSSOVERS, slim: SLIM };
  const parts = (way) => way.group.children.map((m) => `${m.count ?? ''}:${m.geometry.attributes.position.count}:${m.geometry.attributes.position.array.slice(0, 3)}`).sort();
  const whole = new MetroWay(looks, plans);
  whole.layNear(0, 0, Infinity);
  const pieces = new MetroWay(looks, plans);
  const { x, z } = frameAt(plan.CENTRE, 100);
  pieces.layNear(x, z, 150);
  const first = pieces.group.children.length;
  while (pieces.layNext(x, z, () => Promise.reject(new Error('no shader')))); // shown all the same
  await new Promise((done) => setTimeout(done));
  assert.ok(first > 0 && first < whole.group.children.length, 'only the near ones at once');
  assert.deepEqual(parts(pieces), parts(whole));
});

test('M1 trains on the two-face loop never overlap, and both reach the island', () => {
  const sim = new RailSim(plan.M1_TRAINS);
  const total = plan.M1_RING.total;
  const island = new Set();
  run(sim, 900, () => {
    for (const a of sim.trains) {
      for (const b of sim.trains) {
        if (a === b) continue;
        const gap = (b.s - a.s + total) % total;
        assert.ok(gap > plan.M1_LENGTH + 2, `${a.plan.id} is ${gap.toFixed(1)} m behind ${b.plan.id}`);
      }
      if (a.stop === 1) island.add(a.plan.id);
    }
  });
  assert.equal(island.size, 2, 'both trains should dock at the island');
});
