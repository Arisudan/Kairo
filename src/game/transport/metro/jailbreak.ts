/**
 * Breaking into an M1 cab, and the wanted stars that follow: one per kind of offence, up to five,
 * shed one at a time once the driver is clear of the police. Pure: the game supplies the time,
 * the distances and the driver's faults.
 */
/** Seconds E is held at a locked cab door before it opens. */
export const BREAK_IN_SECONDS = 3;
/** Metres within which a police car counts as near the train. */
export const POLICE_NEAR = 150;
/** Seconds driven with no police that near before a star goes. */
export const CLEAR_SECONDS = 30;
/** Metres from the train, and metres a second, within which a police car has the driver. */
export const ARREST_RANGE = 4;
export const ARREST_SPEED = 2;
/** The fine for each star held at the arrest. */
export const FINE_PER_STAR = 50;

export const OFFENCES = ['break-in', 'signal', 'overspeed', 'station-run', 'off-line'] as const;
export type Offence = (typeof OFFENCES)[number];

/** The offence a driver's fault is, or null for a fault that is not one. */
export function offenceOf(fault: string): Offence | null {
  if (/^(Signal passed at danger|Started against a red signal|Warning not acknowledged)/.test(fault)) return 'signal';
  if (fault.startsWith('Overspeed')) return 'overspeed';
  if (fault.startsWith('Ran through')) return 'station-run';
  if (fault.startsWith('Hit the buffers')) return 'off-line';
  return null;
}

/** Police cars sent after a train: one for each star. */
export const chasersFor = (stars: number) => stars;

/** A police car has reached the train when it is close and the train is slow or stopped. */
export const arrested = (distance: number, speed: number) => distance <= ARREST_RANGE && speed <= ARREST_SPEED;

/** E held at a locked cab door. Opens after BREAK_IN_SECONDS, then starts again from nothing. */
export class BreakIn {
  private held = 0;

  update(dt: number, holding: boolean): 'idle' | 'holding' | 'open' {
    if (!holding) {
      this.held = 0;
      return 'idle';
    }
    this.held += dt;
    if (this.held < BREAK_IN_SECONDS) return 'holding';
    this.held = 0;
    return 'open';
  }

  /** How far the hold has got, from 0 to 1. */
  get progress() {
    return Math.min(1, this.held / BREAK_IN_SECONDS);
  }
}

export class Wanted {
  private list: Offence[] = [];
  private clear = 0;

  get stars() {
    return this.list.length;
  }

  has(offence: Offence) {
    return this.list.includes(offence);
  }

  /** A star for a kind of offence not yet held; a repeat adds nothing. True when a star was added. */
  commit(offence: Offence): boolean {
    if (this.has(offence)) return false;
    this.list.push(offence);
    return true;
  }

  /**
   * Driving on with no police within POLICE_NEAR for CLEAR_SECONDS sheds one star. Any police
   * near, or not driving, starts the count again. Returns the offence forgiven, or null.
   */
  tick(dt: number, driving: boolean, nearestPolice: number): Offence | null {
    if (this.stars === 0 || !driving || nearestPolice <= POLICE_NEAR) {
      this.clear = 0;
      return null;
    }
    this.clear += dt;
    if (this.clear < CLEAR_SECONDS) return null;
    this.clear = 0;
    return this.list.shift() ?? null;
  }

  /** The arrest: the fine for the stars held, and the stars cleared. */
  arrest(): number {
    const fine = FINE_PER_STAR * this.stars;
    this.list = [];
    this.clear = 0;
    return fine;
  }
}
