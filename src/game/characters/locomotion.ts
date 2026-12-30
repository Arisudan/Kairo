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

/** How long a fresh explorer can sprint, and how long it takes to get the breath back, in seconds. */
export const SPRINT_SECONDS = 14;
export const REST_SECONDS = 6;

/** Breath from 0 to 1. Once it is all gone there is no running until a quarter is back. */
export function stamina(level: number, spent: boolean, running: boolean, dt: number): { level: number; spent: boolean } {
  const next = Math.max(0, Math.min(1, level + (running && !spent ? -dt / SPRINT_SECONDS : dt / REST_SECONDS)));
  return { level: next, spent: next === 0 || (spent && next < 0.25) };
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

/**
 * Picks the walking clip for a ground speed and plays it fast enough that planted feet stay put.
 * Divisors are each clip's own ground speed, measured from the foot bones of the shipped models.
 */
export function gait(speed: number): { clip: 'Player_Walk' | 'Player_FastWalk' | 'Player_Run'; timeScale: number } {
  const clamp = (v: number) => Math.max(0.5, Math.min(1.45, v));
  if (speed > 4.2) return { clip: 'Player_Run', timeScale: clamp(speed / 4.35) };
  if (speed > 2.3) return { clip: 'Player_FastWalk', timeScale: clamp(speed / 2.8) };
  return { clip: 'Player_Walk', timeScale: clamp(speed / 1.73) };
}
