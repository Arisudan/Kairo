import * as THREE from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';

/**
 * KallaraBasicEnemy: A placeholder hostile creature for Kallara's survival-horror setting.
 * Original design for Curse of Kallara, not based on any existing game.
 */
export class KallaraBasicEnemy {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3 = new THREE.Vector3();
  speed = 2.0; // m/s
  detectionRange = 20; // meters
  alertness = 0; // 0-100
  private animationPhase = 0;

  constructor(x: number, z: number, private physics: KallaraPhysics) {
    this.position = new THREE.Vector3(x, 0, z);

    // Placeholder geometry: basic capsule shape for hostile creature
    const geometry = new THREE.CapsuleGeometry(0.3, 1.2, 4, 8);
    const material = new THREE.MeshPhongMaterial({ color: 0x3a2f1f });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(this.position);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /**
   * Update enemy behavior each frame.
   * dt: delta time in seconds
   * playerPos: player world position for threat assessment
   */
  update(dt: number, playerPos: THREE.Vector3): void {
    this.animationPhase += dt;

    // Simple threat detection
    const distToPlayer = this.position.distanceTo(playerPos);
    if (distToPlayer < this.detectionRange) {
      this.alertness = Math.min(100, this.alertness + dt * 20);
      // Chase player direction
      const dir = playerPos.clone().sub(this.position).normalize();
      this.velocity.copy(dir).multiplyScalar(this.speed);
    } else {
      this.alertness = Math.max(0, this.alertness - dt * 10);
      // Idle patrol
      this.velocity.multiplyScalar(0.9);
    }

    // Apply physics-based movement
    this.position.add(this.velocity.clone().multiplyScalar(dt));
    this.mesh.position.copy(this.position);

    // Bobbing animation based on alertness
    const bob = Math.sin(this.animationPhase * 3) * 0.05 * (this.alertness / 100);
    this.mesh.position.y += bob;
  }

  /**
   * Check if this enemy is within melee range.
   */
  inMeleeRange(pos: THREE.Vector3): boolean {
    return pos.distanceTo(this.position) < 1.5;
  }

  /**
   * Dispose of geometry and materials.
   */
  dispose(): void {
    (this.mesh.geometry as THREE.BufferGeometry).dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
