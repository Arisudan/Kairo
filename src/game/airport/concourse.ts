/**
 * The inside of the terminal: a stone floor under a timber vault, forked columns, two upper floors
 * joined by escalators and a lift, check-in, shops, gate lounges and the garden under the atrium.
 * Everything here is solid at the same places in `Districts.ts`, from the same plan.
 */
import type { Group } from 'three';
import {
  ATRIUM, BENCHES, CAROUSEL, CHECK_IN_ROW, CHECK_IN_ROWS, DESK, ESCALATORS, FOOTBRIDGE, galleryEdge, GARDEN, GATE_DESKS, HALL_COLUMN_FOOT, HALL_COLUMNS,
  HALL_TREES, KIOSKS, LIFT, MEZZANINE_BACK, MEZZANINE_POSTS, mezzanineEdge, PALMS, queues, SCREENS, SECURITY, SHOPS, TABLES, TERMINAL, UPPER,
  WINDOW_SEATS,
} from '../../data/airportPlan.ts';
import { EAST_SHOPS, WEST_SHOPS } from '../../data/airportShops.ts';
import { Parts, random, type Look, type P3 } from './build.ts';
import { hallAt, roofUnder } from './roofline.ts';
import type { Surfaces } from './surfaces.ts';

const { minX, maxX, minZ, maxZ } = TERMINAL;
const GROUND = 0.19;
/** Above this things lift away with the roof, for a look down at someone inside. */
const SILL = 2.2;
const AMBER = 0xffc53d;

const steps = (from: number, to: number, most: number) => {
  const n = Math.max(1, Math.round((to - from) / most));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};
const under = (x: number, z: number) => roofUnder(hallAt(x), x, z);

/** Four black shells on a steel beam, the backs away from `yaw`. */
function seats(s: Surfaces, parts: Parts, x: number, z: number, yaw = 0) {
  const { look } = s;
  parts.place(x, 0, z, yaw);
  parts.box(look.steel, -2.4, 2.4, 0.4, 0.48, -0.06, 0.06);
  for (const at of [-1.6, 1.5]) {
    parts.box(look.frame, at, at + 0.1, GROUND, 0.42, -0.05, 0.05);
    parts.box(look.frame, at - 0.02, at + 0.12, GROUND, GROUND + 0.05, -0.4, 0.4);
  }
  for (let i = 0; i < 4; i++) {
    const at = -2.36 + i * 1.18;
    parts.strut(look.seat, [at + 0.55, 0.53, 0.42], [at + 0.55, 0.5, -0.34], 0.98, 0.08);
    parts.strut(look.seat, [at + 0.55, 0.5, -0.32], [at + 0.55, 1.12, -0.52], 0.98, 0.07);
    for (const arm of i ? [at + 1.14] : [at - 0.02, at + 1.14]) {
      parts.box(look.frame, arm - 0.03, arm + 0.03, 0.72, 0.77, -0.38, 0.32);
      parts.box(look.frame, arm - 0.02, arm + 0.02, 0.46, 0.72, 0.24, 0.29);
    }
  }
  parts.place();
}

/** A forked column seen along the hall: a tapering trunk, and two arms that open towards the glass on either side. */
function column(s: Surfaces, low: Parts, high: Parts, x: number, z: number) {
  const { white, pale, lamp } = s.look;
  const f = HALL_COLUMN_FOOT;
  const roof = under(x, z);
  const fork = roof * 0.47;
  low.box(pale, x - f, x + f, GROUND, 0.42, z - f, z + f);
  const w = (y: number) => 0.92 + (y / fork) * 0.3;
  low.strut(white, [x, 0.42, z], [x, SILL, z], w(0.42), w(0.42), w(SILL), w(SILL));
  high.strut(white, [x, SILL, z], [x, fork, z], w(SILL), w(SILL), w(fork) + 0.55, w(fork));
  for (const side of [-1, 1]) {
    const reach = hallAt(x).id === 'centre' ? 7 : 5;
    const top = z + side * reach;
    high.strut(white, [x, fork - 0.55, z + side * 0.34], [x, under(x, top) + 0.2, top], 0.9, 0.95, 0.62, 0.5);
  }
  high.box(lamp, x - 0.5, x + 0.5, 3.05, 3.12, z - w(3) / 2 - 0.02, z + w(3) / 2 + 0.02);
}

/** A palm: a ringed stem and arching fronds, each two strips of leaf with a spine between. */
function palm(s: Surfaces, parts: Parts, x: number, y: number, z: number, size: number, seed: number) {
  const { bark, palm: dark, palmLight } = s.look;
  const next = random(seed * 131 + 7);
  const top: P3 = [x + (next() - 0.5) * 0.3, y + 1.5 * size, z + (next() - 0.5) * 0.3];
  parts.strut(bark, [x, y, z], top, 0.2 * size, 0.2 * size, 0.13 * size, 0.13 * size);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + next() * 0.4;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const [long, lift] = [(1.25 + next() * 0.45) * size, (0.75 + next() * 0.65) * size];
    const at = (t: number, side: number): P3 => {
      const wide = 0.3 * size * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * side;
      return [top[0] + c * long * t - d * wide, top[1] + lift * (t * 2.2 - t * t * 2.5) - Math.abs(wide) * 0.45, top[2] + d * long * t + c * wide];
    };
    const look = i % 3 ? dark : palmLight;
    for (let k = 0; k < 4; k++) {
      const [t0, t1] = [k / 4, (k + 1) / 4];
      for (const side of [-1, 1]) {
        const c4 = [at(t0, 0), at(t1, 0), at(t1, side), at(t0, side)] as const;
        parts.quad(look, ...c4);
        parts.quad(look, c4[3], c4[2], c4[1], c4[0]);
      }
    }
  }
}

/** Low planting: clumps of blades, cheaper than leaves and fuller than a hedge. */
function shrubs(s: Surfaces, parts: Parts, x0: number, x1: number, y: number, z0: number, z1: number, every = 0.75) {
  const next = random(Math.round(Math.abs(x0 * 13 + z0 * 7)) + 3);
  for (let x = x0 + every / 2; x < x1; x += every) for (let z = z0 + every / 2; z < z1 + 0.01; z += every) {
    const [cx, cz, tall] = [x + (next() - 0.5) * 0.4, z + (next() - 0.5) * 0.4, 0.45 + next() * 0.5];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + next();
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const look = next() < 0.4 ? s.look.palmLight : s.look.palm;
      const tip: P3 = [cx + c * 0.42, y + tall * 0.75, cz + d * 0.42];
      const mid = (side: number): P3 => [cx + c * 0.2 - d * 0.12 * side, y + tall * 0.7, cz + d * 0.2 + c * 0.12 * side];
      parts.quad(look, [cx, y, cz], mid(-1), tip, mid(1));
      parts.quad(look, [cx, y, cz], mid(1), tip, mid(-1));
    }
  }
}

/** A sign on two rods from the roof: black, with an amber line of words to each row, on both faces. */
function hanging(s: Surfaces, parts: Parts, x: number, z: number, y: number, rows: readonly string[], width: number, along: 'x' | 'z', back: readonly string[] = rows) {
  const { dark, steel, frame } = s.look;
  const tall = rows.length * 0.62 + 0.2;
  const [hx, hz] = along === 'x' ? [width / 2, 0.11] : [0.11, width / 2];
  parts.box(dark, x - hx, x + hx, y, y + tall, z - hz, z + hz);
  parts.box(frame, x - hx - 0.03, x + hx + 0.03, y + tall, y + tall + 0.06, z - hz - 0.03, z + hz + 0.03);
  for (const e of [-0.8, 0.8]) {
    const [rx, rz] = along === 'x' ? [x + hx * e, z] : [x, z + hz * e];
    parts.box(steel, rx - 0.025, rx + 0.025, y + tall, under(rx, rz) + 0.1, rz - 0.025, rz + 0.025);
  }
  for (const [side, lines] of [[1, rows], [-1, back]] as const) lines.forEach((line, i) => {
    const at = y + tall - 0.41 - i * 0.62;
    const [origin, right]: [P3, P3] = along === 'x' ? [[x, at, z + side * 0.13], [side, 0, 0]] : [[x + side * 0.13, at, z], [0, 0, -side]];
    s.write(parts, line, origin, right, [0, 1, 0], 0.5, AMBER);
    if (i) {
      const line2: P3[] = [-1, 1].map((e) => [origin[0] + right[0] * e * (width / 2 - 0.2), at + 0.31, origin[2] + right[2] * e * (width / 2 - 0.2)]);
      parts.strut(frame, line2[0]!, line2[1]!, 0.015, 0.02);
    }
  });
}

/** A floor whose front edge follows `edge`: white beneath with lamps, timber along the lip, glass and a handrail above. */
function upperFloor(s: Surfaces, parts: Parts, edge: (x: number) => number, back: number, gaps: readonly (readonly [number, number])[]) {
  const { look } = s;
  const { y } = UPPER;
  const xs = [...new Set([...steps(UPPER.minX, UPPER.maxX, 5), ...gaps.flat()])].sort((a, b) => a - b);
  // Which way is out: the gallery faces +z, the mezzanine -z.
  const out = Math.sign(edge(0) - back);
  const flip = out < 0;
  parts.sheet(look.floor, xs.map((x) => [[x, y, back], [x, y, edge(x)]] as P3[]), !flip);
  parts.sheet(look.ceiling, xs.map((x) => [[x, y - 0.62, back], [x, y - 0.62, edge(x)]] as P3[]), flip);
  parts.sheet(look.timber, xs.map((x) => [[x, y - 0.7, edge(x) + out * 0.02], [x, y + 0.06, edge(x) + out * 0.02]] as P3[]), out > 0);
  parts.sheet(look.lamp, xs.map((x) => [[x, y - 0.63, edge(x) - out * 0.5], [x, y - 0.63, edge(x) - out * 0.62]] as P3[]), out > 0);
  for (let i = 1; i < xs.length; i++) {
    const [a, b] = [xs[i - 1]!, xs[i]!];
    if (gaps.some(([g0, g1]) => a >= g0 - 0.01 && b <= g1 + 0.01)) continue;
    const [za, zb] = [edge(a) - out * 0.06, edge(b) - out * 0.06];
    parts.quad(look.glass, [a, y, za], [b, y, zb], [b, y + 1.02, zb], [a, y + 1.02, za]);
    parts.strut(look.brass, [a, y + 1.07, za], [b, y + 1.07, zb], 0.07, 0.07);
    parts.box(look.frame, a - 0.02, a + 0.02, y, y + 1.05, za - 0.03, za + 0.03);
  }
  // Downlights set in the soffit.
  for (let x = UPPER.minX + 2; x < UPPER.maxX; x += 5.2) for (const k of [0.3, 0.62]) {
    const z = back + (edge(x) - back) * k;
    parts.quad(look.lamp, [x, y - 0.635, z], [x + 0.9, y - 0.635, z], [x + 0.9, y - 0.635, z + 0.16], [x, y - 0.635, z + 0.16]);
  }
}

function escalators(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  const top = UPPER.y;
  for (const { x0, x1, z0, z1 } of ESCALATORS) {
    for (const lane of [z0 + 0.7, z1 - 0.7]) {
      low.box(look.steel, x0 - 1.3, x0, GROUND, GROUND + 0.05, lane - 0.55, lane + 0.55);
      high.box(look.steel, x1, x1 + 1.5, top - 0.3, top + 0.02, lane - 0.55, lane + 0.55);
      high.strut(look.steel, [x0, GROUND - 0.1, lane], [x1, top - 0.28, lane], 1.1, 0.5);
      for (const side of [-0.6, 0.6]) {
        const at = lane + side;
        high.quad(look.glass, [x0 - 0.9, GROUND, at], [x0, GROUND, at], [x0, GROUND + 0.95, at], [x0 - 0.9, GROUND + 0.95, at]);
        high.quad(look.glass, [x0, GROUND, at], [x1, top, at], [x1, top + 0.95, at], [x0, GROUND + 0.95, at]);
        high.strut(look.dark, [x0 - 1, GROUND + 0.98, at], [x0, GROUND + 0.98, at], 0.1, 0.07);
        high.strut(look.dark, [x0, GROUND + 0.98, at], [x1, top + 0.98, at], 0.1, 0.07);
        high.strut(look.dark, [x1, top + 0.98, at], [x1 + 1.3, top + 0.98, at], 0.1, 0.07);
        high.strut(look.lamp, [x0, GROUND + 0.06, at], [x1, top + 0.06, at], 0.03, 0.05);
      }
    }
    // Cladding under the pair, down to the floor.
    for (const at of [z0, z1]) {
      const c: [P3, P3, P3, P3] = [[x0, GROUND, at], [x1, GROUND, at], [x1, top - 0.5, at], [x0, GROUND + 0.02, at]];
      high.quad(look.white, ...(at === z1 ? c : [c[1], c[0], c[3], c[2]] as [P3, P3, P3, P3]));
    }
    high.box(look.white, x1 - 0.1, x1, GROUND, top - 0.5, z0, z1);
  }
}

function lift(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  const [x0, x1, z0, z1] = [LIFT.minX, LIFT.maxX, LIFT.minZ, LIFT.maxZ];
  const top = UPPER.y + 3.6;
  for (const x of [x0, x1 - 0.2]) for (const z of [z0, z1 - 0.2]) {
    low.box(look.steel, x, x + 0.2, GROUND, SILL, z, z + 0.2);
    high.box(look.steel, x, x + 0.2, SILL, top, z, z + 0.2);
  }
  for (const y of [2.9, 5.2, 7.6]) {
    for (const z of [z0 + 0.05, z1 - 0.15]) high.box(look.steel, x0, x1, y, y + 0.14, z, z + 0.1);
    for (const x of [x0 + 0.05, x1 - 0.15]) high.box(look.steel, x, x + 0.1, y, y + 0.14, z0, z1);
  }
  for (const z of [z0 + 0.1, z1 - 0.1]) high.quad(look.glass, [x0, GROUND, z], [x1, GROUND, z], [x1, top, z], [x0, top, z]);
  for (const x of [x0 + 0.1, x1 - 0.1]) high.quad(look.glass, [x, GROUND, z0], [x, GROUND, z1], [x, top, z1], [x, top, z0]);
  high.box(look.white, x0 - 0.2, x1 + 0.2, top, top + 0.35, z0 - 0.2, z1 + 0.2);
  // The car is `AirportLife`'s: it moves.
  s.write(high, 'Lift', [(x0 + x1) / 2, 3.35, z0 - 0.03], [-1, 0, 0], [0, 1, 0], 0.5);
}

/** Check-in: numbered counters before a slatted wall, each with its screen, and a belted queue to every pair. */
function checkIn(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  const { every, counter, wall } = CHECK_IN_ROW;
  for (const { letter, minX: x0, count } of CHECK_IN_ROWS) {
    const x1 = x0 + count * every;
    // The wall: slats standing off a dark back, under a white head with a line of light.
    low.box(look.dark, x0, x1, GROUND, SILL, wall.minZ, wall.maxZ - 0.12);
    high.box(look.dark, x0, x1, SILL, 4.2, wall.minZ, wall.maxZ - 0.12);
    for (let x = x0 + 0.1; x < x1 - 0.1; x += 0.46) high.box(look.timber, x, x + 0.26, GROUND + 0.1, 4.2, wall.maxZ - 0.12, wall.maxZ);
    high.box(look.white, x0 - 0.1, x1 + 0.1, 4.2, 4.62, wall.minZ - 0.1, wall.maxZ + 0.5);
    high.quad(look.lamp, [x0, 4.19, wall.maxZ + 0.2], [x1, 4.19, wall.maxZ + 0.2], [x1, 4.19, wall.maxZ + 0.36], [x0, 4.19, wall.maxZ + 0.36]);
    high.box(look.dark, (x0 + x1) / 2 - 3.2, (x0 + x1) / 2 + 3.2, 4.7, 5.7, wall.maxZ + 0.1, wall.maxZ + 0.25);
    s.write(high, 'Check-in', [(x0 + x1) / 2, 5.2, wall.maxZ + 0.28], [1, 0, 0], [0, 1, 0], 0.7, AMBER);
    // The belt behind the counters that carries the bags away.
    low.box(look.steel, x0, x1, GROUND, 0.5, wall.maxZ + 0.2, wall.maxZ + 1.1);
    low.box(look.dark, x0, x1, 0.5, 0.54, wall.maxZ + 0.25, wall.maxZ + 1.05);
    for (let i = 0; i < count; i++) {
      const x = x0 + i * every;
      low.box(look.white, x + 0.2, x + 2.8, GROUND, 1.08, counter.minZ, counter.maxZ);
      low.box(look.timber, x + 0.35, x + 2.65, GROUND + 0.12, 0.92, counter.maxZ, counter.maxZ + 0.03);
      low.box(look.lamp, x + 0.2, x + 2.8, GROUND + 0.02, GROUND + 0.07, counter.maxZ, counter.maxZ + 0.02);
      low.box(look.stone, x + 0.1, x + 2.9, 1.08, 1.16, counter.minZ - 0.08, counter.maxZ + 0.12);
      low.box(look.dark, x + 1, x + 1.55, 1.28, 1.64, counter.minZ + 0.2, counter.minZ + 0.25);
      low.box(look.steel, x + 1.22, x + 1.32, 1.16, 1.3, counter.minZ + 0.2, counter.minZ + 0.25);
      // The scale beside it.
      low.box(look.frame, x + 3, x + 4.2, GROUND, 0.42, counter.minZ - 0.6, counter.maxZ);
      low.box(look.dark, x + 3.08, x + 4.12, 0.42, 0.46, counter.minZ - 0.55, counter.maxZ - 0.05);
      // Overhead screen, on a rod from the wall's head.
      high.box(look.dark, x + 0.6, x + 2.4, 2.75, 3.75, counter.minZ - 0.06, counter.minZ + 0.04);
      high.quad({ material: s.glow, color: 0x2563b8 }, [x + 0.68, 2.83, counter.minZ + 0.05], [x + 2.32, 2.83, counter.minZ + 0.05], [x + 2.32, 3.3, counter.minZ + 0.05], [x + 0.68, 3.3, counter.minZ + 0.05]);
      high.box(look.steel, x + 1.47, x + 1.53, 3.75, 4.3, counter.minZ - 0.03, counter.minZ + 0.01);
      high.strut(look.steel, [x + 1.5, 4.3, counter.minZ], [x + 1.5, 4.3, wall.maxZ + 0.4], 0.06, 0.06);
      s.write(high, `${letter}${String(i + 1).padStart(2, '0')}`, [x + 1.5, 3.53, counter.minZ + 0.06], [1, 0, 0], [0, 1, 0], 0.4);
      s.write(high, 'KAIRO', [x + 1.5, 3.07, counter.minZ + 0.07], [1, 0, 0], [0, 1, 0], 0.3);
    }
  }
  for (const q of queues()) {
    const posts: [number, number][] = [[q.minX, q.maxZ], [(q.minX + q.maxX) / 2, q.maxZ], [q.maxX, q.maxZ], [q.minX, q.minZ], [q.maxX, q.minZ]];
    for (const [x, z] of posts) {
      low.post(look.steel, x, z, GROUND, 1.12, 0.04, 8);
      low.post(look.dark, x, z, GROUND, 0.24, 0.17, 12);
    }
    const belt = (a: number, b: number) => low.strut({ material: s.paint, color: 0x1f3f77 }, [posts[a]![0], 1.02, posts[a]![1]], [posts[b]![0], 1.02, posts[b]![1]], 0.02, 0.07);
    belt(0, 1); belt(1, 2); belt(0, 3); belt(2, 4);
  }
}

/** Self-service kiosks: a slim stand with a lit screen leaning back, a card slot and a printer. */
function kiosks(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  const { z, xs, half: [w, d] } = KIOSKS;
  low.flat(look.inlay, xs[0] - 1.1, xs[3] + 1.1, z - 0.9, z + 1.9, GROUND + 0.002);
  for (const x of xs) {
    low.box(look.dark, x - w, x + w, GROUND, GROUND + 0.08, z - d, z + d);
    low.box(look.white, x - 0.24, x + 0.24, GROUND + 0.08, 1.02, z - 0.16, z + 0.12);
    low.box(look.timber, x - 0.3, x + 0.3, 1.02, 1.08, z - 0.18, z + 0.24);
    low.strut(look.dark, [x, 1.1, z + 0.08], [x, 1.62, z - 0.1], 0.6, 0.06);
    const at = (across: number, up: number): P3 => [x + across, 1.1 + up * 0.52, z + 0.125 - up * 0.18];
    low.quad({ material: s.glow, color: 0x2563b8 }, at(-0.26, 0.1), at(0.26, 0.1), at(0.26, 0.96), at(-0.26, 0.96));
    low.box(look.lamp, x - 0.2, x + 0.2, 0.98, 1, z + 0.12, z + 0.13);
    // Where the boarding pass comes out.
    low.box(look.dark, x - 0.13, x + 0.13, 0.78, 0.84, z + 0.12, z + 0.135);
  }
  hanging(s, high, (xs[0] + xs[3]) / 2, z, 3.4, ['Self check-in'], 4.4, 'x');
}

const GOODS = [0xc4452f, 0xe6b832, 0x2c6e7a, 0xf0e9d6, 0x5f8f4e, 0x8a5a9c, 0xd98a4a, 0x35586b];

/** Open shopfronts on the gate side: lit, with stock on the shelves, under a dark fascia. */
function shops(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  const cloth = (color: number): Look => ({ material: s.paint, color });
  SHOPS.forEach((shop, n) => {
    const names = n ? EAST_SHOPS : WEST_SHOPS;
    const bay = (shop.maxX - shop.minX) / names.length;
    const [front, back] = [shop.minZ, shop.minZ + 2.3];
    // The side towards security keeps its painted windows.
    const span = (shop.maxX - shop.minX) / 40;
    low.quad(look.shops, [shop.minX, GROUND, shop.maxZ], [shop.maxX, GROUND, shop.maxZ], [shop.maxX, 3.6, shop.maxZ], [shop.minX, 3.6, shop.maxZ], [[0, 0], [span, 0], [span, 1], [0, 1]]);
    low.box(look.white, shop.minX, shop.maxX, 3.6, 4.7, back, shop.maxZ - 0.02);
    names.forEach((name, i) => {
      const [x0, x1] = [shop.minX + i * bay, shop.minX + (i + 1) * bay];
      const next = random(i * 97 + n * 13 + 5);
      const food = /CAF|SUSHI|JUICE|BAKERY/.test(name);
      low.quad({ material: s.glow, color: food ? 0xc99a66 : 0xe9dcc4 }, [x1, GROUND, back], [x0, GROUND, back], [x0, 3.2, back], [x1, 3.2, back]);
      low.flat(food ? look.timber : look.stone, x0, x1, front, back, GROUND + 0.012);
      low.quad(look.white, [x0, 3.2, front], [x1, 3.2, front], [x1, 3.2, back], [x0, 3.2, back]);
      for (let x = x0 + 1; x < x1 - 0.6; x += 1.7) low.box(look.lamp, x, x + 0.7, 3.14, 3.19, front + 0.7, front + 0.86);
      low.box(look.timber, x0 - 0.14, x0 + 0.14, GROUND, 3.2, front - 0.04, back);
      high.box(name === 'DUTY FREE' ? look.dark : food ? look.timber : look.dark, x0 + 0.02, x1 - 0.02, 3.2, 4.5, front - 0.14, front + 0.1);
      high.box(look.lamp, x0 + 0.1, x1 - 0.1, 3.15, 3.2, front - 0.12, front - 0.08);
      s.write(high, name, [(x0 + x1) / 2, 3.86, front - 0.17], [-1, 0, 0], [0, 1, 0], 0.72, 0xfff3dc);
      if (food) {
        // A counter with a glass case, and stools.
        low.box(look.dark, x0 + 1, x1 - 1, GROUND, 1.05, front + 0.55, front + 1.15);
        low.box(look.stone, x0 + 0.9, x1 - 0.9, 1.05, 1.13, front + 0.45, front + 1.2);
        for (let x = x0 + 1.5; x < x1 - 1.4; x += 0.5) low.box(cloth(GOODS[(next() * GOODS.length) | 0]!), x, x + 0.3, 1.13, 1.3 + next() * 0.15, front + 0.65, front + 0.95);
        for (let x = x0 + 1.4; x < x1 - 1.2; x += 1.3) {
          low.post(look.frame, x, front + 0.12, GROUND, 0.72, 0.035, 6);
          low.post(look.seat, x, front + 0.12, 0.72, 0.8, 0.2, 10);
        }
        low.box(look.dark, x0 + 1.4, x1 - 1.4, 1.9, 2.7, back - 0.08, back - 0.03);
      } else {
        // Shelves against the back wall and a low table of goods in front.
        for (const y of [0.7, 1.25, 1.8, 2.35]) {
          low.box(look.timber, x0 + 0.5, x1 - 0.5, y - 0.05, y, back - 0.5, back - 0.02);
          for (let x = x0 + 0.6; x < x1 - 0.8; x += 0.42) {
            if (next() < 0.12) continue;
            low.box(cloth(GOODS[((x - x0) * 0.9 + y * 3 + next() * 1.6) % GOODS.length | 0]!), x, x + 0.26 + next() * 0.12, y, y + 0.2 + next() * 0.2, back - 0.42, back - 0.16);
          }
        }
        for (const x of [x0 + 1.5, x1 - 3.1]) {
          low.box(look.white, x, x + 1.6, GROUND, 0.85, front + 0.45, front + 1.15);
          for (let k = 0; k < 4; k++) low.box(cloth(GOODS[(k * 3 + i) % GOODS.length]!), x + 0.12 + k * 0.37, x + 0.38 + k * 0.37, 0.85, 1.08 + next() * 0.2, front + 0.6, front + 0.95);
        }
      }
    });
    low.box(look.timber, shop.maxX - 0.14, shop.maxX + 0.14, GROUND, 3.2, front - 0.04, back);
  });
  for (const [x, z] of TABLES) {
    low.post(look.steel, x, z, GROUND, 0.76, 0.05, 8);
    low.lathe(look.stone, x, z, [[0.44, 0.74], [0.46, 0.79], [0.001, 0.79]], 16);
    for (const dx of [-0.8, 0.8]) {
      low.box(look.timber, x + dx - 0.22, x + dx + 0.22, 0.44, 0.5, z - 0.22, z + 0.22);
      low.box(look.timber, x + dx * 1.27 - 0.03, x + dx * 1.27 + 0.03, 0.5, 0.95, z - 0.22, z + 0.22);
      for (const [px, pz] of [[-0.18, -0.18], [0.18, -0.18], [0.18, 0.18], [-0.18, 0.18]] as const) low.box(look.dark, x + dx + px - 0.02, x + dx + px + 0.02, GROUND, 0.44, z + pz - 0.02, z + pz + 0.02);
    }
    low.post(look.white, x + 0.12, z + 0.1, 0.79, 0.9, 0.05, 8);
  }
}

function lounges(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  for (const b of BENCHES) {
    seats(s, low, b.x, b.z);
    if (b.z < -625) seats(s, low, b.x, b.z - 1.2, Math.PI);
  }
  for (const x of WINDOW_SEATS.xs) seats(s, low, x, WINDOW_SEATS.z, Math.PI);
  // A desk at each gate with its screen above, on the wall between the glass.
  GATE_DESKS.forEach(({ x, z }, i) => {
    const letter = 'ABCDEF'[i]!;
    low.box(look.white, x - 0.85, x + 0.85, GROUND, 1.05, z - 0.32, z + 0.32);
    low.box(look.timber, x - 0.75, x + 0.75, GROUND + 0.12, 0.92, z + 0.32, z + 0.35);
    low.box(look.stone, x - 0.92, x + 0.92, 1.05, 1.13, z - 0.38, z + 0.4);
    low.box(look.dark, x - 0.2, x + 0.3, 1.25, 1.58, z - 0.12, z - 0.07);
    for (const dx of [-1.5, 1.5]) high.box(look.steel, x + dx - 0.03, x + dx + 0.03, 3.6, UPPER.y - 0.6, z - 0.03, z + 0.03);
    high.box(look.dark, x - 1.7, x + 1.7, 2.6, 3.7, z - 0.07, z + 0.07);
    high.quad({ material: s.glow, color: 0x1f56a3 }, [x - 1.6, 2.68, z + 0.08], [x + 1.6, 2.68, z + 0.08], [x + 1.6, 3.1, z + 0.08], [x - 1.6, 3.1, z + 0.08]);
    s.write(high, `GATE ${letter}`, [x, 3.39, z + 0.09], [1, 0, 0], [0, 1, 0], 0.46, AMBER);
    s.write(high, 'BOARDING', [x, 2.89, z + 0.1], [1, 0, 0], [0, 1, 0], 0.3);
  });
}

function planting(s: Surfaces, low: Parts, high: Parts) {
  const { look } = s;
  for (const x of HALL_TREES.xs) {
    low.lathe(look.stone, x, HALL_TREES.z, [[0.85, GROUND], [1.1, 0.85], [0.95, 0.85], [0.001, 0.8]], 16);
    shrubs(s, low, x - 0.7, x + 0.7, 0.8, HALL_TREES.z - 0.7, HALL_TREES.z + 0.5, 0.6);
  }
  PALMS.xs.forEach((x, i) => {
    low.lathe(look.stone, x, PALMS.z, [[0.72, GROUND], [0.98, 0.8], [0.84, 0.8], [0.001, 0.74]], 16);
    palm(s, low, x, 0.72, PALMS.z, 1.35, i + 1);
    shrubs(s, low, x - 0.55, x + 0.55, 0.74, PALMS.z - 0.55, PALMS.z + 0.45, 0.55);
  });
  // The garden under the atrium: an oval stone bed with a timber seat round it.
  const { x, z, rx, rz } = GARDEN;
  const ring = (k: number, y: number) => Array.from({ length: 33 }, (_, i): P3 => {
    const a = (i / 32) * Math.PI * 2;
    return [x + Math.cos(a) * rx * k, y, z + Math.sin(a) * rz * k];
  });
  low.sheet(look.stone, [ring(0.94, GROUND), ring(0.94, 0.62)]);
  low.sheet(look.timber, [ring(1, 0.5), ring(1, 0.62)]);
  low.sheet(look.timber, [ring(1, 0.62), ring(0.84, 0.62)]);
  low.sheet(look.stone, [ring(0.84, 0.6), ring(0.82, 0.9), ring(0.78, 0.9)]);
  low.sheet(look.soil, [ring(0.79, 0.86), ring(0.001, 0.86)]);
  low.sheet(look.lamp, [ring(0.945, 0.42), ring(0.945, 0.47)]);
  shrubs(s, low, x - 3.8, x + 3.8, 0.86, z - 1.1, z + 0.9, 0.7);
  palm(s, low, x - 2.6, 0.86, z + 0.3, 1.8, 41);
  palm(s, low, x + 2.8, 0.86, z - 0.3, 1.6, 42);
  // Boxes of green along both upper floors.
  for (const [edge, out] of [[galleryEdge, 1], [mezzanineEdge, -1]] as const) {
    for (let at = UPPER.minX + 6; at < UPPER.maxX - 6; at += 13) {
      const back = edge(at + 2) - out * 0.75;
      high.box(look.white, at, at + 4, UPPER.y, UPPER.y + 0.5, back - 0.28, back + 0.28);
      shrubs(s, high, at + 0.1, at + 3.9, UPPER.y + 0.48, back - 0.3, back + 0.05, 0.6);
    }
  }
}

/** What stands on the upper floors: glazed lounges over the shops, and seats along the gallery. */
function upstairs(s: Surfaces, high: Parts) {
  const { look } = s;
  const { y } = UPPER;
  for (const [x0, x1, name] of [[-110, -50, 'FOOD HALL'], [84, 186, 'SKY LOUNGE']] as const) {
    const [z0, z1] = [-617.6, MEZZANINE_BACK - 0.2];
    const span = (x1 - x0) / 40;
    high.quad(look.shops, [x1, y, z0], [x0, y, z0], [x0, y + 3.2, z0], [x1, y + 3.2, z0], [[0, 0], [span, 0], [span, 1], [0, 1]]);
    high.box(look.timber, x0, x1, y, y + 3.2, z1 - 0.2, z1);
    for (const x of [x0, x1 - 0.2]) high.box(look.timber, x, x + 0.2, y, y + 3.2, z0, z1);
    high.box(look.white, x0 - 0.3, x1 + 0.3, y + 3.2, y + 3.55, z0 - 0.7, z1 + 0.1);
    high.quad(look.lamp, [x0, y + 3.19, z0 - 0.5], [x1, y + 3.19, z0 - 0.5], [x1, y + 3.19, z0 - 0.34], [x0, y + 3.19, z0 - 0.34]);
    high.box(look.dark, (x0 + x1) / 2 - 3.4, (x0 + x1) / 2 + 3.4, y + 3.6, y + 4.6, z0 - 0.5, z0 - 0.3);
    s.write(high, name, [(x0 + x1) / 2, y + 4.1, z0 - 0.53], [-1, 0, 0], [0, 1, 0], 0.8, 0xfff3dc);
  }
  for (let x = minX + 4; x < maxX - 6; x += 9.6) {
    high.box(look.seat, x, x + 3, y + 0.36, y + 0.5, minZ + 2.2, minZ + 2.9);
    high.box(look.seat, x, x + 3, y + 0.5, y + 1.05, minZ + 2.9, minZ + 3);
    high.lathe(look.stone, x + 4.4, minZ + 2.6, [[0.42, y + 0.6], [0.44, y + 0.66], [0.001, y + 0.66]], 12);
    high.post(look.steel, x + 4.4, minZ + 2.6, y, y + 0.6, 0.05, 6);
  }
  // Glass towards the check-in side, open where the footbridge leaves it.
  for (const [x0, x1] of [[UPPER.minX, FOOTBRIDGE.minX], [FOOTBRIDGE.maxX, UPPER.maxX]] as const) {
    high.quad(look.glass, [x0, y, MEZZANINE_BACK], [x1, y, MEZZANINE_BACK], [x1, y + 1.02, MEZZANINE_BACK], [x0, y + 1.02, MEZZANINE_BACK]);
    high.box(look.brass, x0, x1, y + 1.03, y + 1.1, MEZZANINE_BACK - 0.03, MEZZANINE_BACK + 0.03);
  }
  high.box(look.timber, UPPER.minX, UPPER.maxX, y - 0.7, y + 0.06, MEZZANINE_BACK, MEZZANINE_BACK + 0.06);
}

/** Security, the first check-in desk, the departures board's frame and the baggage belt. */
function landside(s: Surfaces, low: Parts) {
  const { look } = s;
  const { z, gap } = SECURITY;
  for (const [x0, x1] of [[minX + 0.5, gap.minX], [gap.maxX, maxX - 0.5]] as const) {
    low.quad(look.glass, [x0, GROUND, z], [x1, GROUND, z], [x1, 2, z], [x0, 2, z]);
    low.box(look.frame, x0, x1, 2, 2.08, z - 0.05, z + 0.05);
    for (const x of steps(x0, x1, 4)) low.box(look.frame, x - 0.04, x + 0.04, GROUND, 2, z - 0.05, z + 0.05);
  }
  for (const x of [gap.minX, gap.maxX - 0.3]) low.box(look.white, x, x + 0.3, GROUND, 2.7, z - 0.5, z + 0.5);
  low.box(look.white, gap.minX, gap.maxX, 2.7, 3.05, z - 0.5, z + 0.5);
  low.quad(look.lamp, [gap.minX + 0.4, 2.78, z + 0.51], [gap.maxX - 0.4, 2.78, z + 0.51], [gap.maxX - 0.4, 2.95, z + 0.51], [gap.minX + 0.4, 2.95, z + 0.51]);
  low.box(look.timber, DESK.minX, DESK.maxX, GROUND, 1.12, DESK.minZ, DESK.maxZ);
  low.box(look.white, DESK.minX - 0.12, DESK.maxX + 0.12, 1.12, 1.24, DESK.minZ - 0.12, DESK.maxZ + 0.12);
  low.box(look.lamp, DESK.minX, DESK.maxX, GROUND + 0.02, GROUND + 0.07, DESK.maxZ, DESK.maxZ + 0.02);
  for (let x = DESK.minX + 0.9; x < DESK.maxX; x += 2.8) {
    low.box(look.dark, x, x + 0.7, 1.4, 1.85, DESK.minZ + 0.3, DESK.minZ + 0.36);
    low.box(look.steel, x + 0.3, x + 0.4, 1.24, 1.4, DESK.minZ + 0.3, DESK.minZ + 0.36);
  }
  low.box(look.dark, DESK.minX, DESK.maxX, GROUND, 0.6, DESK.minZ - 2.2, DESK.minZ - 1.4);
  // `AirportDressing` letters the board.
  low.box(look.dark, DESK.minX + 0.4, DESK.maxX - 0.4, 2.1, 5.7, DESK.minZ - 2.62, DESK.minZ - 2.45);
  for (const x of [DESK.minX + 0.6, DESK.maxX - 0.8]) low.box(look.steel, x, x + 0.2, GROUND, 2.1, DESK.minZ - 2.6, DESK.minZ - 2.46);
  low.box(look.frame, CAROUSEL.x - 3.8, CAROUSEL.x + 3.8, GROUND, 0.62, CAROUSEL.z - 2.2, CAROUSEL.z + 2.2);
  low.box(look.dark, CAROUSEL.x - 3.6, CAROUSEL.x + 3.6, 0.62, 0.72, CAROUSEL.z - 2, CAROUSEL.z + 2);
  low.box(look.frame, CAROUSEL.x - 2.2, CAROUSEL.x + 2.2, 0.72, 1.2, CAROUSEL.z - 0.7, CAROUSEL.z + 0.7);
  for (const [x, at] of [[-24, -603], [14, -611], [52, -603], [28, -624], [-60, -630], [120, -630]] as const) low.post(look.steel, x, at, GROUND, 1.1, 0.35, 12);
}

function signs(s: Surfaces, high: Parts) {
  const { look } = s;
  // Over the way in, over the way out of security, and down the hall both ways.
  hanging(s, high, 8, -606.4, 4.3, ['↑ Security', '← Check-in A', 'Check-in C →'], 4.6, 'x');
  hanging(s, high, 19, -626.6, 3.5, ['← Gates A  B  D', 'Gates C  E  F →', 'Upper lounge ↗'], 5, 'x', ['↑ Security', '↑ Shops & Cafés', '← All gates']);
  hanging(s, high, 70, -639.6, 4.7, ['↑ Gates A  B  D', '↑ Shops & Cafés'], 4.8, 'z', ['↑ Gates E  F', '↑ Shops & Cafés']);
  hanging(s, high, -42.5, -629.4, 4.7, ['↑ Gates A  B  D', 'Food hall ↗'], 4.8, 'z', ['All gates →', '↑ Shops & Cafés']);
  for (const [x, word] of [[-56, 'GATE D'], [-26, 'GATE A'], [40, 'GATE C'], [88, 'GATE E'], [136, 'GATE F']] as const) {
    high.box(look.dark, x - 0.12, x + 0.12, 4.0, 4.7, -652.4, -648.9);
    for (const side of [-1, 1]) s.write(high, word, [x + side * 0.14, 4.35, -650.65], [0, 0, -side], [0, 1, 0], 0.55, AMBER);
  }
  // Frames for the flight screens; `AirportDressing` puts the timetable on them.
  for (const x of SCREENS.xs) {
    const [z0, z1] = [SCREENS.z - SCREENS.width / 2 - 0.1, SCREENS.z + SCREENS.width / 2 + 0.1];
    high.box(look.dark, x - 0.12, x + 0.12, SCREENS.y - SCREENS.height / 2 - 0.1, SCREENS.y + SCREENS.height / 2 + 0.1, z0, z1);
    for (const dz of [z0 + 0.6, z1 - 0.66]) high.box(look.steel, x - 0.03, x + 0.03, SCREENS.y, under(x, dz), dz, dz + 0.06);
  }
  // The name, on the airfield glass over the middle of the hall.
  s.write(high, 'KAIRO', [8, 13.2, minZ + 0.55], [1, 0, 0], [0, 1, 0], 3.6);
  s.write(high, 'International Airport', [8, 10.7, minZ + 0.55], [1, 0, 0], [0, 1, 0], 1.25, 0xffffff, 2.5);
}

/** The hall floor and what stands on it goes in `base`; what is overhead goes in `upper`. */
export function concourse(s: Surfaces, base: Group, upper: Group) {
  const { look } = s;
  const low = new Parts();
  const high = new Parts();
  low.flat(look.floor, minX, maxX, minZ, maxZ, GROUND);
  // Carpet under the lounges, and bands of darker stone that lead along the hall and across at each column.
  for (const [x0, x1] of [[-114, -46], [-28, 5], [16, 48], [64, 95], [106, 139], [150, 194]] as const) low.flat(look.carpet, x0, x1, -657.4, -652.8, GROUND + 0.002);
  for (const line of [-642.2, -625]) low.flat(look.inlay, minX + 2, maxX - 2, line - 0.14, line + 0.14, GROUND + 0.002);
  for (const x of HALL_COLUMNS.xs) low.flat(look.inlay, x - 0.12, x + 0.12, -650, -622, GROUND + 0.002);
  landside(s, low);
  checkIn(s, low, high);
  kiosks(s, low, high);
  shops(s, low, high);
  lounges(s, low, high);
  for (const x of HALL_COLUMNS.xs) column(s, low, high, x, HALL_COLUMNS.z);
  upperFloor(s, high, galleryEdge, minZ + 0.45, [[ESCALATORS[1]!.x1 - 0.2, ESCALATORS[1]!.x1 + 1.6]]);
  upperFloor(s, high, mezzanineEdge, MEZZANINE_BACK, [[LIFT.minX, LIFT.maxX], [ESCALATORS[0]!.x1 - 0.2, ESCALATORS[0]!.x1 + 1.6]]);
  for (const x of MEZZANINE_POSTS.xs) {
    low.post(look.white, x, MEZZANINE_POSTS.z, GROUND, SILL, 0.24, 12);
    high.post(look.white, x, MEZZANINE_POSTS.z, SILL, UPPER.y - 0.6, 0.24, 12);
  }
  for (const x of steps(minX + 8, maxX - 8, 16)) high.post(look.white, x, galleryEdge(x) - 0.7, GROUND, UPPER.y - 0.6, 0.2, 10);
  escalators(s, low, high);
  lift(s, low, high);
  upstairs(s, high);
  planting(s, low, high);
  signs(s, high);
  // Rings of light over the garden.
  for (const [r, y, dx] of [[2.6, 9.2, -5], [1.8, 7.8, 5.5]] as const) {
    const ring = (k: number, h: number) => Array.from({ length: 25 }, (_, i): P3 => [ATRIUM.x + dx + Math.cos((i / 24) * Math.PI * 2) * k, h, ATRIUM.z + Math.sin((i / 24) * Math.PI * 2) * k]);
    high.sheet(look.lamp, [ring(r, y), ring(r, y + 0.22)]);
    high.sheet(look.lamp, [ring(r - 0.16, y + 0.22), ring(r - 0.16, y)]);
    high.sheet(look.lamp, [ring(r - 0.16, y), ring(r, y)]);
    for (const a of [0, 2.1, 4.2]) high.strut(look.steel, [ATRIUM.x + dx + Math.cos(a) * r, y + 0.2, ATRIUM.z + Math.sin(a) * r], [ATRIUM.x + dx + Math.cos(a) * r, 21, ATRIUM.z + Math.sin(a) * r], 0.02, 0.02);
  }
  low.build(base, 'Hall_');
  high.build(upper, 'Gallery_');
}
