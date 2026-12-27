/**
 * The shape of the terminal's roofs. Each hall has one shell: an arch along the building that
 * also turns up towards the runway and the road, so its timber underside is seen from outside.
 */
import { HALLS, TERMINAL } from '../../data/airportPlan.ts';

export type Hall = {
  id: string;
  /** The walls. */
  minX: number;
  maxX: number;
  /** The shell, which reaches past them. */
  roof0: number;
  roof1: number;
};

const MID_Z = (TERMINAL.minZ + TERMINAL.maxZ) / 2;
const HALF = (TERMINAL.maxZ - TERMINAL.minZ) / 2;

export const ROOFS: Hall[] = HALLS.map((h) => ({
  ...h, ...(h.id === 'centre' ? { roof0: h.minX - 9, roof1: h.maxX + 9 } : h.id === 'west' ? { roof0: h.minX - 9, roof1: h.maxX + 7 } : { roof0: h.minX - 7, roof1: h.maxX + 9 }),
}));

/** How far along the shell, from -1 at one end to 1 at the other. */
const along = (h: Hall, x: number) => Math.max(-1, Math.min(1, (2 * (x - h.roof0)) / (h.roof1 - h.roof0) - 1));
const arch = (h: Hall, x: number) => Math.cos((along(h, x) * Math.PI) / 2);

/** How far the canopy reaches out from the wall. */
export const reach = (h: Hall, x: number) => (h.id === 'centre' ? 3 + 7.5 * Math.sqrt(arch(h, x)) : 2.5 + 5 * Math.sqrt(arch(h, x)));

export function roofTop(h: Hall, x: number, z: number) {
  const across = Math.abs(z - MID_Z) / HALF;
  const crown = h.id === 'centre' ? 12.6 + 9.4 * arch(h, x) : 9.6 + 4.6 * arch(h, x);
  return crown + 2 * across * across;
}

/** The underside: a metre and more of structure in the middle, thinning to the edge. */
export function roofUnder(h: Hall, x: number, z: number) {
  const out = Math.abs(z - MID_Z) / (HALF + reach(h, x));
  return roofTop(h, x, z) - 0.6 - 0.7 * (1 - out ** 4);
}

/** The hall whose walls stand at `x`. */
export const hallAt = (x: number) => ROOFS.find((h) => x >= h.minX && x <= h.maxX) ?? ROOFS[1]!;
export { HALF, MID_Z };
