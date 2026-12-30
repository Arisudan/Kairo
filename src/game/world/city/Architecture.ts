/**
 * The parts the city is put together from. Bodies go into `kit.walls`, which is always drawn; balconies,
 * canopies, roof plant and planting go into the districts' streamed chunks.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { stamp } from '../stamp.ts';
import type { Kit } from '../Districts.ts';
import type { Land } from '../land.ts';
import { oval, rect, SHOP, type Look, type Outline } from './Facade.ts';

export type Side = 'n' | 's' | 'e' | 'w';
export const GROUND = 0.155;
const STEEL = 0x3b4046;
const CONCRETE = 0xb9b7b0;
export const TIMBER = 0x9a6b42;
const RAIL = 0x9fc3cc;
const LEAVES = [0x4f7f3e, 0x5f8f47, 0x43743a, 0x739d50];

export const inset = (r: Land, x: number, z = x): Land => ({ minX: r.minX + x, maxX: r.maxX - x, minZ: r.minZ + z, maxZ: r.maxZ - z });
const middle = (r: Land) => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2] as const;
export const walls = (r: Land, cut = 0): Outline => rect(r.minX, r.maxX, r.minZ, r.maxZ, cut);

/** One side of a building, measured along it from its west or north end and out from its wall. */
export function face(kit: Kit, r: Land, side: Side) {
  const level = side === 'n' || side === 's';
  const sign = side === 's' || side === 'e' ? 1 : -1;
  const wall = side === 's' ? r.maxZ : side === 'n' ? r.minZ : side === 'e' ? r.maxX : r.minX;
  const from = level ? r.minX : r.minZ;
  return {
    width: level ? r.maxX - r.minX : r.maxZ - r.minZ,
    yaw: { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[side],
    at: (u: number, out: number): [number, number] => (level ? [from + u, wall + sign * out] : [wall + sign * out, from + u]),
    box(color: number, u0: number, u1: number, y0: number, y1: number, out0: number, out1: number) {
      const [a, b] = [wall + sign * out0, wall + sign * out1];
      const [near, away] = [Math.min(a, b), Math.max(a, b)];
      if (level) kit.box(color, from + u0, from + u1, y0, y1, near, away);
      else kit.box(color, near, away, y0, y1, from + u0, from + u1);
    },
  };
}

/** A slab with a glass balustrade on every storey from `y0`, over each `[from, to]` along the wall. */
export function balconies(kit: Kit, r: Land, side: Side, y0: number, storey: number, count: number, spans: [number, number][], depth = 1.5, slab = 0xe9e5dc, rail = RAIL) {
  kit.later(...middle(r), (k) => {
    const f = face(k, r, side);
    for (let s = 0; s < count; s++) {
      const y = y0 + s * storey;
      for (const [a, b] of spans) {
        f.box(slab, a, b, y - 0.2, y, 0, depth);
        f.box(rail, a + 0.05, b - 0.05, y + 0.08, y + 1, depth - 0.08, depth - 0.03);
        f.box(STEEL, a, b, y + 1, y + 1.06, depth - 0.1, depth);
        for (const u of [a, b - 0.05]) f.box(rail, u, u + 0.05, y, y + 1, 0, depth - 0.05);
      }
    }
  });
}

/** Evenly spaced balconies: `each` of them, `wide` metres long. */
export const spans = (width: number, each: number, wide: number): [number, number][] =>
  Array.from({ length: each }, (_, i) => { const at = ((i + 0.5) * width) / each; return [at - wide / 2, at + wide / 2]; });

/** Parapet, lift housing, chillers and a mast or two. */
export function roofworks(kit: Kit, r: Land, y: number, seed = 1, edge = 0xd8d4ca) {
  for (const side of ['n', 's', 'e', 'w'] as const) {
    const f = face(kit, r, side);
    f.box(edge, side === 'n' || side === 's' ? -0.15 : 0, f.width + (side === 'n' || side === 's' ? 0.15 : 0), y - 0.1, y + 0.9, -0.3, 0.15);
  }
  const [w, d] = [r.maxX - r.minX, r.maxZ - r.minZ];
  const core = { minX: r.minX + w * 0.36, maxX: r.minX + w * 0.64, minZ: r.minZ + d * 0.34, maxZ: r.minZ + d * 0.6 };
  kit.walls.prism({ wall: 0xa6a8a6, glass: 0x33383c, bay: 3, storey: 3, open: [0.7, 0.35], gloss: 0.3 }, walls(core), y, y + 3);
  for (let i = 0; i < 5; i++) {
    const u = ((seed * 31 + i * 37) % 80) / 100 + 0.08;
    const [x, z] = [r.minX + w * u, i % 2 ? r.minZ + d * 0.17 : r.maxZ - d * 0.2];
    kit.box(0xc6cac9, x - 1.1, x + 1.1, y + 0.2, y + 1.5, z - 0.8, z + 0.8);
    kit.add(STEEL, new CylinderGeometry(0.55, 0.55, 0.12, 10).translate(x, y + 1.56, z));
  }
  if (seed % 2) kit.post(0xd6d9da, core.maxX - 1, core.minZ + 1, y + 3, y + 9, 0.07, 5);
}

/** A canopy on two columns over glazed doors. */
export function entrance(kit: Kit, r: Land, side: Side, u: number, width = 7, reach = 3.4, color = STEEL) {
  const f = face(kit, r, side);
  f.box(color, u - width / 2, u + width / 2, 3.5, 3.85, 0, reach);
  f.box(0xfff0cf, u - width / 2 + 0.4, u + width / 2 - 0.4, 3.46, 3.5, 0.3, reach - 0.3);
  f.box(0x3d5964, u - 1.7, u + 1.7, GROUND, 3.1, 0, 0.1);
  f.box(0xd7e6ea, u - 0.04, u + 0.04, GROUND, 3.1, 0.1, 0.14);
  f.box(0x6f7276, u - 2.2, u + 2.2, GROUND, 0.185, 0.1, reach);
  for (const s of [-1, 1]) {
    const [x, z] = f.at(u + s * (width / 2 - 0.4), reach - 0.35);
    kit.post(color, x, z, GROUND, 3.5, 0.11);
    kit.solid('PROP_Column', x - 0.15, x + 0.15, z - 0.15, z + 0.15, 3.5);
  }
}

/** Fabric or timber awnings over a row of shopfronts, with a sign band behind them. */
export function awnings(kit: Kit, r: Land, side: Side, colors: number[], from = 0, to?: number) {
  const f = face(kit, r, side);
  const end = to ?? f.width;
  const each = (end - from) / colors.length;
  colors.forEach((color, i) => {
    const [a, b] = [from + i * each + 0.5, from + (i + 1) * each - 0.5];
    f.box(color, a, b, 3.15, 3.28, 0, 1.9);
    f.box(color, a, b, 2.9, 3.2, 1.82, 1.9);
    if (color === TIMBER) for (let u = a + 0.4; u < b; u += 0.9) f.box(0x7d5534, u, u + 0.1, 3.0, 3.15, 0, 1.8);
  });
}

export function sign(kit: Kit, r: Land, side: Side, u: number, y: number, text: string, width: number, height: number, color: string, out = 0) {
  const f = face(kit, r, side);
  const [x, z] = f.at(u, out + 0.2);
  f.box(0x24282c, u - width / 2, u + width / 2, y - height / 2, y + height / 2, 0, out + 0.16);
  kit.boards.push({ x, y, z, yaw: f.yaw, text, width, height, color });
}

export type Tier = { by: number; storeys: number; cut?: number; look?: Look; lean?: number };
type TowerPlan = {
  plot: Land;
  base: Look;
  baseStoreys: number;
  tiers: Tier[];
  look: Look;
  crown?: 'fins' | 'slope' | 'spire' | 'halo';
  round?: boolean;
  front: Side;
  seed: number;
};

/** A podium with shops and a lobby, and one or more shafts on it. Returns its height. */
export function tower(kit: Kit, name: string, t: TowerPlan): number {
  const [cx, cz] = middle(t.plot);
  let y = GROUND + SHOP + (t.baseStoreys - 1) * t.base.storey;
  kit.walls.prism({ ...t.base, shop: 'lobby' }, walls(t.plot), GROUND, y, { roof: 0x9b9d99 });
  kit.solid(name, t.plot.minX, t.plot.maxX, t.plot.minZ, t.plot.maxZ, y, t.base.wall, true);
  entrance(kit, t.plot, t.front, face(kit, t.plot, t.front).width / 2, 9, 4);
  // Planting round the podium's edge.
  for (const side of ['n', 's', 'e', 'w'] as const) face(kit, t.plot, side).box(0xd8d4ca, 0, face(kit, t.plot, side).width, y, y + 0.9, -0.35, 0);
  let r = t.plot;
  for (const tier of t.tiers) {
    r = inset(r, tier.by);
    const look = tier.look ?? t.look;
    const top = y + tier.storeys * look.storey;
    const shape = (a: Land) => (t.round ? oval(cx, cz, (a.maxX - a.minX) / 2, (a.maxZ - a.minZ) / 2) : walls(a, tier.cut));
    kit.walls.prism(look, shape(r), y, top, { top: tier.lean ? shape(inset(r, tier.lean)) : undefined });
    if (tier.lean) r = inset(r, tier.lean);
    // Its collision box starts at the ground, inside the podium's, so that aircraft meet the shaft too.
    const wide = t.round ? inset(r, (r.maxX - r.minX) * 0.1) : r;
    kit.solid(name, wide.minX, wide.maxX, wide.minZ, wide.maxZ, top, look.wall, true);
    y = top;
  }
  const plain: Look = { ...t.look, open: [0, 0] };
  if (t.crown === 'fins') {
    for (const side of ['n', 's', 'e', 'w'] as const) {
      const f = face(kit, r, side);
      for (let u = 0.3; u <= f.width - 0.2; u += 2.4) f.box(0xdfe3e4, u, u + 0.22, y - 6, y + 4.5, -0.05, 0.5);
      f.box(0xdfe3e4, 0, f.width, y + 4.3, y + 4.6, -0.3, 0.5);
    }
  } else if (t.crown === 'slope') {
    const [a, b] = [{ ...r, maxX: r.minX + (r.maxX - r.minX) * 0.5 }, { ...r, minX: r.minX + (r.maxX - r.minX) * 0.5 }];
    kit.walls.prism(t.look, walls(a), y, y + 2 * t.look.storey);
    kit.walls.prism(t.look, walls(b), y, y + 4 * t.look.storey, { roof: 0x6f7478 });
    y += 4 * t.look.storey;
  } else if (t.crown === 'spire') {
    const s = inset(r, (r.maxX - r.minX) * 0.24);
    kit.walls.prism(t.look, walls(s, 1.5), y, y + 7);
    kit.walls.prism({ ...plain, bay: 1.2 }, oval(cx, cz, 0.7, 0.7, 8), y + 7, y + 24, { top: oval(cx, cz, 0.12, 0.12, 8) });
    y += 7;
  } else if (t.crown === 'halo') {
    const [w, d] = [(r.maxX - r.minX) / 2, (r.maxZ - r.minZ) / 2];
    kit.walls.prism({ ...plain, wall: 0xe4e6e4, bay: 2 }, oval(cx, cz, w * 1.04, d * 1.04), y + 0.4, y + 2.4, { roof: 0xc6cac8 });
  }
  if (t.crown !== 'spire') roofworks(kit, t.round ? inset(r, 4) : t.crown === 'slope' ? { ...r, minX: r.minX + (r.maxX - r.minX) * 0.5 } : r, y + (t.crown === 'halo' ? 2.4 : 0), t.seed);
  return y;
}

/** Flats: balconies front and back, a stair core that stands proud, and homes or shops at street level. */
export function flats(kit: Kit, r: Land, o: { storeys: number; look: Look; front: Side; stacks: number; accent: number; seed: number; terrace?: number; slab?: number }) {
  const top = GROUND + (o.look.shop ? SHOP : o.look.storey) + (o.storeys - 1) * o.look.storey;
  const first = GROUND + (o.look.shop ? SHOP : o.look.storey);
  kit.walls.prism(o.look, walls(r), GROUND, top, { roof: 0xa19a8e });
  kit.solid('BLD_Homes', r.minX, r.maxX, r.minZ, r.maxZ, top, o.look.wall, true);
  const back = ({ n: 's', s: 'n', e: 'w', w: 'e' } as const)[o.front];
  for (const side of [o.front, back] as const) {
    const f = face(kit, r, side);
    const row = spans(f.width, o.stacks, Math.min(4.6, f.width / o.stacks - 1.6));
    balconies(kit, r, side, first, o.look.storey, o.storeys - 1, row, side === o.front ? 1.7 : 1.3, o.slab);
    // Colour beside the balconies, from the first floor to the roof.
    for (const [a] of row) f.box(o.accent, a - 0.7, a - 0.25, first, top + 0.6, 0, 0.18);
  }
  const f = face(kit, r, o.front);
  entrance(kit, r, o.front, f.width / 2, 4.5, 2.4);
  roofworks(kit, r, top, o.seed);
  if (o.terrace) {
    const t = inset(r, 3.2);
    kit.walls.prism({ ...o.look, shop: false, open: [0.8, 0.7] }, walls(t), top, top + o.terrace * o.look.storey, { roof: 0x8d8a82 });
    roofworks(kit, t, top + o.terrace * o.look.storey, o.seed + 1);
    // A pergola and planters on the terrace.
    const g = face(kit, r, o.front);
    for (let u = 2; u < g.width - 2; u += 0.8) g.box(TIMBER, u, u + 0.12, top + 2.6, top + 2.75, -3, -0.4);
    for (let u = 2; u < g.width - 1; u += 4) shrub(kit, ...g.at(u, -1), top + 0.3, 0.7, 1);
  }
  return top;
}

/** Plain offices, schools and wards: ribbon or punched windows, a band at each floor and a lobby. */
export function block(kit: Kit, name: string, r: Land, o: { storeys: number; look: Look; front: Side; seed: number; band?: number; fins?: number }) {
  const top = GROUND + (o.look.shop ? SHOP + (o.storeys - 1) * o.look.storey : o.storeys * o.look.storey);
  kit.walls.prism(o.look, walls(r), GROUND, top, { roof: 0x94938d });
  kit.solid(name, r.minX, r.maxX, r.minZ, r.maxZ, top, o.look.wall, true);
  const f = face(kit, r, o.front);
  if (o.fins) for (let u = o.look.bay; u < f.width - 0.5; u += o.look.bay) f.box(o.fins, u - 0.12, u + 0.12, GROUND + 3.9, top, 0, 0.55);
  if (o.band) for (const side of ['n', 's', 'e', 'w'] as const) {
    const g = face(kit, r, side);
    for (let y = GROUND + (o.look.shop ? SHOP : o.look.storey); y < top - 1; y += o.look.storey) g.box(o.band, 0, g.width, y - 0.12, y + 0.12, 0, 0.35);
  }
  entrance(kit, r, o.front, f.width / 2, 8, 3.6);
  roofworks(kit, r, top, o.seed);
  return top;
}

/** A multi-storey car park: open decks behind slatted sides, with cars on them. */
export function carPark(kit: Kit, r: Land, decks: number, entry: Side) {
  const lift = 3.1;
  const top = GROUND + decks * lift;
  const core: Land = { ...r, maxX: r.minX + 6, maxZ: r.minZ + 7 };
  for (let d = 1; d <= decks; d++) {
    const y = GROUND + d * lift;
    kit.walls.prism({ wall: CONCRETE, glass: 0, bay: 6, storey: 1, open: [0, 0] }, walls(r), y - 0.45, y, { roof: 0x7d7f80 });
    for (const side of ['n', 's', 'e', 'w'] as const) face(kit, r, side).box(0xdcdad2, 0, face(kit, r, side).width, y, y + 0.95, -0.2, 0);
  }
  // Slats run past the decks; the middle of each side stays dark.
  for (const side of ['n', 's', 'e', 'w'] as const) {
    const f = face(kit, r, side);
    for (let u = 0.6; u < f.width; u += 1.2) f.box(u % 6 < 1.2 ? 0xe6b832 : 0xaeb3b4, u - 0.06, u + 0.06, side === entry ? GROUND + lift + 0.4 : GROUND, top + 0.6, 0.02, 0.14);
  }
  kit.walls.prism({ wall: 0x2a2d30, glass: 0, bay: 6, storey: lift, open: [0, 0] }, walls(inset(r, 5)), GROUND, top - 0.5, { cap: false });
  kit.walls.prism({ wall: 0xc4452f, glass: 0x9fc3cc, bay: 3, storey: lift, open: [0.5, 0.6] }, walls(core), GROUND, top + 3.2);
  for (let x = r.minX + 9; x < r.maxX - 3; x += 3.1) if ((x * 7) % 5 > 1.6) parkedCar(kit, x, r.maxZ - 4, false, Math.floor(x), top);
  kit.solid('BLD_CarPark', r.minX, r.maxX, r.minZ, r.maxZ, top, CONCRETE, true);
}

/** The ball every crown is pressed from, and for each of its points the number its bump comes from. */
const BALL = new IcosahedronGeometry(1, 1);
const BUMPS = Array.from({ length: BALL.getAttribute('position').count }, (_, i) => {
  const at = BALL.getAttribute('position');
  // The same for every face that shares a corner, so the ball stays closed: hence the nudge off the halves.
  const step = (v: number) => Math.round(v * 9 + 0.01);
  return step(at.getX(i)) * 12.99 + step(at.getY(i)) * 78.23 + step(at.getZ(i)) * 37.72;
});

/** A crown of leaves: a ball whose surface is pushed in and out, so that no two sides match. */
function leaves(x: number, y: number, z: number, r: number, flat: number, seed: number) {
  const ball = BALL.getAttribute('position').array;
  const at = new Float32Array(ball.length);
  const normal = new Float32Array(ball.length);
  for (let i = 0; i < ball.length; i += 3) {
    const k = Math.sin(BUMPS[i / 3]! + seed) * 43758.5453;
    const push = r * (0.84 + 0.3 * (k - Math.floor(k)));
    const [px, py, pz] = [ball[i]! * push, ball[i + 1]! * push * flat, ball[i + 2]! * push];
    // Lit as one round mass, not facet by facet.
    const long = Math.hypot(px, py, pz);
    at[i] = x + px;
    at[i + 1] = y + py;
    at[i + 2] = z + pz;
    normal[i] = px / long;
    normal[i + 1] = py / long;
    normal[i + 2] = pz / long;
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(at, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', BALL.getAttribute('uv'));
}

const TRUNK = new CylinderGeometry(0.08, 0.17, 1, 6).toNonIndexed();
const BRANCH = new CylinderGeometry(0.03, 0.06, 1.3, 4).translate(0, 0.6, 0).rotateZ(-0.75).toNonIndexed();

/** Leaves on a branching trunk. Built from a few rough crowns, so an avenue costs little. */
export function tree(kit: Kit, x: number, z: number, size = 1, y = GROUND, solid = true) {
  kit.later(x, z, (k) => {
    const turn = Math.abs(Math.sin(x * 12.9 + z * 78.2));
    const kind = Math.floor(turn * 997) % LEAVES.length;
    const tall = 2.2 * size + turn;
    k.add(0x6b5140, stamp(TRUNK, x, y + (tall + 0.9) / 2, z, [size, tall + 0.9, size]));
    const crowns = 5;
    for (let i = 0; i < crowns; i++) {
      const a = turn * 9 + (i * Math.PI * 2) / (crowns - 1);
      const top = i === crowns - 1;
      const out = top ? 0 : (0.85 + ((turn * 31 + i * 0.43) % 0.35)) * size;
      const r = (top ? 1.15 : 0.86 + ((turn * 53 + i * 0.37) % 0.36)) * size;
      const up = tall + (top ? 1.75 : 0.65 + ((turn * 17 + i * 0.61) % 0.6)) * size;
      if (!top) k.add(0x6b5140, stamp(BRANCH, x, y + tall - 0.25, z, [size, size, size], -a));
      k.add(LEAVES[(kind + (top ? 3 : i % 2)) % LEAVES.length]!, leaves(x + Math.cos(a) * out, y + up, z + Math.sin(a) * out, r, 0.82, turn * 99 + i));
    }
  });
  if (solid) kit.solid('PROP_Tree', x - 0.25, x + 0.25, z - 0.25, z + 0.25, 3);
}

/** A street tree in a square of soil, with an iron grille. */
export function streetTree(kit: Kit, x: number, z: number, size = 1) {
  kit.box(0x4a4038, x - 0.65, x + 0.65, 0.2, 0.225, z - 0.65, z + 0.65);
  tree(kit, x, z, size, 0.2);
}

export function shrub(kit: Kit, x: number, z: number, y: number, size: number, seed: number) {
  kit.later(x, z, (k) => k.add(LEAVES[seed % LEAVES.length]!, leaves(x, y + size * 0.4, z, size, 0.72, seed * 7 + x)));
}

/** A raised bed of shrubs with a stone edge to sit on. */
export function planter(kit: Kit, r: Land, edge = 0xd6d1c5, high = 0.62) {
  kit.box(edge, r.minX, r.maxX, GROUND, high, r.minZ, r.maxZ);
  kit.box(0x55483a, r.minX + 0.35, r.maxX - 0.35, high, high + 0.02, r.minZ + 0.35, r.maxZ - 0.35);
  let i = 0;
  for (let x = r.minX + 0.9; x < r.maxX - 0.5; x += 1.25) for (let z = r.minZ + 0.9; z < r.maxZ - 0.5; z += 1.25) shrub(kit, x, z, high, 0.55 + ((i * 3) % 4) * 0.07, i++);
  kit.solid('PROP_Planter', r.minX, r.maxX, r.minZ, r.maxZ, high + 0.5);
}

/** The parts of a parked car lying along x, by colour; null is the paint. */
const CAR = ([
  [null, new BoxGeometry(4.3, 0.55, 1.78).translate(0, 0.6, 0)],
  [null, new BoxGeometry(3.9, 0.16, 1.68).translate(0, 0.94, 0)],
  // A cylinder of four sides makes the tapered cabin.
  [0x26313a, new CylinderGeometry(0.98, 1.3, 0.5, 4).rotateY(Math.PI / 4).scale(1.32, 1, 0.92).translate(-0.15, 1.26, 0)],
  [null, new BoxGeometry(1.75, 0.05, 1.24).translate(-0.15, 1.52, 0)],
  ...[-1, 1].flatMap((s): [number, BufferGeometry][] => [
    [s < 0 ? 0xa32020 : 0xfff3d2, new BoxGeometry(0.06, 0.14, 1.5).translate(s * 2.15, 0.72, 0)],
    ...[-1, 1].map((w): [number, BufferGeometry] => [0x1b1d1f, new CylinderGeometry(0.33, 0.33, 0.24, 10).rotateX(Math.PI / 2).translate(s * 1.35, 0.33, w * 0.82)]),
  ]),
] as [number | null, BufferGeometry][]).map(([color, part]) => [color, part.toNonIndexed()] as const);

/** A parked car with a sloped cabin; it lies along x, or along z. */
export function parkedCar(kit: Kit, x: number, z: number, alongX: boolean, seed: number, y = 0.17) {
  const paint = [0xdfe2e3, 0x2f4a66, 0x8b1f24, 0x2b2e32, 0xa9b0b5, 0x5a6e52, 0xc79a3b][Math.abs(seed) % 7]!;
  kit.later(x, z, (k) => {
    for (const [color, part] of CAR) k.add(color ?? paint, stamp(part, x, y, z, [1, 1, 1], alongX ? 0 : Math.PI / 2));
  });
  if (y < 1) kit.solid('PROP_Car', x - (alongX ? 2.2 : 0.95), x + (alongX ? 2.2 : 0.95), z - (alongX ? 0.95 : 2.2), z + (alongX ? 0.95 : 2.2), 1.7);
}

/** A café table with four stools under a parasol. */
export function table(kit: Kit, x: number, z: number, color: number) {
  kit.post(STEEL, x, z, GROUND, 2.5, 0.035, 5);
  kit.add(0xe9e2d2, new CylinderGeometry(0.5, 0.5, 0.05, 12).translate(x, 0.9, z));
  kit.add(color, new ConeGeometry(1.5, 0.55, 8).translate(x, 2.65, z));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6;
    kit.box(TIMBER, x + Math.cos(a) * 0.95 - 0.19, x + Math.cos(a) * 0.95 + 0.19, GROUND, 0.6, z + Math.sin(a) * 0.95 - 0.19, z + Math.sin(a) * 0.95 + 0.19);
  }
  kit.solid('PROP_Table', x - 0.55, x + 0.55, z - 0.55, z + 0.55, 1);
}

/** Posts and timber slats over a walk. */
export function pergola(kit: Kit, r: Land) {
  const long = r.maxX - r.minX > r.maxZ - r.minZ;
  const f = face(kit, r, long ? 'n' : 'w');
  const deep = long ? r.maxZ - r.minZ : r.maxX - r.minX;
  for (const out of [-0.2, -deep + 0.2]) {
    f.box(TIMBER, 0, f.width, 2.75, 2.95, out - 0.08, out + 0.08);
    for (let u = 0.3; u <= f.width; u += 4) {
      const [x, z] = f.at(u, out);
      kit.box(0xe9e5dc, x - 0.12, x + 0.12, GROUND, 2.75, z - 0.12, z + 0.12);
      kit.solid('PROP_Post', x - 0.15, x + 0.15, z - 0.15, z + 0.15, 2.75);
    }
  }
  for (let u = 0.3; u < f.width; u += 0.7) f.box(TIMBER, u, u + 0.1, 2.95, 3.08, -deep - 0.3, 0.3);
}

/** Slide, swings, climbing dome and a soft floor. */
export function playground(kit: Kit, r: Land) {
  const [x, z] = middle(r);
  kit.flat(0x4f8f96, r, 0.18);
  kit.flat(0xd98a4a, inset(r, (r.maxX - r.minX) * 0.24, (r.maxZ - r.minZ) * 0.26), 0.2);
  // Tower and slide.
  for (const [dx, dz] of [[-5, -1], [-3.4, -1], [-5, 0.6], [-3.4, 0.6]] as const) kit.box(0xc4452f, x + dx - 0.07, x + dx + 0.07, GROUND, 3, z + dz - 0.07, z + dz + 0.07);
  kit.box(TIMBER, x - 5.1, x - 3.3, 1.5, 1.6, z - 1.1, z + 0.7);
  kit.add(0x2c6e7a, new ConeGeometry(1.6, 0.9, 4).rotateY(Math.PI / 4).translate(x - 4.2, 3.4, z - 0.2));
  kit.add(0xe6b832, new BoxGeometry(3.2, 0.08, 0.8).rotateZ(-0.45).translate(x - 1.9, 0.92, z - 0.2));
  kit.solid('PROP_Play', x - 5.2, x - 0.5, z - 1.2, z + 0.8, 3);
  // Swings.
  for (const dx of [1.6, 5.2]) for (const s of [-1, 1]) kit.add(0x2c6e7a, new CylinderGeometry(0.06, 0.06, 2.7, 6).rotateX(s * 0.35).translate(x + dx, 1.4, z + 2.4 + s * 0.45));
  kit.box(0x2c6e7a, x + 1.5, x + 5.3, 2.6, 2.7, z + 2.35, z + 2.45);
  for (const dx of [2.6, 4.2]) {
    kit.box(0x24282c, x + dx - 0.25, x + dx + 0.25, 0.6, 0.65, z + 2.3, z + 2.5);
    for (const s of [-0.22, 0.22]) kit.box(0x9aa0a3, x + dx + s - 0.015, x + dx + s + 0.015, 0.65, 2.6, z + 2.38, z + 2.42);
  }
  kit.solid('PROP_Play', x + 1.4, x + 5.4, z + 1.9, z + 2.9, 2.7);
  for (const [tilt, turn] of [[0, 0], [0, 1.05], [0, 2.1], [Math.PI / 2, 0]] as const) {
    kit.add(0xc4452f, new TorusGeometry(1.5, 0.05, 5, 16, tilt ? Math.PI * 2 : Math.PI).rotateX(tilt).rotateY(turn).translate(x + 3, tilt ? 0.9 : GROUND, z - 2.6));
  }
  kit.solid('PROP_Play', x + 1.7, x + 4.3, z - 3.9, z - 1.3, 1.5);
}

/** A domed hall with a colonnade, steps and wings. */
export function domedHall(kit: Kit, r: Land) {
  const [x, z] = middle(r);
  const stone: Look = { wall: 0xe8e0cd, glass: 0x34444e, bay: 3.6, storey: 5.2, open: [0.42, 0.62] };
  const top = GROUND + 10.8;
  kit.walls.prism(stone, walls(r), GROUND, top, { roof: 0xc9c2b0 });
  const centre: Land = { minX: x - 9, maxX: x + 9, minZ: r.minZ - 1, maxZ: r.maxZ + 1 };
  kit.walls.prism(stone, walls(centre), GROUND, top + 2.4, { roof: 0xd6cfbd });
  kit.walls.prism({ ...stone, bay: 2.4, storey: 5, open: [0.5, 0.7] }, oval(x, z, 7.6, 7.6, 24), top + 2.4, top + 7.4, { roof: 0xd6cfbd });
  kit.walls.prism({ ...stone, open: [0, 0] }, oval(x, z, 8.2, 8.2, 24), top + 7.4, top + 8);
  kit.big(0x4f8a86, new SphereGeometry(7.6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, top + 8, z));
  kit.big(0xe8e0cd, new CylinderGeometry(1.2, 1.4, 2.6, 12).translate(x, top + 16.4, z));
  kit.big(0xd9b04a, new ConeGeometry(1.4, 2.6, 12).translate(x, top + 19, z));
  kit.solid('BLD_Hall', r.minX, r.maxX, r.minZ, r.maxZ, top, stone.wall, true);
  kit.solid('BLD_Hall', x - 7, x + 7, z - 7, z + 7, top + 14, stone.wall, true);
  // Portico to the south, facing the garden: columns, entablature, pediment and steps.
  const f = face(kit, { ...r, maxZ: r.maxZ + 1 }, 's');
  const mid = f.width / 2;
  for (let i = 0; i < 6; i++) {
    const [px, pz] = f.at(mid - 8 + i * 3.2, 4);
    kit.add(0xf1ebdc, new CylinderGeometry(0.42, 0.5, 8.4, 12).translate(px, GROUND + 4.6, pz));
    kit.box(0xf1ebdc, px - 0.65, px + 0.65, 8.95, 9.25, pz - 0.65, pz + 0.65);
    kit.box(0xf1ebdc, px - 0.65, px + 0.65, GROUND, 0.55, pz - 0.65, pz + 0.65);
    kit.solid('PROP_Column', px - 0.5, px + 0.5, pz - 0.5, pz + 0.5, 9);
  }
  f.box(0xf1ebdc, mid - 9.2, mid + 9.2, 9.25, 10.4, 0, 4.8);
  const gable = new Shape([new Vector2(-9.6, 0), new Vector2(9.6, 0), new Vector2(0, 3.2)]);
  kit.add(0xe8e0cd, new ExtrudeGeometry(gable, { depth: 5.2, bevelEnabled: false }).translate(x, 10.4, r.maxZ + 0.8));
  f.box(0x24282c, mid - 1.6, mid + 1.6, GROUND, 5, 0, 0.12);
  for (const s of [-1, 1]) f.box(0x34444e, mid + s * 5 - 1, mid + s * 5 + 1, 1.4, 5, 0, 0.1);
  // Cornices along the wings.
  for (const side of ['n', 's', 'e', 'w'] as const) face(kit, r, side).box(0xf1ebdc, -0.4, face(kit, r, side).width + 0.4, top - 0.5, top + 0.7, 0, 0.6);
}

/** An oval arena: a leaning glass bowl under a white ring roof held by ribs. */
export function arena(kit: Kit, x: number, z: number, rx: number, rz: number) {
  const top = GROUND + 15;
  const glass: Look = { wall: 0xe6e8e6, glass: 0x3f6577, bay: 3, storey: 5, open: [0.86, 0.66], shop: true, gloss: 0.4 };
  kit.walls.prism(glass, oval(x, z, rx - 2.6, rz - 2.6, 36), GROUND, top, { top: oval(x, z, rx, rz, 36), cap: false });
  kit.walls.prism({ ...glass, shop: false, open: [0, 0], wall: 0xf4f4f0 }, oval(x, z, rx + 0.8, rz + 0.8, 36), top, top + 2.2, { top: oval(x, z, rx - 4, rz - 4, 36), roof: 0xf0f0ec });
  kit.walls.prism({ ...glass, shop: false, open: [0.9, 0.5] }, oval(x, z, rx - 9, rz - 9, 24), top + 2.2, top + 4.2, { roof: 0xdfe2e0 });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    kit.add(0xf4f4f0, new BoxGeometry(0.3, 15.4, 0.5).rotateZ(-0.17).rotateY(-a).translate(x + Math.cos(a) * (rx - 1), GROUND + 7.6, z + Math.sin(a) * (rz - 1)));
  }
  // An oval of boxes, so that nobody bumps into empty corners.
  for (const k of [0.3, 0.62, 0.86, 0.97]) {
    const w = rx * Math.sqrt(1 - k * k);
    kit.solid('BLD_Arena', x - w, x + w, z - rz * k, z + rz * k, top + 2, 0xe6e8e6, true);
  }
}

/** A glass shelter with a bench, a timetable and its sign, beside a kerb. */
export function busStop(kit: Kit, x: number, z: number, side: Side) {
  const r: Land = side === 'n' || side === 's' ? { minX: x - 2.6, maxX: x + 2.6, minZ: z - 0.75, maxZ: z + 0.75 } : { minX: x - 0.75, maxX: x + 0.75, minZ: z - 2.6, maxZ: z + 2.6 };
  const f = face(kit, r, side);
  f.box(STEEL, -0.2, f.width + 0.2, 2.5, 2.62, -1.6, 0.35);
  f.box(RAIL, 0.1, f.width - 0.1, 0.5, 2.3, -1.46, -1.42);
  for (const u of [0.05, f.width / 2, f.width - 0.05]) f.box(STEEL, u - 0.05, u + 0.05, GROUND, 2.5, -1.5, -1.4);
  f.box(TIMBER, 0.7, f.width - 1.7, 0.6, 0.67, -1.35, -0.9);
  f.box(0xf3f1ea, f.width - 1.1, f.width - 0.3, 0.8, 2.2, -1.42, -1.36);
  f.box(0x2c6e7a, f.width + 0.5, f.width + 0.58, GROUND, 3, -0.4, -0.32);
  f.box(0x2c6e7a, f.width + 0.3, f.width + 0.78, 2.5, 3, -0.42, -0.3);
  const [ax, az] = f.at(0, -1.5);
  const [bx, bz] = f.at(f.width, -0.95);
  kit.solid('PROP_Shelter', Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), 2.5);
}
