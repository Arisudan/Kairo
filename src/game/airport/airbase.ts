/**
 * The two places the airport keeps apart: the fenced hangars of the air wing to the west, and the
 * helicopters' hangar and pad to the east. Each is built when someone comes near and drawn only
 * from within sight of it. The doors are leaves that run aside, one behind another.
 */
import { Group } from 'three';
import { AIR_WING, bayFittings, HANGAR, hangarFittings, HELIPORT, ISLAND_PAD } from '../../data/airportFleet.ts';
import { TAXIWAY } from '../../data/airportPlan.ts';
import type { Door } from '../vehicles/Fleet.ts';
import { Parts, type Look, type P3 } from './build.ts';
import type { Surfaces } from './surfaces.ts';

const G = 0.17;
const BUILD_WITHIN = 420;
const DRAW_WITHIN = 760;
const DETAIL_WITHIN = 150;
const LEAVES = 3;
const BLUE = 0x2356a8;
const YELLOW = 0xe9b010;
const BLACK = 0x1b1d1f;
const RED = 0xb5281f;

type Fitting = ReturnType<typeof hangarFittings>[number];

/** Workbenches, tool cabinets, a maintenance platform and what is wheeled up to an aircraft. */
function fitting(s: Surfaces, parts: Parts, f: Fitting) {
  const { look } = s;
  const c = (color: number): Look => ({ material: s.paint, color });
  const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } = f;
  switch (f.kind) {
    case 'bench': {
      parts.box(look.wood, x0, x1, 0.95, 1.05, z0, z1);
      parts.box(look.steel, x0 + 0.1, x1 - 0.1, 0.4, 0.46, z0 + 0.15, z1);
      for (let x = x0 + 0.1; x < x1; x += (x1 - x0 - 0.2) / 3) parts.box(look.frame, x - 0.05, x + 0.05, G, 0.95, z0 + 0.1, z0 + 0.2);
      parts.box(look.dark, x0 + 0.6, x0 + 1.1, 1.05, 1.36, z0 + 0.5, z0 + 0.9);
      parts.box(c(RED), x0 + 2.2, x0 + 2.9, 1.05, 1.32, z0 + 0.4, z0 + 0.8);
      parts.box(look.steel, x1 - 1.6, x1 - 1.2, 1.05, 1.5, z0 + 0.5, z0 + 0.8);
      // A board of tools on the wall above.
      parts.box(look.pale, x0 + 0.3, x1 - 0.3, 1.6, 2.7, z1 + 0.05, z1 + 0.12);
      for (let i = 0; i < 9; i++) parts.box(i % 3 ? look.steel : c(YELLOW), x0 + 0.6 + i * 0.6, x0 + 0.72 + i * 0.6, 1.8 + (i % 2) * 0.1, 2.4 + (i % 3) * 0.08, z1 - 0.02, z1 + 0.05);
      break;
    }
    case 'cabinet': {
      const n = Math.round((x1 - x0) / 1.1);
      for (let i = 0; i < n; i++) {
        const a = x0 + ((x1 - x0) * i) / n;
        const tall = i % 2 ? 1.15 : 1.9;
        parts.box(c(i % 2 ? RED : BLUE), a + 0.03, a + (x1 - x0) / n - 0.03, G, tall, z0, z1);
        for (let y = 0.4; y < tall - 0.1; y += 0.26) parts.box(look.pale, a + 0.15, a + (x1 - x0) / n - 0.15, y, y + 0.03, z0 - 0.03, z0);
      }
      break;
    }
    case 'platform': {
      const top = f.high;
      parts.box(look.steel, x0, x1, top - 0.1, top, z0, z1 - 1.6);
      for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 1.66]) parts.box(c(YELLOW), x - 0.05, x + 0.05, G + 0.12, top + 1.05, z - 0.05, z + 0.05);
      for (const y of [top + 0.55, top + 1.02]) {
        parts.box(c(YELLOW), x0, x0 + 0.05, y, y + 0.05, z0, z1 - 1.6);
        parts.box(c(YELLOW), x0, x1, y, y + 0.05, z0, z0 + 0.05);
      }
      const steps = Math.round(top / 0.26);
      for (let i = 1; i < steps; i++) parts.box(look.steel, x0 + 0.2, x0 + 1.3, (top * i) / steps - 0.04, (top * i) / steps, z1 - (1.6 * i) / steps - 0.12, z1 - (1.6 * i) / steps + 0.14);
      for (const x of [x0 + 0.16, x0 + 1.34]) parts.strut(c(YELLOW), [x, top, z1 - 1.6], [x, G + 0.1, z1], 0.06, 0.2);
      for (const x of [x0 + 0.2, x1 - 0.2]) for (const z of [z0 + 0.2, z1 - 1.8]) parts.wheel(look.dark, x, G + 0.12, z, 0.12, 0.08, 8);
      break;
    }
    case 'cart': {
      parts.box(c(YELLOW), x0 + 0.1, x1 - 0.1, 0.5, 1.3, z0 + 0.3, z1 - 0.3);
      parts.box(look.dark, x0 + 0.08, x0 + 0.1, 0.7, 1.1, z0 + 0.6, z1 - 0.6);
      parts.box(look.steel, x0 + 0.1, x1 - 0.1, 1.3, 1.36, z0 + 0.3, z1 - 0.3);
      for (const x of [x0 + 0.2, x1 - 0.2]) for (const z of [z0 + 0.7, z1 - 0.7]) parts.wheel(look.dark, x, G + 0.22, z, 0.22, 0.14, 10);
      break;
    }
    case 'cylinders': {
      for (let i = 0; i < 4; i++) parts.lathe(c(i % 2 ? 0x2b8a4a : 0x8d9296), x0 + 0.35 + (i % 2) * 0.7, z0 + 0.4 + (i >> 1) * 0.8, [[0.22, G], [0.22, 1.4], [0.08, 1.6], [0.08, 1.7], [0.001, 1.7]], 10);
      parts.box(c(YELLOW), x0, x1, 0.9, 0.96, z0, z0 + 0.05);
      break;
    }
  }
}

/** Yellow and black warning tape along the ground. */
function tape(s: Surfaces, parts: Parts, x0: number, x1: number, z: number, y: number) {
  const { yellow, black } = s.look;
  for (let x = x0, i = 0; x < x1 - 0.01; x += 0.8, i++) parts.line(i % 2 ? yellow : black, x, z, Math.min(x1, x + 0.8), z, 0.35, y);
}

/** A steel hall with a shallow pitched roof, its frames showing inside, open along the north. */
function hall(s: Surfaces, shell: Parts, x0: number, x1: number, z0: number, z1: number, eave: number, openings: [number, number][]) {
  const { look } = s;
  const rise = 2.6;
  const mid = (z0 + z1) / 2;
  const pitch = (z: number) => eave + rise * (1 - Math.abs(z - mid) / ((z1 - z0) / 2));
  for (const x of [x0, x1 - 0.3]) {
    shell.box(look.pale, x, x + 0.3, G, eave, z0, z1);
    // The gable: two triangles, seen from both sides.
    for (const [a, b] of [[z0, mid], [mid, z1]] as const) for (const [at, turn] of [[x, false], [x + 0.3, true]] as const) {
      const p: P3[] = [[at, eave, a], [at, eave, b], [at, pitch(b), b], [at, pitch(a), a]];
      if (turn) p.reverse();
      shell.quad(look.pale, p[0]!, p[1]!, p[2]!, p[3]!);
    }
    // A blue band round the outside.
    shell.box({ material: s.paint, color: BLUE }, x - 0.03, x + 0.33, eave - 1.5, eave - 0.9, z0 - 0.02, z1 + 0.02);
  }
  shell.box(look.pale, x0, x1, G, eave, z1 - 0.3, z1);
  shell.box({ material: s.paint, color: BLUE }, x0, x1, eave - 1.5, eave - 0.9, z1 - 0.02, z1 + 0.03);
  // Daylight along the back wall, above the benches.
  shell.box(look.skylight, x0 + 1, x1 - 1, eave - 3.2, eave - 1.9, z1 - 0.34, z1 + 0.02);
  for (const [a, b] of [[z0 - 1.6, mid], [mid, z1 + 0.6]] as const) {
    const [ya, yb] = [pitch(Math.max(z0, a)) - (a < z0 ? 0.28 : 0), pitch(Math.min(z1, b)) - (b > z1 ? 0.1 : 0)];
    shell.quad(look.roof, [x0 - 0.6, ya + 0.25, a], [x0 - 0.6, yb + 0.25, b], [x1 + 0.6, yb + 0.25, b], [x1 + 0.6, ya + 0.25, a]);
    shell.quad(look.pale, [x0 - 0.6, ya + 0.02, a], [x1 + 0.6, ya + 0.02, a], [x1 + 0.6, yb + 0.02, b], [x0 - 0.6, yb + 0.02, b]);
  }
  shell.box(look.white, x0 - 0.6, x1 + 0.6, eave - 0.35, eave + 0.05, z0 - 1.7, z0 - 1.5);
  // Portal frames.
  const n = Math.round((x1 - x0) / 7);
  for (let i = 0; i <= n; i++) {
    const x = Math.min(x1 - 0.55, Math.max(x0 + 0.55, x0 + ((x1 - x0) * i) / n));
    shell.box(look.frame, x - 0.14, x + 0.14, G, eave, z1 - 0.75, z1 - 0.3);
    shell.strut(look.frame, [x, eave - 0.25, z0 + 0.3], [x, eave + rise - 0.3, mid], 0.22, 0.45);
    shell.strut(look.frame, [x, eave + rise - 0.3, mid], [x, eave - 0.25, z1 - 0.3], 0.22, 0.45);
    shell.strut(look.steel, [x, eave - 0.3, z0 + 0.4], [x, eave - 0.3, z1 - 0.4], 0.1, 0.1);
  }
  // The front: solid between the openings, and a deep header with the door track over them.
  let from = x0;
  for (const [a, b] of [...openings, [x1, x1]] as [number, number][]) {
    if (a - from > 0.3) shell.box(look.white, from, a, G, eave, z0 - 0.02, z0 + 0.35);
    from = b;
  }
  shell.box(look.white, x0, x1, eave - 0.6, eave + 0.5, z0 - 0.05, z0 + 0.4);
  shell.box(look.steel, x0 + 0.2, x1 - 0.2, eave - 0.75, eave - 0.55, z0 - 1.1, z0 + 0.1);
}

function lamps(s: Surfaces, parts: Parts, x0: number, x1: number, z0: number, z1: number, y: number) {
  for (let z = z0; z <= z1; z += 8) for (let x = x0; x <= x1; x += 8) {
    parts.box(s.look.dark, x - 1.1, x + 1.1, y + 0.06, y + 0.16, z - 0.22, z + 0.22);
    parts.box(s.look.lamp, x - 1, x + 1, y, y + 0.06, z - 0.16, z + 0.16);
  }
}

function sign(s: Surfaces, parts: Parts, word: string, x: number, y: number, z: number, wide: number, ground: number, ink: number, height = 0.42) {
  parts.box({ material: s.paint, color: ground }, x - wide / 2, x + wide / 2, y - height * 0.8, y + height * 0.8, z - 0.06, z);
  s.write(parts, word, [x, y, z - 0.09], [-1, 0, 0], [0, 1, 0], height, ink);
}

function wing(s: Surfaces, to: Group, detail: Group) {
  const { look } = s;
  const { apron, link, hangars, land, gate, guard } = AIR_WING;
  const { width, minZ, maxZ, eave, door } = HANGAR;
  const flat = new Parts();
  const n = 3;
  for (let i = 0; i < n; i++) flat.flat(look.slab, apron.minX + ((apron.maxX - apron.minX) * i) / n, apron.minX + ((apron.maxX - apron.minX) * (i + 1)) / n, apron.minZ, apron.maxZ, 0.17);
  flat.flat(look.taxiway, link.minX, link.maxX, TAXIWAY.maxZ, link.maxZ, 0.172);
  flat.flat(look.slab, hangars[0]! - width / 2, hangars.at(-1)! + width / 2, apron.maxZ, minZ + 0.1, 0.17);
  // Painted floors, light enough to see by.
  for (const x of hangars) flat.flat({ material: s.matt, color: 0xcfcfcb }, x - width / 2 + 0.2, x + width / 2 - 0.2, minZ, maxZ - 0.2, 0.172);
  const lane = apron.minZ + 26;
  const out = (link.minX + link.maxX) / 2;
  flat.path(look.yellow, [[out, TAXIWAY.maxZ - 12], [out, lane]], 0.3, 0.175);
  flat.path(look.yellow, [[hangars[0]!, lane], [hangars.at(-1)!, lane]], 0.3, 0.175);
  for (const dz of [0, 0.7]) flat.line(look.yellow, link.minX + 0.6, link.minZ + 14 + dz, link.maxX - 0.6, link.minZ + 14 + dz, 0.3, 0.176);
  s.write(flat, 'STOP', [out + 6, 0.177, link.minZ + 18], [-1, 0, 0], [0, 0, 1], 3, 0xf2f0e8);
  flat.path(look.red, [[apron.minX + 1, apron.minZ + 1], [link.minX - 1, apron.minZ + 1]], 0.3, 0.174);
  flat.path(look.red, [[link.maxX + 1, apron.minZ + 1], [apron.maxX - 1, apron.minZ + 1]], 0.3, 0.174);
  for (const x of [apron.minX + 40, apron.maxX - 40]) s.write(flat, 'RESTRICTED AREA', [x, 0.176, apron.minZ + 3.4], [-1, 0, 0], [0, 0, 1], 2.4, 0xc23a2c);
  // The way for people, along the front of the hangars from the gate.
  for (const dz of [-14.5, -11.5]) flat.line(look.mark, hangars[0]! - 14, minZ + dz, gate.x, minZ + dz, 0.14, 0.174);
  hangars.forEach((x, i) => {
    flat.path(look.yellow, [[x, lane], [x, minZ + 24]], 0.3, 0.177);
    flat.line(look.yellow, x - 2.5, minZ + 24, x + 2.5, minZ + 24, 0.3, 0.177);
    // The outline to keep out of while it moves, and a walkway each side.
    flat.path(look.red, [[x - 9.4, minZ + 3], [x + 9.4, minZ + 3], [x + 9.4, maxZ - 5], [x - 9.4, maxZ - 5], [x - 9.4, minZ + 3]], 0.18, 0.177);
    for (const side of [-1, 1]) flat.line(look.mark, x + side * 10.6, minZ + 1, x + side * 10.6, maxZ - 4, 0.12, 0.177);
    tape(s, flat, x - door / 2, x + door / 2, minZ + 0.7, 0.178);
    s.write(flat, `HANGAR ${i + 1}`, [x, 0.178, minZ - 7], [-1, 0, 0], [0, 0, 1], 2.2, 0xf0b818);
  });
  flat.build(to, 'WingGround_');

  const shell = new Parts();
  hangars.forEach((x, i) => {
    hall(s, shell, x - width / 2, x + width / 2, minZ, maxZ, eave, [[x - door / 2, x + door / 2]]);
    s.write(shell, `HANGAR ${i + 1}`, [x, eave - 0.02, minZ - 1.74], [-1, 0, 0], [0, 1, 0], 0.9, 0x1d2c4a);
  });
  shell.build(to, 'WingHangar_');

  const kit = new Parts();
  hangars.forEach((x, i) => {
    for (const f of hangarFittings(x)) fitting(s, kit, f);
    lamps(s, kit, x - 12, x + 12, minZ + 5, maxZ - 5, eave - 0.55);
    sign(s, kit, 'RESTRICTED AREA', x - door / 2 - 2.2, 2.3, minZ - 0.03, 3.4, RED, 0xffffff, 0.34);
    sign(s, kit, 'STAFF ONLY', x + door / 2 + 2.2, 2.3, minZ - 0.03, 2.6, 0xf2f0e8, 0x1d2c4a, 0.34);
    s.write(kit, `HANGAR ${i + 1}`, [x + 3.6, 4.3, maxZ - 0.36], [-1, 0, 0], [0, 1, 0], 0.9, 0x1d2c4a);
    // Fire extinguishers by the door posts.
    for (const side of [-1, 1]) kit.lathe({ material: s.paint, color: RED }, x + side * (door / 2 + 0.7), minZ + 0.8, [[0.13, 0.7], [0.13, 1.2], [0.05, 1.3], [0.001, 1.32]], 8);
  });
  // The fence, its gate and the guard post.
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    for (let at = 0; at <= l + 0.01; at += 4) {
      const [x, z] = [x0 + ((x1 - x0) * at) / l, z0 + ((z1 - z0) * at) / l];
      kit.box(look.frame, x - 0.05, x + 0.05, G, 2.4, z - 0.05, z + 0.05);
    }
    for (const y of [0.4, 1.0, 1.6, 2.2]) kit.strut(look.pale, [x0, y, z0], [x1, y, z1], 0.03, 0.05);
  };
  run(gate.x, gate.maxZ, gate.x, land.maxZ);
  run(gate.x, land.minZ, gate.x, gate.minZ);
  run(land.minX, land.minZ, land.minX, land.maxZ);
  run(land.minX, land.maxZ, gate.x, land.maxZ);
  for (const z of [gate.minZ, gate.maxZ]) kit.box({ material: s.paint, color: YELLOW }, gate.x - 0.25, gate.x + 0.25, G, 1.3, z - 0.25, z + 0.25);
  // The barrier, raised.
  kit.strut({ material: s.paint, color: RED }, [gate.x, 1.1, gate.maxZ - 0.2], [gate.x, 7.4, gate.maxZ - 4.4], 0.12, 0.16);
  const { x, z } = guard;
  kit.box(look.white, x - 1.8, x + 1.8, G, 1.1, z - 1.6, z + 1.6);
  kit.box(look.skylight, x - 1.75, x + 1.75, 1.1, 2.4, z - 1.55, z + 1.55);
  for (const dx of [-1.8, 1.7]) for (const dz of [-1.6, 1.5]) kit.box(look.white, x + dx, x + dx + 0.1, 1.1, 2.4, z + dz, z + dz + 0.1);
  kit.box({ material: s.paint, color: BLUE }, x - 2.2, x + 2.2, 2.4, 2.7, z - 2, z + 2);
  sign(s, kit, 'SIGN IN', x, 2.55, z - 2.02, 1.8, BLUE, 0xffffff, 0.2);
  kit.box(look.frame, gate.x + 4.9, gate.x + 5.1, G, 3.9, gate.maxZ + 1.4, gate.maxZ + 1.6);
  for (const [dir, at] of [[1, gate.x + 5.2], [-1, gate.x + 4.8]] as const) {
    kit.box({ material: s.paint, color: BLUE }, Math.min(at, at + dir * 0.02), Math.max(at, at + dir * 0.02), 2.4, 3.9, gate.maxZ + 0.1, gate.maxZ + 5.5);
    s.write(kit, 'AIR WING', [at + dir * 0.05, 3.45, gate.maxZ + 2.8], [0, 0, -dir], [0, 1, 0], 0.7, 0xffffff);
    s.write(kit, 'RESTRICTED AREA', [at + dir * 0.05, 2.75, gate.maxZ + 2.8], [0, 0, -dir], [0, 1, 0], 0.42, 0xffd23e);
  }
  for (const mx of [-690, -593, -501, -448]) {
    kit.lathe(look.pale, mx, minZ - 1.8, [[0.4, G], [0.4, 0.9], [0.2, 1], [0.12, 13]], 8);
    kit.box(look.dark, mx - 1.2, mx + 1.2, 13, 13.4, minZ - 2.2, minZ - 1.5);
    kit.quad(look.lamp, [mx - 1.1, 12.99, minZ - 2.1], [mx + 1.1, 12.99, minZ - 2.1], [mx + 1.1, 12.99, minZ - 1.6], [mx - 1.1, 12.99, minZ - 1.6]);
  }
  kit.build(detail, 'WingFittings_');
}

function pad(s: Surfaces, parts: Parts, x: number, z: number, r: number, y = 0.175) {
  const { look } = s;
  const ring = (radius: number, width: number, mark: Look) => {
    const at = Array.from({ length: 41 }, (_, i): [number, number] => [x + Math.cos((i / 40) * Math.PI * 2) * radius, z + Math.sin((i / 40) * Math.PI * 2) * radius]);
    parts.path(mark, at, width, y);
  };
  ring(r, 0.5, look.yellow);
  ring(r * 0.62, 0.3, look.mark);
  for (const dx of [-1.7, 1.7]) parts.line(look.mark, x + dx, z - 2.6, x + dx, z + 2.6, 0.75, y);
  parts.line(look.mark, x - 1.7, z, x + 1.7, z, 0.75, y);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    parts.lathe(look.lamp, x + Math.cos(a) * (r + 0.9), z + Math.sin(a) * (r + 0.9), [[0.14, G], [0.12, 0.3], [0.001, 0.32]], 6);
  }
}

function heliport(s: Surfaces, to: Group, detail: Group) {
  const { look } = s;
  const { apron, bays, building: b, pad: p } = HELIPORT;
  const flat = new Parts();
  const mid = (apron.minX + apron.maxX) / 2;
  for (const [x0, x1] of [[apron.minX, mid], [mid, apron.maxX]] as const) flat.flat(look.slab, x0, x1, apron.minZ, apron.maxZ, 0.17);
  flat.flat({ material: s.matt, color: 0xcfcfcb }, b.minX + 0.3, b.maxX - 0.3, b.minZ, b.maxZ - 0.2, 0.172);
  pad(s, flat, p.x, p.z - 16, p.radius);
  for (const x of bays) {
    // A spot before each bay, with its rotor's circle, and the way in.
    const ring = Array.from({ length: 33 }, (_, i): [number, number] => [x + Math.cos((i / 32) * Math.PI * 2) * 9.6, -700 + Math.sin((i / 32) * Math.PI * 2) * 9.6]);
    flat.path(look.yellow, ring, 0.25, 0.175);
    flat.path(look.yellow, [[x, -700], [x, -650]], 0.25, 0.177);
    flat.line(look.yellow, x - 2, -650, x + 2, -650, 0.25, 0.177);
    const inside = Array.from({ length: 33 }, (_, i): [number, number] => [x + Math.cos((i / 32) * Math.PI * 2) * 9.2, -652 + Math.sin((i / 32) * Math.PI * 2) * 9.2]);
    flat.path(look.red, inside, 0.18, 0.177);
    tape(s, flat, x - b.door / 2, x + b.door / 2, b.minZ + 0.7, 0.178);
  }
  // The way for people round the outside.
  for (const dz of [-3, -5.6]) flat.line(look.mark, apron.minX, b.minZ + dz, b.maxX, b.minZ + dz, 0.14, 0.174);
  s.write(flat, 'HELIPORT', [p.x, 0.176, p.z - 30], [-1, 0, 0], [0, 0, 1], 3, 0xf2f0e8);
  flat.build(to, 'HeliGround_');

  const shell = new Parts();
  hall(s, shell, b.minX, b.maxX, b.minZ, b.maxZ, b.eave, bays.map((x): [number, number] => [x - b.door / 2, x + b.door / 2]));
  bays.forEach((x, i) => s.write(shell, `BAY ${i + 1}`, [x, b.eave - 0.02, b.minZ - 1.74], [-1, 0, 0], [0, 1, 0], 0.85, 0x1d2c4a));
  shell.build(to, 'HeliHangar_');

  const kit = new Parts();
  for (const x of bays) {
    for (const f of bayFittings(x)) fitting(s, kit, f);
    lamps(s, kit, x - 8, x + 8, b.minZ + 5, b.maxZ - 5, b.eave - 0.5);
  }
  // Low rails between the bays, short of the door, so that people can cross along the front.
  for (const x of [447, 477]) for (const y of [0.55, 1.05]) kit.box({ material: s.paint, color: YELLOW }, x - 0.04, x + 0.04, y, y + 0.06, b.minZ + 14, b.maxZ - 1);
  for (const x of [447, 477]) for (let z = b.minZ + 14; z < b.maxZ; z += 4) kit.box({ material: s.paint, color: YELLOW }, x - 0.05, x + 0.05, G, 1.1, z - 0.05, z + 0.05);
  s.write(kit, 'HELIPORT', [447, b.eave + 0.95, b.minZ - 1.5], [-1, 0, 0], [0, 1, 0], 1.3, 0xffffff);
  sign(s, kit, 'KEEP CLEAR', b.minX + 2.2, 2.3, b.minZ - 0.03, 2.8, RED, 0xffffff, 0.34);
  // A windsock, and lights over the apron.
  kit.post(look.frame, 520, -738, G, 5.6, 0.08, 8);
  for (let i = 0; i < 5; i++) kit.strut({ material: s.paint, color: i % 2 ? 0xf2f0e8 : 0xe0602a }, [520 + i * 0.6, 5.4 - i * 0.08, -738], [520.6 + i * 0.6, 5.32 - i * 0.08, -738], 0.7 - i * 0.08, 0.7 - i * 0.08);
  for (const mx of [406, 518]) {
    kit.lathe(look.pale, mx, -668, [[0.4, G], [0.4, 0.9], [0.2, 1], [0.12, 13]], 8);
    kit.box(look.dark, mx - 1.2, mx + 1.2, 13, 13.4, -668.4, -667.6);
    kit.quad(look.lamp, [mx - 1.1, 12.99, -668.3], [mx + 1.1, 12.99, -668.3], [mx + 1.1, 12.99, -667.7], [mx - 1.1, 12.99, -667.7]);
  }
  kit.build(detail, 'HeliFittings_');
}

/** The leaves of one opening, each a mesh that slides. */
function leaves(s: Surfaces, door: Door, odd: boolean) {
  const { look } = s;
  const wide = door.half / LEAVES;
  const group = new Group();
  group.name = `Door_${door.id}`;
  const found: { mesh: Group; shut: number; open: number }[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < LEAVES; i++) {
    const parts = new Parts();
    const z = -0.2 - i * 0.24 - (odd ? 0.12 : 0);
    parts.box(i % 2 ? look.white : look.pale, -wide / 2, wide / 2, G + 0.05, door.high, z - 0.1, z + 0.1);
    for (const x of [-wide / 2 + 0.1, 0, wide / 2 - 0.1]) parts.box(look.frame, x - 0.06, x + 0.06, G + 0.05, door.high, z - 0.13, z + 0.13);
    parts.box(look.skylight, -wide / 2 + 0.4, wide / 2 - 0.4, door.high * 0.66, door.high * 0.84, z - 0.12, z + 0.12);
    for (let k = 0; k < 6; k++) parts.box({ material: s.paint, color: k % 2 ? BLACK : YELLOW }, -wide / 2 + (wide * k) / 6, -wide / 2 + (wide * (k + 1)) / 6, 0.25, 0.6, z - 0.14, z + 0.14);
    const mesh = parts.build(new Group(), 'DoorLeaf_') as Group;
    group.add(mesh);
    found.push({ mesh, shut: side * wide * (i + 0.5), open: side * (door.half + wide / 2) });
  }
  group.position.set(door.x, 0, door.z);
  return { group, door, leaves: found };
}

type Site = { x: number; z: number; group: Group; detail: Group; build: ((s: Surfaces) => void)[]; doors: ReturnType<typeof leaves>[] };

export class AirBase {
  readonly group = new Group();
  private readonly sites: Site[];

  constructor(doors: readonly Door[]) {
    this.group.name = 'AirBase';
    const site = (name: string, x: number, z: number, draw: (s: Surfaces, to: Group, detail: Group) => void, own: Door[]): Site => {
      const made: Site = { x, z, group: new Group(), detail: new Group(), doors: [], build: [] };
      made.group.name = name;
      made.group.add(made.detail);
      made.group.visible = false;
      made.build = [(s) => draw(s, made.group, made.detail), (s) => {
        own.forEach((door, i) => made.doors.push(leaves(s, door, i % 2 === 1)));
        // The island pad has no doors, and `add()` with nothing logs an error.
        if (made.doors.length) made.group.add(...made.doors.map((d) => d.group));
      }];
      this.group.add(made.group);
      return made;
    };
    this.sites = [
      site('AirWing', -570, -660, wing, doors.filter((d) => d.id.startsWith('hangar'))),
      site('Heliport', 462, -670, heliport, doors.filter((d) => d.id.startsWith('bay'))),
      site('IslandPad', ISLAND_PAD.x, ISLAND_PAD.z, (s, to) => {
        const parts = new Parts();
        parts.flat(s.look.slab, ISLAND_PAD.x - 11, ISLAND_PAD.x + 11, ISLAND_PAD.z - 12, ISLAND_PAD.z + 11, 0.172);
        pad(s, parts, ISLAND_PAD.x, ISLAND_PAD.z, ISLAND_PAD.radius);
        parts.build(to, 'IslandPad_');
      }, []),
    ];
  }

  /** Builds everything at once, for tests. */
  finish(s: Surfaces) {
    for (const site of this.sites) {
      for (const step of site.build.splice(0)) step(s);
      site.group.visible = true;
    }
    return this;
  }

  /** `s` is null until the airport's materials have been made. */
  update(s: (() => Surfaces) | null, eye: { x: number; z: number }) {
    for (const site of this.sites) {
      const away = Math.hypot(eye.x - site.x, eye.z - site.z);
      if (site.build.length && s && away < BUILD_WITHIN) site.build.shift()!(s());
      site.group.visible = away < DRAW_WITHIN;
      site.detail.visible = away < DETAIL_WITHIN + 130;
      for (const { door, leaves: list } of site.doors) for (const leaf of list) {
        // The outer leaves are reached first and carried along.
        const t = door.open * door.open * (3 - 2 * door.open);
        (leaf.mesh as Group).position.x = leaf.shut + (leaf.open - leaf.shut) * t;
      }
    }
  }
}
