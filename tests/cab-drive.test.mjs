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
const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { CabDrive, NOTCHES, STOP_WINDOW } = await import('../src/game/transport/CabDrive.ts');
const { RAIL_PLANS } = await import('../src/data/railPlan.ts');

function cab(id) {
  const sim = new RailSim(RAIL_PLANS);
  const train = sim.trains.find((t) => t.plan.id === id);
  return { sim, train, drive: new CabDrive(sim, train) };
}
const run = (sim, seconds, see) => {
  for (let t = 0; t < seconds; t += 0.05) {
    sim.step(0.05);
    see?.();
  }
};
const set = (drive, notch) => {
  while (drive.notch < notch) drive.power(1);
  while (drive.notch > notch) drive.power(-1);
};
/** A careful driver: within the limit, braking early enough for the mark and for signals. */
function careful(drive) {
  drive.acknowledge();
  const room = Math.min(drive.distance, drive.signal ?? Infinity);
  const want = Math.min(drive.limit, Math.sqrt(2 * 0.6 * Math.max(0, room - 1)) + (room > 1 ? 0.5 : 0));
  const v = drive.train.speed;
  set(drive, v > want + 1 ? -NOTCHES : v > want ? -2 : v < want - 1 ? 3 : 0);
  if (room < 2) set(drive, -NOTCHES);
}

test('nothing moves with the doors open, and the handle says why', () => {
  const { sim, train, drive } = cab('express');
  const from = train.s;
  drive.power(1); drive.power(1); drive.power(1); drive.power(1); drive.power(1);
  run(sim, 40);
  assert.equal(train.s, from, 'it left by itself');
  assert.ok(drive.doorsOpen);
});

test('a careful run stops at the mark, scores well and can be left there', () => {
  const { sim, train, drive } = cab('express');
  drive.doors();
  run(sim, 3);
  set(drive, 2);
  let leg = null;
  run(sim, 200, () => {
    if (leg) return;
    careful(drive);
    if (train.speed === 0 && !drive.doorsOpen && Math.abs(drive.distance) <= STOP_WINDOW) {
      drive.doors();
      leg = drive.finished();
    }
  });
  assert.ok(leg, `stopped ${drive.distance.toFixed(1)} m from the mark at ${train.speed.toFixed(1)}`);
  assert.deepEqual(leg.faults, []);
  assert.ok(leg.score >= 70, `${leg.score} points`);
  run(sim, 3);
  assert.ok(drive.canLeave);
  drive.leave();
  run(sim, 60);
  assert.equal(train.manual, undefined);
});

test('flat out into a station is stopped by the safety system and by the buffers', () => {
  const { sim, train, drive } = cab('express');
  drive.doors();
  run(sim, 3);
  set(drive, NOTCHES);
  const end = train.plan.stops[1].s;
  run(sim, 120, () => {
    if (!drive.emergency) set(drive, NOTCHES);
    assert.ok(train.s <= end + 10.01);
  });
  drive.brakeHard();
  run(sim, 10);
  assert.equal(train.speed, 0);
});

test('a warning left unanswered puts the brakes on', () => {
  const { sim, train, drive } = cab('express');
  drive.doors();
  run(sim, 3);
  set(drive, 2);
  run(sim, 4);
  // Put a signal ahead by standing another train on the line.
  const other = sim.trains.find((t) => t.plan.id === 'local');
  Object.assign(other, { plan: { ...other.plan, line: train.plan.line }, s: train.s + 110 * train.dir, manual: () => {} });
  run(sim, 6);
  assert.ok(train.speed === 0 || drive.emergency, `${train.speed}`);
  assert.ok(train.s < other.s - 40);
});

test('the West Line: halts in order, curves slowed for, signals that clear only when slow', () => {
  const { sim, train, drive } = cab('west');
  const names = train.plan.stops.map((s) => s.name);
  assert.equal(names.length, 6);
  drive.doors();
  run(sim, 3);
  const reached = [];
  const faults = [];
  let top = 0;
  let red = 0;
  set(drive, 2);
  run(sim, 900, () => {
    if (reached.length === 5) return;
    top = Math.max(top, train.speed);
    if (drive.signal !== null) red++;
    if (drive.doorsOpen) {
      if (drive.canLeave) drive.doors();
      return;
    }
    careful(drive);
    if (train.speed === 0 && Math.abs(drive.distance) <= STOP_WINDOW) {
      const name = drive.target.name;
      drive.doors();
      const leg = drive.finished();
      if (leg) {
        reached.push(name);
        faults.push(...leg.faults);
      }
    }
  });
  assert.deepEqual(reached, names.slice(1), `${faults}`);
  assert.deepEqual(faults, []);
  assert.ok(top > 18, `only reached ${top}`);
  assert.ok(red > 0, 'no signal was ever against it');
});

test('waiting in the cab does not keep the other island train off the line', () => {
  const { sim, drive } = cab('express');
  run(sim, 10, () => drive.signal);
  assert.equal(drive.signal, null);
  assert.ok(sim.clear(sim.trains.find((t) => t.plan.id === 'local')), 'looking at the signal took the line');
  assert.equal(drive.signal, 0);
});

test('a train left between stops runs on to the next one', () => {
  const { sim, train, drive } = cab('express');
  drive.doors();
  run(sim, 10);
  set(drive, 2);
  run(sim, 5);
  const next = train.stop;
  const from = train.s;
  drive.leave();
  assert.equal(train.phase, 'running');
  run(sim, 2);
  assert.notEqual(train.s, from);
  run(sim, 300, () => {
    if (train.phase !== 'running') train.timer = 0;
  });
  assert.equal(train.stop, next);
  assert.equal(train.s, train.plan.stops[next].s);
});
