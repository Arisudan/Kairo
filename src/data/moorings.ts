/** What lies at the piers, in metres: the boats that stay there, and the craft a player can take out. */
import { HARBOUR_PIERS, MARINA_PIERS } from '../game/world/land.ts';
import type { CraftKind } from '../game/transport/boats/handling.ts';

/** A moored boat that is only drawn. It points along +z, with a bow 2.3 m longer than `length` tells. */
export type Moored = { x: number; z: number; hull: number; length: number; sail: boolean };

export const HARBOUR_BOATS: readonly Moored[] = [
  { x: 99.5, z: 4, hull: 0xc4452f, length: 6, sail: true },
  { x: 109, z: 8, hull: 0x2c6e7a, length: 6, sail: true },
  { x: 113, z: 2, hull: 0xd99b26, length: 5, sail: false },
  { x: 123, z: 9, hull: 0x6b8f4e, length: 5, sail: true },
];

/** Yachts along the marina's first three pontoons. */
export const MARINA_BOATS: readonly Moored[] = MARINA_PIERS.slice(0, 3).flatMap((p, i) => {
  const found: Moored[] = [];
  for (let x = p.minX + 4; x < p.maxX - 9; x += 7) {
    found.push({ x, z: p.maxZ + 5.6, hull: [0xf4f4f0, 0x2f4a66, 0xf4f4f0, 0x8b1f24][(i + Math.floor(x)) & 3]!, length: 8, sail: (Math.floor(x) + i) % 3 !== 0 });
    if (i === 0) found.push({ x: x + 2, z: p.minZ - 6.8, hull: 0xf4f4f0, length: 8, sail: true });
  }
  return found;
});

export type Berth = { id: string; kind: CraftKind; x: number; z: number; yaw: number };

const [first, second, third] = HARBOUR_PIERS as [typeof HARBOUR_PIERS[number], typeof HARBOUR_PIERS[number], typeof HARBOUR_PIERS[number]];
const [north, middle] = MARINA_PIERS as [typeof MARINA_PIERS[number], typeof MARINA_PIERS[number]];
/** A motorboat and a ship at the harbour's piers, and one of each at the outer ends of the marina's pontoons. */
export const BERTHS: readonly Berth[] = [
  { id: 'harbour-boat', kind: 'motorboat', x: first.minX - 1.5, z: 3, yaw: 0 },
  // Along the ends of the second and third piers, clear of the ferry's way out.
  { id: 'harbour-ship', kind: 'ship', x: (second.minX + third.maxX) / 2 + 1, z: second.maxZ + 2.7, yaw: Math.PI / 2 },
  { id: 'marina-boat', kind: 'motorboat', x: north.minX - 1.5, z: (north.minZ + north.maxZ) / 2, yaw: 0 },
  { id: 'marina-ship', kind: 'ship', x: middle.minX - 3, z: (middle.minZ + middle.maxZ) / 2, yaw: Math.PI },
];
