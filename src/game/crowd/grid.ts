/** Builds the crowd's walking grid from the game's own land, obstacles, roads and crossings. */
import { CROSSING, TRACKS_Z } from '../../data/railPlan.ts';
import { CONNECTORS, RUNWAY, TAXIWAY, TERMINAL } from '../../data/airportPlan.ts';
import { CITY_ROAD_LANES } from '../vehicles/RoadNetwork.ts';
import { CROSSINGS } from '../traffic/SignalLights';
import { DISTRICT_ROADS, ROAD_PADS } from '../world/Districts';
import { NORTH_QUARTER_STREETS } from '../world/NorthQuarter';
import { isOnLand, WORLD_BOUNDS, type Land } from '../world/land.ts';
import { CELL, type Grid } from './CrowdSim.ts';

export const CELL_SIZE = 1.5;

/** The strip north of the terminal's doors where only the ground crew go. */
const airside = (x: number, z: number) => z < TERMINAL.minZ - 1.5 && z > RUNWAY.maxZ && x > RUNWAY.minX - 25 && x < RUNWAY.maxX + 25;

export function buildCrowdGrid(obstacles: readonly Land[]): Grid {
  const { minX, minZ, maxX, maxZ } = WORLD_BOUNDS;
  const size = CELL_SIZE;
  const cols = Math.ceil((maxX - minX) / size);
  const rows = Math.ceil((maxZ - minZ) / size);
  const cells = new Uint8Array(cols * rows);
  const gates = new Uint8Array(cols * rows);
  const roads: Land[] = [...DISTRICT_ROADS, ...ROAD_PADS, ...NORTH_QUARTER_STREETS, RUNWAY, TAXIWAY, ...CONNECTORS,
    // The old town's loops have no paved rectangle of their own.
    ...CITY_ROAD_LANES.flatMap((lane) => lane.waypoints.map((a, i) => {
      const b = lane.waypoints[(i + 1) % lane.waypoints.length]!;
      return { minX: Math.min(a.x, b.x) - 1.3, maxX: Math.max(a.x, b.x) + 1.3, minZ: Math.min(a.z, b.z) - 1.3, maxZ: Math.max(a.z, b.z) + 1.3 };
    }))];
  // Stamp each obstacle on to the cells it covers, so that no cell is tested against them all.
  const PAD = 0.3;
  const solid = new Uint8Array(cols * rows);
  for (const o of obstacles) {
    const c0 = Math.max(0, Math.ceil((o.minX - PAD - minX) / size - 0.5));
    const c1 = Math.min(cols - 1, Math.floor((o.maxX + PAD - minX) / size - 0.5));
    const r0 = Math.max(0, Math.ceil((o.minZ - PAD - minZ) / size - 0.5));
    const r1 = Math.min(rows - 1, Math.floor((o.maxZ + PAD - minZ) / size - 0.5));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) solid[r * cols + c] = 1;
  }
  const within = (r: Land, x: number, z: number) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = minX + (c + 0.5) * size;
      const z = minZ + (r + 0.5) * size;
      const cell = r * cols + c;
      if (solid[cell] || !isOnLand(x, z, PAD)) continue;
      const crossing = CROSSINGS.find((k) => within(k, x, z));
      const road = !crossing && roads.some((k) => within(k, x, z));
      if (road) continue;
      const onLine = TRACKS_Z.some((t) => Math.abs(z - t) < 1.8) && x > -115 && x < 120;
      // People cross the lines only at the road crossing, on its edges.
      const walkway = onLine && x > CROSSING.minX - 2.5 && x < CROSSING.maxX + 2.5;
      // Between the station's platforms there is a footway at each end of the trains.
      const footway = onLine && ((x > -12 && x < -7.5) || (x > 48 && x < 52));
      if (onLine && !walkway && !footway) continue;
      cells[cell] = airside(x, z) ? CELL.AIRSIDE : CELL.OPEN;
      if (crossing) gates[cell] = crossing.junction + 1;
      else if (walkway) gates[cell] = 255;
    }
  }
  return { minX, minZ, size, cols, rows, cells, gates };
}
