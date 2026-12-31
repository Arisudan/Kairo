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

const { ESCALATORS, FLOOR, PLATFORM, STATIONS } = await import('../src/data/metroPlan.ts');
const { walkwayStep, onWalkway } = await import('../src/game/transport/metro/walkways.ts');

const central = STATIONS[0];
const [climb, drop] = ESCALATORS;

/** Walks one step at a time, `dx` a call, until `done` or the walker is stuck; returns the walker's path. */
function walk(start, dx, done) {
  let p = start;
  const path = [p];
  for (let i = 0; i < 4000 && !done(p); i++) {
    const next = walkwayStep(p, dx, 0, 0.1);
    if (!next) break;
    p = next;
    path.push(p);
  }
  return path;
}
const local = (p) => ({ u: p.x - central.x, v: p.z - central.z });

test('the climb escalator takes a walker from the hall floor up to the platform', () => {
  const start = { x: central.x + climb.foot - 0.4, y: FLOOR, z: central.z + (climb.v0 + climb.v1) / 2 };
  assert.ok(onWalkway(start), 'the foot plate is a walkway');
  const path = walk(start, 0.2, (p) => local(p).u >= climb.top + 0.5);
  const last = path.at(-1);
  assert.ok(local(last).u >= climb.top + 0.5, `stopped at u ${local(last).u.toFixed(2)}, short of the platform`);
  assert.ok(Math.abs(last.y - PLATFORM.top) < 0.05, `arrived at ${last.y.toFixed(2)} m, not the platform ${PLATFORM.top} m`);
  // It rises as it goes: no step climbs more than half a metre.
  for (let i = 1; i < path.length; i++) assert.ok(Math.abs(path[i].y - path[i - 1].y) < 0.5, `a jump of ${(path[i].y - path[i - 1].y).toFixed(2)} m`);
});

test('the drop escalator takes a walker from the platform down to the hall floor', () => {
  const start = { x: central.x + drop.top - 0.6, y: PLATFORM.top, z: central.z + (drop.v0 + drop.v1) / 2 };
  assert.ok(onWalkway(start), 'the platform beside the drop is a walkway');
  const path = walk(start, 0.2, (p) => local(p).u >= drop.foot + 0.5);
  const last = path.at(-1);
  assert.ok(local(last).u >= drop.foot + 0.5, `stopped at u ${local(last).u.toFixed(2)}, short of the hall`);
  assert.ok(Math.abs(last.y - FLOOR) < 0.05, `arrived at ${last.y.toFixed(2)} m, not the hall floor ${FLOOR} m`);
});

test('a walker cannot step off either escalator sideways out of its lane', () => {
  const mid = { x: central.x + (climb.foot + climb.top) / 2, y: FLOOR + 4, z: central.z + (climb.v0 + climb.v1) / 2 };
  assert.ok(onWalkway(mid), 'in the lane, the walker is on the escalator');
  const sideways = walkwayStep(mid, 0, 2.5, 0.1);
  assert.ok(!sideways || sideways.z === mid.z, 'a step out of the lane is refused: the walker stays in it');
});

test('the platform does not run over the drop escalator', () => {
  const over = { x: central.x + 20, y: PLATFORM.top, z: central.z + (drop.v0 + drop.v1) / 2 };
  assert.ok(!onWalkway(over), 'the well is open: a walker on the platform cannot stand over the ramp');
});
