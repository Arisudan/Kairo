import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase B BuildingBookSystem defines all 8 required recipes and 4 categories', () => {
  const src = fs.readFileSync('src/game/kallara/building/BuildingBookSystem.ts', 'utf8');
  for (const id of [
    'temporary_shelter',
    'small_cabin',
    'defensive_wall',
    'defensive_spikes',
    'log_holder',
    'campfire',
    'drying_rack',
    'water_collector',
  ]) {
    assert.ok(src.includes(`id: '${id}'`), `Missing recipe ${id}`);
  }
  for (const cat of ['shelters', 'defence', 'storage', 'survival']) {
    assert.ok(src.includes(`'${cat}'`), `Missing category ${cat}`);
  }
});

test('Phase B CannibalAIDirector defines all 5 archetypes and group coordination', () => {
  const src = fs.readFileSync('src/game/kallara/enemies/CannibalAIDirector.ts', 'utf8');
  for (const arch of ['scout', 'hunter', 'warrior', 'leader', 'fire_carrier']) {
    assert.ok(src.includes(`${arch}:`), `Missing archetype ${arch}`);
  }
  assert.ok(src.includes('notifySound('), 'Missing sound detection');
  assert.ok(src.includes('alertNearby('), 'Missing group coordination');
  assert.ok(src.includes('center.distanceTo(playerPos) < 35'), 'Missing minimum spawn distance guard');
});

test('Phase B CannibalCampSystem defines 3 terrain-aligned camps', () => {
  const src = fs.readFileSync('src/game/kallara/world/CannibalCampSystem.ts', 'utf8');
  for (const campId of ['camp_south_ridge', 'camp_east_clearing', 'camp_inland_village']) {
    assert.ok(src.includes(campId), `Missing camp ${campId}`);
  }
});
