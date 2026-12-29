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
const { AirportOps, FLIGHT_LEGS, roundTrip, Runway, TO_ISLAND, TO_MAINLAND } = await import('../src/game/transport/AirportOps.ts');
const { DRIVE, JOBS, serviceAt } = await import('../src/game/transport/Turnaround.ts');
const { AirsideWatch, GRACE } = await import('../src/game/transport/airside.ts');
const { RUNWAY, STANDS, STAND_Z, TAXIWAY } = await import('../src/data/airportPlan.ts');
const { Fleet } = await import('../src/game/vehicles/Fleet.ts');
const { Airspace } = await import('../src/game/vehicles/flight/airspace.ts');
const { HANDS_OFF } = await import('../src/game/vehicles/flight/pilot.ts');

const onMain = (f) => f.visible && f.y < 2 && f.z < RUNWAY.maxZ && f.x > RUNWAY.minX && f.x < RUNWAY.maxX;

test('two aircraft never share the runway, whenever the passenger flight leaves', () => {
  for (const legs of [TO_ISLAND, TO_MAINLAND]) {
    for (let delay = 0; delay < 140; delay += 7) {
      const runway = new Runway();
      const tour = new AirportOps(FLIGHT_LEGS, true, runway);
      for (let t = 0; t < delay; t += 0.1) tour.update(0.1);
      const trip = new AirportOps(legs, false, runway);
      let done = false;
      for (let t = 0; t < 400 && !done; t += 0.1) {
        const a = tour.update(0.1);
        const b = trip.update(0.1);
        done = b.done;
        assert.ok(!(onMain(a) && onMain(b)), `both on the runway ${t.toFixed(0)} s after leaving (delay ${delay})`);
      }
      assert.ok(done, `the passenger flight never arrived (delay ${delay})`);
    }
  }
});

test('the turnaround drives each vehicle up and has it gone before pushback', () => {
  const stand = { x: STANDS[1], z: STAND_Z };
  const gate = FLIGHT_LEGS.find((l) => l.phase === 'gate');
  for (const job of JOBS) {
    const working = serviceAt(job, stand, job.from + DRIVE + 0.1);
    assert.ok(working.working, `${job.kind} is not there`);
    assert.ok(job.until + DRIVE <= gate.seconds, `${job.kind} is still out at pushback`);
    const end = serviceAt(job, stand, gate.seconds);
    const home = serviceAt(job, stand, null);
    assert.ok(Math.hypot(end.x - home.x, end.z - home.z) < 0.01, `${job.kind} did not get home`);
  }
});

test('security warns on the runway and fetches anyone who stays', () => {
  const watch = new AirsideWatch();
  assert.ok(watch.update(0.1, { x: 0, z: -680 }).say.includes('Airside'));
  const on = { x: 0, z: (TAXIWAY.minZ + TAXIWAY.maxZ) / 2 };
  assert.ok(watch.update(0.1, on).say.includes('Turn back'));
  let escorted = false;
  for (let t = 0; t < GRACE + 1 && !escorted; t += 0.1) escorted = !!watch.update(0.1, on).escort;
  assert.ok(escorted);
  assert.deepEqual(watch.update(0.1, { x: 0, z: -598 }), {});
});

test('two aircraft keep apart on the taxiway, whenever the passenger flight leaves', () => {
  for (const legs of [TO_ISLAND, TO_MAINLAND]) {
    for (let delay = 0; delay < 220; delay += 2) {
      const runway = new Runway();
      const tour = new AirportOps(FLIGHT_LEGS, true, runway);
      for (let t = 0; t < delay; t += 0.1) tour.update(0.1);
      const trip = new AirportOps(legs, false, runway);
      let done = false;
      for (let t = 0; t < 400 && !done; t += 0.1) {
        const b = trip.update(0.1);
        const a = tour.update(0.1, b);
        done = b.done;
        if (!a.visible || !b.visible || a.y > 2 || b.y > 2) continue;
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 30, `too close ${t.toFixed(0)} s after leaving (delay ${delay})`);
      }
      assert.ok(done, `the passenger flight never arrived (delay ${delay})`);
    }
  }
});

/** A fast jet taxiing out by the middle link, among the two scheduled aircraft as `Airfield.ts` runs them. */
function field(warm) {
  const space = new Airspace();
  const runway = new Runway();
  const fleet = new Fleet(runway, space, { say() {}, fade: (then) => then(), footing: () => true, route: () => [], alight() {} });
  const ops = [1, 0].map((stand) => new AirportOps(roundTrip(STANDS[stand]), true, runway));
  let flights = [];
  const own = space.others;
  space.others = (self) => [...own(self), ...flights.filter((f) => f.visible).flatMap(({ x, y, z, yaw }) => [
    { x, z, yaw, halfWidth: 1.9, halfLength: 16, y0: y, y1: y + 5 },
    { x, z, yaw, halfWidth: 15, halfLength: 3, y0: y + 1.6, y1: y + 3.4 },
  ])];
  const jet = fleet.crafts.filter((c) => c.spec.category === 'fighter').sort((a, b) => b.spec.home.x - a.spec.home.x)[0];
  const step = (keys = {}) => {
    runway.update(0.05);
    fleet.update(0.05, { ...HANDS_OFF, ...keys }, jet.pose);
    flights = ops.map((o) => o.update(0.05, fleet.aboard ? jet.pose : { x: 0, z: 0 }));
    return flights;
  };
  for (let t = 0; t < warm; t += 0.05) step();
  fleet.cleared = true;
  fleet.choose(jet, 'pilot', fleet.footIn(jet));
  while (!fleet.seated) step();
  return { fleet, jet, step };
}

/** Taxis there by the pilot's own controls; false when it takes longer than `limit` seconds. */
function taxi({ jet, step }, x, z, limit = 90) {
  for (let i = 0; i < limit * 20; i++) {
    const [dx, dz] = [x - jet.pose.x, z - jet.pose.z];
    if (Math.hypot(dx, dz) < 5) return true;
    const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - jet.pose.yaw), Math.cos(Math.atan2(dx, dz) - jet.pose.yaw));
    const turn = Math.abs(off) > 0.02 && (i % 8) / 8 < Math.min(1, Math.abs(off) / 0.4) ? -Math.sign(off) : 0;
    step({ turn, power: jet.speed < 5.5 && jet.spin < 0.2 ? 1 : jet.spin > 0.27 ? -1 : 0 });
  }
  return false;
}

const OUT = [[-478, -690], [-490, -722], [-550, -726], [-571, -750], [-545, -790], [-230, -792], [-200, -815], [-200, -858]];
for (const [way, on] of [['west', [[-225, -877.5], [-260, -877.5]]], ['east', [[-175, -877.5], [-60, -877.5], [60, -877.5], [400, -877.5]]]]) {
  test(`a jet turning ${way} out of the link and an arriving airliner never block each other`, () => {
    let met = 0;
    for (let warm = 240; warm <= 300; warm += 3) {
      const at = field(warm);
      for (const [x, z] of [...OUT, ...on]) {
        assert.ok(taxi(at, x, z, 150), `jet stuck at ${at.jet.pose.x.toFixed(0)},${at.jet.pose.z.toFixed(0)} on its way to ${x},${z} (boarded after ${warm} s)`);
      }
      // The way is clear again, so whoever had landed goes in to its gate.
      at.fleet.quit();
      let flights = at.step();
      const landed = flights.findIndex((f) => f.phase === 'taxi-in');
      if (landed < 0) continue;
      met++;
      for (let t = 0; t < 150 && flights[landed].atGate === null; t += 0.05) flights = at.step();
      assert.notEqual(flights[landed].atGate, null, `the airliner never parked (boarded after ${warm} s)`);
    }
    assert.ok(met > 3, `only ${met} of the runs met an arriving airliner`);
  });
}

test('an airliner that has landed waits for a jet landing behind it, whenever that comes', () => {
  let waited = 0;
  for (let behind = 400; behind <= 3200; behind += 100) {
    const ops = new AirportOps(FLIGHT_LEGS);
    let f = ops.update(0.05);
    while (f.phase !== 'taxi-in') f = ops.update(0.05);
    // Down at x 0, then braking to a stop; heights and speeds as a fighter's.
    const jet = { x: f.x + behind, y: 0, z: -876 };
    let speed = 80;
    for (let t = 0; t < 240 && f.atGate === null; t += 0.05) {
      if (jet.x < 0) speed = Math.max(0, speed - 8 * 0.05);
      jet.x -= speed * 0.05;
      jet.y = Math.max(0, jet.x * 0.06);
      f = ops.update(0.05, speed > 0 ? jet : { x: jet.x, z: -600 });
      if (f.held) waited++;
      // Wing tips of both, side by side; nose and tail of both, one behind the other.
      const near = Math.abs(jet.x - f.x) < 25 && Math.abs(jet.z - f.z) < 20 && jet.y < 6 && f.z < RUNWAY.maxZ;
      assert.ok(!near, `met at ${f.x.toFixed(0)},${f.z.toFixed(0)} by a jet ${behind} m behind, at ${jet.x.toFixed(0)}`);
    }
    assert.notEqual(f.atGate, null, `never parked (${behind} m behind)`);
  }
  assert.ok(waited > 0);
});

test('an airliner stays off the runway, or lined up at its end, while someone is on it', () => {
  for (const lined of [false, true]) {
    const ops = new AirportOps(FLIGHT_LEGS);
    let f = ops.update(0.05);
    const ready = (s) => (lined ? s.phase === 'gate' && s.z < RUNWAY.maxZ : s.phase === 'taxi-out');
    while (!ready(f)) f = ops.update(0.05);
    for (let t = 0; t < 120; t += 0.05) f = ops.update(0.05, { x: 0, z: -877.5 });
    assert.ok(f.held && f.y === 0, `${f.phase} at ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
    assert.ok(lined ? f.x > 560 : f.z - 16 > RUNWAY.maxZ, `it waits at ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
    for (let t = 0; t < 90 && f.phase !== 'away'; t += 0.05) f = ops.update(0.05, { x: 0, z: -600 });
    assert.equal(f.phase, 'away');
  }
});

test('no airliner lands while someone is on the runway, and it comes in once they are off', () => {
  const ops = new AirportOps(FLIGHT_LEGS);
  let f = ops.update(0.05);
  while (f.phase !== 'away') f = ops.update(0.05);
  for (let t = 0; t < 60; t += 0.05) f = ops.update(0.05, { x: 100, z: -877.5 });
  assert.ok(f.phase === 'landing' && f.queued && !f.visible);
  for (let t = 0; t < 120 && f.atGate === null; t += 0.05) f = ops.update(0.05, { x: 100, z: -600 });
  assert.notEqual(f.atGate, null);
});

test('an arriving airliner waits short of the link for whoever is in it, and backs out if they meet inside', () => {
  const link = -200;
  for (const meet of [false, true]) {
    const ops = new AirportOps(FLIGHT_LEGS);
    let f = ops.update(0.05);
    const until = (done, person, limit = 400) => {
      for (let t = 0; t < limit; t += 0.05) if (done(f = ops.update(0.05, person))) return;
      assert.fail(`still ${f.phase} at ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
    };
    until((s) => (meet ? s.phase === 'taxi-in' && s.z > -850 : s.phase === 'landing'));
    const person = { x: link, z: -812 };
    until((s) => s.held && s.x > link + 60, person);
    // Time to finish backing out.
    for (let t = 0; t < 10; t += 0.05) f = ops.update(0.05, person);
    const { x, z } = f;
    assert.ok(x > link + 60 && Math.abs(z + 900.5) < 1, `it waits at ${x.toFixed(0)},${z.toFixed(0)}`);
    for (let t = 0; t < 30; t += 0.05) f = ops.update(0.05, person);
    assert.ok(f.held && f.x === x && f.z === z, 'it did not wait there');
    until((s) => s.atGate !== null);
  }
});
