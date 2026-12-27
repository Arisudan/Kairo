/**
 * Everything flat: the concrete apron, the asphalt runway and taxiways, the service road and the
 * paint on them. The markings follow the usual airport colours and shapes: white on the runway,
 * yellow for aircraft on taxiways and stands, red and white for what vehicles keep out of.
 */
import type { Group } from 'three';
import { APRON, AIRSIDE_COLUMNS, bridgeAt, CONNECTORS, CREW_BASE, HANGARS, RUNWAY, SERVICE_ROAD, STANDS, STAND_Z, TAXIWAY, TERMINAL } from '../../data/airportPlan.ts';
import { AIRSIDE_ROADS, FLEET, REMOTE } from '../../data/airportFleet.ts';
import { Parts, random } from './build.ts';
import type { Surfaces } from './surfaces.ts';

const LANE = (TAXIWAY.minZ + TAXIWAY.maxZ) / 2;
const MID = (RUNWAY.minZ + RUNWAY.maxZ) / 2;

export function paving(s: Surfaces, to: Group) {
  const { look } = s;
  const parts = new Parts();
  // Cut into stretches, so that the ones out of sight are not lit at their far corners only.
  const lay = (surface: typeof look.slab, x0: number, x1: number, z0: number, z1: number, y: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 120));
    for (let i = 0; i < n; i++) parts.flat(surface, x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n, z0, z1, y);
  };
  lay(look.slab, APRON.minX, APRON.maxX, APRON.minZ, APRON.maxZ, 0.17);
  // The head of the stands runs right up to the glass, where there used to be a lawn.
  lay(look.slab, SERVICE_ROAD.minX, SERVICE_ROAD.maxX, APRON.maxZ, TERMINAL.minZ, 0.17);
  lay(look.slab, 226, APRON.maxX, APRON.maxZ, -646, 0.17);
  lay(look.slab, HANGARS[0]! - 6, HANGARS[2]! + 46, APRON.maxZ, -607.5, 0.17);
  lay(look.asphalt, SERVICE_ROAD.minX, SERVICE_ROAD.maxX, SERVICE_ROAD.minZ, SERVICE_ROAD.maxZ, 0.171);
  for (const r of AIRSIDE_ROADS) lay(look.asphalt, r.minX, r.maxX, r.minZ, r.maxZ, 0.171);
  lay(look.taxiway, TAXIWAY.minX, TAXIWAY.maxX, TAXIWAY.minZ, TAXIWAY.maxZ, 0.171);
  for (const c of CONNECTORS) {
    parts.flat(look.taxiway, c.minX, c.maxX, c.minZ, c.maxZ, 0.173);
    // Fillets where the link meets the taxiway and the runway.
    for (const [x, side] of [[c.minX, -1], [c.maxX, 1]] as const) {
      if (x + side * 14 < TAXIWAY.minX || x + side * 14 > TAXIWAY.maxX) continue;
      parts.quad(look.taxiway, [x, 0.173, c.maxZ], side < 0 ? [x, 0.173, c.maxZ - 14] : [x + 14, 0.173, c.maxZ], side < 0 ? [x - 14, 0.173, c.maxZ] : [x, 0.173, c.maxZ - 14], [x, 0.173, c.maxZ]);
    }
  }
  lay(look.runway, RUNWAY.minX, RUNWAY.maxX, RUNWAY.minZ, RUNWAY.maxZ, 0.181);
  // Paved shoulders, and the blast pads short of each threshold.
  for (const z of [RUNWAY.minZ - 5, RUNWAY.maxZ]) lay(look.asphalt, RUNWAY.minX, RUNWAY.maxX, z, z + 5, 0.172);
  for (const x of [RUNWAY.minX - 40, RUNWAY.maxX]) parts.flat(look.asphalt, x, x + 40, RUNWAY.minZ, RUNWAY.maxZ, 0.172);
  // A concrete walk under the canopy on the road side, stopping short of the turning area.
  lay(look.slab, TERMINAL.minX - 10, 43.8, TERMINAL.maxZ, -596.45, 0.17);
  lay(look.slab, 63.7, TERMINAL.maxX + 10, TERMINAL.maxZ, -579.2, 0.17);
  parts.flat(look.slab, 43.8, 63.7, TERMINAL.maxZ, -599.1, 0.17);
  lay(look.slab, TERMINAL.minX - 10, -42.5, -596.45, -579.2, 0.17);
  parts.flat(look.slab, -27.1, 43.8, -585.95, -578, 0.17);
  parts.build(to, 'Paving_');
}

/** Two white edges and a dashed middle, along x. */
function serviceRoad(s: Surfaces, parts: Parts) {
  const { minX, maxX, minZ, maxZ } = SERVICE_ROAD;
  const { mark, black } = s.look;
  for (const z of [minZ + 0.2, maxZ - 0.2]) parts.line(mark, minX, z, maxX, z, 0.15, 0.172);
  for (let x = minX + 2; x < maxX - 3; x += 6) parts.line(mark, x, (minZ + maxZ) / 2, x + 3, (minZ + maxZ) / 2, 0.12, 0.172);
  // Zebra crossings from each gate door.
  for (const stand of STANDS) {
    for (let i = 0; i < 7; i++) {
      const z = minZ + 0.55 + i * 0.9;
      parts.line(mark, stand + 2.8, z, stand + 5.8, z, 0.45, 0.173);
    }
  }
  s.write(parts, 'SLOW 20', [-90, 0.174, (minZ + maxZ) / 2 + 1.6], [1, 0, 0], [0, 0, -1], 1.9);
  s.write(parts, 'SLOW 20', [185, 0.174, (minZ + maxZ) / 2 - 1.6], [-1, 0, 0], [0, 0, 1], 1.9);
  // Drain along the glass.
  parts.line(black, minX, TERMINAL.minZ - 0.55, maxX, TERMINAL.minZ - 0.55, 0.28, 0.172);
}

/** A stand for one of the aircraft players may board, marked out round its own wings. */
function fitted(s: Surfaces, parts: Parts, x: number, letter: string) {
  const { yellow, red, mark, rubber } = s.look;
  const craft = FLEET.find((f) => f.home.x === x)!;
  const y = 0.173;
  const [half, nose, tail] = [craft.span / 2 + 2.6, craft.home.z + craft.length / 2, craft.home.z - craft.length / 2 - 2.5];
  const bend = Math.min(26, craft.length * 0.5);
  const curve: [number, number][] = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 10) * (Math.PI / 2);
    return [x - bend + Math.sin(a) * bend, LANE + bend - Math.cos(a) * bend];
  });
  // Where the nose wheel stops is well behind the nose.
  const stop = nose - craft.length * 0.14;
  for (const [look, width, lift] of [[rubber, 0.8, 0], [yellow, 0.32, 0.001]] as const) {
    parts.path(look, [...curve, [x, stop]], width, y + lift);
    parts.line(look, x - 4, stop, x + 4, stop, width * 1.1, y + lift);
  }
  for (const dz of [-3, -6, -9]) parts.line(yellow, x - 1.8, stop + dz, x + 1.8, stop + dz, 0.25, y + 0.001);
  const front = Math.min(nose + 4, x > 226 ? -684 : -674);
  const [mid, body] = [craft.home.z, craft.length * 0.13 + 2];
  const swept: [number, number][] = [[x - body, front], [x - half, mid + craft.length * 0.1], [x - half, mid - craft.length * 0.24], [x - body - 4, tail], [x + body + 4, tail],
    [x + half, mid - craft.length * 0.24], [x + half, mid + craft.length * 0.1], [x + body, front], [x - body, front]];
  parts.path(red, swept, 0.3, y);
  parts.path(mark, swept.map(([px, pz]) => [x + (px - x) * 1.018, mid + (pz - mid) * 1.018]), 0.12, y);
  if (STANDS.includes(x)) {
    const { drive } = bridgeAt(x);
    const [hx0, hx1, hz0, hz1] = [drive.x - 2.1, drive.x + 1.4, drive.z - 3.4, drive.z + 3.4];
    parts.path(red, [[hx0, hz0], [hx1, hz0], [hx1, hz1], [hx0, hz1], [hx0, hz0]], 0.2, y + 0.001);
    for (let z = hz0; z < hz1 - 1.2; z += 1.35) parts.line(red, hx0, z, hx1, z + 1.7, 0.2, y + 0.001);
  }
  // Where the steps are driven up.
  const door = craft.home.z + craft.door.z;
  parts.path(mark, [[x + craft.door.x + 1.2, door - 1.5], [x + craft.door.x + 8.4, door - 1.5], [x + craft.door.x + 8.4, door + 1.5], [x + craft.door.x + 1.2, door + 1.5]], 0.14, y);
  s.write(parts, letter, [x - body - 3.4, 0.175, tail + 9], [-1, 0, 0], [0, 0, 1], 5.4, 0xf0b818);
  s.write(parts, letter, [x - 9.5, 0.175, front - 3.5], [-1, 0, 0], [0, 0, 1], 3, 0xf0b818);
  for (const dx of [-0.3, 0.3]) parts.line({ material: s.shadow }, x + dx, tail, x + dx, stop, 0.34, 0.1715);
}

function stand(s: Surfaces, parts: Parts, x: number, letter: string) {
  const { yellow, red, mark, rubber } = s.look;
  const y = 0.173;
  const nose = STAND_Z + 12;
  // Lead-in line, curving off the taxiway, on a dark ground so it reads on pale concrete.
  const curve: [number, number][] = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * (Math.PI / 2);
    return [x - 16 + Math.sin(a) * 16, LANE + 16 - Math.cos(a) * 16];
  });
  for (const [look, width, lift] of [[rubber, 0.75, 0], [yellow, 0.3, 0.001]] as const) {
    parts.path(look, [...curve, [x, nose]], width, y + lift);
    parts.line(look, x - 3.5, nose, x + 3.5, nose, width * 1.1, y + lift);
  }
  for (const dz of [-3, -6]) parts.line(yellow, x - 1.6, nose + dz, x + 1.6, nose + dz, 0.25, y + 0.001);
  // Red line round the aircraft, with a white one outside it.
  const [l, r, back, front] = [x - 18.4, x + 18.4, STAND_Z - 21, -673.4];
  const swept: [number, number][] = [[x - 7, front], [l, STAND_Z + 7], [l, STAND_Z - 8], [x - 9, back], [x + 9, back], [r, STAND_Z - 8], [r, STAND_Z + 7], [x + 7, front], [x - 7, front]];
  parts.path(red, swept, 0.28, y);
  parts.path(mark, swept.map(([px, pz]) => [x + (px - x) * 1.025, STAND_Z + 1 + (pz - STAND_Z - 1) * 1.025]), 0.12, y);
  // Hatching under the bridge's wheels, where nothing may stop.
  const { drive } = bridgeAt(x);
  const [hx0, hx1, hz0, hz1] = [drive.x - 2.1, drive.x + 1.9, drive.z - 3.4, drive.z + 3.4];
  parts.path(red, [[hx0, hz0], [hx1, hz0], [hx1, hz1], [hx0, hz1], [hx0, hz0]], 0.2, y + 0.001);
  for (let z = hz0; z < hz1 - 1.2; z += 1.35) parts.line(red, hx0, z, hx1, z + 1.7, 0.2, y + 0.001);
  // Bays for the ground crew's vehicles.
  for (const side of [-1, 1]) {
    const [a, b] = [x + side * 13.4, x + side * 17.2];
    parts.path(mark, [[a, STAND_Z + 13], [b, STAND_Z + 13], [b, STAND_Z + 21.6], [a, STAND_Z + 21.6], [a, STAND_Z + 13]], 0.14, y);
  }
  s.write(parts, letter, [x - 5.4, 0.175, STAND_Z - 13], [-1, 0, 0], [0, 0, 1], 4.6, 0xf0b818);
  s.write(parts, letter, [x - 6, 0.175, -675.6], [-1, 0, 0], [0, 0, 1], 2.6, 0xf0b818);
  // Tyre marks and drips where every aircraft stops.
  for (const [dx, to] of [[-2.9, 1], [-2.3, 1], [2.3, 1], [2.9, 1], [-0.25, 12], [0.25, 12]] as const) {
    parts.line({ material: s.shadow }, x + dx, STAND_Z - 26, x + dx, STAND_Z + to, 0.34, 0.1715);
  }
}

export function markings(s: Surfaces, to: Group) {
  const { mark, yellow, red, black, rubber } = s.look;
  const parts = new Parts();
  serviceRoad(s, parts);
  STANDS.forEach((x, i) => (i < 3 ? stand : fitted)(s, parts, x, 'ABCDEF'[i]!));
  fitted(s, parts, REMOTE.g, 'G');
  fitted(s, parts, REMOTE.h, 'H');
  for (const r of AIRSIDE_ROADS) {
    for (const z of [r.minZ + 0.2, r.maxZ - 0.2]) parts.line(mark, r.minX, z, r.maxX, z, 0.15, 0.172);
    for (let x = r.minX + 2; x < r.maxX - 3; x += 6) parts.line(mark, x, (r.minZ + r.maxZ) / 2, x + 3, (r.minZ + r.maxZ) / 2, 0.12, 0.172);
  }
  // Taxiway: centre line with its dark edging, double edge lines, and the links to the runway.
  const { minX, maxX, minZ, maxZ } = TAXIWAY;
  parts.line(rubber, minX + 2, LANE, maxX - 2, LANE, 0.8, 0.174);
  parts.line(yellow, minX + 2, LANE, maxX - 2, LANE, 0.32, 0.175);
  for (const dz of [0.7, 1.15]) {
    parts.line(yellow, minX, minZ + dz, maxX, minZ + dz, 0.16, 0.174);
    for (const [x0, x1] of [[minX, APRON.minX], [APRON.maxX, maxX]] as const) parts.line(yellow, x0, maxZ - dz, x1, maxZ - dz, 0.16, 0.174);
  }
  for (const c of CONNECTORS) {
    const x = (c.minX + c.maxX) / 2;
    parts.line(yellow, x, MID, x, LANE, 0.32, 0.184);
    for (const dx of [-7.6, 7.6]) parts.line(yellow, x + dx, c.minZ + 6, x + dx, c.maxZ, 0.16, 0.176);
    // Hold short: two solid lines on the taxiway side, two broken ones towards the runway.
    for (const dz of [0, 0.6]) parts.line(yellow, c.minX + 0.6, c.maxZ - 14 - dz, c.maxX - 0.6, c.maxZ - 14 - dz, 0.3, 0.177);
    for (const dz of [1.2, 1.8]) for (let at = c.minX + 0.8; at < c.maxX - 1; at += 1.8) parts.line(yellow, at, c.maxZ - 14 - dz, at + 0.9, c.maxZ - 14 - dz, 0.3, 0.177);
    parts.flat(red, x - 5.2, x + 5.2, c.maxZ - 11.6, c.maxZ - 8.6, 0.177);
    s.write(parts, '09-27', [x, 0.178, c.maxZ - 10.1], [1, 0, 0], [0, 0, -1], 2.5);
  }
  // Runway: edges, centre line, thresholds, aiming points and touchdown bars, then the rubber.
  const y = 0.183;
  for (const z of [RUNWAY.minZ + 1.4, RUNWAY.maxZ - 1.4]) parts.line(mark, RUNWAY.minX + 1, z, RUNWAY.maxX - 1, z, 0.9, y);
  for (let x = RUNWAY.minX + 78; x < RUNWAY.maxX - 100; x += 44) parts.line(mark, x, MID, x + 28, MID, 0.9, y);
  for (const [end, dir, number] of [[RUNWAY.minX, 1, '09'], [RUNWAY.maxX, -1, '27']] as const) {
    const x = (d: number) => end + dir * d;
    parts.line(mark, x(2.4), RUNWAY.minZ + 1, x(2.4), RUNWAY.maxZ - 1, 1.8, y);
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
      const z = MID + side * (2.7 + i * 3.4);
      parts.line(mark, x(8), z, x(38), z, 1.75, y);
    }
    s.write(parts, number, [x(55), y + 0.001, MID], [0, 0, dir], [dir, 0, 0], 17, 0xf2f0e8, 1.15);
    for (const side of [-1, 1]) {
      parts.line(mark, x(210), MID + side * 8.4, x(255), MID + side * 8.4, 6, y);
      for (let bar = 0; bar < 3; bar++) parts.line(mark, x(130), MID + side * (7 + bar * 3), x(152), MID + side * (7 + bar * 3), 1.8, y);
      for (let bar = 0; bar < 2; bar++) parts.line(mark, x(320), MID + side * (7 + bar * 3), x(342), MID + side * (7 + bar * 3), 1.8, y);
    }
    const next = random(end * 3 + 5003);
    for (let i = 0; i < 46; i++) {
      const [from, z, length] = [120 + next() * 230, MID + (next() < 0.5 ? -1 : 1) * (1.6 + next() * 2.8), 26 + next() * 70];
      parts.line({ material: s.shadow }, x(from), z, x(from + length), z, 0.9 + next(), 0.182);
    }
    // Yellow chevrons on the blast pad: not for landing on.
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) parts.line(yellow, x(-6 - i * 11), MID, x(-17 - i * 11), MID + side * 20, 0.9, 0.176);
  }
  // The crew station's box.
  parts.path(red, [[CREW_BASE.x - 6, CREW_BASE.z - 8], [CREW_BASE.x + 14, CREW_BASE.z - 8], [CREW_BASE.x + 14, CREW_BASE.z + 8], [CREW_BASE.x - 6, CREW_BASE.z + 8], [CREW_BASE.x - 6, CREW_BASE.z - 8]], 0.3, 0.173);
  s.write(parts, 'FIRE', [CREW_BASE.x + 4, 0.175, CREW_BASE.z - 5.4], [-1, 0, 0], [0, 0, 1], 3, 0xf2f0e8);
  // Lead-in lines to the hangars.
  HANGARS.forEach((at) => {
    const x = at + 20;
    parts.path(yellow, [[x, LANE], [x, -612]], 0.3, 0.174);
  });
  // Black and yellow feet round the columns that vehicles pass.
  for (const x of AIRSIDE_COLUMNS.xs) {
    for (let i = 0; i < 8; i++) parts.line(i % 2 ? yellow : black, x - 1.2 + i * 0.3, AIRSIDE_COLUMNS.z - 0.95, x - 0.9 + i * 0.3, AIRSIDE_COLUMNS.z - 0.95, 0.3, 0.173);
  }
  parts.build(to, 'Markings_');
}
