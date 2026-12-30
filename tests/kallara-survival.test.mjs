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
