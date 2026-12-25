import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager } from '../src/game/save/SaveManager.ts';

class MemoryStorage {
  #map = new Map();
  getItem(key) { return this.#map.has(key) ? this.#map.get(key) : null; }
  setItem(key, value) { this.#map.set(key, String(value)); }
  removeItem(key) { this.#map.delete(key); }
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

test('fresh initialization has no existing save and no migration', () => {
  const manager = new SaveManager();
  assert.equal(manager.hasExistingSave, false);
  assert.equal(manager.migratedFrom, null);
  assert.equal(manager.data.currency, 250);
  assert.equal(manager.data.reputation, 10);
  assert.deepEqual(manager.data.position, [-3.6, 0.16, 6.6]);
});

test('legacy arisudan_world_save_v1 migrates to kairo_save_v1 preserving fields', () => {
  localStorage.setItem('arisudan_world_save_v1', JSON.stringify({
    currency: 777,
    reputation: 42,
    position: [10, 1, -5],
    islandId: 'contributor_island',
    unlockedIslands: ['contributor_island'],
  }));
  const manager = new SaveManager();
  assert.equal(manager.hasExistingSave, true);
  assert.equal(manager.migratedFrom, 'arisudan_world_save_v1');
  assert.equal(manager.data.currency, 777);
  assert.equal(manager.data.reputation, 42);
  assert.deepEqual(manager.data.position, [30, 1, -15]);
  assert.equal(manager.data.islandId, 'contributor_island');
  assert.ok(manager.data.unlockedIslands.includes('contributor_island'));
  assert.ok(manager.data.unlockedIslands.includes('main_city'));
  const written = JSON.parse(localStorage.getItem('kairo_save_v1'));
  assert.equal(written.currency, 777);
  assert.equal(written.reputation, 42);
});

test('malformed JSON falls back to the default save', () => {
  localStorage.setItem('kairo_save_v1', '{not valid json');
  const manager = new SaveManager();
  assert.equal(manager.migratedFrom, null);
  assert.equal(manager.data.currency, 250);
  assert.equal(manager.data.reputation, 10);
  assert.deepEqual(manager.data.position, [-3.6, 0.16, 6.6]);
  assert.deepEqual(manager.data.unlockedIslands, ['main_city', 'contributor_island']);
});

test('malformed legacy JSON falls back to the default save', () => {
  localStorage.setItem('arisudan_world_save_v1', '][ broken');
  const manager = new SaveManager();
  assert.equal(manager.migratedFrom, null);
  assert.equal(manager.data.currency, 250);
});

test('migrate clamps inventory and buildingLevels to authoritative bounds', () => {
  localStorage.setItem('kairo_save_v1', JSON.stringify({
    version: 2,
    inventory: { wood: 1e9, planks: -5 },
    buildingLevels: { bld_depot: 99, bld_harbour: 0 },
  }));
  const manager = new SaveManager();
  assert.equal(manager.data.inventory.wood, 9999);
  assert.equal(manager.data.inventory.planks, 0);
  assert.equal(manager.data.buildingLevels.bld_depot, 10);
  assert.equal(manager.data.buildingLevels.bld_harbour, 1);
});

test('reset clears both primary and legacy keys so legacy save cannot resurrect', () => {
  localStorage.setItem('arisudan_world_save_v1', JSON.stringify({ currency: 999 }));
  const manager = new SaveManager();
  assert.equal(manager.data.currency, 999);
  assert.equal(localStorage.getItem('arisudan_world_save_v1'), null);

  localStorage.setItem('arisudan_world_save_v1', JSON.stringify({ currency: 888 }));
  manager.reset();
  const reloaded = new SaveManager();
  assert.equal(reloaded.migratedFrom, null);
  assert.equal(reloaded.data.currency, 250);
});

test('storage quota failure surfaces lastSaveError and clears on next successful write', () => {
  const manager = new SaveManager();
  assert.equal(manager.lastSaveError, null);
  const origSetItem = globalThis.localStorage.setItem.bind(globalThis.localStorage);
  globalThis.localStorage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  manager.update({ currency: 300 });
  assert.equal(manager.lastSaveError, 'QuotaExceededError');

  globalThis.localStorage.setItem = origSetItem;
  manager.update({ currency: 305 });
  assert.equal(manager.lastSaveError, null);
});

test('a save from before the drone removal moves its hangar level to the depot and waiting goods', () => {
  localStorage.setItem('kairo_save_v1', JSON.stringify({
    version: 3,
    currency: 900,
    buildingLevels: { bld_uav_hangar: 4, bld_harbour: 2 },
    readyQueue: { bld_uav_hangar: 3 },
  }));
  const manager = new SaveManager();
  assert.equal(manager.data.version, 6);
  assert.equal(manager.data.currency, 900);
  assert.equal(manager.data.buildingLevels.bld_depot, 4);
  assert.equal(manager.data.buildingLevels.bld_harbour, 2);
  assert.equal(manager.data.readyQueue.bld_depot, 3);
  assert.ok(!('bld_uav_hangar' in manager.data.buildingLevels));
  assert.ok(!('bld_uav_hangar' in manager.data.readyQueue));
});

test('the depot keeps the recipe the old building had', async () => {
  const { TOWN_BUILDINGS } = await import('../src/game/economy/EconomyManager.ts');
  const depot = TOWN_BUILDINGS.find((b) => b.id === 'bld_depot');
  assert.equal(depot.name, 'Transport Depot');
  assert.deepEqual([depot.produces, depot.intervalSec, depot.maxQueue], ['components', 14, 4]);
});

test('a save from the small world moves with the enlarged city', () => {
  localStorage.setItem('kairo_save_v1', JSON.stringify({
    version: 4,
    position: [10, 0.16, -2],
    partnerPosition: [30, 0.16, 4.3],
  }));
  const manager = new SaveManager();
  assert.deepEqual(manager.data.position, [30, 0.16, -6]);
  assert.deepEqual(manager.data.partnerPosition, [380.4, 0.16, 102.9]);
});

test('a save from the enlarged world is not moved again, and keeps positions beyond the old limit', () => {
  localStorage.setItem('kairo_save_v1', JSON.stringify({ version: 5, position: [500, 0.16, -2] }));
  assert.deepEqual(new SaveManager().data.position, [500, 0.16, -2]);
});

test('a save from before the island moved goes out to sea with it, or back to town from the footbridge', () => {
  const load = (position, partnerPosition = position) => {
    localStorage.setItem('kairo_save_v1', JSON.stringify({ version: 5, position, partnerPosition }));
    return new SaveManager().data;
  };
  assert.deepEqual(load([84, 0.16, 12.9]).position, [384, 0.16, 102.9]);
  assert.deepEqual(load([84, 0.16, 12.9]).partnerPosition, [384, 0.16, 102.9]);
  assert.deepEqual(load([64.5, 0.16, 12.9]).position, [-3.6, 0.16, 6.6]);
  // North of the old island there is mainland, which did not move.
  assert.deepEqual(load([72, 0.16, -40]).position, [72, 0.16, -40]);
  localStorage.setItem('kairo_save_v1', JSON.stringify({ version: 6, position: [90, 0.16, 5] }));
  assert.deepEqual(new SaveManager().data.position, [90, 0.16, 5]);
});
