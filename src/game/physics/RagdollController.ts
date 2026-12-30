import { CHARACTER_STRIDE } from '../world/scale.ts';
import { boneName } from '../characters/boneName';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Bone, Group, Quaternion, Vector3 } from 'three';
import type { PhysicsWorld } from './PhysicsWorld';

export type RagdollState = 'inactive' | 'active' | 'recovering';

// The table is written for the model at its authored size.
const scaled = (v: [number, number, number]) => v.map((n) => n * CHARACTER_STRIDE) as [number, number, number];

type LimbSpec = {
  key: string;
  boneName: string;
  parentKey?: string;
  halfExtents: [number, number, number];
  mass: number;
  offsetFromRoot: [number, number, number];
  jointAnchorParent?: [number, number, number];
  jointAnchorChild?: [number, number, number];
};

const LIMB_SPECS: LimbSpec[] = [
  { key: 'pelvis', boneName: 'DEF-spine', halfExtents: scaled([0.13, 0.10, 0.09]), mass: 14, offsetFromRoot: scaled([0, 0.76, 0]) },
  {
    key: 'chest', boneName: 'DEF-spine.003', parentKey: 'pelvis',
    halfExtents: scaled([0.14, 0.16, 0.10]), mass: 18, offsetFromRoot: scaled([0, 1.02, 0]),
    jointAnchorParent: scaled([0, 0.11, 0]), jointAnchorChild: scaled([0, -0.15, 0]),
  },
  {
    key: 'head', boneName: 'DEF-spine.006', parentKey: 'chest',
    halfExtents: scaled([0.09, 0.10, 0.09]), mass: 5, offsetFromRoot: scaled([0, 1.28, 0]),
    jointAnchorParent: scaled([0, 0.18, 0]), jointAnchorChild: scaled([0, -0.09, 0]),
  },
  {
    key: 'upperArmL', boneName: 'DEF-upper_arm.L', parentKey: 'chest',
    halfExtents: scaled([0.05, 0.12, 0.05]), mass: 3.2, offsetFromRoot: scaled([0.20, 1.05, 0]),
    jointAnchorParent: scaled([0.15, 0.10, 0]), jointAnchorChild: scaled([0, 0.10, 0]),
  },
  {
    key: 'lowerArmL', boneName: 'DEF-forearm.L', parentKey: 'upperArmL',
    halfExtents: scaled([0.045, 0.11, 0.045]), mass: 2.2, offsetFromRoot: scaled([0.24, 0.82, 0]),
    jointAnchorParent: scaled([0, -0.11, 0]), jointAnchorChild: scaled([0, 0.10, 0]),
  },
  {
    key: 'upperArmR', boneName: 'DEF-upper_arm.R', parentKey: 'chest',
    halfExtents: scaled([0.05, 0.12, 0.05]), mass: 3.2, offsetFromRoot: scaled([-0.20, 1.05, 0]),
    jointAnchorParent: scaled([-0.15, 0.10, 0]), jointAnchorChild: scaled([0, 0.10, 0]),
  },
  {
    key: 'lowerArmR', boneName: 'DEF-forearm.R', parentKey: 'upperArmR',
    halfExtents: scaled([0.045, 0.11, 0.045]), mass: 2.2, offsetFromRoot: scaled([-0.24, 0.82, 0]),
    jointAnchorParent: scaled([0, -0.11, 0]), jointAnchorChild: scaled([0, 0.10, 0]),
  },
  {
    key: 'upperLegL', boneName: 'DEF-thigh.L', parentKey: 'pelvis',
    halfExtents: scaled([0.065, 0.17, 0.065]), mass: 7.5, offsetFromRoot: scaled([0.09, 0.54, 0]),
    jointAnchorParent: scaled([0.08, -0.09, 0]), jointAnchorChild: scaled([0, 0.15, 0]),
  },
  {
    key: 'lowerLegL', boneName: 'DEF-shin.L', parentKey: 'upperLegL',
    halfExtents: scaled([0.055, 0.17, 0.055]), mass: 4.5, offsetFromRoot: scaled([0.09, 0.22, 0]),
    jointAnchorParent: scaled([0, -0.16, 0]), jointAnchorChild: scaled([0, 0.16, 0]),
  },
  {
    key: 'upperLegR', boneName: 'DEF-thigh.R', parentKey: 'pelvis',
    halfExtents: scaled([0.065, 0.17, 0.065]), mass: 7.5, offsetFromRoot: scaled([-0.09, 0.54, 0]),
    jointAnchorParent: scaled([-0.08, -0.09, 0]), jointAnchorChild: scaled([0, 0.15, 0]),
  },
  {
    key: 'lowerLegR', boneName: 'DEF-shin.R', parentKey: 'upperLegR',
    halfExtents: scaled([0.055, 0.17, 0.055]), mass: 4.5, offsetFromRoot: scaled([-0.09, 0.22, 0]),
    jointAnchorParent: scaled([0, -0.16, 0]), jointAnchorChild: scaled([0, 0.16, 0]),
  },
];

/**
 * Real-time articulated 11-body Rapier ragdoll with spherical joint constraints,
 * impact impulses, ground rest detection, and smooth SLERP recovery to authored locomotion.
 */
export class RagdollController {
  private phys: PhysicsWorld;
  state: RagdollState = 'inactive';

  private bodies: Map<string, RAPIER.RigidBody> = new Map();
  private joints: RAPIER.ImpulseJoint[] = [];
  private bones: Map<string, Bone> = new Map();
  private restBoneWorldQuats: Map<string, Quaternion> = new Map();
  private preBoneQuats = new Map<string, Quaternion>();
  private restBodyQuat = new Quaternion();
  private restTimer = 0;
  private totalRagdollTime = 0;
  private recoverTimer = 0;
  private readonly recoverDuration = 0.55;
  private savedBoneQuats: Map<string, Quaternion> = new Map();

  constructor(phys: PhysicsWorld) {
    this.phys = phys;
  }

  bindSkeleton(root: Group) {
    this.bones.clear();
    root.traverse((o) => {
      if (o instanceof Bone) {
        this.bones.set(boneName(root, o), o);
      }
    });
  }

  activate(rootPos: Vector3, rootYaw: number, impulse = new Vector3(0, 1.4, -2.8)) {
    if (!this.phys.isReady || this.state === 'active') return;
    this.destroyBodies();

    const R = this.phys.R;
    const yawQuat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rootYaw);
    this.restBodyQuat.copy(yawQuat);
    this.restBoneWorldQuats.clear();
    this.preBoneQuats.clear();
    for (const spec of LIMB_SPECS) {
      const bone = this.bones.get(spec.boneName);
      if (bone) this.preBoneQuats.set(spec.boneName, bone.quaternion.clone());
    }
    for (const spec of LIMB_SPECS) {
      const b = this.bones.get(spec.boneName);
      if (b) {
        this.restBoneWorldQuats.set(spec.boneName, b.getWorldQuaternion(new Quaternion()));
      }
    }

    for (const spec of LIMB_SPECS) {
      const localOffset = new Vector3(...spec.offsetFromRoot).applyQuaternion(yawQuat);
      const wp = rootPos.clone().add(localOffset);

      const rbDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(wp.x, wp.y, wp.z)
        .setRotation({ x: yawQuat.x, y: yawQuat.y, z: yawQuat.z, w: yawQuat.w })
        .setLinearDamping(0.55)
        .setAngularDamping(1.1);
      const body = this.phys.world.createRigidBody(rbDesc);

      const colDesc = R.ColliderDesc.cuboid(...spec.halfExtents)
        .setMass(spec.mass)
        .setFriction(0.75)
        .setRestitution(0.08);
      this.phys.world.createCollider(colDesc, body);
      this.bodies.set(spec.key, body);

      if (spec.parentKey && spec.jointAnchorParent && spec.jointAnchorChild) {
        const parentBody = this.bodies.get(spec.parentKey);
        if (parentBody) {
          const jData = R.JointData.spherical(
            { x: spec.jointAnchorParent[0], y: spec.jointAnchorParent[1], z: spec.jointAnchorParent[2] },
            { x: spec.jointAnchorChild[0], y: spec.jointAnchorChild[1], z: spec.jointAnchorChild[2] },
          );
          const joint = this.phys.world.createImpulseJoint(jData, parentBody, body, true);
          joint.setContactsEnabled(false);
          this.joints.push(joint);
        }
      }
    }

    // Apply physical impact impulse to chest + pelvis
    const chest = this.bodies.get('chest');
    const pelvis = this.bodies.get('pelvis');
    chest?.applyImpulse({ x: impulse.x * 16, y: impulse.y * 10, z: impulse.z * 16 }, true);
    pelvis?.applyImpulse({ x: impulse.x * 8, y: impulse.y * 5, z: impulse.z * 8 }, true);

    this.state = 'active';
    this.restTimer = 0;
    this.totalRagdollTime = 0;
  }

  getPelvisWorldPosition(): Vector3 | null {
    const pelvis = this.bodies.get('pelvis');
    if (!pelvis) return null;
    const t = pelvis.translation();
    return new Vector3(t.x, t.y, t.z);
  }

  beginRecovery() {
    if (this.state !== 'active') return;
    this.savedBoneQuats.clear();
    for (const spec of LIMB_SPECS) {
      const b = this.bones.get(spec.boneName);
      if (b) this.savedBoneQuats.set(spec.boneName, b.quaternion.clone());
    }
    this.destroyBodies();
    this.state = 'recovering';
    this.recoverTimer = 0;
  }

  /**
   * Syncs Rapier rigid-body rotations onto DEF-* bones while active,
   * and smoothly blends back into authored animation during recovery.
   */
  update(dt: number, characterGroup: Group): { finishedRecovery: boolean } {
    if (this.state === 'active') {
      this.totalRagdollTime += dt;
      const pelvis = this.bodies.get('pelvis');
      if (pelvis) {
        const pt = pelvis.translation();
        characterGroup.position.set(pt.x, Math.max(0.16, pt.y - 0.72 * CHARACTER_STRIDE), pt.z);
        const vel = pelvis.linvel();
        const speed = Math.hypot(vel.x, vel.y, vel.z);
        if (speed < 0.55) {
          this.restTimer += dt;
          if (this.restTimer > 0.35 || this.totalRagdollTime > 0.85) {
            this.beginRecovery();
          }
        } else if (this.totalRagdollTime > 1.1) {
          this.beginRecovery();
        } else {
          this.restTimer = 0;
        }
      }

      // Apply rigid-body orientation deltas onto skeleton bones relative to their bind world orientation
      const invRestBody = this.restBodyQuat.clone().invert();
      const groupWorldQuat = characterGroup.getWorldQuaternion(new Quaternion()).invert();
      for (const spec of LIMB_SPECS) {
        const body = this.bodies.get(spec.key);
        const bone = this.bones.get(spec.boneName);
        const restWorldQ = this.restBoneWorldQuats.get(spec.boneName);
        if (!body || !bone || !restWorldQ) continue;
        const r = body.rotation();
        const bodyQuat = new Quaternion(r.x, r.y, r.z, r.w);
        const deltaQuat = bodyQuat.multiply(invRestBody);
        const targetWorldQuat = deltaQuat.multiply(restWorldQ);
        const parentWorldQuat = bone.parent
          ? bone.parent.getWorldQuaternion(new Quaternion()).invert()
          : groupWorldQuat;
        bone.quaternion.copy(parentWorldQuat.multiply(targetWorldQuat));
      }
      return { finishedRecovery: false };
    }

    if (this.state === 'recovering') {
      this.recoverTimer += dt;
      const alpha = Math.min(1, this.recoverTimer / this.recoverDuration);
      for (const [name, savedQ] of this.savedBoneQuats) {
        const bone = this.bones.get(name);
        if (bone) {
          const preQ = this.preBoneQuats.get(name);
          if (preQ) bone.quaternion.slerpQuaternions(savedQ, preQ, alpha);
        }
      }
      if (alpha >= 1) {
        this.state = 'inactive';
        this.savedBoneQuats.clear();
        return { finishedRecovery: true };
      }
    }

    return { finishedRecovery: false };
  }

  private destroyBodies() {
    if (this.phys.isReady) {
      for (const j of this.joints) {
        if (this.phys.world.getImpulseJoint(j.handle)) {
          this.phys.world.removeImpulseJoint(j, false);
        }
      }
      for (const b of this.bodies.values()) {
        if (this.phys.world.getRigidBody(b.handle)) {
          this.phys.world.removeRigidBody(b);
        }
      }
    }
    this.joints = [];
    this.bodies.clear();
  }

  dispose() {
    this.destroyBodies();
    this.bones.clear();
    this.state = 'inactive';
  }
}
