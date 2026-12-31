import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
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
  const clusters: Array<{ r: number; y: number; ox: number; oz: number; sx: number; sy: number; sz: number }> = [
    { r: 1.65, y: 4.3, ox: 0.35, oz: -0.25, sx: 1.2, sy: 0.75, sz: 1.1 },
    { r: 1.45, y: 4.9, ox: -0.45, oz: 0.35, sx: 1.1, sy: 0.8, sz: 1.2 },
    { r: 1.35, y: 5.5, ox: 0.25, oz: 0.45, sx: 1.15, sy: 0.7, sz: 1.0 },
    { r: 1.25, y: 6.1, ox: -0.2, oz: -0.35, sx: 1.05, sy: 0.8, sz: 1.1 },
    { r: 1.05, y: 6.7, ox: 0.05, oz: 0.05, sx: 1.0, sy: 0.85, sz: 1.0 },
  ];

  for (const t of clusters) {
    const c = new DodecahedronGeometry(t.r, 1);
    c.scale(t.sx, t.sy, t.sz);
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

/** Original grass tuft: curved, tapered blades fanned around the root. */
export function createGrassTuftGeometry(blades = 13): BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996;
    const root = 0.03 + (i % 5) * 0.035;
    const height = 0.42 + ((i * 7) % 5) * 0.09;
    const lean = 0.1 + ((i * 3) % 4) * 0.07;
    const width = 0.022;
    const ox = Math.cos(a) * root;
    const oz = Math.sin(a) * root;
    const base = pos.length / 3;
    for (const [t, w] of [[0, 1], [0.55, 0.75], [1, 0]]) {
      const out = lean * t * t;
      for (const side of w > 0 ? [-1, 1] : [0]) {
        pos.push(ox + Math.cos(a) * out - Math.sin(a) * width * w * side, height * t, oz + Math.sin(a) * out + Math.cos(a) * width * w * side);
        norm.push(Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35);
        uv.push(side * 0.5 + 0.5, t);
      }
    }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Far version of an ez-tree crown: every third leaf card, enlarged to keep the same cover. */
export function thinLeafCards(src: BufferGeometry, keepEvery = 3, scale = 1.7): BufferGeometry {
  const idx = src.index!;
  const pos = src.attributes.position;
  const CARD = 4;
  const out = src.clone();
  const p = out.attributes.position;
  for (let c = 0; c + CARD <= pos.count; c += CARD) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let k = 0; k < CARD; k++) {
      cx += pos.getX(c + k) / CARD;
      cy += pos.getY(c + k) / CARD;
      cz += pos.getZ(c + k) / CARD;
    }
    for (let k = 0; k < CARD; k++) {
      p.setXYZ(c + k, cx + (pos.getX(c + k) - cx) * scale, cy + (pos.getY(c + k) - cy) * scale, cz + (pos.getZ(c + k) - cz) * scale);
    }
  }
  const kept: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    if (Math.floor(idx.getX(i) / CARD) % keepEvery === 0) kept.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  }
  out.setIndex(kept);
  return out;
}
