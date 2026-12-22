import type { Object3D } from 'three';

/**
 * Additive bone rotations layered on top of the AnimationMixer. The mixer only rewrites a bone
 * when its sampled value changes, so every offset must be removed again before the next update,
 * otherwise it accumulates and the bone spins.
 */
export class ProceduralOffsets {
  private applied: [Object3D, 'x' | 'y' | 'z', number][] = [];

  add(bone: Object3D, axis: 'x' | 'y' | 'z', value: number) {
    bone.rotation[axis] += value;
    this.applied.push([bone, axis, value]);
  }

  revert() {
    for (const [bone, axis, value] of this.applied) bone.rotation[axis] -= value;
    this.applied.length = 0;
  }
}
