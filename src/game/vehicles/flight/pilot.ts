/** What a pilot does with their hands and feet, and what a craft in the air reports back. */
export type Controls = {
  /** -1 to 1: more or less power; a helicopter's stick fore and aft. */
  power: number;
  /** -1 left to 1 right: the nose wheel, the bank in the air; a helicopter's pedals. */
  turn: number;
  /** -1 down to 1 up: the nose; a helicopter's collective. */
  climb: number;
  /** -1 left to 1 right: the rudder; a helicopter's stick across. */
  slide: number;
  brake: boolean;
  /** Rolls on past the usual bank, where the craft allows it. */
  free: boolean;
};
export const HANDS_OFF: Controls = { power: 0, turn: 0, climb: 0, slide: 0, brake: false, free: false };

export type Attitude = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };

/** What the controllers ask of the world. */
export type Surroundings = {
  /** Height of the ground, or of the water, and which it is. `rough` is not paved. */
  ground(x: number, z: number): { y: number; water: boolean; rough: boolean };
  /** True where the craft, standing so, would be inside something. */
  hits(pose: Attitude): boolean;
};

/** Things worth telling the pilot. */
export type Happening = 'airborne' | 'landed' | 'hard-landing' | 'accident' | 'ditched' | 'stall' | 'bumped' | 'rotor-ready';

export interface CraftController {
  readonly pose: Attitude;
  /** Metres a second over the ground, and up. */
  readonly speed: number;
  readonly rise: number;
  readonly onGround: boolean;
  /** 0 to 1: engines or rotor. */
  readonly throttle: number;
  readonly spin: number;
  readonly gear: boolean;
  place(pose: Partial<Attitude>): void;
  /** Shuts down where it stands. */
  secure(): void;
  update(dt: number, controls: Controls, world: Surroundings): Happening[];
}

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
/** Moves `from` to `to` by a share that does not depend on the frame rate. */
export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const step = (from: number, to: number, most: number) => from + clamp(to - from, -most, most);
export const G = 9.81;
/** The longest step taken at once; a slow frame is cut into several. */
export const SLICE = 1 / 60;
