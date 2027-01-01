/**
 * Doors as data: what each one is, who may pass, and where its leaves are this instant. Pure and
 * deterministic, with no Three.js or Rapier: meshes follow `leaves()`, and collision follows
 * `boxes()`, which is worked out from the same leaf positions so the two cannot drift apart.
 *
 * A door's own axes: `u` runs across the opening, `v` through it. `yaw` turns them as it does a
 * vehicle footprint, so at yaw 0 the opening spans x and is walked through along z. Hinged leaves
 * swing towards +v, and an emergency door's push bar is on the -v side.
 */
import type { Footprint } from '../vehicles/footprint.ts';

export type DoorKind = 'automatic' | 'boarding' | 'restricted' | 'cargo' | 'emergency';
/** `blocked`: something stands where a leaf has to go. */
export type DoorState = 'closed' | 'opening' | 'open' | 'closing' | 'locked' | 'blocked';
export type DoorEventType = 'opening' | 'open' | 'closing' | 'closed' | 'blocked' | 'locked' | 'unlocked' | 'denied' | 'alarm';
export type DoorEvent = { type: DoorEventType; id: string; actor?: string };

export type DoorSpec = {
  id: string;
  kind: DoorKind;
  /** The middle of the opening, `y` at its sill. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  thickness: number;
  /** `slide` runs one or two leaves into the wall; `hinge` swings one through a right angle. */
  motion: 'slide' | 'hinge';
  leaves: 1 | 2;
  /** Seconds from shut to open. */
  travel: number;
  /** Seconds it stays open once nobody is holding it. */
  hold: number;
  /** `sensor` opens for anyone allowed who comes near; `manual` only when asked. */
  activation: 'sensor' | 'manual';
  /** How far in front of and behind the opening the sensor sees. */
  sensorDepth: number;
  /** What an actor must carry. Absent, anyone may pass. */
  clearance?: string;
  /** Always opens from the -v side, locked or not, and sounds an alarm. */
  freeEgress?: boolean;
};

/** Anyone or anything a door has to notice: the player, a person, a cart. */
export type Actor = { id: string; x: number; y: number; z: number; radius: number; credentials?: readonly string[] };
export type AccessPolicy = (actor: Actor, door: DoorSpec) => boolean;
export type DoorBox = Footprint & { y0: number; y1: number };
export type Request = { ok: true } | { ok: false; reason: 'unknown' | 'locked' | 'denied' };
export type DoorSave = Record<string, { locked: boolean; open: number }>;

type Preset = Omit<DoorSpec, 'id' | 'kind' | 'x' | 'y' | 'z' | 'yaw'>;

export const DOOR_PRESETS: Readonly<Record<DoorKind, Preset>> = {
  automatic: { width: 3, height: 3, thickness: 0.12, motion: 'slide', leaves: 2, travel: 0.9, hold: 2, activation: 'sensor', sensorDepth: 2.5 },
  boarding: { width: 1.8, height: 2.6, thickness: 0.1, motion: 'slide', leaves: 2, travel: 1.2, hold: 3, activation: 'sensor', sensorDepth: 1.8, clearance: 'boarding-pass' },
  restricted: { width: 1.2, height: 2.4, thickness: 0.1, motion: 'hinge', leaves: 1, travel: 0.8, hold: 3, activation: 'manual', sensorDepth: 0, clearance: 'staff' },
  cargo: { width: 10, height: 5, thickness: 0.3, motion: 'slide', leaves: 2, travel: 5, hold: 4, activation: 'sensor', sensorDepth: 12, clearance: 'staff' },
  emergency: { width: 1.4, height: 2.4, thickness: 0.12, motion: 'hinge', leaves: 1, travel: 0.6, hold: 4, activation: 'manual', sensorDepth: 0, clearance: 'staff', freeEgress: true },
};

export function door(kind: DoorKind, at: Pick<DoorSpec, 'id' | 'x' | 'z'> & Partial<DoorSpec>): DoorSpec {
  return { ...DOOR_PRESETS[kind], y: 0, yaw: 0, ...at, kind };
}

const byClearance: AccessPolicy = (actor, spec) => !spec.clearance || (actor.credentials?.includes(spec.clearance) ?? false);

/** Longest step taken at once, so that a slow frame cannot carry a leaf through somebody. */
const STEP = 1 / 30;
/** A hinged leaf is out of the way from here on. */
const SWUNG = 0.9;

type Door = {
  spec: DoorSpec;
  /** 0 shut, 1 open. */
  at: number;
  state: DoorState;
  /** Where it is heading. */
  goal: 0 | 1;
  locked: boolean;
  wait: number;
  turnedAway: Set<string>;
};

const local = (s: DoorSpec, p: { x: number; z: number }) => {
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  return { u: dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), v: dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw) };
};

const level = (s: DoorSpec, a: Actor) => a.y < s.y + s.height && a.y + 1.8 > s.y;

/** How deep `a` is into a box; 0 or less when clear of it. */
function into(box: DoorBox, a: Actor): number {
  const dx = a.x - box.x;
  const dz = a.z - box.z;
  const u = Math.abs(dx * Math.cos(box.yaw) - dz * Math.sin(box.yaw)) - box.halfWidth;
  const v = Math.abs(dx * Math.sin(box.yaw) + dz * Math.cos(box.yaw)) - box.halfLength;
  return u <= 0 && v <= 0 ? a.radius - Math.max(u, v) : a.radius - Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

/** The leaves of a door standing `at` of the way open. */
function leafBoxes(s: DoorSpec, at: number): DoorBox[] {
  const cos = Math.cos(s.yaw);
  const sin = Math.sin(s.yaw);
  const box = (u: number, v: number, yaw: number, halfWidth: number): DoorBox => ({
    x: s.x + u * cos + v * sin, z: s.z - u * sin + v * cos, yaw, halfWidth, halfLength: s.thickness / 2, y0: s.y, y1: s.y + s.height,
  });
  if (s.motion === 'hinge') {
    const turn = (at * Math.PI) / 2;
    const half = s.width / 2;
    return [box(-half + Math.cos(turn) * half, Math.sin(turn) * half, s.yaw - turn, half)];
  }
  const wide = s.width / s.leaves;
  if (s.leaves === 1) return [box(at * wide, 0, s.yaw, wide / 2)];
  return [-1, 1].map((side) => box(side * (wide / 2 + at * wide), 0, s.yaw, wide / 2));
}

export class DoorSystem {
  private readonly doors = new Map<string, Door>();
  private readonly listeners = new Set<(e: DoorEvent) => void>();
  private readonly allows: AccessPolicy;

  constructor(specs: readonly DoorSpec[], policy: AccessPolicy = byClearance) {
    this.allows = policy;
    for (const spec of specs) {
      if (this.doors.has(spec.id)) throw new Error(`Two doors are called ${spec.id}`);
      if (!(spec.width > 0 && spec.height > 0 && spec.thickness > 0 && spec.travel > 0 && spec.hold >= 0)) throw new Error(`Door ${spec.id} has an impossible size or timing`);
      this.doors.set(spec.id, { spec, at: 0, state: 'closed', goal: 0, locked: false, wait: 0, turnedAway: new Set() });
    }
  }

  /** For sounds, lamps and messages. Returns the way to stop listening. */
  on(listener: (e: DoorEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get ids() {
    return [...this.doors.keys()];
  }

  state(id: string): DoorState | null {
    return this.doors.get(id)?.state ?? null;
  }

  /** How far open, 0 to 1. */
  openness(id: string) {
    return this.doors.get(id)?.at ?? 0;
  }

  /** Where the leaves stand now, for the meshes. */
  leaves(id: string): DoorBox[] {
    const d = this.doors.get(id);
    return d ? leafBoxes(d.spec, d.at) : [];
  }

  /** Every leaf, as boxes to run into. */
  boxes(): DoorBox[] {
    return [...this.doors.values()].flatMap((d) => leafBoxes(d.spec, d.at));
  }

  /** The openings `actor` cannot get through at all, for route finding. */
  barriers(actor: Actor): DoorBox[] {
    return [...this.doors.values()]
      .filter((d) => d.at < 1 && !this.mayOpen(d, actor))
      .flatMap((d) => leafBoxes({ ...d.spec, motion: 'slide', leaves: 1 }, 0));
  }

  /** True when the gap is wide enough for `actor` to walk through now. */
  passable(id: string, actor: Actor): boolean {
    const d = this.doors.get(id);
    if (!d) return false;
    const gap = d.spec.motion === 'slide' ? d.spec.width * d.at : d.at >= SWUNG ? d.spec.width - d.spec.thickness : 0;
    return gap >= actor.radius * 2;
  }

  /** Asks a door to open, as pressing its button or push bar does. */
  request(id: string, actor: Actor): Request {
    const d = this.doors.get(id);
    if (!d) return { ok: false, reason: 'unknown' };
    if (!this.mayOpen(d, actor)) {
      this.emit('denied', d, actor.id);
      return { ok: false, reason: d.locked ? 'locked' : 'denied' };
    }
    const shut = d.at === 0;
    this.drive(d, 1);
    d.wait = d.spec.hold;
    if (shut && this.egress(d, actor)) this.emit('alarm', d, actor.id);
    return { ok: true };
  }

  /** A door that is not shut runs shut first, and locks when it gets there. */
  lock(id: string): boolean {
    const d = this.doors.get(id);
    if (!d || d.locked) return false;
    d.locked = true;
    if (d.at === 0) {
      // Also drops an opening that was asked for but has not moved yet.
      d.goal = 0;
      d.state = 'locked';
    } else this.drive(d, 0);
    this.emit('locked', d);
    return true;
  }

  unlock(id: string): boolean {
    const d = this.doors.get(id);
    if (!d || !d.locked) return false;
    d.locked = false;
    if (d.state === 'locked') d.state = 'closed';
    this.emit('unlocked', d);
    return true;
  }

  /** `actors` is everyone near enough to matter: they work the sensors and are never shut on. */
  update(dt: number, actors: readonly Actor[] = []) {
    if (!(dt > 0)) return;
    for (let left = Math.min(dt, 1); left > 1e-9; left -= STEP) {
      for (const d of this.doors.values()) this.advance(d, Math.min(left, STEP), actors);
    }
  }

  /** What is worth keeping between sessions. */
  serialize(): DoorSave {
    return Object.fromEntries([...this.doors].map(([id, d]) => [id, { locked: d.locked, open: d.at }]));
  }

  /** Takes a save from any version: unknown doors and damaged entries are passed over. */
  restore(save: unknown) {
    if (!save || typeof save !== 'object') return;
    for (const [id, d] of this.doors) {
      const entry = (save as Record<string, unknown>)[id] as Partial<DoorSave[string]> | null | undefined;
      if (!entry || typeof entry.locked !== 'boolean' || !Number.isFinite(entry.open)) continue;
      d.locked = entry.locked;
      d.at = Math.min(1, Math.max(0, entry.open!));
      d.goal = d.at > 0 && !d.locked ? 1 : 0;
      d.state = d.at === 1 ? 'open' : d.at > 0 ? (d.goal ? 'opening' : 'closing') : d.locked ? 'locked' : 'closed';
      d.wait = d.spec.hold;
      d.turnedAway.clear();
    }
  }

  private egress(d: Door, actor: Actor) {
    return !!d.spec.freeEgress && local(d.spec, actor).v < 0;
  }

  private mayOpen(d: Door, actor: Actor) {
    return this.egress(d, actor) || (!d.locked && this.allows(actor, d.spec));
  }

  private emit(type: DoorEventType, d: Door, actor?: string) {
    for (const listener of this.listeners) listener({ type, id: d.spec.id, actor });
  }

  private drive(d: Door, goal: 0 | 1) {
    d.goal = goal;
    if (d.at === goal) return;
    const state = goal ? 'opening' : 'closing';
    // A blocked door keeps saying so until it can move again.
    if (d.state === state || d.state === 'blocked') return;
    d.state = state;
    this.emit(state, d);
  }

  private advance(d: Door, dt: number, actors: readonly Actor[]) {
    const s = d.spec;
    const near = actors.filter((a) => level(s, a));
    const doorway = near.filter((a) => {
      const { u, v } = local(s, a);
      const behind = s.thickness / 2 + a.radius;
      // A hinged leaf also needs the floor it sweeps on its way shut.
      const ahead = s.motion === 'hinge' ? s.width + a.radius : behind;
      return Math.abs(u) < s.width / 2 && v > -behind && v < ahead;
    });
    // Only a load or a teleport can leave someone inside a shut leaf: let them out.
    const trapped = d.at === 0 && doorway.some((a) => Math.abs(local(s, a).v) < s.thickness / 2);

    let held = false;
    if (s.activation === 'sensor') {
      const seen = new Set<string>();
      for (const a of near) {
        const { u, v } = local(s, a);
        if (Math.abs(u) > s.width / 2 + a.radius || Math.abs(v) > s.sensorDepth) continue;
        seen.add(a.id);
        if (this.mayOpen(d, a)) held = true;
        else if (!d.turnedAway.has(a.id)) this.emit('denied', d, a.id);
      }
      d.turnedAway = seen;
    }

    if (trapped || held) {
      d.wait = s.hold;
      this.drive(d, 1);
    } else if (d.goal === 1 && d.at === 1) {
      d.wait -= dt;
      if (d.wait <= 0 && !doorway.length) this.drive(d, 0);
    }

    if (d.at === d.goal) return;
    if (d.goal === 0 && doorway.length) {
      if (d.state !== 'blocked') {
        d.state = 'blocked';
        this.emit('blocked', d, doorway[0]!.id);
      }
      // A locked door waits where it is for the way to clear, and does not open again.
      if (!d.locked) {
        d.goal = 1;
        d.wait = s.hold;
      }
      return;
    }

    const next = d.goal ? Math.min(1, d.at + dt / s.travel) : Math.max(0, d.at - dt / s.travel);
    const now = leafBoxes(s, d.at);
    const then = leafBoxes(s, next);
    const hit = near.find((a) => then.some((box, i) => {
      const depth = into(box, a);
      return depth > 0 && depth > into(now[i]!, a) + 1e-6;
    }));
    if (hit) {
      if (d.state !== 'blocked') {
        d.state = 'blocked';
        this.emit('blocked', d, hit.id);
      }
      return;
    }

    const moving = d.goal ? 'opening' : 'closing';
    if (d.state !== moving) {
      d.state = moving;
      this.emit(moving, d);
    }
    d.at = next;
    if (d.at !== d.goal) return;
    d.state = d.goal ? 'open' : d.locked ? 'locked' : 'closed';
    this.emit(d.goal ? 'open' : 'closed', d);
  }
}
