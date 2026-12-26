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
  { root: 'BLD_CoastalResidential2', x: -10, z: -55.8, width: 12.2, front: 4.1, back: 4.1 },
  { root: 'BLD_CivicTownHall', x: 15, z: -61.3, width: 23, front: 9.8, back: 6.6 },
  { root: 'BLD_CoastalResidential3', x: 37, z: -56.4, width: 14.2, front: 4.6, back: 4.6 },
  { root: 'BLD_HarbourWarehouseTerminal', x: 61, z: -58.6, width: 24.2, front: 7.1, back: 7.1 },
  { root: 'BLD_MarketFrontage', x: -4, z: -30.2, turned: true, width: 15, front: 4, back: 4 },
  { root: 'BLD_ResearchRoboticsLab', x: 38, z: -29, turned: true, width: 20.2, front: 5.6, back: 5.6 },
];

/** East-west street, and the side street that carries the city's cross road up to it. */
export const NORTH_QUARTER_STREETS = [
  { minX: -16, maxX: 72, minZ: -48.25, maxZ: -38.05 },
  { minX: 12.3, maxX: 18, minZ: -38.05, maxZ: -17.3 },
];

/** Sidewalks beside the two streets; 2.4 m is the width of the coastal street kit. */
export const NORTH_QUARTER_SIDEWALKS = [
  { minX: -16, maxX: 72, minZ: -50.65, maxZ: -48.25 },
  { minX: -16, maxX: 12.3, minZ: -38.05, maxZ: -35.65 },
  { minX: 18, maxX: 72, minZ: -38.05, maxZ: -35.65 },
  { minX: 9.9, maxX: 12.3, minZ: -35.65, maxZ: -17.3 },
  { minX: 18, maxX: 20.4, minZ: -35.65, maxZ: -17.3 },
];

/**
 * Benches and palm planters, in the 0.9 m strip next to the kerb, so 1.5 m stays clear
 * for walking. `back` is the direction from a bench's seat to its backrest.
 */
export const NORTH_QUARTER_FURNITURE: { kind: 'bench' | 'planter'; x: number; z: number; back?: -1 | 1 }[] = [
  ...[-10, 26, 44, 62].map((x) => ({ kind: 'planter' as const, x, z: -48.7 })),
  ...[-2, 36, 55].map((x) => ({ kind: 'bench' as const, x, z: -48.75, back: -1 as const })),
  ...[-9, 27, 47, 65].map((x) => ({ kind: 'planter' as const, x, z: -37.6 })),
  ...[1, 33, 53].map((x) => ({ kind: 'bench' as const, x, z: -37.55, back: 1 as const })),
];

const FURNITURE_SIZE = { bench: { width: 1.65, depth: 0.6, height: 1.05 }, planter: { width: 1.3, depth: 0.8, height: 0.8 } };

/** Zebra crossings, as the striped areas of road they cover. */
export const NORTH_QUARTER_CROSSINGS = [
  // The crossings of the main street are drawn with their signals, in `traffic/SignalLights.ts`.
  { minX: 12.3, maxX: 18, minZ: -35.15, maxZ: -32.75, alongX: false },
];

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
  const stripe = paint(0xf0e9d6, 0.7);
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
  for (const [minX, maxX, z] of [[-16, 72, -48.25], [-16, 12.3, -38.05], [18, 72, -38.05]]) {
    block(kerb, (minX + maxX) / 2, 0.19, z, maxX - minX, 0.08, 0.16);
  }
  for (const x of [12.3, 18]) block(kerb, x, 0.19, -28.8, 0.16, 0.08, 23);

  for (const c of NORTH_QUARTER_CROSSINGS) {
    const span = c.alongX ? c.maxZ - c.minZ : c.maxX - c.minX;
    for (let at = 0.3; at + 0.4 <= span; at += 0.75) {
      if (c.alongX) block(stripe, (c.minX + c.maxX) / 2, 0.196, c.minZ + at + 0.2, c.maxX - c.minX, 0.012, 0.4);
      else block(stripe, c.minX + at + 0.2, 0.196, (c.minZ + c.maxZ) / 2, 0.4, 0.012, c.maxZ - c.minZ);
    }
  }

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
    mesh.castShadow = material !== concrete && material !== kerb && material !== stripe;
    mesh.receiveShadow = true;
    geometries.forEach((g) => g.dispose());
    dressing.add(mesh);
  }
  return dressing;
}

function box(material: MeshStandardMaterial, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): Mesh {
  const mesh = new Mesh(new BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), material);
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

  const paving = paint(0xd8cfc0);
  const asphalt = paint(0x4a4d52, 0.92);
  const marking = paint(0xe6b832, 0.7);
  group.add(box(paint(0x8a8378, 0.9), minX - 0.5, maxX + 0.5, -0.8, 0.1, minZ - 0.5, maxZ));
  group.add(box(paving, minX, maxX, 0.1, 0.155, minZ, maxZ));
  for (const s of NORTH_QUARTER_STREETS) group.add(box(asphalt, s.minX, s.maxX, 0.155, 0.19, s.minZ, s.maxZ));
  const white = paint(0xf0e9d6, 0.7);
  for (const z of [-43.37, -42.93]) group.add(box(marking, -16, 72, 0.19, 0.2, z - 0.07, z + 0.07));
  for (let x = -14; x < 70; x += 6) {
    for (const z of [-45.7, -40.6]) group.add(box(white, x, x + 2.4, 0.19, 0.2, z - 0.07, z + 0.07));
  }
  for (let z = -33; z < -19; z += 6) group.add(box(marking, 15, 15.3, 0.19, 0.2, z, z + 2.4));
  group.add(box(paint(0x739c58), -17, -13, 0.155, 0.18, -38, -20));
  group.add(box(paint(0x739c58), 56, 76, 0.155, 0.18, -38, -20));

  // Mature trees, 7 to 9 m, and 6 m streetlights along the streets.
  const trunk = paint(0x6f4d32);
  const leaves = paint(0x5a8f49);
  const trunkGeo = new CylinderGeometry(0.22, 0.32, 4, 7);
  const crownGeo = new IcosahedronGeometry(2.2, 0);
  const trees: [number, number][] = [[-15, -23], [-15, -33], [-15, -66], [-5, -66], [30, -65], [47, -64], [60, -23], [72, -31], [64, -35], [3, -66], [27, -23], [8, -23]];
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
  for (const [z, offset] of [[-37.6, 0], [-48.65, 9]]) {
    for (let x = -14 + offset; x <= 70; x += 18) {
      if (x > 10 && x < 20) continue; // keep the junction clear
      const pole = new Mesh(poleGeo, post);
      pole.position.set(x, 3.16, z);
      pole.castShadow = true;
      const head = new Mesh(lampGeo, lamp);
      head.name = 'StreetLight';
      head.position.set(x, 6.2, z);
      group.add(pole, head);
    }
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
