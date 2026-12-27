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
const { AirportOps, FLIGHT_LEGS, roundTrip, Runway, TO_ISLAND } = await import('../src/game/transport/AirportOps.ts');
const { clockAfter, listing } = await import('../src/game/transport/FlightBoard.ts');
const { STANDS } = await import('../src/data/airportPlan.ts');

const onGround = (f) => f.visible && f.y < 2 && f.x < 250;

test('three aircraft keep apart and every one gets its turn', () => {
  for (let delay = 0; delay < 200; delay += 9) {
    const runway = new Runway();
    const tours = [new AirportOps(FLIGHT_LEGS, true, runway), new AirportOps(roundTrip(STANDS[0]), true, runway)];
    for (let t = 0; t < delay; t += 0.1) tours.forEach((tour) => tour.update(0.1));
    const trip = new AirportOps(TO_ISLAND, false, runway);
    const arrivals = [0, 0];
    const parked = [true, true];
    let done = false;
    for (let t = 0; t < 1600; t += 0.1) {
      const b = trip.update(0.1);
      const states = [...tours.map((tour) => tour.update(0.1, b)), b];
      done ||= b.done;
      tours.forEach((tour, i) => {
        const now = states[i].atGate !== null;
        if (now && !parked[i]) arrivals[i]++;
        parked[i] = now;
      });
      const ground = states.filter(onGround);
      for (const [i, a] of ground.entries()) {
        for (const other of ground.slice(i + 1)) {
          assert.ok(Math.hypot(a.x - other.x, a.z - other.z) > 30, `too close at ${t.toFixed(0)} s (delay ${delay})`);
        }
      }
    }
    assert.ok(done, `the passenger flight never arrived (delay ${delay})`);
    assert.ok(arrivals.every((n) => n >= 2), `someone was kept waiting: ${arrivals} (delay ${delay})`);
  }
});

test('the runway serves in the order asked, leaves its gap, and lets an emergency in first', () => {
  const runway = new Runway();
  const [a, b, c, urgent] = [{}, {}, {}, {}];
  runway.gap = 5;
  assert.ok(runway.claim(a));
  assert.ok(!runway.claim(b) && !runway.claim(c));
  runway.release(a);
  assert.ok(!runway.claim(b), 'the gap is not over');
  runway.update(5);
  assert.ok(!runway.claim(c), 'c asked after b');
  assert.ok(runway.claim(b));
  assert.ok(!runway.claim(urgent, true));
  runway.release(b);
  assert.ok(runway.claim(urgent, true));
});

test('the board gives the leaving time at the stand and the due time once away', () => {
  assert.equal(clockAfter(10, 25), '11:00');
  assert.equal(clockAfter(23.5, 25), '00:30');
  const tour = new AirportOps();
  let state = tour.update(0.1);
  const at = () => listing({ code: 'KA 204', to: 'Coast tour', gate: 'B', state, untilPushback: tour.untilPushback, untilParked: tour.untilParked }, 10);
  assert.equal(at().status, 'ARRIVED');
  assert.equal(at().time, clockAfter(10, 39.9));
  while (state.phase !== 'away') state = tour.update(0.1);
  const due = tour.untilParked;
  assert.equal(at().status, 'EN ROUTE');
  let actual = 0;
  while (state.atGate === null) { state = tour.update(0.1); actual += 0.1; }
  assert.ok(Math.abs(actual - due) < due * 0.25, `due in ${due.toFixed(0)} s, parked after ${actual.toFixed(0)} s`);
});
