/** Pure movement maths shared by the player and residents. No three.js imports, so Node can test it. */

export type Point = { x: number; z: number };

/** Character rigs face +Z, so this is the yaw that looks along (dx, dz). */
export const headingTo = (dx: number, dz: number): number => Math.atan2(dx, dz);

/** Shortest signed angle from one yaw to another. */
export const angleDiff = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Eases toward a yaw, never faster than maxRate radians per second. */
export function turnToward(yaw: number, target: number, dt: number, maxRate: number, ease = 14): number {
  const step = angleDiff(yaw, target) * (1 - Math.exp(-ease * dt));
  return yaw + Math.max(-maxRate * dt, Math.min(maxRate * dt, step));
}

/** Changes speed by at most accel (or decel, when slowing) per second. */
export function approachSpeed(speed: number, target: number, dt: number, accel: number, decel: number): number {
  return target > speed ? Math.min(target, speed + accel * dt) : Math.max(target, speed - decel * dt);
}

/** Share of full speed allowed while the body is still turning toward where it wants to go. */
export const alignment = (yaw: number, target: number): number => Math.max(0, Math.cos(angleDiff(yaw, target)));

/**
 * Bends a unit heading around neighbours: push apart and pass on the right.
 * The result always keeps some progress toward the goal, so two walkers cannot lock up.
 */
export function steerAround(self: Point, dirX: number, dirZ: number, others: Point[], radius = 1.35): [number, number] {
  let vx = dirX;
  let vz = dirZ;
  for (const o of others) {
    const ox = self.x - o.x;
    const oz = self.z - o.z;
    const d = Math.hypot(ox, oz);
    if (d <= 0.01 || d >= radius) continue;
    const push = (radius - d) / radius;
    const radial = d < radius * 0.55 ? 1.8 : 0.95;
    vx += (ox / d) * push * radial + (-oz / d) * push * 0.95;
    vz += (oz / d) * push * radial + (ox / d) * push * 0.95;
  }
  const along = vx * dirX + vz * dirZ;
  if (along < 0.25) {
    vx += dirX * (0.25 - along);
    vz += dirZ * (0.25 - along);
  }
  const len = Math.hypot(vx, vz) || 1;
  return [vx / len, vz / len];
}

/** Drops waypoints that can be skipped in a straight, unobstructed line. */
export function smoothPath<T extends Point>(start: Point, path: T[], isClear: (a: Point, b: Point) => boolean): T[] {
  const out: T[] = [];
  let from: Point = start;
  for (let i = 0; i < path.length; i++) {
    if (i + 1 < path.length && isClear(from, path[i + 1])) continue;
    out.push(path[i]);
    from = path[i];
  }
  return out;
}
