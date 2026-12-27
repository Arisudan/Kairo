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
let full = false;
globalThis.localStorage = {
  getItem: (k) => stored.get(k) ?? null,
  setItem: (k, v) => {
    if (full) throw new Error('quota');
    stored.set(k, String(v));
  },
  removeItem: (k) => stored.delete(k),
};
const { SaveManager } = await import('../src/game/save/SaveManager.ts');
const { BONUS, PAY, RampDuty } = await import('../src/game/economy/RampDuty.ts');
const { walkerAt, WALKERS } = await import('../src/game/transport/Turnaround.ts');
const { FLIGHT_LEGS } = await import('../src/game/transport/AirportOps.ts');
const { STANDS, STAND_Z, TERMINAL } = await import('../src/data/airportPlan.ts');
const { airportZone } = await import('../src/game/transport/airside.ts');

beforeEach(() => {
  stored.clear();
  full = false;
});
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

/** Every job at gate B, done. */
function workAll(ramp) {
  for (const job of ramp.open(stand(1), { x: STANDS[1], z: STAND_Z })) assert.ok(ramp.work(stand(1), job));
}

test('signing off and on again does not offer a paid turnaround twice', () => {
  const save = new SaveManager();
  const ramp = new RampDuty(save, bus);
  ramp.toggle();
  ramp.update(stand(1));
  workAll(ramp);
  const paid = save.data.currency;
  ramp.toggle();
  ramp.toggle();
  ramp.update(stand(2));
  assert.deepEqual(ramp.open(stand(2), { x: STANDS[1], z: STAND_Z }), []);
  assert.equal(save.data.currency, paid);
});

test('a reload does not offer a paid job twice, and keeps the unpaid ones and the bonus', () => {
  const at = { x: STANDS[1], z: STAND_Z };
  let ramp = new RampDuty(new SaveManager(), bus);
  ramp.toggle();
  const [first] = ramp.open(stand(1), at);
  const start = new SaveManager().data.currency;
  assert.ok(ramp.work(stand(1), first));
  ramp = new RampDuty(new SaveManager(), bus);
  ramp.toggle();
  ramp.update(stand(null)); // no flight state yet counts for nothing
  ramp = new RampDuty(new SaveManager(), bus);
  ramp.toggle();
  ramp.update(stand(0));
  assert.equal(ramp.open(stand(0), at).length, 2);
  assert.ok(!ramp.work(stand(0), first));
  workAll(ramp);
  assert.equal(new SaveManager().data.currency, start + 3 * PAY + BONUS);
  ramp = new RampDuty(new SaveManager(), bus);
  ramp.toggle();
  ramp.update(stand(0));
  assert.deepEqual(ramp.open(stand(0), at), []);
});

test('the next flight at a gate pays once, even if it came in while off shift', () => {
  const save = new SaveManager();
  const ramp = new RampDuty(save, bus);
  const start = save.data.currency;
  ramp.toggle();
  ramp.update(stand(1));
  workAll(ramp);
  ramp.toggle();
  ramp.update(stand(null));
  ramp.update(stand(0));
  assert.equal(new SaveManager().data.ramp, undefined);
  ramp.toggle();
  ramp.update(stand(1));
  workAll(ramp);
  assert.deepEqual(ramp.open(stand(1), { x: STANDS[1], z: STAND_Z }), []);
  assert.equal(save.data.currency, start + 2 * (3 * PAY + BONUS));
});

test('a pay that cannot be saved advances neither the coins nor the job', () => {
  const at = { x: STANDS[1], z: STAND_Z };
  const save = new SaveManager();
  const ramp = new RampDuty(save, bus);
  const start = save.data.currency;
  ramp.toggle();
  ramp.update(stand(1));
  const [first] = ramp.open(stand(1), at);
  full = true;
  assert.ok(!ramp.work(stand(1), first));
  assert.equal(save.data.currency, start);
  assert.equal(save.data.ramp, undefined);
  assert.equal(ramp.open(stand(1), at).length, 3);
  full = false;
  assert.ok(ramp.work(stand(1), first));
  assert.equal(new SaveManager().data.currency, start + PAY);
});

test('a part-worked aircraft that leaves does not carry its jobs to the next one', () => {
  for (const worked of [1, 2]) {
    stored.clear();
    const at = { x: STANDS[1], z: STAND_Z };
    const save = new SaveManager();
    const ramp = new RampDuty(save, bus);
    const start = save.data.currency;
    ramp.toggle();
    ramp.update(stand(1));
    for (const job of ramp.open(stand(1), at).slice(0, worked)) assert.ok(ramp.work(stand(1), job));
    ramp.update(stand(null));
    ramp.update(stand(0));
    assert.equal(ramp.open(stand(0), at).length, 3);
    workAll(ramp);
    assert.deepEqual(ramp.open(stand(1), at), []);
    assert.equal(save.data.currency, start + (worked + 3) * PAY + BONUS);
  }
});

test('the new turnaround waits until clearing the last one reaches storage', () => {
  const at = { x: STANDS[1], z: STAND_Z };
  const save = new SaveManager();
  const ramp = new RampDuty(save, bus);
  ramp.toggle();
  ramp.update(stand(1));
  const [first] = ramp.open(stand(1), at);
  assert.ok(ramp.work(stand(1), first));
  const paid = save.data.currency;
  ramp.update(stand(null));
  full = true;
  ramp.update(stand(0));
  assert.deepEqual(ramp.open(stand(0), at), []);
  assert.ok(!ramp.work(stand(0), first));
  assert.equal(save.data.currency, paid);
  assert.deepEqual(save.data.ramp, { B: [first.job] });
  full = false;
  ramp.update(stand(1));
  assert.equal(ramp.open(stand(1), at).length, 3);
  workAll(ramp);
  assert.equal(new SaveManager().data.currency, paid + 3 * PAY + BONUS);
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
