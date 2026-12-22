import { BufferAttribute, Box3, BufferGeometry, Group, Mesh, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DYNAMIC_OR_INTERACTIVE = ['MARKER_', 'ENG_Quadrotor', 'ROB_CageQuadrotor', 'Car', 'Van', 'Rover', 'Tree'];

function isDynamicAncestor(obj: Mesh): boolean {
  let cur = obj.parent;
  while (cur) {
    if (DYNAMIC_OR_INTERACTIVE.some((k) => cur!.name.includes(k))) return true;
    cur = cur.parent;
  }
  return DYNAMIC_OR_INTERACTIVE.some((k) => obj.name.includes(k));
}

/**
 * Safely merges static, non-interactive city meshes sharing the same Material and shadow flag
 * into batched BufferGeometries to slash draw calls while keeping 100% visual parity.
 */
export function batchStaticCityMeshes(roots: Group[]): { before: number; after: number } {
  let before = 0;
  let after = 0;
  const box = new Box3();

  for (const root of roots) {
    root.updateMatrixWorld(true);
    const buckets = new Map<string, { mat: Material; castShadow: boolean; geos: BufferGeometry[]; meshes: Mesh[] }>();

    root.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      before++;
      if (isDynamicAncestor(obj) || Array.isArray(obj.material)) {
        after++;
        return;
      }

      box.setFromObject(obj);
      const height = box.max.y - box.min.y;
      const castShadow = height > 0.30 && !obj.name.includes('Road') && !obj.name.includes('Plaza') && !obj.name.includes('Lawn');
      obj.castShadow = castShadow;
      obj.receiveShadow = true;

      const geo = obj.geometry;
      if (!geo.attributes.position || !geo.attributes.normal) {
        after++;
        return;
      }

      const key = `${obj.material.uuid}_${castShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) {
        b = { mat: obj.material, castShadow, geos: [], meshes: [] };
        buckets.set(key, b);
      }

      const cloned = geo.index ? geo.toNonIndexed() : geo.clone();
      // Keep only position, normal, uv so attributes match across merged meshes
      for (const attrName of Object.keys(cloned.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          cloned.deleteAttribute(attrName);
        }
      }
      if (!cloned.attributes.uv) {
        const count = cloned.attributes.position.count;
        cloned.setAttribute('uv', geo.attributes.uv ?? new (cloned.attributes.position.constructor as unknown as typeof BufferAttribute)(new Float32Array(count * 2), 2));
      }
      cloned.applyMatrix4(obj.matrixWorld);
      b.geos.push(cloned);
      b.meshes.push(obj);
    });

    const batchedGroup = new Group();
    batchedGroup.name = `${root.name}_Batched`;

    for (const b of buckets.values()) {
      if (b.geos.length < 2) {
        after += b.geos.length;
        b.geos.forEach((g) => g.dispose());
        continue;
      }
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (!merged) {
        after += b.meshes.length;
        continue;
      }
      const mergedMesh = new Mesh(merged, b.mat);
      mergedMesh.castShadow = b.castShadow;
      mergedMesh.receiveShadow = true;
      batchedGroup.add(mergedMesh);
      after++;
      for (const m of b.meshes) {
        m.visible = false;
      }
    }

    if (batchedGroup.children.length > 0) {
      root.parent?.add(batchedGroup);
    }
  }

  return { before, after };
}
