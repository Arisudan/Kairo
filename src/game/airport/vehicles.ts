/** The airport's ground vehicles. Each is one mesh, nose towards +z, painted by vertex colour. */
import { Group, type Mesh } from 'three';
import { Parts, type Look } from './build.ts';
import type { Surfaces } from './surfaces.ts';

export type VehicleKind = 'tug' | 'tractor' | 'baggage' | 'fuel' | 'catering' | 'steps' | 'loader' | 'power' | 'fire' | 'ambulance' | 'security';

const BLUE = 0x2356a8;
const YELLOW = 0xe9b010;
const BLACK = 0x1b1d1f;

/** Slanting black and yellow stripes across an end. */
function chevrons(s: Surfaces, parts: Parts, x0: number, x1: number, y0: number, y1: number, z: number) {
  const dir = Math.sign(z);
  const n = Math.round((x1 - x0) / 0.24);
  const lean = (y1 - y0) * 0.5;
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const look = { material: s.paint, color: i % 2 ? BLACK : YELLOW };
    const clamp = (x: number) => Math.min(x1, Math.max(x0, x));
    const c = [[a, y0], [b, y0], [clamp(b + lean), y1], [clamp(a + lean), y1]].map(([x, y]) => [x!, y!, z] as const);
    if (dir < 0) c.reverse();
    parts.quad(look, c[0]!, c[1]!, c[2]!, c[3]!);
  }
}

function wheels(s: Surfaces, parts: Parts, half: number, zs: number[], radius: number, width = 0.28) {
  for (const z of zs) for (const x of [-half, half]) {
    parts.wheel(s.look.dark, x, radius, z, radius, width, 14);
    parts.wheel(s.look.pale, x, radius, z, radius * 0.5, width + 0.04, 10);
  }
}

/** A cab with raked glass all round and a roof with a beacon. */
function cab(s: Surfaces, parts: Parts, body: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const { dark, skylight } = s.look;
  parts.box(skylight, x0 + 0.05, x1 - 0.05, y0, y1 - 0.08, z0 + 0.06, z1 - 0.08);
  for (const x of [x0, x1 - 0.09]) for (const z of [z0, z1 - 0.1]) parts.box(body, x, x + 0.09, y0, y1, z, z + 0.1);
  parts.box(body, x0 - 0.04, x1 + 0.04, y1 - 0.08, y1 + 0.04, z0 - 0.05, z1 + 0.05);
  for (const x of [x0 - 0.18, x1 + 0.1]) parts.box(dark, x, x + 0.08, y0 + 0.2, y0 + 0.5, z1 - 0.12, z1);
  parts.box({ material: s.lamp }, (x0 + x1) / 2 - 0.14, (x0 + x1) / 2 + 0.14, y1 + 0.04, y1 + 0.2, z0 + 0.2, z0 + 0.4);
}

function lights(s: Surfaces, parts: Parts, half: number, y: number, front: number, back: number) {
  for (const x of [-half, half]) {
    parts.box({ material: s.lamp }, x - 0.13, x + 0.13, y - 0.08, y + 0.08, front, front + 0.03);
    parts.box({ material: s.paint, color: 0xc0261c }, x - 0.11, x + 0.11, y - 0.07, y + 0.07, back - 0.03, back);
  }
}

/** A container on a low dolly, its middle at `z`. */
function dolly(s: Surfaces, parts: Parts, z: number, colour: number) {
  const { steel, dark, pale } = s.look;
  parts.box(steel, -0.95, 0.95, 0.42, 0.54, z - 1.25, z + 1.25);
  parts.strut(dark, [0, 0.48, z + 1.2], [0, 0.46, z + 1.75], 0.08, 0.08);
  wheels(s, parts, 0.78, [z - 0.85, z + 0.85], 0.24, 0.16);
  const body = { material: s.paint, color: colour };
  // The clipped lower edge that fits an aircraft's hold.
  parts.box(body, -0.72, 0.72, 0.56, 0.95, z - 1.1, z + 1.1);
  parts.box(body, -0.9, 0.9, 0.95, 1.92, z - 1.1, z + 1.1);
  for (const x of [-0.92, 0.84]) for (const dz of [-1.12, 1.04]) parts.box(pale, x, x + 0.08, 0.95, 1.94, z + dz, z + dz + 0.08);
  for (const dz of [-0.37, 0.37]) parts.box(pale, -0.92, 0.92, 0.95, 1.94, z + dz - 0.02, z + dz + 0.02);
}

/** Adds a vehicle's shape to `parts`, wherever they are placed. */
export function shape(s: Surfaces, parts: Parts, kind: VehicleKind) {
  const { white, dark, steel, pale, frame, skylight } = s.look;
  const colour = (color: number): Look => ({ material: s.paint, color });
  switch (kind) {
    case 'tug': {
      // Low, broad and heavy, for pushing aircraft.
      parts.box(white, -1.35, 1.35, 0.42, 1.18, -2.5, 2.5);
      parts.box(white, -1.3, 1.3, 1.18, 1.32, -2.45, -0.4);
      parts.box(dark, -0.9, 0.9, 1.19, 1.24, 1, 2.3);
      cab(s, parts, white, -1.15, 0.95, 1.18, 2.1, -0.6, 0.95);
      for (const z of [2.52, -2.52]) chevrons(s, parts, -1.35, 1.35, 0.44, 0.8, z);
      wheels(s, parts, 1.2, [-1.55, 1.55], 0.52, 0.42);
      parts.box(steel, -0.18, 0.18, 0.46, 0.66, 2.5, 2.95);
      lights(s, parts, 1.05, 0.98, 2.5, -2.5);
      break;
    }
    case 'baggage':
    case 'tractor': {
      parts.box(white, -0.8, 0.8, 0.4, 0.98, -1.45, 1.45);
      parts.box(dark, -0.62, 0.62, 0.98, 1.05, 0.55, 1.35);
      cab(s, parts, white, -0.75, 0.75, 0.98, 1.95, -0.85, 0.45);
      for (const z of [1.47, -1.47]) chevrons(s, parts, -0.8, 0.8, 0.42, 0.68, z);
      wheels(s, parts, 0.74, [-0.95, 0.95], 0.36, 0.24);
      lights(s, parts, 0.6, 0.84, 1.45, -1.45);
      if (kind === 'baggage') [BLUE, 0xc9cdcf, BLUE, BLUE].forEach((c, i) => dolly(s, parts, -3.4 - i * 2.9, c));
      break;
    }
    case 'fuel': {
      parts.box(steel, -1.05, 1.05, 0.55, 0.8, -4, 3.9);
      parts.box(white, -1.1, 1.1, 0.7, 1.5, 2.3, 4);
      cab(s, parts, white, -1.08, 1.08, 1.5, 2.45, 2.35, 3.9);
      // An oval tank, banded, with hose gear behind the cab.
      const oval = Array.from({ length: 19 }, (_, i) => (i / 18) * Math.PI * 2);
      parts.sheet(white, [-3.95, 1.4].map((z) => oval.map((a) => [Math.cos(a) * 1.12, 1.7 + Math.sin(a) * 0.85, z] as const)), true);
      for (const [z, dir] of [[-3.95, -1], [1.4, 1]] as const) for (let i = 1; i < oval.length; i++) {
        const p = (a: number) => [Math.cos(a) * 1.12, 1.7 + Math.sin(a) * 0.85, z] as const;
        const [a, b] = dir > 0 ? [oval[i - 1]!, oval[i]!] : [oval[i]!, oval[i - 1]!];
        parts.quad(pale, [0, 1.7, z], [0, 1.7, z], p(a), p(b), undefined, Array(4).fill([0, 0, dir]));
      }
      parts.box(colour(0xc23a2c), -1.15, 1.15, 1.62, 1.78, -3.6, 1.1);
      parts.box(frame, -0.95, 0.95, 0.8, 1.9, 1.5, 2.2);
      chevrons(s, parts, -1.05, 1.05, 0.56, 0.82, -4.02);
      wheels(s, parts, 0.95, [-3, -1.9, 3.1], 0.5, 0.32);
      s.write(parts, 'FUEL', [1.17, 2.1, -1.2], [0, 0, -1], [0, 1, 0], 0.55, 0xc23a2c);
      s.write(parts, 'FUEL', [-1.17, 2.1, -1.2], [0, 0, 1], [0, 1, 0], 0.55, 0xc23a2c);
      lights(s, parts, 0.85, 0.95, 4, -4);
      break;
    }
    case 'catering': {
      parts.box(steel, -1, 1, 0.55, 0.8, -3, 3);
      parts.box(white, -1.05, 1.05, 0.7, 1.4, 1.7, 3);
      cab(s, parts, white, -1.05, 1.05, 1.4, 2.3, 1.75, 2.95);
      // The box, raised on its scissor lift to the aircraft's door.
      for (const x of [-0.8, 0.8]) for (const [a, b] of [[-2.6, 0.9], [0.9, -2.6]] as const) parts.strut(frame, [x, 0.85, a], [x, 1.75, b], 0.1, 0.14);
      parts.box(white, -1.15, 1.15, 1.8, 4, -2.95, 1.3);
      parts.box(colour(BLUE), -1.17, 1.17, 2.1, 2.45, -2.97, 1.32);
      parts.box(frame, -1.1, 1.1, 1.72, 1.82, 1.3, 2.5);
      wheels(s, parts, 0.92, [-2, 2.2], 0.46, 0.3);
      chevrons(s, parts, -1, 1, 0.56, 0.8, -3.02);
      lights(s, parts, 0.82, 0.95, 3, -3);
      break;
    }
    case 'steps': {
      parts.box(white, -0.95, 0.95, 0.5, 1, -2.6, 2);
      cab(s, parts, white, -0.95, 0.1, 1, 1.9, 0.8, 1.95);
      wheels(s, parts, 0.85, [-1.8, 1.3], 0.4, 0.26);
      for (let i = 0; i < 11; i++) parts.box(pale, -0.7, 0.7, 0.5 + i * 0.215, 0.56 + i * 0.215, -2.9 + i * 0.42, -2.52 + i * 0.42);
      for (const x of [-0.78, 0.78]) {
        parts.strut(frame, [x, 0.4, -2.9], [x, 2.75, 1.7], 0.07, 0.3);
        parts.strut(colour(BLUE), [x, 1.05, -2.9], [x, 3.4, 1.7], 0.05, 0.85);
        parts.strut(colour(BLUE), [x, 3.4, 1.7], [x, 3.4, 2.6], 0.05, 0.85);
        parts.strut(frame, [x, 1, 1.9], [x, 2.75, 1.9], 0.1, 0.1);
      }
      parts.box(pale, -0.8, 0.8, 2.72, 2.82, 1.6, 2.6);
      break;
    }
    case 'loader': {
      parts.box(white, -0.75, 0.75, 0.42, 0.9, -2, 2);
      parts.strut(dark, [0.15, 0.75, -3.4], [0.15, 2.3, 3.4], 0.7, 0.12);
      for (const x of [-0.25, 0.55]) parts.strut(colour(YELLOW), [x, 0.82, -3.4], [x, 2.38, 3.4], 0.07, 0.2);
      parts.box(dark, -0.68, -0.3, 0.9, 1.35, -0.8, -0.3);
      wheels(s, parts, 0.68, [-1.3, 1.3], 0.34, 0.22);
      break;
    }
    case 'power': {
      parts.box(colour(YELLOW), -0.7, 0.7, 0.45, 1.5, -1.2, 1.2);
      for (const z of [-0.7, 0, 0.7]) parts.box(dark, -0.72, 0.72, 0.8, 1.25, z - 0.22, z + 0.22);
      parts.box(steel, -0.72, 0.72, 1.5, 1.56, -1.22, 1.22);
      wheels(s, parts, 0.62, [-0.8, 0.8], 0.28, 0.18);
      parts.strut(dark, [0, 0.45, 1.2], [0, 0.3, 2], 0.08, 0.08);
      break;
    }
    case 'fire': {
      const red = colour(0xb5281f);
      parts.box(red, -1.4, 1.4, 0.8, 2.9, -3.6, 1.7);
      parts.box(red, -1.4, 1.4, 0.8, 1.6, 1.7, 3.7);
      cab(s, parts, red, -1.35, 1.35, 1.6, 2.9, 1.7, 3.6);
      parts.box(colour(0xf0d23a), -1.42, 1.42, 1.3, 1.5, -3.62, 3.72);
      for (const z of [-2.8, -1.4, 0]) for (const x of [-1.42, 1.38]) parts.box(pale, x, x + 0.04, 1.65, 2.6, z, z + 1.15);
      parts.strut(frame, [0, 3.1, 2.4], [0, 3.35, 4.3], 0.18, 0.18);
      parts.box(steel, -0.9, 0.9, 2.9, 3.1, -3.4, 1.4);
      wheels(s, parts, 1.2, [-2.6, -1.2, 2.5], 0.66, 0.44);
      lights(s, parts, 1.1, 1.05, 3.7, -3.6);
      break;
    }
    case 'ambulance':
    case 'security': {
      const long = kind === 'ambulance';
      const [back, tall] = long ? [-2.6, 2.5] : [-2.1, 1.85];
      parts.box(white, -1, 1, 0.45, 1.15, back, 2.3);
      if (long) parts.box(white, -1, 1, 1.15, tall, back, 0.6);
      cab(s, parts, white, -0.95, 0.95, 1.15, long ? 2.2 : tall, long ? 0.6 : back + 0.5, 1.5);
      for (const x of [-1.015, 1]) for (let i = 0; i < 10; i++) {
        const z = back + 0.2 + (i * (2 - back)) / 10;
        parts.box(colour(long ? (i % 2 ? 0xf0d23a : 0x2b8a4a) : i % 2 ? 0xf0d23a : BLUE), x, x + 0.015, 0.72, 1, z, z + (2 - back) / 10);
      }
      wheels(s, parts, 0.88, [back + 0.85, 1.45], 0.36, 0.24);
      lights(s, parts, 0.8, 0.85, 2.3, back);
      parts.box(skylight, -0.6, 0.6, tall, tall + 0.02, back + 0.6, back + 1.2);
      break;
    }
  }
}

/** A vehicle of its own, to drive about. */
export function vehicle(s: Surfaces, kind: VehicleKind): Group {
  const parts = new Parts();
  shape(s, parts, kind);
  const group = parts.build(new Group(), `${kind}_`);
  // One caster is enough: the paint is most of it.
  for (const mesh of group.children as Mesh[]) mesh.castShadow = mesh.material === s.paint;
  return group;
}
