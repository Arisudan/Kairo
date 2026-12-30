/** Where a vehicle stands on the ground: its middle, heading and half sizes in metres. */
export type Footprint = { x: number; z: number; yaw: number; halfWidth: number; halfLength: number };

/** Half the size of a footprint measured along the unit direction (ax, az). */
export function reach(f: Footprint, ax: number, az: number): number {
  const sin = Math.sin(f.yaw);
  const cos = Math.cos(f.yaw);
  return Math.abs(ax * sin + az * cos) * f.halfLength + Math.abs(ax * cos - az * sin) * f.halfWidth;
}

/**
 * How far two footprints are into each other, in metres; 0 or less when they are apart.
 * Separating axes of two rectangles: the two directions of each.
 */
export function overlap(a: Footprint, b: Footprint): number {
  let least = Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const ax = Math.sin(yaw);
    const az = Math.cos(yaw);
    least = Math.min(least, reach(a, ax, az) + reach(b, ax, az) - Math.abs((b.x - a.x) * ax + (b.z - a.z) * az));
  }
  return least;
}

/** True when the point is over the front half of `f`, or within `gap` metres beyond its nose. */
export function inPath(f: Footprint, x: number, z: number, gap: number): boolean {
  const sin = Math.sin(f.yaw);
  const cos = Math.cos(f.yaw);
  const ahead = (x - f.x) * sin + (z - f.z) * cos;
  // Just wider than the car: whoever steps out of its standing box (CAR_CLEARANCE) is clear.
  return ahead > 0 && ahead < f.halfLength + gap && Math.abs((x - f.x) * cos - (z - f.z) * sin) < f.halfWidth + 0.25;
}
