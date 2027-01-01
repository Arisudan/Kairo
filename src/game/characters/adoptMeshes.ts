import { Bone, Material, Mesh, Object3D, Skeleton, SkinnedMesh, Texture } from 'three';

const skinned = (root: Object3D): SkinnedMesh[] => {
  const found: SkinnedMesh[] = [];
  root.traverse((o) => { if (o instanceof SkinnedMesh) found.push(o); });
  return found;
};

/**
 * Moves the skinned meshes of `detailed` onto the bones of `rig`, in place of the rig's own, which are
 * freed. The animation, offsets and ragdoll work on the bones, so they carry on without a break.
 * Both models must have the same bones; nothing is changed if one is missing.
 */
export function adoptMeshes(rig: Object3D, detailed: Object3D): SkinnedMesh[] {
  const bones = new Map<string, Bone>();
  rig.traverse((o) => { if (o instanceof Bone) bones.set(o.name, o); });
  const old = skinned(rig);
  const next = skinned(detailed);
  const skeletons = next.map((mesh) => new Skeleton(mesh.skeleton.bones.map((bone) => {
    const own = bones.get(bone.name);
    if (!own) throw new Error(`The rig has no bone ${bone.name}`);
    return own;
  }), mesh.skeleton.boneInverses));
  const parent = old[0].parent!;
  next.forEach((mesh, i) => {
    parent.add(mesh);
    mesh.bind(skeletons[i], mesh.bindMatrix);
  });
  for (const mesh of old) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.skeleton.dispose();
    for (const material of ([] as Material[]).concat((mesh as Mesh).material)) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
  }
  return next;
}
