import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CROSSING, fouls, HOME_SIGNAL, PLATFORM_STOP, TRAIN_LENGTH, RailOps } from '../src/game/transport/RailOps.ts';

/** Runs the line for `seconds`, calling `see` with each state. */
function run(ops, seconds, input, see) {
  let state;
  for (let t = 0; t < seconds; t += 0.05) {
    state = ops.update(0.05, typeof input === 'function' ? input(state) : input);
    see?.(state, t);
  }
  return state;
}

test('the train leaves, comes round and stops at the platform with its doors open', () => {
  const seen = [];
  run(new RailOps(), 200, {}, (s) => { if (seen.at(-1) !== s.phase) seen.push(s.phase); });
  assert.deepEqual(seen.slice(0, 7), ['dwell', 'closing', 'departing', 'away', 'approaching', 'opening', 'dwell']);
});

test('the doors are only ever open while the train stands at the platform', () => {
  run(new RailOps(), 300, {}, (s) => {
    if (s.doors > 0) assert.ok(s.speed === 0 && s.front === PLATFORM_STOP, `doors ${s.doors} in ${s.phase}`);
  });
});

test('the barriers are down whenever the train is on the crossing', () => {
  run(new RailOps(), 300, {}, (s) => {
    const onIt = s.phase === 'approaching' && s.front > CROSSING.minX && s.front - TRAIN_LENGTH < CROSSING.maxX;
    if (onIt) assert.equal(s.barrier, 1, `raised with the train at ${s.front.toFixed(1)}`);
  });
});

test('a vehicle on the crossing holds the train at the home signal until it has gone', () => {
  const ops = new RailOps();
  const state = run(ops, 200, { crossingBusy: true });
  assert.equal(state.phase, 'approaching');
  assert.ok(Math.abs(state.front - HOME_SIGNAL) < 1 && state.speed < 0.5, `front ${state.front}`);
  assert.ok(!state.homeGreen);
  assert.equal(run(ops, 30, {}).front, PLATFORM_STOP);
});

test('the train stops short of someone on the line', () => {
  const ops = new RailOps();
  run(ops, 200, { personX: 90 }, (s) => assert.ok(s.front < 90, `ran over them at ${s.front.toFixed(1)}`));
  const state = ops.update(0.05, { personX: 90 });
  assert.equal(state.phase, 'departing');
  assert.ok(state.held && state.speed < 0.1);
});

test('the arrival time counts down to the train standing there', () => {
  const ops = new RailOps();
  let due = null;
  run(ops, 200, {}, (s, t) => {
    if (s.phase === 'away' && due === null) due = t + s.eta;
    if (due !== null && due !== Infinity && s.phase === 'opening') { assert.ok(Math.abs(t - due) < 6, `out by ${(t - due).toFixed(1)} s`); due = Infinity; }
  });
  assert.equal(due, Infinity);
});

test('a passenger is carried round and back to the platform without a long wait', () => {
  const ops = new RailOps();
  ops.hurry();
  const seen = [];
  let took = 0;
  for (; took < 120; took += 0.05) {
    const s = ops.update(0.05, { express: true });
    if (seen.at(-1) !== s.phase) seen.push(s.phase);
    if (seen.includes('departing') && s.phase === 'dwell') break;
  }
  assert.ok(took < 60, `the round took ${took.toFixed(0)} s`);
});

test('road traffic never meets the train on the level crossing', async () => {
  const { registerHooks } = await import('node:module');
  registerHooks({
    resolve: (spec, context, next) => {
      try { return next(spec, context); } catch (error) {
        if (spec.startsWith('.')) return next(`${spec}.ts`, context);
        throw error;
      }
    },
  });
  const { TrafficManager, VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');
  const { Vector3 } = await import('three');
  const phys = { syncKinematicVehicle() {} };
  const traffic = new TrafficManager();
  traffic.init(phys);
  const rail = new RailOps();
  const far = new Vector3(900, 0, 900);
  let trains = 0;
  let crossed = 0;
  let longestHold = 0;
  let hold = 0;
  let last = '';
  for (let t = 0; t < 1200; t += 0.05) {
    const onIt = traffic.cars.filter((c) => fouls(c.position.x, c.position.z, VEHICLES[c.kind].halfExtents[2]));
    const s = rail.update(0.05, { crossingBusy: onIt.length > 0 });
    traffic.crossingClosed = s.crossingClosed;
    traffic.update(0.05, phys, far);
    if (s.phase === 'approaching' && last !== 'approaching') trains++;
    last = s.phase;
    hold = s.phase === 'approaching' && s.speed < 0.1 ? hold + 0.05 : 0;
    longestHold = Math.max(longestHold, hold);
    crossed += onIt.length;
    const trainThere = s.phase === 'approaching' && s.front > CROSSING.minX && s.front - TRAIN_LENGTH < CROSSING.maxX;
    if (!trainThere) continue;
    for (const c of traffic.cars) {
      const half = VEHICLES[c.kind].halfExtents[2];
      assert.ok(!(c.position.x > CROSSING.minX && c.position.x < CROSSING.maxX && Math.abs(c.position.z + 112) < 1.4 + half),
        `${c.id} on the line at ${t.toFixed(0)} s`);
    }
  }
  assert.ok(trains >= 6 && crossed > 0, `${trains} trains, ${crossed} car steps on the crossing`);
  assert.ok(longestHold < 20, `a train was held ${longestHold.toFixed(0)} s`);
});
