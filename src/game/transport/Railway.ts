/**
 * Draws the rail network and carries the player on it. `RailSim.ts` decides what every train
 * does; `data/railPlan.ts` says where the lines and stops are.
 */
import {
  Box3, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry,
  type Object3D, InstancedMesh, Matrix4, Quaternion, Vector3,
} from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BARRIER_OFFSET, barrierStops, CAUSEWAY_FROM, CROSSINGS, fouls, GOODS_TRAINS, HALTS, ISLAND_PLATFORM, ISLAND_SPOT, LONG_LENGTH, LONG_TRAINS, METRO_HEIGHT, METRO_LINES, METRO_SPINE, METRO_STOPS,
  HUB_DECK, OUTSIDE_S, OUTSIDE_STATION, PLATFORM_SPOTS, STATION_FOOTPRINTS, PLATFORMS, RAIL_PLANS, RING_GAP, SHUTTLE_OUT, STATION_HALLS,
} from '../../data/railPlan.ts';
import { RAIL_HALL, UPPER } from '../../data/airportPlan.ts';
import { ESCALATORS, FLOOR, HUB_WAY, PLATFORM, STATIONS } from '../../data/metroPlan.ts';
import { besideDoor, hubCab } from './metro/walkways.ts';
import type { Footprint } from '../vehicles/footprint';
import { VEHICLES, type TrafficCar } from '../vehicles/TrafficManager';
import { DISTRICT_ROADS, ROAD_PADS } from '../world/Districts';
import { board } from './AirportDressing.ts';
import { carPose } from './metro/consist.ts';
import { dressCar, Metro } from './metro/Metro.ts';
import { detail, slide as slideDoors, type MetroCar } from './metro/MetroTrain.ts';
import { frameAt, MetroWay, pier } from './metro/MetroWay.ts';
import { Shape } from './metro/shape.ts';
import { along, RailSim, type Path, type Train } from './RailSim.ts';
import type { LineSignal } from './RailSim.ts';

const GROUND = 0.17;
const NAME_BOARD = '#f2c318';
const NAME_INK = '#111111';
export type AABB = { minX: number; maxX: number; minZ: number; maxZ: number };
type Spot = { x: number; z: number };

const UNIT = new BoxGeometry(1, 1, 1);
type Buffers = { position: number[]; normal: number[]; index: number[] };

/**
 * Gathers boxes by colour, so that a whole stretch of line is a handful of meshes. The corners are
 * written straight into shared arrays: a geometry object for every sleeper made the town slow to load.
 */
class Parts {
  private readonly byColour = new Map<number, Buffers>();

  /** A box `w` wide, `h` high and `d` long, centred at x, y, z and turned to `yaw`. */
  box(colour: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, pitch = 0) {
    let out = this.byColour.get(colour);
    if (!out) this.byColour.set(colour, (out = { position: [], normal: [], index: [] }));
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(-pitch), cp = Math.cos(-pitch);
    const first = out.position.length / 3;
    const put = (to: number[], px: number, py: number, pz: number, ox: number, oy: number, oz: number) => {
      // Pitched about x, then turned about y.
      const ty = py * cp - pz * sp;
      const tz = py * sp + pz * cp;
      to.push(px * cy + tz * sy + ox, ty + oy, tz * cy - px * sy + oz);
    };
    const from = UNIT.getAttribute('position').array;
    const facing = UNIT.getAttribute('normal').array;
    for (let i = 0; i < from.length; i += 3) {
      put(out.position, from[i]! * w, from[i + 1]! * h, from[i + 2]! * d, x, y, z);
      put(out.normal, facing[i]!, facing[i + 1]!, facing[i + 2]!, 0, 0, 0);
    }
    for (const i of UNIT.index!.array) out.index.push(first + i);
  }

  /** The same, given as the span it covers. */
  span(colour: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.box(colour, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
  }

  into(group: Group, shadows = true) {
    for (const [colour, { position, normal, index }] of this.byColour) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
      geometry.setIndex(index);
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.05 }));
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** Track along a line, with a deck under it and pillars where it leaves the ground. */
function lay(parts: Parts, flat: Parts, line: Path, from = 0, to = line.total) {
  const a = { x: 0, y: 0, z: 0, yaw: 0 };
  const b = { ...a };
  for (let s = from, step = 4; s < to; s += step) {
    along(line, s, a);
    const far = a.x < CAUSEWAY_FROM - 20;
    step = far ? 12 : 4;
    along(line, Math.min(to, s + step), b);
    const run = Math.hypot(b.x - a.x, b.z - a.z);
    if (run < 0.1) continue;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const pitch = Math.atan2(b.y - a.y, run);
    const length = Math.hypot(run, b.y - a.y) + 0.1;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const z = (a.z + b.z) / 2;
    const sx = Math.cos(yaw);
    const sz = -Math.sin(yaw);
    const raised = y > 0.3;
    // Track on the ground gives way to the modelled one when it loads; the crossing keeps its rails.
    const out = raised || overCrossing(x, z) ? parts : flat;
    // Bed or deck, then the two rails.
    if (x < CAUSEWAY_FROM) parts.box(0x8d8478, x, -0.35, z, 5.4, 0.94, length, yaw);
    if (raised) parts.box(0x9a9ca0, x, y - 0.25, z, 3.4, 0.5, length, yaw, pitch);
    else out.box(0x6f6a61, x, GROUND - 0.02, z, 3.4, 0.04, length, yaw);
    for (const side of [-0.9, 0.9]) out.box(0x55595e, x + sx * side, y + 0.24, z + sz * side, 0.14, 0.1, length, yaw, pitch);
    for (let t = 0.2; t < 1; t += far ? 0.17 : 0.35) {
      const px = a.x + (b.x - a.x) * t;
      const pz = a.z + (b.z - a.z) * t;
      if (!raised && overCrossing(px, pz)) continue;
      out.box(0x5a4330, px, a.y + (b.y - a.y) * t + 0.15, pz, 2.9, 0.08, 0.4, yaw);
    }
  }
}

const overCrossing = (x: number, z: number, pad = 0) =>
  CROSSINGS.some(({ box }) => x > box.minX - pad && x < box.maxX + pad && z > box.minZ && z < box.maxZ);
/** The length of one piece of the modelled track. */
const TRACK_PIECE = 9.49;
/** How many pieces share one draw. */
const TRACK_STRETCH = 24;

/** True where a pillar would stand in a road. */
const onRoad = (x: number, z: number) => [...DISTRICT_ROADS, ...ROAD_PADS]
  .some((r) => x > r.minX - 1 && x < r.maxX + 1 && z > r.minZ - 1 && z < r.maxZ + 1);

/** True where a pier would stand in a road, on a railway or on a platform. */
const taken = (x: number, z: number) => onRoad(x, z)
  || [...PLATFORMS, ISLAND_PLATFORM].some((p) => x > p.minX - 1 && x < p.maxX + 1 && z > p.minZ - 1 && z < p.maxZ + 1)
  || groundTrack().some((p) => Math.abs(p.x - x) < 2.6 && Math.abs(p.z - z) < 2.6);

let sampled: Spot[] | null = null;
/** Points a metre or so apart along every track on the ground, near enough the town to matter. */
function groundTrack() {
  if (sampled) return sampled;
  sampled = [];
  for (const { line } of [...LONG_TRAINS, ...GOODS_TRAINS]) {
    for (let s = 0; s <= line.total; s += 1.5) {
      const at = along(line, s);
      if (at.y < 2.5 && at.x > -240) sampled.push({ x: at.x, z: at.z });
    }
  }
  return sampled;
}

/** Where the piers under a raised line stand: every `spacing` metres, slid along to clear ground. */
export function piers(line: Path, spacing = 18) {
  const found: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let s = 6; s < line.total; s += spacing) {
    for (const slide of [0, 2, -2, 4, -4, 6, -6, 8, -8]) {
      const at = along(line, s + slide);
      if (at.y < 2.5) break;
      if (taken(at.x, at.z)) continue;
      found.push(at);
      break;
    }
  }
  return found;
}

/** A column for each pier, with a crosshead `width` wide under the track it carries. */
function pillars(parts: Parts, solids: AABB[], line: Path, width: number) {
  for (const at of piers(line)) {
    parts.box(0x8d8478, at.x, (at.y - 1) / 2, at.z, 1.1, at.y - 1, 1.1, at.yaw);
    parts.box(0x8d8478, at.x, at.y - 0.75, at.z, width, 0.5, 1.2, at.yaw);
    solids.push({ minX: at.x - 0.55, maxX: at.x + 0.55, minZ: at.z - 0.55, maxZ: at.z + 0.55 });
  }
}

const LIVERY: Record<string, [engine: number, coach: number]> = {
  west: [0xc4452f, 0x2c6e7a], express: [0x1f4e79, 0xe9e4da], local: [0x2f6b3a, 0xd9a066], goods: [0x8a5a2a, 0x55606a],
};

type Car = { group: Group; doors: Mesh[]; offset: number; body?: Object3D; cargo?: Mesh; metro?: MetroCar };
/** From the middle of the ring's viaduct to the outer face of its deck. */
const RING_HALF = RING_GAP + 2.6;

/** Kenney's Train Kit: the leading and middle carriage for each service. */
const MODELS: Record<string, [end: string, middle: string]> = {
  west: ['electric-double-a', 'electric-double-b'], express: ['electric-bullet-a', 'electric-bullet-b'],
  local: ['electric-city-a', 'electric-city-c'],
  goods: ['diesel-a', 'carriage-flatbed'],
};
const service = (id: string) => (id.startsWith('metro') ? 'metro' : id.startsWith('goods') ? 'goods' : id);
/** A wagon with the container it carries. */
function wagon(length: number, offset: number, colour: number): Car {
  const parts = new Parts();
  parts.span(0x2b2f33, -1.3, 1.3, 0.35, 1, -length / 2, length / 2);
  const group = parts.into(new Group()) as Group;
  const cargo = new Mesh(new BoxGeometry(2.6, 2.4, 9), new MeshStandardMaterial({ color: colour, roughness: 0.7 }));
  cargo.position.y = 2.2;
  cargo.castShadow = true;
  group.add(cargo);
  return { group, doors: [], offset, cargo };
}
/** The models are toy sized: enlarged this much across and up, and stretched to the carriage's length. */
const MODEL_SCALE = 2.3;

function carriage(body: number, length: number, offset: number): Car {
  const half = length / 2;
  const parts = new Parts();
  parts.span(0x2b2f33, -1.3, 1.3, 0.35, 0.8, -half, half);
  parts.span(body, -1.4, 1.4, 0.8, 3.4, -half, half);
  parts.span(0xf0e9d6, -1.2, 1.2, 3.4, 3.65, -half + 0.2, half - 0.2);
  for (let w = -half + 1; w < half - 1.4; w += 2.4) parts.span(0x35586b, -1.46, 1.46, 1.9, 2.8, w, w + 1.4);
  const group = parts.into(new Group()) as Group;
  // Doors in both sides: platforms fall on either hand.
  const doors: Mesh[] = [];
  const leaf = new BoxGeometry(0.1, 2.05, 0.9);
  const paint = new MeshStandardMaterial({ color: 0x3a5a78, roughness: 0.4, metalness: 0.3 });
  for (const x of [-1.47, 1.47]) {
    for (const z of [-0.46, 0.46]) {
      const door = new Mesh(leaf, paint);
      door.position.set(x, 1.875, z);
      door.userData.shut = z;
      group.add(door);
      doors.push(door);
    }
  }
  return { group, doors, offset };
}

function wagonsAtQuay() {
  const each = (LONG_LENGTH - 3) / 4;
  const plan = GOODS_TRAINS[0]!;
  return [1, 2, 3].map((i) => along(plan.line, plan.stops[1]!.s + LONG_LENGTH / 2 - each / 2 - i * (each + 1)).x);
}

type Ride = { train: Train; off: boolean; left: boolean };

import { CabDrive, NOTCHES } from './CabDrive.ts';
import { PortOps } from './PortOps.ts';

export class Railway {
  readonly group = new Group();
  readonly sim = new RailSim(RAIL_PLANS);
  /** The Central lift car, drawn where the walkway has it. */
  private hubCar: Mesh | null = null;
  /** Line M1, whose trains are boarded and walked about in. The ring's trains share its looks. */
  readonly metro = new Metro(this.sim);
  private ringWay: MetroWay | null = null;
  private shuttleWay: MetroWay | null = null;
  /** Pillars and stair towers, for people and cars to stay out of. */
  private readonly solids: AABB[] = [];
  private ride: Ride | null = null;
  private readonly trains: { train: Train; cars: Car[] }[] = [];
  private readonly arms: { pivot: Group; up: number; id: string }[] = [];
  private readonly crossingLamps: { material: MeshBasicMaterial; id: string }[] = [];
  private readonly signalLamps: { material: MeshBasicMaterial; train: string; signal: LineSignal }[] = [];
  private readonly boards: { write: (lines: string[]) => void; lines: () => string[]; shown: string }[] = [];
  private readonly calls: string[] = [];
  private readonly phases: string[];
  private readonly at = { x: 0, y: 0, z: 0, yaw: 0 };
  private time = 0;
  private sky = { dark: 0, wet: 0 };

  /** `touch`: trains are driven from buttons on the screen. */
  constructor(private readonly touch = false) {
    this.group.name = 'Railway';
    this.group.add(this.metro.group);
    this.metro.drive = (train) => {
      this.cab = new CabDrive(this.sim, train, this.touch);
      this.metro.ride.driving = true;
    };
    this.buildTracks();
    this.buildStations();
    for (const crossing of CROSSINGS) this.buildCrossing(crossing);
    this.buildTrains();
    this.phases = this.sim.trains.map((t) => t.phase);
    this.draw();
  }

  /** Builds the metro's viaducts within `reach` metres; until then they are missing. */
  layNear(x: number, z: number, reach: number) {
    for (const way of [this.metro.line.way, this.ringWay, this.shuttleWay]) way?.layNear(x, z, reach);
  }

  /** Builds one more piece of them, as `MetroWay.layNext`. */
  layNext(x: number, z: number, prepare: (meshes: Object3D[]) => Promise<unknown>): boolean {
    return this.metro.line.way.layNext(x, z, prepare) || Boolean(this.ringWay?.layNext(x, z, prepare))
      || Boolean(this.shuttleWay?.layNext(x, z, prepare));
  }

  /** The plain track on the ground, until the modelled one replaces it. */
  private readonly plainTrack = new Group();

  private buildTracks() {
    const parts = new Parts();
    const flat = new Parts();
    for (const plan of [...LONG_TRAINS, ...GOODS_TRAINS]) lay(parts, flat, plan.line);
    // One row of piers carries both of the ring's tracks.
    this.ringWay = new MetroWay(this.metro.looks, { centre: METRO_SPINE, from: 0, to: METRO_SPINE.total, half: () => RING_HALF, tracks: METRO_LINES });
    this.group.add(this.ringWay.group);
    this.shuttleWay = new MetroWay(this.metro.looks, { centre: SHUTTLE_OUT, from: 0, to: SHUTTLE_OUT.total, half: () => RING_HALF, tracks: [SHUTTLE_OUT] });
    this.group.add(this.shuttleWay.group);
    const stone = new Shape();
    const inStation = (x: number, z: number) => STATION_FOOTPRINTS.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
    for (const at of [...piers(METRO_SPINE), ...piers(SHUTTLE_OUT)].filter((p) => !inStation(p.x, p.z))) {
      pier(stone, { ...frameAt(METRO_SPINE, 0), x: at.x, y: at.y, z: at.z, yaw: at.yaw, right: [-Math.cos(at.yaw), Math.sin(at.yaw)] }, -2.62, 0, RING_HALF * 0.72, 1.3, 0.62);
      this.solids.push({ minX: at.x - 0.8, maxX: at.x + 0.8, minZ: at.z - 0.8, maxZ: at.z + 0.8 });
    }
    const columns = new Mesh(stone.build(), this.metro.looks.concrete);
    columns.castShadow = columns.receiveShadow = true;
    this.group.add(columns);
    pillars(parts, this.solids, LONG_TRAINS[1]!.line, 3);
    parts.into(this.group, false);
    this.group.add(flat.into(this.plainTrack, false));
  }

  /** Lays the modelled track, with its overhead wire and poles, along every line on the ground. */
  private async loadTrack(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    const scene = (await loader.loadAsync(`${base}/models/rail/track.glb`)).scene;
    const beds: Matrix4[] = [];
    const wires: Matrix4[] = [];
    const poles: Matrix4[] = [];
    const up = new Vector3(0, 1, 0);
    const one = new Vector3(1, 1, 1);
    for (const plan of [...LONG_TRAINS, ...GOODS_TRAINS]) {
      // No wire in the port: the cranes lift across it.
      const wired = !plan.id.startsWith('goods');
      for (let s = TRACK_PIECE / 2, n = 0; s < plan.line.total; s += TRACK_PIECE, n++) {
        const at = along(plan.line, s);
        if (at.y > 0.3 || overCrossing(at.x, at.z, TRACK_PIECE / 2)) continue;
        const place = new Matrix4().compose(new Vector3(at.x, GROUND, at.z), new Quaternion().setFromAxisAngle(up, at.yaw), one);
        beds.push(place);
        if (!wired) continue;
        wires.push(place);
        const x = at.x + Math.cos(at.yaw) * -3.4;
        const z = at.z - Math.sin(at.yaw) * -3.4;
        if (n % 4 === 0 && !taken(x, z)) poles.push(place);
      }
    }
    for (const [name, places] of [['Track', beds], ['Wire', wires], ['Pole', poles]] as const) {
      const part = scene.getObjectByName(name) as Mesh;
      // In stretches, so that track out of sight is not drawn.
      for (let first = 0; first < places.length; first += TRACK_STRETCH) {
        const stretch = places.slice(first, first + TRACK_STRETCH);
        const mesh = new InstancedMesh(part.geometry, part.material, stretch.length);
        stretch.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }
    this.group.remove(this.plainTrack);
  }

  private sign(text: string[], x: number, y: number, z: number, turn: number, width: number, height: number, colour = '#8a3b2a', ink?: string) {
    const made = board(width, height, text, colour, ink);
    made.mesh.position.set(x, y, z);
    made.mesh.rotation.y = turn;
    this.group.add(made.mesh);
    return made;
  }

  private buildStations() {
    const parts = new Parts();
    // A Kerala platform shelter: a pitched roof of red tile on painted iron columns.
    const canopy = (minX: number, maxX: number, z: number, width: number, y = 0) => {
      for (let x = minX + 3; x < maxX - 2; x += 6) {
        parts.span(0x2f5d50, x, x + 0.22, y, y + 3.5, z - 0.11, z + 0.11);
        parts.span(0x2f5d50, x, x + 0.22, y + 3.3, y + 3.5, z - width / 2 + 0.3, z + width / 2 - 0.3);
      }
      const x = (minX + maxX) / 2;
      const pitch = 0.36;
      const slope = width / 2 / Math.cos(pitch) + 0.25;
      for (const side of [-1, 1]) {
        const cz = z + side * (width / 4);
        const cy = y + 3.5 + (Math.tan(pitch) * width) / 4;
        parts.box(0xb5523b, x, cy, cz, maxX - minX, 0.12, slope, 0, -side * pitch);
        // Rows of tiles down the slope.
        for (let tx = minX + 0.6; tx < maxX - 0.3; tx += 1.2) parts.box(0x9c4330, tx, cy + 0.08, cz, 0.18, 0.06, slope, 0, -side * pitch);
        // The carved board under the eaves.
        parts.span(0xf0e9d6, minX, maxX, y + 3.3, y + 3.55, z + side * (width / 2 + 0.1) - 0.04, z + side * (width / 2 + 0.1) + 0.04);
      }
      parts.span(0x7a3324, minX, maxX, y + 3.5 + Math.tan(pitch) * (width / 2) - 0.02, y + 3.7 + Math.tan(pitch) * (width / 2), z - 0.15, z + 0.15);
    };
    // Platforms 2 and 3; platform 1 and the station building are part of the district.
    PLATFORMS.slice(1).forEach((p, i) => {
      parts.span(0xd8cfc0, p.minX, p.maxX, GROUND, 0.2, p.minZ, p.maxZ);
      for (const edge of [p.minZ + 0.35, p.maxZ - 0.55]) parts.span(0xe6b832, p.minX, p.maxX, 0.2, 0.21, edge, edge + 0.2);
      canopy(p.minX + 8, p.maxX - 8, (p.minZ + p.maxZ) / 2, 3);
      this.sign([`PLATFORM ${i + 2}`], 104, 3.3, p.maxZ - 0.3, 0, 4, 0.7, '#16323a');
    });
    this.sign(['KAIRO CENTRAL STATION'], 104, 5.3, -83.85, 0, 16, 1.3, NAME_BOARD, NAME_INK);
    this.sign(['KAIRO CENTRAL STATION'], 104, 5.3, -96.15, Math.PI, 16, 1.3, NAME_BOARD, NAME_INK);

    // The West Line's halts.
    for (const { name, platform: p, x } of HALTS) {
      parts.span(0x8d8478, p.minX, p.maxX, -0.8, 0.16, p.minZ, p.maxZ);
      parts.span(0xd8cfc0, p.minX, p.maxX, GROUND, 0.2, p.minZ, p.maxZ);
      parts.span(0xe6b832, p.minX, p.maxX, 0.2, 0.21, p.minZ + 0.35, p.minZ + 0.55);
      canopy(p.minX + 14, p.maxX - 14, p.maxZ - 2, 3);
      for (const turn of [0, Math.PI]) this.sign([name.toUpperCase()], x, 2.6, p.maxZ - 0.55, turn, 9, 1, NAME_BOARD, NAME_INK);
    }
    for (const plan of LONG_TRAINS) {
      for (const signal of plan.signals ?? []) {
        const at = along(plan.line, signal.s);
        // On the driver's right.
        const side = 2.8 * signal.dir;
        const x = at.x - Math.cos(at.yaw) * side;
        const z = at.z + Math.sin(at.yaw) * side;
        parts.span(0x33373d, x - 0.1, x + 0.1, GROUND, 3.4, z - 0.1, z + 0.1);
        parts.span(0x14161a, x - 0.25, x + 0.25, 3.4, 4.1, z - 0.25, z + 0.25);
        const material = new MeshBasicMaterial({ color: 0xff2d20, toneMapped: false });
        const lamp = new Mesh(new SphereGeometry(0.34, 8, 6), material);
        lamp.position.set(x, 3.75, z);
        this.group.add(lamp);
        this.signalLamps.push({ material, train: plan.id, signal });
      }
    }

    const island = ISLAND_PLATFORM;
    parts.span(0x8d8478, island.minX, island.maxX, -1.2, 0.16, island.minZ, island.maxZ);
    parts.span(0xd8cfc0, 327.2, island.maxX, GROUND, 0.2, island.minZ, island.maxZ);

    parts.span(0x2c6e7a, 331.8, 334.4, 3.8, 4, 38, 62);
    for (let z = 36; z < 66; z += 9) parts.span(0x33373d, 333, 333.25, 0, 3.8, z, z + 0.25);
    this.sign(['CONTRIBUTOR ISLAND', 'STATION'], 336.6, 2.6, 50, -Math.PI / 2, 8, 1.8);

    // Metro: a deck by the tracks, a stair tower at the door and the name over it.
    for (const m of METRO_STOPS) {
      const [sx, sz] = m.at;
      const { x, z } = m.entrance;
      parts.box(0x9a9ca0, (sx + x) / 2, METRO_HEIGHT - 0.55, (sz + z) / 2, 3, 0.25, Math.hypot(sx - x, sz - z), Math.atan2(sx - x, sz - z));
      const bx = x + Math.sign(x - sx) * 1.8;
      const bz = z + Math.sign(z - sz) * 1.8;
      parts.span(0x2c6e7a, bx - 1.2, bx + 1.2, 0, METRO_HEIGHT + 3, bz - 1.2, bz + 1.2);
      parts.span(0xe6b832, bx - 1.5, bx + 1.5, METRO_HEIGHT + 3, METRO_HEIGHT + 3.3, bz - 1.5, bz + 1.5);
      this.solids.push({ minX: bx - 1.2, maxX: bx + 1.2, minZ: bz - 1.2, maxZ: bz + 1.2 });
      for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        this.sign(['METRO', m.name.toUpperCase()], bx + Math.sin(turn) * 1.23, 3.4, bz + Math.cos(turn) * 1.23, turn, 2.3, 1.4, '#1f4e79');
      }
    }
    // Each metro stop's station house, its name over the front, and solid for people and cars.
    for (const h of STATION_HALLS) {
      parts.box(0xd8cfc0, h.x, 3, h.z, 9, 6, 7, h.yaw);
      parts.box(0x2c6e7a, h.x, 6.25, h.z, 9.6, 0.5, 7.6, h.yaw);
      this.sign([h.name.toUpperCase(), 'STATION'], h.x + h.ux * 3.6, 4.5, h.z + h.uz * 3.6, h.yaw, 6, 1.4, '#1f4e79');
      this.solids.push(h.aabb);
    }
    // The outside station on the west side of the line: a platform on the track, a hall beside it.
    const deck = along(SHUTTLE_OUT, OUTSIDE_S).y;
    const { x: sx, z: sz } = OUTSIDE_STATION;
    parts.box(0x9a9ca0, sx, deck - 0.55, sz, 6, 0.25, 30, 0);
    parts.box(0xd8cfc0, -273, 3, sz - 2, 13, 6, 26, 0);
    parts.box(0x2c6e7a, -273, 6.25, sz - 2, 13.6, 0.5, 26.6, 0);
    this.sign(['AIRPORT', 'GATE'], -266.2, 4.5, sz - 2, Math.PI / 2, 4, 1.2, '#1f4e79');
    this.solids.push({ minX: -279.5, maxX: -266.5, minZ: sz - 15, maxZ: sz + 11 });
    // The connector from the hall's north side to the public walkway.
    parts.box(0xcfc8b8, -265, 0.08, (sz - 15 + -585) / 2, 2.2, 0.16, Math.abs(-585 - (sz - 15)));
    // Public walkway to the airport, two lanes, along the road that comes out of the fence to the terminal forecourt.
    for (const [z, colour] of [[-585.6, 0xcfc8b8], [-584.4, 0xb8b1a1]] as const) parts.box(colour, -129, 0.08, z, 274, 0.16, 1.1);
    this.sign(['TO AIRPORT', 'ENTRANCE'], -92, 3, -583.4, 0, 3.2, 1.1, '#1f4e79');
    // Staff walkway: two lanes, raised to the second floor level, from the station north past the fence
    // and east along the north side of the rail, to the terminal's upper gallery. Staff only.
    for (const [x, colour] of [[-262.4, 0x6f7a81], [-261.6, 0x8a8f96]] as const) parts.box(colour, x, 5.2, (sz - 652) / 2, 0.55, 0.4, Math.abs(sz - -652));
    for (const [z, colour] of [[-652.4, 0x6f7a81], [-651.6, 0x8a8f96]] as const) parts.box(colour, -191, 5.2, z, 142, 0.4, 0.55);
    this.sign(['AIRPORT STAFF', 'ONLY'], -200, 7.8, -651.6, 0, 4.5, 1.1, '#8a3b2a');
    // The shuttle's second-floor platform inside the terminal, and its sign.
    parts.box(0x9a9ca0, (RAIL_HALL.minX + RAIL_HALL.maxX) / 2, UPPER.y - 0.15, RAIL_HALL.z, RAIL_HALL.maxX - RAIL_HALL.minX, 0.3, RAIL_HALL.halfWidth * 2);
    this.sign(['AIRPORT', 'SHUTTLE'], -80, UPPER.y + 3, RAIL_HALL.z - RAIL_HALL.halfWidth + 0.3, 0, 2.3, 1.4, '#1f4e79');
    // The hub's second-floor deck for the ring: a deck on two cross-beams, each beam on a pair of pillars outside the hall.
    // The deck follows the ring's path through the hub, one box a segment.
    const hub = HUB_DECK;
    for (let i = 1; i < hub.span.length; i++) {
      const [[ax, az], [bx, bz]] = [hub.span[i - 1]!, hub.span[i]!];
      parts.box(0x9a9ca0, (ax + bx) / 2, (hub.bottom + hub.top) / 2, (az + bz) / 2, 2 * hub.half, hub.top - hub.bottom, Math.hypot(bx - ax, bz - az) + 0.2, Math.atan2(bx - ax, bz - az));
    }
    for (const b of hub.beams) {
      parts.span(0x6f7a81, b.x - 0.6, b.x + 0.6, hub.beamBottom, hub.bottom, b.z[0], b.z[1]);
      for (const z of hub.pillarZ) parts.span(0x6f7a81, b.x - 0.4, b.x + 0.4, 0, hub.beamBottom, z - 0.4, z + 0.4);
    }
    const end = hub.endBeam;
    parts.span(0x6f7a81, end.x[0], end.x[1], hub.beamBottom, hub.bottom, end.z - 0.6, end.z + 0.6);
    for (const x of end.x) parts.span(0x6f7a81, x - 0.4, x + 0.4, 0, hub.beamBottom, end.z - 0.4, end.z + 0.4);
    // The way up to the deck: a stair north of the hall on pillars, and a glass lift tower on the south side.
    const central = STATIONS.find((s) => s.id === 'm1-central')!;
    const [cx, cz, way] = [central.x, central.z, HUB_WAY];
    const rise = way.deckTop - FLOOR, run = way.topV - way.footV;
    const height = (v: number) => FLOOR + (rise * (v - way.footV)) / run;
    const mid = (way.footV + way.topV) / 2;
    parts.box(0x9a9ca0, cx, height(mid) - 0.2, cz + mid, 2 * way.stairU, 0.4, Math.hypot(run, rise), 0, Math.atan2(rise, run));
    for (let v = way.footV + 0.5; v < way.topV; v += 0.5) parts.span(0xe2ddd0, cx - way.stairU, cx + way.stairU, height(v) - 0.05, height(v) + 0.02, cz + v - 0.2, cz + v + 0.2);
    for (const v of [-40, -32, -24, -16]) parts.span(0x6f7a81, cx - 0.3, cx + 0.3, 0, height(v) - 0.4, cz + v - 0.3, cz + v + 0.3);
    const L = way.lift;
    parts.span(0xbfe3ea, cx + L.u0, cx + L.u1, FLOOR, way.deckTop, cz + L.v0, cz + L.v1);
    parts.span(0x33373d, cx + L.u0, cx + L.u1, way.deckTop, way.deckTop + 0.2, cz + L.v0, cz + L.v1);
    // Central's escalator pair: each a flight of steps in its lane, with a handrail either side.
    for (const e of ESCALATORS) {
      const height = (u: number) => FLOOR + ((PLATFORM.top - FLOOR) * (u - e.foot)) / (e.top - e.foot);
      for (let u = Math.min(e.foot, e.top); u < Math.max(e.foot, e.top) - 0.01; u += 0.5) {
        const [from, to] = [cx + u, cx + Math.min(u + 0.5, Math.max(e.foot, e.top))];
        const top = height(u + 0.25);
        parts.span(0xe2ddd0, from, to, FLOOR, top, cz + e.v0, cz + e.v1);
        for (const v of [e.v0 - 0.15, e.v1 + 0.15]) parts.span(0x33373d, from, to, top + 0.95, top + 1.05, cz + v - 0.04, cz + v + 0.04);
      }
    }
    // The lift car, which moves up and down inside the glass.
    this.hubCar = new Mesh(new BoxGeometry(L.u1 - L.u0 - 0.2, 2.4, L.v1 - L.v0 - 0.2), new MeshStandardMaterial({ color: 0xd8dde2 }));
    this.hubCar.position.set(cx + (L.u0 + L.u1) / 2, FLOOR + 1.2, cz + (L.v0 + L.v1) / 2);
    this.group.add(this.hubCar);
    parts.into(this.group);

    // Departures for the three long platforms.
    const eta = (id: string) => {
      const train = this.sim.trains.find((t) => t.plan.id === id)!;
      if (train.stop === 0 && train.phase !== 'running') return train.held ? 'WAITING' : 'BOARDING';
      return `${Math.ceil(this.sim.eta(train, 0) / 10) * 10} SEC`;
    };
    const lines = () => ['DEPARTURES', `1  WEST LINE  ${eta('west')}`, `2  ISLAND EXPRESS  ${eta('express')}`, `3  ISLAND LOCAL  ${eta('local')}`];
    const made = this.sign(['DEPARTURES'], central.x - 3, 2.7, central.z + 0.6, 0, 8, 2.6, '#16323a');
    this.boards.push({ write: made.write, lines, shown: '' });
    for (const x of [central.x - 6.5, central.x + 0.5]) {
      const post = new Mesh(new BoxGeometry(0.16, 1.4, 0.15), new MeshStandardMaterial({ color: 0x33373d }));
      post.position.set(x, 0.8, central.z + 0.55);
      this.group.add(post);
    }
  }

  private buildCrossing({ id, box }: (typeof CROSSINGS)[number]) {
    const parts = new Parts();
    const lamp = (x: number, z: number) => {
      const material = new MeshBasicMaterial({ color: 0x3a1512, toneMapped: false });
      const mesh = new Mesh(new SphereGeometry(0.22, 8, 6), material);
      mesh.position.set(x, 1.75, z);
      this.group.add(mesh);
      this.crossingLamps.push({ material, id });
    };
    // Each arm reaches the middle of the road.
    const pieces = Math.round(((box.maxX - box.minX) / 2 + 0.85) / 1.15);
    for (const [x, reach] of [[box.minX - 0.85, 1], [box.maxX + 0.85, -1]] as const) {
      for (const z of [box.maxZ + BARRIER_OFFSET, box.minZ - BARRIER_OFFSET]) {
        parts.span(0x33373d, x - 0.14, x + 0.14, GROUND, 1.4, z - 0.14, z + 0.14);
        const arm = new Parts();
        for (let part = 0; part < pieces; part++) {
          arm.box(part % 2 ? 0xf0e9d6 : 0xc4452f, reach * (part + 0.5) * 1.15, 0, 0, 1.15, 0.16, 0.12);
        }
        const pivot = arm.into(new Group(), false);
        pivot.position.set(x, 1.25, z);
        this.group.add(pivot);
        this.arms.push({ pivot, up: reach * Math.PI / 2, id });
        lamp(x, z - 0.2);
        lamp(x, z + 0.2);
      }
    }
    parts.into(this.group);
  }

  /** The quay cranes, placed where the wagons of a goods train come to rest. */
  private readonly port = new PortOps(wagonsAtQuay());

  private buildTrains() {
    this.group.add(this.port.group);
    this.solids.push(...this.port.solids);
    for (const train of this.sim.trains) {
      if (this.metro.trains.includes(train)) continue; // it draws its own
      const metro = train.plan.id.startsWith('metro') || train.plan.id.startsWith('shuttle');
      const [engine, coach] = LIVERY[service(train.plan.id)] ?? [0, 0];
      const goods = train.plan.id.startsWith('goods');
      const count = metro ? 2 : 4;
      const each = (train.plan.length - (count - 1)) / count;
      const cars = Array.from({ length: count }, (_, i) =>
{
        const offset = train.plan.length / 2 - each / 2 - i * (each + 1);
        if (metro) {
          const car = this.metro.cars.build({ length: each, cabAt: i ? -1 : 1, pantograph: i === 0 });
          car.display?.write(train.plan.name);
          return { group: car.group, doors: [], offset, metro: car };
        }
        return goods && i > 0 ? wagon(each, offset, [0xc4452f, 0x2c6e7a, 0x6b8f4e][i - 1]!)
          : carriage(i === 0 ? engine : coach, each, offset);
      });
      for (const car of cars) this.group.add(car.group);
      if (goods) {
        // The locomotive has no passenger doors.
        for (const door of cars[0]!.doors.splice(0)) cars[0]!.group.remove(door);
        for (const car of cars.slice(1)) {
          const stop = train.plan.stops[1]!;
          this.port.watch({ train, x: along(train.plan.line, stop.s + car.offset).x, cargo: car.cargo! });
        }
      }
      this.trains.push({ train, cars });
    }
  }

  /** Set while the player drives. */
  cab: CabDrive | null = null;
  private cabAt = '';

  /** Swaps the plain carriages for the modelled ones; if a model will not load, they stay. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    void this.loadTrack(loader, base).catch((error) => console.warn('KAIRO: keeping the plain track', error));
    const files = new Map<string, Promise<Object3D>>();
    const model = (name: string) => {
      if (!files.has(name)) files.set(name, loader.loadAsync(`${base}/models/trains/train-${name}.glb`).then((g) => g.scene));
      return files.get(name)!;
    };
    for (const { train, cars } of this.trains) {
      if (cars[0]!.metro) continue;
      const goods = train.plan.id.startsWith('goods');
      const [end, middle] = MODELS[service(train.plan.id)]!;
      const length = (train.plan.length - (cars.length - 1)) / cars.length;
      try {
        for (const [i, car] of cars.entries()) {
          const body = (await model(i === 0 || (i === cars.length - 1 && !goods) ? end : middle)).clone(true);
          const size = new Box3().setFromObject(body);
          body.scale.set(MODEL_SCALE, MODEL_SCALE, length / (size.max.z - size.min.z));
          body.position.y = 0.3 - size.min.y * MODEL_SCALE;
          body.traverse((o) => {
            if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
          });
          // The plain body goes; the sliding doors stay, moved out to the model's sides.
          for (const child of [...car.group.children]) if (!car.doors.includes(child as Mesh) && child !== car.cargo) car.group.remove(child);
          const side = ((size.max.x - size.min.x) / 2) * MODEL_SCALE + 0.02;
          for (const door of car.doors) door.position.x = Math.sign(door.position.x) * side;
          car.group.add(body);
          car.body = body;
        }
      } catch (error) {
        console.warn('KAIRO: keeping the plain carriages', error);
      }
    }
  }

  get riding() {
    return this.ride !== null || this.cab !== null || this.metro.aboard;
  }

  /** The long train the player could take the controls of at this station. */
  drivable(station: string | null): Train | null {
    if (!station || this.riding) return null;
    const service = this.service(station);
    return service?.open && !service.train.plan.id.startsWith('metro') ? service.train : null;
  }

  takeControls(station: string | null): boolean {
    const train = this.drivable(station);
    if (!train) return false;
    this.cab = new CabDrive(this.sim, train, this.touch);
    this.cabAt = station!;
    return true;
  }

  /** Steps down from the cab; returns where to put the driver, or null if not at a station. */
  leaveControls(): Spot | 'aboard' | null {
    const { cab } = this;
    if (!cab?.canLeave) return null;
    if (this.metro.ride.driving) {
      // Out of the seat, but still in the train.
      cab.leave();
      this.cab = null;
      this.metro.ride.driving = false;
      return 'aboard';
    }
    const stop = cab.train.plan.stops[cab.train.stop]!;
    cab.leave();
    this.cab = null;
    return this.exit(stop.id);
  }

  /** The driver's eye, just ahead of the leading end. */
  get driverEye() {
    if (!this.cab) return null;
    const { train } = this.cab;
    if (this.metro.ride.driving) return this.metro.eye(train);
    const at = along(train.plan.line, train.s + (train.plan.length / 2 + 0.3) * train.dir, this.at);
    return { x: at.x, y: at.y + 2.7, z: at.z, yaw: train.dir === 1 ? at.yaw : at.yaw + Math.PI };
  }

  /** Where the rider sits. */
  get seat() {
    const train = this.cab?.train ?? this.ride!.train;
    const at = along(train.plan.line, train.s, this.at);
    return { x: at.x, y: at.y + 2.2, z: at.z, yaw: train.dir === 1 ? at.yaw : at.yaw + Math.PI };
  }

  /** What to tell a rider. */
  get ridePrompt() {
    if (!this.ride) return '';
    // (A driver has the desk instead.)
    const { train, off } = this.ride;
    const standing = train.phase === 'running' ? train.stop : this.sim.upNext(train);
    const next = train.plan.stops[standing]!.name;
    return off || !(train.plan.id.startsWith('metro') || train.plan.id === 'west')
      ? `${train.plan.name}: getting off at ${next}`
      : `${train.plan.name}, next: ${next} — Press E to get off there`;
  }

  /** The platform or metro door a person is at, if any. */
  stationAt(p: Spot): string | null {
    const near = (s: Spot, reach = 3.5) => Math.hypot(p.x - s.x, p.z - s.z) < reach;
    const halt = HALTS.find((h) => near(h.spot, 6));
    if (halt) return halt.id;
    const platform = PLATFORM_SPOTS.findIndex((s) => near(s));
    if (platform >= 0) return `central-${platform + 1}`;
    if (near(ISLAND_SPOT, 5)) return 'island';
    return METRO_STOPS.find((m) => near(m.entrance))?.id ?? null;
  }

  /** A train standing with its doors open at a station, or the one due soonest. */
  service(station: string) {
    let best: { train: Train; index: number; seconds: number } | null = null;
    for (const train of this.sim.trains) {
      const index = train.plan.stops.findIndex((s) => s.id === station);
      if (index < 0) continue;
      const open = train.stop === index && train.phase === 'dwell';
      const seconds = open ? 0 : this.sim.eta(train, index);
      if (!best || seconds < best.seconds) best = { train, index, seconds };
    }
    return best && { ...best, open: best.train.stop === best.index && best.train.phase === 'dwell' };
  }

  /** Boards the train standing at `station`. */
  enter(station: string) {
    const service = this.service(station);
    if (this.riding || !service?.open) return false;
    this.ride = { train: service.train, off: false, left: false };
    this.sim.hurry(service.train);
    this.calls.push(`Welcome aboard the ${service.train.plan.name}.`);
    return true;
  }

  /** A metro rider asks to get off at the next stop. */
  alight() {
    if (this.ride) this.ride.off = true;
  }

  /** Gets the player off at once, wherever the train is: they are travelling elsewhere. */
  quit() {
    this.cab?.leave();
    this.cab = null;
    this.ride = null;
    this.metro.ride.forget();
  }

  /** The next announcement not yet heard, or null. */
  announcement(): string | null {
    return this.calls.shift() ?? this.metro.announcement();
  }

  private hasSpot(stop: string): boolean {
    return stop.startsWith('central-') || stop === 'island' || HALTS.some((h) => h.id === stop)
      || STATIONS.some((s) => s.id === stop) || METRO_STOPS.some((m) => m.id === stop);
  }

  private exit(stop: string): Spot {
    if (stop.startsWith('central-')) return PLATFORM_SPOTS[Number(stop.slice(8)) - 1]!;
    if (stop === 'island') return ISLAND_SPOT;
    const halt = HALTS.find((h) => h.id === stop);
    if (halt) return halt.spot;
    // An M1 station: the platform beside its first door, where a driver put off the train is set down.
    const station = STATIONS.find((s) => s.id === stop);
    if (station) return besideDoor(station, 0);
    return METRO_STOPS.find((m) => m.id === stop)!.entrance;
  }

  /** Where a rider would be put down if the game closed now. */
  get safeSpot(): (Spot & { y?: number }) | null {
    if (this.metro.aboard) return this.metro.safeSpot;
    if (this.cab) return this.exit(this.cabAt);
    if (!this.ride) return null;
    const { stops } = this.ride.train.plan;
    return this.exit(stops[0]!.id);
  }

  /** The long trains' outlines and the pillars, for people and cars to stay out of. */
  boxes(): AABB[] {
    const boxes = [...this.solids];
    for (const { cars, train } of this.trains) {
      if (train.plan.id.startsWith('metro')) continue;
      for (const { group } of cars) {
        if (!group.visible || group.position.y > 1) continue;
        const alongX = Math.abs(Math.sin(group.rotation.y));
        const half = (LONG_LENGTH - 3) / 8;
        const x = 1.45 + (half - 1.45) * alongX;
        const z = half - (half - 1.45) * alongX;
        boxes.push({ minX: group.position.x - x, maxX: group.position.x + x, minZ: group.position.z - z, maxZ: group.position.z + z });
      }
    }
    return boxes;
  }

  /** True when a lowered crossing arm stops a vehicle moving from `now` to `pose`. */
  stops(pose: Footprint, now: Footprint): boolean {
    return barrierStops(pose, now, (id) => this.sim.crossings.get(id)!.barrier);
  }

  /**
   * `person` is the player on the ground; `vehicles` are the cars. Returns where to put the
   * rider on the step in which a ride ends.
   */
  update(dt: number, person: Spot | null, vehicles: readonly TrafficCar[], sky = { dark: 0, wet: 0 }): { spot: Spot; name: string } | null {
    this.time += dt;
    hubCab.update(dt);
    if (this.hubCar) this.hubCar.position.y = hubCab.y + 1.2;
    this.sky = sky;
    this.sim.step(dt, {
      person: this.riding ? null : person,
      fouled: (id) => vehicles.some((v) => fouls(v.position.x, v.position.z, VEHICLES[v.kind].halfExtents[2], id)),
    });
    this.port.update(dt, this.sim);
    let done: { spot: Spot; name: string } | null = null;
    this.sim.trains.forEach((train, i) => {
      if (train.phase === this.phases[i]) return;
      this.phases[i] = train.phase;
      const stop = train.plan.stops[train.stop]!;
      const mine = this.ride?.train === train;
      if (mine && train.phase === 'running') this.ride!.left = true;
      if (mine && train.phase === 'running') this.calls.push(`Next stop: ${stop.name}.`);
      if (mine && train.phase === 'dwell' && this.ride!.left) {
        const metro = train.plan.id.startsWith('metro');
        // The metro and the West Line call at many places: a rider says where to get off.
        const through = metro || train.plan.id === 'west';
        const end = train.plan.id === 'west' && (train.stop === 0 || train.stop === train.plan.stops.length - 1);
        if (!through || end || this.ride!.off) {
          done = { spot: this.exit(stop.id), name: stop.name };
          this.ride = null;
        }
      } else if (person && !this.ride && train.phase === 'closing' && !train.plan.id.startsWith('goods') && !this.metro.trains.includes(train)) {
        // Passengers hear the doors; goods trains have none.
        // Airport shuttle stops have no platform spot here; there is nothing to call out for them.
        if (this.hasSpot(stop.id)) {
          const exit = this.exit(stop.id);
          if (Math.hypot(person.x - exit.x, person.z - exit.z) < 20) this.calls.push('Doors closing.');
        }
      }
    });
    this.draw();
    return done;
  }

  /** Everything about the metro that is seen or heard, from where the player's eyes are. */
  show(dt: number, eye: { x: number; y: number; z: number }) {
    const driven = this.metro.ride.driving && this.cab ? this.cab : null;
    if (driven) this.metro.lights = driven.lights;
    this.metro.update(dt, eye, this.sky.dark, this.sky.wet, driven ? driven.notch / NOTCHES : null);
    this.ringWay?.update(eye.x, eye.z);
    this.shuttleWay?.update(eye.x, eye.z);
    for (const { cars } of this.trains) for (const car of cars) if (car.metro) {
      detail(car.metro, Math.hypot(car.group.position.x - eye.x, car.group.position.z - eye.z));
    }
  }

  private draw() {
    const at = this.at;
    for (const { train, cars } of this.trains) {
      for (const car of cars) {
        if (car.metro) {
          const on = carPose(train.plan.line, train.s, car.offset, car.metro.length);
          car.group.position.set(on.x, on.y, on.z);
          car.group.rotation.y = on.yaw;
          slideDoors(car.metro, train.doors, train.doors);
          dressCar(car.metro, train, true, this.time);
          continue;
        }
        along(train.plan.line, train.s + car.offset * train.dir, at);
        car.group.position.set(at.x, at.y, at.z);
        car.group.rotation.y = at.yaw;
        // The end carriages face outwards, whichever way the train is going.
        if (car.body) car.body.rotation.y = (car === cars[cars.length - 1]) !== (train.dir === -1) ? Math.PI : 0;
        const slide = train.doors * 0.85;
        for (const door of car.doors) door.position.z = door.userData.shut + Math.sign(door.userData.shut) * slide;
      }
    }
    for (const arm of this.arms) arm.pivot.rotation.z = arm.up * (1 - this.sim.crossings.get(arm.id)!.barrier);
    for (const { material, train: id, signal } of this.signalLamps) {
      const train = this.sim.trains.find((t) => t.plan.id === id)!;
      const beyond = (signal.s - train.s) * signal.dir;
      // Red until it has seen the train that is coming to it.
      material.color.setHex(train.dir === signal.dir && beyond > 0 && train.cleared?.has(signal) ? 0x2ee05a : 0xff2d20);
    }
    const flash = Math.floor(this.time * 2) % 2;
    this.crossingLamps.forEach(({ material, id }, i) => material.color.setHex(this.sim.crossings.get(id)!.closed && i % 2 === flash ? 0xff2d20 : 0x3a1512));
    for (const made of this.boards) {
      const lines = made.lines();
      const text = lines.join('|');
      if (text !== made.shown) {
        made.shown = text;
        made.write(lines);
      }
    }
  }
}

