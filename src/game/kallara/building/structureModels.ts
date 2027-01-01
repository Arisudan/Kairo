/**
 * Meshes for Kallara structures. Each part belongs to one contributed unit of one material,
 * so the model itself grows as the player adds resources.
 */
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { SiteState, StructureType } from './construction.ts';

export interface StructureMaterials {
  wood: Material;
  darkWood: Material;
  stone: Material;
  thatch: Material;
  blueprint: Material;
}

interface Part {
  item: string;
  unit: number;
  geometry: BufferGeometry;
  material: keyof StructureMaterials;
  position: [number, number, number];
  rotation?: [number, number, number];
}

const beam = (from: Vector3, to: Vector3, radius: number, item: string, unit: number, material: keyof StructureMaterials = 'wood'): Part => {
  const dir = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius * 0.92, radius, dir.length(), 7);
  const mid = from.clone().add(to).multiplyScalar(0.5);
  dir.normalize();
  // Cylinders point along +Y; rotate that onto the beam direction (Euler XYZ).
  const rz = Math.asin(Math.max(-1, Math.min(1, -dir.x)));
  const rx = Math.atan2(dir.z, dir.y);
  return { item, unit, geometry, material, position: [mid.x, mid.y, mid.z], rotation: [rx, 0, rz] };
};

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function shelterParts(): Part[] {
  const parts: Part[] = [];
  // 1: low back posts and beam. 2: tall front posts and beam. 3 and 4: rafters and thatch.
  for (const x of [-1.15, 1.15]) parts.push(beam(v(x, -0.15, -0.95), v(x, 1.15, -0.95), 0.1, 'log', 0));
  parts.push(beam(v(-1.3, 1.17, -0.95), v(1.3, 1.17, -0.95), 0.09, 'log', 0));
  for (const x of [-1.15, 1.15]) parts.push(beam(v(x, -0.15, 0.95), v(x, 1.98, 0.95), 0.11, 'log', 1));
  parts.push(beam(v(-1.3, 2.0, 0.95), v(1.3, 2.0, 0.95), 0.09, 'log', 1));
  for (const x of [-1.1, -0.37, 0.37, 1.1]) parts.push(beam(v(x, 1.22, -1.05), v(x, 2.1, 1.05), 0.06, 'log', 2, 'darkWood'));
  for (let i = 0; i < 5; i++) parts.push(beam(v(-1.15, 0.12 + i * 0.22, -1.0), v(1.15, 0.12 + i * 0.22, -1.0), 0.1, 'log', 2));
  const pitch = -Math.atan2(0.88, 2.1);
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    parts.push({
      item: 'log', unit: 3, material: 'thatch',
      geometry: new BoxGeometry(2.7, 0.07, 0.45),
      position: [0, 1.32 + t * 0.88, -1.05 + t * 2.1],
      rotation: [pitch, 0, 0],
    });
  }
  return parts;
}

function wallParts(): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 10; i++) {
    const unit = Math.floor(i / 2);
    const x = -1.8 + i * 0.4;
    const h = 1.95 + ((i * 7) % 3) * 0.09;
    parts.push({ item: 'log', unit, material: 'wood', geometry: new CylinderGeometry(0.19, 0.21, h, 8), position: [x, h / 2 - 0.15, 0] });
    parts.push({ item: 'log', unit, material: 'darkWood', geometry: new ConeGeometry(0.19, 0.38, 8), position: [x, h - 0.15 + 0.19, 0] });
  }
  for (const y of [0.55, 1.35]) parts.push(beam(v(-2.0, y, 0.23), v(2.0, y, 0.23), 0.06, 'log', 4, 'darkWood'));
  return parts;
}

function logHolderParts(): Part[] {
  const parts: Part[] = [
    beam(v(-0.9, 0.08, -0.35), v(0.9, 0.08, -0.35), 0.07, 'stick', 0),
    beam(v(-0.9, 0.08, 0.35), v(0.9, 0.08, 0.35), 0.07, 'stick', 1),
  ];
  const posts: Array<[number, number]> = [[-0.82, -0.45], [0.82, -0.45], [-0.82, 0.45], [0.82, 0.45]];
  posts.forEach(([x, z], i) => parts.push(beam(v(x, -0.1, z), v(x, 0.92, z), 0.055, 'stick', 2 + i, 'darkWood')));
  return parts;
}

function campfireParts(): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push({
      item: 'small_stone', unit: Math.floor(i / 2), material: 'stone',
      geometry: new DodecahedronGeometry(0.17, 0),
      position: [Math.cos(a) * 0.55, 0.09, Math.sin(a) * 0.55],
      rotation: [i * 0.7, i * 1.3, 0],
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    parts.push(beam(v(Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4), v(Math.cos(a) * 0.04, 0.5, Math.sin(a) * 0.04), 0.045, 'stick', i, 'darkWood'));
  }
  return parts;
}

const BUILDERS: Record<StructureType, () => Part[]> = {
  temporary_shelter: shelterParts,
  defensive_wall: wallParts,
  log_holder: logHolderParts,
  campfire: campfireParts,
};

export function createStructureMaterials(): StructureMaterials {
  return {
    wood: new MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.93 }),
    darkWood: new MeshStandardMaterial({ color: 0x3f2b1b, roughness: 0.95 }),
    stone: new MeshStandardMaterial({ color: 0x6b6f72, roughness: 0.96 }),
    thatch: new MeshStandardMaterial({ color: 0x6f6a3a, roughness: 1 }),
    blueprint: new MeshStandardMaterial({ color: 0x56b4e9, transparent: true, opacity: 0.28, depthWrite: false }),
  };
}

/** A part whose unit has been contributed is solid; the rest stay as translucent blueprint. */
export function buildStructure(type: StructureType, materials: StructureMaterials, contributed: SiteState['contributed']): Group {
  const group = new Group();
  for (const part of BUILDERS[type]()) {
    const done = part.unit < (contributed[part.item] ?? 0);
    const mesh = new Mesh(part.geometry, done ? materials[part.material] : materials.blueprint);
    mesh.position.set(...part.position);
    if (part.rotation) mesh.rotation.set(...part.rotation);
    mesh.castShadow = done;
    mesh.receiveShadow = done;
    mesh.userData.built = done;
    group.add(mesh);
  }
  return group;
}

/** Ghost used while choosing a spot: every part in one material. */
export function buildGhost(type: StructureType, material: Material): Group {
  const group = new Group();
  for (const part of BUILDERS[type]()) {
    const mesh = new Mesh(part.geometry, material);
    mesh.position.set(...part.position);
    if (part.rotation) mesh.rotation.set(...part.rotation);
    group.add(mesh);
  }
  return group;
}

export function disposeStructure(group: Group): void {
  group.traverse((o) => (o as Mesh).geometry?.dispose());
  group.removeFromParent();
}

/** Solid volumes of a finished structure, in local space. */
export const STRUCTURE_COLLIDERS: Record<StructureType, Array<{ at: [number, number, number]; half: [number, number, number] }>> = {
  temporary_shelter: [
    { at: [-1.15, 0.6, -0.95], half: [0.1, 0.7, 0.1] },
    { at: [1.15, 0.6, -0.95], half: [0.1, 0.7, 0.1] },
    { at: [-1.15, 1.0, 0.95], half: [0.11, 1.0, 0.11] },
    { at: [1.15, 1.0, 0.95], half: [0.11, 1.0, 0.11] },
    { at: [0, 0.6, -1.0], half: [1.15, 0.6, 0.12] },
  ],
  defensive_wall: [{ at: [0, 1.0, 0], half: [2.0, 1.1, 0.24] }],
  log_holder: [{ at: [0, 0.45, 0], half: [0.9, 0.5, 0.48] }],
  campfire: [{ at: [0, 0.3, 0], half: [0.5, 0.3, 0.5] }],
};
