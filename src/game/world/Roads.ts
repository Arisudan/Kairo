/**
 * Draws the roads of `data/roadPlan.ts`: asphalt, planted medians, kerbs, pavements, markings, lamp
 * columns and signs. All but the lit parts go into the districts' merged chunks, so the whole
 * network adds a handful of draws.
 */
import {
  AdditiveBlending, Box3, BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  CircleGeometry, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, Quaternion, Shape, ShapeGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AIRPORT_ROAD, AIRPORT_X, ARTERIAL, CARGO_CROSSING, CARGO_LINK, CIVIC_CROSS, CROSS_STREET, FILLETS, FORECOURT, FORECOURT_Z, FRONT_STREET, HARBOUR_CROSS, HOSPITAL_CORNER, LANE, LEVEL_CROSSING, MAIN_ROAD, MAIN_Z,
  MEDIANS, NORTH_TURN_Z, PADS, PARKING_BAY, PAVEMENT, PORT_CORNER, QUARTER_LAMPS, QUARTER_ROAD, ROAD_LAMPS, SIDE_CORNER, TAPER, TOWN_CARS, TOWN_LANES, type RoadRect,
} from '../../data/roadPlan.ts';
import { CROSSWALK_DEPTH, STOP_SETBACK } from '../traffic/signals.ts';
import { stamp } from './stamp.ts';

/** What the districts' builder offers; see `Kit` in `Districts.ts`. */
type Kit = {
  later(x: number, z: number, draw: (kit: Kit) => void): void;
  add(color: number, geometry: BufferGeometry): void;
  box(color: number, minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number): void;
  flat(color: number, a: RoadRect, top: number): void;
  post(color: number, x: number, z: number, y0: number, y1: number, radius: number, sides?: number): void;
  solid(name: string, minX: number, maxX: number, minZ: number, maxZ: number, height: number): void;
};

const ASPHALT = 0x565a60;
const WHITE = 0xf0ede4;
const YELLOW = 0xe6b832;
const KERB = 0xcfcac0;
const PAVING = 0xc4beb2;
const COLUMN = 0x33373d;
const GROUND = 0.155;
/** The road surface, the paint on it, and the tops of pavements and kerbs. */
const ROAD = 0.185;
const PAINT = 0.197;
const KERB_TOP = 0.34;
const STRIPE = 0.14;

/** A road seen along its own length: `u` runs across it and `v` along it. */
type Way = { along: 'x' | 'z'; mid: number };
const MAIN: Way = { along: 'x', mid: MAIN_Z };
const AIRPORT: Way = { along: 'z', mid: AIRPORT_X };

export class Painter {
  constructor(private readonly kit: Kit) {}

  /** A flat strip of paint: two triangles, where a box would be twelve. */
  strip(color: number, minX: number, maxX: number, minZ: number, maxZ: number, y = PAINT) {
    this.kit.add(color, new PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, y, (minZ + maxZ) / 2));
  }

  line(color: number, way: Way, u: number, from: number, to: number, width = STRIPE) {
    if (way.along === 'x') this.strip(color, from, to, way.mid + u - width / 2, way.mid + u + width / 2);
    else this.strip(color, way.mid + u - width / 2, way.mid + u + width / 2, from, to);
  }

  dashes(color: number, way: Way, u: number, from: number, to: number, on = 3, off = 4.5) {
    for (let at = from + off / 2; at + on <= to; at += on + off) {
      this.line(color, way, u, at, at + on);
      // A reflective stud in each gap.
      if (at + on + off / 2 < to) this.line(0xfff3c4, way, u, at + on + off / 2 - 0.09, at + on + off / 2 + 0.09, 0.18);
    }
  }

  shape(color: number, points: [number, number][], y: number, place: Matrix4 = new Matrix4()) {
    const shape = new Shape();
    // Shapes are drawn in x and -z, so that they face up once laid down.
    points.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
    this.kit.add(color, new ShapeGeometry(shape).rotateX(-Math.PI / 2).applyMatrix4(place).translate(0, y, 0));
  }

  /** A lane arrow lying ahead of a driver at (x, z) heading `yaw`; `ways` is any of L, S and R. */
  arrow(x: number, z: number, yaw: number, ways: string) {
    const place = new Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    // Ahead is +z, so a driver's left is +x.
    const put = (points: [number, number][]) => this.shape(WHITE, points, PAINT, place);
    const straight = ways.includes('S');
    put([[-0.09, 0], [0.09, 0], [0.09, straight ? 3.2 : 2.4], [-0.09, straight ? 3.2 : 2.4]]);
    if (straight) put([[-0.38, 3.1], [0.38, 3.1], [0, 4.6]]);
    for (const [way, side] of [['L', 1], ['R', -1]] as const) {
      if (!ways.includes(way)) continue;
      const at = straight ? 1.2 : 2.2;
      put([[0, at], [side * 0.75, at + 0.35], [side * 0.75, at + 0.6], [0, at + 0.3]]);
      put([[side * 0.7, at - 0.1], [side * 0.7, at + 1.05], [side * 1.55, at + 0.5]]);
    }
  }
}

const BUSH = new IcosahedronGeometry(1, 0);

/** Kerb, soil and planting of one median, with a rounded nose at each end. */
function median(kit: Kit, m: RoadRect & { along: 'x' | 'z' }, seed: number) {
  const { minX, maxX, minZ, maxZ, along } = m;
  const w = 0.22;
  kit.box(KERB, minX, maxX, ROAD, KERB_TOP, minZ, maxZ);
  kit.box(0x5b4632, minX + w, maxX - w, KERB_TOP, KERB_TOP + 0.02, minZ + w, maxZ - w);
  // Black blocks along the pale kerb.
  const [from, to] = along === 'x' ? [minX, maxX] : [minZ, maxZ];
  for (let at = from + 1; at + 1 < to; at += 2) {
    for (const [near, far] of along === 'x' ? [[minZ - 0.01, minZ + w], [maxZ - w, maxZ + 0.01]] : [[minX - 0.01, minX + w], [maxX - w, maxX + 0.01]]) {
      if (along === 'x') kit.box(0x26282b, at, at + 1, ROAD, KERB_TOP + 0.006, near!, far!);
      else kit.box(0x26282b, near!, far!, ROAD, KERB_TOP + 0.006, at, at + 1);
    }
  }
  // Low bushes in two staggered rows, some in flower.
  const greens = [0x3f7d3a, 0x4c8c3f, 0x356e35, 0x5a9a48];
  let i = seed;
  for (let at = from + 1; at < to - 0.8; at += 1.35) {
    for (const u of [-0.5, 0.5]) {
      i++;
      const jitter = ((i * 7919) % 17) / 17;
      const v = at + (u > 0 ? 0.65 : 0) + jitter * 0.3;
      const [x, z] = along === 'x' ? [v, (minZ + maxZ) / 2 + u] : [(minX + maxX) / 2 + u, v];
      const size = 0.62 + jitter * 0.22;
      const color = i % 9 === 0 ? 0xb05fb5 : i % 13 === 0 ? 0xe2a13a : greens[i % greens.length]!;
      kit.later(x, z, (k) => k.add(color, stamp(BUSH, x, KERB_TOP + 0.24, z, [size, size * 0.62, size * 0.85], jitter * 6)));
    }
  }
  // Solid as one low wall: nothing drives or walks through the planting.
  kit.solid('PROP_Median', minX, maxX, minZ, maxZ, 0.95);
}

function palm(kit: Kit, x: number, z: number, y: number) {
  kit.post(0x7a5533, x, z, y, 5.4, 0.15, 6);
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 2.2 : 1.8;
    kit.add(i % 2 ? 0x3f7d3a : 0x4c8c3f, new BoxGeometry(long, 0.05, 0.42).translate(long / 2, 0, 0).rotateZ(-0.35 - (i % 2) * 0.12)
      .rotateY((i * Math.PI) / 4).translate(x, 5.45, z));
  }
}

function column(kit: Kit, lamp: (typeof ROAD_LAMPS)[number]) {
  const { x, z, height, reach, arms } = lamp;
  const twin = arms.length > 1;
  kit.box(KERB, x - 0.28, x + 0.28, GROUND, twin ? 1.05 : 0.5, z - 0.28, z + 0.28);
  kit.add(COLUMN, new CylinderGeometry(0.07, 0.13, height - 0.4, 7).translate(x, height / 2 + 0.2, z));
  for (const yaw of arms) {
    // A shallow bracket rising to the head.
    kit.add(COLUMN, new BoxGeometry(reach, 0.09, 0.09).translate(reach / 2, 0, 0).rotateZ(0.13).rotateY(yaw).translate(x, height - 0.05, z));
  }
}

/** Kerb and paving beside an arterial. `side` is -1 for north or west and 1 for south or east. */
function pavement(kit: Kit, way: Way, side: 1 | -1, from: number, to: number) {
  const edge = way.mid + side * ARTERIAL.half;
  const [near, far] = side > 0 ? [edge, edge + PAVEMENT] : [edge - PAVEMENT, edge];
  const kerb = [edge - 0.08, edge + 0.08];
  // The gutter, darker than the road, sets the kerb off from it.
  const gutter = [edge - side * 0.08, edge - side * 0.22].sort((a, b) => a - b);
  kit.flat(0x3a3d42, way.along === 'x' ? { minX: from, maxX: to, minZ: gutter[0]!, maxZ: gutter[1]! } : { minX: gutter[0]!, maxX: gutter[1]!, minZ: from, maxZ: to }, 0.193);
  if (way.along === 'x') {
    kit.box(PAVING, from, to, GROUND, 0.205, near, far);
    kit.box(0xe6e0d2, from, to, GROUND, 0.23, kerb[0]!, kerb[1]!);
  } else {
    kit.box(PAVING, near, far, GROUND, 0.205, from, to);
    kit.box(0xe6e0d2, kerb[0]!, kerb[1]!, GROUND, 0.23, from, to);
  }
}

/** Lane markings of a divided road between two points along it. */
function lanes(paint: Painter, way: Way, from: number, to: number) {
  for (const side of [-1, 1]) {
    paint.line(YELLOW, way, side * (ARTERIAL.median + 0.2), from, to);
    paint.dashes(WHITE, way, side * (ARTERIAL.inner + LANE / 2), from, to);
    paint.line(WHITE, way, side * (ARTERIAL.half - 0.3), from, to);
  }
}

/** Where each lane may go from a stop line: `[kerb lane, median lane]`. */
const ARROWS: { corner: RoadRect; heading: 'east' | 'west' | 'south' | 'north'; ways: [string, string] }[] = [
  { corner: HOSPITAL_CORNER, heading: 'west', ways: ['S', 'SR'] }, { corner: HOSPITAL_CORNER, heading: 'east', ways: ['LS', 'S'] },
  { corner: HOSPITAL_CORNER, heading: 'south', ways: ['L', 'SR'] },
  { corner: SIDE_CORNER, heading: 'west', ways: ['LS', 'S'] }, { corner: SIDE_CORNER, heading: 'east', ways: ['S', 'SR'] },
  { corner: PORT_CORNER, heading: 'west', ways: ['LS', 'S'] }, { corner: PORT_CORNER, heading: 'east', ways: ['S', 'SR'] },
];

/** The old town's two streets: its model's own asphalt was narrower than two lanes. */
function town(kit: Kit, paint: Painter) {
  const f = FRONT_STREET;
  const c = CROSS_STREET;
  kit.flat(ASPHALT, f, ROAD);
  kit.flat(ASPHALT, c, ROAD);
  kit.box(PAVING, f.minX, f.maxX, GROUND, 0.205, f.maxZ, f.maxZ + 1.6);
  kit.box(0xe6e0d2, f.minX, f.maxX, GROUND, 0.23, f.maxZ - 0.08, f.maxZ + 0.08);
  const front: Way = { along: 'x', mid: (TOWN_LANES.east + TOWN_LANES.west) / 2 };
  const cross: Way = { along: 'z', mid: (c.minX + c.maxX) / 2 };
  paint.dashes(YELLOW, front, 0, f.minX + 4, f.maxX);
  paint.line(WHITE, front, f.maxZ - 0.3 - front.mid, f.minX, f.maxX);
  paint.dashes(YELLOW, cross, 0, c.minZ, c.maxZ - 4);
  // Parking bays, left out of the mouth of the cross street.
  const bay = f.minZ + PARKING_BAY;
  for (const [from, to] of [[f.minX + 4, c.minX - 3], [c.maxX + 3, f.maxX - 2]] as const) {
    paint.strip(WHITE, from, to, bay - 0.06, bay + 0.06);
    for (let x = from; x <= to + 0.01; x += (to - from) / Math.floor((to - from) / 6)) paint.strip(WHITE, x - 0.06, x + 0.06, f.minZ + 0.2, bay);
  }
  // Give way, then the zebras: over the cross street, and over to the beach.
  for (let x = cross.mid - 3; x < cross.mid; x += 0.9) paint.strip(WHITE, x + 3.3, x + 3.8, c.maxZ - 0.5, c.maxZ - 0.1);
  for (let x = c.minX + 0.3; x + 0.45 < c.maxX; x += 0.9) paint.strip(WHITE, x, x + 0.45, c.maxZ - 3.2, c.maxZ - 1);
  for (const x of [f.minX + 0.6, c.maxX + 0.4]) for (let z = f.minZ + 0.3; z + 0.45 < f.maxZ; z += 0.9) paint.strip(WHITE, x, x + 2.2, z, z + 0.45);
}

/** The parked cars in the city models: each one's own name, middle and heading, for its physics body and the crowd. */
export function parkedCars(roots: Object3D[]) {
  const cars: { id: string; x: number; y: number; z: number; yaw: number }[] = [];
  for (const root of roots) {
    root.traverse((o) => {
      if (!(o instanceof Group) || !/Car|Van|Rover/.test(o.name)) return;
      const { x, y, z } = o.getWorldPosition(new Vector3());
      cars.push({ id: o.name, x, y: y + 0.9, z, yaw: o.rotation.y });
    });
  }
  return cars;
}

/** Takes the old streets and a stranded pier out of the town's model, and its parked cars out of the traffic lanes. */
export function clearTownStreets(roots: Object3D[]) {
  const box = new Box3();
  const middle = new Vector3();
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    const old: Object3D[] = [];
    const cars = TOWN_CARS.map((): Object3D[] => []);
    root.traverse((o) => {
      // Its little pier went dry when the beach was laid over it.
      if (/_Road_|^Pier_/.test(o.name)) old.push(o);
      if (!(o instanceof Mesh) || !/^ASSET_(Car|Van)/.test(o.name)) return;
      box.setFromObject(o).getCenter(middle);
      const i = TOWN_CARS.findIndex(({ from: [x, z] }) => Math.hypot(middle.x - x, middle.z - z) < 3.2);
      if (i >= 0) cars[i]!.push(o);
    });
    for (const o of old) o.removeFromParent();
    cars.forEach((parts, i) => {
      if (!parts.length) return;
      const { to, turn } = TOWN_CARS[i]!;
      box.makeEmpty();
      for (const part of parts) box.expandByObject(part);
      box.getCenter(middle).setY(0);
      const car = new Group();
      car.name = `ASSET_Car_Parked_${i}`; // its physics body goes by this name
      root.add(car);
      car.position.copy(root.worldToLocal(middle.clone()));
      car.rotation.y = -turn; // so that, once turned, the group faces the way the car does
      car.updateWorldMatrix(true, false);
      for (const part of parts) car.attach(part);
      car.position.copy(root.worldToLocal(new Vector3(to[0], 0, to[1])));
      car.rotation.y = 0;
      car.updateWorldMatrix(true, true);
    });
  }
}

/** Everything in the network that is not lit. */
export function buildRoads(kit: Kit) {
  const paint = new Painter(kit);
  // Asphalt.
  kit.flat(ASPHALT, { ...MAIN_ROAD, maxX: TAPER.from }, ROAD);
  kit.flat(ASPHALT, AIRPORT_ROAD, ROAD);
  kit.flat(ASPHALT, FORECOURT, ROAD);
  for (const pad of PADS) kit.flat(ASPHALT, pad, ROAD);
  // Down to the two lanes of the bridge.
  const { half } = ARTERIAL;
  const deck = 5.1;
  paint.shape(ASPHALT, [[TAPER.from, MAIN_Z - half], [TAPER.to, MAIN_Z - deck], [TAPER.to, MAIN_Z + deck], [TAPER.from, MAIN_Z + half]], ROAD);
  kit.flat(ASPHALT, { minX: TAPER.to, maxX: MAIN_ROAD.maxX, minZ: MAIN_Z - deck, maxZ: MAIN_Z + deck }, ROAD);
  // Rounded kerbs: the corner between the roads, less a quarter circle.
  for (const { x, z, dx, dz, radius: r } of FILLETS) {
    const arc = Array.from({ length: 9 }, (_, i): [number, number] => {
      const a = (i / 8) * (Math.PI / 2);
      return [x + dx * (r - r * Math.sin(a)), z + dz * (r - r * Math.cos(a))];
    });
    paint.shape(ASPHALT, [[x, z], ...arc], ROAD + 0.022);
  }

  // Medians, with palms between the lamps of the main road.
  MEDIANS.forEach((m, i) => median(kit, m, i * 101));
  const lamps = ROAD_LAMPS.filter((l) => l.z === MAIN_Z).map((l) => l.x);
  for (const m of MEDIANS) {
    if (m.along !== 'x') continue;
    for (let x = m.minX + 5; x < m.maxX - 3; x += 9.3) {
      if (lamps.every((at) => Math.abs(at - x) > 3.6)) palm(kit, x, MAIN_Z, KERB_TOP);
    }
  }
  for (const lamp of ROAD_LAMPS) column(kit, lamp);

  // Lane markings between the junctions.
  const room = STOP_SETBACK + 0.2;
  const corners = [HOSPITAL_CORNER, SIDE_CORNER, PORT_CORNER];
  let from: number = MAIN_ROAD.minX + 1;
  for (const c of corners) {
    lanes(paint, MAIN, from, c.minX - room);
    from = c.maxX + room;
  }
  lanes(paint, MAIN, from, TAPER.from);
  lanes(paint, AIRPORT, LEVEL_CROSSING.maxZ + 4, AIRPORT_ROAD.maxZ - room);
  lanes(paint, AIRPORT, NORTH_TURN_Z + 6, CIVIC_CROSS.minZ - room);
  lanes(paint, AIRPORT, CIVIC_CROSS.maxZ + room, HARBOUR_CROSS.minZ - room);
  lanes(paint, AIRPORT, HARBOUR_CROSS.maxZ + room, LEVEL_CROSSING.minZ - 4);
  for (const z of [LEVEL_CROSSING.maxZ + 3, LEVEL_CROSSING.minZ - 3]) {
    const [a, b] = z > LEVEL_CROSSING.maxZ ? [-ARTERIAL.half, -ARTERIAL.median] : [ARTERIAL.median, ARTERIAL.half];
    // Drivers heading north stop on the south side of the line, on the left.
    paint.strip(WHITE, AIRPORT_X + a, AIRPORT_X + b, z - 0.2, z + 0.2);
  }
  // The taper: edges drawn in, and the outer lane led across.
  for (const side of [-1, 1]) {
    const edge = (x: number, u: number): [number, number] => [x, MAIN_Z + side * u];
    const ribbon = (color: number, a: number, b: number) => {
      paint.shape(color, [edge(TAPER.from, a), edge(TAPER.to, b), edge(TAPER.to, b - STRIPE), edge(TAPER.from, a - STRIPE)], PAINT);
    };
    if (side > 0) ribbon(WHITE, half - 0.3, deck - 0.3);
    else {
      // The north edge stops short of the widened mouth of the cargo road.
      const mouth = CARGO_LINK.minX - 4;
      const u = half - 0.3 + ((deck - half) * (mouth - TAPER.from)) / (TAPER.to - TAPER.from);
      paint.shape(WHITE, [edge(TAPER.from, half - 0.3), edge(mouth, u), edge(mouth, u - STRIPE), edge(TAPER.from, half - 0.3 - STRIPE)], PAINT);
    }
    ribbon(YELLOW, ARTERIAL.median + 0.2, 0.22);
    // Hatching where the median ran out.
    for (let x = TAPER.from + 2; x < TAPER.to - 12; x += 3) {
      const u = (ARTERIAL.median + 0.1) * (1 - (x - TAPER.from) / (TAPER.to - TAPER.from));
      paint.shape(YELLOW, [edge(x, 0), edge(x + 0.4, 0), edge(x + 1.2, u), edge(x + 0.8, u)], PAINT);
    }
  }
  // The cargo road: give way at its mouth, and stop short of the railway. Traffic keeps left.
  const middle = (CARGO_LINK.minX + CARGO_LINK.maxX) / 2;
  for (let x = middle + 0.4; x < CARGO_LINK.maxX - 0.4; x += 1) paint.strip(WHITE, x, x + 0.6, -49.8, -49.4);
  paint.strip(WHITE, CARGO_LINK.minX, middle, CARGO_CROSSING.maxZ + 3 - 0.2, CARGO_CROSSING.maxZ + 3 + 0.2);
  paint.strip(WHITE, middle, CARGO_LINK.maxX, CARGO_CROSSING.minZ - 3 - 0.2, CARGO_CROSSING.minZ - 3 + 0.2);
  // Two lanes from there to the bridge, and along the forecourt.
  for (const u of [-0.12, 0.12]) paint.line(YELLOW, MAIN, u, TAPER.to, MAIN_ROAD.maxX);
  for (const u of [-deck + 0.3, deck - 0.3]) paint.line(WHITE, MAIN, u, TAPER.to, MAIN_ROAD.maxX);
  const front: Way = { along: 'x', mid: FORECOURT_Z };
  paint.dashes(YELLOW, front, 0, FORECOURT.minX + 4, FORECOURT.maxX - 2);
  for (const u of [-4.7, 4.7]) paint.line(WHITE, front, u, FORECOURT.minX + 5, FORECOURT.maxX);
  // Give way to the traffic turning back at the top of the airport road.
  for (let u = ARTERIAL.median + 0.4; u < ARTERIAL.half - 0.6; u += 1) paint.line(WHITE, AIRPORT, u, NORTH_TURN_Z - 5, NORTH_TURN_Z - 4.6, 0.6);

  // Arrows, twice before each stop line.
  for (const { corner, heading, ways } of ARROWS) {
    const yaw = { east: Math.PI / 2, west: -Math.PI / 2, south: 0, north: Math.PI }[heading];
    for (const back of [STOP_SETBACK + 7, STOP_SETBACK + 24]) {
      [ARTERIAL.outer, ARTERIAL.inner].forEach((u, lane) => {
        // Keeping left: eastbound runs on the north side, southbound on the east.
        const [x, z] = heading === 'east' ? [corner.minX - back, MAIN_Z - u] : heading === 'west' ? [corner.maxX + back, MAIN_Z + u]
          : [AIRPORT_X + u, corner.minZ - back];
        paint.arrow(x, z, yaw, ways[lane]!);
      });
    }
  }

  // Pavements; the North Quarter lays its own.
  const cross = CROSSWALK_DEPTH;
  for (const side of [-1, 1] as const) {
    pavement(kit, MAIN, side, MAIN_ROAD.minX + 4, HOSPITAL_CORNER.minX - (side < 0 ? 4.2 : 0));
    pavement(kit, MAIN, side, HOSPITAL_CORNER.maxX + (side < 0 ? 4.2 : 0), QUARTER_ROAD.minX);
    pavement(kit, MAIN, side, QUARTER_ROAD.maxX, side < 0 ? TAPER.from : PADS[0]!.minX);
    pavement(kit, AIRPORT, side, LEVEL_CROSSING.maxZ + 3, AIRPORT_ROAD.maxZ - 4.2);
    // Along the whole of downtown, but for the boulevards.
    pavement(kit, AIRPORT, side, -556, CIVIC_CROSS.minZ);
    pavement(kit, AIRPORT, side, CIVIC_CROSS.maxZ, HARBOUR_CROSS.minZ);
    pavement(kit, AIRPORT, side, HARBOUR_CROSS.maxZ, LEVEL_CROSSING.minZ - 3);
  }
  pavement(kit, MAIN, 1, PADS[0]!.maxX, TAPER.from);
  // Dropped kerbs, with their rows of studs, where people step off.
  for (const c of corners) for (const x of [c.minX - cross / 2, c.maxX + cross / 2]) for (const side of [-1, 1]) {
    const z = MAIN_Z + side * (half + 0.55);
    kit.box(YELLOW, x - cross / 2, x + cross / 2, 0.2, 0.212, z - 0.35, z + 0.35);
  }

  town(kit, paint);
}

/** Signs beside the road: `face` is the way the traffic reading them is heading. */
type Sign = { x: number; z: number; face: 'east' | 'west' | 'north' | 'south'; panel: number };
const PANELS = ['50', '30', 'KAIRO Airport|Port & Harbour', 'Hospital|West Park', 'Port & Harbour|Contributor Island', 'Main Road', 'Airport Road', 'P'] as const;
const kerb = ARTERIAL.half + 0.6;
export const SIGNS: Sign[] = [
  { x: 62, z: MAIN_Z + kerb, face: 'west', panel: 2 }, { x: -4, z: MAIN_Z + kerb, face: 'west', panel: 0 },
  { x: -66, z: MAIN_Z - kerb, face: 'east', panel: 4 }, { x: 30, z: MAIN_Z - kerb, face: 'east', panel: 0 },
  { x: 84, z: MAIN_Z - kerb, face: 'east', panel: 4 }, { x: 126, z: MAIN_Z + kerb, face: 'west', panel: 1 },
  { x: AIRPORT_X + kerb, z: -96, face: 'south', panel: 3 }, { x: AIRPORT_X - kerb, z: -72, face: 'north', panel: 6 },
  { x: AIRPORT_X - kerb, z: -150, face: 'north', panel: 0 }, { x: AIRPORT_X + kerb, z: -540, face: 'south', panel: 0 },
  { x: AIRPORT_X - kerb, z: -545, face: 'north', panel: 1 },
];
const SIGN_YAW = { east: -Math.PI / 2, west: Math.PI / 2, south: Math.PI, north: 0 };

/** One texture for every sign: speed limits on the first row, direction panels below. */
function signTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  PANELS.forEach((words, i) => {
    const y = i * 128;
    if (/^\d+$/.test(words) || words === 'P') {
      pen.fillStyle = '#c8281e';
      pen.fillRect(0, y, 512, 128);
      pen.fillStyle = '#fff';
      pen.beginPath();
      pen.arc(64, y + 64, 47, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = '#15181c';
      pen.font = '800 58px system-ui, sans-serif';
      pen.fillText(words, 64, y + 68);
      return;
    }
    pen.fillStyle = '#0d5a3c';
    pen.fillRect(0, y, 512, 128);
    pen.strokeStyle = '#fff';
    pen.lineWidth = 5;
    pen.strokeRect(6, y + 6, 500, 116);
    pen.fillStyle = '#fff';
    const lines = words.split('|');
    pen.font = `700 ${lines.length > 1 ? 40 : 54}px system-ui, sans-serif`;
    lines.forEach((line, n) => pen.fillText(line, 256, y + (lines.length > 1 ? 38 + n * 52 : 66), 470));
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The lamp heads, their pools of light, and the signs. */
export class RoadLights {
  readonly group = new Group();
  private readonly heads: InstancedMesh;
  private readonly pools: InstancedMesh;
  private lit: boolean | null = null;

  constructor() {
    this.group.name = 'RoadLights';
    const spots = ROAD_LAMPS.flatMap(({ x, z, height, reach, arms }) => arms.map((yaw) => ({
      x: x + Math.cos(yaw) * reach, z: z - Math.sin(yaw) * reach, y: height + reach * 0.13, yaw, size: 1,
    })));
    // The quarter's own lamps have their heads already; these light them, and the pavement below.
    for (const [x, z] of QUARTER_LAMPS) spots.push({ x, z, y: 6.2, yaw: 0, size: 0.52 });
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const one = new Vector3(1, 1, 1);
    this.heads = new InstancedMesh(new BoxGeometry(1.1, 0.12, 0.34), new MeshBasicMaterial({ toneMapped: false }), spots.length);
    // No real lights: a soft pool drawn on the road costs one draw for them all.
    this.pools = new InstancedMesh(poolGeometry(), new MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }), spots.length);
    spots.forEach((s, i) => {
      turn.setFromAxisAngle(up, s.yaw);
      const own = s.size === 1;
      this.heads.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, s.y, s.z), turn, own ? one : new Vector3(0.48, 2, 1.56)));
      const out = own ? 1.2 : 0;
      this.pools.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x + Math.cos(s.yaw) * out, 0.24, s.z - Math.sin(s.yaw) * out), turn, new Vector3(s.size, 1, s.size * 0.7)));
    });
    for (const mesh of [this.heads, this.pools]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.pools.renderOrder = 2;
    this.pools.visible = false;
    const texture = signTexture();
    if (texture) this.group.add(signs(texture));
  }

  update(night: boolean) {
    if (night === this.lit) return;
    this.lit = night;
    (this.heads.material as MeshBasicMaterial).color.set(night ? 0xfff0c2 : 0xc9ccd0);
    this.pools.visible = night;
  }
}

/** A disc, bright in the middle and gone at its rim, longer along the road than across it. */
function poolGeometry(): BufferGeometry {
  const disc = new PlaneGeometry(1, 1, 12, 12).rotateX(-Math.PI / 2);
  const at = disc.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  const warm = new Color(0xffe6bd);
  for (let i = 0; i < at.count; i++) {
    const r = Math.min(1, Math.hypot(at.getX(i), at.getZ(i)) * 2);
    const glow = (1 - r) ** 2 * (1 + 2 * r) * 0.3;
    colors.set([warm.r * glow, warm.g * glow, warm.b * glow], i * 3);
  }
  disc.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return disc.scale(17, 1, 27);
}

function signs(texture: CanvasTexture): Mesh {
  const parts = SIGNS.map(({ x, z, face, panel }) => {
    const round = panel < 2;
    const [w, h, y] = round ? [0.85, 0.85, 2.5] : [3.4, 0.85, 3];
    const plate = round ? new CircleGeometry(w / 2, 20) : new PlaneGeometry(w, h);
    const uv = plate.getAttribute('uv');
    const top = 1 - panel / PANELS.length;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (round ? 0.25 : 1), top - (1 - uv.getY(i)) / PANELS.length);
    return plate.rotateY(SIGN_YAW[face]).translate(x, y, z);
  });
  const mesh = new Mesh(mergeGeometries(parts), new MeshBasicMaterial({ map: texture, toneMapped: false, color: 0xd8d8d8 }));
  mesh.name = 'RoadSigns';
  return mesh;
}

/** The posts the signs stand on, and the backs of the plates. */
export function buildSignPosts(kit: Kit) {
  for (const { x, z, face, panel } of SIGNS) {
    const wide = panel < 2 ? 0 : 1.2;
    const across = face === 'east' || face === 'west';
    // Set just behind the plate.
    const back = 0.06;
    const [bx, bz] = [x + (face === 'east' ? back : face === 'west' ? -back : 0), z + (face === 'south' ? back : face === 'north' ? -back : 0)];
    for (const u of wide ? [-wide, wide] : [0]) kit.post(COLUMN, bx + (across ? 0 : u), bz + (across ? u : 0), GROUND, wide ? 3.45 : 2.95, 0.05, 6);
    const half = wide ? 1.7 : 0.425;
    const y0 = wide ? 2.575 : 2.075;
    if (across) kit.box(0x8b9196, bx - 0.02, bx + 0.02, y0, y0 + 0.85, z - half, z + half);
    else kit.box(0x8b9196, x - half, x + half, y0, y0 + 0.85, bz - 0.02, bz + 0.02);
  }
}
