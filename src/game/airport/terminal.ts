/**
 * The terminal: three glazed halls under curved roofs with timber undersides, carried on forked
 * white columns, with a glass dome over the middle one. `concourse.ts` fits out the inside. The walls stay up to `SILL`; everything above that
 * goes in `upper`, which lifts away when the camera looks down on an explorer inside.
 */
import { Group } from 'three';
import { AIRSIDE_COLUMNS, ATRIUM, LANDSIDE_COLUMNS, STANDS, TERMINAL } from '../../data/airportPlan.ts';
import { Parts, random, type Look, type P3 } from './build.ts';
import { hallAt, HALF, MID_Z, reach, ROOFS, roofTop, roofUnder, type Hall } from './roofline.ts';
import type { Surfaces } from './surfaces.ts';

const GROUND = 0.17;
/** How high the walls reach when the rest is lifted away; the collision boxes are as tall. */
const SILL = 2.2;
/** The solid band between the ground floor and the tall glass above it. */
const BAND = [4.5, 5.6] as const;
/** Metres between mullions. */
const BAY = 3.2;
/** The two ways in from the road: middle and width. */
export const ENTRANCES = [[8, 6], [30, 4]] as const;
const { minX, maxX, minZ, maxZ } = TERMINAL;

const steps = (from: number, to: number, most: number) => {
  const n = Math.max(1, Math.round((to - from) / most));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

/** The square cut in the middle hall's roof, which the oval of the atrium sits in. */
const CUT = { x0: ATRIUM.x - ATRIUM.rx - 1.5, x1: ATRIUM.x + ATRIUM.rx + 1.5, z0: ATRIUM.z - ATRIUM.rz - 1.5, z1: ATRIUM.z + ATRIUM.rz + 1.5 };
const inCut = (x: number, z: number) => x > CUT.x0 && x < CUT.x1 && z > CUT.z0 && z < CUT.z1;

/** A curved surface over the hall with the atrium left out of it, facing up or down. */
function pierced(parts: Parts, look: Look, xs: readonly number[], z0: (x: number) => number, z1: (x: number) => number, at: (x: number, z: number) => P3, up: boolean) {
  const sheet = (columns: readonly number[], from: (x: number) => number, to: (x: number) => number, n: number) =>
    parts.sheet(look, columns.map((x) => Array.from({ length: n + 1 }, (_, i) => at(x, from(x) + ((to(x) - from(x)) * i) / n))), up);
  const band = (a: number, b: number) => [a, ...xs.filter((x) => x > a + 0.5 && x < b - 0.5), b];
  sheet(band(xs[0]!, CUT.x0), z0, z1, 12);
  sheet(band(CUT.x1, xs[xs.length - 1]!), z0, z1, 12);
  sheet(band(CUT.x0, CUT.x1), z0, () => CUT.z0, 4);
  sheet(band(CUT.x0, CUT.x1), () => CUT.z1, z1, 4);
  // From the square in to the oval, with a spoke at each corner of the square.
  const [hx, hz] = [ATRIUM.rx + 1.5, ATRIUM.rz + 1.5];
  const corner = Math.atan2(hz, hx);
  const spokes = [...steps(0, Math.PI * 2, 0.131), corner, Math.PI - corner, Math.PI + corner, Math.PI * 2 - corner].sort((a, b) => a - b);
  const outer = spokes.map((a) => {
    const k = Math.min(hx / Math.max(1e-6, Math.abs(Math.cos(a))), hz / Math.max(1e-6, Math.abs(Math.sin(a))));
    return at(ATRIUM.x + Math.cos(a) * k, ATRIUM.z + Math.sin(a) * k);
  });
  parts.sheet(look, [outer, spokes.map((a) => at(...rim(a)))], !up);
}

/** A point on the oval; `grow` is metres outside it. */
const rim = (a: number, grow = 0): [number, number] => [ATRIUM.x + Math.cos(a) * (ATRIUM.rx + grow), ATRIUM.z + Math.sin(a) * (ATRIUM.rz + grow)];

/** The lining of the opening, a white kerb round it, and a glass dome on a lattice of white bars. */
function dome(s: Surfaces, hall: Hall, parts: Parts) {
  const { look } = s;
  const around = steps(0, Math.PI * 2, 0.131);
  const ring = (grow: number, y: (x: number, z: number) => number) => around.map((a): P3 => {
    const [x, z] = rim(a, grow);
    return [x, y(x, z), z];
  });
  const kerb = roofTop(hall, ATRIUM.x, ATRIUM.z) + 0.75;
  parts.sheet(look.white, [ring(0, (x, z) => roofUnder(hall, x, z) - 0.25), ring(0, () => kerb)], true);
  parts.sheet(look.white, [ring(0.7, (x, z) => roofTop(hall, x, z) - 0.1), ring(0.7, () => kerb)]);
  parts.sheet(look.white, [ring(0.7, () => kerb), ring(0, () => kerb)]);
  parts.sheet(look.white, [ring(0.35, (x, z) => roofUnder(hall, x, z) - 0.25), ring(0, (x, z) => roofUnder(hall, x, z) - 0.25)], true);
  parts.sheet(look.white, [ring(0.35, (x, z) => roofUnder(hall, x, z) - 0.25), ring(0.35, (x, z) => roofUnder(hall, x, z) + 0.1)]);
  parts.sheet(look.lamp, [ring(-0.02, (x, z) => roofUnder(hall, x, z) + 0.12), ring(-0.02, (x, z) => roofUnder(hall, x, z) + 0.3)], true);
  const RINGS = 4;
  const at = (i: number, k: number): P3 => {
    // Each ring is turned half a step, which makes the panes diamonds.
    const [a, t] = [((i + k * 0.5) / 20) * Math.PI * 2, (k / RINGS) * (Math.PI / 2) * 0.94];
    return [ATRIUM.x + Math.cos(a) * ATRIUM.rx * Math.cos(t), kerb + Math.sin(t) * 4.2, ATRIUM.z + Math.sin(a) * ATRIUM.rz * Math.cos(t)];
  };
  for (let k = 0; k < RINGS; k++) for (let i = 0; i < 20; i++) {
    const [a, b, c, d] = [at(i, k), at(i + 1, k), at(i, k + 1), at(i - 1, k + 1)];
    parts.quad(look.glass, a, b, c, c);
    parts.quad(look.glass, a, c, d, d);
    parts.strut(look.white, a, c, 0.16, 0.2);
    parts.strut(look.white, b, c, 0.16, 0.2);
    parts.strut(look.white, a, b, 0.14, 0.16);
  }
  const top: P3 = [ATRIUM.x, kerb + 4.25, ATRIUM.z];
  for (let i = 0; i < 20; i++) {
    parts.quad(look.glass, at(i, RINGS), at(i + 1, RINGS), top, top);
    if (i % 2 === 0) parts.strut(look.white, at(i, RINGS), top, 0.12, 0.14);
  }
}

/** One hall's roof shell: metal above, a white edge, timber under the canopies, a pale vault inside. */
export function shell(s: Surfaces, hall: Hall, to: Group, detail: boolean) {
  const { look } = s;
  const parts = new Parts();
  const xs = steps(hall.roof0, hall.roof1, detail ? 3.4 : 9);
  const zs = [...steps(-1, 1, detail ? 0.16 : 0.5)];
  const edge = (x: number) => HALF + reach(hall, x);
  const open = hall.id === 'centre';
  if (open) pierced(parts, look.roof, xs, (x) => MID_Z - edge(x), (x) => MID_Z + edge(x), (x, z) => [x, roofTop(hall, x, z), z], true);
  else parts.sheet(look.roof, xs.map((x) => zs.map((v): P3 => [x, roofTop(hall, x, MID_Z + v * edge(x)), MID_Z + v * edge(x)])), true);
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
  if (open) {
    pierced(parts, look.ceiling, within, () => minZ, () => maxZ, under, false);
    dome(s, hall, parts);
  } else parts.sheet(look.ceiling, within.map((x) => steps(minZ, maxZ, 5).map((z) => under(x, z))));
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
        if (open && x + 7.4 > CUT.x0 && x - 0.4 < CUT.x1 && z + 3.8 > CUT.z0 && z - 3.8 < CUT.z1) continue;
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
      if (open && inCut(x + 1.8, -620)) continue;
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
    const clear = (x: number, z: number) => !open || !inCut(x, z);
    for (let x = Math.ceil((hall.minX + 4) / 8) * 8; x < hall.maxX - 2; x += 8) {
      const run = steps(minZ + 0.6, maxZ - 0.6, 3);
      for (let i = 1; i < run.length; i++) {
        const [a, b] = [run[i - 1]!, run[i]!];
        if (!clear(x, a) || !clear(x, b)) continue;
        const y = (z: number, drop: number) => roofUnder(hall, x, z) - drop;
        parts.strut(look.timber, [x, y(a, 0.18), a], [x, y(b, 0.18), b], 0.26, 0.4);
        parts.quad(look.lamp, [x + 0.7, y(a, 0.05), a], [x + 0.98, y(a, 0.05), a], [x + 0.98, y(b, 0.05), b], [x + 0.7, y(b, 0.05), b]);
      }
    }
    for (const [z0, swing] of [[-649.5, 3.4], [-612.5, -3.4]] as const) {
      const line = (x: number) => z0 + swing * Math.sin(((x - hall.minX) / (hall.maxX - hall.minX)) * Math.PI);
      const run = steps(hall.minX + 1, hall.maxX - 1, 3);
      for (let i = 1; i < run.length; i++) {
        const [p, q] = [run[i - 1]!, run[i]!];
        const c = (x: number, dz: number): P3 => [x, roofUnder(hall, x, line(x)) - 0.12, line(x) + dz];
        parts.quad(look.lamp, c(p, -0.16), c(q, -0.16), c(q, 0.16), c(p, 0.16));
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

