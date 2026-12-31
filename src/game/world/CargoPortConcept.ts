/**
 * The concept's hero props for the cargo port, built in code: a red portal gantry over the goods
 * tracks, a red-and-white lighthouse on the quay's east edge, a ferry terminal, and timber pallets.
 * All sit inside the cargo land and clear of the freight spots (`data/portPlan.ts`).
 */
import { BoxGeometry, ConeGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Kit } from './Districts.ts';

const GROUND = 0.155;
const RED = 0xc4452f, WHITE = 0xf5f5f0, TIMBER = 0xb88b5a, DARK = 0x33373d, GOLD = 0xffe6a8;
const ROCK = 0x8d887c, CAP = 0xc9c3b4, CONCRETE = 0xb9b4a8;

/** The gantry's legs stand either side of the goods tracks (z −380 and −396), never on them. */
export const GANTRY = { x: [301, 307], z: [-372, -404], height: 14.4 };
/**
 * The shore here is the cargo land's north edge, a straight coast at z −420 from x 220 to 520, with
 * the sea beyond (the map of `land.ts` agrees). The breakwater leaves the north-east corner: north
 * along the coast, then east to a head out in the sea, clear of the ship at x 410…505.
 */
export const BREAKWATER = {
  top: 2.2, // above the ground, the height of the cap stones
  legs: [
    { minX: 514, maxX: 524, minZ: -452, maxZ: -420 }, // up from the corner
    { minX: 514, maxX: 548, minZ: -456, maxZ: -446 }, // out to the head
  ],
};
/** The lighthouse stands on the breakwater's head. */
export const LIGHTHOUSE = { x: 547, z: -451 };
/** Finger piers off the north quay, west of the container ship, with a small fishing boat moored between each pair. */
export const BASIN = { piers: [262, 292, 322, 352], width: 3, minZ: -436, maxZ: -420 };
/** The ferry terminal in the south-east corner of the land. */
export const TERMINAL = { minX: 478, maxX: 512, minZ: -258, maxZ: -234 };

/** Four tetrapods, each a cluster of four legs, at each of the given points on the breakwater's face. */
function tetrapods(points: readonly (readonly [number, number])[]) {
  const parts = points.flatMap(([x, z]) => [0, 1, 2, 3].map((k) =>
    new BoxGeometry(0.4, 1.4, 0.4).translate(0, 0.7, 0).rotateX(0.7).rotateY(k * (Math.PI / 2) + 0.8).translate(x, GROUND + 0.5, z)));
  return mergeGeometries(parts)!;
}

/** The breakwater: a rubble core with a stone cap, and tetrapods on its seaward face. */
function breakwater(kit: Kit) {
  for (const leg of BREAKWATER.legs) {
    kit.box(ROCK, leg.minX, leg.maxX, GROUND, GROUND + BREAKWATER.top, leg.minZ, leg.maxZ);
    kit.box(CAP, leg.minX + 0.4, leg.maxX - 0.4, GROUND + BREAKWATER.top, GROUND + BREAKWATER.top + 0.2, leg.minZ + 0.4, leg.maxZ - 0.4);
    kit.solid('PROP_Breakwater', leg.minX, leg.maxX, leg.minZ, leg.maxZ, BREAKWATER.top);
  }
  const [up, out] = BREAKWATER.legs as [(typeof BREAKWATER.legs)[number], (typeof BREAKWATER.legs)[number]];
  const along = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
  kit.add(CONCRETE, tetrapods([
    ...along(516, 546, 3).map((x) => [x, out.minZ - 2.5] as const), // the seaward face of the head leg
    ...along(-444, -424, 4).map((z) => [up.maxX + 1.5, z] as const), // the outer face of the corner leg, north of the head leg
  ]));
}

/** Timber finger piers on piles, and a boat moored in each gap. */
function basin(kit: Kit) {
  const { width, minZ, maxZ } = BASIN;
  for (const x of BASIN.piers) {
    kit.box(TIMBER, x, x + width, GROUND, GROUND + 0.35, minZ, maxZ);
    for (const z of [minZ + 1, maxZ - 1]) for (const px of [x + 0.5, x + width - 0.5]) kit.post(DARK, px, z, -1.5, GROUND, 0.15, 6);
  }
  for (const x of BASIN.piers.slice(0, -1)) {
    kit.box(0xf5f5f0, x + width + 3, x + width + 3 + 1.6, GROUND - 0.3, GROUND + 0.7, -431, -424);
    kit.box(RED, x + width + 3, x + width + 3 + 1.6, GROUND + 0.1, GROUND + 0.35, -431, -424);
  }
}

export function cargoPortConcept(kit: Kit) {
  breakwater(kit);
  basin(kit);
  // Portal gantry: four legs and a beam across the tracks.
  for (const x of GANTRY.x) {
    for (const z of GANTRY.z) {
      kit.post(RED, x, z, GROUND, GROUND + GANTRY.height, 0.6, 6);
      kit.solid('PROP_CargoGantry', x - 0.6, x + 0.6, z - 0.6, z + 0.6, GANTRY.height);
    }
  }
  kit.box(RED, GANTRY.x[0]! - 1, GANTRY.x[1]! + 1, GROUND + GANTRY.height - 0.6, GROUND + GANTRY.height, GANTRY.z[1]!, GANTRY.z[0]!);
  kit.box(DARK, GANTRY.x[0]! - 2, GANTRY.x[1]! + 2, GROUND + GANTRY.height, GROUND + GANTRY.height + 0.6, -391, -387);

  // Lighthouse on the breakwater head: five stripes of red and white, a gold lantern and a dark cap.
  const { x, z } = LIGHTHOUSE;
  const base = GROUND + BREAKWATER.top;
  for (let i = 0; i < 5; i++) kit.post(i % 2 ? RED : WHITE, x, z, base + i * 3, base + (i + 1) * 3, 2.4 - i * 0.25, 16);
  kit.post(GOLD, x, z, base + 15.2, base + 16.8, 1, 12);
  kit.add(DARK, new ConeGeometry(1.5, 1.4, 12).translate(x, base + 17.5, z));
  kit.solid('BLD_CargoLighthouse', x - 1.6, x + 1.6, z - 1.6, z + 1.6, 15);

  // Ferry terminal: a two-storey hall with its door to the quay.
  const t = TERMINAL;
  kit.building('BLD_FerryTerminal', 0xe9e4da, 0x2c6e7a, t.minX, t.maxX, t.minZ, t.maxZ, 2);
  kit.door((t.minX + t.maxX) / 2, t.maxZ, 1, 4);

  // Timber pallets stacked by the warehouse row.
  for (const px of [250, 254, 258, 300, 304]) kit.box(TIMBER, px, px + 1.2, GROUND, GROUND + 0.4, -232, -230.8);
}
