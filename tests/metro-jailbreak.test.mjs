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
const { BREAK_IN_SECONDS, BreakIn, CLEAR_SECONDS, FINE_PER_STAR, POLICE_NEAR, Wanted, arrested, chasersFor, offenceOf } = await import('../src/game/transport/metro/jailbreak.ts');
const { CabDrive } = await import('../src/game/transport/CabDrive.ts');
const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { RAIL_PLANS } = await import('../src/data/railPlan.ts');
const { Group, Vector3 } = await import('three');
const { Pursuit } = await import('../src/game/traffic/Pursuit.ts');

const run = (seconds, step, fn) => {
  for (let t = 0; t < seconds - 1e-9; t += step) fn(step);
};

test('wanted stars: one per kind of offence, up to five, repeats add nothing', () => {
  const wanted = new Wanted();
  assert.equal(wanted.stars, 0);
  assert.equal(wanted.commit('break-in'), true);
  assert.equal(wanted.commit('break-in'), false, 'a repeat of the same offence is not another star');
  assert.equal(wanted.stars, 1);
  for (const offence of ['signal', 'overspeed', 'station-run', 'off-line']) wanted.commit(offence);
  assert.equal(wanted.stars, 5);
  assert.equal(wanted.has('signal'), true);
});

test('wanted stars: fault text maps to offence kinds, other faults map to none', () => {
  assert.equal(offenceOf('Signal passed at danger.'), 'signal');
  assert.equal(offenceOf('Started against a red signal.'), 'signal');
  assert.equal(offenceOf('Warning not acknowledged.'), 'signal');
  assert.equal(offenceOf('Overspeed.'), 'overspeed');
  assert.equal(offenceOf('Ran through Central District.'), 'station-run');
  assert.equal(offenceOf('Hit the buffers.'), 'off-line');
  assert.equal(offenceOf('12 m short of the mark.'), null);
});

test('wanted stars: decay one star per clear half minute while driving', () => {
  const wanted = new Wanted();
  for (const offence of ['break-in', 'signal', 'overspeed']) wanted.commit(offence);
  // Just short of the first decay.
  run(CLEAR_SECONDS - 0.5, 0.5, (dt) => wanted.tick(dt, true, Infinity));
  assert.equal(wanted.stars, 3);
  assert.equal(wanted.tick(0.5, true, Infinity), 'break-in', 'the first offence committed is the first forgiven');
  assert.equal(wanted.stars, 2);
  // The next star needs another full CLEAR_SECONDS, not the time already spent.
  run(CLEAR_SECONDS - 0.5, 0.5, (dt) => wanted.tick(dt, true, Infinity));
  assert.equal(wanted.stars, 2);
  wanted.tick(0.5, true, Infinity);
  assert.equal(wanted.stars, 1);
  run(CLEAR_SECONDS, 0.5, (dt) => wanted.tick(dt, true, Infinity));
  assert.equal(wanted.stars, 0);
});

test('wanted stars: a police car within the range, or not driving, starts the count again', () => {
  const wanted = new Wanted();
  wanted.commit('break-in');
  run(CLEAR_SECONDS - 5, 1, (dt) => wanted.tick(dt, true, Infinity));
  wanted.tick(1, true, POLICE_NEAR);
  assert.equal(wanted.stars, 1, 'a police car at the edge of the range is still near');
  run(CLEAR_SECONDS - 1, 1, (dt) => wanted.tick(dt, true, POLICE_NEAR + 1));
  assert.equal(wanted.stars, 1, 'the count started over when the car came near');
  run(CLEAR_SECONDS, 1, (dt) => wanted.tick(dt, false, Infinity));
  assert.equal(wanted.stars, 1, 'standing still does not shed a star');
  run(CLEAR_SECONDS, 1, (dt) => wanted.tick(dt, true, Infinity));
  assert.equal(wanted.stars, 0);
});

test('arrest: the fine is per star and the stars clear', () => {
  const wanted = new Wanted();
  wanted.commit('break-in');
  wanted.commit('signal');
  assert.equal(wanted.arrest(), 2 * FINE_PER_STAR);
  assert.equal(wanted.stars, 0);
  assert.equal(wanted.has('break-in'), false);
  assert.equal(wanted.arrest(), 0, 'with no stars there is no fine');
});

test('arrest: a police car within a few metres of a slow train takes the driver', () => {
  assert.equal(arrested(3, 0), true);
  assert.equal(arrested(3, 1.5), true);
  assert.equal(arrested(3, 20), false, 'a fast train outruns it');
  assert.equal(arrested(12, 0), false, 'too far off');
  assert.equal(arrested(Infinity, 0), false, 'no police');
});

test('hold E: a break-in opens after three seconds of holding, not before', () => {
  assert.equal(BREAK_IN_SECONDS, 3);
  const hold = new BreakIn();
  let state = 'idle';
  run(2.9, 0.1, (dt) => { state = hold.update(dt, true); });
  assert.equal(state, 'holding');
  assert.ok(hold.progress > 0.9 && hold.progress < 1);
  state = hold.update(0.2, true);
  assert.equal(state, 'open');
  assert.equal(hold.progress, 0, 'the hold starts again once it has opened');
});

test('hold E: letting go part way starts the count from nothing', () => {
  const hold = new BreakIn();
  hold.update(2, true);
  assert.equal(hold.update(0.1, false), 'idle');
  assert.equal(hold.progress, 0);
  assert.equal(hold.update(2.5, true), 'holding', 'two and a half more seconds is not enough from scratch');
  assert.equal(hold.update(0.6, true), 'open');
});

test('cab faults: the new faults are handed over once, then cleared', () => {
  const sim = new RailSim(RAIL_PLANS);
  const drive = new CabDrive(sim, sim.trains[0], true);
  drive.fault('Overspeed.');
  drive.fault('Overspeed.');
  assert.deepEqual(drive.takeFaults(), ['Overspeed.', 'Overspeed.']);
  assert.deepEqual(drive.takeFaults(), []);
});

/** A lane of waypoints in a line, as the traffic's lanes are, with the speed a lane carries. */
const lane = (points) => ({ waypoints: points.map(([x, z]) => new Vector3(x, 0, z)), speed: 8 });

test('chasers: police cars spawn on the road nearest the train, one for each star', () => {
  const north = lane([[0, 0], [0, 50], [0, 100]]);
  const east = lane([[200, 0], [250, 0]]);
  const traffic = { cars: [{ lane: north }, { lane: east }], group: new Group() };
  const phys = { syncKinematicVehicle() {} };
  const pursuit = new Pursuit(traffic, phys);
  assert.equal(chasersFor(3), 3);
  pursuit.sync(chasersFor(3), 2, 60);
  assert.equal(pursuit.count, 3);
  assert.equal(traffic.cars.filter((c) => c.kind === 'police').length, 3, 'the chasers are in the traffic');
  for (const car of pursuit.out) {
    assert.equal(car.lane, north, 'the nearest road to the train is the north lane');
    assert.ok(north.waypoints.some((p) => p.x === car.position.x && p.z === car.position.z), 'put on a waypoint of the road');
  }
  assert.ok(pursuit.nearest(2, 60) < 15, 'the nearest chaser is at the train');
});

test('chasers: stars falling retire the chasers from the traffic, and none spawn with no road', () => {
  const traffic = { cars: [{ lane: lane([[0, 0], [0, 10]]) }], group: new Group() };
  const pursuit = new Pursuit(traffic, { syncKinematicVehicle() {} });
  pursuit.sync(2, 0, 0);
  assert.equal(traffic.cars.length, 3);
  pursuit.sync(0, 0, 0);
  assert.equal(pursuit.count, 0);
  assert.equal(traffic.cars.length, 1, 'only the traffic car is left');
  const empty = new Pursuit({ cars: [], group: new Group() }, { syncKinematicVehicle() {} });
  empty.sync(2, 0, 0);
  assert.equal(empty.count, 0, 'no road, no chaser');
});
