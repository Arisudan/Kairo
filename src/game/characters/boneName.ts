import type { Object3D } from 'three';

/**
 * The name a bone is looked up by. The loader strips the dots from names ('DEF-spine.006' becomes
 * 'DEF-spine006') and keeps the authored one in userData. Only rigs marked `dottedBones` are matched
 * on it: the older models' limbs do not hang from one another, so they must stay untouched.
 */
export const boneName = (root: Object3D, o: Object3D): string =>
  root.userData.dottedBones ? (o.userData.name as string | undefined) ?? o.name : o.name;
