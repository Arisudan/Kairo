import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager } from '../src/game/save/SaveManager.ts';
import { GameState } from '../src/game/core/GameState.ts';
import { EventBus } from '../src/game/core/EventBus.ts';
import { TOWN_ORDERS, TOWN_PLOTS, TOWN_RECIPES, TownshipManager } from '../src/game/economy/TownshipManager.ts';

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
