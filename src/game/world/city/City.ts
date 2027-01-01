/**
 * Downtown and uptown, either side of the airport road: business and shopping to the east; homes,
 * colleges, government and the marina to the west. The streets are planned in `data/roadPlan.ts`.
 */
import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry } from 'three';
import { AIRPORT_ROAD, CITY_CORNERS, CITY_STREETS, STREET, type RoadRect } from '../../../data/roadPlan.ts';
import type { Kit } from '../Districts.ts';
import { DOWNTOWN_LAND, MARINA_PIERS, UPTOWN_LAND, type Land } from '../land.ts';
import { Painter } from '../Roads.ts';
import {
  arena, awnings, balconies, block, busStop, carPark, domedHall, entrance, face, flats, GROUND, inset, parkedCar, pergola, planter, playground, roofworks,
  shrub, sign, spans, streetTree, table, TIMBER, tower, tree, walls,
} from './Architecture.ts';
import { oval, rect, SHOP, type Look } from './Facade.ts';

const PAVING = 0xcac4b8;
const LAWN = 0x6f9a55;
const PLAZA = 0xd9d3c6;
const PLAZA_DARK = 0xa9a59b;
const DECK = 0xa08a6c;

const GLASS: Record<'blue' | 'teal' | 'bronze' | 'silver', Look> = {
  blue: { wall: 0x5d6f7d, glass: 0x4f7ea3, bay: 1.6, storey: 3.9, open: [0.94, 0.8], gloss: 0.75 },
  teal: { wall: 0xb9c6c6, glass: 0x4d8a8c, bay: 3, storey: 3.9, open: [0.92, 0.72], gloss: 0.5, bars: 1 },
  bronze: { wall: 0x8d745a, glass: 0x7a6a58, bay: 2.4, storey: 3.8, open: [0.76, 0.82], gloss: 0.45 },
  silver: { wall: 0xd6dadb, glass: 0x5d7687, bay: 3.2, storey: 3.8, open: [1, 0.55], gloss: 0.45, bars: 2 },
};
const STONE: Look = { wall: 0xd9cdb8, glass: 0x4a5c66, bay: 2.8, storey: 3.7, open: [0.52, 0.68], bars: 1 };
const PALE: Look = { wall: 0xe9e4d9, glass: 0x50636d, bay: 3.2, storey: 3.2, open: [0.62, 0.7], bars: 1 };
const BRICK: Look = { wall: 0xa9654a, glass: 0x3f4f58, bay: 2.9, storey: 3.4, open: [0.5, 0.62], bars: 1 };
const SAND: Look = { wall: 0xdcb98d, glass: 0x4a5a62, bay: 3, storey: 3.2, open: [0.56, 0.66], bars: 1 };
const SLATE: Look = { wall: 0x6d7378, glass: 0x4c6573, bay: 3, storey: 3.5, open: [0.66, 0.7], gloss: 0.2, bars: 1 };

const area = (minX: number, maxX: number, minZ: number, maxZ: number): Land => ({ minX, maxX, minZ, maxZ });

/** Ground of a district, down into the sea. */
function ground(kit: Kit, land: Land) {
  kit.box(0x8a8378, land.minX, land.maxX, -0.8, 0.1, land.minZ, land.maxZ);
  kit.box(PAVING, land.minX, land.maxX, 0.1, GROUND, land.minZ, land.maxZ);
}

/** Lengths of a street between the roads that cross it, kept `room` clear of each. */
export function stretches(s: (typeof CITY_STREETS)[number], room: number): [number, number][] {
  const [from, to, low, high] = s.along === 'x' ? [s.minX, s.maxX, s.minZ, s.maxZ] : [s.minZ, s.maxZ, s.minX, s.maxX];
  const crossed = Object.values(CITY_CORNERS)
    .filter((c: RoadRect) => (s.along === 'x' ? c.minZ < high && c.maxZ > low : c.minX < high && c.maxX > low))
    .map((c): [number, number] => (s.along === 'x' ? [c.minX, c.maxX] : [c.minZ, c.maxZ]));
  const ends: [number, number][] = s.along === 'x' ? [[AIRPORT_ROAD.minX, AIRPORT_ROAD.maxX]] : [];
  const out: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...crossed, ...ends].sort((p, q) => p[0] - q[0])) {
    if (b <= from) at = Math.max(at, b + room);
    else if (a >= to) { if (a - room > at) out.push([at, Math.min(to, a - room)]); return out; } else { out.push([at, a - room]); at = b + room; }
  }
  if (to > at) out.push([at, to]);
  return out;
}

const STOPS: [number, number, 'n' | 's' | 'e' | 'w'][] = [[18, -274.6, 's'], [92, -255.4, 'n'], [20, -439.6, 's'], [-86, -274.6, 's'], [-160, -420.4, 'n'], [64.6, -350, 'w']];

export function cityStreets(kit: Kit) {
  const paint = new Painter(kit);
  const { half, bay, pavement } = STREET;
  CITY_STREETS.forEach((s, n) => {
    kit.flat(0x565a60, s, 0.185);
    const x = s.along === 'x';
    const mid = x ? (s.minZ + s.maxZ) / 2 : (s.minX + s.maxX) / 2;
    const way = { along: s.along, mid } as const;
    const strip = (color: number, a: number, b: number, near: number, away: number, top: number) => {
      const [lo, hi] = [Math.min(near, away), Math.max(near, away)];
      if (x) kit.box(color, a, b, GROUND, top, mid + lo, mid + hi);
      else kit.box(color, mid + lo, mid + hi, GROUND, top, a, b);
    };
    for (const [a, b] of stretches(s, 0)) for (const side of [-1, 1]) {
      strip(0xc4beb2, a, b, side * half, side * (half + pavement), 0.205);
      strip(0xe6e0d2, a, b, side * (half - 0.08), side * (half + 0.12), 0.23);
      // A drain in the gutter.
      for (let v = a + 9; v < b - 4; v += 24) paint.line(0x2b2e31, way, side * (half - 0.35), v, v + 0.7, 0.35);
    }
    for (const [a, b] of stretches(s, 9)) {
      paint.dashes(0xe6b832, way, 0, a, b);
      for (const side of [-1, 1]) {
        paint.line(0xf0ede4, way, side * bay, a + 5, b - 5, 0.1);
        let i = 0;
        for (let v = a + 5; v <= b - 5; v += 6, i++) {
          paint.line(0xf0ede4, way, side * (bay + half) / 2, v - 0.05, v + 0.05, half - bay);
          const at = v + 3;
          const [px, pz] = x ? [at, mid + side * 5] : [mid + side * 5, at];
          const byStop = STOPS.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 14);
          if (at < b - 6 && !byStop && (i * 5 + n * 3 + (side > 0 ? 1 : 0)) % 7 < 3) parkedCar(kit, px, pz, x, i + n * 5 + side);
        }
        // Trees between the lamps, in the pavement's outer half.
        for (let v = a + 13; v < b - 8; v += 13) {
          const [tx, tz] = x ? [v, mid + side * (half + 1.3)] : [mid + side * (half + 1.3), v];
          if (!STOPS.some(([sx, sz]) => Math.hypot(sx - tx, sz - tz) < 6)) streetTree(kit, tx, tz, 0.95);
        }
      }
    }
  });
  for (const [x, z, side] of STOPS) busStop(kit, x, z, side);
}

/** Lawn with a stone edge. */
function lawn(kit: Kit, r: Land) {
  kit.box(0xe0dbcf, r.minX, r.maxX, GROUND, 0.2, r.minZ, r.maxZ);
  kit.flat(LAWN, inset(r, 0.25), 0.23);
}

/** Large pavers in two shades. */
function plaza(kit: Kit, r: Land, step = 6) {
  kit.flat(PLAZA, r, 0.178);
  for (let x = r.minX + step; x < r.maxX - 0.5; x += step) kit.flat(PLAZA_DARK, area(x - 0.15, x + 0.15, r.minZ, r.maxZ), 0.2);
  for (let z = r.minZ + step; z < r.maxZ - 0.5; z += step) kit.flat(PLAZA_DARK, area(r.minX, r.maxX, z - 0.15, z + 0.15), 0.2);
}

function fountain(kit: Kit, x: number, z: number, r: number) {
  kit.add(0xe0dbcf, new CylinderGeometry(r, r + 0.15, 0.55, 28).translate(x, 0.42, z));
  kit.add(0x62b4c6, new CylinderGeometry(r - 0.4, r - 0.4, 0.05, 28).translate(x, 0.71, z));
  kit.add(0xe0dbcf, new CylinderGeometry(r * 0.28, r * 0.12, 0.35, 18).translate(x, 1.7, z));
  kit.add(0xe0dbcf, new CylinderGeometry(0.25, 0.4, 1.2, 12).translate(x, 1.1, z));
  for (let i = 0; i < 9; i++) kit.add(0xdff2f6, new CylinderGeometry(0.03, 0.07, 1.5, 5).rotateZ(0.35).rotateY((i * Math.PI * 2) / 9).translate(x + Math.cos((i * Math.PI * 2) / 9) * r * 0.5, 1.3, z - Math.sin((i * Math.PI * 2) / 9) * r * 0.5));
  kit.solid('PROP_Fountain', x - r, x + r, z - r, z + r, 1.6);
}

/** Business: glass and stone towers round a plaza with the ring. */
function business(kit: Kit) {
  // South-west block.
  tower(kit, 'BLD_Tower', { plot: area(-14, 20, -316, -282), base: STONE, baseStoreys: 3, look: GLASS.blue, tiers: [{ by: 3, storeys: 14, cut: 3 }, { by: 1.6, storeys: 9, cut: 3 }, { by: 2, storeys: 5, cut: 3 }], crown: 'spire', front: 'n', seed: 3 });
  block(kit, 'BLD_Office', area(26, 42, -314, -282), { storeys: 8, look: { ...GLASS.silver, shop: 'lobby' }, front: 'e', seed: 4, band: 0xeef0ef });
  plaza(kit, area(-20, 43, -374, -320));
  // The ring: a great steel hoop over a pool.
  kit.add(0xe0dbcf, new CylinderGeometry(8.4, 8.6, 0.5, 36).translate(12, 0.4, -347));
  kit.add(0x5aaabb, new CylinderGeometry(7.9, 7.9, 0.05, 36).translate(12, 0.67, -347));
  kit.big(0xd2a24a, new TorusGeometry(5.6, 0.55, 12, 48).rotateY(0.5).translate(12, 6.4, -347));
  kit.big(0xdfe3e4, new TorusGeometry(4.1, 0.3, 10, 40).rotateY(-0.35).translate(12, 5.4, -347));
  kit.solid('PROP_Fountain', 4, 20, -355, -339, 1.2);
  for (const [x, z] of [[-12, -367], [-12, -334], [32, -367], [32, -334]] as const) planter(kit, area(x - 3.4, x + 3.4, z - 2, z + 2));
  for (const x of [-16, -8, 0, 24, 32, 40]) for (const z of [-371, -324]) streetTree(kit, x, z, 1.1);
  for (const [x, z] of [[-10, -350], [-6, -345], [-11, -341], [32, -350], [35, -345], [31, -341]] as const) table(kit, x, z, 0xf0ede4);
  tower(kit, 'BLD_Tower', { plot: area(8, 42, -416, -380), base: { ...STONE, wall: 0x8f9498 }, baseStoreys: 2, look: GLASS.bronze, tiers: [{ by: 2.6, storeys: 24, lean: 1.2 }], crown: 'fins', front: 's', seed: 5 });
  block(kit, 'BLD_Office', area(-18, 2, -414, -384), { storeys: 6, look: { ...STONE, shop: 'lobby' }, front: 's', seed: 6, fins: 0xefe6d4 });
  // South-east block.
  tower(kit, 'BLD_Tower', { plot: area(69, 98, -314, -280), base: { ...GLASS.silver, wall: 0xc3c8c9 }, baseStoreys: 3, look: GLASS.teal, tiers: [{ by: 2, storeys: 17 }, { by: 1.5, storeys: 6 }], crown: 'slope', front: 'w', seed: 7 });
  tower(kit, 'BLD_Tower', { plot: area(105, 137, -312, -282), base: STONE, baseStoreys: 2, look: { ...GLASS.blue, wall: 0xdfe5e6, bay: 2.2 }, tiers: [{ by: 2, storeys: 21 }], crown: 'halo', round: true, front: 'n', seed: 8 });
  tower(kit, 'BLD_Tower', { plot: area(69, 97, -374, -326), base: GLASS.bronze, baseStoreys: 2, look: GLASS.silver, tiers: [{ by: 3, storeys: 13 }, { by: 2.5, storeys: 3, look: GLASS.blue }], front: 'w', seed: 9 });
  tower(kit, 'BLD_Tower', { plot: area(69, 98, -416, -384), base: STONE, baseStoreys: 3, look: { ...GLASS.teal, wall: 0x4e5a60, glass: 0x3f6b74 }, tiers: [{ by: 2, storeys: 11, cut: 4 }, { by: 2, storeys: 8, cut: 4 }], crown: 'fins', front: 's', seed: 10 });
  // The grand hotel, with balconies over a garden court.
  const hotel = area(106, 137, -414, -390);
  flats(kit, hotel, { storeys: 15, look: { ...SAND, wall: 0xe7d7bd, shop: 'lobby', storey: 3.4 }, front: 's', stacks: 5, accent: 0xb08a52, seed: 11 });
  sign(kit, hotel, 's', 15.5, GROUND + SHOP + 48.6, 'HOTEL MERIDIAN', 16, 2.2, '#ffe9b8');
  garden(kit, area(104, 138, -378, -322));
  fountain(kit, 121, -350, 3.6);
  // North: corporate houses and the convention centre.
  tower(kit, 'BLD_Tower', { plot: area(-14, 18, -480, -446), base: STONE, baseStoreys: 2, look: { ...GLASS.blue, glass: 0x5f93a8, wall: 0x9fb0b8 }, tiers: [{ by: 2.5, storeys: 12, cut: 5 }, { by: 2, storeys: 4, cut: 4 }], crown: 'halo', front: 's', seed: 12 });
  block(kit, 'BLD_Office', area(24, 42, -484, -446), { storeys: 7, look: { ...BRICK, shop: 'lobby', bay: 3.2, open: [0.66, 0.66] }, front: 'e', seed: 13 });
  convention(kit, area(-16, 42, -542, -502));
  tower(kit, 'BLD_Tower', { plot: area(69, 100, -482, -446), base: STONE, baseStoreys: 3, look: GLASS.bronze, tiers: [{ by: 2.4, storeys: 9 }, { by: 2, storeys: 5 }], front: 's', seed: 14 });
  block(kit, 'BLD_Office', area(108, 137, -482, -446), { storeys: 9, look: { ...GLASS.teal, shop: 'lobby' }, front: 's', seed: 15, band: 0xe2e6e6 });
  block(kit, 'BLD_Office', area(69, 98, -540, -510), { storeys: 5, look: { ...SLATE, shop: 'lobby' }, front: 'w', seed: 16, fins: 0xb98b5a });
  block(kit, 'BLD_Office', area(108, 137, -540, -510), { storeys: 4, look: { ...PALE, shop: 'lobby', storey: 3.7 }, front: 'n', seed: 17, band: 0xffffff });
  garden(kit, area(69, 137, -505, -488));
}

function convention(kit: Kit, r: Land) {
  const look: Look = { wall: 0xe4e6e3, glass: 0x4d7383, bay: 4, storey: 5.4, open: [0.95, 0.86], gloss: 0.4, bars: 1 };
  const top = GROUND + 10.8;
  kit.walls.prism(look, walls(r), GROUND, top, { roof: 0xcfd2cf });
  kit.solid('BLD_Convention', r.minX, r.maxX, r.minZ, r.maxZ, top + 4, look.wall, true);
  // The roof rises in three waves that shelter the entrance.
  const n = 18;
  const step = (r.maxX - r.minX + 6) / n;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => top + 1.4 + Math.abs(Math.sin((k / n) * Math.PI * 3)) * 4.2) as [number, number];
    kit.big(0xf4f4f0, new BoxGeometry(Math.hypot(step, b - a) + 0.05, 0.35, r.maxZ - r.minZ + 12).rotateZ(Math.atan2(b - a, step))
      .translate(r.minX - 3 + step * (i + 0.5), (a + b) / 2, (r.minZ + r.maxZ) / 2 + 3));
  }
  for (let x = r.minX + 1; x <= r.maxX; x += 9.3) {
    kit.post(0xf4f4f0, x, r.maxZ + 7, GROUND, top + 1.6, 0.28, 10);
    kit.solid('PROP_Column', x - 0.3, x + 0.3, r.maxZ + 6.7, r.maxZ + 7.3, 6);
  }
  face(kit, r, 's').box(0x1e2327, 24, 34, GROUND, 3.6, 0, 0.12);
  sign(kit, r, 's', 29, 8.6, 'KAIRO CONVENTION CENTRE', 26, 1.8, '#ffffff');
}

/** Paths, lawns, trees and beds; free of anything built. */
function garden(kit: Kit, r: Land) {
  const [w, d] = [r.maxX - r.minX, r.maxZ - r.minZ];
  const [x, z] = [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
  kit.flat(PLAZA, r, 0.178);
  const gap = Math.min(w, d) > 24 ? 5.4 : 1.6;
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
    const q = area(sx < 0 ? r.minX + 1.5 : x + gap, sx < 0 ? x - gap : r.maxX - 1.5, sz < 0 ? r.minZ + 1.5 : z + gap, sz < 0 ? z - gap : r.maxZ - 1.5);
    lawn(kit, q);
    const [nx, nz] = [Math.max(1, Math.floor((q.maxX - q.minX) / 7)), Math.max(1, Math.floor((q.maxZ - q.minZ) / 7.5))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if ((i + j * 2) % 3 === 2) shrub(kit, q.minX + 3.5 + i * 7, q.minZ + 3 + j * 7.5, 0.2, 0.8, i + j);
      else tree(kit, q.minX + 3 + i * 7 + (j % 2) * 1.4, q.minZ + 3 + j * 7.5, 1.15 + ((i * 3 + j) % 3) * 0.14, 0.2);
    }
  }
}

/** Shops: a mall on a market square, a street of cafés, flats over shops, a cinema and parking. */
function market(kit: Kit) {
  const mall = area(-12, 40, -250, -200);
  const look: Look = { wall: 0xe8e1d3, glass: 0x5b7d8c, bay: 5, storey: 5, open: [0.7, 0.55], bars: 2, shop: true, gloss: 0.15 };
  kit.walls.prism(look, walls(mall, 4), GROUND, GROUND + SHOP + 10, { roof: 0xb7b5ad });
  kit.solid('BLD_Mall', mall.minX, mall.maxX, mall.minZ, mall.maxZ, GROUND + SHOP + 10, look.wall, true);
  // Its atrium stands proud, all glass, front and back.
  const atrium = area(5, 23, -251.5, -196.5);
  kit.walls.prism({ ...GLASS.blue, bay: 3, storey: 4.6, bars: 1 }, walls(atrium), GROUND, GROUND + 18.5, { roof: 0x9fc3cc });
  kit.solid('BLD_Mall', atrium.minX, atrium.maxX, atrium.minZ, atrium.maxZ, GROUND + 18.5, 0x9fb0b8, true);
  for (const side of ['s', 'n'] as const) {
    entrance(kit, atrium, side, 9, 14, 4.5, 0xe9e5dc);
    sign(kit, atrium, side, 9, 15.8, 'KAIRO GALLERIA', 14, 2.4, '#ffffff');
    awnings(kit, { ...mall, maxX: 5 }, side, [0x2f6b5e, 0xc4452f, 0x2f4a66], 4);
    awnings(kit, { ...mall, minX: 23 }, side, [0xc79a3b, 0x7a3b52, 0x2f6b5e], 0, 13);
  }
  ['LUMA', 'NORTH & CO', 'ATELIER 9'].forEach((name, i) => sign(kit, mall, 's', 6 + i * 4.2 - 0.6, 7.6, name, 3.8, 0.9, '#ffe9c4'));
  ['FOLIO BOOKS', 'KITE', 'TERRA'].forEach((name, i) => sign(kit, mall, 's', 38 + i * 4 - 0.4, 7.6, name, 3.6, 0.9, '#ffe9c4'));
  roofworks(kit, inset(mall, 14, 6), GROUND + SHOP + 10, 2);
  // Market square, towards the railway.
  plaza(kit, area(-18, 43, -195, -148));
  fountain(kit, 14, -176, 4.2);
  for (const x of [-14, -5, 33, 41]) for (const z of [-190, -162]) streetTree(kit, x, z, 1.1);
  const cafes = area(-14, 41, -158, -149);
  kit.walls.prism({ ...SAND, wall: 0xefe6d6, shop: true, storey: 3.6 }, walls(cafes), GROUND, GROUND + SHOP + 3.6, { roof: 0xb06a4a });
  kit.solid('BLD_Cafes', cafes.minX, cafes.maxX, cafes.minZ, cafes.maxZ, GROUND + SHOP + 3.6, 0xefe6d6, true);
  awnings(kit, cafes, 'n', [TIMBER, TIMBER, TIMBER, TIMBER, TIMBER, TIMBER]);
  ['HARBOUR ROAST', 'OLIVE & SALT', 'NOODLE BAR', 'SUNDAY BAKERY', 'GELATO', 'SPICE ROUTE'].forEach((name, i) => sign(kit, cafes, 'n', 4.6 + i * 9.15, 5.1, name, 6.4, 0.9, '#fff1cf'));
  for (let i = 0; i < 8; i++) table(kit, -10 + i * 6.6, -164.8 - (i % 2) * 2.4, [0xe6b832, 0xd96b43, 0xf0ede4][i % 3]!);
  // The café street: flats over shops along the west side of the block, and a lane of shops behind.
  const rows: [Land, Look, number, number, string[]][] = [
    [area(68, 90, -250, -227), { ...BRICK, shop: true }, 6, 0x5d3527, ['CORNER DELI', 'VINYL ROOM']],
    [area(68, 90, -221, -197), { ...PALE, shop: true }, 7, 0x2c6e7a, ['BLOOM', 'STUDIO FIT']],
    [area(68, 90, -191, -167), { ...SAND, shop: true }, 5, 0xb5613c, ['TEA HOUSE', 'BIKE WORKS']],
  ];
  rows.forEach(([r, l, storeys, accent, names], i) => {
    flats(kit, r, { storeys, look: l, front: 'w', stacks: 3, accent, seed: 20 + i, terrace: i === 1 ? 1 : 0 });
    awnings(kit, r, 'w', i % 2 ? [0x2c6e7a, 0x2c6e7a] : [TIMBER, TIMBER], 0.4, 7.4);
    awnings(kit, r, 'e', i % 2 ? [TIMBER, TIMBER, TIMBER] : [0xc4452f, 0xf0ede4, 0xc4452f]);
    names.forEach((name, k) => { sign(kit, r, 'w', k ? 19 : 4, 4.1, name, 5.4, 0.8, '#fff1cf'); sign(kit, r, 'e', k ? 18 : 5, 4.1, name, 5.4, 0.8, '#ffe0a8'); });
  });
  plaza(kit, area(91, 98, -252, -164), 3.5);
  for (let z = -246; z < -168; z += 11) table(kit, 94.6, z, z % 2 ? 0xd96b43 : 0xf0ede4);
  const cinema = area(99, 142, -250, -214);
  kit.walls.prism({ wall: 0x33373d, glass: 0x6f4a52, bay: 6, storey: 5.5, open: [0.3, 0.7], shop: true, gloss: 0.35 }, walls(cinema, 5), GROUND, GROUND + SHOP + 11, { roof: 0x54585c });
  kit.solid('BLD_Cinema', cinema.minX, cinema.maxX, cinema.minZ, cinema.maxZ, GROUND + SHOP + 11, 0x33373d, true);
  entrance(kit, cinema, 'n', 21.5, 18, 4.5, 0xc4452f);
  sign(kit, cinema, 'n', 21.5, 11, 'ORION CINEMAS', 20, 3, '#ffd27a');
  sign(kit, cinema, 'w', 18, 9, 'ARCADE  ·  BOWLING', 16, 1.6, '#8fe3ff');
  roofworks(kit, inset(cinema, 6), GROUND + SHOP + 11, 23);
  const parking = area(100, 142, -206, -180);
  carPark(kit, parking, 5, 'w');
  sign(kit, parking, 'w', 24, 13.5, 'P  PARKING', 9, 2.2, '#ffffff', 0.2);
  garden(kit, area(67, 146, -162, -149));
}

/** Homes round gardens: towers, courts of mid-rise flats, a school and a community hall. */
function homes(kit: Kit) {
  flats(kit, area(-112, -88, -250, -231), { storeys: 6, look: PALE, front: 's', stacks: 4, accent: 0x9a6b42, seed: 30, terrace: 1 });
  flats(kit, area(-80, -58, -250, -231), { storeys: 5, look: BRICK, front: 's', stacks: 4, accent: 0x4a2f26, seed: 31 });
  for (const x of [-112, -98, -84, -70, -58]) tree(kit, x, -226, 1.1);
  // A row of trees between the homes and the station's yard.
  for (let x = -196; x < -58; x += 7.5) tree(kit, x, -188.6, 1.3);
  // Primary school with a yard.
  const school = area(-112, -70, -211, -194);
  block(kit, 'BLD_School', school, { storeys: 3, look: { ...PALE, wall: 0xf0d9a8, open: [0.76, 0.62], storey: 3.6 }, front: 'n', seed: 32, band: 0xc4452f });
  sign(kit, school, 'n', 21, 8.6, 'KAIRO PRIMARY SCHOOL', 18, 1.3, '#ffffff');
  kit.flat(0xb5613c, area(-66, -56, -219, -193), 0.18);
  for (const r of [area(-65.6, -56.4, -218.6, -218.5), area(-65.6, -56.4, -193.5, -193.4), area(-65.6, -56.4, -206.05, -205.95)]) kit.flat(0xf0ede4, r, 0.2);
  for (const z of [-218, -194]) {
    kit.post(0x3b4046, -61, z, GROUND, 3.2, 0.08);
    kit.box(0xf0ede4, -61.9, -60.1, 2.7, 3.8, z - 0.04, z + 0.04);
    kit.solid('PROP_Post', -61.2, -60.8, z - 0.2, z + 0.2, 3);
  }
  // Two towers over a park with the community hall.
  flats(kit, area(-164, -142, -250, -228), { storeys: 15, look: { ...PALE, wall: 0xdfe0dc, open: [0.7, 0.72] }, front: 's', stacks: 3, accent: 0x2c6e7a, seed: 33 });
  flats(kit, area(-196, -174, -250, -228), { storeys: 12, look: { ...SAND, wall: 0xe2cfb2 }, front: 's', stacks: 3, accent: 0xb5613c, seed: 34 });
  lawn(kit, area(-199, -182, -222, -192));
  for (const [x, z] of [[-196, -218], [-190, -211], [-196, -203], [-187, -198], [-186, -219]] as const) tree(kit, x, z, 1.25, 0.2);
  playground(kit, area(-179, -161, -221, -207));
  pergola(kit, area(-179, -161, -203, -199));
  const hall = area(-156, -139, -216, -196);
  block(kit, 'BLD_Community', hall, { storeys: 2, look: { ...SLATE, wall: 0xb98b5a, open: [0.8, 0.7], storey: 3.8 }, front: 'w', seed: 35, fins: 0x8a5a3c });
  sign(kit, hall, 'w', 10, 6.6, 'COMMUNITY HALL', 10, 1, '#fff1cf', 0.6);
  // The garden court north of the harbour boulevard.
  flats(kit, area(-112, -90, -304, -280), { storeys: 18, look: { ...PALE, wall: 0xeceae4, open: [0.74, 0.74], bars: 2 }, front: 'n', stacks: 3, accent: 0x55606a, seed: 36 });
  flats(kit, area(-82, -58, -302, -280), { storeys: 9, look: { ...SAND, wall: 0xcf9a72 }, front: 'n', stacks: 4, accent: 0x7a4630, seed: 37, terrace: 1 });
  garden(kit, area(-112, -57, -379, -311));
  flats(kit, area(-112, -91, -415, -388), { storeys: 7, look: { ...BRICK, wall: 0x8c5a48 }, front: 'n', stacks: 3, accent: 0xe9e4d9, seed: 38 });
  flats(kit, area(-82, -58, -415, -390), { storeys: 11, look: { ...PALE, wall: 0xd3dad8 }, front: 'n', stacks: 4, accent: 0x3f7136, seed: 39 });
}

/** Government, police and rescue, the university and the arena. */
function civic(kit: Kit) {
  domedHall(kit, area(-108, -62, -512, -484));
  kit.flat(PLAZA, area(-113, -57, -478, -442), 0.178);
  for (const sx of [-1, 1]) for (const z of [-471, -452]) {
    const x = -85 + sx * 16.5;
    lawn(kit, area(x - 9.5, x + 9.5, z - 6.5, z + 6.5));
    for (const dx of [-6, 0, 6]) shrub(kit, x + dx, z, 0.2, 0.9, 2);
    for (const dx of [-7.5, 7.5]) tree(kit, x + dx, z + 4, 1.05, 0.2);
  }
  fountain(kit, -85, -461.5, 3.4);
  for (const x of [-91, -79]) {
    kit.post(0xe4e6e4, x, -445, GROUND, 11, 0.07, 6);
    kit.box(x < -85 ? 0x2c6e7a : 0xe6b832, x + 0.1, x + 2.6, 9.2, 10.8, -445.03, -444.97);
    kit.solid('PROP_Post', x - 0.2, x + 0.2, -445.2, -444.8, 3);
  }
  const police = area(-112, -90, -545, -523);
  block(kit, 'BLD_Police', police, { storeys: 3, look: { ...SLATE, wall: 0xd3dbe2, open: [0.8, 0.5] }, front: 's', seed: 40, band: 0x27466b });
  sign(kit, police, 's', 11, 9.4, 'POLICE', 8, 1.4, '#ffffff');
  const fire = area(-82, -58, -545, -525);
  block(kit, 'BLD_Fire', fire, { storeys: 2, look: { ...BRICK, wall: 0xb0412e, open: [0.5, 0.5], storey: 4.4 }, front: 's', seed: 41, band: 0xf0ede4 });
  for (const u of [3.8, 20.2]) face(kit, fire, 's').box(0xe4e6e4, u - 2.2, u + 2.2, GROUND, 4, 0, 0.12);
  sign(kit, fire, 's', 12, 7.6, 'FIRE & RESCUE', 10, 1.2, '#ffffff');
  // The university: a long hall, a glass library and a quadrangle.
  const hall = area(-199, -163, -466, -446);
  block(kit, 'BLD_University', hall, { storeys: 4, look: { ...BRICK, wall: 0xb7745a, bay: 3.6, open: [0.5, 0.72], storey: 3.9 }, front: 's', seed: 42, fins: 0xe9dcc4 });
  kit.walls.prism({ ...BRICK, wall: 0xb7745a, open: [0.3, 0.5], bay: 3 }, rect(-184, -178, -459, -453), GROUND + 15.6, GROUND + 26, { roof: 0x4f8a86 });
  sign(kit, hall, 's', 18, 13.4, 'KAIRO UNIVERSITY', 16, 1.4, '#fff1cf', 0.6);
  const library = area(-157, -139, -472, -446);
  block(kit, 'BLD_Library', library, { storeys: 3, look: { ...GLASS.teal, storey: 4.6, bay: 3.6 }, front: 's', seed: 43, fins: 0xf0ede4 });
  sign(kit, library, 's', 9, 11.6, 'LIBRARY', 8, 1.3, '#ffffff', 0.6);
  lawn(kit, area(-199, -163, -482, -471));
  for (let x = -195; x < -164; x += 7.5) tree(kit, x, -476.5, 1.2, 0.2);
  arena(kit, -168, -514, 28, 25);
  sign(kit, area(-184, -152, -492, -489.4), 's', 16, 11, 'KAIRO ARENA', 18, 2.4, '#8fe3ff');
}

/** The promenade, the marina and the hotels that look out over them. */
function waterfront(kit: Kit) {
  const edge = UPTOWN_LAND.minX;
  const open = MARINA_PIERS.map((p) => [p.minZ - 0.3, p.maxZ + 0.3] as const);
  kit.flat(DECK, area(edge + 0.6, edge + 5, UPTOWN_LAND.minZ, UPTOWN_LAND.maxZ), 0.18);
  kit.flat(0xb98672, area(edge + 6, edge + 8.6, UPTOWN_LAND.minZ + 2, UPTOWN_LAND.maxZ - 2), 0.18); // the cycle path
  const gates = open.slice(0, 3);
  for (let z = UPTOWN_LAND.minZ + 0.4; z < UPTOWN_LAND.maxZ - 0.4; z += 2) {
    if (gates.some(([a, b]) => z + 2 > a && z < b)) continue;
    kit.box(0xdfe3e4, edge + 0.18, edge + 0.26, GROUND, 1.2, z, z + 0.08);
    for (const y of [0.55, 0.85]) kit.box(0xb9c0c3, edge + 0.2, edge + 0.24, y, y + 0.03, z, z + 2);
    kit.box(TIMBER, edge + 0.12, edge + 0.32, 1.2, 1.27, z, z + 2);
  }
  // Rock and tetrapods below the walk.
  for (let i = 0, z = UPTOWN_LAND.minZ + 1; z < UPTOWN_LAND.maxZ - 1; z += 2.6, i++) {
    if (z > -386 && z < -314) continue;
    kit.add([0x8f8c86, 0x7d7a74, 0xa19d95][i % 3]!, new IcosahedronGeometry(1.25 + (i % 4) * 0.14, 0).rotateY(i).scale(1, 0.62, 1).translate(edge - 0.9 - (i % 2) * 0.7, -0.35, z));
    if (i % 2) for (let k = 0; k < 4; k++) {
      kit.add(0xc3c0b8, new CylinderGeometry(0.2, 0.34, 1.5, 6).translate(0, 0.7, 0).rotateX(k ? 1.9 : 0).rotateY(k * 2.09 + i).translate(edge - 3.1, -0.4, z));
    }
  }
  for (let z = UPTOWN_LAND.minZ + 12; z < UPTOWN_LAND.maxZ - 6; z += 14) {
    if (Math.abs(z + 265) < 9 || Math.abs(z + 430) < 9) continue;
    kit.palm(edge + 10.2, z);
  }
  // Viewing decks with a roof like a sail.
  for (const z of [-226, -498]) {
    const deck = area(edge + 0.6, edge + 9.6, z - 8, z + 8);
    kit.flat(0x8a6a4a, deck, 0.2);
    for (const [dx, dz] of [[1.6, -5], [1.6, 5], [8.2, -5], [8.2, 5]] as const) {
      kit.post(0xf4f4f0, edge + dx, z + dz, GROUND, dx < 3 ? 4.4 : 3.2, 0.09, 6);
      kit.solid('PROP_Post', edge + dx - 0.15, edge + dx + 0.15, z + dz - 0.15, z + dz + 0.15, 3);
    }
    kit.add(0xf4f4f0, new BoxGeometry(8.6, 0.1, 12).rotateZ(-0.18).translate(edge + 4.9, 3.95, z));
  }
  // Pontoons, with yachts along them.
  for (const p of MARINA_PIERS) {
    kit.box(0x8a8378, p.minX, p.maxX, -0.5, 0.1, p.minZ, p.maxZ);
    kit.box(DECK, p.minX, p.maxX, 0.1, GROUND, p.minZ, p.maxZ);
  }
  MARINA_PIERS.slice(0, 3).forEach((p, i) => {
    for (let x = p.minX + 4; x < p.maxX - 9; x += 7) {
      kit.boat(x, p.maxZ + 5.6, [0xf4f4f0, 0x2f4a66, 0xf4f4f0, 0x8b1f24][(i + Math.floor(x)) & 3]!, 8, (Math.floor(x) + i) % 3 !== 0);
      if (i === 0) kit.boat(x + 2, p.minZ - 6.8, 0xf4f4f0, 8, true);
    }
    for (let x = p.minX + 3; x < p.maxX; x += 11) {
      kit.post(0xf4f4f0, x, p.minZ + 0.35, GROUND, 1.1, 0.1, 6);
      kit.add(0xfff0cf, new CylinderGeometry(0.13, 0.13, 0.12, 6).translate(x, 1.15, p.minZ + 0.35));
    }
  });
  // The resort: a long curved front of balconies above a pool terrace.
  const resort = area(-160, -140, -402, -326);
  const look: Look = { ...PALE, wall: 0xf1ede4, open: [0.82, 0.76], shop: 'lobby', storey: 3.3 };
  const top = GROUND + SHOP + 8 * look.storey;
  kit.walls.prism(look, walls(resort), GROUND, top, { roof: 0xb7b0a2 });
  kit.solid('BLD_Resort', resort.minX, resort.maxX, resort.minZ, resort.maxZ, top, look.wall, true);
  for (let s = 0; s < 8; s++) balconies(kit, resort, 'w', GROUND + SHOP + s * look.storey, look.storey, 1, [[1.5 + (s % 2) * 2, 74.5 - ((s + 1) % 2) * 2]], 1.9 + Math.sin(s * 0.8) * 0.5);
  balconies(kit, resort, 'e', GROUND + SHOP, look.storey, 8, spans(76, 7, 5), 1.3);
  entrance(kit, resort, 'e', 38, 12, 4.4, 0xe9e5dc);
  roofworks(kit, resort, top, 45);
  sign(kit, resort, 'w', 38, top + 1.9, 'MARINA BAY RESORT', 26, 2.4, '#fff1cf');
  kit.box(0xe9e2d2, -192, -166, GROUND, 0.2, -392, -340);
  kit.box(0xf4f4f0, -188, -174, GROUND, 0.42, -382, -352);
  kit.box(0x4fb6cc, -187.4, -174.6, 0.42, 0.44, -381.4, -352.6);
  kit.solid('PROP_Pool', -188, -174, -382, -352, 1);
  for (let z = -380; z < -352; z += 4.4) for (const x of [-190.4, -171]) {
    kit.box(0xf4f4f0, x - 0.9, x + 0.9, 0.35, 0.45, z - 0.32, z + 0.32);
    kit.add(0xf4f4f0, new BoxGeometry(0.75, 0.07, 0.64).rotateZ(0.6).translate(x + 1, 0.68, z));
  }
  for (const [x, z] of [[-168, -388], [-168, -374], [-168, -360], [-168, -346], [-193, -388], [-193, -346]] as const) kit.palm(x, z);
  // Restaurants between the resort and the walk.
  const diners = area(-196, -164, -310, -290);
  kit.walls.prism({ ...SAND, wall: 0xf0ebe0, shop: true, storey: 3.4 }, walls(diners, 3), GROUND, GROUND + SHOP + 3.4, { roof: 0xd9d3c6 });
  kit.solid('BLD_Restaurants', diners.minX, diners.maxX, diners.minZ, diners.maxZ, GROUND + SHOP + 3.4, 0xf0ebe0, true);
  awnings(kit, diners, 'w', [TIMBER, TIMBER, TIMBER], 3, 17);
  awnings(kit, diners, 'n', [TIMBER, TIMBER, TIMBER, TIMBER], 3, 29);
  sign(kit, diners, 'w', 10, 5.6, 'THE LANTERN  ·  SEAFOOD', 13, 1.1, '#ffe0a8');
  sign(kit, diners, 'n', 16, 5.6, 'TIDE  ·  GRILL & BAR', 12, 1.1, '#ffe0a8');
  for (let i = 0; i < 10; i++) table(kit, i < 5 ? -201 : -193 + (i - 5) * 5.4, i < 5 ? -307 + i * 3.6 : -315, i % 2 ? 0xf0ede4 : 0x2c6e7a);
  flats(kit, area(-158, -139, -312, -284), { storeys: 10, look: { ...PALE, wall: 0xe6ecec, open: [0.8, 0.76], shop: true }, front: 'w', stacks: 4, accent: 0x2c6e7a, seed: 46 });
  // The harbour light, at the end of the walk.
  const light = oval(-209, -551, 2.6, 2.6, 18);
  kit.walls.prism({ ...PALE, wall: 0xf4f4f0, open: [0.12, 0.3], storey: 4 }, light, GROUND, 17, { top: oval(-209, -551, 1.7, 1.7, 18) });
  kit.big(0xc4452f, new CylinderGeometry(2.1, 2.28, 3.2, 18).translate(-209, 8.6, -551));
  kit.big(0x3b4046, new CylinderGeometry(2.5, 2.5, 0.25, 18).translate(-209, 17.1, -551));
  kit.big(0xffe9b0, new CylinderGeometry(1.2, 1.2, 1.9, 12).translate(-209, 18.2, -551));
  kit.big(0xc4452f, new CylinderGeometry(0.1, 1.6, 1.3, 14).translate(-209, 19.8, -551));
  kit.solid('BLD_Lighthouse', -211.4, -206.6, -553.4, -548.6, 19, 0xf4f4f0, true);
}

export function downtown(kit: Kit) {
  ground(kit, DOWNTOWN_LAND);
  business(kit);
  market(kit);
}

export function uptown(kit: Kit) {
  ground(kit, UPTOWN_LAND);
  homes(kit);
  civic(kit);
  waterfront(kit);
}
