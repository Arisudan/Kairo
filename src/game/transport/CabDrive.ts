/**
 * Driving a train from its cab: a combined power and brake handle, station stops, doors, signals,
 * speed limits, a warning to acknowledge and a score for each stop. Pure logic on `RailSim`.
 */
import { DOOR_TIME, type RailInput, type RailSim, type Train } from './RailSim.ts';

/** Handle positions: -4 is full brake, 0 coasting, 4 full power. */
export const NOTCHES = 4;
/** Metres a second squared at full power, full brake and in an emergency. */
export const POWER = 1.1;
export const BRAKING = 1.3;
export const EMERGENCY = 3.5;
const DRAG = 0.04;
/** Metres either side of the mark within which the doors may be opened. */
export const STOP_WINDOW = 6;
/** How far past the mark the buffers are. */
const BUFFERS = 10;
/** The limit coming into and leaving a station, and how far that reaches. */
export const STATION_LIMIT = 9;
const STATION_REACH = 45;
/** A signal against you is warned of from here, and must be acknowledged within this long. */
const WARN_AT = 90;
/** Seconds after arriving before the starter signal clears. */
const STATION_STOP = 6;
/** This far past a halt's mark, it has been run through. */
const MISSED = 25;
const ACK_SECONDS = 3;
/** Seconds over the limit before the brakes are applied for you. */
const OVERSPEED_GRACE = 4;

export type Leg = { score: number; off: number; late: number; faults: string[] };
export type Aspect = 'green' | 'red';

export class CabDrive {
  notch = -NOTCHES;
  /** The emergency brake, on until the train stands. */
  emergency = false;
  /** Seconds left to acknowledge a warning, or null when there is none. */
  warning: number | null = null;
  /** Seconds since setting off, and the seconds the timetable allows. */
  elapsed = 0;
  due = 0;
  private faults: string[] = [];
  private over = 0;
  /** Seconds stood at a station since arriving: the starter stays red for the first few. */
  private standing = Infinity;
  private warned = false;
  /** Set out and not yet arrived. */
  underWay = false;
  /** The main switch: with it off the motors have nothing, whatever the handle says. */
  main = true;
  private fouled?: RailInput['fouled'];
  /** Headlights: on, unless the driver puts them out. */
  lights = true;
  private readonly messages: string[] = [];
  private result: Leg | null = null;

  /** `touch`: driven from the buttons of the desk on screen, so nothing said names a key. */
  constructor(private readonly sim: RailSim, readonly train: Train, private readonly touch = false) {
    train.manual = (dt, input) => this.step(dt, input);
    train.phase = 'dwell';
    train.doors = 1;
    train.speed = 0;
    this.face();
    this.say(`You have the ${train.plan.name}. ${touch ? 'Shut the doors, then give power.' : `${train.plan.electric ? 'F' : 'T'} shuts the doors, W gives power, S brakes.`}`);
  }

  get doorsOpen() {
    return this.train.doors > 0;
  }

  /** The stop being run to, or standing at before setting off. */
  get target() {
    const { plan, stop } = this.train;
    return plan.stops[this.underWay ? stop : this.sim.upNext(this.train)]!;
  }

  /** Metres still to go to the mark: negative once past it. */
  get distance() {
    const { train } = this;
    if (this.underWay) return this.sim.gap(train, train.s, this.target.s);
    const { line } = train.plan;
    return line.closed ? (this.target.s - train.s + line.total) % line.total : Math.abs(this.target.s - train.s);
  }

  /** Whether the motors have power from the wire. */
  get powered() {
    return this.main && this.sim.traction(this.train);
  }

  get limit() {
    const { plan, s } = this.train;
    const speed = this.sim.lineSpeed(this.train);
    return plan.stops.some((stop) => Math.abs(stop.s - s) < STATION_REACH) ? Math.min(STATION_LIMIT, speed) : speed;
  }

  /** Metres to the signal against the train, or null when the road is clear. */
  get signal(): number | null {
    if (!this.underWay) return this.standing >= STATION_STOP && this.sim.open(this.train) ? null : 0;
    const room = this.sim.stopSignal(this.train, this.fouled);
    return room < this.distance ? room : null;
  }

  get aspect(): Aspect {
    return this.signal === null || this.signal > this.warnAt ? 'green' : 'red';
  }

  /** Far enough out to brake from the present speed. */
  private get warnAt() {
    return Math.max(WARN_AT, (this.train.speed * this.train.speed) / (2 * BRAKING) + 40);
  }

  power(step: 1 | -1) {
    this.handle(this.notch + step);
  }

  /** Puts the power and brake handle at a position. */
  handle(notch: number) {
    if (this.emergency) return;
    this.notch = Math.min(NOTCHES, Math.max(-NOTCHES, Math.round(notch)));
    if (this.notch > 0 && this.doorsOpen) {
      this.notch = 0;
      this.say(`Shut the doors first${this.key(this.train.plan.electric ? 'F' : 'T')}.`);
    } else if (this.notch > 0 && !this.main) {
      this.notch = 0;
      this.say('The power is switched off.');
    } else if (this.notch > 0 && !this.powered) {
      this.notch = 0;
      this.say(this.sim.live ? `No traction power: raise the pantograph${this.key('R')}.` : 'No traction power: the overhead line is dead.');
    }
  }

  /** Raises or folds the pantograph, which is only done standing still. */
  graph() {
    const { train } = this;
    if (!train.plan.electric) return;
    if (train.speed > 0) return this.say('Not while moving.');
    train.raise = !train.raise;
    this.say(train.raise ? 'Raising the pantograph.' : 'Pantograph down: no traction power.');
  }

  /** The main switch. Off, the handle drops back to coasting. */
  switchPower() {
    this.main = !this.main;
    if (!this.main && this.notch > 0) this.notch = 0;
  }

  brakeHard() {
    this.emergency = true;
    this.notch = -NOTCHES;
  }

  acknowledge() {
    if (this.warning === null) return;
    this.warning = null;
  }

  /** Opens the doors at the mark, or shuts them. */
  doors() {
    const { train } = this;
    if (train.doors > 0) {
      if (train.phase !== 'closing') this.sim.to(train, 'closing');
      return;
    }
    if (train.speed > 0) return this.say('Not while moving.');
    if (this.underWay) {
      const off = this.distance;
      if (Math.abs(off) > STOP_WINDOW) return this.say(off > 0 ? `${off.toFixed(0)} m short of the mark.` : 'Past the mark.');
      this.arrive(off);
    }
    this.sim.to(train, 'opening');
  }

  /** True when the driver may step down: standing at a station with the doors open. */
  get canLeave() {
    return !this.underWay && this.train.speed === 0 && this.train.phase === 'dwell' && this.doorsOpen;
  }

  /** Hands the train back to the timetable. */
  leave() {
    this.train.manual = undefined;
    // The timetable never raises a pantograph the driver left folded, and cannot run without it.
    this.train.raise = true;
    // Left between stops, it runs on to the next one.
    this.sim.to(this.train, this.underWay ? 'running' : 'dwell');
  }

  /** The next thing to tell the driver, or null. */
  message(): string | null {
    return this.messages.shift() ?? null;
  }

  /** The score for a stop just made, once. */
  finished(): Leg | null {
    const leg = this.result;
    this.result = null;
    return leg;
  }

  /** Puts the driver at whichever end of the train leads to the next stop. */
  private face() {
    if (!this.train.plan.line.closed) this.train.dir = this.target.s >= this.train.s ? 1 : -1;
  }

  private key(name: string) {
    return this.touch ? '' : ` (${name})`;
  }

  private say(text: string) {
    this.messages.push(text);
  }

  private fault(what: string) {
    if (!this.faults.includes(what)) this.faults.push(what);
    this.say(what);
  }

  private arrive(off: number) {
    const late = Math.max(0, this.elapsed - this.due);
    const score = Math.max(0, Math.round(100 - Math.abs(off) * 5 - late - this.faults.length * 25));
    this.result = { score, off, late, faults: this.faults };
    this.say(`${this.target.name}: ${score} points. ${Math.abs(off).toFixed(1)} m ${off >= 0 ? 'short' : 'past'}, ${late ? `${late.toFixed(0)} s late` : 'on time'}.`);
    this.underWay = false;
    this.standing = 0;
    if (this.train.stop === 0) this.sim.free(this.train);
  }

  private step(dt: number, input: RailInput) {
    this.fouled = input.fouled;
    const { train } = this;
    if (train.phase === 'opening') {
      train.doors = Math.min(1, train.timer / DOOR_TIME);
      if (train.plan.termini) {
        // The last of the way to the mark, so that the train's doors meet the platform's.
        const left = this.sim.gap(train, train.s, train.plan.stops[train.stop]!.s);
        train.s += Math.max(0, left) * Math.min(1, dt * 3);
        if (train.doors === 1) train.s = train.plan.stops[train.stop]!.s;
      }
      if (train.doors === 1) this.sim.to(train, 'dwell');
    } else if (train.phase === 'closing') {
      train.doors = Math.max(0, 1 - train.timer / DOOR_TIME);
      if (train.doors === 0) {
        this.sim.to(train, 'running');
        if (!this.underWay) this.face();
      }
    }
    if (this.underWay) this.elapsed += dt;
    else this.standing += dt;
    if (train.doors > 0) return;

    // Setting off: the timetable's clock starts, and a shut signal is a fault.
    if (!this.underWay) {
      if (this.notch <= 0 || this.emergency) {
        if (this.emergency) this.emergency = false;
        return;
      }
      if (!this.sim.clear(train)) {
        this.brakeHard();
        this.fault('Signal passed at danger.');
        return;
      }
      if (this.standing < STATION_STOP) {
        this.brakeHard();
        this.fault('Started against a red signal.');
        return;
      }
      const due = this.sim.eta(train, this.sim.upNext(train));
      this.sim.depart(train);
      this.underWay = true;
      this.elapsed = 0;
      this.due = due * 1.25 + 10;
      this.faults = [];
      this.warned = false;
      this.say(`Next stop: ${this.target.name}.`);
    }

    const signal = this.signal;
    if (signal !== null && signal < this.warnAt && train.speed > 2) {
      if (!this.warned) {
        this.warned = true;
        this.warning = ACK_SECONDS;
        this.say(`Warning: signal against you. ${this.touch ? 'Acknowledge it' : 'Press Q'}.`);
      }
    } else if (signal === null) this.warned = false;
    if (this.warning !== null && (this.warning -= dt) <= 0) {
      this.warning = null;
      this.brakeHard();
      this.fault('Warning not acknowledged.');
    }
    this.over = train.speed > this.limit + 1.5 ? this.over + dt : 0;
    if (this.over > OVERSPEED_GRACE) {
      this.over = 0;
      this.brakeHard();
      this.fault('Overspeed.');
    }

    const push = this.notch > 0 ? (this.powered ? (this.notch / NOTCHES) * POWER : 0) : (this.notch / NOTCHES) * BRAKING;
    train.speed = Math.max(0, train.speed + (this.emergency ? -EMERGENCY : push - (train.speed > 0 ? DRAG : 0)) * dt);
    const step = train.speed * dt;
    // The signal itself: go past one and the brakes come on, and the train stops at it.
    if (signal !== null && step > signal) {
      if (train.speed > 1.5) this.fault('Signal passed at danger.');
      train.s += signal * train.dir;
      train.speed = 0;
    } else if (this.target !== train.plan.stops[0] && this.target !== train.plan.stops.at(-1)) {
      // A halt part way along: nothing stops a train that runs through it.
      train.s += step * train.dir;
      if (this.distance < -MISSED) {
        this.fault(`Ran through ${this.target.name}.`);
        this.sim.depart(train);
        this.say(`Next stop: ${this.target.name}.`);
      }
    } else {
      const room = this.distance + (train.plan.termini ? 0 : BUFFERS);
      train.s += Math.min(step, Math.max(0, room)) * train.dir;
      if (step > room) {
        if (train.speed > 1) this.fault('Hit the buffers.');
        train.speed = 0;
      }
    }
    if (train.speed === 0) this.emergency = false;
  }
}
