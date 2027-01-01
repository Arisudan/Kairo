import * as THREE from 'three';

/**
 * Cannibal type definitions with unique properties
 */
export type CannibleType = 'scout' | 'warrior' | 'shaman' | 'brute';

export interface CannibleVariant {
  name: string;
  description: string;

  // Physical properties
  height: number;
  width: number;
  skinColor: string;

  // Combat
  health: number;
  attackDamage: number;
  attackRange: number;
  attackSpeed: number; // 1 = normal, 2 = double speed
  armor: number; // 0-1

  // Movement
  moveSpeed: number;
  sprintSpeed: number;
  agility: number; // 0-1, affects dodge/strafe

  // Behavior
  aggression: number; // 0-1, chase closer / attack more
  intelligence: number; // 0-1, decision-making quality
  groupSize: number; // Preferred group size

  // Equipment/appearance
  weapons: string[]; // Axe, spear, club, etc.
  armorType: 'none' | 'furs' | 'bones' | 'ornate';
  scarring: number; // 0-1, scar coverage
  tattoos: number; // 0-1, tattoo coverage

  // Special abilities
  abilities: string[];

  // Procedural generation
  visionRange: number;
  hearingRange: number;
  skinVariations: string[]; // Color variations
  scarVisions: string[]; // Scar patterns
}

/**
 * Cannibal variant definitions
 */
export const CANNIBAL_VARIANTS: Record<CannibleType, CannibleVariant> = {
  scout: {
    name: 'Scout',
    description: 'Fast, alert, ranged attacker. Patrols territory and reports threats.',

    height: 1.75,
    width: 0.35,
    skinColor: '#8b7355',

    health: 60,
    attackDamage: 12,
    attackRange: 2.0,
    attackSpeed: 1.3,
    armor: 0.1,

    moveSpeed: 4.5,
    sprintSpeed: 5.5,
    agility: 0.8,

    aggression: 0.6,
    intelligence: 0.7,
    groupSize: 2,

    weapons: ['spear', 'bow'],
    armorType: 'furs',
    scarring: 0.2,
    tattoos: 0.3,

    abilities: ['dodge', 'call_allies'],

    visionRange: 40,
    hearingRange: 45,
    skinVariations: ['#8b7355', '#9d7e5a', '#7a6345'],
    scarVisions: ['linear_cheek', 'cross_back'],
  },

  warrior: {
    name: 'Warrior',
    description: 'Balanced fighter. The common cannibal - strong, aggressive, tactical.',

    height: 1.85,
    width: 0.45,
    skinColor: '#a0826d',

    health: 100,
    attackDamage: 18,
    attackRange: 2.5,
    attackSpeed: 1.0,
    armor: 0.25,

    moveSpeed: 3.5,
    sprintSpeed: 4.5,
    agility: 0.5,

    aggression: 0.75,
    intelligence: 0.6,
    groupSize: 3,

    weapons: ['axe', 'club', 'knife'],
    armorType: 'bones',
    scarring: 0.5,
    tattoos: 0.6,

    abilities: ['charge', 'parry'],

    visionRange: 30,
    hearingRange: 40,
    skinVariations: ['#a0826d', '#8f6e57', '#b59580'],
    scarVisions: ['long_back', 'chest_cross', 'arm_cuts'],
  },

  shaman: {
    name: 'Shaman',
    description: 'Strategic leader. Older, wise, commands groups. Ritual knowledge.',

    height: 1.8,
    width: 0.42,
    skinColor: '#8d7560',

    health: 80,
    attackDamage: 14,
    attackRange: 1.5,
    attackSpeed: 1.2,
    armor: 0.15,

    moveSpeed: 3.0,
    sprintSpeed: 4.0,
    agility: 0.4,

    aggression: 0.4,
    intelligence: 0.9,
    groupSize: 5,

    weapons: ['staff', 'ritual_knife'],
    armorType: 'ornate',
    scarring: 0.7,
    tattoos: 0.8,

    abilities: ['inspire_allies', 'ritual_knowledge', 'intimidate'],

    visionRange: 35,
    hearingRange: 50,
    skinVariations: ['#8d7560', '#7a6347', '#9f8572'],
    scarVisions: ['face_ritual', 'body_tattoo', 'ceremonial_scars'],
  },

  brute: {
    name: 'Brute',
    description: 'Powerful mutant. Deformed, strong, aggressive. Attacks in frenzy.',

    height: 2.0,
    width: 0.55,
    skinColor: '#6b5d4f',

    health: 140,
    attackDamage: 28,
    attackRange: 3.0,
    attackSpeed: 0.8,
    armor: 0.4,

    moveSpeed: 2.5,
    sprintSpeed: 3.5,
    agility: 0.2,

    aggression: 0.9,
    intelligence: 0.3,
    groupSize: 1,

    weapons: ['boulder', 'giant_club', 'bare_hands'],
    armorType: 'none',
    scarring: 0.9,
    tattoos: 0.2,

    abilities: ['frenzy', 'earthquake_stomp', 'unstoppable'],

    visionRange: 25,
    hearingRange: 35,
    skinVariations: ['#6b5d4f', '#5a4d42', '#4d3f35'],
    scarVisions: ['mutation_marks', 'deep_wounds', 'deformity'],
  },
};

/**
 * Generate random cannibal variant
 */
export function getRandomVariant(): CannibleVariant {
  const types: CannibleType[] = ['scout', 'warrior', 'shaman', 'brute'];
  const randomType = types[Math.floor(Math.random() * types.length)];
  return CANNIBAL_VARIANTS[randomType];
}

/**
 * Get variant by type
 */
export function getVariant(type: CannibleType): CannibleVariant {
  return CANNIBAL_VARIANTS[type];
}

/**
 * Procedurally apply variant appearance to character
 * This would be called after loading the base humanoid model
 */
export function applyVariantAppearance(mesh: THREE.SkinnedMesh, variant: CannibleVariant): void {
  // In full implementation, would:
  // 1. Scale mesh to height/width
  // 2. Apply skin color (to all materials)
  // 3. Generate and apply scar textures
  // 4. Generate and apply tattoo textures
  // 5. Add armor geometry (bones, leather straps)
  // 6. Adjust bones for variant proportion (brute bigger limbs, scout leaner)

  // For now, basic scaling
  const scale = variant.height / 1.8; // Base height 1.8
  mesh.scale.set(scale, scale, scale);
}

/**
 * Get variant description for UI/debug
 */
export function getVariantDescription(type: CannibleType): string {
  const variant = CANNIBAL_VARIANTS[type];
  return `${variant.name}: ${variant.description}\nHP: ${variant.health} | DMG: ${variant.attackDamage} | Speed: ${variant.moveSpeed.toFixed(1)}`;
}

/**
 * Compare variants by attribute
 */
export function compareVariants(attr: keyof CannibleVariant): CannibleType[] {
  const types: CannibleType[] = ['scout', 'warrior', 'shaman', 'brute'];
  return types.sort((a, b) => {
    const valA = CANNIBAL_VARIANTS[a][attr];
    const valB = CANNIBAL_VARIANTS[b][attr];

    if (typeof valA === 'number' && typeof valB === 'number') {
      return valB - valA;
    }
    return 0;
  });
}
