/** The underground station north of the railway: its ground, where the models sit, and its walls. In metres. */
export const HALL_LAND = { minX: -320, maxX: -54, minZ: -186, maxZ: -146 };
/**
 * The station model's origin. The train runs along the north side so the camera, which looks north,
 * sees across the platform to it; the way in is at the east end and the tunnel leaves the west.
 */
export const STATION = { x: -177, z: -168 };
/** The running tunnel, and how much the small model is enlarged. */
export const TUNNEL = { x: -189.3, z: -169.6, scale: 1.6 };

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
const { x, z } = STATION;
const box = (minX: number, maxX: number, minZ: number, maxZ: number): Box => ({ minX, maxX, minZ, maxZ });

export const STATION_WALLS: Box[] = [
  box(x + 11, x + 107, z + 5.5, z + 6.2), // behind the platform
  box(x - 12, x + 11, z + 8.5, z + 9.2), // behind the far hall
  box(x + 11, x + 11.5, z + 5.5, z + 8.5),
  box(x, x + 111, z - 3.6, z), // the standing train
  box(x - 12, x, z - 0.5, z),
  box(x - 13, x - 12, z, z + 8.5), // the far end
  // Columns down the platform.
  ...Array.from({ length: 19 }, (_, i) => box(x + 14 + i * 5 - 0.25, x + 14 + i * 5 + 0.25, z + 4.55, z + 5.05)),
];
