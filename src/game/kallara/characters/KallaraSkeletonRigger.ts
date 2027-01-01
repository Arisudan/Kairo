import * as THREE from 'three';

export interface BoneMapping {
  name: string;
  bone: THREE.Bone;
  parent?: THREE.Bone;
}

export interface IKChain {
  effector: THREE.Bone;
  target: THREE.Vector3;
  joints: THREE.Bone[];
  maxIterations: number;
  tolerance: number;
}

export class KallaraSkeletonRigger {
  private bones: Map<string, THREE.Bone> = new Map();
  private ikChains: Map<string, IKChain> = new Map();
  private skeleton: THREE.SkeletonHelper | null = null;

  constructor(private skinnedMesh: THREE.SkinnedMesh) {
    this.extractBones();
  }

  private extractBones(): void {
    const bones = this.skinnedMesh.skeleton.bones;
    bones.forEach((bone) => {
      this.bones.set(bone.name, bone);
    });
  }

  getBone(name: string): THREE.Bone | undefined {
    return this.bones.get(name);
  }

  getAllBones(): Map<string, THREE.Bone> {
    return this.bones;
  }

  getBonePosition(name: string, local: boolean = false): THREE.Vector3 | null {
    const bone = this.bones.get(name);
    if (!bone) return null;

    if (local) {
      return bone.position.clone();
    } else {
      const pos = new THREE.Vector3();
      bone.getWorldPosition(pos);
      return pos;
    }
  }

  setBonePosition(name: string, position: THREE.Vector3, local: boolean = false): void {
    const bone = this.bones.get(name);
    if (!bone) return;

    if (local) {
      bone.position.copy(position);
    } else {
      bone.getWorldPosition(new THREE.Vector3());
      bone.worldToLocal(position);
      bone.position.copy(position);
    }
  }

  getBoneRotation(name: string, euler: boolean = true): THREE.Euler | THREE.Quaternion | null {
    const bone = this.bones.get(name);
    if (!bone) return null;

    if (euler) {
      return new THREE.Euler().setFromQuaternion(bone.quaternion);
    } else {
      return bone.quaternion.clone();
    }
  }

  setBoneRotation(name: string, rotation: THREE.Euler | THREE.Quaternion): void {
    const bone = this.bones.get(name);
    if (!bone) return;

    if (rotation instanceof THREE.Euler) {
      bone.quaternion.setFromEuler(rotation);
    } else {
      bone.quaternion.copy(rotation);
    }
  }

  lookAt(boneName: string, target: THREE.Vector3): void {
    const bone = this.bones.get(boneName);
    if (!bone) return;

    const bonePos = new THREE.Vector3();
    bone.getWorldPosition(bonePos);

    const direction = target.clone().sub(bonePos).normalize();
    const quaternion = new THREE.Quaternion();
    quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);

    bone.quaternion.copy(quaternion);
  }

  setUpSkeletonHelper(): THREE.SkeletonHelper {
    this.skeleton = new THREE.SkeletonHelper(this.skinnedMesh);
    this.skeleton.visible = false;
    return this.skeleton;
  }

  showSkeletonHelper(visible: boolean): void {
    if (this.skeleton) {
      this.skeleton.visible = visible;
    }
  }

  createIKChain(name: string, effectorName: string, jointNames: string[], maxIterations: number = 10, tolerance: number = 0.01): boolean {
    const effector = this.bones.get(effectorName);
    if (!effector) {
      console.warn(`Effector bone '${effectorName}' not found`);
      return false;
    }

    const joints: THREE.Bone[] = [];
    for (const jointName of jointNames) {
      const joint = this.bones.get(jointName);
      if (!joint) {
        console.warn(`Joint bone '${jointName}' not found`);
        return false;
      }
      joints.push(joint);
    }

    const ikChain: IKChain = {
      effector,
      target: new THREE.Vector3(),
      joints,
      maxIterations,
      tolerance,
    };

    this.ikChains.set(name, ikChain);
    return true;
  }

  solveIK(chainName: string, target: THREE.Vector3): boolean {
    const chain = this.ikChains.get(chainName);
    if (!chain) return false;

    chain.target.copy(target);

    for (let iteration = 0; iteration < chain.maxIterations; iteration++) {
      const effectorPos = new THREE.Vector3();
      chain.effector.getWorldPosition(effectorPos);

      if (effectorPos.distanceTo(target) < chain.tolerance) {
        return true;
      }

      for (let i = chain.joints.length - 1; i >= 0; i--) {
        const joint = chain.joints[i];
        const jointPos = new THREE.Vector3();
        joint.getWorldPosition(jointPos);

        const effPos = new THREE.Vector3();
        chain.effector.getWorldPosition(effPos);

        const toEffector = effPos.clone().sub(jointPos).normalize();
        const toTarget = target.clone().sub(jointPos).normalize();

        const angle = Math.acos(Math.max(-1, Math.min(1, toEffector.dot(toTarget))));

        if (Math.abs(angle) > 0.01) {
          const axis = new THREE.Vector3().crossVectors(toEffector, toTarget).normalize();
          const quaternion = new THREE.Quaternion();
          quaternion.setFromAxisAngle(axis, angle * 0.5);

          joint.quaternion.multiplyQuaternions(quaternion, joint.quaternion);
        }
      }
    }

    return false;
  }

  getIKChain(name: string): IKChain | undefined {
    return this.ikChains.get(name);
  }

  removeIKChain(name: string): void {
    this.ikChains.delete(name);
  }

  dispose(): void {
    this.bones.clear();
    this.ikChains.clear();
    if (this.skeleton) {
      this.skeleton.dispose();
    }
  }
}
