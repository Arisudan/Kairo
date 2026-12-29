/**
 * The boarding bridges, one at every stand: a fixed link, a rotunda on its column, and two
 * tunnels that slide one inside the other, carrying the cab to the aircraft's door. Every head
 * is the same shape, so the three that move share one set of meshes' geometry.
 */
import { Group, Mesh } from 'three';
import { bridgeAt, STANDS, STAND_Z, TERMINAL } from '../../data/airportPlan.ts';
import { Parts, type P3 } from './build.ts';
import type { Surfaces } from './surfaces.ts';

/** How far the outer end draws back when no aircraft is at the gate. */
export const RETRACT = 2.4;
const GROUND = 0.17;

const lerp = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Floor, ribbed roof, waist panels and tall teal glass between `a` and `b`. */
function tunnel(s: Surfaces, parts: Parts, a: P3, b: P3, width: number, height: number, every: number) {
  const { look } = s;
  const half = width / 2;
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  const [sx, sz] = [-dz / flat, dx / flat];
  const p = (t: number, side: number, y: number): P3 => {
    const m = lerp(a, b, t);
    return [m[0] + sx * side, m[1] + y, m[2] + sz * side];
  };
  parts.strut(look.steel, p(0, 0, -0.16), p(1, 0, -0.16), width + 0.1, 0.32);
  parts.strut(look.frame, p(0, 0, height + 0.12), p(1, 0, height + 0.12), width + 0.16, 0.26);
  const bays = Math.max(1, Math.round(flat / every));
  for (const side of [-half, half]) {
    parts.strut(look.pale, p(0, side, 0.3), p(1, side, 0.3), 0.1, 0.6);
    parts.strut(look.pale, p(0, side, height - 0.16), p(1, side, height - 0.16), 0.1, 0.32);
    const [l, r] = side < 0 ? [1, 0] : [0, 1];
    parts.quad(look.glass, p(l, side, 0.6), p(r, side, 0.6), p(r, side, height - 0.3), p(l, side, height - 0.3));
    for (let i = 0; i <= bays; i++) {
      parts.strut(look.frame, p(i / bays, side * 1.03, -0.1), p(i / bays, side * 1.03, height + 0.1), 0.16, 0.16);
      if (i < bays) {
        // A brace in each bay, and a sill rail.
        const [t0, t1] = [i / bays, (i + 1) / bays];
        parts.strut(look.frame, p(t0, side, i % 2 ? 0.6 : height - 0.3), p(t1, side, i % 2 ? height - 0.3 : 0.6), 0.05, 0.05);
      }
    }
    parts.strut(look.frame, p(0, side * 1.02, 0.62), p(1, side * 1.02, 0.62), 0.12, 0.08);
  }
  // Ribs across the roof, and a conduit along it.
  for (let i = 0; i <= bays * 2; i++) parts.strut(look.pale, p(i / (bays * 2), -half - 0.05, height + 0.28), p(i / (bays * 2), half + 0.05, height + 0.28), 0.12, 0.08);
  parts.strut(look.steel, p(0, half * 0.6, height + 0.36), p(1, half * 0.6, height + 0.36), 0.14, 0.14);
  // Strip lights inside.
  parts.strut(look.lamp, p(0.05, 0, height - 0.05), p(0.95, 0, height - 0.05), 0.16, 0.05);
}

/** What stays put at a stand. */
function fixed(s: Surfaces, parts: Parts, stand: number) {
  const { look } = s;
  const { rotunda, door, stairs, drive } = bridgeAt(stand);
  const start: P3 = [rotunda.x, rotunda.floor, rotunda.z];
  const end: P3 = [door.x + 1.5, door.floor, door.z];
  tunnel(s, parts, [rotunda.x, rotunda.floor, TERMINAL.minZ - 0.1], [rotunda.x, rotunda.floor, rotunda.z + 1.4], 2.7, 2.8, 2.6);
  const f = rotunda.floor;
  parts.lathe(look.steel, rotunda.x, rotunda.z, [[0.6, f - 0.7], [2, f - 0.3], [2, f]], 24);
  parts.lathe(look.pale, rotunda.x, rotunda.z, [[1.92, f], [1.92, f + 0.75]], 24);
  parts.lathe(look.glass, rotunda.x, rotunda.z, [[1.88, f + 0.75], [1.88, f + 2.5]], 24);
  parts.lathe(look.frame, rotunda.x, rotunda.z, [[2.12, f + 2.5], [2.12, f + 2.95], [1.6, f + 3.2], [0.001, f + 3.25]], 24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.post(look.frame, rotunda.x + Math.cos(a) * 1.92, rotunda.z + Math.sin(a) * 1.92, f, f + 2.5, 0.07, 6);
  }
  parts.lathe(look.pale, rotunda.x, rotunda.z, [[0.8, GROUND], [0.8, 0.5], [0.52, 0.55], [0.5, f - 0.6]], 20);
  tunnel(s, parts, lerp(start, end, 0.1), lerp(start, end, 0.6), 2.7, 2.8, 2.4);
  // The drive column. It stays on its collision box while the tunnel above slides back.
  const under = start[1] + ((end[1] - start[1]) * (start[2] - drive.z)) / (start[2] - end[2]) - 0.3;
  for (const dx of [-0.95, 0.95]) {
    parts.strut(look.pale, [drive.x + dx, 0.75, drive.z], [drive.x + dx, under, drive.z], 0.36, 0.36);
    parts.strut(look.steel, [drive.x + dx, 0.95, drive.z], [drive.x + dx, 1.9, drive.z], 0.46, 0.46);
    for (const dz of [-0.62, 0.62]) {
      parts.wheel(look.dark, drive.x + dx, 0.17 + 0.5, drive.z + dz, 0.5, 0.36, 14);
      parts.wheel(look.pale, drive.x + dx, 0.17 + 0.5, drive.z + dz, 0.2, 0.4, 8);
    }
    parts.box({ material: s.paint, color: 0xe9b010 }, drive.x + dx - 0.12, drive.x + dx + 0.12, 0.58, 0.86, drive.z - 0.9, drive.z + 0.9);
  }
  for (let i = 0; i < 6; i++) {
    parts.box({ material: s.paint, color: i % 2 ? 0x1d1f21 : 0xe9b010 }, drive.x - 1.2 + i * 0.4, drive.x - 0.8 + i * 0.4, 0.7, 0.98, drive.z - 0.14, drive.z + 0.14);
  }
  parts.box(look.pale, drive.x - 1.3, drive.x + 1.3, under - 0.32, under, drive.z - 0.26, drive.z + 0.26);
  // The crew's steps, off the side of the outer tunnel.
  const x = (stairs.minX + stairs.maxX) / 2;
  const [z0, z1, top] = [stairs.maxZ, stairs.minZ, f - 0.35];
  parts.box(look.steel, drive.x + 1.4, stairs.maxX, top - 0.12, top, z0 - 0.1, z0 + 1.1);
  for (const dx of [-0.55, 0.55]) {
    parts.strut(look.frame, [x + dx, top - 0.1, z0], [x + dx, GROUND + 0.1, z1], 0.08, 0.26);
    parts.strut(look.frame, [x + dx, top + 0.95, z0], [x + dx, GROUND + 1.1, z1], 0.05, 0.05);
    for (const t of [0, 0.33, 0.67, 1]) {
      const y = top + (GROUND - top) * t;
      parts.strut(look.frame, [x + dx, y, z0 + (z1 - z0) * t], [x + dx, y + 1, z0 + (z1 - z0) * t], 0.04, 0.04);
    }
  }
  for (let i = 1; i < 12; i++) {
    const [y, z] = [top + ((GROUND - top) * i) / 12, z0 + ((z1 - z0) * i) / 12];
    parts.box(look.steel, x - 0.55, x + 0.55, y - 0.04, y, z - 0.17, z + 0.17);
  }
}

/** The inner tunnel and cab, which draw back together. */
function head(s: Surfaces, parts: Parts, stand: number) {
  const { look } = s;
  const { rotunda, door } = bridgeAt(stand);
  const start: P3 = [rotunda.x, rotunda.floor, rotunda.z];
  const end: P3 = [door.x + 1.5, door.floor, door.z];
  tunnel(s, parts, lerp(start, end, 0.45), lerp(start, end, 0.95), 2.35, 2.5, 2);
  // The cab, then the folded hood that seals to the fuselage.
  const skin = door.x;
  const f = door.floor;
  parts.box(look.steel, skin + 0.5, skin + 3, f - 0.26, f, door.z - 1.5, door.z + 1.6);
  parts.box(look.frame, skin + 0.5, skin + 3.05, f + 2.5, f + 2.86, door.z - 1.55, door.z + 1.65);
  for (const z of [door.z - 1.5, door.z + 1.5]) {
    parts.box(look.pale, skin + 0.5, skin + 3, f, f + 0.95, z, z + 0.1);
    parts.box(look.pale, skin + 0.5, skin + 3, f + 2.2, f + 2.5, z, z + 0.1);
    parts.box(look.glass, skin + 0.9, skin + 2.7, f + 0.95, f + 2.2, z + 0.03, z + 0.07);
    for (const x of [skin + 0.5, skin + 2.7]) parts.box(look.pale, x, x + (x > skin + 1 ? 0.3 : 0.4), f + 0.95, f + 2.2, z, z + 0.1);
  }
  parts.box(look.pale, skin + 2.9, skin + 3, f, f + 2.5, door.z - 1.4, door.z - 0.3);
  for (let i = 0; i < 5; i++) {
    const x0 = skin + i * 0.1;
    const grow = i % 2 ? 0.02 : 0.16;
    const fold = { material: s.paint, color: i % 2 ? 0x55595c : 0x8d9296 };
    for (const z of [door.z - 0.85 - grow, door.z + 0.72]) parts.box(fold, x0, x0 + 0.08, f - 0.12, f + 1.95 + grow, z, z + 0.13 + grow);
    parts.box(fold, x0, x0 + 0.08, f + 1.86, f + 2 + grow, door.z - 0.85 - grow, door.z + 0.85 + grow);
  }
}

export class Bridges {
  readonly group = new Group();
  /** The outer ends, which come and go with their aircraft: gate A first. */
  readonly heads: Group[];
  private readonly shadows: Group[] = [];
  private readonly out = STANDS.map(() => 1);

  constructor(s: Surfaces) {
    this.group.name = 'Bridges';
    const still = new Parts();
    for (const stand of STANDS) fixed(s, still, stand);
    still.build(this.group, 'Bridge_');
    const parts = new Parts();
    head(s, parts, 0);
    const first = parts.build(new Group(), 'BridgeHead_') as Group;
    // Under the fuselage, wings, engines and wheels, where the sun's shadow map does not reach.
    const blot = (at: Parts, stand: number) => {
      for (const [x, z, w, d] of [[0, 0, 7.5, 36], [0, 1, 28, 8], [-5.7, 3, 4, 7], [5.7, 3, 4, 7], [0, 11, 1.8, 2], [-2.6, 0.4, 2.6, 2.6], [2.6, 0.4, 2.6, 2.6]] as const) {
        at.flat(s.look.shadow, stand + x - w / 2, stand + x + w / 2, STAND_Z + z - d / 2, STAND_Z + z + d / 2, 0.172, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    };
    this.heads = STANDS.slice(0, 3).map((stand) => {
      const head = new Group();
      for (const mesh of first.children as Mesh[]) {
        const copy = mesh.clone();
        copy.matrixAutoUpdate = false;
        head.add(copy);
      }
      head.position.x = stand;
      this.group.add(head);
      const under = new Parts();
      blot(under, stand);
      this.shadows.push(under.build(new Group(), 'StandShadow_'));
      this.group.add(this.shadows.at(-1)!);
      return head;
    });
    // The others each fit one type of aircraft, so each is a shape of its own.
    for (const stand of STANDS.slice(3)) {
      const own = new Parts();
      head(s, own, stand);
      const moving = own.build(new Group(), 'BridgeHead_') as Group;
      for (const mesh of moving.children as Mesh[]) mesh.geometry.translate(-stand, 0, 0);
      moving.position.x = stand;
      this.heads.push(moving);
      this.group.add(moving);
    }
  }

  /** `docked` says, for each gate, whether an aircraft is standing there. */
  update(dt: number, docked: readonly boolean[]) {
    this.heads.forEach((head, i) => {
      const { rotunda, door } = bridgeAt(STANDS[i]!);
      const [bx, by, bz] = [rotunda.x - door.x - 1.5, rotunda.floor - door.floor, rotunda.z - door.z];
      const length = Math.hypot(bx, by, bz);
      const target = docked[i] ? 1 : 0;
      this.out[i]! += Math.sign(target - this.out[i]!) * Math.min(Math.abs(target - this.out[i]!), dt / 3);
      const back = ((1 - this.out[i]!) * RETRACT) / length;
      head.position.set(STANDS[i]! + bx * back, by * back, bz * back);
      if (this.shadows[i]) this.shadows[i]!.visible = docked[i]!;
    });
  }
}
