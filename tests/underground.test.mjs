import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});

const { HALL_LAND, STATION, STATION_WALLS } = await import('../src/data/undergroundPlan.ts');
const { isOnLand } = await import('../src/game/world/land.ts');

test('the underground platform can be walked from the airport road to the far end', () => {
  const clear = (x, z) => !STATION_WALLS.some((w) => x > w.minX - 0.4 && x < w.maxX + 0.4 && z > w.minZ - 0.4 && z < w.maxZ + 0.4);
  for (let x = -40; x >= STATION.x - 8; x -= 0.5) {
    assert.ok(clear(x, STATION.z + 2.5), `blocked at ${x}`);
    assert.ok(isOnLand(x, STATION.z + 2.5), `no ground at ${x}`);
  }
  for (const w of STATION_WALLS) {
    assert.ok(w.minX >= HALL_LAND.minX && w.maxX <= HALL_LAND.maxX && w.minZ >= HALL_LAND.minZ && w.maxZ <= HALL_LAND.maxZ);
  }
});
