import type { WeaponStats } from './KallaraWeapon';

export type WeaponType = 'axe' | 'spear' | 'knife' | 'bow';

const WEAPON_STATS: Record<WeaponType, WeaponStats> = {
  axe: {
    name: 'Survival Axe',
    damage: 15,
    range: 2.5,
    attackCooldown: 1.2,
    knockback: 5.0,
    attackAnimName: 'swing_axe',
  },
  spear: {
    name: 'Wooden Spear',
    damage: 12,
    range: 3.5,
    attackCooldown: 1.0,
    knockback: 3.5,
    attackAnimName: 'thrust_spear',
  },
  knife: {
    name: 'Stone Knife',
    damage: 8,
    range: 1.5,
    attackCooldown: 0.8,
    knockback: 2.0,
    attackAnimName: 'slash_knife',
  },
  bow: {
    name: 'Wooden Bow',
    damage: 18,
    range: 25.0,
    attackCooldown: 2.0,
    knockback: 1.5,
    attackAnimName: 'shoot_bow',
  },
};

export class KallaraWeaponRegistry {
  static getWeaponStats(type: WeaponType): WeaponStats {
    return { ...WEAPON_STATS[type] };
  }

  static getAllWeapons(): WeaponType[] {
    return Object.keys(WEAPON_STATS) as WeaponType[];
  }

  static getWeaponByIndex(index: number): WeaponType | null {
    const weapons = this.getAllWeapons();
    return weapons[index] || null;
  }

  static isValidWeapon(type: unknown): type is WeaponType {
    return typeof type === 'string' && type in WEAPON_STATS;
  }

  // Damage scaling based on player strength/skill
  static calculateDamage(baseDamage: number, playerLevel: number = 1): number {
    return baseDamage * (1.0 + playerLevel * 0.1);
  }

  // Range scaling for difficulty/balance
  static getEffectiveRange(baseRange: number, difficulty: string = 'normal'): number {
    const multipliers: Record<string, number> = {
      easy: 1.2,
      normal: 1.0,
      hard: 0.8,
      survival: 0.6,
    };
    return baseRange * (multipliers[difficulty] || 1.0);
  }
}
