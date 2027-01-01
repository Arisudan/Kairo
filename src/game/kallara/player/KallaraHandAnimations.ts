/**
 * Hand Animation Definitions
 * Maps animation names to metadata for first-person hands
 */

export interface HandAnimationData {
  name: string;
  duration: number; // In seconds
  canInterrupt: boolean;
  returnToIdle: boolean;
  sound?: string;
  hapticFeedback?: {
    intensity: number; // 0-1
    duration: number; // In milliseconds
  };
}

export const HAND_ANIMATIONS: Record<string, HandAnimationData> = {
  // Idle and breathing
  Idle: {
    name: 'Idle',
    duration: 2.0,
    canInterrupt: true,
    returnToIdle: false,
  },
  Breathing: {
    name: 'Breathing',
    duration: 3.0,
    canInterrupt: true,
    returnToIdle: false,
  },
  Relaxed: {
    name: 'Relaxed',
    duration: 2.5,
    canInterrupt: true,
    returnToIdle: false,
  },

  // Gripping weapons
  Grip: {
    name: 'Grip',
    duration: 0.5,
    canInterrupt: false,
    returnToIdle: false,
  },
  Grip_axe: {
    name: 'Grip_axe',
    duration: 0.6,
    canInterrupt: false,
    returnToIdle: false,
    hapticFeedback: { intensity: 0.3, duration: 100 },
  },
  Grip_spear: {
    name: 'Grip_spear',
    duration: 0.5,
    canInterrupt: false,
    returnToIdle: false,
  },
  Grip_knife: {
    name: 'Grip_knife',
    duration: 0.4,
    canInterrupt: false,
    returnToIdle: false,
  },
  Grip_bow: {
    name: 'Grip_bow',
    duration: 0.7,
    canInterrupt: false,
    returnToIdle: false,
  },

  // Weapon attacks
  Swing: {
    name: 'Swing',
    duration: 0.6,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'swing_whoosh',
    hapticFeedback: { intensity: 0.6, duration: 150 },
  },
  SwingHeavy: {
    name: 'SwingHeavy',
    duration: 0.8,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'swing_heavy',
    hapticFeedback: { intensity: 0.8, duration: 200 },
  },
  SwingLight: {
    name: 'SwingLight',
    duration: 0.4,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'swing_light',
    hapticFeedback: { intensity: 0.4, duration: 100 },
  },
  Thrust: {
    name: 'Thrust',
    duration: 0.4,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'thrust',
    hapticFeedback: { intensity: 0.5, duration: 120 },
  },
  ThrustRepeat: {
    name: 'ThrustRepeat',
    duration: 0.3,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'thrust_quick',
    hapticFeedback: { intensity: 0.4, duration: 80 },
  },

  // Bow actions
  DrawBow: {
    name: 'DrawBow',
    duration: 1.0,
    canInterrupt: false,
    returnToIdle: false,
    sound: 'bow_draw',
  },
  AimBow: {
    name: 'AimBow',
    duration: 0.5,
    canInterrupt: true,
    returnToIdle: false,
  },
  ReleaseBow: {
    name: 'ReleaseBow',
    duration: 0.3,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'bow_release',
    hapticFeedback: { intensity: 0.7, duration: 100 },
  },

  // Interactions
  Interact: {
    name: 'Interact',
    duration: 1.0,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'interact',
  },
  PickUp: {
    name: 'PickUp',
    duration: 0.8,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'pickup',
    hapticFeedback: { intensity: 0.3, duration: 150 },
  },
  Grab: {
    name: 'Grab',
    duration: 0.5,
    canInterrupt: false,
    returnToIdle: false,
    hapticFeedback: { intensity: 0.4, duration: 100 },
  },
  Release: {
    name: 'Release',
    duration: 0.3,
    canInterrupt: false,
    returnToIdle: true,
  },
  Build: {
    name: 'Build',
    duration: 1.5,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'build',
    hapticFeedback: { intensity: 0.5, duration: 200 },
  },
  Climb: {
    name: 'Climb',
    duration: 0.6,
    canInterrupt: true,
    returnToIdle: false,
  },

  // Reactions
  Pain: {
    name: 'Pain',
    duration: 0.5,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'pain',
    hapticFeedback: { intensity: 0.8, duration: 200 },
  },
  Flinch: {
    name: 'Flinch',
    duration: 0.3,
    canInterrupt: false,
    returnToIdle: true,
    hapticFeedback: { intensity: 0.6, duration: 150 },
  },
  Shock: {
    name: 'Shock',
    duration: 0.7,
    canInterrupt: false,
    returnToIdle: true,
    sound: 'shock',
    hapticFeedback: { intensity: 0.7, duration: 300 },
  },

  // Procedural animations (played as fallbacks)
  Idle_breathing: {
    name: 'Idle_breathing',
    duration: 3.0,
    canInterrupt: true,
    returnToIdle: false,
  },
  Idle_fidget_light: {
    name: 'Idle_fidget_light',
    duration: 2.0,
    canInterrupt: true,
    returnToIdle: true,
  },
  Idle_fidget_weapon: {
    name: 'Idle_fidget_weapon',
    duration: 1.5,
    canInterrupt: true,
    returnToIdle: false,
  },
};

export function getHandAnimation(name: string): HandAnimationData | undefined {
  return HAND_ANIMATIONS[name];
}

export function getAllHandAnimationNames(): string[] {
  return Object.keys(HAND_ANIMATIONS);
}

export function getAnimationsForWeapon(weaponType: 'axe' | 'spear' | 'knife' | 'bow'): string[] {
  const animations: string[] = [];

  for (const [name, data] of Object.entries(HAND_ANIMATIONS)) {
    if (name.toLowerCase().includes(weaponType) || name.includes('Swing') || name.includes('Thrust')) {
      animations.push(name);
    }
  }

  return animations.length > 0 ? animations : ['Swing', 'Grip'];
}

export function getAnimationsForAction(action: 'attack' | 'interact' | 'pain' | 'idle'): string[] {
  const animations: string[] = [];

  const actionMap: Record<string, string[]> = {
    attack: ['Swing', 'SwingHeavy', 'SwingLight', 'Thrust', 'DrawBow', 'ReleaseBow'],
    interact: ['Interact', 'PickUp', 'Grab', 'Release', 'Build', 'Climb'],
    pain: ['Pain', 'Flinch', 'Shock'],
    idle: ['Idle', 'Breathing', 'Relaxed', 'Idle_breathing', 'Idle_fidget_light'],
  };

  return actionMap[action] || [];
}
