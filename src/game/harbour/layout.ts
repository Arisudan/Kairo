// Pure layout for the harbour: deterministic, no three.js, so it can be tested in node.
import { ALL_LAND, type Land } from '../world/land.ts';
import { PORT_LAND } from '../world/land.ts';
import { FERRY_PATH } from '../transport/TransportManager.ts';

export type Berth = { x: number; z: number; yaw: number; length: number; width: number };
export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Mark = { x: number; z: number; colour: 'red' | 'green' };

/** Small seeded generator (mulberry32): the same seed always gives the same harbour. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distance from a point to an axis-aligned land rectangle (0 inside). */
export function distanceToLand(x: number, z: number, land: Land | Box): number {
  const dx = Math.max(land.minX - x, 0, x - land.maxX);
  const dz = Math.max(land.minZ - z, 0, z - land.maxZ);
  return Math.hypot(dx, dz);
}

/** Distance from a point to a polyline of [x, z] points. */
export function distanceToPath(x: number, z: number, path: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!;
    const vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
    best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}

export type BerthPlan = {
  seed: number;
  zone: Box;
  count: number;
  /** Metres kept clear of land and of the ferry's water route. */
  clearance?: number;
  length?: number;
  width?: number;
};

/** Fishing boat berths inside a zone of open water. Berths never touch land, the ferry route or each other. */
export function placeFishingBerths(plan: BerthPlan, lands: readonly Land[] = [...ALL_LAND, PORT_LAND]): Berth[] {
  const { zone, count, seed } = plan;
  const clear = plan.clearance ?? 8;
  const length = plan.length ?? 9, width = plan.width ?? 3.2;
  const rnd = seededRandom(seed);
  const berths: Berth[] = [];
  const reach = Math.hypot(length, width) / 2;
  for (let tries = 0; tries < count * 400 && berths.length < count; tries++) {
    const x = zone.minX + (zone.maxX - zone.minX) * rnd();
    const z = zone.minZ + (zone.maxZ - zone.minZ) * rnd();
    const yaw = rnd() < 0.5 ? 0 : Math.PI / 2;
    if (lands.some((l) => distanceToLand(x, z, l) < reach + clear)) continue;
    if (distanceToPath(x, z, FERRY_PATH) < reach + clear) continue;
    if (berths.some((b) => Math.hypot(b.x - x, b.z - z) < 2 * reach + 2)) continue;
    berths.push({ x, z, yaw, length, width });
  }
  return berths;
}

/**
 * Navigation marks along a channel: red on the port (left) side, green on the starboard side,
 * one pair every `spacing` metres. Marks sit `offset` metres from the channel centreline.
 */
export function navigationMarks(channel: readonly (readonly [number, number])[], spacing = 40, offset = 6): Mark[] {
  const marks: Mark[] = [];
  let carry = 0;
  for (let i = 0; i + 1 < channel.length; i++) {
    const [ax, az] = channel[i]!, [bx, bz] = channel[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / len, nz = -(bx - ax) / len; // left of travel: for +z, +x
    for (let s = spacing - carry; s <= len; s += spacing) {
      const t = s / len, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      marks.push({ x: x + nx * offset, z: z + nz * offset, colour: 'red' });
      marks.push({ x: x - nx * offset, z: z - nz * offset, colour: 'green' });
    }
    carry = (len - (spacing - carry)) % spacing;
    if (carry < 0) carry += spacing;
  }
  return marks;
}
