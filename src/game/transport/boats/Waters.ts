import { MARINA_BOATS, HARBOUR_BOATS } from '../../../data/moorings.ts';
import { BRIDGE_SPAN, CENTRE, PYLONS } from '../../../data/metroPlan.ts';
import { SHIP_Z } from '../../../data/portPlan.ts';
import { LONG_TRAINS, METRO_SPINE } from '../../../data/railPlan.ts';
import { BRIDGE, isOnLand, WORLD_BOUNDS } from '../../world/land.ts';
import { PIERS } from '../metro/MetroLine.ts';
import { frameAt } from '../metro/MetroWay.ts';
import { along } from '../RailSim.ts';
import { piers } from '../Railway.ts';

/** Something in the water, and how high above the water its underside is; 0 for what stands in it. */
type Solid = { x: number; z: number; halfX: number; halfZ: number; round: boolean; under: number };
const CELL = 24;
const OUT = 200;
/** How far out the boats may go. */
export const WATERS = { minX: WORLD_BOUNDS.minX - OUT, maxX: WORLD_BOUNDS.maxX + OUT, minZ: WORLD_BOUNDS.minZ - OUT, maxZ: WORLD_BOUNDS.maxZ + OUT };

/** What a hull can strike that is not land: bridges' feet, low railway lines and the boats that stay moored. */
function solids(): Solid[] {
  const found: Solid[] = [];
  const box = (minX: number, maxX: number, minZ: number, maxZ: number) => found.push({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, halfX: (maxX - minX) / 2, halfZ: (maxZ - minZ) / 2, round: false, under: 0 });
  const post = (x: number, z: number, radius: number, under = 0) => found.push({ x, z, halfX: radius, halfZ: radius, round: true, under });
  // The metro bridge: a footing under every pier, and a long one under each pylon.
  for (const s of PIERS) {
    if (s <= BRIDGE_SPAN.from || s >= BRIDGE_SPAN.to) continue;
    const f = frameAt(CENTRE, s);
    post(f.x, f.z, 2.8);
  }
  for (const s of PYLONS) {
    const f = frameAt(CENTRE, s);
    // An oval, longest along z whichever way the line runs.
    for (const off of [-5.2, 0, 5.2]) post(f.x, f.z + off, 4.7);
  }
  // The road bridge's towers and cables stand just outside its deck.
  const deck = BRIDGE[0]!;
  box(deck.minX, deck.maxX, deck.minZ - 1.4, deck.maxZ + 1.4);
  // The railway: a causeway where it is low, and a viaduct on pillars where it is high.
  for (const { line } of LONG_TRAINS) {
    for (let s = 0; s <= line.total; s += 2) {
      const at = along(line, s);
      if (at.y < 7 && !isOnLand(at.x, at.z)) post(at.x, at.z, 2.7, Math.max(0, at.y - 1));
    }
  }
  for (const at of piers(LONG_TRAINS[1]!.line)) post(at.x, at.z, 0.8);
  // The city metro's ring crosses the harbour.
  for (const at of piers(METRO_SPINE)) post(at.x, at.z, 1.3);
  for (const b of [...HARBOUR_BOATS, ...MARINA_BOATS]) box(b.x - 1.25, b.x + 1.25, b.z - b.length / 2, b.z + b.length / 2 + 2.3);
  box(409.9, 505.1, SHIP_Z - 9, SHIP_Z + 9);
  return found;
}

/** The water a boat can be on. */
export class Waters {
  private cells = new Map<string, Solid[]>();

  constructor() {
    for (const s of solids()) {
      for (let i = Math.floor((s.x - s.halfX) / CELL); i <= Math.floor((s.x + s.halfX) / CELL); i++) {
        for (let j = Math.floor((s.z - s.halfZ) / CELL); j <= Math.floor((s.z + s.halfZ) / CELL); j++) {
          const key = `${i},${j}`;
          this.cells.set(key, [...(this.cells.get(key) ?? []), s]);
        }
      }
    }
  }

  /** True where a hull that stands `height` above the water cannot be. */
  blocks(x: number, z: number, height: number): boolean {
    if (x < WATERS.minX || x > WATERS.maxX || z < WATERS.minZ || z > WATERS.maxZ || isOnLand(x, z)) return true;
    return (this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).some((s) => {
      if (s.under >= height) return false;
      const [dx, dz] = [Math.abs(x - s.x), Math.abs(z - s.z)];
      return s.round ? dx * dx + dz * dz < s.halfX * s.halfX : dx < s.halfX && dz < s.halfZ;
    });
  }
}
