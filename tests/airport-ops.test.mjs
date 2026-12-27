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
const { AirportOps, FLIGHT_LEGS, Runway, TO_ISLAND, TO_MAINLAND } = await import('../src/game/transport/AirportOps.ts');
const { DRIVE, JOBS, serviceAt } = await import('../src/game/transport/Turnaround.ts');
const { AirsideWatch, GRACE } = await import('../src/game/transport/airside.ts');
const { RUNWAY, STANDS, STAND_Z, TAXIWAY } = await import('../src/data/airportPlan.ts');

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
