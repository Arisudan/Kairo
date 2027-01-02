/**
 * What was added round the terminal: the departures deck and footbridge, the car park's cars,
 * the people mover's guideway, the flying club and the freight terminal. Nothing here moves;
 * `Districts.ts` makes it solid from the same plan.
 */
import type { Group } from 'three';
import {
  CAR_PARK, ESCALATORS, FOOTBRIDGE, FREIGHT_TERMINAL, GA, galleryEdge, KERB_DECK, KERB_PILLARS, KERB_RAMP, MEZZANINE_BACK,
  mezzanineEdge, MOVER, MOVER_POSTS, PARKED_CARS, RAIL_HALL, RAIL_STAIR, SHUTTLE_STOPS, TAXI_RANK, UPPER,
} from '../../data/airportPlan.ts';
import { Parts, random, type P3 } from './build.ts';
import { FLOOR } from './decks.ts';
import type { Surfaces } from './surfaces.ts';

const GROUND = 0.17;
const AMBER = 0xffc53d;

function kerb(s: Surfaces, parts: Parts) {
  const { look } = s;
  const y = UPPER.y;
  const { minX, maxX, minZ, maxZ, footway } = KERB_DECK;
  parts.box(look.pale, minX, maxX, y - 0.5, y - 0.02, minZ, maxZ);
  // Concrete paving, with a darker band across every ten metres and a warning strip along the kerb.
  // Large level areas are never plain paint: in full sun it washes out to white.
  parts.flat(look.slab, minX, maxX, minZ, footway, y);
  for (let x = minX + 5; x < maxX; x += 10) parts.flat(look.inlay, x - 0.15, x + 0.15, minZ, footway - 0.7, y + 0.002);
  parts.flat(look.yellow, minX, maxX, footway - 0.7, footway - 0.4, y + 0.002);
  parts.flat(look.dark, minX, maxX, footway, maxZ, y - 0.01);
  for (let x = minX + 2; x < maxX - 2; x += 5) parts.flat(look.white, x, x + 2.4, (footway + maxZ) / 2 - 0.08, (footway + maxZ) / 2 + 0.08, y);
  // Parapet over the road, and the rail between walkers and cabs.
  parts.box(look.white, minX, maxX, y - 0.1, y + 1.05, maxZ, maxZ + 0.2);
  for (let x = minX; x <= maxX; x += 2) parts.box(look.steel, x, x + 0.08, y, y + 1, footway, footway + 0.08);
  parts.box(look.brass, minX, maxX, y + 1, y + 1.07, footway - 0.01, footway + 0.09);
  parts.box(look.glass, minX, minX + 0.1, y, y + 1.05, minZ, footway);
  for (const x of KERB_PILLARS.xs) for (const z of KERB_PILLARS.zs) parts.post(look.white, x, z, GROUND, y - 0.5, 0.3, 10);
  s.write(parts, 'DEPARTURES', [(minX + maxX) / 2, y - 0.26, maxZ + 0.22], [1, 0, 0], [0, 1, 0], 0.4, AMBER);
  // The footbridge, through the upper glass to the mezzanine.
  const { minX: x0, maxX: x1 } = FOOTBRIDGE;
  parts.box(look.pale, x0, x1, y - 0.45, y - 0.005, MEZZANINE_BACK, minZ);
  parts.flat(look.floor, x0, x1, MEZZANINE_BACK, minZ, y + 0.005);
  for (const x of [x0, x1]) {
    parts.quad(look.glass, [x, y, MEZZANINE_BACK], [x, y, minZ], [x, y + 1.1, minZ], [x, y + 1.1, MEZZANINE_BACK]);
    parts.strut(look.brass, [x, y + 1.12, MEZZANINE_BACK], [x, y + 1.12, minZ], 0.07, 0.07);
  }
  // The ramp up for traffic.
  const { minX: low, maxX: high, minZ: a, maxZ: b } = KERB_RAMP;
  parts.strut(look.pale, [low, y - 0.26, (a + b) / 2], [high, GROUND - 0.1, (a + b) / 2], b - a, 0.5);
  for (const z of [a, b]) parts.strut(look.white, [low, y + 0.4, z], [high, GROUND + 0.6, z], 0.18, 0.5);
  for (let x = low + 8; x < high - 20; x += 12) parts.post(look.white, x, (a + b) / 2, GROUND, y - 0.5 - ((x - low) / (high - low)) * (y - GROUND), 0.35, 10);
}

/** Flat slabs filling the gap between the top of each escalator and its floor. */
function landings(s: Surfaces, parts: Parts) {
  const y = UPPER.y;
  const [east, west] = ESCALATORS as [(typeof ESCALATORS)[number], (typeof ESCALATORS)[number]];
  for (const [{ x1: x, z0, z1 }, lo, hi] of [[east, east.z0, mezzanineEdge(east.x1) + 1.3], [west, galleryEdge(west.x1) - 1.3, west.z1]] as const) {
    parts.box(s.look.stone, x, x + 1.5, y - 0.3, y - 0.01, lo, hi);
    // The same stone as the floors they lead to, laid round the steel plate at the top of each lane.
    for (const [a, b] of [[lo, z0 + 0.15], [z0 + 1.25, z1 - 1.25], [z1 - 0.15, hi]] as const) parts.flat(s.look.floor, x, x + 1.5, a, b, y + 0.012);
  }
}

/** The stair up to the rail hall as steps on a solid base, and the glass round the platform's open side. */
function railHall(s: Surfaces, parts: Parts) {
  const { minX, maxX, top, bottom, steps } = RAIL_STAIR;
  const y = UPPER.y;
  const run = (bottom - top) / steps;
  for (let i = 0; i < steps; i++) {
    const near = bottom - i * run;
    parts.box(s.look.stone, minX, maxX, 0, FLOOR + ((y - FLOOR) * (i + 1)) / steps, near - run, near);
  }
  parts.box(s.look.frame, minX - 0.15, minX, 0, y, top, bottom);
  parts.box(s.look.frame, maxX, maxX + 0.15, 0, y, top, bottom);
  // The walking edge, in yellow, and the glass round the open side, with the stair left open.
  parts.flat(s.look.yellow, RAIL_HALL.minX + 1, RAIL_HALL.maxX - 1, RAIL_HALL.z + 0.75, RAIL_HALL.z + 0.95, y + 0.012);
  const edge = RAIL_HALL.z + RAIL_HALL.halfWidth;
  for (const [x0, x1] of [[RAIL_HALL.minX + 1, minX], [maxX, RAIL_HALL.maxX - 1]] as const) {
    parts.box(s.look.glass, x0, x1, y, y + 1.1, edge - 0.05, edge + 0.05);
    parts.box(s.look.steel, x0, x1, y + 1.1, y + 1.16, edge - 0.08, edge + 0.08);
  }
}

/** A parked car seen from above and the side: body, glazed cabin, four wheels. */
function car(s: Surfaces, parts: Parts, x: number, y: number, z: number, color: number) {
  const paint = { material: s.paint, color };
  parts.place(x, y, z, 0);
  parts.box(paint, -0.95, 0.95, 0.35, 0.85, -2.1, 2.1);
  parts.box(s.look.dark, -0.85, 0.85, 0.85, 1.35, -1.1, 0.9);
  parts.box(paint, -0.87, 0.87, 1.35, 1.45, -1, 0.8);
  // Square tyres: there are a great many of them, and they are never seen from close.
  for (const wx of [-0.86, 0.86]) for (const wz of [-1.4, 1.4]) parts.box(s.look.rubber, wx - 0.12, wx + 0.12, 0, 0.62, wz - 0.3, wz + 0.3);
  parts.place();
}

const COLORS = [0xc4452f, 0x2c6e7a, 0xf0e9d6, 0x35586b, 0x8a8f96, 0x33373d, 0xd99b26];

function carPark(s: Surfaces, parts: Parts) {
  const next = random(911);
  const colour = () => COLORS[(next() * COLORS.length) | 0]!;
  for (const { x, z } of PARKED_CARS) car(s, parts, x, GROUND, z, colour());
  // The upper deck is for looking at: nobody drives up there.
  for (let x = CAR_PARK.minX + 4; x < CAR_PARK.maxX - 2; x += 3.2) if (next() < 0.7) car(s, parts, x, 4, -571.5, colour());
  for (const [stop, words] of [[TAXI_RANK, 'TAXIS'], [SHUTTLE_STOPS[0], 'SHUTTLE'], [SHUTTLE_STOPS[1], 'SHUTTLE']] as const) {
    const [x, z] = [stop.x, stop.z + 1.2];
    parts.post(s.look.steel, x, z, GROUND, 2.6, 0.07, 8);
    parts.box(s.look.dark, x - 0.9, x + 0.9, 2.6, 3.2, z - 0.06, z + 0.06);
    for (const side of [-1, 1]) s.write(parts, words, [x, 2.9, z + side * 0.08], [side, 0, 0], [0, 1, 0], 0.32, AMBER);
  }
}

function mover(s: Surfaces, parts: Parts) {
  const { look } = s;
  const { z, y, stations: [a, b] } = MOVER;
  parts.box(look.pale, a.x - 3, b.x + 3, y - 0.7, y - 0.25, z - 0.8, z + 0.8);
  for (const side of [-0.55, 0.45]) parts.box(look.steel, a.x - 3, b.x + 3, y - 0.25, y - 0.05, z + side, z + side + 0.1);
  for (const x of MOVER_POSTS) parts.post(look.white, x, z, GROUND, y - 0.7, 0.35, 10);
  for (const { x } of MOVER.stations) {
    for (const dx of [-2.6, 2.6]) parts.post(look.white, x + dx, z, GROUND, y - 0.7, 0.28, 10);
    parts.box(look.white, x - 3.4, x + 3.4, y + 3, y + 3.3, z - 1.3, z + 1.3);
    for (const dx of [-3.2, 3.2]) parts.box(look.steel, x + dx - 0.08, x + dx + 0.08, y - 0.3, y + 3, z - 1.2, z - 1.05);
    parts.box(look.dark, x - 1.7, x + 1.7, 2.4, 3, z - 1.35, z - 1.25);
    s.write(parts, 'PEOPLE MOVER', [x, 2.7, z - 1.38], [-1, 0, 0], [0, 1, 0], 0.32, AMBER);
  }
}

/** A single-engined club aircraft, nose to the north. */
function lightPlane(s: Surfaces, parts: Parts, x: number, z: number, color: number) {
  const { white, dark, rubber, steel } = s.look;
  const trim = { material: s.paint, color };
  parts.place(x, 0, z, Math.PI);
  parts.strut(white, [0, 1.3, -3.6], [0, 1.45, -0.6], 0.35, 0.45, 1.25, 1.35);
  parts.strut(white, [0, 1.45, -0.6], [0, 1.4, 2.4], 1.25, 1.35, 0.8, 0.85);
  parts.box(dark, -0.6, 0.6, 1.7, 2.15, -0.1, 1.2);
  parts.box(white, -5.4, 5.4, 2.15, 2.3, 0.1, 1.5);
  for (const side of [-1, 1]) parts.box(trim, side * 5.4 - 0.5, side * 5.4 + 0.5, 2.14, 2.31, 0.08, 1.52);
  parts.box(white, -1.8, 1.8, 1.4, 1.5, -3.7, -2.9);
  parts.box(trim, -0.07, 0.07, 1.4, 2.8, -3.7, -2.9);
  parts.box(steel, -0.9, 0.9, 1.35, 1.47, 2.46, 2.52);
  for (const [wx, wz] of [[-1.3, 0.3], [1.3, 0.3], [0, 2.1]] as const) {
    parts.strut(steel, [wx * 0.3, 1, wz], [wx, 0.45, wz], 0.1, 0.1);
    parts.wheel(rubber, wx, 0.45, wz, 0.28, 0.16);
  }
  parts.place();
}

function club(s: Surfaces, parts: Parts) {
  const { look } = s;
  const { minX, maxX, minZ, maxZ } = GA.hangar;
  parts.flat(look.slab, minX - 12, maxX + 4, -660, minZ, GROUND);
  parts.box(look.white, minX, minX + 0.4, GROUND, 6, minZ, maxZ);
  parts.box(look.white, maxX - 0.4, maxX, GROUND, 6, minZ, maxZ);
  parts.box(look.white, minX, maxX, GROUND, 6, maxZ - 0.4, maxZ);
  parts.box(look.steel, minX - 0.5, maxX + 0.5, 6, 6.5, minZ - 0.5, maxZ + 0.5);
  parts.box(look.dark, (minX + maxX) / 2 - 6, (minX + maxX) / 2 + 6, 4.8, 6, minZ - 0.62, minZ - 0.5);
  s.write(parts, 'FLYING CLUB', [(minX + maxX) / 2, 5.4, minZ - 0.65], [-1, 0, 0], [0, 1, 0], 0.8, 0xfff3dc);
  GA.planes.forEach(({ x, z }, i) => lightPlane(s, parts, x, z, COLORS[i]!));
}

function freight(s: Surfaces, parts: Parts) {
  const { look } = s;
  const { minX, maxX, minZ, maxZ } = FREIGHT_TERMINAL.shed;
  parts.flat(look.slab, minX - 14, maxX + 14, -684, minZ, GROUND);
  parts.box(look.pale, minX, maxX, GROUND, 9, minZ, maxZ);
  parts.box(look.steel, minX - 0.4, maxX + 0.4, 9, 9.5, minZ - 1.8, maxZ + 0.4);
  // Roller doors along the airside face, over a loading dock.
  for (let x = minX + 4; x < maxX - 8; x += 12) {
    parts.box(look.dark, x, x + 8, GROUND, 5, minZ - 0.08, minZ);
    for (let y = 0.8; y < 4.8; y += 0.6) parts.box(look.steel, x, x + 8, y, y + 0.05, minZ - 0.12, minZ - 0.08);
  }
  s.write(parts, 'KAIRO CARGO', [(minX + maxX) / 2, 7, minZ - 0.14], [-1, 0, 0], [0, 1, 0], 1.6, 0x16323a);
  const next = random(577);
  for (const { x, z } of FREIGHT_TERMINAL.containers) {
    const box = { material: s.paint, color: COLORS[(next() * COLORS.length) | 0]! };
    parts.box(look.dark, x - 1.5, x + 1.5, GROUND + 0.3, GROUND + 0.45, z - 1.3, z + 1.3);
    parts.box(box, x - 1.3, x + 1.3, GROUND + 0.45, GROUND + 2.1, z - 1.15, z + 1.15);
    for (const wx of [-1.2, 1.2]) for (const wz of [-1, 1]) parts.box(look.rubber, x + wx - 0.1, x + wx + 0.1, GROUND, GROUND + 0.4, z + wz - 0.22, z + wz + 0.22);
  }
}

export function facilities(s: Surfaces, to: Group) {
  const parts = new Parts();
  for (const make of [kerb, landings, railHall, carPark, mover, club, freight]) make(s, parts);
  parts.build(to, 'Facilities_');
}
