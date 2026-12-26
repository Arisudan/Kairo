/**
 * Junctions, their phases and the decisions drivers and walkers take from them. Pure and
 * deterministic: `worldWorker.ts` runs `IntersectionSystem` on a fixed step, and the same
 * code runs in the tests.
 */

/** One byte per signal. `OFF` is the dark half of a flashing lamp. */
export const SIGNAL = { RED: 0, YELLOW: 1, GREEN: 2, WALK: 3, OFF: 4 } as const;

/** Group 0 is traffic running east-west, group 1 north-south. */
export type Group = 0 | 1;

/** Which way a driver is heading as they reach the junction. */
export type Heading = 'east' | 'west' | 'north' | 'south';

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

export type Junction = {
  id: string;
  box: Rect;
  approaches: Heading[];
  /** Seconds: green and yellow for each group, the all-red buffer between, and the walk phase. */
  timing: { green: number; yellow: number; allRed: number; walk: number };
};

/** Layout of the state array: `STRIDE` bytes a junction. */
export const STRIDE = 4;
export const EW = 0;
export const NS = 1;
export const WALK = 2;
export const MODE = 3;

export const MODES = { AUTO: 0, PRIORITY: 1, FAULT: 2 } as const;

/** A vehicle lane's tie to one junction. */
export type LaneLink = {
  junction: number;
  group: Group;
  /** Metres along the lane, from its first waypoint, to the stop line. */
  stopAt: number;
};

export const CROSSWALK_DEPTH = 2.4;
/** From the edge of the junction back to the stop line: the crossing and a little more. */
export const STOP_SETBACK = CROSSWALK_DEPTH + 0.8;

export const groupOf = (heading: Heading): Group => (heading === 'east' || heading === 'west' ? 0 : 1);

/** The zebra crossing in front of one approach, across the whole road. */
export function crosswalk({ box }: Junction, heading: Heading): Rect {
  const d = CROSSWALK_DEPTH;
  if (heading === 'west') return { minX: box.maxX, maxX: box.maxX + d, minZ: box.minZ, maxZ: box.maxZ };
  if (heading === 'east') return { minX: box.minX - d, maxX: box.minX, minZ: box.minZ, maxZ: box.maxZ };
  if (heading === 'south') return { minX: box.minX, maxX: box.maxX, minZ: box.minZ - d, maxZ: box.minZ };
  return { minX: box.minX, maxX: box.maxX, minZ: box.maxZ, maxZ: box.maxZ + d };
}

export class IntersectionSystem {
  readonly state: Uint8Array;
  private readonly junctions: readonly Junction[];
  private readonly phase: Uint8Array;
  private readonly timer: Float32Array;
  private readonly wanted: Uint8Array;
  private readonly priority: Uint8Array;
  private clock = 0;

  constructor(junctions: readonly Junction[]) {
    this.junctions = junctions;
    this.state = new Uint8Array(junctions.length * STRIDE);
    this.phase = new Uint8Array(junctions.length);
    this.timer = new Float32Array(junctions.length);
    this.wanted = new Uint8Array(junctions.length);
    this.priority = new Uint8Array(junctions.length);
    // Stagger them, so the whole town does not change at once.
    for (let j = 0; j < junctions.length; j++) {
      this.timer[j] = (j * 4) % junctions[j].timing.green;
      this.write(j);
    }
  }

  /** `PRIORITY` gives `group` the green as soon as that is safe; `FAULT` flashes red all round. */
  override(junction: number, mode: number, group: Group = 0) {
    // A failed signal stays failed, and a road with no approach cannot be given the green.
    if (mode === MODES.PRIORITY && (this.wanted[junction] === MODES.FAULT
      || !this.junctions[junction].approaches.some((a) => groupOf(a) === group))) return;
    this.wanted[junction] = mode;
    this.priority[junction] = group;
    if (mode === MODES.FAULT) this.state[junction * STRIDE + MODE] = mode;
  }

  step(dt: number) {
    this.clock += dt;
    for (let j = 0; j < this.junctions.length; j++) {
      this.timer[j] += dt;
      const at = this.phase[j];
      // With priority, the wanted group's green is held, and other greens end at once.
      const prioritised = this.wanted[j] === MODES.PRIORITY;
      const green = at === 0 || at === 3;
      const held = prioritised && green && at === this.priority[j] * 3;
      const cut = prioritised && (green ? !held : at === 6);
      if (!held && (cut || this.timer[j] >= this.seconds(j, at))) {
        this.phase[j] = this.next(j, at);
        this.timer[j] = 0;
      }
      this.write(j);
    }
  }

  /** Phases: 0 EW green, 1 EW yellow, 2 all red, 3 NS green, 4 NS yellow, 5 all red, 6 walk, 7 all red. */
  private seconds(j: number, phase: number): number {
    const t = this.junctions[j].timing;
    if (phase === 0 || phase === 3) return t.green;
    if (phase === 1 || phase === 4) return t.yellow;
    return phase === 6 ? t.walk : t.allRed;
  }

  private next(j: number, phase: number): number {
    const crossRoad = this.junctions[j].approaches.some((a) => groupOf(a) === 1);
    let next = (phase + 1) % 8;
    if (next === 3 && !crossRoad) next = 6;
    return next;
  }

  private write(j: number) {
    const base = j * STRIDE;
    const mode = this.wanted[j];
    this.state[base + MODE] = mode;
    if (mode === MODES.FAULT) {
      const lamp = Math.floor(this.clock * 2) % 2 ? SIGNAL.OFF : SIGNAL.RED;
      this.state[base + EW] = this.state[base + NS] = this.state[base + WALK] = lamp;
      return;
    }
    const p = this.phase[j];
    this.state[base + EW] = p === 0 ? SIGNAL.GREEN : p === 1 ? SIGNAL.YELLOW : SIGNAL.RED;
    this.state[base + NS] = p === 3 ? SIGNAL.GREEN : p === 4 ? SIGNAL.YELLOW : SIGNAL.RED;
    this.state[base + WALK] = p === 6 ? SIGNAL.WALK : SIGNAL.RED;
  }
}

/** Comfortable and hardest braking, in metres a second squared. */
export const BRAKE = 3;
export const HARD_BRAKE = 6;

/** The fastest a driver may go with `room` metres left to stop in. */
export const speedFor = (room: number, cruise: number): number =>
  Math.min(cruise, Math.sqrt(2 * BRAKE * Math.max(0, room)));

/**
 * Whether a driver `room` metres short of the stop line must stop there. Over the line they
 * carry on; on yellow they carry on if they are too close to stop.
 */
export function mustStop(signal: number, room: number, speed: number): boolean {
  if (signal === SIGNAL.GREEN || room < -0.3) return false;
  if (signal === SIGNAL.YELLOW) return (speed * speed) / (2 * HARD_BRAKE) <= room;
  return true;
}

type Point = { x: number; z: number };

/** Metres from a closed lane's first waypoint to each of its waypoints, then once right round. */
export function laneLengths(points: readonly Point[]): number[] {
  const lengths = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return lengths;
}

/** Finds where a closed lane enters each junction, and so where it must stop. */
export function linkLane(points: readonly Point[], junctions: readonly Junction[]): LaneLink[] {
  const links: LaneLink[] = [];
  const lengths = laneLengths(points);
  const total = lengths[points.length];
  const inside = (box: Rect, x: number, z: number) => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const span = lengths[i + 1] - lengths[i];
    const steps = Math.max(1, Math.ceil(span / 0.25));
    for (let k = 0; k < steps; k++) {
      const at = (t: number): [number, number] => [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
      const [fx, fz] = at(k / steps);
      const [tx, tz] = at((k + 1) / steps);
      junctions.forEach(({ box }, junction) => {
        if (inside(box, fx, fz) || !inside(box, tx, tz)) return;
        const group: Group = Math.abs(b.x - a.x) > Math.abs(b.z - a.z) ? 0 : 1;
        const stopAt = (lengths[i] + (span * k) / steps - STOP_SETBACK + total) % total;
        links.push({ junction, group, stopAt });
      });
    }
  }
  return links;
}

/** True when stepping from `from` to `to` would enter a crossing that is not showing walk. */
export function waitsAtKerb(
  crossings: readonly (Rect & { junction: number })[], state: Uint8Array, from: Point, to: Point,
): boolean {
  const within = (c: Rect, p: Point) => p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ;
  for (const c of crossings) {
    // Already on it: finish crossing.
    if (within(c, to) && !within(c, from)) return state[c.junction * STRIDE + WALK] !== SIGNAL.WALK;
  }
  return false;
}
