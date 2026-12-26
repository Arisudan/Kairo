/**
 * The scheduled aircraft's round: at the gate, pushed back, taxiing out, taking off,
 * away, landing and taxiing in. Positions only; `Airfield.ts` draws it.
 */
import { CONNECTORS, RUNWAY, STANDS, STAND_Z, TAXIWAY } from '../../data/airportPlan.ts';

export type FlightPhase = 'gate' | 'pushback' | 'taxi-out' | 'takeoff' | 'away' | 'landing' | 'taxi-in';

/** `y` is height above the ground; `speed` is in metres a second. */
type Waypoint = [x: number, z: number, y: number, speed: number];

type Leg = { phase: FlightPhase; seconds: number } | { phase: FlightPhase; points: Waypoint[]; reverse?: boolean };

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
};

const gate = STANDS[1];
const taxi = (TAXIWAY.minZ + TAXIWAY.maxZ) / 2;
const run = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
const [west, , east] = CONNECTORS.map((c) => (c.minX + c.maxX) / 2);

export const FLIGHT_LEGS: readonly Leg[] = [
  { phase: 'gate', seconds: 40 },
  {
    phase: 'pushback',
    reverse: true,
    points: [[gate, STAND_Z, 0, 1.5], [gate, taxi + 15, 0, 3], [gate - 5, taxi + 5, 0, 3], [gate - 17, taxi, 0, 1.5]],
  },
  {
    phase: 'taxi-out',
    points: [[gate - 17, taxi, 0, 2], [gate + 10, taxi, 0, 10], [east - 14, taxi, 0, 8], [east - 4, taxi - 5, 0, 5],
      [east, taxi - 14, 0, 6], [east, run + 12, 0, 6], [east - 5, run + 3, 0, 4], [east - 15, run, 0, 2]],
  },
  { phase: 'gate', seconds: 4 },
  {
    phase: 'takeoff',
    points: [[east - 15, run, 0, 2], [east - 90, run, 0, 35], [-60, run, 0, 55], [-220, run, 9, 62],
      [-400, run, 38, 65], [-580, run, 75, 68]],
  },
  { phase: 'away', seconds: 20 },
  {
    phase: 'landing',
    points: [[580, run, 62, 60], [360, run, 28, 55], [220, run, 6, 48], [175, run, 0, 45], [20, run, 0, 26],
      [-150, run, 0, 12], [west + 18, run, 0, 6]],
  },
  {
    phase: 'taxi-in',
    points: [[west + 18, run, 0, 5], [west + 5, run + 3, 0, 4], [west, run + 13, 0, 5], [west, taxi - 12, 0, 7],
      [west + 6, taxi - 4, 0, 5], [west + 18, taxi, 0, 10], [gate - 18, taxi, 0, 7], [gate - 5, taxi + 5, 0, 4],
      [gate, taxi + 15, 0, 4], [gate, STAND_Z, 0, 0.8]],
  },
];

const length = (a: Waypoint, b: Waypoint) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** An aircraft on the ground stops short of anyone this far ahead of its middle. */
const LOOK_AHEAD = 30;

export class AirportOps {
  private leg = 0;
  private segment = 0;
  private along = 0;
  private waited = 0;
  private yaw = 0;

  /** Seconds are game seconds; `person` is where the player is on the ground. */
  update(dt: number, person?: { x: number; z: number }): FlightState {
    const leg = FLIGHT_LEGS[this.leg];
    if ('seconds' in leg) {
      this.waited += dt;
      const before = FLIGHT_LEGS[(this.leg + FLIGHT_LEGS.length - 1) % FLIGHT_LEGS.length];
      const at: Waypoint = 'points' in before ? before.points[before.points.length - 1] : [gate, STAND_Z, 0, 0];
      const state = this.state(leg.phase, at[0], at[1], at[2], 0, leg.phase !== 'away', false);
      if (this.waited >= leg.seconds) this.next();
      return state;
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

    let held = false;
    if (person && y < 1) {
      const way = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const dx = person.x - x;
      const dz = person.z - z;
      const ahead = dx * Math.sin(way) + dz * Math.cos(way);
      held = ahead > 0 && ahead < LOOK_AHEAD && Math.abs(dx * Math.cos(way) - dz * Math.sin(way)) < 8;
    }
    if (!held) {
      this.along += (a[3] + (b[3] - a[3]) * t) * dt;
      while (this.along >= length(leg.points[this.segment], leg.points[this.segment + 1])) {
        this.along -= length(leg.points[this.segment], leg.points[this.segment + 1]);
        this.segment++;
        if (this.segment === leg.points.length - 1) {
          this.next();
          break;
        }
      }
    }
    const pitch = Math.atan2(b[2] - a[2], span) + (leg.phase === 'landing' && y > 0.5 ? 0.16 : 0);
    return this.state(leg.phase, x, z, y, pitch, true, held);
  }

  private next() {
    this.leg = (this.leg + 1) % FLIGHT_LEGS.length;
    this.segment = 0;
    this.along = 0;
    this.waited = 0;
    // Coming back from away it appears already lined up with the runway.
    if (FLIGHT_LEGS[this.leg].phase === 'landing') this.yaw = -Math.PI / 2;
  }

  private state(phase: FlightPhase, x: number, z: number, y: number, pitch: number, visible: boolean, held: boolean): FlightState {
    return { phase, x, y, z, yaw: this.yaw, pitch, gearDown: y < 14, visible, held };
  }
}
