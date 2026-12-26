/**
 * The railway's round as pure, deterministic logic: the train, its two signals, the level
 * crossing barriers and the doors. `Railway.ts` draws it.
 *
 * Trains run east. They come out of the west tunnel, pass the home signal and the level
 * crossing, stop at the platform and leave into the east tunnel.
 */

export const TRAIN_LENGTH = 51;
/** Where the front of the train stops at the platform. */
export const PLATFORM_STOP = 45;
/** The front of the train here is just inside the west tunnel. */
export const WEST_PORTAL = -113;
export const EAST_PORTAL = 168;
/** The road over the line, west to east. */
export const CROSSING = { minX: -42.25, maxX: -32.05 };
/** A train waits here while the crossing is not safe. */
export const HOME_SIGNAL = -56;

export const TRACK_Z = -112;

/**
 * True when a vehicle is past a stop line and not yet clear of the other side. The lines are
 * 6.2 m either side of the rails.
 */
export const fouls = (x: number, z: number, halfLength: number) =>
  x > CROSSING.minX && x < CROSSING.maxX && Math.abs(z - TRACK_Z) - halfLength < 5.5;

export const LINE_SPEED = 16;
const ENTRY_SPEED = 12;
const PICK_UP = 1.1;
const BRAKE = 1.3;
export const DWELL = 25;
const DOOR_TIME = 2;
const AWAY = 40;
/** The barriers start down this long before the train comes out of the tunnel. */
const WARNING = 7;
const BARRIER_TIME = 3;

export type RailPhase = 'approaching' | 'opening' | 'dwell' | 'closing' | 'departing' | 'away';

export type RailState = {
  phase: RailPhase;
  /** The front of the train. */
  front: number;
  speed: number;
  /** 0 shut, 1 open. */
  doors: number;
  /** 0 raised, 1 down across the road. */
  barrier: number;
  /** True while the lamps flash and road traffic must stop. */
  crossingClosed: boolean;
  homeGreen: boolean;
  starterGreen: boolean;
  /** Seconds until the train next stands at the platform; 0 while it does. */
  eta: number;
  /** Stopped short for someone on the line. */
  held: boolean;
};

export type RailInput = {
  /** Where someone on the line is, or null when it is clear. */
  personX?: number | null;
  /** True while a vehicle is on the crossing. */
  crossingBusy?: boolean;
  /** A passenger is aboard: the train does not wait out of sight. */
  express?: boolean;
};

/** Seconds from the tunnel mouth to a stop at the platform. */
const RUN_IN = (() => {
  const braking = (ENTRY_SPEED ** 2) / (2 * BRAKE);
  return (PLATFORM_STOP - WEST_PORTAL - braking) / ENTRY_SPEED + ENTRY_SPEED / BRAKE;
})();
/** Seconds from the platform until the whole train is in the east tunnel. */
const RUN_OUT = (() => {
  const distance = EAST_PORTAL + TRAIN_LENGTH - PLATFORM_STOP;
  const reaching = (LINE_SPEED ** 2) / (2 * PICK_UP);
  return LINE_SPEED / PICK_UP + Math.max(0, distance - reaching) / LINE_SPEED;
})();

export class RailOps {
  private phase: RailPhase = 'dwell';
  private front = PLATFORM_STOP;
  private speed = 0;
  private doors = 1;
  private barrier = 0;
  private timer = 0;
  private held = false;

  update(dt: number, { personX = null, crossingBusy = false, express = false }: RailInput = {}): RailState {
    this.timer += dt;
    this.held = false;
    if (this.phase === 'opening') {
      this.doors = Math.min(1, this.timer / DOOR_TIME);
      if (this.timer >= DOOR_TIME) this.to('dwell');
    } else if (this.phase === 'dwell') {
      if (this.timer >= DWELL) this.to('closing');
    } else if (this.phase === 'closing') {
      this.doors = Math.max(0, 1 - this.timer / DOOR_TIME);
      if (this.timer >= DOOR_TIME) this.to('departing');
    } else if (this.phase === 'away') {
      if (express) this.timer = Math.max(this.timer, AWAY - WARNING - 1);
      if (this.timer >= AWAY) {
        this.to('approaching');
        this.front = WEST_PORTAL;
        this.speed = ENTRY_SPEED;
      }
    } else {
      this.drive(dt, personX, crossingBusy);
    }
    this.moveBarrier(dt);
    return this.state(crossingBusy);
  }

  /** Lets the doors shut sooner, as when the last passenger is aboard. */
  hurry() {
    if (this.phase === 'dwell') this.timer = Math.max(this.timer, DWELL - 3);
  }

  /** Puts the train back at the platform, opening its doors. */
  skip() {
    this.front = PLATFORM_STOP;
    this.speed = 0;
    this.to('opening');
  }

  private to(phase: RailPhase) {
    this.phase = phase;
    this.timer = 0;
  }

  private drive(dt: number, personX: number | null, crossingBusy: boolean) {
    const arriving = this.phase === 'approaching';
    // The furthest the front may go for now.
    let limit = arriving ? PLATFORM_STOP : Infinity;
    if (arriving && this.front <= HOME_SIGNAL && !this.safe(crossingBusy)) limit = HOME_SIGNAL;
    if (personX !== null && personX > this.front - 1 && personX < this.front + 45) {
      this.held = true;
      limit = Math.min(limit, Math.max(this.front, personX - 3));
    }
    const room = Math.max(0, limit - this.front);
    const top = Math.min(arriving ? ENTRY_SPEED : LINE_SPEED, Math.sqrt(2 * BRAKE * room));
    // A person on the line gets the emergency brake.
    this.speed = top > this.speed ? Math.min(top, this.speed + PICK_UP * dt) : Math.max(top, this.speed - BRAKE * (this.held ? 4 : 1.5) * dt);
    this.front += Math.min(this.speed * dt, room);
    if (arriving && PLATFORM_STOP - this.front < 0.3) {
      this.front = PLATFORM_STOP;
      this.speed = 0;
      this.to('opening');
    } else if (!arriving && this.front - TRAIN_LENGTH > EAST_PORTAL) {
      this.speed = 0;
      this.to('away');
    }
  }

  private safe(crossingBusy: boolean) {
    return this.barrier >= 1 && !crossingBusy;
  }

  private moveBarrier(dt: number) {
    const coming = this.phase === 'away' && this.timer >= AWAY - WARNING;
    const passing = this.phase === 'approaching' && this.front - TRAIN_LENGTH < CROSSING.maxX;
    this.barrier = Math.min(1, Math.max(0, this.barrier + ((coming || passing ? 1 : -1) * dt) / BARRIER_TIME));
  }

  private state(crossingBusy: boolean): RailState {
    const { phase, front, speed, doors, barrier, timer, held } = this;
    const crossingClosed = (phase === 'away' && timer >= AWAY - WARNING) ||
      (phase === 'approaching' && front - TRAIN_LENGTH < CROSSING.maxX);
    const eta = phase === 'opening' || phase === 'dwell' ? 0
      : phase === 'closing' ? DOOR_TIME - timer + RUN_OUT + AWAY + RUN_IN
      : phase === 'departing' ? Math.max(0, (EAST_PORTAL + TRAIN_LENGTH - front) / LINE_SPEED) + AWAY + RUN_IN
      : phase === 'away' ? AWAY - timer + RUN_IN
      : Math.max(1, (PLATFORM_STOP - front) / Math.max(4, speed));
    return {
      phase, front, speed, doors, barrier, crossingClosed, eta, held,
      homeGreen: phase === 'approaching' && this.safe(crossingBusy),
      starterGreen: phase === 'departing' && front < PLATFORM_STOP + 12,
    };
  }
}
