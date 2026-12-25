import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { SaveManager } from '../src/game/save/SaveManager.ts';
import { GameState } from '../src/game/core/GameState.ts';
import { EventBus } from '../src/game/core/EventBus.ts';
import { EconomyManager, TOWN_BUILDINGS } from '../src/game/economy/EconomyManager.ts';

const KEY = 'kairo_save_v1';
const storage = new Map();
let full = false;
beforeEach(() => {
  storage.clear();
  full = false;
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      if (full) throw new Error('QuotaExceededError');
      storage.set(key, String(value));
    },
    removeItem: (key) => storage.delete(key),
  };
});

/** What a page load builds. */
function load() {
  const save = new SaveManager();
  const bus = new EventBus();
  return { save, economy: new EconomyManager(new GameState(save, bus), bus) };
}
const counts = (economy) => TOWN_BUILDINGS.map((b) => economy.getReadyCount(b.id));

test('every building keeps its own count over repeated reloads', () => {
  const first = load();
  first.economy.collect('bld_depot');
  for (let i = 0; i < 30; i += 1) first.economy.update(1);
  const expected = counts(first.economy);
  assert.ok(new Set(expected).size > 1, `the buildings should differ: ${expected}`);
  assert.deepEqual(counts(load().economy), expected);
  assert.deepEqual(counts(load().economy), expected);
});

test('collected goods stay collected in a save from before the queue was stored', () => {
  storage.set(KEY, JSON.stringify({ version: 6, currency: 100 }));
  const first = load();
  assert.deepEqual(counts(first.economy), [1, 1, 1, 1]);
  for (const b of TOWN_BUILDINGS) assert.equal(first.economy.collect(b.id), 1);
  const again = load();
  assert.deepEqual(counts(again.economy), [0, 0, 0, 0]);
  for (const b of TOWN_BUILDINGS) assert.equal(again.economy.collect(b.id), 0);
  assert.equal(again.save.data.currency, 100 + 4 * 15);
});

test('reloading does not bring part-made goods forward', () => {
  const first = load();
  first.economy.collect('bld_eng_hq');
  first.economy.update(11);
  const again = load();
  again.economy.update(11);
  assert.equal(again.economy.getReadyCount('bld_eng_hq'), 0);
});

test('a reload after a failed save shows the last stored queue and pays nothing twice', () => {
  const first = load();
  first.economy.collect('bld_eng_hq');
  full = true;
  first.economy.update(12);
  assert.equal(first.economy.getReadyCount('bld_eng_hq'), 1);
  assert.equal(first.economy.collect('bld_eng_hq'), 0);
  full = false;
  assert.equal(load().economy.getReadyCount('bld_eng_hq'), 0);
});

test('an unreadable save starts a new game without throwing', () => {
  storage.set(KEY, '{not json');
  assert.deepEqual(counts(load().economy), [1, 1, 1, 1]);
});
