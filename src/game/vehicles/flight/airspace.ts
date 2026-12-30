/** What a craft may fly into: buildings and masts as upright boxes, other craft, and the ground. */
import { AIR_WING, HELIPORT, ISLAND_PAD, type CraftSpec, type Hull } from '../../../data/airportFleet.ts';
import { APRON, CONNECTORS, ISLAND_STRIP, RUNWAY, TAXIWAY } from '../../../data/airportPlan.ts';
import { hillHeight } from '../../airport/hills.ts';
import { isOnLand } from '../../world/land.ts';
import { terrainHeight } from '../../world/terrain.ts';
import { overlap, type Footprint } from '../footprint.ts';
import type { Attitude } from './pilot.ts';

export type Block = { minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

const GROUND = 0.17;
const WATER = -1.2;
const CELL = 40;
const PAVED: Rect[] = [RUNWAY, TAXIWAY, APRON, ...CONNECTORS, AIR_WING.apron, AIR_WING.link, HELIPORT.apron, { minX: 354, maxX: 498, minZ: 22, maxZ: 38 },
  { minX: 372, maxX: 412, minZ: 38, maxZ: 80 }, { minX: ISLAND_PAD.x - 10, maxX: ISLAND_PAD.x + 10, minZ: ISLAND_PAD.z - 10, maxZ: ISLAND_PAD.z + 10 }];
const holds = (r: Rect, x: number, z: number) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** Beyond here a pilot is turned back. */
export const LIMITS = { minX: -2300, maxX: 2300, minZ: -2000, maxZ: 1300, top: 420 };

export function groundAt(x: number, z: number) {
  if (isOnLand(x, z, 0)) {
    const rise = terrainHeight(x, z);
    return { y: GROUND + rise, water: false, rough: rise > 0 || !PAVED.some((r) => holds(r, x, z)) };
  }
  const hill = hillHeight(x, z);
  return hill > 0 ? { y: hill, water: false, rough: true } : { y: WATER, water: true, rough: true };
}

/** A part of a craft in the world, as a footprint and a span of heights. */
export function hullIn(pose: Attitude, h: Hull): Footprint & { y0: number; y1: number } {
  const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
  // What a nose up or down does to a part far from the middle.
  const lift = Math.sin(pose.pitch) * h.z;
  const tip = Math.abs(Math.sin(pose.roll)) * h.hw;
  return {
    x: pose.x + h.x * cos + h.z * sin, z: pose.z - h.x * sin + h.z * cos, yaw: pose.yaw, halfWidth: h.hw, halfLength: h.hl,
    y0: pose.y + h.y0 + lift - tip, y1: pose.y + h.y1 + lift + tip,
  };
}

export class Airspace {
  private readonly cells = new Map<string, Block[]>();
  /** Other craft and moving things, asked each time. */
  others: (self: CraftSpec | null) => (Footprint & { y0: number; y1: number })[] = () => [];

  add(blocks: Iterable<Block>) {
    for (const b of blocks) {
      if (!(b.maxX > b.minX) || b.maxX - b.minX > 400) continue;
      for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++) for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++) {
        const key = `${i},${j}`;
        const list = this.cells.get(key);
        if (list) list.push(b);
        else this.cells.set(key, [b]);
      }
    }
  }

  /** True when any part of the craft, standing so, is inside a building or another craft. */
  hits(spec: CraftSpec, pose: Attitude): boolean {
    const others = this.others(spec);
    return spec.hulls.some((h) => {
      const at = hullIn(pose, h);
      if (others.some((o) => o.y1 > at.y0 && o.y0 < at.y1 && Math.hypot(o.x - at.x, o.z - at.z) < 90 && overlap(at, o) > 0)) return true;
      return this.blocked(at, at.y0, at.y1);
    });
  }

  blocked(at: Footprint, y0: number, y1: number): boolean {
    const [sin, cos] = [Math.abs(Math.sin(at.yaw)), Math.abs(Math.cos(at.yaw))];
    const rx = sin * at.halfLength + cos * at.halfWidth;
    const rz = cos * at.halfLength + sin * at.halfWidth;
    const seen = new Set<Block>();
    for (let i = Math.floor((at.x - rx) / CELL); i <= Math.floor((at.x + rx) / CELL); i++) for (let j = Math.floor((at.z - rz) / CELL); j <= Math.floor((at.z + rz) / CELL); j++) {
      for (const b of this.cells.get(`${i},${j}`) ?? []) {
        if (seen.has(b)) continue;
        seen.add(b);
        if (b.y1 <= y0 || b.y0 >= y1 || b.minX > at.x + rx || b.maxX < at.x - rx || b.minZ > at.z + rz || b.maxZ < at.z - rz) continue;
        const box: Footprint = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, yaw: 0, halfWidth: (b.maxX - b.minX) / 2, halfLength: (b.maxZ - b.minZ) / 2 };
        if (overlap(at, box) > 0) return true;
      }
    }
    return false;
  }
}
