import * as THREE from 'three';
import { KallaraBlackboard, BLACKBOARD_KEYS, AwarenessLevel } from './KallaraBlackboard';

/**
 * Cannibal perception sensor
 * Following gamedev-skills best practices:
 * - Perception runs on 5-10 Hz timer (not every frame)
 * - All raycasts here, never in decision code
 * - Facts written to Blackboard (centralized)
 */
export class KallaraCanniblePerception {
  private updateInterval: number = 1 / 7; // ~7 Hz (optimal for 60fps with staggering)
  private updateTimer: number = 0;

  // Vision parameters
  private visionRange: number = 30; // meters
  private visionAngle: number = Math.PI / 2.5; // ~72 degrees (half angle)
  private visionRayCount: number = 5; // How many raycasts to do

  // Hearing parameters
  private hearingRange: number = 50; // meters
  private noiseThreshold: number = 0.3; // Minimum noise level to hear

  private raycaster: THREE.Raycaster = new THREE.Raycaster();
  private scene: THREE.Scene | null = null;

  constructor(scene: THREE.Scene, private self: THREE.Object3D) {
    this.scene = scene;
  }

  /**
   * Update perception (called from enemy update, controls own timer)
   */
  update(dt: number, blackboard: KallaraBlackboard, targets: THREE.Object3D[]): void {
    this.updateTimer -= dt;

    if (this.updateTimer <= 0) {
      this.updateTimer = this.updateInterval;
      this.perceive(blackboard, targets);
    }
  }

  /**
   * Run perception checks
   */
  private perceive(blackboard: KallaraBlackboard, targets: THREE.Object3D[]): void {
    // Check vision for all targets
    let closestTarget: THREE.Object3D | null = null;
    let closestDistance = Infinity;
    let canSeeClosest = false;

    for (const target of targets) {
      const distance = this.self.position.distanceTo(target.position);
      const canSee = this.canSee(target, distance);

      if (canSee && distance < closestDistance) {
        closestDistance = distance;
        closestTarget = target;
        canSeeClosest = true;
      }

      // Update awareness based on vision
      if (canSee) {
        blackboard.set(BLACKBOARD_KEYS.CAN_SEE_PLAYER, true);
        blackboard.set(BLACKBOARD_KEYS.PLAYER_POSITION, target.position.clone());
        blackboard.set(BLACKBOARD_KEYS.PLAYER_LAST_KNOWN_POS, target.position.clone());
      }
    }

    // If we have a target, update position and distance
    if (closestTarget) {
      blackboard.set(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, closestDistance);
      blackboard.set(BLACKBOARD_KEYS.PLAYER_DIRECTION, closestTarget.position.clone().sub(this.self.position).normalize());
      blackboard.set(BLACKBOARD_KEYS.PLAYER_IN_RANGE, closestDistance < 3); // Melee range
    } else {
      // Lost sight
      blackboard.set(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false);
      blackboard.set(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, Infinity);
    }

    // Update awareness level based on sight
    if (canSeeClosest) {
      const distance01 = Math.max(0, 1 - closestDistance / this.visionRange);
      blackboard.set(BLACKBOARD_KEYS.AWARENESS_LEVEL, Math.min(1, distance01 + AwarenessLevel.AWARE));
    } else {
      // Decay awareness
      const currentAwareness = blackboard.get<number>(BLACKBOARD_KEYS.AWARENESS_LEVEL, 0);
      blackboard.set(BLACKBOARD_KEYS.AWARENESS_LEVEL, Math.max(0, currentAwareness - 0.1)); // Slowly decay
    }
  }

  /**
   * Check if target is visible using vision cone + raycast
   * Following gamedev-skills: check cheap conditions first, raycast last
   */
  private canSee(target: THREE.Object3D, distance: number): boolean {
    // 1. Check distance (cheapest)
    if (distance > this.visionRange) {
      return false;
    }

    // 2. Check vision cone (cheap)
    const direction = target.position.clone().sub(this.self.position);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.self.quaternion);
    const dotProduct = direction.dot(forward) / direction.length();

    if (dotProduct < Math.cos(this.visionAngle)) {
      return false; // Outside vision cone
    }

    // 3. Raycast to confirm (expensive, only if cone check passed)
    return this.raycastToTarget(target);
  }

  /**
   * Raycast from self to target
   */
  private raycastToTarget(target: THREE.Object3D): boolean {
    if (!this.scene) return false;

    const direction = target.position.clone().sub(this.self.position);
    const distance = direction.length();

    this.raycaster.set(this.self.position, direction.normalize());

    // Cast to multiple points on target (head, chest, feet) for better accuracy
    // Following gamedev-skills: one ray to origin fails; use 3 points
    const testPoints = [
      new THREE.Vector3(0, 0.6, 0), // Head
      new THREE.Vector3(0, 0, 0), // Center
      new THREE.Vector3(0, -0.5, 0), // Feet
    ];

    for (const point of testPoints) {
      const testTarget = target.position.clone().add(point);
      const testDirection = testTarget.clone().sub(this.self.position);
      this.raycaster.set(this.self.position, testDirection.normalize());

      const intersects = this.raycaster.intersectObjects(this.scene.children, true);

      // Check if first intersect is the target
      if (intersects.length > 0) {
        const firstHit = intersects[0].object;
        // Simple check: if ray hits target or its ancestors, can see
        let current: THREE.Object3D | null = firstHit;
        while (current) {
          if (current === target) {
            return true;
          }
          current = current.parent;
        }
      }
    }

    return false;
  }

  /**
   * Register hearing (called by sound-making objects)
   */
  registerSound(source: THREE.Vector3, intensity: number): void {
    const distance = this.self.position.distanceTo(source);
    if (distance < this.hearingRange && intensity > this.noiseThreshold) {
      // Would update blackboard with hearing info
      // For now, simplified
    }
  }

  /**
   * Set perception parameters
   */
  setVisionRange(range: number): void {
    this.visionRange = range;
  }

  setVisionAngle(angle: number): void {
    this.visionAngle = angle;
  }

  setUpdateHz(hz: number): void {
    this.updateInterval = 1 / hz;
  }

  /**
   * Debug: get perception info
   */
  getDebugInfo(): {
    visionRange: number;
    visionAngleDeg: number;
    updateHz: number;
  } {
    return {
      visionRange: this.visionRange,
      visionAngleDeg: (this.visionAngle * 180) / Math.PI,
      updateHz: 1 / this.updateInterval,
    };
  }
}
