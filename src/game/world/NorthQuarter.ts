import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbrSurface, worldUvs } from './PbrSurface.ts';
import { PAVEMENT, QUARTER_LAMPS, QUARTER_ROAD, SIDE_STREET } from '../../data/roadPlan.ts';

/**
 * The quarter north of KAIRO Central: new land, two streets and the six buildings of the
 * district architecture kit. Unlike the older models it is laid out directly in metres.
 */
export const NORTH_QUARTER_LAND = { minX: -18, maxX: 78, minZ: -70, maxZ: -17 };

/** `front` and `back` are metres from the origin to the walls, toward the door and away from it. */
export type Placement = {
  root: string;
  x: number;
  z: number;
  /** True when the door faces north; the kit's own fronts face south. */
  turned?: boolean;
  width: number;
  front: number;
  back: number;
};

export const NORTH_QUARTER_BUILDINGS: Placement[] = [
  { root: 'BLD_CoastalResidential2', x: -10, z: -59.7, width: 12.2, front: 4.1, back: 4.1 },
  { root: 'BLD_CivicTownHall', x: 15, z: -65.2, width: 23, front: 9.8, back: 6.6 },
  { root: 'BLD_CoastalResidential3', x: 37, z: -60.3, width: 14.2, front: 4.6, back: 4.6 },
  { root: 'BLD_HarbourWarehouseTerminal', x: 61, z: -62.5, width: 24.2, front: 7.1, back: 7.1 },
  { root: 'BLD_MarketFrontage', x: -4, z: -26.3, turned: true, width: 15, front: 4, back: 4 },
  { root: 'BLD_ResearchRoboticsLab', x: 38, z: -25.1, turned: true, width: 20.2, front: 5.6, back: 5.6 },
];

/** East-west street, and the side street that carries the city's cross road up to it. */
export const NORTH_QUARTER_STREETS = [QUARTER_ROAD, SIDE_STREET];

const NORTH_KERB = QUARTER_ROAD.minZ;
const SOUTH_KERB = QUARTER_ROAD.maxZ;
/** Sidewalks beside the two streets; 2.4 m is the width of the coastal street kit. */
export const NORTH_QUARTER_SIDEWALKS = [
  { minX: -16, maxX: 72, minZ: NORTH_KERB - PAVEMENT, maxZ: NORTH_KERB },
  { minX: -16, maxX: SIDE_STREET.minX, minZ: SOUTH_KERB, maxZ: SOUTH_KERB + PAVEMENT },
  { minX: SIDE_STREET.maxX, maxX: 72, minZ: SOUTH_KERB, maxZ: SOUTH_KERB + PAVEMENT },
  { minX: SIDE_STREET.minX - PAVEMENT, maxX: SIDE_STREET.minX, minZ: SOUTH_KERB + PAVEMENT, maxZ: SIDE_STREET.maxZ },
  { minX: SIDE_STREET.maxX, maxX: SIDE_STREET.maxX + PAVEMENT, minZ: SOUTH_KERB + PAVEMENT, maxZ: SIDE_STREET.maxZ },
];

/**
 * Benches and palm planters, in the 0.9 m strip next to the kerb, so 1.5 m stays clear
 * for walking. `back` is the direction from a bench's seat to its backrest.
 */
export const NORTH_QUARTER_FURNITURE: { kind: 'bench' | 'planter'; x: number; z: number; back?: -1 | 1 }[] = [
  ...[-10, 26, 44, 62].map((x) => ({ kind: 'planter' as const, x, z: NORTH_KERB - 0.45 })),
  ...[-2, 36, 55].map((x) => ({ kind: 'bench' as const, x, z: NORTH_KERB - 0.5, back: -1 as const })),
  ...[-9, 27, 47, 65].map((x) => ({ kind: 'planter' as const, x, z: SOUTH_KERB + 0.45 })),
  ...[1, 33, 53].map((x) => ({ kind: 'bench' as const, x, z: SOUTH_KERB + 0.5, back: 1 as const })),
];

const FURNITURE_SIZE = { bench: { width: 1.65, depth: 0.6, height: 1.05 }, planter: { width: 1.3, depth: 0.8, height: 0.8 } };

/** One mesh per material, so the street dressing costs a handful of draw calls. */
function buildStreetDressing(): Group {
  const parts = new Map<MeshStandardMaterial, BufferGeometry[]>();
  const add = (material: MeshStandardMaterial, geometry: BufferGeometry) => {
    const list = parts.get(material) ?? [];
    list.push(geometry.index ? geometry.toNonIndexed() : geometry);
    parts.set(material, list);
  };
  const block = (m: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) =>
    add(m, new BoxGeometry(w, h, d).translate(x, y, z));

  const concrete = paint(0xc4beb2);
  const kerb = paint(0xe6e0d2);
  const wood = paint(0x8a5a34);
  const metal = paint(0x2b2f33, 0.6);
  const cream = paint(0xd9c9a6);
  const soil = paint(0x4a3020);
  const trunk = paint(0x7a5533);
  const leaf = paint(0x3f7d3a);

  for (const s of NORTH_QUARTER_SIDEWALKS) {
    block(concrete, (s.minX + s.maxX) / 2, 0.18, (s.minZ + s.maxZ) / 2, s.maxX - s.minX, 0.05, s.maxZ - s.minZ);
  }
  // Kerbs along the street edges, open where the side street joins.
  for (const [minX, maxX, z] of [[-16, 72, NORTH_KERB], [-16, SIDE_STREET.minX, SOUTH_KERB], [SIDE_STREET.maxX, 72, SOUTH_KERB]]) {
    block(kerb, (minX + maxX) / 2, 0.19, z, maxX - minX, 0.08, 0.16);
  }
  for (const x of [SIDE_STREET.minX, SIDE_STREET.maxX]) block(kerb, x, 0.19, (SIDE_STREET.minZ + SIDE_STREET.maxZ) / 2, 0.16, 0.08, SIDE_STREET.maxZ - SIDE_STREET.minZ);

  for (const { kind, x, z, back = 1 } of NORTH_QUARTER_FURNITURE) {
    if (kind === 'bench') {
      for (let i = 0; i < 4; i++) block(wood, x, 0.66, z - 0.2 + i * 0.13, 1.65, 0.06, 0.1);
      block(wood, x, 1.0, z + back * 0.25, 1.65, 0.4, 0.07);
      for (const dx of [-0.62, 0.62]) {
        block(metal, x + dx, 0.42, z, 0.09, 0.45, 0.48);
        block(metal, x + dx, 0.85, z + back * 0.25, 0.07, 0.6, 0.07);
      }
      continue;
    }
    block(cream, x, 0.51, z, 1.3, 0.62, 0.8);
    block(soil, x, 0.83, z, 1.12, 0.04, 0.62);
    add(trunk, new CylinderGeometry(0.09, 0.13, 2.5, 8).translate(x, 2.05, z));
    for (let i = 0; i < 8; i++) {
      // Fronds point outward and droop a little.
      const frond = new ConeGeometry(0.16, i % 2 ? 1.05 : 1.3, 4)
        .scale(1, 1, 0.3)
        .rotateZ(-Math.PI / 2 - 0.25)
        .translate(i % 2 ? 0.5 : 0.62, -0.13, 0)
        .rotateY((i * Math.PI) / 4);
      add(leaf, frond.translate(x, 3.35, z));
    }
  }

  const dressing = new Group();
  dressing.name = 'NorthQuarterStreetDressing';
  for (const [material, geometries] of parts) {
    const mesh = new Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = material !== concrete && material !== kerb;
    mesh.receiveShadow = true;
    geometries.forEach((g) => g.dispose());
    dressing.add(mesh);
  }
  return dressing;
}

/** A block; with `metres`, its texture is laid one tile per `metres` of ground. */
function box(material: MeshStandardMaterial, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, metres = 0): Mesh {
  let geometry = new BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ);
  if (metres > 0) geometry = worldUvs(geometry, metres);
  const mesh = new Mesh(geometry, material);
  mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

const paint = (color: number, roughness = 0.85) => new MeshStandardMaterial({ color, roughness });

/**
 * Places the kit's buildings. Returns what a walker or car must not pass through, the
 * buildings the follow camera must stay outside of, and the whole quarter.
 */
export function buildNorthQuarter(scene: Object3D, kit: Object3D): {
  group: Group;
  collisionRoots: Object3D[];
  cameraRoots: Object3D[];
} {
  const group = new Group();
  group.name = 'NorthQuarter';
  const { minX, maxX, minZ, maxZ } = NORTH_QUARTER_LAND;

  const paving = pbrSurface('paving_070', { colour: 0xffffff, roughness: 0.85 });
  const asphalt = pbrSurface('road_asphalt_009', { colour: 0xffffff, roughness: 0.92 });
  asphalt.name = 'MAT_Asphalt';
  const marking = pbrSurface('road_lines_020c', { colour: 0xffffff, roughness: 0.7, transparent: true });
  const lawn = pbrSurface('ground_054', { colour: 0xffffff, roughness: 0.95 });
  lawn.name = 'MAT_Grass';
  group.add(box(paint(0x8a8378, 0.9), minX - 0.5, maxX + 0.5, -0.8, 0.1, minZ - 0.5, maxZ));
  group.add(box(paving, minX, maxX, 0.1, 0.155, minZ, maxZ, 2));
  // The main road is drawn with the rest of its length, in `Roads.ts`.
  group.add(box(asphalt, SIDE_STREET.minX, SIDE_STREET.maxX, 0.155, 0.19, SIDE_STREET.minZ, SIDE_STREET.maxZ, 4));
  for (let z = -27; z < -19; z += 6) group.add(box(marking, 15.63, 15.77, 0.19, 0.2, z, z + 3, 4));
  group.add(box(lawn, -17, -13, 0.155, 0.18, -31.7, -20, 3));
  group.add(box(lawn, 56, 76, 0.155, 0.18, -31.7, -20, 3));

  // Mature trees, 7 to 9 m, and 6 m streetlights along the streets.
  const trunk = paint(0x6f4d32);
  const leaves = paint(0x5a8f49);
  const trunkGeo = new CylinderGeometry(0.22, 0.32, 4, 7);
  const crownGeo = new IcosahedronGeometry(2.2, 0);
  const trees: [number, number][] = [[-15, -23], [-15, -30.4], [-15, -66], [-5, -66], [30, -65], [47, -64], [60, -23], [72, -29.5], [64, -29.5], [3, -66], [27, -23], [8, -23]];
  trees.forEach(([x, z], i) => {
    const tree = new Group();
    tree.name = `QuarterTree_${i}`;
    tree.position.set(x, 0.16, z);
    const stem = new Mesh(trunkGeo, trunk);
    stem.position.y = 2;
    const crown = new Mesh(crownGeo, leaves);
    crown.position.y = 5.4 + (i % 3) * 0.6;
    stem.castShadow = crown.castShadow = true;
    tree.add(stem, crown);
    group.add(tree);
  });
  const post = paint(0x33373d, 0.6);
  const lamp = paint(0xffe6a8, 0.4);
  const poleGeo = new CylinderGeometry(0.08, 0.11, 6, 8);
  const lampGeo = new BoxGeometry(0.5, 0.22, 0.5);
  for (const [x, z] of QUARTER_LAMPS) {
    const pole = new Mesh(poleGeo, post);
    pole.position.set(x, 3.16, z);
    pole.castShadow = true;
    const head = new Mesh(lampGeo, lamp);
    head.name = 'StreetLight';
    head.position.set(x, 6.2, z);
    group.add(pole, head);
  }

  group.add(buildStreetDressing());

  // Buildings, each with one simple box for collision and navigation.
  const collision = new Group();
  collision.name = 'NorthQuarterCollision';
  const solid = new MeshStandardMaterial();
  const cameraRoots: Object3D[] = [];
  for (const p of NORTH_QUARTER_BUILDINGS) {
    const building = kit.getObjectByName(p.root);
    if (!building) throw new Error(`district kit is missing ${p.root}`);
    building.position.set(p.x, 0.16, p.z);
    building.rotation.y = p.turned ? Math.PI : 0;
    building.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    });
    group.add(building);
    cameraRoots.push(building);
    const [south, north] = p.turned ? [p.back, p.front] : [p.front, p.back];
    const hull = box(solid, p.x - p.width / 2, p.x + p.width / 2, 0.16, 3.2, p.z - north, p.z + south);
    hull.name = `BLD_Collision_${p.root}`;
    hull.visible = false;
    collision.add(hull);
  }
  for (const [x, z] of trees) {
    const hull = box(solid, x - 0.35, x + 0.35, 0.16, 3.2, z - 0.35, z + 0.35);
    hull.visible = false;
    collision.add(hull);
  }
  for (const { kind, x, z } of NORTH_QUARTER_FURNITURE) {
    const { width, depth, height } = FURNITURE_SIZE[kind];
    const hull = box(solid, x - width / 2, x + width / 2, 0.16, 0.16 + height, z - depth / 2, z + depth / 2);
    hull.name = `PROP_Collision_${kind}`;
    hull.visible = false;
    collision.add(hull);
  }
  group.add(collision);
  scene.add(group);
  return { group, collisionRoots: [collision], cameraRoots };
}
