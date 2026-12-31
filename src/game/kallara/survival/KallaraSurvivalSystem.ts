import type { KallaraWeather } from '../persistence/KallaraSaveSchema';
import type { KallaraBiome } from '../world/KallaraIslandMap';

export interface SurvivalState {
  health: number;
  stamina: number;
  hunger: number;
  thirst: number;
  energy: number;
  temperature: number; // °C (normal 37.0)
  sanity: number;
  sleepDeprivation: number;
  bleeding: number; // 0..1 severity
  infected: boolean;
  dead: boolean;
}

export interface SurvivalEnvironmentInput {
  dt: number;
  timeOfDay: number;
  weather: KallaraWeather;
  biome: KallaraBiome;
  inCave: boolean;
  campfireWarmth: number; // 0..1
  nearShelter: boolean;
  nearEnemy: boolean;
  sprinting: boolean;
}

export type FoodKind = 'cooked' | 'raw' | 'spoiled' | 'berries';
export type WaterKind = 'clean' | 'polluted' | 'rainwater';
export type MedicineKind = 'bandage' | 'herbs';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function createDefaultSurvivalState(): SurvivalState {
  return {
    health: 100,
    stamina: 100,
    hunger: 100,
    thirst: 100,
    energy: 100,
    temperature: 37.0,
    sanity: 100,
    sleepDeprivation: 0,
    bleeding: 0,
    infected: false,
    dead: false,
  };
}

export class KallaraSurvivalSystem {
  state: SurvivalState;

  constructor(initial?: Partial<SurvivalState>) {
    this.state = { ...createDefaultSurvivalState(), ...initial };
    // A save written at the moment of death must not load into a game that cannot be played.
    if (this.state.dead || !(this.state.health > 0)) this.respawn();
  }

  update(env: SurvivalEnvironmentInput): void {
    if (this.state.dead) return;
    const { dt } = env;
    if (dt <= 0) return;

    // 1. Hunger, Thirst, Energy, Sleep Deprivation (per-second rates)
    const activityMult = env.sprinting ? 1.6 : 1.0;
    this.state.hunger = clamp(this.state.hunger - 0.0045 * activityMult * dt, 0, 100);
    this.state.thirst = clamp(this.state.thirst - 0.0065 * activityMult * dt, 0, 100);
    this.state.energy = clamp(this.state.energy - 0.0035 * activityMult * dt, 0, 100);
    this.state.sleepDeprivation = clamp(this.state.sleepDeprivation + 0.003 * dt, 0, 100);

    // 2. Body Temperature
    const isNight = env.timeOfDay < 6 || env.timeOfDay > 19.5;
    let targetTemp = 37.0;
    if (isNight) targetTemp -= 1.2;
    if (env.weather === 'rain') targetTemp -= 1.1;
    if (env.weather === 'storm') targetTemp -= 2.0;
    if (env.biome === 'snow') targetTemp -= 2.4;
    if (env.inCave) targetTemp -= 0.8;
    if (env.nearShelter) targetTemp += 1.0;
    targetTemp += env.campfireWarmth * 3.2;
    targetTemp = clamp(targetTemp, 33.0, 40.5);

    this.state.temperature += (targetTemp - this.state.temperature) * Math.min(1, 0.08 * dt);

    // 3. Sanity
    let sanityDelta = 0;
    if (isNight && env.campfireWarmth < 0.2) sanityDelta -= 0.03;
    if (env.inCave) sanityDelta -= 0.05;
    if (env.nearEnemy) sanityDelta -= 0.12;
    if (this.state.sleepDeprivation > 70) sanityDelta -= 0.04;
    if (env.campfireWarmth > 0.3 || (!isNight && !env.inCave && !env.nearEnemy)) {
      sanityDelta += 0.025;
    }
    this.state.sanity = clamp(this.state.sanity + sanityDelta * dt, 0, 100);

    // 4. Health hazards (starvation, dehydration, hypothermia, bleeding, infection)
    let healthDelta = 0;
    if (this.state.hunger <= 0) healthDelta -= 0.35;
    if (this.state.thirst <= 0) healthDelta -= 0.5;
    if (this.state.temperature < 35.0) healthDelta -= 0.4;
    if (this.state.temperature > 39.5) healthDelta -= 0.3;
    if (this.state.bleeding > 0) healthDelta -= this.state.bleeding * 1.2;
    if (this.state.infected) healthDelta -= 0.25;

    // Natural slow regen when well-fed, hydrated, warm, and uninjured
    if (
      healthDelta === 0 &&
      this.state.hunger > 60 &&
      this.state.thirst > 60 &&
      this.state.temperature >= 36.0 &&
      this.state.temperature <= 38.0
    ) {
      healthDelta += 0.15;
    }

    this.state.health = clamp(this.state.health + healthDelta * dt, 0, 100);
    if (this.state.health <= 0) {
      this.state.dead = true;
    }
  }

  consumeFood(kind: FoodKind): void {
    if (this.state.dead) return;
    if (kind === 'cooked') {
      this.state.hunger = clamp(this.state.hunger + 35, 0, 100);
      this.state.sanity = clamp(this.state.sanity + 5, 0, 100);
    } else if (kind === 'raw') {
      this.state.hunger = clamp(this.state.hunger + 18, 0, 100);
      this.state.infected = true;
    } else if (kind === 'spoiled') {
      this.state.hunger = clamp(this.state.hunger + 8, 0, 100);
      this.state.health = clamp(this.state.health - 12, 0, 100);
      this.state.infected = true;
    } else if (kind === 'berries') {
      this.state.hunger = clamp(this.state.hunger + 12, 0, 100);
      this.state.thirst = clamp(this.state.thirst + 6, 0, 100);
    }
    if (this.state.health <= 0) this.state.dead = true;
  }

  drinkWater(kind: WaterKind): void {
    if (this.state.dead) return;
    if (kind === 'clean' || kind === 'rainwater') {
      this.state.thirst = clamp(this.state.thirst + 40, 0, 100);
    } else if (kind === 'polluted') {
      this.state.thirst = clamp(this.state.thirst + 25, 0, 100);
      this.state.health = clamp(this.state.health - 10, 0, 100);
      this.state.infected = true;
    }
    if (this.state.health <= 0) this.state.dead = true;
  }

  applyDamage(amount: number, causeBleeding = false): void {
    if (this.state.dead) return;
    this.state.health = clamp(this.state.health - amount, 0, 100);
    if (causeBleeding) {
      this.state.bleeding = clamp(this.state.bleeding + 0.5, 0, 1);
    }
    if (this.state.health <= 0) this.state.dead = true;
  }

  useMedicine(kind: MedicineKind): void {
    if (this.state.dead) return;
    if (kind === 'bandage') {
      this.state.bleeding = 0;
      this.state.health = clamp(this.state.health + 15, 0, 100);
    } else if (kind === 'herbs') {
      this.state.infected = false;
      this.state.health = clamp(this.state.health + 10, 0, 100);
    }
  }

  rest(hours: number): void {
    if (this.state.dead) return;
    this.state.energy = clamp(this.state.energy + hours * 15, 0, 100);
    this.state.sleepDeprivation = clamp(this.state.sleepDeprivation - hours * 18, 0, 100);
    this.state.sanity = clamp(this.state.sanity + hours * 6, 0, 100);
  }

  respawn(): void {
    this.state = {
      ...createDefaultSurvivalState(),
      health: 80,
      hunger: 70,
      thirst: 70,
      energy: 80,
    };
  }
}
