import { Color, Mesh, MeshStandardMaterial, type Group } from 'three';

export type AppearanceOverride = {
  skinColor?: number;
  jacketColor: number;
  pantsColor: number;
  hairColor: number;
};

const materialPool = new Map<string, MeshStandardMaterial>();

function getPooledMat(key: string, color: number, roughness: number, baseMat?: MeshStandardMaterial): MeshStandardMaterial {
  const fullKey = `${key}_${color}_${roughness}`;
  let mat = materialPool.get(fullKey);
  if (!mat) {
    if (baseMat) {
      mat = baseMat.clone();
      mat.color = new Color(color);
      mat.roughness = roughness;
    } else {
      // Named for its part, so a figure already dressed can be dressed again.
      mat = new MeshStandardMaterial({ color, roughness, name: key[0]!.toUpperCase() + key.slice(1) });
    }
    materialPool.set(fullKey, mat);
  }
  return mat;
}

/**
 * Applies pooled per-character material variation (skin tone, jacket, pants, hair)
 * to cloned MPFB2 archetype meshes without duplicating GPU textures.
 */
export class CharacterAppearance {
  static apply(root: Group, opts: AppearanceOverride, npcId?: string) {
    const jacketMat = getPooledMat('jacket', opts.jacketColor, 0.68);
    const pantsMat = getPooledMat('pants', opts.pantsColor, 0.78);
    const hairMat = getPooledMat('hair', opts.hairColor, 0.72);

    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (npcId) o.userData.npcId = npcId;

      if (Array.isArray(o.material)) {
        o.material = o.material.map((m) => {
          const sm = m as MeshStandardMaterial;
          const mName = sm?.name ?? '';
          if (mName.includes('Jacket')) return jacketMat;
          if (mName.includes('Pants')) return pantsMat;
          if (mName.includes('Hair')) return hairMat;
          if (mName.includes('Skin') && opts.skinColor !== undefined) {
            return getPooledMat('skin', opts.skinColor, sm.roughness ?? 0.56, sm);
          }
          return m;
        });
        return;
      }

      const mat = o.material as MeshStandardMaterial | undefined;
      const mName = mat?.name ?? '';
      if (mName.includes('Jacket')) {
        o.material = jacketMat;
      } else if (mName.includes('Pants')) {
        o.material = pantsMat;
      } else if (mName.includes('Hair')) {
        o.material = hairMat;
      } else if (mName.includes('Skin') && opts.skinColor !== undefined && mat) {
        o.material = getPooledMat('skin', opts.skinColor, mat.roughness ?? 0.56, mat);
      }
    });
  }
}
