import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager } from '../src/game/save/SaveManager.ts';
import { GameState } from '../src/game/core/GameState.ts';
import { EventBus } from '../src/game/core/EventBus.ts';
import { EconomyManager } from '../src/game/economy/EconomyManager.ts';

class MemoryStorage {
  map = new Map();
  full = false;
  getItem(key) { return this.map.get(key) ?? null; }
  setItem(key, value) {
    if (this.full) throw new Error('QuotaExceededError');
    this.map.set(key, String(value));
  }
  removeItem(key) { this.map.delete(key); }
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

function setup() {
  const save = new SaveManager();
  const bus = new EventBus();
  const economy = new EconomyManager(new GameState(save, bus), bus);
  const snapshot = () => JSON.stringify([save.data.currency, save.data.inventory, save.data.readyQueue, economy.getReadyCount('bld_harbour')]);
  return { save, bus, economy, snapshot };
}

test('a collected queue stays collected after a reload', () => {
  const { economy } = setup();
  assert.equal(economy.collect('bld_harbour'), 1);
  const reloaded = setup();
  assert.equal(reloaded.economy.getReadyCount('bld_harbour'), 0);
  assert.equal(reloaded.economy.getReadyCount('bld_workshop'), 1);
});

test('a failed save while collecting changes nothing, and the retry pays once', () => {
  const { save, economy, snapshot } = setup();
  const before = snapshot();
  const stored = localStorage.getItem('kairo_save_v1');
  localStorage.full = true;
  assert.equal(economy.collect('bld_harbour'), 0);
  assert.equal(snapshot(), before);
  assert.equal(localStorage.getItem('kairo_save_v1'), stored);
  assert.ok(save.lastSaveError);

  localStorage.full = false;
  const { currency } = save.data;
  const { wood } = save.data.inventory;
  assert.equal(economy.collect('bld_harbour'), 1);
  assert.equal(economy.collect('bld_harbour'), 0);
  assert.equal(save.data.currency, currency + 15);
  assert.equal(setup().save.data.inventory.wood, wood + 1);
});

test('production and collection announce the new ready count', () => {
  const { bus, economy } = setup();
  const seen = [];
  bus.on('production:changed', (e) => seen.push([e.buildingId, e.ready]));
  economy.update(11);
  economy.collect('bld_harbour');
  assert.deepEqual(seen.filter(([id]) => id === 'bld_harbour'), [['bld_harbour', 2], ['bld_harbour', 0]]);
});

test('a stored queue is sanitized; a save without one keeps the defaults', () => {
  localStorage.setItem('kairo_save_v1', JSON.stringify({
    currency: 500,
    readyQueue: { bld_harbour: 1e9, bld_workshop: -2, bld_eng_hq: 'x', bld_hacked: 3 },
  }));
  assert.deepEqual(setup().save.data.readyQueue, { bld_workshop: 0, bld_harbour: 99 });
  localStorage.setItem('kairo_save_v1', JSON.stringify({ currency: 500 }));
  const old = setup();
  assert.equal(old.save.data.currency, 500);
  assert.equal(old.economy.getReadyCount('bld_harbour'), 1);
});
