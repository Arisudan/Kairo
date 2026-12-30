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
const { FreightDuty, PORT_PAY, PORT_REPUTATION, PORT_TASKS } = await import('../src/game/economy/FreightDuty.ts');
const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { GOODS_TRAINS } = await import('../src/data/railPlan.ts');
const { CARGO_LAND, GOODS_Z, PORT_POST, PORT_SPOTS } = await import('../src/data/portPlan.ts');

beforeEach(() => {
  stored.clear();
  full = false;
});
const bus = { emit() {} };

/** A fresh game: goods-1 stands at the quay and goods-0 at the yard. */
function start() {
  const save = new SaveManager();
  const sim = new RailSim(GOODS_TRAINS);
  const duty = new FreightDuty(save, bus, sim);
  const train = (id) => sim.trains.find((t) => t.plan.id === id);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.1) {
      sim.step(0.1, {});
      duty.update();
    }
  };
  /** Runs until the train comes in to the quay afresh. */
  const arrival = (id) => {
    let away = false;
    for (let t = 0; t < 600; t += 0.1) {
      run(0.1);
      const here = train(id).stop === 1 && train(id).phase !== 'running';
      if (!here) away = true;
      else if (away) return;
    }
    assert.fail(`${id} never came back`);
  };
  duty.update();
  return { save, sim, duty, train, run, arrival };
}

const clear = (duty) => {
  for (const task of PORT_TASKS) assert.ok(duty.work(PORT_SPOTS[task]), task);
};

test('the tasks are done in order and the shipment pays once', () => {
  const { save, duty, run } = start();
  const { currency, reputation } = save.data;
  assert.equal(duty.work(PORT_SPOTS.manifest), false, 'no work before signing on');
  assert.ok(duty.work(PORT_POST), 'sign on');
  assert.equal(duty.current().train.plan.id, 'goods-1');
  assert.equal(duty.work(PORT_SPOTS.tally), false, 'out of order');
  assert.equal(duty.work(PORT_SPOTS.clearance), false, 'out of order');
  assert.ok(duty.work(PORT_SPOTS.manifest));
  assert.equal(duty.work(PORT_SPOTS.manifest), false, 'same task twice');
  assert.equal(save.data.currency, currency, 'nothing before the last task');
  assert.ok(duty.work(PORT_SPOTS.tally));
  assert.ok(duty.work(PORT_SPOTS.clearance));
  assert.equal(duty.work(PORT_SPOTS.clearance), false);
  run(1);
  assert.equal(save.data.currency, currency + PORT_PAY);
  assert.equal(save.data.reputation, reputation + PORT_REPUTATION);
});

test('neither signing on again nor reloading pays a shipment twice', () => {
  const first = start();
  first.duty.toggle();
  clear(first.duty);
  const paid = first.save.data.currency;
  first.duty.toggle();
  first.duty.toggle();
  assert.equal(first.duty.current(), null);
  const second = start();
  second.duty.toggle();
  assert.equal(second.duty.current(), null);
  clearNothing(second.duty);
  assert.equal(second.save.data.currency, paid);
});

const clearNothing = (duty) => {
  for (const task of PORT_TASKS) assert.equal(duty.work(PORT_SPOTS[task]), false, task);
};

test('half a shipment is kept over a reload', () => {
  const first = start();
  first.duty.toggle();
  first.duty.work(PORT_SPOTS.manifest);
  const second = start();
  second.duty.toggle();
  assert.equal(second.duty.current().task, 'tally');
});

test('the train waits for a player on shift, leaves when cleared, and its next call pays again', () => {
  const { save, duty, train, run, arrival } = start();
  duty.toggle();
  run(45); // longer than its 34 second call
  assert.equal(train('goods-1').stop, 1);
  assert.notEqual(train('goods-1').phase, 'running', 'left while the player was still working');
  const before = save.data.currency;
  clear(duty);
  run(10);
  assert.equal(train('goods-1').phase, 'running', 'still at the quay after clearance');
  arrival('goods-1');
  assert.equal(save.data.portDuty?.['goods-1'], undefined);
  duty.toggle();
  duty.toggle();
  while (duty.current().train.plan.id !== 'goods-1') clear(duty);
  const mid = save.data.currency;
  clear(duty);
  assert.equal(save.data.currency, mid + PORT_PAY);
  assert.ok(mid >= before + PORT_PAY);
});

test('off shift the trains run to the timetable', () => {
  const { train, run } = start();
  run(60);
  assert.equal(train('goods-1').stop, 0);
});

test('a save that fails changes nothing', () => {
  const { save, duty } = start();
  duty.toggle();
  duty.work(PORT_SPOTS.manifest);
  duty.work(PORT_SPOTS.tally);
  const { currency } = save.data;
  full = true;
  duty.work(PORT_SPOTS.clearance);
  assert.equal(save.data.currency, currency);
  assert.equal(duty.current().task, 'clearance');
});

test('a saved shipment is read back in order only, and old saves still load', () => {
  stored.set('kairo_save_v1', JSON.stringify({ version: 6, portDuty: { 'goods-0': ['clearance', 'manifest'], 'goods-9': ['manifest'] } }));
  assert.deepEqual(new SaveManager().data.portDuty, { 'goods-0': ['manifest'] });
  stored.set('kairo_save_v1', JSON.stringify({ version: 6 }));
  assert.equal(new SaveManager().data.portDuty, undefined);
});

test('the spots are on port land, clear of the track, the cranes and the sheds', async () => {
  const { Group } = await import('three');
  const { buildDistricts } = await import('../src/game/world/Districts.ts');
  const { PortOps } = await import('../src/game/transport/PortOps.ts');
  const solids = [...buildDistricts(new Group()).solids, ...new PortOps([436.5, 449.5, 462.5]).solids];
  for (const p of [PORT_POST, ...Object.values(PORT_SPOTS)]) {
    assert.ok(p.x > CARGO_LAND.minX && p.x < CARGO_LAND.maxX && p.z > CARGO_LAND.minZ && p.z < CARGO_LAND.maxZ);
    for (const z of GOODS_Z) assert.ok(Math.abs(p.z - z) > 6, 'on the track');
    for (const s of solids) assert.ok(!(p.x > s.minX - 1 && p.x < s.maxX + 1 && p.z > s.minZ - 1 && p.z < s.maxZ + 1), `${p.x},${p.z} in ${s.name}`);
  }
});
