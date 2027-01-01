import test from 'node:test';
import assert from 'node:assert/strict';
import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';
import { KallaraCraftingSystem } from '../src/game/kallara/crafting/KallaraCraftingSystem.ts';
import { KallaraEquipmentSystem } from '../src/game/kallara/survival/KallaraEquipmentSystem.ts';

test('KallaraEquipmentSystem applies and removes effects on equip/unequip', () => {
  const inv = new KallaraInventorySystem({ stick: 4, cloth: 4, small_stone: 1, medicinal_herbs: 1 });
  const crafting = new KallaraCraftingSystem();
  const equipment = new KallaraEquipmentSystem();

  assert.equal(equipment.getState().itemId, 'axe');
  assert.equal(equipment.getState().effects.meleeDamageMultiplier, 1.0);

  assert.equal(crafting.craft('craft_spear', inv, true, equipment), true);
  assert.equal(equipment.getState().itemId, 'spear');
  assert.equal(equipment.getState().effects.meleeDamageMultiplier, 1.65);

  assert.equal(crafting.craft('craft_torch', inv, true, equipment), true);
  assert.equal(equipment.getState().itemId, 'torch');
  assert.ok(equipment.getState().effects.lightRadius > 0);
  assert.ok(equipment.getState().effects.lightIntensity > 0);

  equipment.unequip();
  assert.equal(equipment.getState().itemId, 'axe');
  assert.equal(equipment.getState().effects.lightRadius, 0);
});
