/**
 * The player on the metro: up in the lift, through the doors, walking about or sitting in the
 * train as it runs, and into the driver's seat. Pure: `Metro.ts` turns it into prompts and sound.
 */
import { FLOOR, LIFT, PLATFORM, STATIONS, type StationPlan } from '../../../data/metroPlan.ts';
import type { RailSim, Train } from '../RailSim.ts';
import { CAB_DOOR, byDoor, dockedAt, legOf, SEATS, seatPose, stepInside, toPlatform, toTrain, type Place } from './consist.ts';
import { besideDoor, doorAt, onWalkway, stationHere, walkwayStep, type Spot } from './walkways.ts';

const LIFT_SECONDS = 7;
export type Lift = { at: number; to: 0 | 1; rider: boolean };
export type Carried = Spot & { yaw: number; speed: number; seated: boolean };

export class MetroRide {
  /** The train the player is in, and where in it. */
  train: Train | null = null;
  at: Place = { u: 0, v: 0 };
  seat: number | null = null;
  driving = false;
  /** Way the player faces, in the world. */
  yaw = 0;
  /** How far the carriage turned under the player in the last step, for the camera to follow. */
  turned = 0;
  readonly lifts: Lift[] = STATIONS.map(() => ({ at: 0, to: 0, rider: false }));
  /** The station last left or stood in, for a game closed on the way. */
  from: StationPlan = STATIONS[0];
  private leg = 0;
  private bearing = 0;

  constructor(private readonly sim: RailSim, private readonly trains: readonly Train[]) {}

  get aboard() {
    return this.train !== null;
  }

  get lifting() {
    return this.lifts.some((l) => l.rider);
  }

  /** One step on a platform or stairs, or through an open door. Null leaves it to the ground. */
  step(p: Spot, dx: number, dz: number, dt: number): Spot | null {
    const here = stationHere(p);
    if (here && p.y > PLATFORM.top - 0.3) {
      const { station, u, v } = here;
      const out = dz * station.side;
      const edge = Math.abs(v) >= PLATFORM.halfWidth - 0.62 && Math.sign(v) === station.side;
      if (edge && out > 0 && doorAt(u) !== null && this.waiting(station)) {
        this.board(this.waiting(station)!, station, u);
        return { ...p };
      }
    }
    return walkwayStep(p, dx, dz, dt);
  }

  /** The train standing open at a station. */
  waiting(station: StationPlan): Train | null {
    return this.trains.find((t) => dockedAt(t) === station) ?? null;
  }

  board(train: Train, station: StationPlan, u: number) {
    const inside = toTrain(station, u, station.side * PLATFORM.halfWidth);
    this.train = train;
    this.at = { u: inside.u, v: -1.05 };
    this.seat = null;
    this.from = station;
    this.leg = legOf(train);
    this.bearing = seatPose(train, this.at).yaw;
    this.yaw = this.bearing - Math.PI / 2;
  }

  /** Puts the player on the platform by the nearest door; only where the train stands open. */
  leave(): Spot | null {
    const station = this.train && dockedAt(this.train);
    if (!station) return null;
    const on = toPlatform(station, this.at);
    const door = doorAt(on.u, 6) ?? on.u;
    this.forget();
    return besideDoor(station, door);
  }

  forget() {
    this.train = null;
    this.seat = null;
    this.driving = false;
    for (const lift of this.lifts) lift.rider = false;
  }

  /** Whether the player is close enough to the front to take the desk. */
  get atCab() {
    return this.train !== null && this.at.u > CAB_DOOR - 1.4;
  }

  freeSeat(taken: ReadonlySet<number>): number | null {
    let best: number | null = null;
    let far = 1.3;
    SEATS.forEach((s, i) => {
      const d = Math.hypot(s.u - this.at.u, s.v - this.at.v);
      if (s.sit && !taken.has(i) && d < far) [best, far] = [i, d];
    });
    return best;
  }

  sit(seat: number) {
    this.seat = seat;
    this.at = { u: SEATS[seat]!.u, v: SEATS[seat]!.v };
  }

  stand() {
    if (this.seat === null) return;
    this.seat = null;
    this.at = { u: this.at.u, v: Math.sign(this.at.v) * 0.55 };
  }

  /**
   * Carries the player for `dt`; `wx`, `wz` is the way they are walking, in metres a second. Returns
   * where they are, or a platform place in `off` once they have walked out of a door.
   */
  carry(dt: number, wx: number, wz: number): { on: Carried } | { off: Spot } {
    const train = this.train!;
    // The train turned back: what was ahead is now behind.
    if (legOf(train) !== this.leg) {
      this.leg = legOf(train);
      this.at = { u: -this.at.u, v: -this.at.v };
      if (this.seat !== null) this.seat = this.mirrored(this.seat);
      this.bearing += Math.PI;
    }
    const docked = dockedAt(train);
    if (docked) this.from = docked;
    let pose = seatPose(train, this.at);
    this.turned = Math.atan2(Math.sin(pose.yaw - this.bearing), Math.cos(pose.yaw - this.bearing));
    this.bearing = pose.yaw;
    this.yaw += this.turned;
    let speed = Math.hypot(wx, wz);
    if (this.driving) {
      speed = 0;
      this.yaw = pose.yaw;
    } else if (speed > 0.05) {
      this.stand();
      const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
      const du = (wx * sin + wz * cos) * dt;
      const dv = (-wx * cos + wz * sin) * dt;
      const before = this.at;
      this.at = stepInside(this.at, du, dv, docked !== null);
      if (this.at === before) speed = 0;
      this.yaw = Math.atan2(wx, wz);
      if (docked && this.at.v < -1.35 && byDoor(this.at.u) !== null) return { off: this.leave()! };
      // Shut out of the doorway as the doors close.
      pose = seatPose(train, this.at);
    }
    if (!docked && this.at.v < -1.1 && this.seat === null) {
      this.at = { u: this.at.u, v: -1.05 };
      pose = seatPose(train, this.at);
    }
    const seated = this.seat !== null || this.driving;
    if (this.seat !== null) this.yaw = pose.yaw + (this.at.v < 0 ? -1 : 1) * (Math.PI / 2);
    return { on: { x: pose.x, y: pose.y, z: pose.z, yaw: this.yaw, speed, seated } };
  }

  /** The seat that is in the same place once the train heads the other way. */
  private mirrored(seat: number) {
    const s = SEATS[seat]!;
    return SEATS.findIndex((o) => o.sit === s.sit && Math.abs(o.u + s.u) < 0.02 && Math.abs(o.v + s.v) < 0.02);
  }

  /** The lift whose doors the player is at, and which floor. */
  liftAt(p: Spot): { index: number; floor: 0 | 1 } | null {
    const here = stationHere(p);
    if (!here || this.aboard) return null;
    const floor = p.y > PLATFORM.top - 0.5 ? 1 : p.y < 1 ? 0 : null;
    if (floor === null || Math.hypot(here.u - (LIFT.u1 + 1), here.v) > 1.7) return null;
    return { index: STATIONS.indexOf(here.station), floor };
  }

  /** Presses the button: `true` once inside, on the way to the other floor. */
  press(index: number, floor: 0 | 1): boolean {
    const lift = this.lifts[index]!;
    if (lift.at !== lift.to) return false;
    if (lift.at !== floor) {
      lift.to = floor;
      return false;
    }
    lift.to = floor ? 0 : 1;
    lift.rider = true;
    return true;
  }

  liftHeight(index: number) {
    const t = this.lifts[index]!.at;
    return FLOOR + (PLATFORM.top - FLOOR) * t * t * (3 - 2 * t);
  }

  /** Moves the lifts; returns the rider's place, and `done` as they step out. */
  updateLifts(dt: number): { spot: Spot; done: boolean } | null {
    let rider: { spot: Spot; done: boolean } | null = null;
    this.lifts.forEach((lift, i) => {
      const way = Math.sign(lift.to - lift.at);
      lift.at = way > 0 ? Math.min(1, lift.at + dt / LIFT_SECONDS) : way < 0 ? Math.max(0, lift.at - dt / LIFT_SECONDS) : lift.at;
      if (!lift.rider) return;
      const station = STATIONS[i]!;
      const done = lift.at === lift.to;
      if (done) lift.rider = false;
      this.from = station;
      rider = {
        done,
        spot: { x: station.x + (done ? LIFT.u1 + 0.9 : (LIFT.u0 + LIFT.u1) / 2), y: done ? (lift.at ? PLATFORM.top : FLOOR) : this.liftHeight(i), z: station.z },
      };
    });
    return rider;
  }

  /** Off the ground, where nothing below is within reach. */
  upstairs(p: Spot) {
    return onWalkway(p) && p.y > 1;
  }

  /** How far behind the player the view may stand: short in a car, and never off the platform into a train. */
  boom(p: Spot, yaw: number): number | null {
    if (this.train) return 1.5;
    if (!this.upstairs(p)) return null;
    const { v } = stationHere(p)!;
    const across = Math.cos(yaw);
    const room = PLATFORM.halfWidth + 0.1 - v * Math.sign(across);
    return Math.max(1.4, Math.min(7, room / Math.max(0.05, Math.abs(across))));
  }

  /** The power switch: at the far end of each platform. */
  switchAt(p: Spot): boolean {
    const here = stationHere(p);
    return here !== null && p.y > PLATFORM.top - 0.5 && Math.hypot(here.u - SWITCH.u, here.v) < 1.6;
  }

  get live() {
    return this.sim.live;
  }
}

/** Where the traction power panel stands on each platform. */
export const SWITCH = { u: 30.2 };
