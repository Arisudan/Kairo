/** What stands about the airfield: the control tower, hangars, floodlights, fuel farm, signs and trees. */
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { APRON, CONNECTORS, HALL_TREES, HANGARS, KERB_TREES, LAWN_TREES, MASTS, RUNWAY, TAXIWAY, TERMINAL, TOWER } from '../../data/airportPlan.ts';
import { Parts, random, type P3 } from './build.ts';
import type { Surfaces } from './surfaces.ts';

const GROUND = 0.17;

/** A ribbed shaft that narrows, then opens out into the control room. */
export function tower(s: Surfaces, to: Group) {
  const { look } = s;
  const parts = new Parts();
  const { x, z } = TOWER;
  // The low building at its foot.
  parts.box(look.pale, x - 2.4, x + 2.4, GROUND, 4.6, z - 2.4, z + 2.4);
  parts.box(look.steel, x - 2.7, x + 2.7, 4.6, 4.95, z - 2.7, z + 2.7);
  parts.box(look.dark, x - 0.8, x + 0.8, GROUND, 2.5, z - 2.46, z - 2.4);
  const shaft: [number, number][] = [[2.3, 4.9], [2.12, 10], [2, 17], [2.05, 24], [2.5, 28], [3.5, 31], [4.7, 33.2]];
  parts.lathe(look.white, x, z, shaft, 32);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const p = ([r, y]: [number, number], out: number): P3 => [x + Math.cos(a) * (r + out), y, z + Math.sin(a) * (r + out)];
    for (let k = 1; k < shaft.length; k++) parts.strut(look.pale, p(shaft[k - 1]!, 0.1), p(shaft[k]!, 0.1), 0.42, 0.34);
  }
  // A band of offices, a gallery, then the glass, which leans outwards.
  parts.lathe(look.white, x, z, [[4.7, 33.2], [5, 33.6], [5, 34.2]], 32);
  parts.lathe(look.skylight, x, z, [[4.8, 34.2], [4.8, 35.6]], 32);
  parts.lathe(look.white, x, z, [[5, 35.6], [5.9, 36], [5.9, 36.35], [4.4, 36.4]], 32);
  parts.lathe(look.skylight, x, z, [[4.3, 36.4], [5.2, 40]], 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const p = (r: number, y: number): P3 => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    parts.strut(look.white, p(4.33, 36.4), p(5.24, 40), 0.14, 0.14);
    parts.strut(look.frame, p(5.8, 36.3), p(5.8, 37.4), 0.06, 0.06);
    const b = ((i + 1) / 16) * Math.PI * 2;
    for (const y of [36.9, 37.4]) parts.strut(look.frame, p(5.8, y), [x + Math.cos(b) * 5.8, y, z + Math.sin(b) * 5.8], 0.05, 0.05);
  }
  parts.lathe(look.white, x, z, [[5.2, 40], [5.9, 40.3], [5.9, 40.8], [3.2, 41.5], [0.001, 41.6]], 32);
  parts.lathe(look.pale, x, z, [[1.5, 41.5], [1.5, 42.8], [0.001, 42.9]], 16);
  parts.post(look.frame, x + 0.6, z, 42.8, 47.5, 0.07, 6);
  parts.post(look.frame, x - 1.6, z + 1, 41.4, 45, 0.05, 6);
  parts.strut(look.white, [x - 1.8, 43.4, z], [x + 1.8, 43.4, z], 0.5, 0.36);
  parts.post({ material: s.lamp }, x + 0.6, z, 47.5, 47.8, 0.16, 8);
  parts.build(to, 'Tower_');
}

/** The barrel-roofed service hangars, open to the apron, with their doors run back. */
export function hangars(s: Surfaces, to: Group) {
  const { look } = s;
  const parts = new Parts();
  HANGARS.forEach((at, n) => {
    const [x0, x1, z0, z1] = [at, at + 40, -638, -608];
    const eave = 9;
    const arc = (t: number, lift = 0): [number, number] => [x0 - 0.6 + (x1 - x0 + 1.2) * t, eave + 5.4 * Math.sin(Math.PI * t) ** 0.8 + lift];
    const ts = Array.from({ length: 17 }, (_, i) => i / 16);
    for (const x of [x0, x1 - 0.5]) {
      parts.box(look.pale, x, x + 0.5, GROUND, eave + 0.1, z0, z1);
      for (let z = z0 + 0.2; z <= z1; z += 4.9) parts.box(look.frame, x - 0.1, x + 0.6, GROUND, eave, z, z + 0.36);
    }
    parts.box(look.pale, x0, x1, GROUND, eave, z1 - 0.5, z1);
    parts.sheet(look.roof, ts.map((t) => [z0 - 1.6, -628, -618, z1 + 0.6].map((z): P3 => [...arc(t, 0.3), z] as unknown as P3)), true);
    parts.sheet(look.pale, ts.map((t) => [z0 - 1.6, -623, z1 + 0.6].map((z): P3 => [...arc(t, 0), z] as unknown as P3)));
    for (const z of [z0 - 1.6, z1 + 0.6]) for (let i = 1; i < ts.length; i++) {
      const [a, b] = z > -620 ? [ts[i - 1]!, ts[i]!] : [ts[i]!, ts[i - 1]!];
      const p = (t: number, lift: number): P3 => [...arc(t, lift), z] as unknown as P3;
      parts.quad(look.white, p(a, -0.1), p(b, -0.1), p(b, 0.4), p(a, 0.4));
      // The gable at the back, and the header over the doors.
      const inside = z > -620 ? z1 - 0.3 : z0;
      const g = (t: number, y: number | null): P3 => [arc(t)[0], y ?? arc(t)[1], inside];
      parts.quad(look.pale, g(a, eave - (z > -620 ? 0.2 : 0)), g(b, eave - (z > -620 ? 0.2 : 0)), g(b, null), g(a, null));
      parts.quad(look.pale, g(b, eave - 0.2), g(a, eave - 0.2), g(a, null), g(b, null));
    }
    // Door leaves stacked at each side.
    for (let i = 0; i < 3; i++) for (const side of [0, 1]) {
      const x = side ? x1 - 5.6 - i * 0.7 : x0 + 0.6 + i * 0.7;
      parts.box(i % 2 ? look.pale : look.white, x, x + 5, 0.3, eave, z0 - 0.5 - i * 0.24, z0 - 0.32 - i * 0.24);
      parts.box(look.skylight, x + 0.5, x + 4.5, 5.6, 7.2, z0 - 0.55 - i * 0.24, z0 - 0.5 - i * 0.24);
    }
    for (let z = -632; z < -610; z += 7) parts.box(look.lamp, x0 + 10, x0 + 30, eave + 2.6, eave + 2.7, z, z + 0.4);
    parts.box(look.dark, at + 14.5, at + 25.5, eave + 0.5, eave + 2.7, z0 - 0.3, z0 - 0.1);
    s.write(parts, `SERVICE ${n + 1}`, [at + 20, eave + 1.6, z0 - 0.34], [-1, 0, 0], [0, 1, 0], 1.9);
    // Workbenches and stores along the back.
    for (let i = 0; i < 6; i++) parts.box(i % 2 ? look.steel : look.wood, at + 4 + i * 5.6, at + 7.6 + i * 5.6, GROUND, 1.1 + (i % 3) * 0.6, -611, -609);
  });
  parts.build(to, 'Hangar_');
}

export function services(s: Surfaces, to: Group) {
  const { look } = s;
  const parts = new Parts();
  // Floodlight masts at the head of the stands, and two by the fire station.
  for (const [x, z] of [...MASTS.xs.map((x) => [x, MASTS.z]), [214, -690], [334, -690], [-190, -676], [-386, -676]] as [number, number][]) {
    parts.lathe(look.pale, x, z, [[0.7, GROUND], [0.7, 0.9], [0.26, 1], [0.14, 25]], 10);
    parts.lathe(look.steel, x, z, [[1.5, 24.4], [1.5, 24.6], [0.001, 24.6]], 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const [cx, cz] = [x + Math.cos(a) * 1.35, z + Math.sin(a) * 1.35];
      parts.box(look.dark, cx - 0.32, cx + 0.32, 24.6, 25.1, cz - 0.32, cz + 0.32);
      parts.quad(look.lamp, [cx - 0.26, 24.36, cz - 0.26], [cx + 0.26, 24.36, cz - 0.26], [cx + 0.26, 24.36, cz + 0.26], [cx - 0.26, 24.36, cz + 0.26]);
    }
  }
  // Fuel farm: white tanks with a stair, in a bund.
  for (const x of [300, 314, 328]) {
    parts.lathe(look.white, x, -656, [[5, GROUND], [5, 7], [4.4, 7.7], [0.001, 8.2]], 28);
    for (const y of [2.4, 4.7, 7]) parts.lathe(look.frame, x, -656, [[5.02, y - 0.12], [5.1, y], [5.02, y + 0.12]], 28);
    for (let i = 0; i < 14; i++) {
      const a = -2.4 + i * 0.13;
      parts.box(look.steel, x + Math.cos(a) * 5.4 - 0.35, x + Math.cos(a) * 5.4 + 0.35, 0.5 + i * 0.48, 0.58 + i * 0.48, -656 + Math.sin(a) * 5.4 - 0.3, -656 + Math.sin(a) * 5.4 + 0.3);
    }
    s.write(parts, 'FUEL', [x, 3.6, -661.2], [-1, 0, 0], [0, 1, 0], 1.5, 0xc23a2c);
  }
  // Fire station: three bays behind glass doors, a drill tower and a white fascia.
  parts.box(look.pale, 230, 254, GROUND, 6.8, -665.9, -650);
  parts.box(look.white, 229.4, 254.6, 6.6, 7.5, -667, -649.6);
  for (const x of [232, 239.5, 247]) {
    parts.box({ material: s.paint, color: 0xb5281f }, x, x + 5.4, GROUND, 4.9, -666.02, -665.9);
    for (const y of [1.6, 2.8, 4]) parts.box(look.skylight, x + 0.4, x + 5, y, y + 0.8, -666.08, -666.02);
  }
  parts.box(look.white, 249.6, 254, 6.8, 12.4, -655, -650);
  parts.box(look.skylight, 250.2, 253.4, 9.6, 11.6, -655.06, -655);
  s.write(parts, 'AIR RESCUE', [242, 7.05, -667.06], [-1, 0, 0], [0, 1, 0], 0.72, 0xb5281f);
  // Signs beside the taxiways: black on yellow for the way, white on red at the runway.
  const sign = (word: string, x: number, z: number, colour: number, ink: number) => {
    parts.box(look.dark, x - 1.7, x + 1.7, 0.45, 1.5, z - 0.12, z + 0.12);
    for (const dir of [-1, 1]) {
      parts.box({ material: s.paint, color: colour }, x - 1.6, x + 1.6, 0.53, 1.42, z + dir * 0.13 - 0.01, z + dir * 0.13 + 0.01);
      s.write(parts, word, [x, 0.98, z + dir * 0.16], [dir, 0, 0], [0, 1, 0], 0.72, ink);
    }
    for (const dx of [-1.2, 1.2]) parts.box(look.steel, x + dx - 0.05, x + dx + 0.05, GROUND, 0.45, z - 0.05, z + 0.05);
  };
  CONNECTORS.forEach((c, i) => {
    sign('27-09', c.minX - 3.4, -822, 0xc23a2c, 0xffffff);
    sign(['T1', 'T2', 'T3'][i]!, c.minX - 3.4, TAXIWAY.minZ - 3, 0xe9b010, 0x14171a);
  });
  // Approach slope lights beside the touchdown point at each end, and a windsock.
  for (const [end, dir] of [[RUNWAY.minX, 1], [RUNWAY.maxX, -1]] as const) for (let i = 0; i < 4; i++) {
    const [x, z] = [end + dir * 232, RUNWAY.maxZ + 9 + i * 4];
    parts.box({ material: s.paint, color: 0xe07b2a }, x - 0.5, x + 0.5, 0.45, 0.85, z - 0.6, z + 0.6);
    parts.quad({ material: i < 2 ? s.lamp : s.paint, color: 0xd6251c }, [x - dir * 0.52, 0.5, z + dir * 0.5], [x - dir * 0.52, 0.5, z - dir * 0.5], [x - dir * 0.52, 0.8, z - dir * 0.5], [x - dir * 0.52, 0.8, z + dir * 0.5]);
  }
  parts.post(look.frame, -160, -838, GROUND, 6.4, 0.08, 8);
  for (let i = 0; i < 5; i++) {
    parts.strut({ material: s.paint, color: i % 2 ? 0xf2f0e8 : 0xe0602a }, [-160 + i * 0.75, 6.2 - i * 0.08, -838], [-159.25 + i * 0.75, 6.12 - i * 0.08, -838], 0.8 - i * 0.09, 0.8 - i * 0.09, 0.71 - i * 0.09, 0.71 - i * 0.09);
  }
  // Blast fence between the last stand and the heliport, and the kerb with its planters and bollards.
  for (let z = -768; z < -690; z += 6) parts.strut(look.frame, [APRON.maxX + 6, GROUND, z], [APRON.maxX + 7.4, 2.6, z], 5.8, 0.12);
  for (const x of KERB_TREES.xs) {
    parts.box(look.planter, x - 2.4, x + 2.4, GROUND, 0.7, KERB_TREES.z - 1.1, KERB_TREES.z + 1.1);
    parts.box(look.hedge, x - 2.2, x + 2.2, 0.7, 1.05, KERB_TREES.z - 0.9, KERB_TREES.z + 0.9);
  }
  for (let x = TERMINAL.minX; x < TERMINAL.maxX; x += 4.2) {
    if ((x > -46 && x < 66) || (x > 2 && x < 14)) continue;
    parts.post(look.steel, x, -595.9, GROUND, 1.05, 0.09, 8);
    parts.post(look.white, x, -595.9, 0.86, 0.96, 0.1, 8);
  }
  parts.build(to, 'Services_');
}

/** One tree, drawn many times: a trunk with its boughs, and a crown of leafy cards. */
export function trees(s: Surfaces, to: Group, upper: Group) {
  const make = new Parts();
  make.strut(s.look.bark, [0, 0, 0], [0.08, 2.1, 0.05], 0.26, 0.26, 0.17, 0.17);
  const next = random(907);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    make.strut(s.look.bark, [0.08, 1.8, 0.05], [Math.cos(a) * 0.9, 3 + next() * 0.6, Math.sin(a) * 0.9], 0.12, 0.12, 0.05, 0.05);
  }
  for (let i = 0; i < 34; i++) {
    const [a, lift] = [next() * Math.PI * 2, next() * 2 - 1];
    const r = Math.sqrt(1 - lift * lift) * (0.75 + next() * 0.45);
    const at: P3 = [Math.cos(a) * r * 1.1, 3.35 + lift * 1.05, Math.sin(a) * r * 1.1];
    const [turn, tip, size] = [next() * Math.PI, (next() - 0.5) * 1.4, 0.62 + next() * 0.3];
    const right: P3 = [Math.cos(turn) * size, 0, Math.sin(turn) * size];
    const up: P3 = [-Math.sin(turn) * Math.sin(tip) * size, Math.cos(tip) * size, Math.cos(turn) * Math.sin(tip) * size];
    const c = (p: number, q: number): P3 => [at[0] + right[0] * p + up[0] * q, at[1] + right[1] * p + up[1] * q, at[2] + right[2] * p + up[2] * q];
    // Lit as a rounded crown rather than as separate cards.
    const n = (v: P3): P3 => { const l = Math.hypot(v[0], v[1] - 2.9, v[2]) || 1; return [v[0] / l, (v[1] - 2.9) / l, v[2] / l]; };
    const corners = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)] as const;
    make.quad(s.look.leaf, ...corners, [[0, 0], [1, 0], [1, 1], [0, 1]], corners.map(n));
  }
  const model = make.build(new Group(), 'Tree_');
  const grow = (spots: readonly (readonly [number, number, number])[], size: number, into: Group) => {
    const [m, q, up] = [new Matrix4(), new Quaternion(), new Vector3(0, 1, 0)];
    for (const mesh of model.children as Mesh[]) {
      const many = new InstancedMesh(mesh.geometry, mesh.material, spots.length);
      many.name = mesh.name;
      many.castShadow = mesh.castShadow;
      many.receiveShadow = true;
      spots.forEach(([x, y, z], i) => {
        const k = size * (0.88 + ((i * 37) % 10) / 40);
        many.setMatrixAt(i, m.compose(new Vector3(x, y, z), q.setFromAxisAngle(up, i * 2.1), new Vector3(k, k, k)));
      });
      many.computeBoundingSphere();
      into.add(many);
    }
  };
  grow([...KERB_TREES.xs.map((x) => [x, 0.7, KERB_TREES.z] as const), ...LAWN_TREES.map(([x, z]) => [x, 0.1, z] as const)], 1.55, to);
  grow(HALL_TREES.xs.map((x) => [x, 0.75, HALL_TREES.z] as const), 0.95, to);
  // On the gallery, seen through the glass.
  grow(Array.from({ length: 12 }, (_, i) => [TERMINAL.minX + 17 + i * 26, 5.4, TERMINAL.minZ + 3.6] as const), 0.62, upper);
}
