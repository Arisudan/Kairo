import test from 'node:test';
import assert from 'node:assert/strict';
import { KALLARA_ITEM_REGISTRY } from '../src/game/kallara/inventory/KallaraItemRegistry.ts';
import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';

test('item registry contains all 4 required categories', () => {
  const cats = new Set(Object.values(KALLARA_ITEM_REGISTRY).map((d) => d.category));
  assert.deepEqual([...cats].sort(), ['expedition', 'natural', 'special', 'survival']);
});

test('inventory enforces stack limits and carrying capacity', () => {
  const inv = new KallaraInventorySystem({}, 10.0);
  assert.equal(inv.addItem('log', 2), true); // 7.0 kg
  assert.equal(inv.getTotalWeight(), 7.0);
  assert.equal(inv.addItem('log', 1), false); // Would exceed 10.0 kg
  assert.equal(inv.removeItem('log', 1), true);
  assert.equal(inv.getCount('log'), 1);
});

test('inventory serializes and restores cleanly', () => {
  const inv = new KallaraInventorySystem();
  inv.addItem('cooked_meat', 2);
  inv.addItem('bandage', 3);
  const record = inv.toRecord();

  const restored = new KallaraInventorySystem(record);
  assert.equal(restored.getCount('cooked_meat'), 2);
  assert.equal(restored.getCount('bandage'), 3);
});
