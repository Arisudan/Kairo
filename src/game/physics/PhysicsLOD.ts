export type SimulationTier = 'near' | 'medium' | 'far' | 'very_far';

/**
 * Distance-based LOD tiers for physics, facial animation, and secondary motion.
 * Player always runs at 'near' full quality.
 */
export class PhysicsLOD {
  static getTier(distanceToPlayer: number, isPlayer = false): SimulationTier {
    if (isPlayer || distanceToPlayer <= 7.5) return 'near';
    if (distanceToPlayer <= 15.0) return 'medium';
    if (distanceToPlayer <= 25.0) return 'far';
    return 'very_far';
  }

  static shouldUpdateFacial(tier: SimulationTier): boolean {
    return tier === 'near';
  }

  static shouldUpdateSecondaryMotion(tier: SimulationTier): boolean {
    return tier === 'near' || tier === 'medium';
  }

  static shouldUsePhysicsCapsule(tier: SimulationTier): boolean {
    return tier === 'near' || tier === 'medium';
  }

  static getAnimInterval(tier: SimulationTier): number {
    switch (tier) {
      case 'near': return 0;
      case 'medium': return 1 / 30;
      case 'far': return 1 / 12;
      case 'very_far': return 1 / 4;
    }
  }
}
