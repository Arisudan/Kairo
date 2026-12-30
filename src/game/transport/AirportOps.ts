/**
 * The scheduled aircraft's round: at the gate, pushed back, taxiing out, taking off,
 * away, landing and taxiing in. Positions only; `Airfield.ts` draws it.
 */
import { CONNECTORS, ISLAND_STAND, RUNWAY, STANDS, STAND_Z, TAXIWAY } from '../../data/airportPlan.ts';

export type FlightPhase = 'gate' | 'pushback' | 'taxi-out' | 'takeoff' | 'away' | 'landing' | 'taxi-in';

/** `y` is height above the ground; `speed` is in metres a second. */
type Waypoint = [x: number, z: number, y: number, speed: number];

export type Leg = { phase: FlightPhase; seconds: number } | { phase: FlightPhase; points: Waypoint[]; reverse?: boolean };

/** The player, on foot or in a craft; `y` is their height, if it is known. */
type Person = { x: number; z: number; y?: number };

export type FlightState = {
  phase: FlightPhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  gearDown: boolean;
  visible: boolean;
  /** Waiting on the ground for someone in the way. */
  held: boolean;
  /** A one-way flight has reached its stand. */
  done: boolean;
  /** Seconds the aircraft has stood at its gate, or null when it is not at one. */
  atGate: number | null;
  /** Waiting for the runway to be free. */
  queued: boolean;
};

const taxi = (TAXIWAY.minZ + TAXIWAY.maxZ) / 2;
const run = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
const [, middle, east] = CONNECTORS.map((c) => (c.minX + c.maxX) / 2);

/** How far east of the middle link an arriving aircraft waits: room for another to come out and turn. */
const SHORT = 75;
/** It rolls out along the far edge of the runway, so that a jet on the centreline can pass its wing. */
const side = run - 23;
const onRunway = (p: { x: number; z: number }) => p.x > RUNWAY.minX && p.x < RUNWAY.maxX && p.z > RUNWAY.minZ && p.z < RUNWAY.maxZ;
/** Someone in the middle link, or in the mouth of it at either end. Two aircraft cannot pass there. */
const inLink = (p: { x: number; z: number }) => Math.abs(p.x - middle) < 14 && p.z > RUNWAY.minZ && p.z < TAXIWAY.maxZ;

/** A scheduled aircraft's round from the stand at `gate` and back to it. */
export const roundTrip = (gate: number): readonly Leg[] => [
  { phase: 'gate', seconds: 40 },
  {
    phase: 'pushback',
    reverse: true,
    points: [[gate, STAND_Z, 0, 1.5], [gate, taxi + 15, 0, 7], [gate - 5, taxi + 5, 0, 4], [gate - 17, taxi, 0, 1.5]],
  },
  {
    phase: 'taxi-out',
    points: [[gate - 17, taxi, 0, 2], [gate + 30, taxi, 0, 20], [east - 40, taxi, 0, 18], [east - 4, taxi - 5, 0, 5],
      [east, taxi - 14, 0, 6], [east, run + 12, 0, 6], [east - 5, run + 3, 0, 4], [east - 15, run, 0, 2]],
  },
  { phase: 'gate', seconds: 4 },
  {
    phase: 'takeoff',
    points: [[east - 15, run, 0, 2], [east - 90, run, 0, 35], [150, run, 0, 58], [-100, run, 9, 62],
      [-400, run, 38, 65], [-700, run, 75, 68]],
  },
  { phase: 'away', seconds: 20 },
  {
    phase: 'landing',
    points: [[1000, run, 62, 65], [780, run, 28, 58], [640, run, 6, 50], [560, run, 0, 48], [500, run, 0, 45],
      [340, side, 0, 37], [200, side, 0, 30], [middle + SHORT, side, 0, 11]],
  },
  {
    phase: 'taxi-in',
    points: [[middle + SHORT, side, 0, 11], [middle + 26, side, 0, 6], [middle + 8, side + 11, 0, 5], [middle, run + 6, 0, 6], [middle, taxi - 12, 0, 8],
      [middle + 6, taxi - 4, 0, 6], [middle + 30, taxi, 0, 18], [gate - 30, taxi, 0, 12], [gate - 5, taxi + 5, 0, 5],
      [gate, taxi + 15, 0, 6], [gate, STAND_Z, 0, 1]],
  },
];

export const FLIGHT_LEGS = roundTrip(STANDS[1]);

/**
 * The island service: from gate C to the island airstrip. It lands from the east and leaves to the
 * east, as the metro's bridge stands across the way in from the west; over the bridge it flies high.
 */
export const TO_ISLAND: readonly Leg[] = [
  {
    phase: 'pushback',
    reverse: true,
    points: [[STANDS[2], STAND_Z, 0, 1.5], [STANDS[2], taxi + 15, 0, 8], [STANDS[2] - 5, taxi + 5, 0, 4], [STANDS[2] - 17, taxi, 0, 2]],
  },
  {
    phase: 'taxi-out',
    points: [[STANDS[2] - 17, taxi, 0, 3], [STANDS[2] + 30, taxi, 0, 24], [east - 40, taxi, 0, 20], [east - 4, taxi - 5, 0, 7],
      [east, taxi - 14, 0, 9], [east, run + 12, 0, 9], [east - 5, run + 3, 0, 5], [east - 15, run, 0, 3]],
  },
  {
    phase: 'takeoff',
    points: [[east - 15, run, 0, 3], [east - 90, run, 0, 35], [150, run, 0, 58], [-100, run, 9, 62], [-400, run, 38, 65],
      [-640, -700, 70, 70], [-520, -380, 80, 70], [-320, -120, 75, 70], [-100, -40, 72, 70], [300, -110, 68, 70], [640, -110, 58, 66], [800, -70, 48, 62], [830, 0, 41, 60], [770, 30, 34, 58]],
  },
  {
    phase: 'landing',
    points: [[770, 30, 34, 58], [580, 30, 8, 48], [496, 30, 0, 40], [430, 30, 0, 14], [408, 30, 0, 5]],
  },
  {
    phase: 'taxi-in',
    points: [[408, 30, 0, 5], [398, 33, 0, 4], [ISLAND_STAND.x, 42, 0, 4], [ISLAND_STAND.x, ISLAND_STAND.z, 0, 1]],
  },
];

/** And back again, over the sea to land from the east. */
export const TO_MAINLAND: readonly Leg[] = [
  {
    phase: 'pushback',
    reverse: true,
    points: [[ISLAND_STAND.x, ISLAND_STAND.z, 0, 1.5], [ISLAND_STAND.x, 40, 0, 4], [387, 32, 0, 4], [374, 30, 0, 2]],
  },
  // Pushed back to the west end, it is already facing the way it takes off.
  {
    phase: 'taxi-out',
    points: [[374, 30, 0, 2], [380, 30, 0, 4]],
  },
  {
    phase: 'takeoff',
    points: [[380, 30, 0, 4], [410, 30, 0, 26], [496, 30, 0, 48], [590, 30, 14, 55], [720, 10, 34, 62],
      [850, -90, 52, 68], [930, -260, 66, 70], [980, -560, 80, 70], [1100, run, 72, 62]],
  },
  {
    phase: 'landing',
    points: [[1100, run, 72, 62], [780, run, 28, 55], [640, run, 6, 48], [560, run, 0, 45], [200, run, 0, 30], [middle + 18, run, 0, 6]],
  },
  {
    phase: 'taxi-in',
    points: [[middle + 18, run, 0, 5], [middle + 5, run + 3, 0, 4], [middle, run + 13, 0, 7], [middle, taxi - 12, 0, 8],
      [middle + 6, taxi - 4, 0, 6], [middle + 30, taxi, 0, 20], [STANDS[2] - 30, taxi, 0, 14], [STANDS[2] - 5, taxi + 5, 0, 5],
      [STANDS[2], taxi + 15, 0, 4], [STANDS[2], STAND_Z, 0, 1]],
  },
];

/**
 * Ground control: one aircraft at a time moves on the mainland field, from leaving its stand until
 * it is airborne and gone, and from landing until it is parked. Their routes cross on the taxiway.
 */
export class Runway {
  private holder: object | null = null;
  /** Who is waiting, in the order they asked. */
  private queue: object[] = [];
  /** Seconds to leave clear between one movement and the next: longer in bad weather. */
  gap = 0;
  private clear = 0;

  /** Call until it answers true. `urgent` goes to the head of the queue. */
  claim(who: object, urgent = false) {
    if (this.holder === who) return true;
    if (!this.queue.includes(who)) this.queue[urgent ? 'unshift' : 'push'](who);
    if (this.holder || this.queue[0] !== who || (this.clear > 0 && !urgent)) return false;
    this.holder = this.queue.shift()!;
    return true;
  }

  release(who: object) {
    this.queue = this.queue.filter((other) => other !== who);
    if (this.holder !== who) return;
    this.holder = null;
    this.clear = this.gap;
  }

  update(dt: number) {
    this.clear = Math.max(0, this.clear - dt);
  }

  get busy() {
    return this.holder !== null;
  }
}

/** True for a part of a flight made on, or bound for, the mainland field. */
const onField = (leg: Leg) => 'points' in leg && leg.points.some((p) => p[1] <= STAND_Z);

const length = (a: Waypoint, b: Waypoint) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** An aircraft on the ground stops short of anyone this far ahead of its middle. */
const LOOK_AHEAD = 30;
/** Seconds nose to nose in the link before it backs out, and how fast it does. */
const PATIENCE = 3;
/** Metres a second from which someone behind is landing or taking off, and the seconds it needs to be clear of them. */
const FAST = 15;
const TURN_OFF = 30;
const BACKING = 3;

export class AirportOps {
  private leg = 0;
  private segment = 0;
  private along = 0;
  private waited = 0;
  private yaw = 0;
  private done = false;
  /** Seconds it has been stopped by someone in the link, and whether it is now letting them out. */
  private blocked = 0;
  private yielding = false;
  /** Where the player was a step ago, for how fast they are coming down the runway. */
  private was: { x: number; z: number } | null = null;
  private readonly legs: readonly Leg[];
  private readonly loop: boolean;

  private readonly runway: Runway | null;

  /** `loop` false flies the legs once and then reports `done`. */
  constructor(legs: readonly Leg[] = FLIGHT_LEGS, loop = true, runway: Runway | null = null) {
    this.runway = runway;
    this.legs = legs;
    this.loop = loop;
  }

  /** Seconds until it next leaves its stand, or null when it is not at one. */
  get untilPushback(): number | null {
    const leg = this.legs[this.leg]!;
    const stood = 'seconds' in leg && this.legs[(this.leg + 1) % this.legs.length]!.phase === 'pushback';
    return stood ? Math.max(0, leg.seconds - this.waited) : null;
  }

  /** About how many seconds until it is next parked at its stand. */
  get untilParked(): number {
    if (this.untilPushback !== null) return 0;
    let total = 0;
    for (let n = 0; n < this.legs.length; n++) {
      const at = (this.leg + n) % this.legs.length;
      const leg = this.legs[at]!;
      if (n > 0 && this.legs[(at + 1) % this.legs.length]!.phase === 'pushback') break;
      if ('seconds' in leg) {
        total += leg.seconds - (n === 0 ? this.waited : 0);
        continue;
      }
      for (let i = n === 0 ? this.segment : 0; i < leg.points.length - 1; i++) {
        const [from, to] = [leg.points[i]!, leg.points[i + 1]!];
        total += (length(from, to) - (n === 0 && i === this.segment ? this.along : 0)) / ((from[3] + to[3]) / 2);
      }
    }
    return total;
  }

  /** Jumps a one-way flight to its stand. */
  skip() {
    if (this.loop) return;
    this.runway?.release(this);
    this.leg = this.legs.length - 1;
    const last = this.legs[this.leg];
    if (!('points' in last)) return;
    this.segment = last.points.length - 2;
    this.along = length(last.points[this.segment], last.points[this.segment + 1]);
    this.yaw = 0;
  }

  /** Seconds are game seconds; `person` is where the player is on the ground. */
  update(dt: number, person?: Person): FlightState {
    const closing = person && this.was && dt > 0 ? (this.was.x - person.x) / dt : 0;
    this.was = person ? { x: person.x, z: person.z } : null;
    const leg = this.legs[this.leg];
    if (this.done) {
      this.runway?.release(this);
      const end = (leg as Extract<Leg, { points: Waypoint[] }>).points.at(-1)!;
      return this.state(leg.phase, end[0], end[1], 0, 0, true, false);
    }
    if ('seconds' in leg) {
      this.waited += dt;
      const before = this.legs[(this.leg + this.legs.length - 1) % this.legs.length];
      const at: Waypoint = 'points' in before ? before.points[before.points.length - 1] : [STANDS[1], STAND_Z, 0, 0];
      // Parked or out of sight, the field is free; lined up on the runway, it is not.
      if (leg.phase === 'away' || at[1] > TAXIWAY.maxZ) this.runway?.release(this);
      const state = this.state(leg.phase, at[0], at[1], at[2], 0, leg.phase !== 'away', false);
      if (this.waited >= leg.seconds) this.next();
      return state;
    }

    let queued = false;
    if (this.runway) {
      if (onField(leg)) queued = !this.runway.claim(this);
      else this.runway.release(this);
    }

    const a = leg.points[this.segment];
    const b = leg.points[this.segment + 1];
    const span = length(a, b);
    const t = this.along / span;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const y = a[2] + (b[2] - a[2]) * t;
    const heading = Math.atan2(b[0] - a[0], b[1] - a[1]) + (leg.reverse ? Math.PI : 0);
    const turn = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    this.yaw += turn * (1 - Math.exp(-4 * dt));

    // Nobody is cleared to land while the player is on the runway.
    if (!queued && person && leg.phase === 'landing' && this.segment === 0 && this.along === 0 && onRunway(person)) {
      this.runway?.release(this);
      queued = true;
    }

    // Waiting its turn: on the ground where it is, or still out of sight if not yet arrived.
    if (queued && this.segment === 0 && this.along === 0) {
      return { ...this.state(leg.phase, x, z, y, 0, leg.phase !== 'landing', true), queued };
    }

    let held = false;
    if (person && y < 1) {
      const way = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const dx = person.x - x;
      const dz = person.z - z;
      const ahead = dx * Math.sin(way) + dz * Math.cos(way);
      held = ahead > 0 && ahead < LOOK_AHEAD && Math.abs(dx * Math.cos(way) - dz * Math.sin(way)) < 8;
      // Nor cleared to enter the runway or take off: it stays short of it, or lined up at its end.
      const short = leg.phase === 'taxi-out' && a[0] === east && b[0] === east && z > RUNWAY.maxZ + 18;
      held ||= (short || (leg.phase === 'takeoff' && this.segment === 0 && this.along === 0)) && onRunway(person);
    }
    if (person && leg.phase === 'taxi-in' && this.letsOut(dt, leg, person, held, x, closing)) held = true;
    else if (!held) {
      this.along += (a[3] + (b[3] - a[3]) * t) * dt;
      while (this.along >= length(leg.points[this.segment], leg.points[this.segment + 1])) {
        this.along -= length(leg.points[this.segment], leg.points[this.segment + 1]);
        this.segment++;
        if (this.segment === leg.points.length - 1) {
          if (!this.loop && this.leg === this.legs.length - 1) {
            this.done = true;
            this.segment--;
            this.along = 0;
          } else this.next();
          break;
        }
      }
    }
    const pitch = Math.atan2(b[2] - a[2], span) + (leg.phase === 'landing' && y > 0.5 ? 0.16 : 0);
    return this.state(leg.phase, x, z, y, pitch, true, held);
  }

  /**
   * The link between runway and taxiway is too narrow to pass in. An aircraft that has just landed
   * waits at the edge of the runway for whoever is in it, or has come out of it and has yet to go
   * by, or is landing behind it, and backs out again if they meet inside: standing nose to nose, neither would ever move.
   */
  private letsOut(dt: number, leg: Extract<Leg, { points: Waypoint[] }>, person: Person, held: boolean, x: number, closing: number) {
    // Only a route that starts on the runway and turns off it into the link.
    if (leg.points[0]![1] !== side) return false;
    const passing = onRunway(person) && person.x > middle - 30 && person.x < x + 20;
    // Landing behind it, or running down the runway: there would be no time to turn off ahead of them.
    const coming = this.segment === 0 && closing > FAST && person.x > x && person.x - x < closing * TURN_OFF
      && Math.abs(person.z - run) < 60 && (person.y ?? 0) < 150;
    const there = inLink(person) || passing || coming;
    this.blocked = held && there ? this.blocked + dt : 0;
    if (!there) this.yielding = false;
    // Still at the edge, it has only to stay there.
    else if (this.segment === 0 || this.blocked > PATIENCE) this.yielding = true;
    if (!this.yielding) return false;
    this.along -= BACKING * dt;
    while (this.along < 0 && this.segment > 0) {
      this.segment--;
      this.along += length(leg.points[this.segment]!, leg.points[this.segment + 1]!);
    }
    this.along = Math.max(0, this.along);
    return true;
  }

  private next() {
    this.leg = (this.leg + 1) % this.legs.length;
    this.segment = 0;
    this.along = 0;
    this.waited = 0;
    this.blocked = 0;
    this.yielding = false;
    // Coming back from away it appears already lined up with the runway.
    if (this.loop && this.legs[this.leg].phase === 'landing') this.yaw = -Math.PI / 2;
  }

  private state(phase: FlightPhase, x: number, z: number, y: number, pitch: number, visible: boolean, held: boolean): FlightState {
    const atGate = phase === 'gate' && y === 0 && z > TAXIWAY.maxZ ? this.waited : null;
    return { phase, x, y, z, yaw: this.yaw, pitch, gearDown: y < 14, visible, held, done: this.done, atGate, queued: false };
  }
}
