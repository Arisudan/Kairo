import test from 'node:test';
import assert from 'node:assert/strict';
import { KallaraSurvivalSystem } from '../src/game/kallara/survival/KallaraSurvivalSystem.ts';

test('survival decays hunger, thirst, energy, and increases sleep deprivation over simulated time', () => {
  const sys = new KallaraSurvivalSystem();
  sys.update({
    dt: 600, // 10 minutes
    timeOfDay: 12,
    weather: 'clear',
    biome: 'forest',
    inCave: false,
    campfireWarmth: 0,
    nearShelter: false,
    nearEnemy: false,
    sprinting: false,
  });
  assert.ok(sys.state.hunger < 100);
  assert.ok(sys.state.thirst < 100);
  assert.ok(sys.state.energy < 100);
  assert.ok(sys.state.sleepDeprivation > 0);
});

test('cooked food restores hunger and sanity, spoiled food harms health and infects', () => {
  const sys = new KallaraSurvivalSystem({ hunger: 40, sanity: 80, health: 90 });
  sys.consumeFood('cooked');
  assert.equal(sys.state.hunger, 75);
  assert.equal(sys.state.sanity, 85);

  sys.consumeFood('spoiled');
  assert.equal(sys.state.infected, true);
  assert.equal(sys.state.health, 78);
});

test('polluted water restores thirst but causes infection and health loss', () => {
  const sys = new KallaraSurvivalSystem({ thirst: 30, health: 100 });
  sys.drinkWater('polluted');
  assert.equal(sys.state.thirst, 55);
  assert.equal(sys.state.health, 90);
  assert.equal(sys.state.infected, true);
});

test('snow biome + storm lowers temperature while campfire warms player', () => {
  const coldSys = new KallaraSurvivalSystem();
  for (let i = 0; i < 60; i++) {
    coldSys.update({
      dt: 1,
      timeOfDay: 2,
      weather: 'storm',
      biome: 'snow',
      inCave: false,
      campfireWarmth: 0,
      nearShelter: false,
      nearEnemy: false,
      sprinting: false,
    });
  }
  assert.ok(coldSys.state.temperature < 35.5);

  const warmSys = new KallaraSurvivalSystem({ temperature: 34.5 });
  for (let i = 0; i < 60; i++) {
    warmSys.update({
      dt: 1,
      timeOfDay: 2,
      weather: 'clear',
      biome: 'forest',
      inCave: false,
      campfireWarmth: 1.0,
      nearShelter: true,
      nearEnemy: false,
      sprinting: false,
    });
  }
  assert.ok(warmSys.state.temperature > 37.0);
});

test('bleeding, medicine, death, and respawn work deterministically', () => {
  const sys = new KallaraSurvivalSystem({ health: 50 });
  sys.applyDamage(20, true);
  assert.equal(sys.state.health, 30);
  assert.ok(sys.state.bleeding > 0);

  sys.useMedicine('bandage');
  assert.equal(sys.state.bleeding, 0);
  assert.equal(sys.state.health, 45);

  sys.applyDamage(50, false);
  assert.equal(sys.state.dead, true);
  assert.equal(sys.state.health, 0);

  sys.respawn();
  assert.equal(sys.state.dead, false);
  assert.equal(sys.state.health, 80);
});

import { KallaraInventorySystem } from '../src/game/kallara/inventory/KallaraInventorySystem.ts';
import { FoodPrepSystem } from '../src/game/kallara/survival/FoodPrepSystem.ts';

test('FoodPrepSystem cooks raw food at campfire, splits coconut with axe, and rejects poisoned mushroom', () => {
  const inv = new KallaraInventorySystem({
    berries: 1,
    fish: 1,
    coconut: 1,
    poisoned_mushroom: 1,
  });
  const prep = new FoodPrepSystem();

  const berryRes = prep.prepareFood('cook_berries', inv, { hasHeat: true });
  assert.equal(berryRes.ok, true);
  assert.equal(inv.getCount('cooked_berries'), 1);
  assert.equal(berryRes.recipe?.hungerRestore, 15);
  assert.equal(berryRes.recipe?.staminaRestore, 5);

  const fishRes = prep.prepareFood('cook_fish', inv, { hasHeat: true });
  assert.equal(fishRes.ok, true);
  assert.equal(inv.getCount('cooked_fish'), 1);
  assert.equal(fishRes.recipe?.hungerRestore, 25);
  assert.equal(fishRes.recipe?.staminaRestore, 15);

  const cocoRes = prep.prepareFood('split_coconut', inv, { hasAxe: true });
  assert.equal(cocoRes.ok, true);
  assert.equal(inv.getCount('halved_coconut'), 1);
  assert.equal(cocoRes.recipe?.thirstRestore, 10);

  const poisonRes = prep.prepareFood('cook_mushroom', inv, { hasHeat: true });
  assert.equal(poisonRes.ok, false);
  assert.equal(poisonRes.reason, 'poisoned_mushroom_rejected');
});

test('KallaraSurvivalSystem Task 3B penalties, eat/drink, and old-save defaults', () => {
  const sys = new KallaraSurvivalSystem({ hunger: 15, thirst: 15, health: 100 });
  sys.update({
    dt: 0.1,
    sprinting: false,
    weather: 'clear',
    biome: 'forest',
    inCave: false,
    campfireWarmth: 0,
    isNight: false,
  });
  assert.equal(sys.movementSpeedPenalty, 0.9);
  assert.equal(sys.staminaRegenPenalty, 0.75);
  assert.equal(sys.cameraBlur, 0.05);
  assert.equal(sys.viewSway, 0.1);

  assert.equal(sys.eat('cooked_fish'), true);
  assert.ok(sys.state.hunger > 39 && sys.state.hunger <= 40);
  assert.equal(sys.drink('water_flask'), true);
  assert.ok(sys.state.thirst > 44 && sys.state.thirst <= 45);

  const oldSaveSys = new KallaraSurvivalSystem({});
  assert.equal(oldSaveSys.state.hunger, 50);
  assert.equal(oldSaveSys.state.thirst, 50);
});
