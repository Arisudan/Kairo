import * as THREE from 'three';
import { KallaraAnimationController } from './KallaraAnimationController';
import { KallaraAnimationStateMachine, AnimationState } from './KallaraAnimationStateMachine';
import { KallaraSkeletonRigger } from './KallaraSkeletonRigger';

export enum CharacterState {
  ALIVE = 'alive',
  INJURED = 'injured',
  DYING = 'dying',
  DEAD = 'dead',
}

export interface DamageInfo {
  amount: number;
  location: 'head' | 'chest' | 'limb' | 'body';
  source?: THREE.Vector3;
  type?: 'slash' | 'pierce' | 'blunt' | 'fire' | 'other';
}

export class KallaraCharacter {
  protected mesh: THREE.SkinnedMesh | THREE.Object3D;
  protected animationController: KallaraAnimationController | null = null;
  protected stateMachine: KallaraAnimationStateMachine | null = null;
  protected skeletonRigger: KallaraSkeletonRigger | null = null;

  readonly position: THREE.Vector3 = new THREE.Vector3();
  readonly velocity: THREE.Vector3 = new THREE.Vector3();
  readonly rotation: THREE.Euler = new THREE.Euler();

  protected health: number = 100;
  protected maxHealth: number = 100;
  protected state: CharacterState = CharacterState.ALIVE;
  protected animationState: AnimationState = AnimationState.IDLE;

  protected injuries: Map<string, number> = new Map(); // Location -> damage amount
  protected armor: number = 0; // 0-1, damage reduction percentage

  constructor(mesh: THREE.SkinnedMesh | THREE.Object3D) {
    this.mesh = mesh;
    this.updatePositionFromMesh();
  }

  protected updatePositionFromMesh(): void {
    this.position.copy(this.mesh.position);
    this.rotation.copy(this.mesh.rotation);
  }

  protected syncPositionToMesh(): void {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.copy(this.rotation);
  }

  /**
   * Initialize animation systems
   */
  protected initializeAnimations(): void {
    if (this.mesh instanceof THREE.SkinnedMesh) {
      this.animationController = new KallaraAnimationController(this.mesh);
      this.stateMachine = new KallaraAnimationStateMachine(this.animationController);
      this.skeletonRigger = new KallaraSkeletonRigger(this.mesh);
    }
  }

  /**
   * Set animation state
   */
  setAnimationState(state: AnimationState): void {
    if (this.stateMachine) {
      this.stateMachine.setState(state);
      this.animationState = state;
    }
  }

  /**
   * Get current animation state
   */
  getAnimationState(): AnimationState {
    return this.animationState;
  }

  /**
   * Get animation controller
   */
  getAnimationController(): KallaraAnimationController | null {
    return this.animationController;
  }

  /**
   * Get skeleton rigger for IK
   */
  getSkeletonRigger(): KallaraSkeletonRigger | null {
    return this.skeletonRigger;
  }

  /**
   * Apply damage to character
   */
  takeDamage(damage: DamageInfo): number {
    if (this.state === CharacterState.DEAD) return 0;

    let finalDamage = damage.amount * (1 - this.armor);

    // Location-based damage multipliers
    const locationMultiplier: Record<string, number> = {
      head: 1.5,
      chest: 1.0,
      limb: 0.8,
      body: 1.0,
    };

    finalDamage *= locationMultiplier[damage.location] || 1.0;
    finalDamage = Math.round(finalDamage);

    // Track injuries by location
    const currentInjury = this.injuries.get(damage.location) || 0;
    this.injuries.set(damage.location, currentInjury + finalDamage);

    // Apply health damage
    this.health = Math.max(0, this.health - finalDamage);

    // Update state based on health
    if (this.health <= 0) {
      this.die(damage.type || 'other');
    } else if (this.health < this.maxHealth * 0.3) {
      this.setState(CharacterState.INJURED);
      this.playPainAnimation();
    }

    return finalDamage;
  }

  /**
   * Heal character
   */
  heal(amount: number): void {
    this.health = Math.min(this.maxHealth, this.health + amount);
    if (this.health > this.maxHealth * 0.3 && this.state === CharacterState.INJURED) {
      this.setState(CharacterState.ALIVE);
    }
  }

  /**
   * Get current health
   */
  getHealth(): number {
    return this.health;
  }

  /**
   * Get health percentage
   */
  getHealthPercentage(): number {
    return (this.health / this.maxHealth) * 100;
  }

  /**
   * Check if character is alive
   */
  isAlive(): boolean {
    return this.state !== CharacterState.DEAD;
  }

  /**
   * Set character state
   */
  setState(newState: CharacterState): void {
    if (this.state === newState) return;
    this.state = newState;
    this.onStateChanged(newState);
  }

  /**
   * Called when state changes
   */
  protected onStateChanged(_newState: CharacterState): void {
    // Override in subclasses
  }

  /**
   * Die
   */
  die(cause: string = 'unknown'): void {
    if (this.state === CharacterState.DEAD) return;

    this.setState(CharacterState.DEAD);
    this.health = 0;
    this.playDeathAnimation(cause);
    this.onDeath(cause);
  }

  /**
   * Called when character dies
   */
  protected onDeath(_cause: string): void {
    // Override in subclasses
  }

  /**
   * Play pain animation
   */
  protected playPainAnimation(): void {
    if (this.stateMachine) {
      this.stateMachine.setState(AnimationState.PAIN);
    }
  }

  /**
   * Play death animation
   */
  protected playDeathAnimation(_cause: string): void {
    if (this.stateMachine) {
      this.stateMachine.setState(AnimationState.DYING);
    }
  }

  /**
   * Make character look at target
   */
  lookAt(target: THREE.Vector3): void {
    if (this.skeletonRigger) {
      // Try to find head bone
      const headBone = this.skeletonRigger.getBone('Head') || this.skeletonRigger.getBone('Armature_Head');
      if (headBone) {
        this.skeletonRigger.lookAt('Head', target);
      }
    }

    // Also rotate body to face target
    const direction = target.clone().sub(this.position);
    const angle = Math.atan2(direction.x, direction.z);
    this.rotation.y = angle;
  }

  /**
   * Update character
   */
  update(dt: number): void {
    this.updatePositionFromMesh();

    if (this.animationController) {
      this.animationController.update(dt);
    }

    if (this.stateMachine) {
      this.stateMachine.update(dt);
    }
  }

  /**
   * Cleanup
   */
  dispose(): void {
    if (this.animationController) {
      this.animationController.dispose();
    }
    if (this.skeletonRigger) {
      this.skeletonRigger.dispose();
    }
    this.injuries.clear();
  }

  /**
   * Get mesh
   */
  getMesh(): THREE.SkinnedMesh | THREE.Object3D {
    return this.mesh;
  }

  /**
   * Get state
   */
  getState(): CharacterState {
    return this.state;
  }

  /**
   * Get injuries
   */
  getInjuries(): Map<string, number> {
    return this.injuries;
  }

  /**
   * Get armor value
   */
  getArmor(): number {
    return this.armor;
  }

  /**
   * Set armor value
   */
  setArmor(value: number): void {
    this.armor = Math.max(0, Math.min(1, value));
  }
}
