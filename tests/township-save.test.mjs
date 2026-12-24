import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager } from '../src/game/save/SaveManager.ts';
import { GameState } from '../src/game/core/GameState.ts';
import { EventBus } from '../src/game/core/EventBus.ts';
import { TOWN_ORDERS, TOWN_PLOTS, TOWN_RECIPES, TownshipManager } from '../src/game/economy/TownshipManager.ts';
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
  save.update({ currency: 9999, inventory: { ...save.data.inventory, planks: 99 } });
  const bus = new EventBus();
  const town = new TownshipManager(new GameState(save, bus), save, bus);
  const snapshot = () => JSON.stringify([save.data.currency, save.data.reputation, save.data.inventory, save.data.plots, save.data.completedOrders]);
  return { save, town, snapshot };
}

const order = TOWN_ORDERS[0];
const buildable = () => TOWN_PLOTS.find((p) => p.id === order.requiredPlotId);

test('a failed save while building changes nothing', () => {
  const { town, snapshot } = setup();
  const before = snapshot();
  localStorage.full = true;
  assert.equal(town.buildOnPlot(buildable().id, order.requiredBuildingId).ok, false);
  assert.equal(snapshot(), before);
});

test('a failed save while completing an order pays nothing and can be retried once', () => {
  const { save, town, snapshot } = setup();
  assert.equal(town.buildOnPlot(buildable().id, order.requiredBuildingId).ok, true);
  const before = snapshot();
  localStorage.full = true;
  assert.equal(town.completeOrder(order.id).ok, false);
  assert.equal(snapshot(), before);

  localStorage.full = false;
  const coins = save.data.currency;
  assert.equal(town.completeOrder(order.id).ok, true);
  assert.equal(town.completeOrder(order.id).ok, false);
  assert.equal(save.data.currency, coins + order.coinReward);
  assert.ok(TOWN_RECIPES[order.requiredBuildingId]);
});


test('production ready queue survives reload and collection is persisted atomically', () => {
  const save = new SaveManager();
  const bus = new EventBus();
  const state = new GameState(save, bus);
  const economy = new EconomyManager(state, bus);

  economy.update(12);
  const queued = economy.getReadyCount('bld_eng_hq');
  assert.equal(queued, 2);

  const reloadedSave = new SaveManager();
  const reloadedState = new GameState(reloadedSave, new EventBus());
  const reloadedEconomy = new EconomyManager(reloadedState, new EventBus());
  assert.equal(reloadedEconomy.getReadyCount('bld_eng_hq'), queued);

  assert.equal(reloadedEconomy.collect('bld_eng_hq'), queued);
  const afterCollect = new SaveManager();
  const afterCollectEconomy = new EconomyManager(new GameState(afterCollect, new EventBus()), new EventBus());
  assert.equal(afterCollectEconomy.getReadyCount('bld_eng_hq'), 0);
  assert.equal(afterCollect.data.inventory.electronics, save.data.inventory.electronics + queued);
  assert.equal(afterCollect.data.currency, save.data.currency + queued * 15);
});
