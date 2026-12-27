import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const stored = new Map();
globalThis.localStorage = {
  getItem: (k) => stored.get(k) ?? null,
  setItem: (k, v) => stored.set(k, String(v)),
  removeItem: (k) => stored.delete(k),
};
const { SaveManager } = await import('../src/game/save/SaveManager.ts');
const { BONUS, PAY, RampDuty } = await import('../src/game/economy/RampDuty.ts');
const { walkerAt, WALKERS } = await import('../src/game/transport/Turnaround.ts');
const { FLIGHT_LEGS } = await import('../src/game/transport/AirportOps.ts');
const { STANDS, STAND_Z, TERMINAL } = await import('../src/data/airportPlan.ts');
const { airportZone } = await import('../src/game/transport/airside.ts');

beforeEach(() => stored.clear());
const bus = { emit() {} };
const stand = (atGate) => [{ code: 'KA 204', gate: 'B', x: STANDS[1], state: { atGate, held: false } }];

test('each ramp job pays once, all three bring the bonus, and the next aircraft starts afresh', () => {
  const save = new SaveManager();
  const ramp = new RampDuty(save, bus);
  const start = save.data.currency;
  const spot = { x: STANDS[1], z: STAND_Z };
  assert.deepEqual(ramp.open(stand(1), spot), [], 'nothing before signing on');
  ramp.toggle();
  ramp.update(stand(1));
  const jobs = ramp.open(stand(1), spot);
  assert.equal(jobs.length, 3);
  for (const job of jobs) {
    assert.equal(airportZone(job.x, job.z), 'apron', `${job.job} is not on the apron`);
    assert.ok(ramp.work(stand(5), job));
    assert.ok(!ramp.work(stand(5), job), `${job.job} paid twice`);
  }
  assert.equal(new SaveManager().data.currency, start + 3 * PAY + BONUS);
  ramp.update(stand(null));
  ramp.update(stand(1));
  assert.equal(ramp.open(stand(1), spot).length, 3);
  ramp.toggle();
  assert.deepEqual(ramp.open(stand(1), spot), []);
});

test('passengers leave the aircraft before the next board, and are all aboard by pushback', () => {
  const at = { x: STANDS[1], z: STAND_Z };
  const dwell = FLIGHT_LEGS.find((leg) => leg.phase === 'gate').seconds;
  const out = (s) => Array.from({ length: WALKERS }, (_, i) => walkerAt(i, at, s)).filter(Boolean);
  assert.equal(out(0).length, 0);
  assert.ok(out(12).length > 0);
  assert.equal(out(20.5).length, 0, 'the last one off is still out when boarding starts');
  assert.ok(out(26).length > 0);
  assert.equal(out(dwell - 4).length, 0);
  assert.equal(walkerAt(0, at, null), null);
  // The end stand's walkers reach the terminal within its walls.
  const end = walkerAt(0, { x: STANDS[0], z: STAND_Z }, 12.9);
  assert.ok(!end || end.x >= TERMINAL.minX || end.z < TERMINAL.minZ - 1);
});
