/**
 * The police headquarters: a walled four-storey block from `Kit.building`, with a blue band and a
 * glazed entrance canopy on its south forecourt, a flagpole, and lamps.
 */
import type { Kit } from './Districts.ts';
import { POLICE_HQ } from '../../data/policePlan.ts';

const WALL = 0xe9e6dc, ROOF = 0x3b4650, BLUE = 0x1f4e79, GLASS = 0x2c6e7a, STEEL = 0x8a8f96, WHITE = 0xf5f5f0;
const GROUND = 0.155;
const STOREY = 3.3;

export function policeHeadquarters(kit: Kit) {
  const { minX, maxX, minZ, maxZ, storeys } = POLICE_HQ;
  const top = GROUND + storeys * STOREY;
  kit.building('BLD_PoliceHQ', WALL, ROOF, minX, maxX, minZ, maxZ, storeys);
  // A blue band along the top floor's front, and a glass band over the entrance.
  kit.box(BLUE, minX + 4, maxX - 4, top - 1.2, top - 0.5, minZ - 0.45, minZ - 0.1);
  kit.box(GLASS, minX + 4, maxX - 4, GROUND + 0.4, GROUND + 3.0, maxZ - 0.1, maxZ + 0.02);
  // The entrance canopy on the south forecourt, on two white columns.
  const cx = (minX + maxX) / 2;
  kit.box(BLUE, cx - 5, cx + 5, GROUND + 3.2, GROUND + 3.6, maxZ, maxZ + 4);
  for (const x of [cx - 4.5, cx + 4.5]) kit.post(WHITE, x, maxZ + 3.5, GROUND, GROUND + 3.2, 0.18);
  // A flagpole on the north-west corner, with a blue flag.
  kit.post(STEEL, minX + 3, minZ + 3, GROUND, GROUND + 14, 0.09, 6);
  kit.box(BLUE, minX + 3.2, minX + 5.2, GROUND + 11, GROUND + 13.5, minZ + 3, minZ + 3.05);
}
