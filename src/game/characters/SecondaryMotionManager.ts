import { Bone, Group, MathUtils } from 'three';

/**
 * Lightweight runtime spring-damper secondary motion for hair/ponytail and upper-torso/backpack sway.
 * Activated on near/medium LOD characters after AnimationMixer updates.
 */
export class SecondaryMotionManager {
  private hairBone: Bone | null = null;
  private chestBone: Bone | null = null;
  private hairPitch = 0;
  private hairPitchVel = 0;
  private hairRoll = 0;
  private hairRollVel = 0;

  bind(root: Group) {
    this.hairBone = null;
    this.chestBone = null;
    root.traverse((o) => {
      if (!(o instanceof Bone)) return;
      if (o.name === 'DEF-HairTail') this.hairBone = o;
      if (o.name === 'DEF-spine.003') this.chestBone = o;
    });
  }

  update(dt: number, speed: number, vy: number, yawDelta: number) {
    const safeDt = Math.min(dt, 0.033);
    const stiffness = 68;
    const damping = 9.5;

    // Target hair lag based on forward speed, vertical bounce, and turning inertia
    const targetPitch = MathUtils.clamp(speed * 0.075 - vy * 0.08, -0.45, 0.55);
    const targetRoll = MathUtils.clamp(-yawDelta * 0.55, -0.4, 0.4);

    const accP = (targetPitch - this.hairPitch) * stiffness - this.hairPitchVel * damping;
    this.hairPitchVel += accP * safeDt;
    this.hairPitch += this.hairPitchVel * safeDt;

    const accR = (targetRoll - this.hairRoll) * stiffness - this.hairRollVel * damping;
    this.hairRollVel += accR * safeDt;
    this.hairRoll += this.hairRollVel * safeDt;

    if (this.hairBone) {
      this.hairBone.rotation.x += this.hairPitch;
      this.hairBone.rotation.z += this.hairRoll;
    }
    if (this.chestBone) {
      this.chestBone.rotation.z += this.hairRoll * 0.14;
    }
  }
}
