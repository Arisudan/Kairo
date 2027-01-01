import { DoubleSide, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { Shape, type P3 } from '../metro/shape.ts';
import { CRAFT, outline, type CraftKind } from './handling.ts';

/** Where the player is at the helm, from the middle of the hull at the waterline: feet, or the floor under a seat. */
export const HELM: Record<CraftKind, { x: number; y: number; z: number; seated: boolean }> = {
  motorboat: { x: 0.42, y: 0.16, z: -0.62, seated: true },
  ship: { x: 0, y: 3.16, z: -4.4, seated: false },
};

type Lines = { draft: number; sheer: number; rise: number; deck: number; overhang: number; below: number; hull: number; stripe: number; inside: number; floor: number };

/** A hull from its lines: a keel that lifts to the bow, a turn of the bilge, flared sides, and a deck inside the rail. */
function hull(to: Shape, kind: CraftKind, l: Lines) {
  const { halfLength, halfWidth } = CRAFT[kind];
  const N = 18;
  const rail = 0.07 * halfWidth + 0.03;
  const section = (i: number) => {
    const t = -1 + (2 * i) / N;
    const w = Math.max(0.02, outline(t) * halfWidth);
    const fore = Math.max(0, (t - 0.2) / 0.8);
    const top = l.sheer + l.rise * fore * fore;
    const keel = -l.draft * (1 - 0.75 * fore ** 3);
    // The stem leans forward: what is lower stands further back.
    const at = (across: number, y: number, side: number): P3 => [side * across, y, t * halfLength - (l.overhang * fore ** 2 * (top - y)) / (top - keel)];
    return (side: number): P3[] => [
      at(0, keel, side), at(w * 0.72, keel * 0.55, side), at(w * 0.92, 0.06, side), at(w * 0.94, 0.06 + (top - 0.06) * 0.2, side), at(w, top, side),
      at(Math.max(0, w - rail), top, side), at(Math.max(0, w - rail), l.deck, side), at(0, l.deck, side),
    ];
  };
  const colours = [l.below, l.below, l.stripe, l.hull, l.inside, l.inside, l.floor];
  for (const side of [1, -1]) {
    let near = section(0)(side);
    // The transom.
    for (let k = 1; k < 4; k++) to.tri(k < 2 ? l.below : l.hull, near[0]!, near[k]!, near[k + 1]!);
    to.tri(l.hull, near[0]!, near[4]!, [0, near[4]![1], near[4]![2]]);
    for (let i = 1; i <= N; i++) {
      const far = section(i)(side);
      colours.forEach((hex, k) => to.quad(hex, near[k]!, far[k]!, far[k + 1]!, near[k + 1]!));
      near = far;
    }
  }
}

function motorboat(): Shape {
  const s = new Shape();
  const [white, teal, dark, steel, tan] = [0xf3f1ea, 0x1f6f78, 0x20262b, 0xb9c0c4, 0xc89a62];
  hull(s, 'motorboat', { draft: 0.38, sheer: 0.62, rise: 0.3, deck: 0.16, overhang: 0.55, below: 0x8b2f2a, hull: white, stripe: teal, inside: 0xe4e0d5, floor: 0xb98d5a });
  // The fore deck, with a hatch in it.
  s.quad(white, [-0.98, 0.66, 0.75], [0.98, 0.66, 0.75], [0.66, 0.78, 2.2], [-0.66, 0.78, 2.2]);
  s.tri(white, [-0.66, 0.78, 2.2], [0.66, 0.78, 2.2], [0, 0.9, 3.25]);
  s.quad(0xe4e0d5, [-0.98, 0.16, 0.75], [0.98, 0.16, 0.75], [0.98, 0.66, 0.75], [-0.98, 0.66, 0.75]);
  s.span(dark, -0.28, 0.28, 0.7, 0.8, 1.2, 1.75);
  // The console with its wheel, and the frame of the screen.
  s.span(white, 0.05, 0.85, 0.16, 0.92, 0.3, 0.75);
  s.quad(dark, [0.05, 0.92, 0.3], [0.85, 0.92, 0.3], [0.85, 1.05, 0.6], [0.05, 1.05, 0.6]);
  s.bar(dark, [0.45, 0.86, 0.3], [0.45, 0.9, 0.12], 0.05);
  const wheel = new TorusGeometry(0.17, 0.02, 5, 14).toNonIndexed();
  const p = wheel.getAttribute('position');
  for (let i = 0; i < p.count; i += 3) s.tri(dark, ...([0, 1, 2].map((k): P3 => [p.getX(i + k) + 0.45, p.getY(i + k) + 0.9, p.getZ(i + k) + 0.1]) as [P3, P3, P3]));
  for (const [a, b] of [[[-0.92, 0.68, 0.8], [-0.78, 1.18, 0.5]], [[0.92, 0.68, 0.8], [0.78, 1.18, 0.5]], [[-0.78, 1.18, 0.5], [0.78, 1.18, 0.5]], [[0, 0.68, 0.95], [0, 1.18, 0.55]]] as const) s.bar(steel, a, b, 0.045);
  // Two seats ahead and a bench across the stern.
  for (const x of [-0.42, 0.42]) {
    s.span(white, x - 0.2, x + 0.2, 0.16, 0.46, -0.82, -0.42);
    s.span(tan, x - 0.26, x + 0.26, 0.46, 0.58, -0.9, -0.36);
    s.span(tan, x - 0.26, x + 0.26, 0.58, 1.02, -1.0, -0.88);
  }
  s.span(white, -0.9, 0.9, 0.16, 0.46, -2.75, -2.15);
  s.span(tan, -0.9, 0.9, 0.46, 0.58, -2.75, -2.1);
  s.span(tan, -0.9, 0.9, 0.58, 0.9, -2.87, -2.75);
  // Rails at the bow, cleats, and the engine.
  for (const side of [-1, 1]) {
    s.bar(steel, [side * 0.84, 0.76, 1.5], [side * 0.8, 1.02, 1.6], 0.035);
    s.bar(steel, [side * 0.8, 1.02, 1.6], [side * 0.36, 1.14, 2.75], 0.035);
    s.bar(steel, [side * 0.36, 0.84, 2.7], [side * 0.36, 1.14, 2.75], 0.035);
    s.span(steel, side * 1 - 0.04, side * 1 + 0.04, 0.62, 0.68, -2.4, -2.2);
  }
  s.span(dark, -0.2, 0.2, 0.5, 1.08, -3.85, -3.32);
  s.span(teal, -0.205, 0.205, 0.8, 0.88, -3.855, -3.3);
  s.span(0x3a4147, -0.09, 0.09, -0.55, 0.5, -3.72, -3.46);
  s.span(0x3a4147, -0.14, 0.14, 0.3, 0.52, -3.5, -3.2);
  return s;
}

function ship(): Shape {
  const s = new Shape();
  const [navy, white, buff, glass, steel, orange] = [0x1d3a52, 0xefece2, 0xd8a24a, 0x20333c, 0x9aa3a8, 0xd9622b];
  hull(s, 'ship', { draft: 1.3, sheer: 1.45, rise: 1.0, deck: 0.85, overhang: 1.5, below: 0x8b2f2a, hull: navy, stripe: white, inside: 0xc9c4b6, floor: 0x5d6f63 });
  // The rubbing strake, with tyres hung over it.
  for (const side of [-1, 1]) {
    s.bar(0x2a2f33, [side * 2.38, 1.12, -8.7], [side * 2.55, 1.12, 0.6], 0.14);
    for (let z = -7.6; z < 1; z += 2.1) {
      const tyre = new TorusGeometry(0.3, 0.12, 6, 12).toNonIndexed().rotateY(Math.PI / 2);
      const p = tyre.getAttribute('position');
      for (let i = 0; i < p.count; i += 3) s.tri(0x23272a, ...([0, 1, 2].map((k): P3 => [p.getX(i + k) + side * 2.62, p.getY(i + k) + 0.72, p.getZ(i + k) + z]) as [P3, P3, P3]));
    }
  }
  // The deckhouse: doors at its sides, windows all round under a flying bridge.
  s.span(white, -1.75, 1.75, 0.85, 3.02, -7.2, -3.1);
  s.span(glass, -1.6, 1.6, 2.05, 2.72, -3.11, -3.05);
  for (const side of [-1, 1]) {
    for (const z of [-6.6, -5.5, -4.1]) s.span(glass, side * 1.76 - 0.03, side * 1.76 + 0.03, 2.05, 2.68, z - 0.42, z + 0.42);
    s.span(buff, side * 1.77 - 0.03, side * 1.77 + 0.03, 0.9, 1.85, -5.05, -4.35);
  }
  for (const x of [-0.54, 0.54]) s.span(white, x - 0.05, x + 0.05, 2.05, 2.72, -3.12, -3.03);
  s.span(buff, -1.95, 1.95, 3.02, 3.16, -7.4, -2.85);
  // The upper helm.
  s.span(white, -0.55, 0.55, 3.16, 4.1, -3.55, -3.2);
  s.quad(glass, [-0.55, 4.1, -3.55], [0.55, 4.1, -3.55], [0.55, 4.24, -3.2], [-0.55, 4.24, -3.2]);
  s.bar(steel, [0, 3.95, -3.55], [0, 4.0, -3.75], 0.06);
  s.wheel(0x6d4b2f, -0.02, 0.02, 4.0, -3.78, 0.05);
  const wheel = new TorusGeometry(0.26, 0.025, 5, 16).toNonIndexed();
  const p = wheel.getAttribute('position');
  for (let i = 0; i < p.count; i += 3) s.tri(0x6d4b2f, ...([0, 1, 2].map((k): P3 => [p.getX(i + k), p.getY(i + k) + 4.0, p.getZ(i + k) - 3.78]) as [P3, P3, P3]));
  const rail = (ax: number, az: number, bx: number, bz: number, y0: number, high: number) => {
    for (const up of [high * 0.55, high]) s.bar(white, [ax, y0 + up, az], [bx, y0 + up, bz], 0.05);
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.1));
    for (let i = 0; i <= n; i++) s.bar(white, [ax + ((bx - ax) * i) / n, y0, az + ((bz - az) * i) / n], [ax + ((bx - ax) * i) / n, y0 + high, az + ((bz - az) * i) / n], 0.05);
  };
  for (const side of [-1, 1]) {
    rail(side * 1.88, -7.3, side * 1.88, -2.95, 3.16, 0.9);
    rail(side * 1.88, -2.95, side * 0.6, -2.95, 3.16, 0.9);
    s.span(orange, side * 1.9 - 0.05, side * 1.9 + 0.05, 3.4, 3.9, -5.4, -4.9);
  }
  rail(-1.88, -7.3, 1.88, -7.3, 3.16, 0.9);
  // Funnel and mast.
  s.bar(buff, [0, 3.16, -6.5], [0, 4.35, -6.65], 0.8, 1, 12);
  s.bar(navy, [0, 4.35, -6.65], [0, 4.6, -6.68], 0.82, 1.02, 12);
  s.bar(white, [0, 3.16, -5.75], [0, 5.1, -5.85], 0.11, 0.11, 6);
  s.bar(white, [-0.7, 4.7, -5.83], [0.7, 4.7, -5.83], 0.06);
  s.span(steel, -0.5, 0.5, 4.84, 4.94, -5.62, -5.5);
  // The hold, with what she carries, and a winch and bollards at the bow.
  s.span(steel, -1.55, 1.55, 0.85, 1.35, -1.9, 3.4);
  for (let z = -1.6; z < 3.3; z += 0.8) s.span(0x6f7d84, -1.6, 1.6, 1.35, 1.42, z - 0.33, z + 0.33);
  s.span(0x9b6a3c, -1.2, -0.1, 1.42, 2.35, -1.4, -0.2);
  s.span(0xa87a48, 0.05, 1.15, 1.42, 2.15, -1.5, -0.3);
  s.span(0x8a5a2a, -0.9, 0.3, 1.42, 2.2, 0.2, 1.4);
  s.span(0x2c6e7a, 0.45, 1.3, 1.42, 2.5, 0.1, 1.3);
  s.wheel(buff, -0.5, 0.5, 1.3, 5.2, 0.34);
  s.span(0x33393d, -0.75, 0.75, 0.85, 1.1, 4.85, 5.55);
  for (const side of [-1, 1]) for (const z of [-8.1, 4.4]) s.bar(0x33393d, [side * 1.6, 0.85, z], [side * 1.6, 1.4, z], 0.22, 0.22, 8);
  s.bar(steel, [0, 2.2, 7.9], [0, 3.6, 7.9], 0.06);
  return s;
}

const plans: Record<CraftKind, () => Shape> = { motorboat, ship };
const paint = new MeshStandardMaterial({ name: 'Boat', vertexColors: true, roughness: 0.55, side: DoubleSide });
const built = new Map<CraftKind, ReturnType<Shape['build']>>();

/** A boat as it is drawn: one mesh, whose geometry all of its kind share. */
export function craftModel(kind: CraftKind): Group {
  let geometry = built.get(kind);
  if (!geometry) built.set(kind, geometry = plans[kind]().build());
  const mesh = new Mesh(geometry, paint);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new Group();
  group.name = CRAFT[kind].name;
  // Heading first, then how she lies on the water.
  group.rotation.order = 'YXZ';
  group.add(mesh);
  return group;
}
