import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  BufferAttribute,
  BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { stamp } from './stamp.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AIRPORT_LAND,
  AIRPORT_LINK,
  BEACH_LAND,
  HARBOUR_PIERS,
  HOSPITAL_LAND,
  PORT_LAND,
  RAILWAY_LAND,
  SHORES,
  shorePoint,
  type Land, ISLAND_PAD_LAND } from './land.ts';
import { HARBOUR_BOATS } from '../../data/moorings.ts';
import { CARGO_LAND, CARGO_ROAD, SHIP_Z } from '../../data/portPlan.ts';
import { ISLAND_TERMINAL_LAND, METRO_SOLIDS } from '../../data/metroPlan.ts';
import { HALL_LAND, STATION_WALLS } from '../../data/undergroundPlan.ts';
import { chunkDistance, chunkKey, type Chunk } from './WorldStreamer.ts';
import { AIR_WING, bayFittings, HANGAR, hangarFittings, HELIPORT } from '../../data/airportFleet.ts';
import {
  AIRSIDE_COLUMNS, APRON, BENCHES, bridgeAt, BRIDGE_FEET, CAR_PARK, CAROUSEL, COLUMN_FOOT, CONNECTORS, DESK, HALL_COLUMNS, HALL_TREES, HANGARS,
  ISLAND_APRON, ISLAND_BOARD, ISLAND_STAND, ISLAND_STRIP, KERB_TREES, LANDSIDE_COLUMNS, LAWN_TREES, MASTS, PARKED_VEHICLES, RUNWAY,
  SECURITY, SHOPS, STANDS, STAND_Z, TAXIWAY, TERMINAL, TOWER, BRIDGE_C, BAY_COLUMNS,
  FREIGHT_TERMINAL, GA, KERB_PILLARS, KERB_RAMP, MOVER, MOVER_POSTS, PARKED_CARS,
  CHECK_IN_ROW, CHECK_IN_ROWS, KIOSKS, ESCALATORS, GARDEN, GATE_DESKS, HALL_COLUMN_FOOT, LIFT, MEZZANINE_POSTS, PALMS, queues, TABLES, WINDOW_SEATS,
} from '../../data/airportPlan.ts';
import { holdLines, runwayNumbers, runwayPaint } from './runwayMarkings.ts';
import { BRIDGE, BRIDGE_CORNERS, WEST_PARK_LAND } from './land.ts';
import { AIRPORT_ROAD, CARGO_LINK, CITY_STREETS, FILLET_PADS, FORECOURT, MAIN_ROAD, PADS, QUARTER_ROAD } from '../../data/roadPlan.ts';
import { buildRoads, buildSignPosts } from './Roads.ts';
import { type Board, lettering } from './city/Boards.ts';
import { cityStreets, downtown, uptown } from './city/City.ts';
import { rect, Walls } from './city/Facade.ts';
import { PARKED_BIKES, TREES } from '../../data/sceneryPlan.ts';
import { FERRY_DOOR, FERRY_GANGWAY, FERRY_SEAT } from '../transport/TransportManager.ts';

/**
 * The outer districts: hospital, railway station, airport, beach, port and harbour.
 * Everything is built in code, directly in metres. Placeholder art: flat colours.
 */

/** Where each place is on the map; the point is open ground beside it. */
export const LANDMARKS = [
  { id: 'hospital', x: -72, z: -33 },
  { id: 'station', x: 14, z: -101 },
  { id: 'airport', x: 18, z: -594 },
  { id: 'beach', x: 10, z: 40 },
  { id: 'harbourfront', x: 87, z: 8 },
  { id: 'port', x: 300, z: -272 },
  { id: 'business', x: 12, z: -333 },
  { id: 'market', x: 14, z: -188 },
  { id: 'uptown', x: -85, z: -345 },
  { id: 'civic', x: -85, z: -455 },
  { id: 'marina', x: -204, z: -350 },
];

import { drawnShore } from './look/Coast.ts';
import { GROUND_ORDER, groundMaterial, markSurface, surfaceOf } from './look/Ground.ts';
import { BEACH_DUNES, PARK_HILL, moundSurface, terrainHeight, type Mound } from './terrain.ts';
import { KIT_SURFACES, pbrSurface, worldUvs } from './PbrSurface.ts';

/** Roads, as the areas they cover. Their shape is planned in `data/roadPlan.ts` and drawn in `Roads.ts`. */
export const DISTRICT_ROADS: Land[] = [
  { ...MAIN_ROAD, maxX: QUARTER_ROAD.minX }, // west, past the hospital to the west park
  { ...MAIN_ROAD, minX: QUARTER_ROAD.maxX }, // east, through the old harbour to the bridge
  { ...CARGO_LINK, minZ: -279 }, // from the main road, over the railway and out to the cargo port
  { minX: 151, maxX: 300, minZ: -289, maxZ: -279 },
  AIRPORT_ROAD, // north, over the level crossing
  FORECOURT,
  ...CITY_STREETS,
];

/** Plain asphalt without markings: turning areas, junction mouths and rounded corners. */
export const ROAD_PADS: Land[] = [...PADS, ...FILLET_PADS];

/** Solid things, as footprints with a height. The walker, cars and camera stay outside them. */
export type Solid = { name: string; minX: number; maxX: number; minZ: number; maxZ: number; height: number; color?: number | undefined; drawn?: boolean | undefined };

/** Largest side of one collision box; navigation and physics skip anything bigger. */
const HULL = 28;
const GROUND = 0.155;
/** Parts no higher than this are ground, which stays when its chunk is far away. */
const GROUND_TOP = 0.35;

type District = {
  name: string;
  build: (kit: Kit) => void;
};

/** Collects coloured parts and merges them into one mesh per colour. */
/** A cube of side 1. Every box is stamped from it: thousands are built while the player waits to start. */
const CUBE = new BoxGeometry(1, 1, 1).toNonIndexed();
/** Columns of radius 1 and height 1, by their number of sides. */
const COLUMNS = new Map<number, BufferGeometry>();

export class Kit {
  readonly parts = new Map<number, BufferGeometry[]>();
  /** Building bodies: always drawn, however far away. */
  readonly walls = new Walls();
  readonly boards: Board[] = [];
  /** Other parts that belong to the skyline, such as domes. */
  readonly landmarks: BufferGeometry[] = [];
  readonly solids: Solid[] = [];
  /** Dressing that can wait until the game has started, and where it stands. */
  readonly waiting: { x: number; z: number; draw: (kit: Kit) => void }[] = [];

  /** Planting, parked cars, balconies: drawn when their chunk is filled. Give `solid`s and walls at once instead. */
  later(x: number, z: number, draw: (kit: Kit) => void) {
    this.waiting.push({ x, z, draw });
  }

  add(color: number, geometry: BufferGeometry) {
    const list = this.parts.get(color) ?? [];
    if (geometry.index) {
      list.push(geometry.toNonIndexed());
      geometry.dispose();
    } else list.push(geometry);
    this.parts.set(color, list);
  }

  /** A part that stays in view from anywhere. */
  big(color: number, geometry: BufferGeometry) {
    this.landmarks.push(paint(geometry.index ? geometry.toNonIndexed() : geometry, color));
  }

  /** A box from its footprint and the heights of its underside and top. */
  box(color: number, minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number) {
    const corners = CUBE.getAttribute('position').array.slice();
    for (let i = 0; i < corners.length; i += 3) {
      corners[i] = corners[i]! < 0 ? minX : maxX;
      corners[i + 1] = corners[i + 1]! < 0 ? y0 : y1;
      corners[i + 2] = corners[i + 2]! < 0 ? minZ : maxZ;
    }
    // The normals and texture coordinates are the cube's own, shared by all boxes.
    this.add(color, new BufferGeometry()
      .setAttribute('position', new BufferAttribute(corners, 3))
      .setAttribute('normal', CUBE.getAttribute('normal'))
      .setAttribute('uv', CUBE.getAttribute('uv')));
  }

  flat(color: number, a: Land, top: number) {
    this.box(color, a.minX, a.maxX, top - 0.02, top, a.minZ, a.maxZ);
  }

  post(color: number, x: number, z: number, y0: number, y1: number, radius: number, sides = 8) {
    let column = COLUMNS.get(sides);
    if (!column) COLUMNS.set(sides, column = new CylinderGeometry(1, 1, 1, sides).toNonIndexed());
    this.add(color, stamp(column, x, (y0 + y1) / 2, z, [radius, y1 - y0, radius]));
  }

  /** `drawn` when its walls are always in view, so that it needs no silhouette. */
  solid(name: string, minX: number, maxX: number, minZ: number, maxZ: number, height: number, color?: number, drawn?: boolean) {
    this.solids.push({ name, minX, maxX, minZ, maxZ, height, color, drawn });
  }

  /** A walled building: rows of windows on all four sides, bands between the floors and a roof edge. */
  building(name: string, color: number, roof: number, minX: number, maxX: number, minZ: number, maxZ: number, storeys: number) {
    const top = GROUND + storeys * 3.3;
    this.walls.prism({ wall: color, glass: 0x4a6472, bay: 3, storey: 3.3, open: [0.6, 0.62], bars: 1 }, rect(minX, maxX, minZ, maxZ), GROUND, top, { roof: 0x94938d });
    for (let s = 1; s <= storeys; s++) {
      const [y, out] = [GROUND + s * 3.3, s === storeys ? 0.3 : 0.12];
      this.box(s === storeys ? roof : 0xe9e5dc, minX - out, maxX + out, y - 0.1, y + (s === storeys ? 0.4 : 0.1), minZ - out, maxZ + out);
    }
    this.solid(name, minX, maxX, minZ, maxZ, top, color, true);
  }

  door(x: number, z: number, facing: 1 | -1, width = 2.4) {
    this.box(0x2b2f33, x - width / 2, x + width / 2, GROUND, GROUND + 2.4, z + (facing < 0 ? -0.12 : 0), z + (facing < 0 ? 0 : 0.12));
  }

  palm(x: number, z: number) {
    this.later(x, z, (kit) => {
      kit.post(0x7a5533, x, z, GROUND, 4.2, 0.16);
      for (let i = 0; i < 7; i++) {
        kit.add(0x3f7d3a, new ConeGeometry(0.22, 2.1, 4).scale(1, 1, 0.3).rotateZ(-Math.PI / 2 - 0.3)
          .translate(1, -0.2, 0).rotateY((i * Math.PI * 2) / 7).translate(x, 4.3, z));
      }
    });
    this.solid('PROP_Palm', x - 0.3, x + 0.3, z - 0.3, z + 0.3, 3);
  }

  car(x: number, z: number, body: number, stripe?: number) {
    this.box(body, x - 2.2, x + 2.2, 0.6, 1.5, z - 1, z + 1);
    this.box(0x35586b, x - 1.1, x + 1.3, 1.5, 2.1, z - 0.95, z + 0.95);
    this.box(body, x - 1.1, x + 1.3, 2.1, 2.2, z - 0.98, z + 0.98);
    if (stripe !== undefined) this.box(stripe, x - 2.22, x + 2.22, 0.95, 1.2, z - 1.02, z + 1.02);
    for (const dx of [-1.4, 1.4]) for (const dz of [-1, 1]) {
      this.add(0x1f2124, new CylinderGeometry(0.4, 0.4, 0.25, 10).rotateX(Math.PI / 2).translate(x + dx, 0.56, z + dz));
    }
    this.solid('PROP_Car', x - 2.3, x + 2.3, z - 1.1, z + 1.1, 2.2);
  }

  boat(x: number, z: number, hull: number, length: number, sail: boolean) {
    this.box(hull, x - 1.2, x + 1.2, -0.45, 0.45, z - length / 2, z + length / 2);
    this.add(hull, new ConeGeometry(1.7, 2.4, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(x, 0, z + length / 2 + 1.1));
    this.box(0xf0e9d6, x - 0.8, x + 0.8, 0.45, 1.2, z - length / 4, z);
    if (sail) {
      this.post(0x7a5533, x, z + 0.8, 0.45, 7, 0.08);
      this.add(0xf5f1e6, new ConeGeometry(1.5, 4.8, 3).scale(0.08, 1, 1).translate(x, 4, z + 0.8));
    } else {
      this.box(0x35586b, x - 0.82, x + 0.82, 0.8, 1.05, z - length / 4 - 0.02, z + 0.02);
    }
  }

  meshes(): Mesh[] {
    const materials: Mesh[] = [];
    for (const [color, geometries] of this.parts) {
      const surface = KIT_SURFACES.get(color);
      const merged = mergeGeometries(geometries);
      const material = surface
        ? pbrSurface(surface.set, { colour: 0xffffff, roughness: 0.9 })
        : new MeshStandardMaterial({ color, roughness: 0.85 });
      if (surface) worldUvs(merged, surface.metres);
      const mesh = new Mesh(merged, material);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      geometries.forEach((g) => g.dispose());
      materials.push(mesh);
    }
    return materials;
  }
}

/** The raised ground of a district: a stone base with its surface colour on top. */
function ground(kit: Kit, land: Land, surface: number) {
  kit.box(0x8a8378, land.minX, land.maxX, -0.8, 0.1, land.minZ, land.maxZ);
  kit.box(surface, land.minX, land.maxX, 0.1, GROUND, land.minZ, land.maxZ);
}

/** The cargo road: one wide lane each way. */
function cargoRoad(kit: Kit, a: Land) {
  // A hair under the main road's asphalt, which its mouth overlaps.
  kit.flat(0x43464b, a, 0.184);
  const along = a.maxX - a.minX > a.maxZ - a.minZ;
  const [from, to] = along ? [a.minX, a.maxX] : [a.minZ, a.maxZ];
  const mid = along ? (a.minZ + a.maxZ) / 2 : (a.minX + a.maxX) / 2;
  const line = (color: number, offset: number, start: number, end: number) => {
    const c = mid + offset;
    if (along) kit.box(color, start, end, 0.185, 0.195, c - 0.07, c + 0.07);
    else kit.box(color, c - 0.07, c + 0.07, 0.185, 0.195, start, end);
  };
  for (const offset of [-4.5, 4.5]) line(0xf0ede4, offset, from, to);
  for (let at = from + 2; at + 3 < to; at += 7.5) line(0xe6b832, 0, at, at + 3);
}

function hospital(kit: Kit) {
  ground(kit, HOSPITAL_LAND, 0xd8cfc0);
  kit.flat(0x739c58, { minX: -112, maxX: -22, minZ: -8, maxZ: 19 }, 0.165);
  kit.building('BLD_Hospital', 0xf2f1ec, 0xb9c3c8, -92, -52, -30, -12, 4);
  kit.building('BLD_HospitalWing', 0xe4ecee, 0xb9c3c8, -104, -92, -28, -16, 2);
  kit.door(-72, -30, -1, 4);
  // Entrance canopy and the red cross over it.
  kit.box(0xc4452f, -76, -68, 3.2, 3.5, -31.7, -30);
  for (const x of [-75.6, -68.4]) kit.post(0xb9c3c8, x, -31.5, GROUND, 3.2, 0.12);
  kit.box(0xc4452f, -73, -71, 7.6, 12.8, -30.2, -30);
  kit.box(0xc4452f, -74.6, -69.4, 9.2, 11.2, -30.22, -30);
  // A second cross on the roof, seen from the town view.
  kit.box(0xc4452f, -74, -70, 13.75, 13.8, -27, -15);
  kit.box(0xc4452f, -78, -66, 13.75, 13.81, -23, -19);
  // Ambulances and visitors' cars.
  kit.car(-26, -27, 0xf5f5f0, 0xc4452f);
  kit.car(-26, -21, 0xf5f5f0, 0xc4452f);
  kit.flat(0x6b6f74, { minX: -45, maxX: -22, minZ: -32, maxZ: -12 }, 0.175);
  [0x2c6e7a, 0xd99b26, 0x7a8699].forEach((c, i) => kit.car(-38, -28 + i * 6, c));
  // Recovery garden with a fountain.
  kit.flat(0x739c58, { minX: -110, maxX: -90, minZ: -66, maxZ: -55.2 }, 0.175);
  kit.post(0xb9c3c8, -100, -58, GROUND, 0.7, 2.6, 20);
  kit.post(0x78c3c6, -100, -58, 0.7, 0.75, 2.3, 20);
  kit.post(0xf2f1ec, -100, -58, 0.7, 2, 0.25);
  kit.solid('PROP_Fountain', -102.6, -97.4, -60.6, -55.4, 1);
  for (const [x, z] of [[-107, -63], [-93, -63], [-107, -56.2], [-93, -56.2]]) kit.palm(x, z);
  viewpoint(kit);
  kit.building('BLD_Pharmacy', 0xcfe3d4, 0x3f7d3a, -70, -56, -65.2, -55.2, 1);
  kit.door(-63, -55.2, 1);
  for (const x of [-100, -84, -58, -49]) kit.palm(x, -31.1);
}

/** The park hill with an open stone pavilion on its crest. */
function viewpoint(kit: Kit) {
  const { x, z } = PARK_HILL;
  mound(kit, PARK_HILL, 0x6f9554);
  const eaves = GROUND + PARK_HILL.height + 2.6;
  for (const dx of [-1.6, 1.6]) {
    for (const dz of [-1.6, 1.6]) {
      const foot = GROUND + terrainHeight(x + dx, z + dz) - 0.1;
      kit.post(0xd9d4c8, x + dx, z + dz, foot, eaves, 0.18);
      kit.solid('PROP_PavilionPost', x + dx - 0.25, x + dx + 0.25, z + dz - 0.25, z + dz + 0.25, eaves);
    }
  }
  kit.box(0xd9d4c8, x - 2, x + 2, eaves, eaves + 0.25, z - 2, z + 2);
  kit.add(0x8a3b2a, new ConeGeometry(2.9, 1.4, 4).rotateY(Math.PI / 4).translate(x, eaves + 0.95, z));
}

function railway(kit: Kit) {
  ground(kit, RAILWAY_LAND, 0xbfb8a8);
  // Platform with its safety line and canopy.
  kit.flat(0xd8cfc0, { minX: -16, maxX: 56, minZ: -108.4, maxZ: -101 }, 0.19);
  kit.box(0xe6b832, -16, 56, 0.19, 0.2, -108.2, -107.8);
  for (let x = -6; x <= 40; x += 9.2) {
    kit.post(0x33373d, x, -103.5, GROUND, 3.8, 0.12);
    kit.solid('PROP_CanopyPost', x - 0.2, x + 0.2, -103.7, -103.3, 3);
  }
  // Pitched red tile over platform one, as on the others.
  const pitch = 0.36;
  for (const side of [-1, 1]) {
    const slab = () => new BoxGeometry(50, 0.12, 3.45).rotateX(side * pitch).translate(17, 4.36, -104 + side * 1.5);
    kit.add(0xb5523b, slab());
    for (let x = -7.4; x < 41.7; x += 1.2) {
      kit.add(0x9c4330, new BoxGeometry(0.18, 0.06, 3.45).rotateX(side * pitch).translate(x, 4.44, -104 + side * 1.5));
    }
    kit.box(0xf0e9d6, -8, 42, 3.75, 4.0, -104 + side * 3.1 - 0.04, -104 + side * 3.1 + 0.04);
  }
  kit.box(0x7a3324, -8, 42, 4.9, 5.1, -104.15, -103.85);
  kit.building('BLD_RailwayStation', 0xd9a066, 0x8a3b2a, -4, 32, -96, -84, 2);
  kit.door(14, -96, -1, 4);
  kit.door(14, -84, 1, 4);
  // Clock tower.
  kit.building('BLD_StationClock', 0xc98d54, 0x8a3b2a, 32, 37, -92, -87, 4);
  kit.add(0xf5f1e6, new CylinderGeometry(1.4, 1.4, 0.15, 20).rotateX(Math.PI / 2).translate(34.5, 11.6, -87));
  // The tracks, trains, barriers and other platforms are built by `transport/Railway.ts`.
}

/** The ground of the metro's island terminal, and what stands on the ground in both stations. */
function metro(kit: Kit) {
  ground(kit, ISLAND_TERMINAL_LAND, 0xbfb8a8);
  for (const { name, minX, maxX, minZ, maxZ, height } of METRO_SOLIDS) kit.solid(name, minX, maxX, minZ, maxZ, height);
  const { minX, maxX, maxZ } = ISLAND_TERMINAL_LAND;
  for (let x = minX + 6; x < maxX; x += 11) kit.palm(x, maxZ - 2.5);
}

/** Plain paving, seen until `airport/airfieldGround.ts` lays the detailed surface over it. */
function airfield(kit: Kit) {
  const white = 0xf4f4f0, yellow = 0xe6b832, tar = 0x3c3f44, concrete = 0x9a9ca0;
  kit.flat(tar, RUNWAY, 0.18);
  kit.flat(0x6a6c6e, TAXIWAY, 0.17);
  for (const link of CONNECTORS) kit.flat(0x6a6c6e, link, 0.172);
  kit.flat(concrete, APRON, 0.168);
  for (const p of runwayPaint(RUNWAY)) kit.box(white, p.minX, p.maxX, 0.18, 0.2, p.minZ, p.maxZ);
  for (const number of runwayNumbers(RUNWAY, 0.2)) kit.add(white, number.geometry);
  // Lights down both edges, with coloured ones at the ends.
  for (let x = RUNWAY.minX; x <= RUNWAY.maxX; x += 25) {
    const color = x === RUNWAY.minX ? 0xc4452f : x + 25 > RUNWAY.maxX ? 0x4fbf6a : 0xffe6a8;
    for (const z of [RUNWAY.minZ - 1.2, RUNWAY.maxZ + 1.2]) kit.post(color, x, z, GROUND, 0.5, 0.18, 6);
  }
  // Yellow guide lines: along the taxiway, up each link and into each stand.
  const lane = (TAXIWAY.minZ + TAXIWAY.maxZ) / 2;
  kit.box(yellow, TAXIWAY.minX + 2, TAXIWAY.maxX - 2, 0.17, 0.182, lane - 0.2, lane + 0.2);
  for (const link of CONNECTORS) {
    const x = (link.minX + link.maxX) / 2;
    // The guide line stops at the runway's own paint.
    kit.box(yellow, x - 0.2, x + 0.2, 0.17, 0.184, RUNWAY.maxZ, lane);
    for (const p of holdLines(link, RUNWAY.maxZ)) kit.box(yellow, p.minX, p.maxX, 0.17, 0.19, p.minZ, p.maxZ);
  }
  for (const x of STANDS) {
    kit.box(yellow, x - 0.2, x + 0.2, 0.168, 0.182, lane, STAND_Z + 14);
    kit.box(yellow, x - 3, x + 3, 0.168, 0.182, STAND_Z + 14, STAND_Z + 14.6);
  }
}

/**
 * What is solid in and round the terminal: check-in to the south, security, then the departure
 * hall. `airport/terminal.ts` draws it.
 */
function terminal(kit: Kit) {
  const { minX, maxX, minZ, maxZ } = TERMINAL;
  // As tall as the part of the walls that stays when the rest is lifted away.
  const stretch = (x0: number, x1: number, z0: number, z1: number) => kit.solid('BLD_TerminalWall', x0, x1, z0, z1, 2.2);
  kit.flat(0xd8d2c4, TERMINAL, 0.18);
  // South wall with its two entrances.
  let from = minX;
  for (const [x, width] of [[8, 6], [30, 4]]) {
    stretch(from, x - width / 2, maxZ - 0.5, maxZ);
    from = x + width / 2;
  }
  stretch(from, maxX, maxZ - 0.5, maxZ);
  stretch(minX, maxX, minZ, minZ + 0.5);
  stretch(minX, minX + 0.5, minZ + 0.5, maxZ - 0.5);
  stretch(maxX - 0.5, maxX, minZ + 0.5, maxZ - 0.5);
  const { z, gap } = SECURITY;
  for (const [x0, x1] of [[minX + 0.5, gap.minX], [gap.maxX, maxX - 0.5]]) kit.solid('PROP_SecurityScreen', x0, x1, z - 0.2, z + 0.2, 2);
  kit.solid('PROP_CheckIn', DESK.minX, DESK.maxX, DESK.minZ, DESK.maxZ, 1.3);
  kit.solid('PROP_BaggageBelt', DESK.minX, DESK.maxX, DESK.minZ - 2.2, DESK.minZ - 1.4, 0.6);
  kit.solid('PROP_Carousel', CAROUSEL.x - 3.8, CAROUSEL.x + 3.8, CAROUSEL.z - 2.2, CAROUSEL.z + 2.2, 0.7);
  // Those before the shops and in the lounges stand back to back.
  for (const b of BENCHES) kit.solid('PROP_Bench', b.x - 2.5, b.x + 2.5, b.z - (b.z < -625 ? 1.75 : 0.6), b.z + 0.5, 1.2);
  for (const x of WINDOW_SEATS.xs) kit.solid('PROP_Bench', x - 2.5, x + 2.5, WINDOW_SEATS.z - 0.5, WINDOW_SEATS.z + 0.6, 1.2);
  for (const { x, z: at } of GATE_DESKS) kit.solid('PROP_GateDesk', x - 0.9, x + 0.9, at - 0.4, at + 0.4, 1.2);
  for (const x of KIOSKS.xs) kit.solid('PROP_Kiosk', x - KIOSKS.half[0], x + KIOSKS.half[0], KIOSKS.z - KIOSKS.half[1], KIOSKS.z + KIOSKS.half[1], 1.6);
  for (const row of CHECK_IN_ROWS) {
    const { counter, wall, every } = CHECK_IN_ROW;
    const end = row.minX + row.count * every;
    kit.solid('PROP_CheckIn', row.minX, end, counter.minZ, counter.maxZ, 1.3);
    kit.solid('PROP_CheckInWall', row.minX, end, wall.minZ, wall.maxZ, 4.2);
  }
  // Deeper than the belt itself: at a low frame rate one step would carry someone over anything thinner.
  for (const q of queues()) kit.solid('PROP_QueueBelt', q.minX, q.maxX, q.maxZ - 0.25, q.maxZ + 0.25, 1);
  for (const [x, at] of TABLES) kit.solid('PROP_Table', x - 0.45, x + 0.45, at - 0.45, at + 0.45, 0.8);
  for (const x of PALMS.xs) kit.solid('PROP_Planter', x - 1, x + 1, PALMS.z - 1, PALMS.z + 1, 1);
  kit.solid('PROP_Planter', GARDEN.x - GARDEN.rx, GARDEN.x + GARDEN.rx, GARDEN.z - GARDEN.rz, GARDEN.z + GARDEN.rz, 1);
  // From the comb plate inwards: the foot is walked onto.
  for (const e of ESCALATORS) kit.solid('PROP_Escalator', e.x0, e.x1 + 1.6, e.z0, e.z1, 4.5);
  kit.solid('PROP_Lift', LIFT.minX, LIFT.maxX, LIFT.minZ, LIFT.maxZ, 6);
  for (const x of MEZZANINE_POSTS.xs) kit.solid('PROP_HallColumn', x - 0.3, x + 0.3, MEZZANINE_POSTS.z - 0.3, MEZZANINE_POSTS.z + 0.3, 4.5);
  for (const [x, at] of [[-24, -603], [14, -611], [52, -603], [28, -624], [-60, -630], [120, -630]]) {
    kit.solid('PROP_Bin', x - 0.4, x + 0.4, at - 0.4, at + 0.4, 1.1);
  }
  for (const shop of SHOPS) kit.solid('PROP_Shop', shop.minX, shop.maxX, shop.minZ, shop.maxZ, 4);
  for (const x of HALL_COLUMNS.xs) kit.solid('PROP_HallColumn', x - HALL_COLUMN_FOOT, x + HALL_COLUMN_FOOT, HALL_COLUMNS.z - HALL_COLUMN_FOOT, HALL_COLUMNS.z + HALL_COLUMN_FOOT, 6);
  for (const x of HALL_TREES.xs) kit.solid('PROP_Planter', x - 1.1, x + 1.1, HALL_TREES.z - 1.1, HALL_TREES.z + 1.1, 1);
  // Outside: the feet of the forked columns, and the planters along the kerb.
  for (const row of [AIRSIDE_COLUMNS, LANDSIDE_COLUMNS]) {
    for (const x of row.xs) kit.solid('PROP_CanopyColumn', x - COLUMN_FOOT, x + COLUMN_FOOT, row.z - COLUMN_FOOT, row.z + COLUMN_FOOT, 7);
  }
  for (const [x, at] of LAWN_TREES) kit.solid('PROP_Tree', x - 0.35, x + 0.35, at - 0.35, at + 0.35, 3);
  for (const x of KERB_TREES.xs) kit.solid('PROP_Planter', x - 2.4, x + 2.4, KERB_TREES.z - 1.1, KERB_TREES.z + 1.1, 1);
}

/** The deck's pillars, the car park's cars, the guideway's posts, the club and the freight shed. */
function facilities(kit: Kit) {
  const pillar = (x: number, z: number, r: number, high: number) => kit.solid('PROP_Pillar', x - r, x + r, z - r, z + r, high);
  for (const x of KERB_PILLARS.xs) for (const z of KERB_PILLARS.zs) pillar(x, z, 0.35, 5);
  const { minX, maxX, minZ, maxZ } = KERB_RAMP;
  // Solid where it is too low to walk under.
  kit.solid('PROP_Ramp', (minX + maxX) / 2, maxX, minZ, maxZ, 2.6);
  for (const { x, z } of PARKED_CARS) kit.solid('PROP_ParkedCar', x - 1, x + 1, z - 2.2, z + 2.2, 1.5);
  for (const { x } of MOVER.stations) for (const dx of [-2.6, 2.6]) pillar(x + dx, MOVER.z, 0.3, 5.3);
  for (const x of MOVER_POSTS) pillar(x, MOVER.z, 0.4, 5.3);
  const h = GA.hangar;
  kit.solid('BLD_ClubHangar', h.minX, h.maxX, h.minZ, h.maxZ, 6.5);
  for (const { x, z } of GA.planes) kit.solid('PROP_LightPlane', x - 5.6, x + 5.6, z - 2.6, z + 3.8, 2.4);
  const f = FREIGHT_TERMINAL.shed;
  kit.solid('BLD_CargoShed', f.minX, f.maxX, f.minZ, f.maxZ, 9.5);
  for (const { x, z } of FREIGHT_TERMINAL.containers) kit.solid('PROP_Container', x - 1.5, x + 1.5, z - 1.3, z + 1.3, 2.3);
}

/** Contributor Island's strip: a short runway, an apron and a shelter. */
function airstrip(kit: Kit) {
  const white = 0xf0e9d6, yellow = 0xe6b832, concrete = 0x9a9ca0;
  ground(kit, ISLAND_STRIP, 0x8fa872);
  ground(kit, ISLAND_APRON, 0x8fa872);
  ground(kit, ISLAND_PAD_LAND, 0x8fa872);
  kit.flat(0x3c3f44, { minX: 354, maxX: 498, minZ: 22, maxZ: 38 }, 0.18);
  kit.flat(concrete, { minX: 372, maxX: 412, minZ: 38, maxZ: 80 }, 0.17);
  for (let x = 368; x < 484; x += 16) kit.box(white, x, x + 8, 0.18, 0.19, 29.6, 30.4);
  for (let x = 354; x <= 498; x += 18) for (const z of [21, 39.5]) kit.post(0xffe6a8, x, z, GROUND, 0.5, 0.16, 6);
  kit.box(yellow, ISLAND_STAND.x - 0.2, ISLAND_STAND.x + 0.2, 0.17, 0.182, 42, ISLAND_STAND.z + 14);
  // Waiting shelter and windsock.
  const { x, z } = ISLAND_BOARD;
  for (const dx of [-8, -4]) for (const dz of [-2, 2]) kit.post(0x7a5533, x + dx, z + dz, GROUND, 2.9, 0.14);
  kit.box(0xc4452f, x - 8.6, x - 3.4, 2.9, 3.1, z - 2.6, z + 2.6);
  kit.box(0x2c6e7a, x - 7.6, x - 4.4, 0.55, 0.7, z - 0.4, z + 0.4);
  kit.solid('PROP_Shelter', x - 7.6, x - 4.4, z - 0.5, z + 0.5, 0.7);
  kit.post(0x33373d, 440, 48, GROUND, 6, 0.1);
  kit.add(0xe07b2a, new ConeGeometry(0.5, 2.6, 8).rotateZ(-Math.PI / 2).translate(441.4, 5.8, 48));
}

/** The road bridge to Contributor Island: deck, piers, rails and two cable towers. */
function bridge(kit: Kit) {
  const deck = 0x4a4d52, concrete = 0xc9c6bd, rail = 0x2c6e7a, tower = 0xc4452f;
  BRIDGE.forEach((span) => {
    kit.box(concrete, span.minX, span.maxX, -0.5, 0.17, span.minZ, span.maxZ);
    kit.flat(deck, span, 0.185);
    const along = span.maxX - span.minX > span.maxZ - span.minZ;
    const [from, to] = along ? [span.minX, span.maxX] : [span.minZ, span.maxZ];
    const [low, high] = along ? [span.minZ, span.maxZ] : [span.minX, span.maxX];
    // Piers down into the sea.
    for (let at = from + 10; at < to - 4; at += 18) {
      if (along) kit.box(concrete, at - 0.9, at + 0.9, -4, -0.5, low + 1.5, high - 1.5);
      else kit.box(concrete, low + 1.5, high - 1.5, -4, -0.5, at - 0.9, at + 0.9);
    }
  });
  for (const corner of BRIDGE_CORNERS) {
    kit.box(concrete, corner.minX, corner.maxX, -0.5, 0.17, corner.minZ, corner.maxZ);
    kit.flat(deck, corner, 0.185);
  }
  const railing = (x0: number, z0: number, x1: number, z1: number) => {
    kit.box(rail, Math.min(x0, x1) - 0.08, Math.max(x0, x1) + 0.08, 1, 1.12, Math.min(z0, z1) - 0.08, Math.max(z0, z1) + 0.08);
    const length = Math.hypot(x1 - x0, z1 - z0);
    for (let at = 0; at <= length; at += 3) {
      kit.post(rail, x0 + ((x1 - x0) * at) / length, z0 + ((z1 - z0) * at) / length, GROUND, 1.06, 0.07, 5);
    }
  };
  // Rails down both sides of the road, and round the outside of the filled corners.
  const [out, south, inward] = BRIDGE;
  const [first, second] = BRIDGE_CORNERS;
  railing(out.minX, out.minZ, out.maxX - 0.2, out.minZ);
  railing(out.minX, out.maxZ, first.minX, out.maxZ);
  railing(first.minX, first.minZ, first.minX, first.maxZ);
  railing(first.minX, first.maxZ, first.maxX, first.maxZ);
  railing(south.minX, first.maxZ, south.minX, south.maxZ);
  railing(south.maxX, south.minZ, south.maxX, second.minZ);
  railing(second.maxX, second.minZ, second.minX, second.minZ);
  railing(second.maxX, second.maxZ, second.maxX, second.minZ);
  railing(second.maxX, inward.minZ, inward.maxX, inward.minZ);
  railing(south.minX, inward.maxZ, inward.maxX, inward.maxZ);
  // Cable towers over the long span, outside the roadway.
  const long = BRIDGE[0];
  const top = 26;
  for (const x of [215, 300]) {
    for (const z of [long.minZ - 0.8, long.maxZ + 0.8]) {
      kit.box(tower, x - 0.6, x + 0.6, -4, top, z - 0.5, z + 0.5);
      for (let reach = 7; reach <= 42; reach += 7) {
        for (const dir of [-1, 1]) {
          const length = Math.hypot(reach, top - 2);
          kit.add(0xd5d9dc, new BoxGeometry(length, 0.12, 0.12).rotateZ(-dir * Math.atan2(top - 2, reach))
            .translate(x + (dir * reach) / 2, (top + 2) / 2 - 0.5, z));
        }
      }
    }
    kit.box(tower, x - 0.6, x + 0.6, top - 1.5, top, long.minZ - 0.8, long.maxZ + 0.8);
  }
}

/** Ground and collision for the licensed props; `Scenery.ts` draws them once they load. */
function scenery(kit: Kit) {
  ground(kit, WEST_PARK_LAND, 0x6f9a52);
  for (const [x, z] of Object.values(TREES).flat()) kit.solid('PROP_Tree', x - 0.3, x + 0.3, z - 0.3, z + 0.3, 3);
  for (const [x, z] of PARKED_BIKES) kit.solid('PROP_Bike', x - 0.5, x + 0.5, z - 0.5, z + 0.5, 1.2);
}

/** An open, two-deck car park: the upper deck on pillars over the lower bays. */
function carPark(kit: Kit) {
  const { minX, maxX, minZ, maxZ } = CAR_PARK;
  kit.flat(0x55606a, CAR_PARK, 0.17);
  for (let x = minX; x <= maxX; x += 12) {
    for (const z of [minZ + 0.4, maxZ - 0.4]) {
      kit.post(0xc9c6bd, x, z, GROUND, 3.6, 0.35);
      kit.solid('PROP_CarParkPillar', x - 0.4, x + 0.4, z - 0.4, z + 0.4, 3.6);
    }
    kit.box(0xf0e9d6, x, x + 0.15, 0.17, 0.18, minZ + 1, minZ + 6);
  }
  kit.box(0xc9c6bd, minX - 0.5, maxX + 0.5, 3.6, 4, minZ, maxZ);
  for (const z of [minZ, maxZ - 0.2]) kit.box(0xe4e6e5, minX - 0.5, maxX + 0.5, 4, 5, z, z + 0.2);
}

/**
 * The aircraft that can be boarded move, so `Fleet` keeps what is solid about them; this is what
 * stands still round them: the fenced hangars to the west and the helicopters' to the east.
 */
function airbase(kit: Kit) {
  const { hangars, gate, land, guard } = AIR_WING;
  const { width, minZ, maxZ, eave, door } = HANGAR;
  for (const x of hangars) {
    const [x0, x1] = [x - width / 2, x + width / 2];
    kit.solid('BLD_Hangar', x0, x0 + 0.6, minZ, maxZ, eave + 2);
    kit.solid('BLD_Hangar', x1 - 0.6, x1, minZ, maxZ, eave + 2);
    kit.solid('BLD_HangarBack', x0, x1, maxZ - 0.6, maxZ, eave + 2);
    for (const [a, b] of [[x0, x - door / 2], [x + door / 2, x1]] as const) kit.solid('BLD_HangarFront', a, b, minZ - 0.9, minZ + 0.5, eave + 2);
    for (const f of hangarFittings(x)) kit.solid('PROP_HangarFitting', f.minX, f.maxX, f.minZ, f.maxZ, f.high);
  }
  const { building: b, bays } = HELIPORT;
  kit.solid('BLD_HeliHangar', b.minX, b.minX + 0.6, b.minZ, b.maxZ, b.eave + 1.4);
  kit.solid('BLD_HeliHangar', b.maxX - 0.6, b.maxX, b.minZ, b.maxZ, b.eave + 1.4);
  kit.solid('BLD_HeliHangarBack', b.minX, b.maxX, b.maxZ - 0.6, b.maxZ, b.eave + 1.4);
  const edges = [b.minX, ...bays.flatMap((x) => [x - b.door / 2, x + b.door / 2]), b.maxX];
  for (let i = 0; i < edges.length; i += 2) if (edges[i + 1]! - edges[i]! > 0.5) kit.solid('BLD_HeliHangarFront', edges[i]!, edges[i + 1]!, b.minZ - 1.2, b.minZ + 0.5, b.eave + 1.4);
  for (const x of bays) for (const f of bayFittings(x)) kit.solid('PROP_HangarFitting', f.minX, f.maxX, f.minZ, f.maxZ, f.high);
  // The fence round the west side, with one way in from the road.
  kit.solid('PROP_Fence', gate.x - 0.2, gate.x + 0.2, gate.maxZ, land.maxZ, 2.4);
  kit.solid('PROP_Fence', gate.x - 0.2, gate.x + 0.2, land.minZ, gate.minZ, 2.4);
  kit.solid('PROP_Fence', land.minX - 0.2, land.minX + 0.2, land.minZ, land.maxZ, 2.4);
  kit.solid('PROP_Fence', land.minX, gate.x, land.maxZ - 0.2, land.maxZ + 0.2, 2.4);
  kit.solid('BLD_GuardPost', guard.x - 1.8, guard.x + 1.8, guard.z - 1.6, guard.z + 1.6, 3);
}

function airport(kit: Kit) {
  ground(kit, AIRPORT_LAND, 0x8fa872);
  ground(kit, AIRPORT_LINK, 0x8fa872);
  airfield(kit);
  // Forecourt, where passengers arrive.
  kit.flat(0xa3a6a8, { minX: -130, maxX: 210, minZ: -600, maxZ: -578 }, 0.165);
  carPark(kit);
  facilities(kit);
  terminal(kit);
  // Every stand's bridge stands on two columns, with the crew's steps beside them. Gate C's bridge is drawn by `transport/TerminalBay.ts`.
  for (const stand of STANDS) {
    if (stand === STANDS[2]) continue;
    const { rotunda, drive, stairs } = bridgeAt(stand);
    for (const [at, size] of [[rotunda, BRIDGE_FEET.rotunda], [drive, BRIDGE_FEET.drive]] as const) {
      kit.solid('PROP_JetBridge', at.x - size, at.x + size, at.z - size, at.z + size, 3.4);
    }
    kit.solid('PROP_BridgeSteps', stairs.minX, stairs.maxX, stairs.minZ, stairs.maxZ, 3);
  }
  // The bay's two columns, gate C's bridge columns, and the gate portal's two posts.
  for (const [at, size] of [[BRIDGE_C.rotunda, 0.85], [BRIDGE_C.drive, 1.2]] as const) {
    kit.solid('PROP_JetBridge', at.x - size, at.x + size, at.z - size, at.z + size, 3.4);
  }
  const steps = bridgeAt(STANDS[2]!).stairs;
  kit.solid('PROP_BridgeSteps', steps.minX, steps.maxX, steps.minZ, steps.maxZ, 3);
  for (const { x, z } of BAY_COLUMNS) kit.solid('PROP_BayColumn', x - 0.7, x + 0.7, z - 0.7, z + 0.7, 3.4);
  for (const x of [STANDS[2]! + 2.6, STANDS[2]! + 5.8]) {
    kit.solid('PROP_BayPortal', x, x + 0.2, TERMINAL.minZ - 0.45, TERMINAL.minZ, 3);
  }
  for (const x of MASTS.xs) kit.solid('PROP_Floodlight', x - 0.6, x + 0.6, MASTS.z - 0.6, MASTS.z + 0.6, 6);
  for (const { x, z, half } of PARKED_VEHICLES) kit.solid('PROP_GroundVehicle', x - half[0], x + half[0], z - half[1], z + half[1], 1.9);
  airbase(kit);
  // The rest is drawn by `airport/landmarks.ts`.
  const { x, z } = TOWER;
  kit.solid('BLD_ControlTower', x - 2.4, x + 2.4, z - 2.4, z + 2.4, 33, 0xe4e6e5);
  for (const at of HANGARS) {
    for (const side of [at, at + 39]) kit.solid('BLD_Hangar', side, side + 1, -638, -608, 11);
    kit.solid('BLD_HangarBack', at, at + 40, -609, -608, 11);
  }
  // Fire station with its two tenders, and the fuel farm.
  kit.solid('BLD_FireStation', 230, 254, -666, -650, GROUND + 6.6, 0xcfd3d4);
  for (const at of [234, 243]) kit.solid('PROP_FireTender', at, at + 3, -678, -670, 3);
  for (const at of [300, 314, 328]) kit.solid('PROP_FuelTank', at - 5, at + 5, -661, -651, 7);
  // Perimeter fence between the roadside and the airfield.
  for (const [from, to] of [[-856, -124], [204, 656]]) {
    for (let fx = from; fx <= to; fx += 4) kit.post(0x55606a, fx, -598, GROUND, 2.2, 0.08, 5);
    for (const y of [1.1, 1.9]) kit.box(0x8e9aa3, from, to, y, y + 0.08, -598.04, -597.96);
    kit.solid('PROP_Fence', from, to, -598.2, -597.8, 2.2);
  }
  // Windsock.
  kit.post(0x33373d, 420, -835, GROUND, 6, 0.1);
  kit.add(0xe07b2a, new ConeGeometry(0.5, 2.6, 8).rotateZ(-Math.PI / 2).translate(421.4, 5.8, -835));
}

/** The surface of one mound: a flat sheet lifted to the height walking uses. */
function mound(kit: Kit, m: Mound, color: number) {
  const sheet = moundSurface(m, GROUND).toNonIndexed();
  sheet.userData.ground = true;
  kit.add(color, sheet);
}

function beach(kit: Kit) {
  ground(kit, BEACH_LAND, 0xead9a8);
  for (const dune of BEACH_DUNES) mound(kit, dune, 0xead9a8);
  // Sand under the town's south edge, where the city models stop short of the beach.
  kit.box(0xead9a8, -18, 55.8, -0.8, 0.12, 14, BEACH_LAND.minZ);
  // Boardwalk along the town edge; the coastline carries the sand down to the water.
  kit.flat(0xb88b5a, { minX: -112, maxX: 55.8, minZ: 22.4, maxZ: 26.4 }, 0.18);
  const colors = [0xc4452f, 0x2c6e7a, 0xd99b26, 0x6b8f4e];
  let n = 0;
  for (let x = -100; x <= 44; x += 16) {
    const z = 44 + (n % 3) * 4;
    const color = colors[n % colors.length];
    kit.post(0xf0e9d6, x, z, GROUND, 2.6, 0.07);
    kit.add(color, new ConeGeometry(2, 0.8, 10).translate(x, 2.9, z));
    for (const dx of [-1.5, 0.6]) {
      kit.box(0xf0e9d6, x + dx, x + dx + 0.9, 0.35, 0.5, z - 0.3, z + 1.8);
      kit.box(color, x + dx, x + dx + 0.9, 0.5, 0.56, z - 0.25, z + 1.75);
    }
    n++;
  }
  // Huts, lifeguard tower and volleyball net.
  for (let i = 0; i < 5; i++) {
    const x = -104 + i * 6;
    kit.building('BLD_BeachHut', colors[i % colors.length], 0xf0e9d6, x, x + 4, 29, 33, 1);
    kit.door(x + 2, 33, 1, 1.2);
  }
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) kit.post(0x7a5533, 26 + dx, 54 + dz, GROUND, 2.8, 0.14);
  kit.box(0xf0e9d6, 24, 28, 2.8, 3.1, 52, 56);
  kit.box(0xc4452f, 24.5, 27.5, 3.1, 4.9, 52.5, 54.5);
  kit.box(0xf0e9d6, 23.6, 28.4, 4.9, 5.15, 52, 56);
  kit.solid('PROP_LifeguardTower', 24.3, 27.7, 52.3, 55.7, 3);
  for (const x of [-52, -40]) kit.post(0x33373d, x, 50, GROUND, 2.5, 0.08);
  kit.box(0xf5f5f0, -52, -40, 1.6, 2.4, 49.98, 50.02);
  for (let x = -108; x <= 48; x += 13) kit.palm(x, 27.8);
}

function port(kit: Kit) {
  ground(kit, PORT_LAND, 0xa9a59c);
  // South of the metro's station, clear of its lift and walls.
  kit.building('BLD_PortWarehouse', 0xb9745a, 0x55606a, 120, 144, -83, -69, 2);
  kit.door(132, -69, 1, 6);
  kit.building('BLD_HarbourOffice', 0xe9e4da, 0x2c6e7a, 82, 96, -31.4, -21.4, 2);
  kit.door(89, -21.4, 1);
  // Town blocks on the old quay: the freight has moved out to the cargo port.
  for (const [x, z, color] of [[86, -66, 0xd9a066], [98, -66, 0xe9e4da], [110, -66, 0x7a8699], [108, -24, 0xb9745a], [126, -24, 0xe9e4da]] as const) {
    kit.building('BLD_QuayBlock', color, 0x55606a, x, x + 9, z, z + 9, 2 + (x % 2));
    kit.door(x + 4.5, z + 9, 1, 1.4);
  }
  // Lighthouse.
  for (let i = 0; i < 5; i++) kit.post(i % 2 ? 0xc4452f : 0xf5f5f0, 166, -28.4, GROUND + i * 3, GROUND + (i + 1) * 3, 2.4 - i * 0.25, 16);
  kit.post(0xffe6a8, 166, -28.4, 15.2, 16.8, 1, 12);
  kit.add(0x33373d, new ConeGeometry(1.5, 1.4, 12).translate(166, 17.5, -28.4));
  kit.solid('BLD_Lighthouse', 163.6, 168.4, -30.8, -26, 15);
}

/** The cargo port: its yard, sheds and ship, and the causeway out to it. */
function cargoPort(kit: Kit) {
  ground(kit, CARGO_LAND, 0x9c9990);
  const [north, east] = CARGO_ROAD;
  for (const way of CARGO_ROAD) ground(kit, way, 0x55585e);
  for (const way of DISTRICT_ROADS.slice(2, 4)) cargoRoad(kit, way);
  // Parapets along both edges of the causeway, open at the corner.
  const parapet = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    kit.solid('PROP_Parapet', minX, maxX, minZ, maxZ, 1.1);
  };
  // (The modular deck laid over the causeway brings its own guardrails.)
  parapet(north!.minX, north!.minX + 0.4, north!.minZ, north!.maxZ);
  parapet(north!.maxX - 0.4, north!.maxX, east!.maxZ, north!.maxZ);
  parapet(north!.minX, east!.maxX, east!.minZ, east!.minZ + 0.4);
  parapet(north!.maxX, east!.maxX, east!.maxZ - 0.4, east!.maxZ);
  // Sheds along the south side.
  for (let x = 240; x < 440; x += 52) {
    kit.building('BLD_CargoShed', 0xb9745a, 0x55606a, x, x + 34, -262, -236, 2);
    kit.door(x + 17, -262, -1, 8);
  }
  // Container yard.
  const colors = [0xc4452f, 0x2c6e7a, 0xd99b26, 0x6b8f4e, 0x7a8699];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 18; i++) {
      const x = 236 + i * 11;
      const z = -362 + row * 14;
      const tall = 1 + ((i * 3 + row) % 3);
      for (let h = 0; h < tall; h++) kit.box(colors[(i + h + row * 2) % colors.length]!, x, x + 9, GROUND + h * 2.6, GROUND + h * 2.6 + 2.55, z, z + 2.6);
      kit.solid('PROP_Containers', x, x + 9, z, z + 2.6, tall * 2.6);
    }
  }
  // The container ship off the north quay.
  kit.box(0x33373d, 410, 505, -0.8, 1.6, SHIP_Z - 9, SHIP_Z + 9);
  kit.box(0xc4452f, 409.9, 505.1, -0.8, 0.3, SHIP_Z - 9.05, SHIP_Z + 9.05);
  kit.box(0xf0e9d6, 490, 503, 1.6, 10, SHIP_Z - 7, SHIP_Z + 7);
  for (let i = 0; i < 6; i++) kit.box(colors[i % colors.length]!, 414 + i * 12, 424 + i * 12, 1.6, 2.6, SHIP_Z - 8, SHIP_Z + 8);
}

/** The ground of the underground station; its model arrives by itself (`ImportedDressing.ts`). */
function underground(kit: Kit) {
  ground(kit, HALL_LAND, 0x55514c);
  for (const w of STATION_WALLS) kit.solid('PROP_StationWall', w.minX, w.maxX, w.minZ, w.maxZ, 3);
  // The way in, from the airport road.
  for (const z of [-169, -161.5]) kit.post(0x1f4e79, -61, z, GROUND, 4.2, 0.2);
  kit.box(0x1f4e79, -61.2, -60.8, 3.4, 4.4, -169.2, -161.3);
  kit.box(0xf2c318, -60.79, -60.75, 3.6, 4.2, -168, -162.5);
}

/** The piers of the harbour, the ferry and the boats moored between them. */
function harbour(kit: Kit) {
  for (const pier of HARBOUR_PIERS) {
    kit.box(0xb88b5a, pier.minX, pier.maxX, -0.05, GROUND, pier.minZ, pier.maxZ);
    for (let z = pier.minZ + 2; z < pier.maxZ; z += 5) {
      for (const x of [pier.minX + 0.3, pier.maxX - 0.3]) kit.post(0x6d4b2f, x, z, -1, 0.75, 0.2);
    }
  }
  for (const b of HARBOUR_BOATS) kit.boat(b.x, b.z, b.hull, b.length, b.sail);
}

/** How a beach goes down into the sea: metres out from its edge, height and the sand there, damp and then wet. */
const BEACH_SLOPE = [[0, 0.155, 0xead9a8], [1.4, -0.05, 0xd9c48f], [2.4, -0.22, 0xb59f72], [7, -0.8, 0x9a865f]] as const;

/** The irregular coast around both islands: sand, going down into the sea. One geometry to a shore, as it has many corners. */
function coastline(kit: Kit) {
  const across = [[null, BEACH_SLOPE[0][1], BEACH_SLOPE[0][2]] as const, ...BEACH_SLOPE].map(([out, y, color]) => ({ out, y, shade: new Color(color).toArray() }));
  for (const shore of SHORES) {
    const points = drawnShore(shore);
    const position: number[] = [];
    const color: number[] = [];
    // Wound so that the sand is seen from above.
    const turn = shore.side === 'east' || shore.side === 'north' ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (let i = 1; i < points.length; i++) for (let k = 1; k < across.length; k++) {
      const [near, far] = [across[k - 1]!, across[k]!];
      const corners = [[points[i - 1]!, near], [points[i]!, near], [points[i]!, far], [points[i - 1]!, far]] as const;
      for (const c of turn) {
        const [[along, reach], { out, y, shade }] = corners[c]!;
        const [x, z] = shorePoint(shore, along, out === null ? 0 : reach + out);
        position.push(x, y, z);
        color.push(...shade);
      }
    }
    const sand = new BufferGeometry();
    sand.setAttribute('position', new Float32BufferAttribute(position, 3));
    sand.setAttribute('color', new Float32BufferAttribute(color, 3));
    sand.computeVertexNormals();
    kit.add(0xead9a8, sand);
  }
}

const DISTRICTS: District[] = [
  { name: 'Coastline', build: coastline },
  { name: 'Roads', build: (kit) => { buildRoads(kit); cityStreets(kit); buildSignPosts(kit); } },
  { name: 'Downtown', build: downtown },
  { name: 'Uptown', build: uptown },
  { name: 'HospitalDistrict', build: hospital },
  { name: 'RailwayDistrict', build: railway },
  { name: 'AirportDistrict', build: airport },
  { name: 'IslandAirstrip', build: airstrip },
  { name: 'Metro', build: metro },
  { name: 'Bridge', build: bridge },
  { name: 'Scenery', build: scenery },
  { name: 'BeachDistrict', build: beach },
  { name: 'PortDistrict', build: port },
  { name: 'CargoPort', build: cargoPort },
  { name: 'Underground', build: underground },
  { name: 'Harbour', build: harbour },
];

/** One material for all district parts: each vertex carries its own colour. */
const painted = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
/** Chunks this near to the player, in metres, have their detail before the game starts. */
const FILLED_AT_START = 40;
/** Colour of a silhouette whose building did not name one. */
const FAR_GREY = 0xb9b6ae;

function paint(geometry: BufferGeometry, color: number): BufferGeometry {
  // Parts merge across colours, so all must carry the same attributes; the material has no map.
  geometry.deleteAttribute('uv');
  // Unless it brings its own, as sand that darkens towards the water does.
  if (geometry.getAttribute('color')) return geometry;
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = r;
    colors[i + 1] = g;
    colors[i + 2] = b;
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

/** What `computeBoundingBox` finds, without going through a vector for every corner. */
function extent(geometry: BufferGeometry) {
  const at = geometry.getAttribute('position').array;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < at.length; i += 3) {
    const [x, y, z] = [at[i]!, at[i + 1]!, at[i + 2]!];
    if (x < min.x) min.x = x;
    if (x > max.x) max.x = x;
    if (y < min.y) min.y = y;
    if (y > max.y) max.y = y;
    if (z < min.z) min.z = z;
    if (z > max.z) max.z = z;
  }
  return { min, max };
}

function merged(name: string, geometries: BufferGeometry[], shadows: boolean, material: Material = painted): Mesh {
  const mesh = new Mesh(mergeGeometries(geometries), material);
  geometries.forEach((g) => g.dispose());
  mesh.name = name;
  mesh.receiveShadow = shadows;
  mesh.castShadow = shadows;
  return mesh;
}

/**
 * Builds the outer districts. Returns what blocks movement and what the camera stays out of,
 * and the chunks a `WorldStreamer` shows and hides: everything raised above the ground.
 *
 * With a `start`, only the chunks round it get their detail now. Call `fillNext` once a frame for
 * the others, so that nobody waits for trees on the far side of the city before they can play.
 */
export function buildDistricts(scene: Object3D, start?: { x: number; z: number }): {
  group: Group;
  solids: Solid[];
  collisionRoots: Object3D[];
  cameraRoots: Object3D[];
  chunks: Chunk<Mesh>[];
  /** Builds the detail of the nearest chunk still without it; false when all have theirs. */
  fillNext: (x: number, z: number) => boolean;
} {
  const group = new Group();
  group.name = 'OuterDistricts';
  const collision = new Group();
  collision.name = 'DistrictCollision';
  const solids: Solid[] = [];
  const hidden = new MeshStandardMaterial();
  /** What each chunk's detail is made of, until it is. */
  const raised = new Map<string, { parts: [number, BufferGeometry][]; waiting: Kit['waiting'] }>();
  const raisedAt = (x: number, z: number) => {
    const key = chunkKey(x, z);
    let list = raised.get(key);
    if (!list) raised.set(key, list = { parts: [], waiting: [] });
    return list;
  };
  const boards: Board[] = [];
  for (const district of DISTRICTS) {
    const kit = new Kit();
    district.build(kit);
    const flat: BufferGeometry[] = [];
    // Ground in a scanned colour (roads, pavements, plazas, lawns) keeps its own material and texture.
    const scanned = new Map<number, BufferGeometry[]>();
    for (const [color, geometries] of kit.parts) {
      for (const geometry of geometries) {
        const { min, max } = extent(geometry);
        if (max.y <= GROUND_TOP && KIT_SURFACES.has(color)) {
          const list = scanned.get(color) ?? [];
          list.push(worldUvs(geometry, KIT_SURFACES.get(color)!.metres));
          scanned.set(color, list);
        } else if (max.y <= GROUND_TOP || geometry.userData.ground) flat.push(markSurface(paint(geometry, color), surfaceOf(color)));
        else raisedAt((min.x + max.x) / 2, (min.z + max.z) / 2).parts.push([color, geometry]);
      }
    }
    for (const [color, list] of scanned) {
      const { set } = KIT_SURFACES.get(color)!;
      const surface = new Mesh(mergeGeometries(list), pbrSurface(set, { colour: 0xffffff, roughness: 0.9 }));
      surface.name = `Surface_${district.name}_${color.toString(16)}`;
      surface.receiveShadow = true;
      group.add(surface);
    }
    for (const item of kit.waiting) raisedAt(item.x, item.z).waiting.push(item);
    if (flat.length) {
      const surface = merged(district.name, flat, true, groundMaterial);
      // Paint and asphalt lie flat: drawing them into the shadow map as well would show nothing.
      if (district.name === 'Roads' || district.name === 'Coastline') surface.castShadow = false;
      surface.renderOrder = GROUND_ORDER;
      group.add(surface);
    }
    solids.push(...kit.solids);
    boards.push(...kit.boards);
    const walls = kit.walls.mesh(`${district.name}Walls`);
    if (walls) group.add(walls);
    if (kit.landmarks.length) group.add(merged(`${district.name}Landmarks`, kit.landmarks, true));
  }
  const signs = lettering(boards);
  if (signs) group.add(signs);

  const chunks = new Map<string, Chunk<Mesh>>();
  const chunkAt = (key: string): Chunk<Mesh> => {
    let chunk = chunks.get(key);
    if (!chunk) {
      const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      chunk = { key, bounds, detail: null, silhouette: null, solids: [] };
      chunks.set(key, chunk);
    }
    return chunk;
  };
  const cover = ({ bounds }: Chunk, minX: number, maxX: number, minZ: number, maxZ: number) => {
    bounds.minX = Math.min(bounds.minX, minX);
    bounds.maxX = Math.max(bounds.maxX, maxX);
    bounds.minZ = Math.min(bounds.minZ, minZ);
    bounds.maxZ = Math.max(bounds.maxZ, maxZ);
  };
  const fill = (key: string) => {
    const { parts, waiting } = raised.get(key)!;
    raised.delete(key);
    const kit = new Kit();
    for (const { draw } of waiting) draw(kit);
    const geometries = parts.map(([color, geometry]) => paint(geometry, color));
    for (const [color, more] of kit.parts) for (const geometry of more) geometries.push(paint(geometry, color));
    const mesh = merged(`Chunk_${key}`, geometries, true);
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    const chunk = chunkAt(key);
    cover(chunk, min.x, max.x, min.z, max.z);
    chunk.detail = mesh;
    group.add(mesh);
  };
  for (const [key, { parts, waiting }] of raised) {
    const chunk = chunkAt(key);
    for (const { x, z } of waiting) cover(chunk, x, x, z, z);
    for (const [, geometry] of parts) {
      const { min, max } = extent(geometry);
      cover(chunk, min.x, max.x, min.z, max.z);
    }
  }

  const far = new Map<string, BufferGeometry[]>();
  for (const s of solids) {
    // Split large footprints into boxes that navigation and physics will take.
    const nx = Math.ceil((s.maxX - s.minX) / HULL);
    const nz = Math.ceil((s.maxZ - s.minZ) / HULL);
    const w = (s.maxX - s.minX) / nx;
    const d = (s.maxZ - s.minZ) / nz;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const hull = new Mesh(new BoxGeometry(w, s.height - GROUND, d), hidden);
        hull.position.set(s.minX + w * (i + 0.5), (s.height + GROUND) / 2, s.minZ + d * (j + 0.5));
        hull.name = s.name;
        hull.visible = false;
        collision.add(hull);
        const chunk = chunkAt(chunkKey(hull.position.x, hull.position.z));
        cover(chunk, s.minX + w * i, s.minX + w * (i + 1), s.minZ + d * j, s.minZ + d * (j + 1));
        chunk.solids.push(hull);
      }
    }
    if (s.name.startsWith('BLD_') && !s.drawn) {
      const key = chunkKey((s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2);
      const box = new BoxGeometry(s.maxX - s.minX, s.height - GROUND, s.maxZ - s.minZ)
        .translate((s.minX + s.maxX) / 2, (s.height + GROUND) / 2, (s.minZ + s.maxZ) / 2)
        .toNonIndexed();
      const list = far.get(key) ?? [];
      list.push(paint(box, s.color ?? FAR_GREY));
      far.set(key, list);
    }
  }
  for (const [key, geometries] of far) {
    const mesh = merged(`Silhouette_${key}`, geometries, false);
    mesh.visible = false;
    chunkAt(key).silhouette = mesh;
    group.add(mesh);
  }
  const fillNext = (x: number, z: number, within = Infinity) => {
    let nearest: string | undefined;
    let best = within;
    for (const key of raised.keys()) {
      const d = chunkDistance(chunks.get(key)!, x, z);
      if (d <= best && (nearest === undefined || d < best)) [nearest, best] = [key, d];
    }
    if (nearest === undefined) return false;
    fill(nearest);
    return true;
  };
  while (fillNext(start?.x ?? 0, start?.z ?? 0, start ? FILLED_AT_START : Infinity));
  // These boxes never move: without this, over a thousand of them are placed anew for every picture.
  collision.updateMatrixWorld(true);
  collision.updateMatrixWorld = () => {};
  group.add(collision);
  scene.add(group);
  const cameraRoots = collision.children.filter((h) => h.name.startsWith('BLD_'));
  return { group, solids, collisionRoots: [collision], cameraRoots, chunks: [...chunks.values()], fillNext };
}

/** Boxes standing in for the ferry until its model loads; its length runs along z. */
export function buildFerry(): Group {
  const kit = new Kit();
  kit.box(0xf5f5f0, -3.5, 3.5, -0.4, 1.4, -9, 9);
  kit.box(0x2c6e7a, -3.55, 3.55, 0.4, 0.8, -9.05, 9.05);
  // The cabin is hollow, so that it can be seen into and out of.
  const doorMin = FERRY_DOOR.z - FERRY_DOOR.width / 2;
  const doorMax = FERRY_DOOR.z + FERRY_DOOR.width / 2;
  for (const [minX, maxX] of [[-2.5, -2.35], [2.35, 2.5]]) {
    kit.box(0xf5f5f0, minX, maxX, 1.4, 2.3, -5, doorMin);
    kit.box(0xf5f5f0, minX, maxX, 1.4, 2.3, doorMax, 5);
    for (const z of [-5, -3, -1, 1, 3.3, 4.8]) kit.box(0xf5f5f0, minX, maxX, 2.3, 3.5, z, z + 0.2);
    kit.box(0x2c6e7a, minX, maxX, 3.5, 3.8, -5, 5);
  }
  for (const [minZ, maxZ] of [[-5, -4.85], [4.85, 5]]) {
    kit.box(0xf5f5f0, -2.35, 2.35, 1.4, 2.3, minZ, maxZ);
    for (const x of [-1.6, 0, 1.6]) kit.box(0xf5f5f0, x - 0.1, x + 0.1, 2.3, 3.5, minZ, maxZ);
    kit.box(0x2c6e7a, -2.35, 2.35, 3.5, 3.8, minZ, maxZ);
  }
  kit.box(0xf5f5f0, -2.6, 2.6, 3.8, 3.95, -5.1, 5.1);
  // Benches: the passenger's and one like it.
  for (const z of [FERRY_SEAT.z, -FERRY_SEAT.z]) kit.box(0x35586b, -1.3, 1.3, 1.4, 1.85, z - 0.25, z + 0.25);
  kit.post(0xc4452f, 0, -3, 3.95, 5.9, 0.6, 10);
  const group = new Group();
  group.name = 'PLACEHOLDER_Ferry';
  group.add(...kit.meshes());
  const { hinge, foot } = FERRY_GANGWAY;
  const length = Math.hypot(foot.x - hinge.x, hinge.y - foot.y);
  for (const [name, side] of [['Left', -1], ['Right', 1]] as const) {
    const ramp = new Kit();
    ramp.box(0xb88b5a, side < 0 ? -length : 0, side < 0 ? 0 : length, -0.08, 0, -0.6, 0.6);
    const gangway = new Group();
    gangway.name = `Ferry_Gangway_${name}`;
    gangway.position.set(side * hinge.x, hinge.y, hinge.z);
    gangway.add(...ramp.meshes());
    group.add(gangway);
  }
  return group;
}
