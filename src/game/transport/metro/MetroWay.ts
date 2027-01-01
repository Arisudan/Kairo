/**
 * Everything a metro line runs on: the concrete viaduct and its piers, slab track with sleepers
 * and fastenings, and the overhead wire on its masts from end to end.
 */
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { along, type Path } from '../RailSim.ts';
import type { Looks } from './looks.ts';
import { Shape, type P3 } from './shape.ts';

const CONCRETE = 0xb3b2ad, PALE = 0xc6c5bf, SLAB = 0x8f8f8b, RAIL = 0x8a8178, HEAD = 0xc3c8cc, MAST = 0x3e444c, WIRE_GREY = 0x3a3d41, INSULATOR = 0x8a3b2a, HANDRAIL = 0x707880;
/** From the middle of the track to the middle of each running rail: standard gauge. */
export const HALF_GAUGE = 0.7535;
/** The contact wire, and the wire that carries it, above the rail. */
const CONTACT = 5;
const CARRIER = 6.15;
const MAST_EVERY = 26;
/** Drawing is split into stretches this long, so that what is out of sight costs nothing. */
const STRETCH = 90;

export type Frame = { s: number; x: number; y: number; z: number; yaw: number; right: readonly [number, number] };
export function frameAt(line: Path, s: number): Frame {
  // The heading is taken over a short chord, so that it turns evenly through a curve.
  const a = along(line, line.closed ? s - 0.6 : Math.max(0, s - 0.6));
  const b = along(line, line.closed ? s + 0.6 : Math.min(line.total, s + 0.6));
  const at = along(line, s);
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  return { s, x: at.x, y: at.y, z: at.z, yaw, right: [-Math.cos(yaw), Math.sin(yaw)] };
}
export function framesOf(line: Path, from: number, to: number, step = 3): Frame[] {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => frameAt(line, from + ((to - from) * i) / n));
}
/** A place `v` metres to the right of a frame and `up` above it. */
export const off = (f: Frame, v: number, up = 0): P3 => [f.x + f.right[0] * v, f.y + up, f.z + f.right[1] * v];

/** Runs an outline of [v, up] corners, clockwise seen from behind, along the frames. */
export function sweep(to: Shape, hex: number, frames: readonly Frame[], outline: (f: Frame) => readonly (readonly [number, number])[], capped = false) {
  const rings = frames.map((f) => outline(f).map((p) => off(f, p[0], p[1])));
  for (let i = 1; i < rings.length; i++) {
    const from = rings[i - 1]!;
    const on = rings[i]!;
    for (let k = 0; k < from.length; k++) {
      const j = (k + 1) % from.length;
      to.quad(hex, from[j]!, on[j]!, on[k]!, from[k]!);
    }
  }
  if (!capped) return;
  for (const [ring, way] of [[rings[0]!, 1], [rings.at(-1)!, -1]] as const) {
    for (let k = 1; k < ring.length - 1; k++) {
      if (way > 0) to.tri(hex, ring[0]!, ring[k + 1]!, ring[k]!);
      else to.tri(hex, ring[0]!, ring[k]!, ring[k + 1]!);
    }
  }
}
const block = (v0: number, v1: number, y0: number, y1: number) => [[v0, y0], [v0, y1], [v1, y1], [v1, y0]] as const;

export type WayPlan = {
  /** The middle of the viaduct. */
  centre: Path;
  from: number;
  to: number;
  /** From the middle to the outer face of the deck. */
  half: (s: number) => number;
  tracks: readonly Path[];
  /** Extra track with no wire masts of its own: crossovers. */
  links?: readonly Path[];
  /** Stretches of the middle line with no masts, girder or parapet: stations carry their own. */
  gaps?: readonly { from: number; to: number }[];
  /** Stretches with a slim deck and open railings: the bridge. */
  slim?: { from: number; to: number };
};

/** The top of the deck, below the top of the rail. */
export const DECK_DROP = 0.62;

/** A piece of the way that is still to be built, and where it is. */
type Piece = { x: number; z: number; build: () => void };

/**
 * It is made of pieces: call `layNear` for those that must be there at once and `layNext` for one more
 * of the others, so that nobody waits for the far side of the ring before they can play.
 */
export class MetroWay {
  readonly group = new Group();
  private readonly waiting: Piece[] = [];
  /** Where new meshes go: the group, or a list while they wait for their shaders. */
  private made: Object3D[] = [];
  private readonly near: { mesh: Mesh; x: number; z: number }[] = [];
  /** Where the masts stand along the middle line, for tests. */
  readonly masts: number[] = [];

  constructor(private readonly looks: Looks, plan: WayPlan) {
    this.group.name = 'MetroWay';
    for (let s = plan.from; s < plan.to - 1; s += STRETCH) {
      const to = Math.min(plan.to, s + STRETCH);
      this.later(plan.centre, (s + to) / 2, () => this.stretch(plan, s, to));
    }
    for (const track of [...plan.tracks, ...(plan.links ?? [])]) this.track(track);
    this.later(plan.centre, (plan.from + plan.to) / 2, () => this.wires(plan));
  }

  private later(line: Path, s: number, build: () => void) {
    const { x, z } = along(line, s);
    this.waiting.push({ x, z, build });
  }

  /** Builds every piece whose middle is within `reach` metres of a place. */
  layNear(x: number, z: number, reach: number) {
    for (let i = 0; i < this.waiting.length;) {
      const piece = this.waiting[i]!;
      if (Math.hypot(piece.x - x, piece.z - z) > reach) i++;
      else {
        this.waiting.splice(i, 1);
        piece.build();
      }
    }
    if (this.made.length) this.group.add(...this.made.splice(0));
  }

  /** Builds the nearest piece still missing, seen once `prepare` has its shaders; false when there is none. */
  layNext(x: number, z: number, prepare: (meshes: Object3D[]) => Promise<unknown>): boolean {
    if (!this.waiting.length) return false;
    const far = (p: Piece) => Math.hypot(p.x - x, p.z - z);
    const next = this.waiting.reduce((a, b) => (far(b) < far(a) ? b : a));
    this.waiting.splice(this.waiting.indexOf(next), 1);
    next.build();
    const meshes = this.made.splice(0);
    const show = () => { if (meshes.length) this.group.add(...meshes); };
    void prepare(meshes).then(show, show);
    return true;
  }

  private add(shape: Shape, material: Material, shadow = false): Mesh | null {
    if (shape.empty) return null;
    const mesh = new Mesh(shape.build(), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    this.made.push(mesh);
    return mesh;
  }

  /** Deck, girder and parapets. */
  private stretch({ centre, half, gaps = [], slim }: WayPlan, from: number, to: number) {
    const body = new Shape();
    const rails = new Shape();
    const cuts = [from, to, ...gaps.flatMap((g) => [g.from, g.to]), ...(slim ? [slim.from, slim.to] : [])]
      .filter((s) => s >= from && s <= to).sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [cuts[i - 1]!, cuts[i]!];
      if (b - a < 0.05) continue;
      const middle = (a + b) / 2;
      const frames = framesOf(centre, a, b);
      const d = -DECK_DROP;
      sweep(body, SLAB, frames, (f) => block(-half(f.s), half(f.s), d - 0.28, d));
      if (gaps.some((g) => middle > g.from && middle < g.to)) continue;
      const thin = slim && middle > slim.from && middle < slim.to;
      if (thin) {
        // Two edge girders and a shallow box between, faired for the wind.
        sweep(body, PALE, frames, (f) => [[-half(f.s) - 0.5, d - 0.35], [-half(f.s), d + 0.12], [half(f.s), d + 0.12], [half(f.s) + 0.5, d - 0.35], [half(f.s) - 1.4, d - 1.5], [-half(f.s) + 1.4, d - 1.5]], true);
        for (const side of [-1, 1]) this.railing(rails, frames, (f) => side * (half(f.s) - 0.1), d + 0.1);
      } else {
        // A box girder: wings, sloping webs and a flat soffit.
        sweep(body, CONCRETE, frames, (f) => {
          const h = half(f.s) - 0.03; // inside the parapets' outer faces
          return [[-h, d - 0.5], [-h, d - 0.2], [h, d - 0.2], [h, d - 0.5], [h * 0.52, d - 0.8], [h * 0.4, d - 2], [-h * 0.4, d - 2], [-h * 0.52, d - 0.8]];
        }, true);
        for (const side of [-1, 1]) {
          sweep(body, PALE, frames, (f) => {
            const [v0, v1] = [side * half(f.s), side * (half(f.s) - 0.26)].sort((p, q) => p - q) as [number, number];
            return block(v0, v1, d - 0.75, d + 0.95);
          }, true);
          this.railing(rails, frames, (f) => side * (half(f.s) - 0.13), d + 0.95, 0.5);
        }
      }
      // Cable troughs beside each parapet, and a walkway plate over them.
      for (const side of [-1, 1]) sweep(body, 0x9d9c96, frames, (f) => {
        const [v0, v1] = [side * (half(f.s) - 0.3), side * (half(f.s) - 0.85)].sort((p, q) => p - q) as [number, number];
        return block(v0, v1, d, d + 0.3);
      });
    }
    this.add(body, this.looks.concrete, true);
    this.add(rails, this.looks.metal);
  }

  private railing(to: Shape, frames: readonly Frame[], v: (f: Frame) => number, foot: number, high = 1.1) {
    for (const h of high > 1 ? [high, high * 0.66, high * 0.33] : [high]) sweep(to, HANDRAIL, frames, (f) => block(v(f) - 0.03, v(f) + 0.03, foot + h - 0.06, foot + h));
    for (const f of frames) to.bar(HANDRAIL, off(f, v(f), foot), off(f, v(f), foot + high), 0.05);
  }

  /** Two running rails on plinths, with sleepers and clips. */
  private track(line: Path) {
    for (let from = 0; from < line.total - 0.5; from += STRETCH) {
      this.later(line, Math.min(line.total, from + STRETCH / 2), () => this.trackPiece(line, from, Math.min(line.total, from + STRETCH)));
    }
  }

  private trackPiece(line: Path, from: number, to: number) {
    const spacing = 0.75;
    const frames = framesOf(line, from, to, 2.5);
    const bed = new Shape();
    const steel = new Shape();
    for (const side of [-1, 1]) {
      const g = side * HALF_GAUGE;
      sweep(bed, 0xa3a29c, frames, () => block(g - 0.36, g + 0.36, -DECK_DROP, -0.29));
      // The rail: foot, web and polished head.
      sweep(steel, RAIL, frames, () => block(g - 0.075, g + 0.075, -0.17, -0.145));
      sweep(steel, RAIL, frames, () => block(g - 0.014, g + 0.014, -0.145, -0.04));
      sweep(steel, HEAD, frames, () => block(g - 0.036, g + 0.036, -0.04, 0));
      // A joint plate now and then.
      for (let s = from + 9; s < to; s += 18) {
        const f = frameAt(line, s);
        const g1 = { ...f, ...pointOn(f, 0.35) }, g0 = { ...f, ...pointOn(f, -0.35) };
        steel.bar(0x4d5258, off(g0, g + 0.03, -0.09), off(g1, g + 0.03, -0.09), 0.02, 0.09);
      }
    }
    this.add(bed, this.looks.concrete);
    this.add(steel, this.looks.metal);
    // Sleepers and clips: small, so drawn only close to.
    const n = Math.floor((to - from) / spacing);
    const sleepers = new InstancedMesh(sleeper(), this.looks.concrete, n);
    const up = new Vector3(0, 1, 0);
    const one = new Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const f = frameAt(line, from + (i + 0.5) * spacing);
      sleepers.setMatrixAt(i, new Matrix4().compose(new Vector3(f.x, f.y, f.z), new Quaternion().setFromAxisAngle(up, f.yaw), one));
    }
    sleepers.receiveShadow = true;
    this.made.push(sleepers);
    const middle = frames[Math.floor(frames.length / 2)]!;
    this.near.push({ mesh: sleepers, x: middle.x, z: middle.z });
  }

  /** The overhead line: masts, arms, insulators, a sagging carrier wire, droppers and the contact wire. */
  private wires({ centre, tracks, links = [], half, gaps = [], from, to }: WayPlan) {
    const steel = new Shape();
    const spans = Math.round((to - from) / MAST_EVERY);
    const every = (to - from) / spans;
    // Each track's own metre for a metre of the middle line, by nearest place.
    const match = tracks.map((line) => {
      let near = 0;
      return (f: Frame) => {
        let best = Infinity;
        let found = near;
        const search = (a: number, b: number, step: number) => {
          for (let s = a; s <= b; s += step) {
            const p = along(line, s);
            const d = Math.hypot(p.x - f.x, p.z - f.z);
            if (d < best) [best, found] = [d, s];
          }
        };
        search(0, line.total, 1);
        search(found - 1, found + 1, 0.05);
        near = found;
        return found;
      };
    });
    const last = centre.closed ? spans - 1 : spans;
    const held: number[][] = tracks.map(() => []);
    for (let i = 0; i <= last; i++) {
      const s = from + every * i;
      const f = frameAt(centre, s);
      const inside = gaps.some((g) => s > g.from && s < g.to);
      this.masts.push(s);
      tracks.forEach((line, n) => {
        const t = frameAt(line, match[n]!(f));
        held[n]!.push(t.s);
        const v = (t.x - f.x) * f.right[0] + (t.z - f.z) * f.right[1];
        const side = Math.sign(v) || (n ? 1 : -1);
        if (inside) {
          // Under a station roof the wire hangs from a rigid bar.
          for (const h of [CARRIER, CONTACT + 0.25]) steel.bar(INSULATOR, off(f, v, h), off(f, v, h + 0.22), 0.09, 0.09, 8);
          return;
        }
        const post = side * (half(s) - 0.42);
        const foot = -DECK_DROP;
        steel.bar(MAST, off(f, post, foot), off(f, post, CARRIER + 0.75), 0.24, 0.24);
        steel.bar(0x5b636c, off(f, post, foot), off(f, post, foot + 0.12), 0.5, 0.5);
        // The cantilever: a top tube, a strut and the registration arm, each through an insulator.
        const top = CARRIER + 0.05;
        const reach = (h: number, share: number) => off(f, post + (v - post) * share, h);
        steel.bar(INSULATOR, reach(top + 0.3, 0.04), reach(top + 0.26, 0.2), 0.13, 0.13, 8);
        steel.bar(MAST, reach(top + 0.26, 0.2), reach(top, 1), 0.06, 0.06, 6);
        steel.bar(INSULATOR, reach(CONTACT - 0.35, 0.04), reach(CONTACT - 0.08, 0.2), 0.13, 0.13, 8);
        steel.bar(MAST, reach(CONTACT - 0.08, 0.2), reach(top, 0.96), 0.06, 0.06, 6);
        steel.bar(MAST, reach(CONTACT + 0.42, 0.52), reach(CONTACT + 0.02, 1.02), 0.04, 0.04, 6);
      });
    }
    this.add(steel, this.looks.metal);
    const string = (line: Path, places: readonly number[]) => this.later(line, line.total / 2, () => {
      const wire = new Shape();
      this.string(wire, line, places);
      this.add(wire, this.looks.metal);
    });
    tracks.forEach((line, n) => string(line, held[n]!));
    for (const link of links) string(link, [0, link.total]);
  }

  /** Hangs the wires of one track between the places that hold them. */
  private string(to: Shape, line: Path, held: readonly number[]) {
    const places = [...held].sort((a, b) => a - b);
    if (line.closed) places.push(places[0]! + line.total);
    for (let i = 1; i < places.length; i++) {
      const [a, b] = [places[i - 1]!, places[i]!];
      const n = Math.max(2, Math.ceil((b - a) / 4));
      const sag = (t: number) => CARRIER - 0.75 * 4 * t * (1 - t);
      for (let k = 0; k < n; k++) {
        const [t0, t1] = [k / n, (k + 1) / n];
        const [f0, f1] = [frameAt(line, a + (b - a) * t0), frameAt(line, a + (b - a) * t1)];
        to.bar(WIRE_GREY, off(f0, 0, CONTACT + 0.02), off(f1, 0, CONTACT + 0.02), 0.032, 0.032, 3);
        to.bar(WIRE_GREY, off(f0, 0, sag(t0)), off(f1, 0, sag(t1)), 0.032, 0.032, 3);
        if (k) to.bar(WIRE_GREY, off(f0, 0, CONTACT + 0.02), off(f0, 0, sag(t0)), 0.018, 0.018, 3);
      }
    }
  }

  /** Hides what is too small to see from here. */
  update(x: number, z: number) {
    for (const { mesh, x: mx, z: mz } of this.near) mesh.visible = Math.hypot(mx - x, mz - z) < 130;
  }
}

/** The place `d` metres on from a frame. */
const pointOn = (f: Frame, d: number) => ({ x: f.x + Math.sin(f.yaw) * d, z: f.z + Math.cos(f.yaw) * d });

let shared: BufferGeometry | null = null;
function sleeper() {
  if (shared) return shared;
  const s = new Shape();
  s.span(0x77756f, -1.2, 1.2, -0.3, -0.17, -0.13, 0.13);
  for (const g of [-HALF_GAUGE, HALF_GAUGE]) for (const d of [-0.1, 0.1]) s.span(0x34383d, g + d - 0.045, g + d + 0.045, -0.17, -0.11, -0.05, 0.05);
  return (shared = s.build());
}

/** A pier: a tapering column that spreads to carry the girder, as wide as `head`. */
export function pier(to: Shape, f: Frame, under: number, foot: number, head: number, thick = 1.9, w = Math.min(head * 0.42, 1.5)) {
  const t = thick / 2;
  const ring = (y: number, half: number, deep: number): P3[] => ([[-half, -deep], [-half, deep], [half, deep], [half, -deep]] as const)
    .map(([v, d]) => {
      const p = off(f, v);
      return [p[0] + Math.sin(f.yaw) * d, y, p[2] + Math.cos(f.yaw) * d] as P3;
    });
  const top = f.y + under;
  const rings = [ring(foot, w * 1.25, t * 1.2), ring(foot + 0.5, w * 1.25, t * 1.2), ring(foot + 0.5, w, t), ring(top - 2.1, w, t), ring(top - 0.65, head * 0.86, t), ring(top, head * 0.9, t)];
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    to.quad(i > 3 ? PALE : CONCRETE, rings[i]![k]!, rings[i]![j]!, rings[i - 1]![j]!, rings[i - 1]![k]!);
  }
}
