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
const { DeliveryManager } = await import('../src/game/economy/DeliveryManager.ts');
const { CARGO_RUNS } = await import('../src/data/deliveryRuns.ts');

beforeEach(() => stored.clear());
const bus = { emit() {} };
const taken = { freight: { arrivals: 0, waiting: false } };

test('a delivered load is still gone after a reload', () => {
  const deliveries = new DeliveryManager(new SaveManager(), bus);
  const run = CARGO_RUNS[0];
  assert.equal(deliveries.start(run.id, taken).ok, true);
  assert.equal(deliveries.arrive(run.x, run.z, 0), true);
  assert.deepEqual(new SaveManager().data.freight, taken.freight);
});

test('a load that could not be taken stays at the desk', () => {
  const save = new SaveManager();
  const deliveries = new DeliveryManager(save, bus);
  deliveries.start(CARGO_RUNS[0].id);
  assert.equal(deliveries.start(CARGO_RUNS[1].id, taken).ok, false);
  assert.equal(save.data.freight, undefined);
});

test('an older save carrying air freight cannot take that load again', () => {
  stored.set('kairo_save_v1', JSON.stringify({ version: 6, delivery: CARGO_RUNS[1].id }));
  assert.deepEqual(new SaveManager().data.freight, { arrivals: 1, waiting: false });
});

test('a missing or damaged desk record is left out', () => {
  for (const freight of [undefined, { arrivals: -1, waiting: false }, { arrivals: 1.5, waiting: true }, { arrivals: 2 }]) {
    stored.set('kairo_save_v1', JSON.stringify({ version: 6, freight }));
    assert.equal(new SaveManager().data.freight, undefined);
  }
});
