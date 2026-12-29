import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const { CELL, CrowdSim } = await import('../src/game/crowd/CrowdSim.ts');
const { inCar } = await import('../src/game/npcs/standingCars.ts');

// `byVehicle` only looks for a car in cells `markCars` marked, so no point within a car's
// clearance may fall in an unmarked one: across row ends, off the grid, anywhere.
const grid = { minX: -10, minZ: -6, size: 1.5, cols: 13, rows: 9, cells: new Uint8Array(13 * 9).fill(CELL.OPEN), gates: new Uint8Array(13 * 9) };
const maxX = grid.minX + grid.cols * grid.size;
const maxZ = grid.minZ + grid.rows * grid.size;
const box = (x, z, hx = 1.05, hz = 2.2) => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

test('the cells marked for a vehicle cover all of its clearance, at the edges of the grid too', () => {
  const sim = new CrowdSim(grid, [], []);
  const xs = [grid.minX - 3, grid.minX - 1, grid.minX, 0, maxX - 0.1, maxX, maxX + 1, maxX + 3];
  const zs = [grid.minZ - 3, grid.minZ, 0.2, maxZ, maxZ + 3];
  const cars = [...xs.flatMap((x) => zs.map((z) => box(x, z))), box(0, 0, 30, 1), box(0, 0, 1, 30)];
  for (const car of cars) {
    sim.step(1 / 15, { x: 0, z: 0, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16), crossingClosed: false, standing: [car] });
    for (let x = car.minX - 0.4; x <= car.maxX + 0.4; x += 0.1) {
      for (let z = car.minZ - 0.4; z <= car.maxZ + 0.4; z += 0.1) {
        assert.equal(sim.byVehicle([car], x, z), inCar([car], x, z), `car ${JSON.stringify(car)} at ${x}, ${z}`);
      }
    }
  }
});
