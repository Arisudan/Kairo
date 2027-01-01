import * as THREE from 'three';
import { KallaraCharacter } from './KallaraCharacter';
import type { CharacterState, DamageInfo } from './KallaraCharacter';

/**
 * Full-body humanoid character with skeleton rigging
 * Base for player body, NPCs, and enemies
 */
export class KallaraHumanoidCharacter extends KallaraCharacter {
  // Skeleton bones
  protected spine: THREE.Bone | null = null;
  protected leftArm: THREE.Bone | null = null;
  protected rightArm: THREE.Bone | null = null;
  protected leftLeg: THREE.Bone | null = null;
  protected rightLeg: THREE.Bone | null = null;
  protected head: THREE.Bone | null = null;
  protected chest: THREE.Bone | null = null;

  // Bone references for IK and animation
  protected bones: Map<string, THREE.Bone> = new Map();

  // Visual properties
  protected skinColor: THREE.Color = new THREE.Color(0xc9a876);
  protected height: number = 1.8; // meters
  protected width: number = 0.4; // meters

  // Movement state
  protected moveVector: THREE.Vector3 = new THREE.Vector3();
  protected moveSpeed: number = 3.5;
  protected rotationTarget: number = 0;

  constructor(mesh: THREE.SkinnedMesh) {
    super(mesh);
    this.maxHealth = 100;
    this.health = 100;
    this.initializeHumanoidBones();
    this.initializeAnimations();
  }

  /**
   * Extract and map humanoid skeleton bones
   */
  private initializeHumanoidBones(): void {
    if (this.skeletonRigger) {
      const allBones = this.skeletonRigger.getAllBones();

      // Map standard humanoid bone names
      const boneMap: Record<string, string[]> = {
        spine: ['Spine', 'Armature_Spine', 'spine', 'chest'],
        chest: ['Chest', 'Armature_Chest', 'chest'],
        head: ['Head', 'Armature_Head', 'head'],
        leftArm: ['LeftArm', 'Left_Arm', 'Armature_LeftArm', 'left_upper_arm'],
        rightArm: ['RightArm', 'Right_Arm', 'Armature_RightArm', 'right_upper_arm'],
        leftLeg: ['LeftLeg', 'Left_Leg', 'Armature_LeftLeg', 'left_upper_leg'],
        rightLeg: ['RightLeg', 'Right_Leg', 'Armature_RightLeg', 'right_upper_leg'],
      };

      for (const [key, names] of Object.entries(boneMap)) {
        for (const name of names) {
          const bone = allBones.get(name);
          if (bone) {
            this.bones.set(key, bone);
            if (key === 'spine') this.spine = bone;
            else if (key === 'chest') this.chest = bone;
            else if (key === 'head') this.head = bone;
            else if (key === 'leftArm') this.leftArm = bone;
            else if (key === 'rightArm') this.rightArm = bone;
            else if (key === 'leftLeg') this.leftLeg = bone;
            else if (key === 'rightLeg') this.rightLeg = bone;
            break;
          }
        }
      }
    }
  }

  /**
   * Make humanoid face a direction
   */
  faceDirection(direction: THREE.Vector3): void {
    const angle = Math.atan2(direction.x, direction.z);
    this.rotationTarget = angle;

    // Smoothly rotate body
    const currentAngle = this.rotation.y;
    let diff = angle - currentAngle;

    // Handle wraparound
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;

    // Lerp rotation
    this.rotation.y += diff * 0.1;
  }

  /**
   * Make humanoid look at target (head turn)
   */
  lookAtTarget(target: THREE.Vector3): void {
    super.lookAt(target);

    // Also turn head if available
    if (this.head && this.skeletonRigger) {
      this.skeletonRigger.lookAt('Head', target);
    }
  }

  /**
   * Set movement target
   */
  setMovement(direction: THREE.Vector3, speed: number = this.moveSpeed): void {
    this.moveVector.copy(direction).normalize().multiplyScalar(speed);
  }

  /**
   * Stop movement
   */
  stopMovement(): void {
    this.moveVector.set(0, 0, 0);
  }

  /**
   * Get current movement speed
   */
  getCurrentSpeed(): number {
    return this.moveVector.length();
  }

  /**
   * Get bone by name
   */
  getBone(name: string): THREE.Bone | undefined {
    return this.bones.get(name);
  }

  /**
   * Get all bones
   */
  getAllBones(): Map<string, THREE.Bone> {
    return this.bones;
  }

  /**
   * Apply damage with location tracking
   */
  takeDamage(damage: DamageInfo): number {
    const finalDamage = super.takeDamage(damage);

    // Trigger pain animation based on location
    if (finalDamage > 20) {
      this.playPainAnimation();
    }

    return finalDamage;
  }

  /**
   * Die and ragdoll
   */
  die(cause: string = 'unknown'): void {
    super.die(cause);
    this.enableRagdoll();
  }

  /**
   * Enable ragdoll physics (simplified - just flag it)
   */
  enableRagdoll(): void {
    // In full implementation, would:
    // - Disable animation
    // - Enable physics on all bones
    // - Apply impulse based on damage direction
    if (this.stateMachine) {
      this.stateMachine.setState(AnimationState.DEAD);
    }
  }

  /**
   * Update humanoid each frame
   */
  update(dt: number): void {
    super.update(dt);

    // Apply movement
    if (this.moveVector.length() > 0) {
      this.position.add(this.moveVector.clone().multiplyScalar(dt));
    }

    // Sync to mesh
    this.syncPositionToMesh();
  }

  /**
   * Get humanoid properties
   */
  getHeight(): number {
    return this.height;
  }

  getWidth(): number {
    return this.width;
  }

  getSkinColor(): THREE.Color {
    return this.skinColor.clone();
  }

  /**
   * Cleanup
   */
  dispose(): void {
    super.dispose();
    this.bones.clear();
  }
}

// Import AnimationState from state machine
import { AnimationState } from './KallaraAnimationStateMachine';
