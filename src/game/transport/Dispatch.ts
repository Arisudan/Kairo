/**
 * The airport's ground crews. Fire and ambulance turn out for an aircraft in trouble; security
 * drives to anyone on the runway side. Positions only; `AirportDressing.ts` draws them.
 */
import { CREW_BASE, CREW_STAGE, STANDS, STAND_Z } from '../../data/airportPlan.ts';
import type { FlightState } from './AirportOps.ts';

export type CrewKind = 'fire' | 'ambulance' | 'security';
export type CrewPose = { x: number; z: number; yaw: number; moving: boolean };

/** Metres a second on an emergency run. */
export const SPEED = 16;
/** Seconds the crews stay with the aircraft once it is parked. */
export const ATTEND = 14;
/** The first landing and every third after it is an emergency. */
const EVERY = 3;

type Point = [x: number, z: number];

/** A vehicle that drives from point to point. */
class Crew {
  pose: CrewPose;
  private route: Point[] = [];

  constructor(private readonly home: Point) {
    this.pose = { x: home[0], z: home[1], yaw: -Math.PI / 2, moving: false };
  }

  go(...route: Point[]) {
    this.route = route;
  }

  goHome(...via: Point[]) {
    this.route = [...via, this.home];
  }

  drive(dt: number) {
    let left = SPEED * dt;
    const from = { x: this.pose.x, z: this.pose.z };
    while (left > 0 && this.route.length) {
      const [x, z] = this.route[0]!;
      const away = Math.hypot(x - this.pose.x, z - this.pose.z);
      const step = Math.min(away, left);
      if (away > 0) {
        this.pose.x += ((x - this.pose.x) / away) * step;
        this.pose.z += ((z - this.pose.z) / away) * step;
      }
      left -= step;
      if (step === away) this.route.shift();
    }
    const dx = this.pose.x - from.x;
    const dz = this.pose.z - from.z;
    this.pose.moving = Math.hypot(dx, dz) > 1e-6;
    if (this.pose.moving) this.pose.yaw = Math.atan2(dx, dz);
  }
}

export class Dispatch {
  private readonly crews: Record<CrewKind, Crew>;
  private landings = 0;
  private last: FlightState['phase'] = 'gate';
  private attended = 0;
  private chasing = false;
  private readonly calls: string[] = [];
  /** An aircraft is in trouble, from its approach until the crews leave it. */
  emergency = false;

  constructor() {
    const [x, z] = [CREW_BASE.x, CREW_BASE.z];
    this.crews = { fire: new Crew([x, z]), ambulance: new Crew([x, z + 6]), security: new Crew([x, z + 12]) };
  }

  get poses(): Record<CrewKind, CrewPose> {
    return { fire: this.crews.fire.pose, ambulance: this.crews.ambulance.pose, security: this.crews.security.pose };
  }

  /** The next radio call not yet heard, or null. */
  announcement(): string | null {
    return this.calls.shift() ?? null;
  }

  /** `flight` is the scheduled aircraft; `intruder` is someone on the runway side. */
  update(dt: number, flight: FlightState, intruder: { x: number; z: number } | null) {
    const { fire, ambulance, security } = this.crews;
    const stand = STANDS[1]!;
    if (flight.phase === 'landing' && this.last !== 'landing' && this.landings++ % EVERY === 0) {
      this.emergency = true;
      this.attended = 0;
      // Wait clear of the taxiway until the aircraft has come by.
      fire.go([CREW_STAGE.x, CREW_STAGE.z]);
      ambulance.go([CREW_STAGE.x, CREW_STAGE.z + 6]);
      this.calls.push('Emergency: smoke warning on the arriving flight. Fire and ambulance to the apron.');
    }
    this.last = flight.phase;
    if (this.emergency && flight.atGate !== null) {
      if (this.attended === 0) {
        fire.go([stand - 20, STAND_Z - 4]);
        ambulance.go([stand - 20, STAND_Z + 4]);
      }
      this.attended += dt;
      if (this.attended >= ATTEND) {
        this.emergency = false;
        fire.goHome([stand - 20, CREW_STAGE.z]);
        ambulance.goHome([stand - 20, CREW_STAGE.z]);
        this.calls.push('Emergency over. Crews returning to the station.');
      }
    }
    if (intruder) {
      this.chasing = true;
      // Pull up beside them, not over them.
      const dx = security.pose.x - intruder.x;
      const dz = security.pose.z - intruder.z;
      const away = Math.hypot(dx, dz) || 1;
      security.go([intruder.x + (dx / away) * 4, intruder.z + (dz / away) * 4]);
    } else if (this.chasing) {
      this.chasing = false;
      security.goHome();
    }
    for (const crew of Object.values(this.crews)) crew.drive(dt);
  }
}
