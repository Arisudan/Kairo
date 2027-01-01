/**
 * Blackboard: Shared perception facts for AI decision-making
 * Based on gamedev-skills best practices: one sensor writes facts,
 * all decisions read them (no raycasting in decision code)
 */
export class KallaraBlackboard {
  private facts: Map<string, unknown> = new Map();
  private timestamps: Map<string, number> = new Map();

  /**
   * Set a fact on the blackboard
   */
  set<T>(key: string, value: T): void {
    this.facts.set(key, value);
    this.timestamps.set(key, Date.now());
  }

  /**
   * Get a fact from the blackboard
   */
  get<T>(key: string, defaultValue?: T): T {
    const value = this.facts.get(key);
    const result = (value as T) ?? defaultValue;
    return result as T;
  }

  /**
   * Check if a fact exists
   */
  has(key: string): boolean {
    return this.facts.has(key);
  }

  /**
   * Get fact age in milliseconds
   */
  getAge(key: string): number {
    const timestamp = this.timestamps.get(key);
    return timestamp ? Date.now() - timestamp : Infinity;
  }

  /**
   * Check if fact is fresh (updated within duration)
   */
  isFresh(key: string, durationMs: number): boolean {
    return this.getAge(key) < durationMs;
  }

  /**
   * Clear a fact
   */
  clear(key: string): void {
    this.facts.delete(key);
    this.timestamps.delete(key);
  }

  /**
   * Clear all facts
   */
  clearAll(): void {
    this.facts.clear();
    this.timestamps.clear();
  }

  /**
   * Debug: get all facts
   */
  getAllFacts(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of this.facts) {
      result[key] = value;
    }
    return result;
  }
}

/**
 * Standard perception fact keys
 */
export const BLACKBOARD_KEYS = {
  // Vision
  CAN_SEE_PLAYER: 'can_see_player',
  PLAYER_POSITION: 'player_position',
  PLAYER_LAST_KNOWN_POS: 'player_last_known_pos',
  PLAYER_DIRECTION: 'player_direction',
  DISTANCE_TO_PLAYER: 'distance_to_player',
  PLAYER_IN_RANGE: 'player_in_range',

  // Hearing
  HEARD_SOUND_AT: 'heard_sound_at',
  SOUND_DIRECTION: 'sound_direction',
  SOUND_DISTANCE: 'sound_distance',

  // Status
  HEALTH: 'health',
  HEALTH_PERCENT: 'health_percent',
  IS_WOUNDED: 'is_wounded',
  IS_DEAD: 'is_dead',

  // Combat
  SHOULD_ATTACK: 'should_attack',
  ATTACK_TARGET: 'attack_target',
  ATTACK_RANGE: 'attack_range',
  IS_ATTACKING: 'is_attacking',

  // Movement
  SHOULD_FLEE: 'should_flee',
  FLEE_TARGET: 'flee_target',
  IS_STUCK: 'is_stuck',
  TIME_IN_STATE: 'time_in_state',

  // Group coordination
  ALLY_COUNT: 'ally_count',
  ALLY_POSITIONS: 'ally_positions',
  GROUP_LEADER: 'group_leader',
  UNDER_ATTACK: 'under_attack',

  // Environmental
  CURRENT_LOCATION: 'current_location',
  PATROL_TARGET: 'patrol_target',
  AWARENESS_LEVEL: 'awareness_level', // 0-1
} as const;

/**
 * Perception state values
 */
export enum AwarenessLevel {
  UNAWARE = 0.0,
  ALERTED = 0.4,
  AWARE = 0.7,
  COMBAT_READY = 1.0,
}
