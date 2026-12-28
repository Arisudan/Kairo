/**
 * The metro train: silver, with a deep blue band, a raked black front and warm light inside.
 * One car is a painted shell, its fittings inside, its glass, its lamps and four sets of sliding
 * door leaves. Built along z with the rail at y 0; `length` sets how many doors and windows fit.
 */
import { BufferGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Material } from 'three';
import type { Looks } from './looks.ts';
import { Shape, type P3 } from './shape.ts';

export const CAR_HALF_WIDTH = 1.45;
/** Height of a car's floor above the rail, level with the platforms. */
export const CAR_FLOOR = 1.1;
export const CAR_TOP = 3.85;
export const DOOR_HALF = 0.72;
/** Length of the cab, from the tip of the nose to the wall behind the driver. */
export const CAB = 3.1;
/** Metres between the two bogies' centres, as a share of the car. */
export const BOGIE_SPREAD = 0.66;

const SILVER = 0xd3d8dd, SHADE = 0xaab1b9, BLUE = 0x1b4fc4, BLACK = 0x14171c, DARK = 0x2a2e34, UNDER = 0x3a3f46, STEEL = 0x8b929a;
const CREAM = 0xe9e6de, SEAT = 0x2a59b8, POLE = 0xf0c53a, FLOOR_GREY = 0x6d7279;

/** Half the width of the shell at a height: upright sides, then a round shoulder into the roof. */
const width = (y: number) => {
  if (y <= 3.05) return CAR_HALF_WIDTH - Math.max(0, 1 - y) * 0.18;
  const t = Math.min(1, (y - 3.05) / (CAR_TOP - 3.05));
  return CAR_HALF_WIDTH * Math.sqrt(Math.max(0, 1 - t ** 2.6));
};
/** Heights at which the shell's strips meet: skirt, floor, band, window sill and head, shoulder, roof. */
const ROWS = [0.5, 0.8, 1.1, 1.36, 1.76, 1.98, 2.92, 3.05, 3.24, 3.44, 3.6, 3.72, 3.8, CAR_TOP];
const SILL = 1.98, HEAD = 2.92, DOOR_TOP = 3.05;
const paint = (y: number) => (y > 1.36 && y < 1.76 ? BLUE : y < 0.8 ? DARK : y > 3.44 ? SHADE : SILVER);

/** Where the middles of a car's doors are, along it. */
export function doorsOf(length: number, cabAt: 0 | 1 | -1): number[] {
  const count = length > 15 ? 4 : 2;
  const from = -length / 2 + (cabAt < 0 ? CAB + 1.1 : 1.9);
  const to = length / 2 - (cabAt > 0 ? CAB + 1.1 : 1.9);
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
}

/** The front's furthest reach at a height and a place across it: raked back above the lamps. */
function nose(half: number, y: number, across: number) {
  const rake = y < 1.2 ? (1.2 - y) * 0.35 : y < 1.9 ? (y - 1.2) * 0.12 : 0.084 + ((y - 1.9) / 1.95) ** 1.55 * 1.75;
  return half - rake - 0.95 * Math.abs(across) ** 3.2;
}

export type MetroCar = {
  group: Group;
  /** Leaves that slide forwards and back along the car, on each side: [x negative, x positive]. */
  leaves: { mesh: Mesh; side: 1 | -1; way: 1 | -1 }[];
  /** Everything seen close to, and the one mesh that stands in for it from far away. */
  close: Group;
  far: Mesh;
  lamps: { mesh: Mesh; end: 1 | -1; tail: boolean }[];
  /** Shows the destination over the windscreen. */
  display: { write(text: string): void } | null;
  pantograph: Group | null;
  cabAt: 0 | 1 | -1;
  length: number;
  doors: number[];
};

function buildShell(length: number, cabAt: 0 | 1 | -1) {
  const half = length / 2;
  const doors = doorsOf(length, cabAt);
  const shell = new Shape();
  const inside = new Shape();
  const glass = new Shape();
  const screen = new Shape();
  const lamp = new Shape();
  // The whole car as one closed skin, for when it is far away.
  const distant = new Shape();
  // The shell runs straight up to where the nose starts to curve.
  const front = cabAt > 0 ? half - 2.9 : half;
  const back = cabAt < 0 ? -half + 2.9 : -half;

  // Along each side: doors, windows between them, and posts.
  const windows: [number, number][] = [];
  const ends = [cabAt < 0 ? -half + CAB : -half + 0.35, ...doors.flatMap((d) => [d - DOOR_HALF, d + DOOR_HALF]), cabAt > 0 ? half - CAB : half - 0.35];
  for (let i = 0; i < ends.length; i += 2) {
    const [a, b] = [ends[i]! + 0.22, ends[i + 1]! - 0.22];
    if (b - a < 0.5) continue;
    const panes = Math.max(1, Math.round((b - a) / 1.7));
    for (let p = 0; p < panes; p++) windows.push([a + ((b - a) * p) / panes + 0.06, a + ((b - a) * (p + 1)) / panes - 0.06]);
  }
  const cuts = [...new Set([back, front, ...doors.flatMap((d) => [d - DOOR_HALF, d + DOOR_HALF]), ...windows.flat()])]
    .filter((z) => z >= back && z <= front).sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const [z0, z1] = [cuts[i - 1]!, cuts[i]!];
    const middle = (z0 + z1) / 2;
    const door = doors.some((d) => Math.abs(d - middle) < DOOR_HALF);
    const pane = windows.some(([a, b]) => middle > a && middle < b);
    for (let r = 1; r < ROWS.length; r++) {
      const [y0, y1] = [ROWS[r - 1]!, ROWS[r]!];
      const y = (y0 + y1) / 2;
      const gone = door && y > CAR_FLOOR && y < DOOR_TOP;
      const open = pane && y > SILL && y < HEAD;
      const [w0, w1] = [width(y0), width(y1)];
      const out0 = y > 3.05 ? slope(y0) : [1, 0];
      const out1 = y > 3.05 ? slope(y1) : [1, 0];
      for (const side of [-1, 1] as const) {
        const a: P3 = [side * w0, y0, z0], b: P3 = [side * w0, y0, z1], c: P3 = [side * w1, y1, z1], d: P3 = [side * w1, y1, z0];
        const n0: P3 = [side * out0[0]!, out0[1]!, 0], n1: P3 = [side * out1[0]!, out1[1]!, 0];
        const skin = (to: Shape, hex: number) => {
          if (side > 0) to.quad(hex, b, a, d, c, [n0, n0, n1, n1]);
          else to.quad(hex, a, b, c, d, [n0, n0, n1, n1]);
        };
        skin(distant, (open || gone) && y > SILL && y < HEAD ? 0x55606b : paint(y));
        if (gone) continue;
        skin(open ? glass : shell, paint(y));
        // The lining inside.
        if (!open && y > CAR_FLOOR && y < 3.6) {
          const k = 0.93;
          inside.quad(y > 3.05 ? CREAM : 0xdcd9d1, [a[0] * k, a[1], a[2]], [d[0] * k, d[1], d[2]], [c[0] * k, c[1], c[2]], [b[0] * k, b[1], b[2]]);
        }
      }
    }
    // Black surrounds to the doors and glass, as one band along the side.
    if (pane) for (const side of [-1, 1]) {
      const x = side * (CAR_HALF_WIDTH + 0.006);
      for (const [y0, y1] of [[SILL - 0.07, SILL], [HEAD, HEAD + 0.07]] as const) shell.span(BLACK, x - 0.006, x + 0.006, y0, y1, z0, z1);
    }
  }
  for (const d of doors) for (const side of [-1, 1]) {
    const x = side * (CAR_HALF_WIDTH + 0.012);
    for (const z of [d - DOOR_HALF - 0.05, d + DOOR_HALF + 0.05]) shell.span(BLACK, x - 0.012, x + 0.012, CAR_FLOOR, DOOR_TOP + 0.05, z - 0.045, z + 0.045);
    shell.span(BLACK, x - 0.012, x + 0.012, DOOR_TOP, DOOR_TOP + 0.09, d - DOOR_HALF - 0.09, d + DOOR_HALF + 0.09);
    shell.span(STEEL, x - 0.05, x + 0.03, CAR_FLOOR - 0.06, CAR_FLOOR, d - DOOR_HALF, d + DOOR_HALF);
    // The step edge and the lamp over the door.
    lamp.span(0xffb03a, x - 0.02, x + 0.02, DOOR_TOP + 0.1, DOOR_TOP + 0.15, d - 0.07, d + 0.07);
  }

  // Ends: the nose at a cab, a flat wall with a gangway at the others.
  for (const end of [-1, 1] as const) {
    if (end === cabAt) buildNose(shell, screen, lamp, inside, distant, half, end);
    else buildGangway(shell, inside, end * half, end);
  }

  // Floor, ceiling, lights, seats, poles and rails.
  const from = cabAt < 0 ? -half + CAB : -half + 0.05;
  const to = cabAt > 0 ? half - CAB : half - 0.05;
  inside.span(FLOOR_GREY, -1.4, 1.4, CAR_FLOOR - 0.08, CAR_FLOOR, back, front);
  inside.span(0xf3f1ea, -1.05, 1.05, 3.4, 3.44, from, to);
  for (const x of [-0.62, 0.62]) lamp.span(0xfff0cf, x - 0.09, x + 0.09, 3.375, 3.4, from + 0.3, to - 0.3);
  for (const [a, b] of benches(length, cabAt)) for (const side of [-1, 1]) {
    const x0 = side * 0.9, x1 = side * 1.34;
    inside.span(SEAT, Math.min(x0, x1), Math.max(x0, x1), CAR_FLOOR + 0.38, CAR_FLOOR + 0.46, a, b);
    inside.span(SEAT, Math.min(side * 1.28, x1), Math.max(side * 1.28, x1), CAR_FLOOR + 0.46, CAR_FLOOR + 0.84, a, b);
    inside.span(DARK, Math.min(side * 1.02, side * 1.3), Math.max(side * 1.02, side * 1.3), CAR_FLOOR, CAR_FLOOR + 0.38, a + 0.08, b - 0.08);
    // Glass draught screens at the ends of each bench, on a pole.
    for (const z of [a - 0.05, b + 0.05]) {
      inside.bar(POLE, [side * 0.88, CAR_FLOOR, z], [side * 0.88, 3.4, z], 0.035, 0.035, 6);
      glass.quad(0xffffff, [side * 0.88, CAR_FLOOR + 0.4, z], [side * 1.34, CAR_FLOOR + 0.4, z], [side * 1.34, CAR_FLOOR + 1.2, z], [side * 0.88, CAR_FLOOR + 1.2, z]);
    }
    inside.bar(POLE, [side * 0.8, 3.08, a], [side * 0.8, 3.08, b], 0.032, 0.032, 6);
    for (let z = a + 0.3; z < b; z += 0.55) {
      inside.bar(DARK, [side * 0.8, 3.08, z], [side * 0.8, 2.86, z], 0.025);
      inside.bar(CREAM, [side * 0.8, 2.86, z - 0.07], [side * 0.8, 2.86, z + 0.07], 0.03, 0.05);
    }
  }
  for (const d of doors) inside.bar(POLE, [0, CAR_FLOOR, d], [0, 3.4, d], 0.038, 0.038, 8);

  // Underneath: frame, equipment boxes and two bogies.
  shell.span(UNDER, -1.2, 1.2, 0.86, CAR_FLOOR - 0.04, -half + 0.25, half - 0.25);
  const spread = (length * BOGIE_SPREAD) / 2;
  for (let z = -spread + 2; z < spread - 2.4; z += 2.6) {
    shell.span(DARK, -1.18, -0.2, 0.38, 0.86, z, z + 2.1);
    shell.span(0x474d55, 0.2, 1.18, 0.42, 0.86, z + 0.2, z + 1.8);
    for (let k = 0; k < 4; k++) shell.span(BLACK, 1.18, 1.195, 0.48, 0.8, z + 0.35 + k * 0.36, z + 0.55 + k * 0.36);
  }
  for (const z of [-spread, spread]) {
    bogie(shell, z);
    distant.span(0x2f343a, -0.85, 0.85, 0.05, 0.8, z - 1.5, z + 1.5);
  }
  // On the roof: two air-conditioning units with grilles.
  for (const z of [-length * 0.27, length * 0.27]) {
    shell.span(0x9299a1, -0.66, 0.66, CAR_TOP - 0.1, CAR_TOP + 0.13, z - 1.5, z + 1.5);
    for (let k = 0; k < 6; k++) shell.span(DARK, -0.5, 0.5, CAR_TOP + 0.13, CAR_TOP + 0.145, z - 1.25 + k * 0.44, z - 1.02 + k * 0.44);
  }
  return { shell, inside, glass, screen, lamp, distant, doors };
}

/** The way a shoulder strip faces at a height. */
function slope(y: number): [number, number] {
  const e = 0.01;
  const [a, b] = [width(Math.max(3.05, y - e)), width(Math.min(CAR_TOP, y + e))];
  const rise = Math.min(CAR_TOP, y + e) - Math.max(3.05, y - e);
  const d = Math.hypot(rise, a - b) || 1;
  return [rise / d, (a - b) / d];
}

/** The benches between the doors, as spans along the car. */
export function benches(length: number, cabAt: 0 | 1 | -1): [number, number][] {
  const doors = doorsOf(length, cabAt);
  return doors.slice(1).map((d, i) => [doors[i]! + DOOR_HALF + 0.32, d - DOOR_HALF - 0.32]);
}

function bogie(to: Shape, z: number) {
  for (const x of [-0.95, 0.95]) {
    to.span(0x2f343a, x - 0.09, x + 0.09, 0.44, 0.66, z - 1.6, z + 1.6);
    to.span(0x22262b, x - 0.12, x + 0.12, 0.3, 0.56, z - 1.3, z - 0.9);
    to.span(0x22262b, x - 0.12, x + 0.12, 0.3, 0.56, z + 0.9, z + 1.3);
    // Springs and the damper.
    for (const dz of [-0.28, 0.28]) to.bar(0x5b636c, [x, 0.62, z + dz], [x, 0.9, z + dz], 0.2, 0.2, 8);
    to.bar(0x9aa2aa, [x + Math.sign(x) * 0.14, 0.6, z - 0.7], [x + Math.sign(x) * 0.14, 0.82, z + 0.1], 0.06);
  }
  to.span(0x2f343a, -0.9, 0.9, 0.42, 0.6, z - 0.25, z + 0.25);
  for (const dz of [-1.1, 1.1]) {
    to.bar(0x6d757d, [-0.85, 0.42, z + dz], [0.85, 0.42, z + dz], 0.14, 0.14, 8);
    for (const x of [-0.72, 0.72]) {
      to.wheel(0x7c848c, x - 0.065, x + 0.065, 0.42, z + dz, 0.42, 16);
      to.wheel(0x59616a, x - Math.sign(x) * 0.09 - 0.02, x - Math.sign(x) * 0.09 + 0.02, 0.42, z + dz, 0.455, 16);
      to.wheel(0xb4bac0, x + Math.sign(x) * 0.05, x + Math.sign(x) * 0.07, 0.42, z + dz, 0.3, 12);
    }
  }
}

function buildNose(shell: Shape, screen: Shape, lamp: Shape, inside: Shape, distant: Shape, half: number, end: 1 | -1) {
  const across = Array.from({ length: 15 }, (_, i) => -1 + i / 7);
  const rows = [0.5, 0.66, 0.8, 0.95, 1.1, 1.24, 1.36, 1.5, 1.64, 1.76, 1.9, 2.05, 2.25, 2.5, 2.75, 2.92, 3.05, 3.24, 3.44, 3.6, 3.72, 3.8, CAR_TOP];
  const point = (y: number, t: number): P3 => [t * width(y) * end, y, nose(half, y, t) * end];
  const facing = (y: number, t: number): P3 => {
    const e = 0.02;
    const [l, r] = [point(y, Math.max(-1, t - e)), point(y, Math.min(1, t + e))];
    const [d, u] = [point(Math.max(0.5, y - e), t), point(Math.min(CAR_TOP - 0.001, y + e), t)];
    const a = [r[0] - l[0], r[1] - l[1], r[2] - l[2]] as const;
    const b = [u[0] - d[0], u[1] - d[1], u[2] - d[2]] as const;
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as const;
    const size = Math.hypot(...n) || 1;
    return [n[0] / size, n[1] / size, n[2] / size];
  };
  for (let r = 1; r < rows.length; r++) {
    const [y0, y1] = [rows[r - 1]!, rows[r]!];
    const y = (y0 + y1) / 2;
    for (let i = 1; i < across.length; i++) {
      const [t0, t1] = [across[i - 1]!, across[i]!];
      const t = Math.abs(t0 + t1) / 2;
      const windscreen = y > 1.9 && y < 3.05 && t < 0.86;
      // A black mask from the lamps to the roof, silver cheeks, the blue band sweeping down to the coupler.
      const colour = y > 3.44 ? SHADE : y > 0.95 && t < 0.86 ? BLACK : y > 1.36 && y < 1.76 ? BLUE : y < 0.66 ? DARK : t > 0.86 && y > 1.76 ? BLACK : SILVER;
      const corners: [P3, P3, P3, P3] = [point(y0, t0), point(y0, t1), point(y1, t1), point(y1, t0)];
      const normals: [P3, P3, P3, P3] = [facing(y0, t0), facing(y0, t1), facing(y1, t1), facing(y1, t0)];
      for (const to of [windscreen ? screen : shell, distant]) to.quad(colour, ...corners, normals);
    }
    // Sides, from the nose's edge back to the straight shell, with a cab window in each.
    for (const side of [-1, 1] as const) {
      const [w0, w1] = [width(y0) * side, width(y1) * side];
      const [f0, f1] = [nose(half, y0, 1) * end, nose(half, y1, 1) * end];
      const straight = (half - 2.9) * end;
      const n0 = y > 3.05 ? slope(y0) : [1, 0];
      const n1 = y > 3.05 ? slope(y1) : [1, 0];
      const na: P3 = [side * n0[0]!, n0[1]!, 0], nb: P3 = [side * n1[0]!, n1[1]!, 0];
      const quad = (first: Shape, colour: number, za0: number, za1: number, zb0: number, zb1: number) => {
        const a: P3 = [w0, y0, za0], b: P3 = [w0, y0, zb0], c: P3 = [w1, y1, zb1], d: P3 = [w1, y1, za1];
        for (const to of [first, distant]) {
          if (side * end > 0) to.quad(colour, b, a, d, c, [na, na, nb, nb]);
          else to.quad(colour, a, b, c, d, [na, na, nb, nb]);
        }
      };
      const colour = paint(y);
      if (y > 1.98 && y < 2.92) {
        const [w, v] = [straight + 0.55 * end, straight + 1.15 * end];
        quad(shell, colour, straight, straight, w, w);
        quad(screen, BLACK, w, w, v, v);
        quad(shell, BLACK, v, v, f0, f1);
      } else quad(shell, colour, straight, straight, f0, f1);
    }
  }
  // Lamps set into the cheeks, a light bar over the screen, wipers, the coupler and its skirt.
  const z = (y: number, t: number, out = 0.02) => (nose(half, y, t) + out) * end;
  for (const side of [-1, 1]) {
    shell.bar(BLACK, [side * 0.55, 1.95, z(1.95, 0.4)], [side * 0.12, 2.62, z(2.62, 0.1)], 0.018);
    for (const h of [0.95, 1.05]) shell.bar(STEEL, [side * 0.35, h - 0.35, z(h, 0.25, 0)], [side * 0.35, h - 0.35, z(h, 0.25, 0.06)], 0.1);
  }
  lamp.span(0xfff0cf, -0.32, 0.32, 3.3, 3.34, Math.min(z(3.32, 0.2, 0), z(3.32, 0.2, 0.05)), Math.max(z(3.32, 0.2, 0), z(3.32, 0.2, 0.05)));
  const tip = half * end;
  shell.span(UNDER, -0.22, 0.22, 0.52, 0.82, Math.min(tip, tip - 0.6 * end), Math.max(tip, tip - 0.6 * end));
  shell.bar(STEEL, [0, 0.67, tip - 0.1 * end], [0, 0.67, tip + 0.26 * end], 0.26, 0.26, 10);
  shell.span(DARK, -0.2, 0.2, 0.5, 0.84, Math.min(tip + 0.2 * end, tip + 0.32 * end), Math.max(tip + 0.2 * end, tip + 0.32 * end));

  // The cab: desk, screens, handle, seat and the wall behind, with a window in its door.
  const at = (d: number) => (half - d) * end;
  const box = (hex: number, x0: number, x1: number, y0: number, y1: number, d0: number, d1: number, to = inside) =>
    to.span(hex, x0, x1, y0, y1, Math.min(at(d0), at(d1)), Math.max(at(d0), at(d1)));
  box(0x343a42, -1, 1, CAR_FLOOR, 1.82, 0.95, 1.2);
  box(0x23282f, -1.05, 1.05, 1.82, 1.88, 0.88, 1.36);
  for (const [x, hex] of [[-0.62, 0x2f86c8], [0, 0x37b26c], [0.62, 0xd59b2d]] as const) {
    box(0x101318, x - 0.25, x + 0.25, 1.88, 2.1, 0.94, 1);
    box(hex, x - 0.21, x + 0.21, 1.91, 2.07, 1, 1.005, lamp);
  }
  inside.bar(0xb8bec4, [-0.42 * end, 1.88, at(1.24)], [-0.42 * end, 2.04, at(1.18)], 0.04);
  inside.bar(0xc4261d, [-0.5 * end, 2.05, at(1.18)], [-0.34 * end, 2.05, at(1.18)], 0.06);
  inside.bar(0xc4261d, [0.42 * end, 1.88, at(1.24)], [0.42 * end, 1.94, at(1.24)], 0.12, 0.12, 10);
  for (let k = 0; k < 6; k++) box([0x5fe07a, 0xffc53d, 0xff5a4a][k % 3]!, -0.95 + k * 0.09, -0.9 + k * 0.09, 1.88, 1.9, 1.26, 1.32, lamp);
  box(0x23324a, -0.26, 0.26, CAR_FLOOR + 0.42, CAR_FLOOR + 0.52, 1.6, 2.1);
  box(0x23324a, -0.26, 0.26, CAR_FLOOR + 0.52, CAR_FLOOR + 1.15, 2.08, 2.18);
  box(DARK, -0.06, 0.06, CAR_FLOOR, CAR_FLOOR + 0.42, 1.8, 1.9);
  for (const [x0, x1] of [[-1.4, -0.42], [0.42, 1.4]] as const) box(CREAM, x0, x1, CAR_FLOOR, 3.42, CAB - 0.06, CAB);
  box(CREAM, -0.42, 0.42, 3.05, 3.42, CAB - 0.06, CAB);
  box(0xc9ced4, -0.42, 0.42, CAR_FLOOR, 2.1, CAB - 0.05, CAB - 0.01);
  box(BLACK, -0.42, 0.42, 2.98, 3.05, CAB - 0.05, CAB - 0.01);
  inside.span(FLOOR_GREY, -1.38, 1.38, CAR_FLOOR - 0.08, CAR_FLOOR, Math.min(at(0.5), at(2.9)), Math.max(at(0.5), at(2.9)));
}

function buildGangway(shell: Shape, inside: Shape, z: number, end: 1 | -1) {
  const [z0, z1] = [Math.min(z, z - 0.1 * end), Math.max(z, z - 0.1 * end)];
  for (const [x0, x1] of [[-1.43, -0.62], [0.62, 1.43]] as const) shell.span(SHADE, x0, x1, 0.86, 3.24, z0, z1);
  shell.span(SHADE, -1.2, 1.2, 3.1, 3.5, z0, z1);
  shell.span(SHADE, -0.85, 0.85, 3.5, 3.72, z0, z1);
  shell.span(SHADE, -0.62, 0.62, 0.86, CAR_FLOOR, z0, z1);
  // The lining of that wall.
  for (const [x0, x1] of [[-1.36, -0.62], [0.62, 1.36]] as const) inside.span(CREAM, x0, x1, CAR_FLOOR, 3.4, Math.min(z - 0.13 * end, z - 0.1 * end), Math.max(z - 0.13 * end, z - 0.1 * end));
  inside.span(CREAM, -0.62, 0.62, 3.1, 3.4, Math.min(z - 0.13 * end, z - 0.1 * end), Math.max(z - 0.13 * end, z - 0.1 * end));
  // Half of the bellows each side of the coupling: ribs, and a floor to walk over.
  for (let k = 0; k < 4; k++) {
    const at = z + end * (0.06 + k * 0.13);
    const g = 0.95 - (k % 2) * 0.05;
    for (const x of [-g, g]) shell.span(0x24282e, x - 0.05, x + 0.05, 0.9, 3.3, at - 0.05, at + 0.05);
    shell.span(0x24282e, -g, g, 3.2, 3.3, at - 0.05, at + 0.05);
    shell.span(0x24282e, -g, g, 0.84, 0.94, at - 0.05, at + 0.05);
  }
  inside.span(0x565c64, -0.85, 0.85, CAR_FLOOR - 0.05, CAR_FLOOR, Math.min(z, z + end * 0.52), Math.max(z, z + end * 0.52));
}

/** A leaf of a pair of doors: `way` is the direction it slides to open. */
function leaves(doors: readonly number[], side: 1 | -1, way: 1 | -1) {
  const made = new Shape();
  const x = side * (CAR_HALF_WIDTH + 0.035);
  for (const d of doors) {
    const [z0, z1] = way > 0 ? [d + 0.008, d + DOOR_HALF] : [d - DOOR_HALF, d - 0.008];
    const part = (hex: number, y0: number, y1: number, a: number, b: number) => made.span(hex, x - 0.025, x + 0.025, y0, y1, a, b);
    part(SILVER, CAR_FLOOR, 1.36, z0, z1);
    part(BLUE, 1.36, 1.76, z0, z1);
    part(SILVER, 1.76, 1.92, z0, z1);
    part(SILVER, 2.88, DOOR_TOP, z0, z1);
    for (const [a, b] of [[z0, z0 + 0.12], [z1 - 0.12, z1]] as const) part(BLACK, 1.92, 2.88, a, b);
    // The rubber where the leaves meet.
    const edge = way > 0 ? z0 : z1;
    part(BLACK, CAR_FLOOR, DOOR_TOP, edge - 0.012, edge + 0.012);
  }
  return made.build();
}

function pantograph(looks: Looks): Group {
  const group = new Group();
  const part = (build: (s: Shape) => void) => {
    const s = new Shape();
    build(s);
    return new Mesh(s.build(), looks.metal);
  };
  group.add(part((s) => {
    s.span(0x5b636c, -0.6, 0.6, 0.12, 0.18, -0.7, 0.7);
    for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.6]) s.bar(0x8a3b2a, [x, 0, z], [x, 0.12, z], 0.12, 0.12, 8);
  }));
  // Lower arm, upper arm and the head, posed by `poseGraph`.
  const lower = part((s) => s.bar(0x9aa2aa, [0, 0, 0], [0, 0, 1], 0.09));
  const upper = part((s) => {
    for (const x of [-1, 1]) s.bar(0xb4bac0, [x * 0.06, 0, 0], [x * 0.42, 0, 1], 0.045);
  });
  const head = part((s) => {
    for (const z of [-0.14, 0.14]) s.bar(0x23262b, [-0.65, 0, z], [0.65, 0, z], 0.05, 0.04);
    for (const x of [-1, 1]) {
      s.bar(0xb4bac0, [x * 0.65, 0, 0], [x * 0.92, -0.16, 0], 0.04);
      s.bar(0xb4bac0, [x * 0.42, -0.08, -0.14], [x * 0.42, -0.02, 0.14], 0.035);
    }
  });
  group.add(lower, upper, head);
  group.userData.arms = { lower, upper, head };
  return group;
}

const ARM = 1.05;
/** Sets a pantograph's head `reach` metres above its base. */
export function poseGraph(graph: Group, reach: number) {
  const { lower, upper, head } = graph.userData.arms as { lower: Mesh; upper: Mesh; head: Mesh };
  const rise = Math.max(0.12, Math.min(ARM * 1.96, reach - 0.18));
  // Two equal arms folding at the knee, foot and head in one upright line.
  const lean = Math.asin(rise / 2 / ARM);
  lower.position.set(0, 0.18, 0);
  lower.scale.z = ARM;
  lower.rotation.x = -lean;
  const knee = { y: 0.18 + Math.sin(lean) * ARM, z: Math.cos(lean) * ARM };
  upper.position.set(0, knee.y, knee.z);
  upper.scale.z = ARM;
  upper.rotation.x = Math.PI + lean;
  head.position.set(0, 0.18 + rise, 0);
}

/** Lettering on a dark display, or null where there is no page to draw it on. */
function lettering(wide: number, high: number, transparent = false) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(wide * 256);
  canvas.height = Math.round(high * 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(wide, high), new MeshBasicMaterial({ map: texture, toneMapped: false, transparent }));
  return { mesh, texture, canvas, pen: canvas.getContext('2d')! };
}

function destination() {
  const made = lettering(1.5, 0.26);
  if (!made) return null;
  const { mesh, texture, canvas, pen } = made;
  let shown = '';
  return {
    mesh,
    write(text: string) {
      if (text === shown) return;
      shown = text;
      pen.fillStyle = '#0a0c10';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#ffb21f';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      let size = canvas.height * 0.7;
      pen.font = `700 ${size}px sans-serif`;
      size *= Math.min(1, (canvas.width * 0.94) / pen.measureText(text).width);
      pen.font = `700 ${size}px sans-serif`;
      pen.fillText(text, canvas.width / 2, canvas.height * 0.54);
      texture.needsUpdate = true;
    },
  };
}

/** The metro's mark: two sweeping lines over its name. */
function badge() {
  const made = lettering(0.8, 0.46, true);
  if (!made) return null;
  const { mesh, canvas, pen } = made;
  const w = canvas.width;
  pen.strokeStyle = pen.fillStyle = '#ffffff';
  pen.lineWidth = w * 0.045;
  pen.lineCap = 'round';
  for (const k of [0, 1]) {
    pen.beginPath();
    pen.moveTo(w * (0.34 + k * 0.1), w * 0.3);
    pen.quadraticCurveTo(w * (0.42 + k * 0.08), w * 0.06, w * (0.66 + k * 0.02), w * (0.09 + k * 0.1));
    pen.stroke();
  }
  pen.textAlign = 'center';
  pen.font = `700 ${w * 0.115}px sans-serif`;
  pen.fillText('KAIRO METRO', w / 2, w * 0.5);
  return mesh;
}

export type CarKind = { length: number; cabAt: 0 | 1 | -1; pantograph?: boolean };

/** Cars share geometry: one set for each length and end. */
export class MetroCars {
  private readonly shells = new Map<string, { shell: BufferGeometry; inside: BufferGeometry; glass: BufferGeometry; screen: BufferGeometry | null; lamp: BufferGeometry; distant: BufferGeometry; doors: number[]; leaves: { geometry: BufferGeometry; side: 1 | -1; way: 1 | -1 }[] }>();
  private lampGeometry: BufferGeometry | null = null;

  constructor(private readonly looks: Looks) {}

  build({ length, cabAt, pantograph: graph }: CarKind): MetroCar {
    const { looks } = this;
    const key = `${length.toFixed(2)}|${cabAt}`;
    let made = this.shells.get(key);
    if (!made) {
      const { shell, inside, glass, screen, lamp, distant, doors } = buildShell(length, cabAt);
      made = {
        shell: shell.build(), inside: inside.build(), glass: glass.build(), screen: screen.empty ? null : screen.build(), lamp: lamp.build(), distant: distant.build(), doors,
        leaves: ([-1, 1] as const).flatMap((side) => ([-1, 1] as const).map((way) => ({ geometry: leaves(doors, side, way), side, way }))),
      };
      this.shells.set(key, made);
    }
    const outer = new Group();
    const group = new Group();
    const far = new Mesh(made.distant, looks.steel);
    far.visible = false;
    outer.add(group, far);
    const add = (geometry: BufferGeometry, material: Material, shadow = false) => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      group.add(mesh);
      return mesh;
    };
    add(made.shell, looks.steel, true).name = 'MetroShell';
    add(made.inside, looks.inside);
    const glass = add(made.glass, looks.glass);
    glass.renderOrder = 2;
    if (made.screen) add(made.screen, looks.tinted).renderOrder = 3;
    add(made.lamp, looks.lamp);
    const slides = made.leaves.map(({ geometry, side, way }) => ({ mesh: add(geometry, looks.steel, false), side, way }));
    const lamps: MetroCar['lamps'] = [];
    let display: MetroCar['display'] = null;
    if (cabAt) {
      this.lampGeometry ??= (() => {
        const s = new Shape();
        s.bar(0xffffff, [0, 0, -0.03], [0, 0, 0.03], 0.24, 0.13, 10);
        return s.build();
      })();
      const half = length / 2;
      for (const side of [-1, 1]) for (const tail of [false, true]) {
        const y = tail ? 1.08 : 1.34;
        const t = 0.76;
        const mesh = add(this.lampGeometry, tail ? looks.red : looks.white);
        mesh.position.set(side * t * width(y), y, (nose(half, y, t) + 0.03) * cabAt);
        mesh.rotation.y = side * 0.75 * cabAt;
        mesh.scale.setScalar(tail ? 0.8 : 1.45);
        lamps.push({ mesh, end: cabAt, tail });
      }
      const sign = destination();
      if (sign) {
        const y = 2.86;
        sign.mesh.position.set(0, y, (nose(half, y, 0.35) + 0.035) * cabAt);
        sign.mesh.rotation.set(-0.72 * cabAt, cabAt < 0 ? Math.PI : 0, 0, 'YXZ');
        sign.mesh.rotation.x = -0.72;
        group.add(sign.mesh);
        display = sign;
      }
      const mark = badge();
      if (mark) {
        mark.position.set(0, 1.55, (nose(half, 1.3, 0) + 0.02) * cabAt);
        mark.rotation.y = cabAt < 0 ? Math.PI : 0;
        group.add(mark);
      }
    }
    let arm: Group | null = null;
    if (graph) {
      arm = pantograph(looks);
      arm.position.y = CAR_TOP + 0.02;
      group.add(arm);
    }
    return { group: outer, close: group, far, leaves: slides, lamps, display, pantograph: arm, cabAt, length, doors: made.doors };
  }
}

/** Slides a car's doors: `open` for each side, 0 to 1. */
export function slide(car: MetroCar, left: number, right: number) {
  for (const { mesh, side, way } of car.leaves) mesh.position.z = way * (side < 0 ? left : right) * (DOOR_HALF - 0.04);
}

/** Beyond this a car is drawn as one mesh. */
const NEAR = 150;
/** Chooses how much of a car to draw from `away` metres. */
export function detail(car: MetroCar, away: number) {
  car.close.visible = away < NEAR;
  car.far.visible = !car.close.visible;
}
