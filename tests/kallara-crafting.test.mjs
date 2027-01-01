import test from 'node:test';
import assert from 'node:assert/strict';
import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';
import { KallaraCraftingSystem } from '../src/game/kallara/crafting/KallaraCraftingSystem.ts';

test('KallaraCraftingSystem crafts spear, torch, bandage, and rope from inventory items', () => {
  const inv = new KallaraInventorySystem({
    stick: 4,
    cloth: 7,
    small_stone: 1,
    medicinal_herbs: 1,
  });
  const crafting = new KallaraCraftingSystem();

  assert.equal(crafting.canCraft('craft_spear', inv), true);
  assert.equal(crafting.craft('craft_spear', inv), true);
  assert.equal(inv.getCount('spear'), 1);
  assert.equal(inv.getCount('stick'), 2);

  assert.equal(crafting.craft('craft_torch', inv), true);
  assert.equal(inv.getCount('torch'), 1);

  assert.equal(crafting.craft('craft_bandage', inv), true);
  assert.equal(inv.getCount('bandage'), 1);

  assert.equal(crafting.craft('craft_rope', inv), true);
  assert.equal(inv.getCount('rope'), 1);
});

test('KallaraCraftingSystem rejects crafting when ingredients are missing', () => {
  const inv = new KallaraInventorySystem({ stick: 1 });
  const crafting = new KallaraCraftingSystem();
  assert.equal(crafting.canCraft('craft_spear', inv), false);
  assert.equal(crafting.craft('craft_spear', inv), false);
  assert.equal(inv.getCount('spear'), 0);
});
