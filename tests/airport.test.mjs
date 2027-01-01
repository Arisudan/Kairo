import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group } from 'three';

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
const { AirportOps } = await import('../src/game/transport/AirportOps.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { isOnLand } = await import('../src/game/world/land.ts');
const { islandAt } = await import('../src/game/map/mapModel.ts');
const plan = await import('../src/data/airportPlan.ts');

/** Flies one full round, calling `each` for every step. */
function round(each, person) {
  const ops = new AirportOps();
  const phases = ['gate'];
  for (let t = 0; t < 900; t += 0.05) {
    const state = ops.update(0.05, person);
    if (phases.at(-1) !== state.phase) phases.push(state.phase);
    each?.(state, t);
    if (phases.length > 3 && state.phase === 'gate' && phases.at(-2) === 'taxi-in') return { phases, seconds: t };
  }
  return { phases, seconds: Infinity };
}

test('the runway is 1400 m and the airfield is all on land, on the mainland', () => {
  assert.equal(plan.RUNWAY.maxX - plan.RUNWAY.minX, 1400);
  for (const a of [plan.RUNWAY, plan.TAXIWAY, plan.APRON, ...plan.CONNECTORS]) {
    for (const x of [a.minX, a.maxX]) for (const z of [a.minZ, a.maxZ]) {
      assert.ok(isOnLand(x, z), `${x},${z} is in the sea`);
      assert.equal(islandAt(x, z), 'main_city');
    }
  }
});

test('the flight goes round: gate, pushback, taxi, take-off, away, landing and back', () => {
  const { phases, seconds } = round();
  assert.deepEqual(phases, ['gate', 'pushback', 'taxi-out', 'gate', 'takeoff', 'away', 'landing', 'taxi-in', 'gate']);
  assert.ok(seconds > 120 && seconds < 420, `${seconds} s`);
});

test('on the ground it stays on paving, clear of buildings and parked aircraft, without jumping', () => {
  // The runway has 5 m of asphalt along each side, where an arriving airliner's outer wheels run.
  const paved = [{ ...plan.RUNWAY, minZ: plan.RUNWAY.minZ - 5, maxZ: plan.RUNWAY.maxZ + 5 }, plan.TAXIWAY, plan.APRON, ...plan.CONNECTORS];
  const { solids } = buildDistricts(new Group());
  let last;
  round((s) => {
    if (s.visible && last?.visible) assert.ok(Math.hypot(s.x - last.x, s.z - last.z) < 5, `jumped to ${s.x},${s.z} in ${s.phase}`);
    last = s;
    if (!s.visible || s.y > 0.01) return;
    assert.ok(paved.some((a) => s.x >= a.minX && s.x <= a.maxX && s.z >= a.minZ && s.z <= a.maxZ), `off the paving at ${s.x},${s.z}`);
    // Fuselage, then wing tips.
    for (const [forward, side] of [[16, 0], [-16, 0], [-3, 15], [-3, -15]]) {
      const x = s.x + Math.sin(s.yaw) * forward + Math.cos(s.yaw) * side;
      const z = s.z + Math.cos(s.yaw) * forward - Math.sin(s.yaw) * side;
      const hit = solids.find((o) => x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ && o.height > 1.5);
      assert.ok(!hit, `${s.phase}: hits ${hit?.name} at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  });
});

test('it leaves and returns in the right attitude', () => {
  let top = 0;
  round((s) => {
    top = Math.max(top, s.y);
    if (s.phase === 'takeoff' && s.y > 20) assert.ok(s.pitch > 0.05 && !s.gearDown);
    if (s.phase === 'gate' && s.z > -702) assert.ok(Math.abs(Math.sin(s.yaw)) < 0.05 && Math.cos(s.yaw) > 0, 'nose to the terminal');
  });
  assert.ok(top > 60);
});

test('it waits for someone standing in its way', () => {
  const person = { x: 100, z: -792 };
  let held = 0;
  let nearest = Infinity;
  round((s) => {
    if (s.held) held++;
    if (s.y < 1 && s.visible) nearest = Math.min(nearest, Math.hypot(s.x - person.x, s.z - person.z));
  }, person);
  assert.ok(held > 100);
  assert.ok(nearest > 20, `came within ${nearest} m`);
});
