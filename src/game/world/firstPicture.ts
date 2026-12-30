import { Material, Mesh, Vector3, type Object3D } from 'three';

/** How many kinds of material the first picture may need; the browser prepares a shader for each. */
const AT_ONCE = 6;

/** Meshes with the same answer here share a shader. */
function kind(mesh: Mesh, material: Material): string {
  const m = material as Material & Record<string, unknown>;
  const maps = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'envMap', 'lightMap', 'bumpMap']
    .filter((name) => m[name]).join();
  const any = mesh as Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean };
  return [m.type, m.customProgramCacheKey(), maps, m.vertexColors, m.transparent, m.alphaTest > 0, m.side, m.flatShading, m.fog,
    any.isInstancedMesh, Boolean(any.instanceColor), any.isSkinnedMesh, mesh.geometry.attributes.color?.itemSize].join('|');
}

/**
 * The first picture waits for a shader for every kind of material in it, which takes seconds without
 * a fast graphics card. So it shows only the kinds that fill most of the view around `focus`, where the player arrives. Each call of
 * the function returned prepares the next kind, which appears once `prepare` has its shader ready.
 */
export function drawByKinds(world: Object3D, focus: Vector3, prepare: (meshes: Object3D[]) => Promise<unknown>): () => void {
  const kinds = new Map<string, { size: number; hidden: Array<{ mesh: Object3D; mask: number }> }>();
  const at = new Vector3();
  world.traverseVisible((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const key = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => kind(mesh, m)).join('&');
    const group = kinds.get(key) ?? { size: 0, hidden: [] };
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const { center, radius: own } = mesh.geometry.boundingSphere!;
    const radius = own * mesh.matrixWorld.getMaxScaleOnAxis(); // city models are enlarged as a whole
    const away = Math.max(1, at.copy(center).applyMatrix4(mesh.matrixWorld).distanceTo(focus) - radius);
    group.size += (radius / away) ** 2;
    group.hidden.push({ mesh, mask: mesh.layers.mask });
    kinds.set(key, group);
  });
  const waiting = [...kinds.values()].sort((a, b) => b.size - a.size);
  void prepare(waiting.splice(0, AT_ONCE).map(({ hidden }) => hidden[0].mesh));
  for (const { hidden } of waiting) for (const { mesh } of hidden) mesh.layers.mask = 0;
  return () => {
    const next = waiting.shift()?.hidden;
    if (!next) return;
    const reveal = () => next.forEach(({ mesh, mask }) => { mesh.layers.mask = mask; });
    void prepare([next[0].mesh]).then(reveal, reveal); // a shader that will not prepare still gets drawn
  };
}
