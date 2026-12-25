/**
 * Ground height, in metres above the flat ground. Raised ground is a line of dunes on the
 * beach and a viewpoint hill in the west park; everywhere else is flat. Walking, the camera
 * and the drawn ground read this. Physics keeps its flat slabs, and cars are kept off it.
 */
export type Mound = { x: number; z: number; rx: number; rz: number; height: number };

/** Between the beach huts and the umbrellas, clear of both. */
export const BEACH_DUNES: Mound[] = [
  { x: -60, z: 38, rx: 9, rz: 4.5, height: 1.2 },
  { x: -34, z: 38, rx: 7, rz: 4.5, height: 0.9 },
  { x: -12, z: 37.5, rx: 8, rz: 4.5, height: 1.3 },
  { x: 10, z: 38, rx: 6, rz: 4, height: 0.8 },
];

/** The viewpoint hill in the park south of the hospital. */
export const PARK_HILL: Mound = { x: -82, z: 5.5, rx: 24, rz: 12.5, height: 4 };

export const MOUNDS: readonly Mound[] = [...BEACH_DUNES, PARK_HILL];

/** A smooth mound: level at the crest and where it meets the flat, so nothing steps. */
export const moundHeight = (m: Mound, x: number, z: number): number => {
  const d = ((x - m.x) / m.rx) ** 2 + ((z - m.z) / m.rz) ** 2;
  return d >= 1 ? 0 : m.height * (1 - d) ** 2;
};

export const terrainHeight = (x: number, z: number): number => {
  let height = 0;
  for (const m of MOUNDS) height = Math.max(height, moundHeight(m, x, z));
  return height;
};

/** True when a circle of radius `pad` touches the box round a mound. */
export const isOnRaisedGround = (x: number, z: number, pad = 0): boolean =>
  MOUNDS.some((m) => Math.abs(x - m.x) < m.rx + pad && Math.abs(z - m.z) < m.rz + pad);
