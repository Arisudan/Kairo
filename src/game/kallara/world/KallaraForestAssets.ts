import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Builds a multi-branched, root-flared tree trunk geometry.
 */
export function createDetailedTrunkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];

  // Main tapered trunk
  const main = new CylinderGeometry(0.14, 0.38, 5.2, 8);
  main.translate(0, 2.6, 0);
  parts.push(main);

  // 3 primary angled branches
  const branchAngles = [0.4, 2.5, 4.6];
  branchAngles.forEach((ang, idx) => {
    const b = new CylinderGeometry(0.05, 0.11, 1.8, 6);
    b.translate(0, 0.9, 0);
    b.rotateZ(0.65);
    b.rotateY(ang);
    b.translate(0, 2.8 + idx * 0.55, 0);
    parts.push(b);
  });

  // 3 exposed root flares
  for (let i = 0; i < 3; i++) {
    const root = new CylinderGeometry(0.08, 0.16, 0.9, 5);
    root.rotateZ(1.1);
    root.rotateY((i / 3) * Math.PI * 2 + 0.3);
    root.translate(0, 0.18, 0);
    parts.push(root);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds an irregular, multi-tiered foliage canopy (not a single cone).
 */
export function createLayeredCanopyGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const tiers: Array<{ r: number; h: number; y: number; ox: number; oz: number; ry: number }> = [
    { r: 2.2, h: 2.6, y: 3.8, ox: 0.15, oz: -0.1, ry: 0.2 },
    { r: 1.85, h: 2.4, y: 4.9, ox: -0.18, oz: 0.14, ry: 1.1 },
    { r: 1.35, h: 2.1, y: 5.9, ox: 0.1, oz: 0.12, ry: 2.3 },
    { r: 0.85, h: 1.6, y: 6.7, ox: -0.05, oz: -0.08, ry: 0.7 },
  ];

  for (const t of tiers) {
    const c = new ConeGeometry(t.r, t.h, 7);
    c.rotateY(t.ry);
    c.translate(t.ox, t.y, t.oz);
    parts.push(c);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds a multi-frond fern/undergrowth cluster.
 */
export function createFernClusterGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const frond = new ConeGeometry(0.18, 0.95, 4);
    frond.translate(0, 0.45, 0);
    frond.rotateZ(0.55 + (i % 2) * 0.2);
    frond.rotateY((i / 5) * Math.PI * 2);
    parts.push(frond);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function createBoulderGeometry(): BufferGeometry {
  return new DodecahedronGeometry(0.75, 1);
}
