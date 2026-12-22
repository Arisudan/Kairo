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
  assert.deepEqual(manager.data.position, [-1.2, 0.16, 2.2]);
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
  assert.deepEqual(manager.data.position, [10, 1, -5]);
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
  assert.deepEqual(manager.data.position, [-1.2, 0.16, 2.2]);
  assert.deepEqual(manager.data.unlockedIslands, ['main_city', 'contributor_island']);
});

test('malformed legacy JSON falls back to the default save', () => {
  localStorage.setItem('arisudan_world_save_v1', '][ broken');
  const manager = new SaveManager();
  assert.equal(manager.migratedFrom, null);
  assert.equal(manager.data.currency, 250);
});
