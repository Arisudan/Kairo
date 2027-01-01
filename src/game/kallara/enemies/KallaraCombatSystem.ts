import * as THREE from 'three';
import type { KallaraEnemy } from './KallaraEnemyManager';

/**
 * KallaraCombatSystem: Handles melee damage, knockback, blood particles,
 * and realistic combat feedback between player and enemies.
 */
export class KallaraCombatSystem {
  private bloodParticles: THREE.Points[] = [];
  private group: THREE.Group;
  private particlePool: THREE.Points[] = [];

  constructor(private scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'combat-effects';
    this.scene.add(this.group);
  }

  /**
   * Player attacks enemy with melee weapon.
   * Returns true if hit successful.
   */
  playerAttackEnemy(
    playerPos: THREE.Vector3,
    playerRotation: number,
    enemy: KallaraEnemy,
    weaponDamage: number,
    weaponReach: number = 2.0,
  ): boolean {
    // Check if in range and within attack cone
    const toEnemy = enemy.position.clone().sub(playerPos);
    const distance = toEnemy.length();

    if (distance > weaponReach) return false;

    // Check if enemy is in front (roughly 120° cone)
    const playerDir = new THREE.Vector3(Math.sin(playerRotation), 0, Math.cos(playerRotation));
    const angleToEnemy = Math.acos(Math.max(-1, Math.min(1, toEnemy.dot(playerDir) / distance)));

    if (angleToEnemy > (Math.PI * 2) / 3) return false; // Outside 120° cone

    // Hit! Apply damage and effects
    enemy.takeDamage(weaponDamage);

    // Knockback
    const knockback = playerDir.clone().multiplyScalar(5 * (weaponDamage / 10));
    enemy.velocity.add(knockback);

    // Blood splatter effect
    this.createBloodEffect(enemy.position.clone());

    // Screen shake for player feedback (return knockback magnitude)
    return true;
  }

  /**
   * Enemy attacks player.
   * Returns damage to apply to player.
   */
  enemyAttackPlayer(enemy: KallaraEnemy, playerPos: THREE.Vector3): number {
    const dist = enemy.position.distanceTo(playerPos);

    // Each archetype has different damage
    const config = {
      scout: { dmg: 5, range: 1.5 },
      warrior: { dmg: 15, range: 1.5 },
      leader: { dmg: 20, range: 1.8 },
    };

    const cfg = config[enemy.archetype];
    if (dist < cfg.range) {
      // Blood effect at player
      this.createBloodEffect(
        playerPos.clone().add(new THREE.Vector3(Math.random() - 0.5, 0.5, Math.random() - 0.5)),
      );
      return cfg.dmg;
    }

    return 0;
  }

  /**
   * Create blood splatter particle effect.
   */
  private createBloodEffect(position: THREE.Vector3): void {
    const count = 20 + Math.random() * 20;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    // Emit particles in all directions from hit position
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const elevation = Math.random() * Math.PI - Math.PI / 2;
      const speed = 3 + Math.random() * 4;

      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y + 0.5;
      positions[i * 3 + 2] = position.z;

      velocities[i * 3] = Math.cos(elevation) * Math.cos(angle) * speed;
      velocities[i * 3 + 1] = Math.sin(elevation) * speed + 2;
      velocities[i * 3 + 2] = Math.cos(elevation) * Math.sin(angle) * speed;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));

    const material = new THREE.PointsMaterial({
      color: 0x8b0000,
      size: 0.15,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
    });

    const particles = new THREE.Points(geometry, material);
    particles.userData.life = 1.5; // seconds
    particles.userData.velocity = velocities;

    this.group.add(particles);
    this.bloodParticles.push(particles);
  }

  /**
   * Update all particle effects (gravity, fade, cleanup).
   */
  update(dt: number): void {
    const gravity = 9.8;

    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const particles = this.bloodParticles[i];
      particles.userData.life -= dt;

      if (particles.userData.life <= 0) {
        this.group.remove(particles);
        (particles.geometry as THREE.BufferGeometry).dispose();
        (particles.material as THREE.Material).dispose();
        this.bloodParticles.splice(i, 1);
        continue;
      }

      // Update particle physics
      const pos = particles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const vel = particles.userData.velocity as Float32Array;

      for (let j = 0; j < pos.count; j++) {
        pos.array[j * 3] += vel[j * 3] * dt;
        pos.array[j * 3 + 1] += vel[j * 3 + 1] * dt;
        pos.array[j * 3 + 2] += vel[j * 3 + 2] * dt;

        // Apply gravity
        vel[j * 3 + 1] -= gravity * dt;

        // Fade with life
        if (particles.material instanceof THREE.PointsMaterial) {
          particles.material.opacity = particles.userData.life / 1.5;
        }
      }

      pos.needsUpdate = true;
    }
  }

  /**
   * Dispose all combat effects.
   */
  dispose(): void {
    for (const particles of this.bloodParticles) {
      (particles.geometry as THREE.BufferGeometry).dispose();
      (particles.material as THREE.Material).dispose();
    }
    this.bloodParticles = [];
    this.group.clear();
  }
}
