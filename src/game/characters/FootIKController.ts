import { Bone, Group, MathUtils, Vector3 } from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';

/**
 * Ground-raycast Foot IK & pelvis height adjustment for uneven terrain, curbs, and slopes.
 * Prevents floating feet and ground penetration during locomotion.
 */
export class FootIKController {
  private leftFoot: Bone | null = null;
  private rightFoot: Bone | null = null;
  private pelvisOffsetY = 0;

  bind(root: Group) {
    this.leftFoot = null;
    this.rightFoot = null;
    root.traverse((o) => {
      if (!(o instanceof Bone)) return;
      if (o.name === 'DEF-foot.L') this.leftFoot = o;
      if (o.name === 'DEF-foot.R') this.rightFoot = o;
    });
  }

  update(dt: number, phys: PhysicsWorld | null, rootGroup: Group, grounded: boolean, speed: number) {
    if (!phys || !phys.isReady || !grounded || !this.leftFoot || !this.rightFoot) {
      this.pelvisOffsetY += (0 - this.pelvisOffsetY) * (1 - Math.exp(-10 * dt));
      return;
    }

    const lPos = this.leftFoot.getWorldPosition(new Vector3());
    const rPos = this.rightFoot.getWorldPosition(new Vector3());
    const baseY = rootGroup.position.y;

    const lHit = phys.castRay(new Vector3(lPos.x, baseY + 0.45, lPos.z), new Vector3(0, -1, 0), 0.85);
    const rHit = phys.castRay(new Vector3(rPos.x, baseY + 0.45, rPos.z), new Vector3(0, -1, 0), 0.85);

    if (lHit && rHit) {
      const minFootGround = Math.min(lHit.point.y, rHit.point.y);
      const targetOffset = MathUtils.clamp(minFootGround - baseY, -0.14, 0.14);
      this.pelvisOffsetY += (targetOffset - this.pelvisOffsetY) * (1 - Math.exp(-14 * dt));
      rootGroup.position.y += this.pelvisOffsetY;

      // Subtle ankle pitch adaptation on slopes when standing/walking slowly
      if (speed < 2.5) {
        const slopePitch = MathUtils.clamp((lHit.point.y - rHit.point.y) * 0.45, -0.18, 0.18);
        this.leftFoot.rotation.x += slopePitch * 0.35;
        this.rightFoot.rotation.x -= slopePitch * 0.35;
      }
    }
  }
}
