import {
  type BufferGeometry,
  CylinderGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type KallaraTreeSpeciesKind = 'broadleaf' | 'emergent' | 'palm';

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates three visually distinct, original tropical tree species:
 * - broadleaf: wide spreading limbs & dense layered leaf-card clusters
 * - emergent: tall rainforest giant with high sunlit crown
 * - palm: curved coastal trunk with radiating arched palm fronds
 */
export function createRecursiveTreeGeometry(
  seed = 101,
  species: KallaraTreeSpeciesKind = 'broadleaf',
): { barkGeo: BufferGeometry; leafGeo: BufferGeometry } {
  const rand = seeded(seed);
  const barkParts: BufferGeometry[] = [];
  const leafParts: BufferGeometry[] = [];

  if (species === 'palm') {
    // Curved segmented palm trunk
    let cur = new Vector3(0, 0, 0);
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const dir = new Vector3(0.12 + i * 0.03, 1.0, 0.05).normalize();
      const len = 1.15;
      const rB = 0.24 - i * 0.02;
      const rT = 0.22 - i * 0.02;
      const seg = new CylinderGeometry(rT, rB, len, 7);
      seg.translate(0, len * 0.5, 0);
      const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
      seg.applyMatrix4(new Matrix4().compose(cur, quat, new Vector3(1, 1, 1)));
      barkParts.push(seg.index ? seg.toNonIndexed() : seg);
      cur = cur.clone().addScaledVector(dir, len);
    }
    // 9 radiating arched palm fronds
    for (let i = 0; i < 9; i++) {
      const yaw = (i / 9) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const frond = new PlaneGeometry(0.65, 2.8, 1, 3);
      frond.translate(0, 1.4, 0);
      frond.rotateX(1.15 + (rand() - 0.5) * 0.25);
      frond.rotateY(yaw);
      frond.translate(cur.x, cur.y, cur.z);
      leafParts.push(frond.index ? frond.toNonIndexed() : frond);
    }
  } else {
    const isEmergent = species === 'emergent';
    const trunkLen = isEmergent ? 6.8 : 4.2;
    const trunkR = isEmergent ? 0.38 : 0.34;
    const spreadBase = isEmergent ? 0.32 : 0.58;

    const addBranch = (
      origin: Vector3,
      dir: Vector3,
      length: number,
      rBottom: number,
      rTop: number,
      depth: number,
    ) => {
      const seg = new CylinderGeometry(rTop, rBottom, length, depth === 0 ? 9 : 6);
      seg.translate(0, length * 0.5, 0);
      const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
      seg.applyMatrix4(new Matrix4().compose(origin, quat, new Vector3(1, 1, 1)));
      barkParts.push(seg.index ? seg.toNonIndexed() : seg);

      const tip = origin.clone().addScaledVector(dir.clone().normalize(), length);

      if (depth >= 2) {
        const cards = isEmergent ? 4 : 5;
        for (let i = 0; i < cards; i++) {
          const card = new PlaneGeometry(isEmergent ? 1.05 : 1.25, isEmergent ? 1.05 : 1.25);
          card.rotateX((rand() - 0.5) * 1.4);
          card.rotateY(rand() * Math.PI * 2);
          card.rotateZ((rand() - 0.5) * 1.2);
          card.translate(
            tip.x + (rand() - 0.5) * 0.75,
            tip.y + (rand() - 0.5) * 0.45,
            tip.z + (rand() - 0.5) * 0.75,
          );
          leafParts.push(card.index ? card.toNonIndexed() : card);
        }
        return;
      }

      const childCount = depth === 0 ? (isEmergent ? 4 : 5) : 3;
      for (let i = 0; i < childCount; i++) {
        const yaw = (i / childCount) * Math.PI * 2 + (rand() - 0.5) * 0.6;
        const spread = spreadBase + rand() * 0.3;
        const childDir = new Vector3(
          Math.cos(yaw) * spread,
          (isEmergent ? 0.92 : 0.7) + rand() * 0.2,
          Math.sin(yaw) * spread,
        ).normalize();
        const startFrac = depth === 0 ? (isEmergent ? 0.78 : 0.58) + (i / childCount) * 0.2 : 0.85;
        const start = origin.clone().lerp(tip, startFrac);
        addBranch(start, childDir, length * (0.55 + rand() * 0.14), rTop * 0.9, rTop * 0.52, depth + 1);
      }
    };

    addBranch(new Vector3(0, 0, 0), new Vector3(0.03, 1, -0.02), trunkLen, trunkR, trunkR * 0.5, 0);
  }

  const barkGeo = mergeGeometries(barkParts, false);
  const leafGeo = mergeGeometries(leafParts, false);
  barkParts.forEach((p) => p.dispose());
  leafParts.forEach((p) => p.dispose());
  return { barkGeo, leafGeo };
}
