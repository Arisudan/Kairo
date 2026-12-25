import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';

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
  { root: 'BLD_CoastalResidential2', x: -10, z: -54, width: 12.2, front: 4.1, back: 4.1 },
  { root: 'BLD_CivicTownHall', x: 15, z: -58, width: 23, front: 9.8, back: 6.6 },
  { root: 'BLD_CoastalResidential3', x: 37, z: -54, width: 14.2, front: 4.6, back: 4.6 },
  { root: 'BLD_HarbourWarehouseTerminal', x: 61, z: -55, width: 24.2, front: 7.1, back: 7.1 },
  { root: 'BLD_MarketFrontage', x: -4, z: -31, turned: true, width: 15, front: 4, back: 4 },
  { root: 'BLD_ResearchRoboticsLab', x: 38, z: -31, turned: true, width: 20.2, front: 5.6, back: 5.6 },
];

/** East-west street, and the side street that carries the city's cross road up to it. */
export const NORTH_QUARTER_STREETS = [
  { minX: -16, maxX: 72, minZ: -46, maxZ: -40.3 },
  { minX: 12.3, maxX: 18, minZ: -40.3, maxZ: -17.3 },
];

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
  for (let x = -14; x < 70; x += 6) group.add(box(marking, x, x + 2.4, 0.19, 0.2, -43.3, -43));
  for (let z = -38; z < -19; z += 6) group.add(box(marking, 15, 15.3, 0.19, 0.2, z, z + 2.4));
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
  for (const [z, offset] of [[-39.6, 0], [-46.8, 9]]) {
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
  group.add(collision);
  scene.add(group);
  return { group, collisionRoots: [collision], cameraRoots };
}
