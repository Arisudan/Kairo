import test from 'node:test';
import assert from 'node:assert/strict';
import { KallaraSaveManager } from '../src/game/kallara/persistence/KallaraSaveSchema.ts';
import { KallaraSurvivalSystem } from '../src/game/kallara/survival/KallaraSurvivalSystem.ts';

const KEY = 'kairo_kallara_save_v1_slot_1';
function storage(entries = {}) {
  const m = new Map(Object.entries(entries));
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  return m;
}

test('a save from before construction existed still loads', () => {
  storage({
    [KEY]: JSON.stringify({
      version: 1,
      player: { position: [5, 3, 1470], rotation: [1, 0] },
      inventory: { items: { stick: 2 } },
      environmentalChanges: { felledTrees: [], builtStructures: [] },
    }),
  });
  const { data } = new KallaraSaveManager(1);
  assert.deepEqual(data.player.position, [5, 3, 1470]);
  assert.deepEqual(data.inventory.items, { stick: 2 });
  assert.deepEqual(data.environmentalChanges.droppedItems, []);
  assert.deepEqual(data.environmentalChanges.unlitFires, []);
  assert.equal(data.survival.health, 100);
});

test('a corrupt save falls back to a new game', () => {
  storage({ [KEY]: '{oops' });
  assert.equal(new KallaraSaveManager(1).data.world.dayCount, 1);
});

test('Kallara never touches the main KAIRO save', () => {
  const m = storage({ kairo_save_v1: 'keep' });
  const s = new KallaraSaveManager(1);
  s.save();
  s.reset();
  assert.equal(m.get('kairo_save_v1'), 'keep');
});

test('a save made at the moment of death loads into a playable state', () => {
  const s = new KallaraSurvivalSystem({ health: 0, dead: true });
  assert.equal(s.state.dead, false);
  assert.ok(s.state.health > 0);
});
