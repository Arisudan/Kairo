/**
 * The concept's hero props for the cargo port, built in code: a red portal gantry over the goods
 * tracks, a red-and-white lighthouse on the quay's east edge, a ferry terminal, and timber pallets.
 * All sit inside the cargo land and clear of the freight spots (`data/portPlan.ts`).
 */
import { ConeGeometry } from 'three';
import type { Kit } from './Districts.ts';

const GROUND = 0.155;
const RED = 0xc4452f, WHITE = 0xf5f5f0, TIMBER = 0xb88b5a, DARK = 0x33373d, GOLD = 0xffe6a8;

/** The gantry's legs stand either side of the goods tracks (z −380 and −396), never on them. */
export const GANTRY = { x: [301, 307], z: [-372, -404], height: 14.4 };
/** The lighthouse on the east quay edge. */
export const LIGHTHOUSE = { x: 512, z: -300 };
/** The ferry terminal in the south-east corner of the land. */
export const TERMINAL = { minX: 478, maxX: 512, minZ: -258, maxZ: -234 };

export function cargoPortConcept(kit: Kit) {
  // Portal gantry: four legs and a beam across the tracks.
  for (const x of GANTRY.x) {
    for (const z of GANTRY.z) {
      kit.post(RED, x, z, GROUND, GROUND + GANTRY.height, 0.6, 6);
      kit.solid('PROP_CargoGantry', x - 0.6, x + 0.6, z - 0.6, z + 0.6, GANTRY.height);
    }
  }
  kit.box(RED, GANTRY.x[0]! - 1, GANTRY.x[1]! + 1, GROUND + GANTRY.height - 0.6, GROUND + GANTRY.height, GANTRY.z[1]!, GANTRY.z[0]!);
  kit.box(DARK, GANTRY.x[0]! - 2, GANTRY.x[1]! + 2, GROUND + GANTRY.height, GROUND + GANTRY.height + 0.6, -391, -387);

  // Lighthouse: five stripes of red and white, a gold lantern and a dark cap.
  const { x, z } = LIGHTHOUSE;
  for (let i = 0; i < 5; i++) kit.post(i % 2 ? RED : WHITE, x, z, GROUND + i * 3, GROUND + (i + 1) * 3, 2.4 - i * 0.25, 16);
  kit.post(GOLD, x, z, 15.2, 16.8, 1, 12);
  kit.add(DARK, new ConeGeometry(1.5, 1.4, 12).translate(x, 17.5, z));
  kit.solid('BLD_CargoLighthouse', x - 1.6, x + 1.6, z - 1.6, z + 1.6, 15);

  // Ferry terminal: a two-storey hall with its door to the quay.
  const t = TERMINAL;
  kit.building('BLD_FerryTerminal', 0xe9e4da, 0x2c6e7a, t.minX, t.maxX, t.minZ, t.maxZ, 2);
  kit.door((t.minX + t.maxX) / 2, t.maxZ, 1, 4);

  // Timber pallets stacked by the warehouse row.
  for (const px of [250, 254, 258, 300, 304]) kit.box(TIMBER, px, px + 1.2, GROUND, GROUND + 0.4, -232, -230.8);
}
