/**
 * The terminal: three glazed halls under curved roofs with timber undersides, carried on forked
 * white columns, with a departure hall inside. The walls stay up to `SILL`; everything above that
 * goes in `upper`, which lifts away when the camera looks down on an explorer inside.
 */
import { Group } from 'three';
import {
  AIRSIDE_COLUMNS, BENCHES, CAROUSEL, DESK, HALL_COLUMNS, HALL_TREES, LANDSIDE_COLUMNS, SCREENS, SECURITY, SHOPS, STANDS, TERMINAL,
} from '../../data/airportPlan.ts';
import { Parts, random, type P3 } from './build.ts';
import { hallAt, HALF, MID_Z, reach, ROOFS, roofTop, roofUnder, type Hall } from './roofline.ts';
import type { Surfaces } from './surfaces.ts';

const GROUND = 0.17;
/** How high the walls reach when the rest is lifted away; the collision boxes are as tall. */
const SILL = 2.2;
/** The solid band between the ground floor and the tall glass above it. */
const BAND = [4.5, 5.6] as const;
/** The gallery's floor, and how far it reaches in from the airside wall. */
export const GALLERY = { y: 5.4, depth: 9 };
/** Metres between mullions. */
const BAY = 3.2;
/** The two ways in from the road: middle and width. */
export const ENTRANCES = [[8, 6], [30, 4]] as const;
const { minX, maxX, minZ, maxZ } = TERMINAL;

const steps = (from: number, to: number, most: number) => {
  const n = Math.max(1, Math.round((to - from) / most));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

/** One hall's roof shell: metal above, a white edge, timber under the canopies, a pale vault inside. */
export function shell(s: Surfaces, hall: Hall, to: Group, detail: boolean) {
  const { look } = s;
  const parts = new Parts();
  const xs = steps(hall.roof0, hall.roof1, detail ? 3.4 : 9);
  const zs = [...steps(-1, 1, detail ? 0.16 : 0.5)];
  const edge = (x: number) => HALF + reach(hall, x);
  parts.sheet(look.roof, xs.map((x) => zs.map((v): P3 => [x, roofTop(hall, x, MID_Z + v * edge(x)), MID_Z + v * edge(x)])), true);
  // Under the canopies, then inside, meeting at the glass.
  const under = (x: number, z: number): P3 => [x, roofUnder(hall, x, z), z];
  const inside = xs.filter((x) => x > hall.minX && x < hall.maxX);
  const within = [hall.minX, ...inside, hall.maxX];
  for (const side of [-1, 1]) {
    const across = [0, 0.33, 0.67, 1];
    const rows = xs.map((x) => across.map((t) => under(x, MID_Z + side * (HALF + reach(hall, x) * t))));
    parts.sheet(look.soffit, rows, side < 0);
  }
  for (const [from, to] of [[hall.roof0, hall.minX], [hall.maxX, hall.roof1]] as const) {
    parts.sheet(look.soffit, steps(from, to, 3).map((x) => steps(minZ, maxZ, 8).map((z) => under(x, z))));
  }
  parts.sheet(look.ceiling, within.map((x) => steps(minZ, maxZ, 5).map((z) => under(x, z))));
  // The white edge, all the way round, standing a little proud of the roof.
  for (const side of [-1, 1]) {
    for (let i = 1; i < xs.length; i++) {
      const at = (x: number, y: number, out: number): P3 => {
        const z = MID_Z + side * (edge(x) + out);
        return [x, (y ? roofTop(hall, x, z) + 0.12 : roofUnder(hall, x, MID_Z + side * edge(x)) - 0.06), z];
      };
      const [a, b] = side > 0 ? [xs[i - 1]!, xs[i]!] : [xs[i]!, xs[i - 1]!];
      parts.quad(look.white, at(a, 0, -0.12), at(b, 0, -0.12), at(b, 1, 0.14), at(a, 1, 0.14));
      parts.quad(look.white, at(a, 1, 0.14), at(b, 1, 0.14), at(b, 1, -0.7), at(a, 1, -0.7));
      parts.quad(look.white, at(a, 0, -0.5), at(b, 0, -0.5), at(b, 0, -0.12), at(a, 0, -0.12));
    }
  }
  for (const [x, side] of [[hall.roof0, -1], [hall.roof1, 1]] as const) {
    const vs = side < 0 ? zs : [...zs].reverse();
    for (let i = 1; i < vs.length; i++) {
      const at = (v: number, top: boolean): P3 => {
        const z = MID_Z + v * edge(x);
        return [x + side * (top ? 0.12 : 0), top ? roofTop(hall, x, z) + 0.12 : roofUnder(hall, x, z) - 0.06, z];
      };
      parts.quad(look.white, at(vs[i - 1]!, false), at(vs[i]!, false), at(vs[i]!, true), at(vs[i - 1]!, true));
    }
  }
  if (detail) {
    // Rows of rooflights, each a dark pane in a pale frame, laid on the curve.
    const from = hall.minX + 14;
    const to = hall.maxX - 14;
    for (const z of [-641, -627, -613]) {
      for (let x = from; x + 7 <= to; x += 9.2) {
        const y = (px: number, pz: number, lift: number): P3 => [px, roofTop(hall, px, pz) + lift, pz];
        for (const [look2, grow, lift] of [[look.pale, 0.35, 0.16], [look.skylight, 0, 0.24]] as const) {
          const [x0, x1, z0, z1] = [x - grow, x + 7 + grow, z - 3.4 - grow, z + 3.4 + grow];
          parts.sheet(look2, steps(x0, x1, 2.6).map((px) => [z0, z, z1].map((pz) => y(px, pz, lift))), true);
        }
        parts.strut(look.pale, y(x + 3.5, z - 3.4, 0.27), y(x + 3.5, z + 3.4, 0.27), 0.14, 0.08);
      }
    }
    // Plant on the lee side of the crown.
    for (let x = from + 6; x < to; x += 26) {
      const y = roofTop(hall, x, -620);
      parts.box(look.pale, x, x + 3.6, y - 0.3, y + 1.3, -621.4, -619);
      parts.box(look.steel, x + 0.4, x + 1.6, y + 1.3, y + 1.45, -620.9, -619.6);
      parts.box(look.steel, x + 2, x + 3.2, y + 1.3, y + 1.45, -620.9, -619.6);
    }
    // Lights set in the timber, and lit ribs across the vault.
    for (let x = hall.roof0 + 4; x < hall.roof1 - 3; x += 6.4) {
      for (const side of [-1, 1]) {
        const z = MID_Z + side * (HALF + reach(hall, x) * 0.5);
        const y = roofUnder(hall, x, z) - 0.03;
        parts.quad(look.lamp, [x, y, z], [x + 1, y, z], [x + 1, y, z + 0.18], [x, y, z + 0.18]);
      }
    }
    for (let x = Math.ceil((hall.minX + 4) / 8) * 8; x < hall.maxX - 2; x += 8) {
      const run = steps(minZ + 0.6, maxZ - 0.6, 6);
      for (let i = 1; i < run.length; i++) {
        const [a, b] = [run[i - 1]!, run[i]!];
        const y = (z: number, drop: number) => roofUnder(hall, x, z) - drop;
        parts.strut(look.white, [x, y(a, 0.2), a], [x, y(b, 0.2), b], 0.34, 0.42);
        parts.quad(look.lamp, [x + 1.4, y(a, 0.05), a], [x + 1.75, y(a, 0.05), a], [x + 1.75, y(b, 0.05), b], [x + 1.4, y(b, 0.05), b]);
      }
    }
  }
  parts.build(to, `Roof_${hall.id}_`);
}

/**
 * A stretch of glazed wall. `point` turns a distance along it and a distance out from it into a
 * place; `top` is where the roof meets it. Openings are doorways, clear to 3 m.
 */
function glazing(
  s: Surfaces, low: Parts, high: Parts, from: number, to: number,
  point: (t: number, out: number) => [number, number], top: (t: number) => number,
  { openings = [], base = GROUND, band = true, mirror = false }: { openings?: readonly (readonly [number, number])[]; base?: number; band?: boolean; mirror?: boolean } = {},
) {
  const { look } = s;
  const next = random(Math.round(Math.abs(from * 31 + to * 17)) + 5);
  const p = (t: number, y: number, out = 0): P3 => {
    const [x, z] = point(t, out);
    return [x, y, z];
  };
  const doors = openings.map(([mid, width]) => [mid - width / 2, mid + width / 2] as const);
  const marks = [...new Set([...steps(from, to, BAY), ...doors.flat()])].sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1]! > 0.02);
  const face = (parts: Parts, surface: typeof look.glass, a: number, b: number, y0: number, ya: number, yb: number, out: number, tilt = 0) => {
    const [l, r, yl, yr] = mirror ? [b, a, yb, ya] : [a, b, ya, yb];
    const corners = [p(l, y0, out), p(r, y0, out), p(r, yr, out), p(l, yl, out)] as const;
    if (!tilt) return parts.quad(surface, ...corners);
    // Real panes never sit quite true, which is what breaks up their reflections.
    const [ox, oz] = [point(l, 1)[0] - point(l, 0)[0], point(l, 1)[1] - point(l, 0)[1]];
    const n: P3 = [ox + (next() - 0.5) * tilt, (next() - 0.5) * tilt, oz + (next() - 0.5) * tilt];
    const length = Math.hypot(...n);
    parts.quad(surface, ...corners, undefined, Array(4).fill(n.map((v) => v / length)));
  };
  for (let i = 1; i < marks.length; i++) {
    const [a, b] = [marks[i - 1]!, marks[i]!];
    const open = doors.some(([x0, x1]) => a >= x0 - 0.01 && b <= x1 + 0.01);
    if (base < SILL && !open) face(low, look.glass, a, b, 0.5, SILL, SILL, 0, 0.03);
    if (base < BAND[0]) face(high, look.glass, a, b, open ? 3 : Math.max(SILL, base), BAND[0], BAND[0], 0, 0.03);
    const y = Math.max(BAND[1], base);
    // Two lights, one above the other, so that each catches the sky differently.
    const mid = Math.min(9.4, Math.min(top(a), top(b)) - 0.4);
    if (mid > y) {
      face(high, look.glass, a, b, y, mid, mid, 0, 0.05);
      face(high, look.glass, a, b, mid, top(a), top(b), 0, 0.05);
    } else face(high, look.glass, a, b, y, top(a), top(b), 0, 0.05);
  }
  const bar = (parts: Parts, a: P3, b: P3, w: number, h: number, surface = look.frame) => parts.strut(surface, a, b, w, h);
  for (const t of marks) {
    const inDoor = doors.some(([x0, x1]) => t > x0 + 0.01 && t < x1 - 0.01);
    if (base < SILL && !inDoor) bar(low, p(t, GROUND, 0.03), p(t, SILL, 0.03), 0.1, 0.2);
    bar(high, p(t, inDoor ? 3 : Math.max(SILL, base), 0.03), p(t, top(t), 0.03), 0.1, 0.22);
  }
  // Transoms, only where the roof is above them.
  for (const y of [SILL, 3, 7.5, 9.4, 11.3, 13.2, 15.1, 17, 18.9, 20.8]) {
    if (y < base) continue;
    let start: number | null = null;
    for (let i = 0; i < marks.length; i++) {
      const fits = top(marks[i]!) > y + 0.25;
      if (fits) start ??= marks[i]!;
      if (start !== null && (!fits || i === marks.length - 1)) {
        const end = marks[fits ? i : i - 1]!;
        if (end > start) bar(high, p(start, y, 0.03), p(end, y, 0.03), y === 9.4 || y === 15.1 ? 0.16 : 0.1, y === 9.4 || y === 15.1 ? 0.22 : 0.09);
        start = null;
      }
    }
  }
  if (base < SILL) {
    let t = from;
    for (const [x0, x1] of [...doors, [to, to] as const]) {
      if (x0 > t) bar(low, p(t, 0.34, 0), p(x0, 0.34, 0), 0.34, 0.36, look.pale);
      t = x1;
    }
  }
  if (band && base < BAND[0]) {
    const mid = (BAND[0] + BAND[1]) / 2;
    bar(high, p(from, mid, 0.12), p(to, mid, 0.12), 0.62, BAND[1] - BAND[0], look.white);
    bar(high, p(from, BAND[0] - 0.02, 0.4), p(to, BAND[0] - 0.02, 0.4), 0.1, 0.08, look.steel);
  }
}

/** A forked white column: a foot, a trunk that widens as it rises, and arms up to the canopy. */
function forkedColumn(s: Surfaces, parts: Parts, x: number, z: number, out: 1 | -1) {
  const { white, pale } = s.look;
  const hall = hallAt(x);
  const fork = hall.id === 'centre' ? 7.4 : 5.8;
  const spread = hall.id === 'centre' ? 6 : 4.6;
  parts.box(pale, x - 0.75, x + 0.75, GROUND, 0.5, z - 0.75, z + 0.75);
  parts.strut(white, [x, 0.5, z], [x, fork, z], 1, 0.85, 1.3, 1.05);
  for (const [dx, dz] of [[-1, out * 2.4], [1, out * 2.4]] as const) {
    const [tx, tz] = [Math.max(hall.roof0 + 1, Math.min(hall.roof1 - 1, x + dx * spread)), z + dz];
    parts.strut(white, [x + dx * 0.3, fork - 0.35, z], [tx, roofUnder(hall, tx, tz) + 0.15, tz], 0.72, 0.95, 0.42, 0.5);
  }
  // The third arm, back to the wall head.
  const back = z - out * 2.4;
  parts.strut(white, [x, fork - 0.2, z], [x, roofUnder(hall, x, back) + 0.15, back], 0.5, 0.6, 0.34, 0.4);
}

export function walls(s: Surfaces, hall: Hall, base: Group, upper: Group) {
  const { look } = s;
  const low = new Parts();
  const high = new Parts();
  const first = hall.minX === minX;
  const last = hall.maxX === maxX;
  const top = (x: number, z: number) => roofUnder(hall, x, z) + 0.12;
  const within = (list: readonly (readonly [number, number])[]) => list.filter(([x]) => x > hall.minX && x < hall.maxX);
  glazing(s, low, high, hall.minX, hall.maxX, (t, out) => [t, minZ - out], (x) => top(x, minZ), { mirror: true });
  glazing(s, low, high, hall.minX, hall.maxX, (t, out) => [t, maxZ + out], (x) => top(x, maxZ), { openings: within(ENTRANCES) });
  if (first) glazing(s, low, high, minZ, maxZ, (t, out) => [minX - out, t], (z) => top(minX, z));
  if (last) glazing(s, low, high, minZ, maxZ, (t, out) => [maxX + out, t], (z) => top(maxX, z), { mirror: true });
  // Where the middle hall rises past its neighbours, glass closes the step between the roofs.
  if (hall.id === 'centre') {
    const [west, , east] = ROOFS;
    for (const [x, beside, side] of [[hall.minX, west!, -1], [hall.maxX, east!, 1]] as const) {
      const run = steps(minZ, maxZ, BAY);
      for (let i = 1; i < run.length; i++) {
        const [a, b] = side < 0 ? [run[i - 1]!, run[i]!] : [run[i]!, run[i - 1]!];
        high.quad(look.glass, [x, roofTop(beside, x, a) - 0.2, a], [x, roofTop(beside, x, b) - 0.2, b], [x, top(x, b), b], [x, top(x, a), a]);
      }
      for (const z of run) high.strut(look.frame, [x, roofTop(beside, x, z) - 0.2, z], [x, top(x, z), z], 0.12, 0.12);
      high.strut(look.white, [x, roofTop(beside, x, minZ) - 0.1, minZ], [x, roofTop(beside, x, maxZ) - 0.1, maxZ], 0.5, 0.5);
    }
  }
  for (const [row, out] of [[AIRSIDE_COLUMNS, -1], [LANDSIDE_COLUMNS, 1]] as const) {
    for (const x of row.xs) if (x > hall.minX && x < hall.maxX) forkedColumn(s, high, x, row.z, out);
  }
  // The gates: a dark portal in the glass, with its letter lit above.
  STANDS.forEach((stand, i) => {
    const x = stand + 4.3;
    if (x < hall.minX || x > hall.maxX) return;
    for (const dx of [-1.55, 1.35]) low.box(look.steel, x + dx, x + dx + 0.2, GROUND, SILL, minZ - 0.35, minZ - 0.05);
    low.box(look.dark, x - 1.35, x + 1.35, 0.3, SILL, minZ - 0.12, minZ - 0.06);
    for (const dx of [-1.55, 1.35]) high.box(look.steel, x + dx, x + dx + 0.2, SILL, 3, minZ - 0.35, minZ - 0.05);
    high.box(look.steel, x - 2.1, x + 2.1, 3, 3.35, minZ - 1.7, minZ + 0.05);
    high.quad(look.lamp, [x - 1.4, 2.99, minZ - 1.4], [x + 1.4, 2.99, minZ - 1.4], [x + 1.4, 2.99, minZ - 1.1], [x - 1.4, 2.99, minZ - 1.1]);
    const letter = 'ABCDEF'[i]!;
    high.box(look.dark, stand - 1.6, stand + 1.6, 4.42, 5.7, minZ - 0.72, minZ - 0.4);
    low.box(look.dark, x - 1.35, x + 1.35, 0.3, SILL, minZ + 0.06, minZ + 0.12);
    high.box(look.dark, x - 1.5, x + 1.5, 3.45, 4.35, minZ + 0.3, minZ + 0.42);
    s.write(high, `GATE ${letter}`, [x, 3.9, minZ + 0.45], [1, 0, 0], [0, 1, 0], 0.72, 0xffc53d);
    s.write(high, `GATE ${letter}`, [stand, 5.06, minZ - 0.76], [-1, 0, 0], [0, 1, 0], 1, 0xffc53d);
  });
  // The ways in from the road.
  for (const [x, width] of within(ENTRANCES)) {
    for (const dx of [-width / 2 - 0.25, width / 2]) {
      low.box(look.steel, x + dx, x + dx + 0.25, GROUND, SILL, maxZ - 0.5, maxZ + 0.5);
      high.box(look.steel, x + dx, x + dx + 0.25, SILL, 3.2, maxZ - 0.5, maxZ + 0.5);
    }
    high.box(look.steel, x - width / 2 - 0.25, x + width / 2 + 0.25, 3.05, 3.4, maxZ - 0.5, maxZ + 2);
    high.quad(look.lamp, [x - width / 2, 3.04, maxZ + 0.6], [x + width / 2, 3.04, maxZ + 0.6], [x + width / 2, 3.04, maxZ + 1], [x - width / 2, 3.04, maxZ + 1]);
    high.box(look.dark, x - 2.6, x + 2.6, 4.5, 5.55, maxZ + 0.46, maxZ + 0.6);
    s.write(high, x === 8 ? 'DEPARTURES' : 'ARRIVALS', [x, 5.02, maxZ + 0.63], [1, 0, 0], [0, 1, 0], 0.8, 0xffc53d);
  }
  if (hall.id === 'centre') name(s, high);
  low.build(base, `Walls_${hall.id}_`);
  high.build(upper, `Facade_${hall.id}_`);
}

/** The name, in white letters standing off the glass over the way in. */
function name(s: Surfaces, parts: Parts) {
  const [x, z] = [42, maxZ + 0.45];
  s.write(parts, 'KAIRO', [x + 2, 12.4, z], [1, 0, 0], [0, 1, 0], 6);
  s.write(parts, 'International Airport', [x + 3.4, 8.3, z], [1, 0, 0], [0, 1, 0], 2, 0xffffff, 2.5);
  // An aircraft climbing to the right, as flat plates.
  const at = (u: number, v: number): P3 => [x - 13 + u * 2.4, 11.3 + v * 2.4, z];
  const plate = (...c: [number, number][]) => parts.quad(s.look.white, ...(c.map(([u, v]) => at(u, v)) as [P3, P3, P3, P3]));
  plate([-1.7, -0.75], [1.5, 0.45], [1.75, 0.8], [-1.6, -0.3]);
  plate([-0.35, -0.1], [0.55, 0.25], [-0.75, 1.5], [-1.15, 1.45]);
  plate([-0.2, -0.95], [0.1, -0.95], [0.75, 0.2], [-0.1, -0.1]);
  plate([-1.75, -0.6], [-1.2, -0.4], [-1.75, 0.35], [-2.05, 0.3]);
}

/** The departure hall. What it holds is solid at the same places in `Districts.ts`. */
export function interior(s: Surfaces, base: Group, upper: Group) {
  const { look } = s;
  const low = new Parts();
  const high = new Parts();
  const ground = 0.19;
  low.flat(look.floor, minX, maxX, minZ, maxZ, ground);
  // Carpet under the gate lounges, and a darker stone line leading along the hall.
  for (const [x0, x1] of [[-108, -46], [-30, -14], [16, 34], [68, 184]] as const) low.flat(look.carpet, x0, x1, -649.4, -642.4, ground + 0.002);
  for (const line of [-631.4, -622.6]) low.flat(look.inlay, minX + 2, maxX - 2, line - 0.12, line + 0.12, ground + 0.002);
  // Security: a glass screen with one way through, under an arch.
  const { z, gap } = SECURITY;
  for (const [x0, x1] of [[minX + 0.5, gap.minX], [gap.maxX, maxX - 0.5]] as const) {
    low.quad(look.glass, [x0, ground, z], [x1, ground, z], [x1, 2, z], [x0, 2, z]);
    low.box(look.frame, x0, x1, 2, 2.08, z - 0.05, z + 0.05);
    for (const x of steps(x0, x1, 4)) low.box(look.frame, x - 0.04, x + 0.04, ground, 2, z - 0.05, z + 0.05);
  }
  for (const x of [gap.minX, gap.maxX - 0.3]) low.box(look.white, x, x + 0.3, ground, 2.7, z - 0.5, z + 0.5);
  low.box(look.white, gap.minX, gap.maxX, 2.7, 3.05, z - 0.5, z + 0.5);
  low.quad({ material: s.lamp }, [gap.minX + 0.4, 2.78, z + 0.51], [gap.maxX - 0.4, 2.78, z + 0.51], [gap.maxX - 0.4, 2.95, z + 0.51], [gap.minX + 0.4, 2.95, z + 0.51]);
  // Check-in: a white counter with a timber front, screens, scales and the belt behind.
  low.box(look.wood, DESK.minX, DESK.maxX, ground, 1.12, DESK.minZ, DESK.maxZ);
  low.box(look.white, DESK.minX - 0.12, DESK.maxX + 0.12, 1.12, 1.24, DESK.minZ - 0.12, DESK.maxZ + 0.12);
  for (let x = DESK.minX + 0.9; x < DESK.maxX; x += 2.8) {
    low.box(look.dark, x, x + 0.7, 1.4, 1.85, DESK.minZ + 0.3, DESK.minZ + 0.36);
    low.box(look.steel, x + 0.3, x + 0.4, 1.24, 1.4, DESK.minZ + 0.3, DESK.minZ + 0.36);
  }
  low.box(look.dark, DESK.minX, DESK.maxX, ground, 0.6, DESK.minZ - 2.2, DESK.minZ - 1.4);
  // The frame of the departures board; `AirportDressing` letters it.
  low.box(look.dark, DESK.minX + 0.4, DESK.maxX - 0.4, 2.1, 5.7, DESK.minZ - 2.62, DESK.minZ - 2.45);
  for (const x of [DESK.minX + 0.6, DESK.maxX - 0.8]) low.box(look.steel, x, x + 0.2, ground, 2.1, DESK.minZ - 2.6, DESK.minZ - 2.46);
  // Baggage carousel.
  low.box(look.frame, CAROUSEL.x - 3.8, CAROUSEL.x + 3.8, ground, 0.62, CAROUSEL.z - 2.2, CAROUSEL.z + 2.2);
  low.box(look.dark, CAROUSEL.x - 3.6, CAROUSEL.x + 3.6, 0.62, 0.72, CAROUSEL.z - 2, CAROUSEL.z + 2);
  low.box(look.frame, CAROUSEL.x - 2.2, CAROUSEL.x + 2.2, 0.72, 1.2, CAROUSEL.z - 0.7, CAROUSEL.z + 0.7);
  // Seats: black shells on a steel beam.
  for (const b of BENCHES) {
    low.box(look.steel, b.x - 2.4, b.x + 2.4, 0.42, 0.5, b.z - 0.08, b.z + 0.08);
    for (const x of [b.x - 1.9, b.x + 1.8]) low.box(look.steel, x, x + 0.1, ground, 0.45, b.z - 0.35, b.z + 0.35);
    for (let x = b.x - 2.4; x < b.x + 2; x += 0.98) {
      low.box(look.seat, x + 0.06, x + 0.84, 0.5, 0.6, b.z - 0.42, b.z + 0.42);
      low.strut(look.seat, [x + 0.45, 0.58, b.z - 0.4], [x + 0.45, 1.3, b.z - 0.62], 0.78, 0.08);
      low.box(look.frame, x + 0.86, x + 0.92, 0.6, 0.86, b.z - 0.36, b.z + 0.36);
    }
  }
  for (const [x, at] of [[-24, -603], [14, -611], [52, -603], [28, -624], [-60, -630], [120, -630]] as const) low.post(look.steel, x, at, ground, 1.1, 0.35, 12);
  // Shops: lit windows on both sides, under a white fascia.
  for (const shop of SHOPS) {
    for (const [at, dir] of [[shop.minZ, -1], [shop.maxZ - 0.35, 1]] as const) {
      const [a, b] = dir > 0 ? [shop.minX, shop.maxX] : [shop.maxX, shop.minX];
      // Eight windows to a repeat, each five metres wide.
      const span = Math.abs(b - a) / 40;
      low.quad(look.shops, [a, ground, at], [b, ground, at], [b, 3.6, at], [a, 3.6, at], [[0, 0], [span, 0], [span, 1], [0, 1]]);
    }
    for (const x of [shop.minX, shop.maxX - 0.2]) low.box(look.white, x, x + 0.2, ground, 3.6, shop.minZ, shop.maxZ - 0.35);
    low.box(look.white, shop.minX - 0.3, shop.maxX + 0.3, 3.6, 4, shop.minZ - 0.5, shop.maxZ);
  }
  // Round columns that spread into the vault.
  for (const x of HALL_COLUMNS.xs) {
    const hall = hallAt(x);
    const top = roofUnder(hall, x, HALL_COLUMNS.z) + 0.1;
    low.lathe(look.white, x, HALL_COLUMNS.z, [[0.62, ground], [0.62, 0.35], [0.46, 0.4], [0.44, SILL]], 18);
    high.lathe(look.white, x, HALL_COLUMNS.z, [[0.44, SILL], [0.46, top - 4], [0.7, top - 2], [1.5, top - 0.5], [2.4, top]], 18);
  }
  // The gallery along the airfield side: a timber-edged floor with a glass rail, seats and lamps.
  const inner = minZ + GALLERY.depth;
  const y = GALLERY.y;
  high.box(look.white, minX + 0.4, maxX - 0.4, y - 0.65, y, minZ + 0.45, inner);
  high.box(look.wood, minX + 0.4, maxX - 0.4, y - 0.7, y + 0.06, inner, inner + 0.12);
  high.quad(look.glass, [minX + 0.4, y, inner], [maxX - 0.4, y, inner], [maxX - 0.4, y + 1.05, inner], [minX + 0.4, y + 1.05, inner]);
  high.box(look.frame, minX + 0.4, maxX - 0.4, y + 1.05, y + 1.12, inner - 0.04, inner + 0.04);
  for (let x = minX + 4; x < maxX - 4; x += 6.4) {
    high.quad(look.lamp, [x, y - 0.67, minZ + 3], [x + 2.4, y - 0.67, minZ + 3], [x + 2.4, y - 0.67, minZ + 3.3], [x, y - 0.67, minZ + 3.3]);
    high.quad(look.lamp, [x, y - 0.67, minZ + 6.6], [x + 2.4, y - 0.67, minZ + 6.6], [x + 2.4, y - 0.67, minZ + 6.9], [x, y - 0.67, minZ + 6.9]);
    high.box(look.seat, x, x + 3, y + 0.4, y + 0.55, minZ + 2.2, minZ + 2.9);
    high.box(look.seat, x, x + 3, y + 0.55, y + 1.1, minZ + 2.9, minZ + 3);
    if (Math.round((x - minX) / 6.4) % 3 === 1) {
      high.box(look.wood, x + 3.8, x + 5.6, y, y + 1.05, minZ + 4.6, minZ + 5.2);
      high.post(look.steel, x + 4.7, minZ + 6.4, y, y + 0.75, 0.05, 6);
      high.lathe(look.white, x + 4.7, minZ + 6.4, [[0.5, y + 0.72], [0.5, y + 0.78], [0.001, y + 0.78]], 14);
    }
  }
  for (const x of steps(minX + 8, maxX - 8, 16)) high.post(look.white, x, inner - 0.6, 0.2, y - 0.6, 0.22, 10);
  // Way-finding hung from the vault, black on yellow.
  for (const [x, word] of [[-56, 'GATE D'], [-26, 'GATE A'], [40, 'GATE C'], [88, 'GATE E'], [136, 'GATE F']] as const) {
    high.box(look.dark, x - 0.12, x + 0.12, 4.9, 5.8, -645.6, -641.6);
    for (const dz of [-645, -642.2]) high.box(look.steel, x - 0.02, x + 0.02, 5.8, roofUnder(hallAt(x), x, dz), dz, dz + 0.04);
    s.write(high, word, [x + 0.14, 5.35, -643.6], [0, 0, -1], [0, 1, 0], 0.7, 0xffc53d);
    s.write(high, word, [x - 0.14, 5.35, -643.6], [0, 0, 1], [0, 1, 0], 0.7, 0xffc53d);
  }
  // Frames for the flight screens; `AirportDressing` puts the timetable on them.
  for (const x of SCREENS.xs) {
    const [z0, z1] = [SCREENS.z - SCREENS.width / 2 - 0.1, SCREENS.z + SCREENS.width / 2 + 0.1];
    high.box(look.dark, x - 0.12, x + 0.12, SCREENS.y - SCREENS.height / 2 - 0.1, SCREENS.y + SCREENS.height / 2 + 0.1, z0, z1);
    for (const dz of [z0 + 0.6, z1 - 0.66]) high.box(look.steel, x - 0.03, x + 0.03, SCREENS.y, roofUnder(hallAt(x), x, dz), dz, dz + 0.06);
  }
  for (const x of HALL_TREES.xs) {
    low.lathe(look.planter, x, HALL_TREES.z, [[0.85, ground], [1.1, 0.85], [0.95, 0.85], [0.001, 0.8]], 16);
  }
  low.build(base, 'Hall_');
  high.build(upper, 'Gallery_');
}
