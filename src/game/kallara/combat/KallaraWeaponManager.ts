import type { KallaraWeapon } from './KallaraWeapon';
import { KallaraWeaponRegistry, type WeaponType } from './KallaraWeaponRegistry';
import type { KallaraPhysics } from '../physics/KallaraPhysics';

export class KallaraWeaponManager {
  private weapons: Map<WeaponType, KallaraWeapon> = new Map();
  private currentWeapon: WeaponType = 'axe';
  private weaponSlots: (WeaponType | null)[] = [null, null, null, null];

  constructor(private physics: KallaraPhysics) {
    this.initializeDefaultWeapons();
  }

  private initializeDefaultWeapons(): void {
    // TODO: Create weapon instances from registry
    // For now just track what weapons are available
  }

  /**
   * Equip a weapon by type
   */
  equipWeapon(type: WeaponType): boolean {
    if (!KallaraWeaponRegistry.isValidWeapon(type)) {
      return false;
    }

    this.currentWeapon = type;
    return true;
  }

  /**
   * Get currently equipped weapon
   */
  getCurrentWeapon(): WeaponType {
    return this.currentWeapon;
  }

  /**
   * Store weapon in inventory slot (1-4)
   */
  storeWeapon(slot: number, weapon: WeaponType | null): boolean {
    if (slot < 1 || slot > 4) return false;

    this.weaponSlots[slot - 1] = weapon;
    return true;
  }

  /**
   * Quick switch to weapon in slot
   */
  quickSwitch(slot: number): boolean {
    if (slot < 1 || slot > 4) return false;

    const weapon = this.weaponSlots[slot - 1];
    if (weapon && KallaraWeaponRegistry.isValidWeapon(weapon)) {
      return this.equipWeapon(weapon);
    }

    return false;
  }

  /**
   * Get weapon stats for current weapon
   */
  getCurrentWeaponStats() {
    return KallaraWeaponRegistry.getWeaponStats(this.currentWeapon);
  }

  /**
   * Get inventory status
   */
  getInventory(): {
    equipped: WeaponType;
    slots: (WeaponType | null)[];
  } {
    return {
      equipped: this.currentWeapon,
      slots: [...this.weaponSlots],
    };
  }

  dispose(): void {
    this.weapons.forEach((weapon) => weapon.dispose());
    this.weapons.clear();
  }
}
