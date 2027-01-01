import type { Bone, Group } from 'three';
import { ProceduralOffsets } from './ProceduralOffsets';

/** Bends the legs and back over whatever clip is playing, and lowers the body by as much. */
export class CrouchPose {
  readonly offsets = new ProceduralOffsets();
  private bones: [Bone, number][] = [];

  bind(root: Group) {
    this.bones = [];
    // The turn of each bone about its own x axis when fully down.
    const bend: Record<string, number> = { 'DEF-thighL': -1.25, 'DEF-thighR': -1.25, 'DEF-shinL': 1.9, 'DEF-shinR': 1.9, 'DEF-footL': -0.55, 'DEF-footR': -0.55, 'DEF-spine001': 0.3, 'DEF-spine003': 0.2 };
    root.traverse((o) => {
      // The loader drops the dots from bone names.
      const turn = bend[o.name.replaceAll('.', '')];
      if (turn !== undefined && (o as Bone).isBone) this.bones.push([o as Bone, turn]);
    });
  }

  /** `amount` runs from 0, upright, to 1, fully down. */
  apply(root: Group, amount: number) {
    if (amount <= 0.001) return;
    for (const [bone, turn] of this.bones) this.offsets.add(bone, 'x', turn * amount);
    root.position.y -= 0.42 * amount;
  }
}
