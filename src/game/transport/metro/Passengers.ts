/**
 * The metro's passengers: in from the street, through a gate, up to a door, aboard to a seat, off
 * at the other end and away. A fixed number of people, each always somewhere. Pure and seeded.
 */
import { FLOOR, GATES_U, PLATFORM, RISE, STATIONS } from '../../../data/metroPlan.ts';
import type { Train } from '../RailSim.ts';
import { dockedAt, legOf, SEATS, seatPose, toPlatform, toTrain, type Place } from './consist.ts';
import { DOOR_US } from './walkways.ts';

export const PEOPLE = 28;
const TOP = PLATFORM.top;
type Way = { u: number; v: number; y: number };

export type Passenger = {
  id: number;
  phase: 'away' | 'arriving' | 'waiting' | 'boarding' | 'riding' | 'alighting' | 'leaving';
  /** The station they are at, or have come from while aboard. */
  station: 0 | 1;
  /** Place in the station, or in the train while aboard. */
  u: number;
  v: number;
  y: number;
  yaw: number;
  way: Way[];
  train: Train | null;
  seat: number;
  door: number;
  timer: number;
  pace: number;
  moving: boolean;
};

/** Seconds after the doors open that those inside have to get off first. */
const LET_OFF = 3.5;

export class Passengers {
  readonly people: Passenger[];
  private seed: number;
  private readonly legs = new Map<Train, number>();

  constructor(private readonly trains: readonly Train[], seed = 11) {
    this.seed = seed;
    this.people = Array.from({ length: PEOPLE }, (_, id): Passenger => ({
      id, phase: 'away', station: (id % 2) as 0 | 1, u: 0, v: 0, y: FLOOR, yaw: 0, way: [], train: null, seat: -1, door: 0,
      timer: id * 1.7, pace: 1.2 + (id % 5) * 0.09, moving: false,
    }));
    for (const t of trains) this.legs.set(t, legOf(t));
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Seats spoken for in a train. */
  taken(train: Train): Set<number> {
    return new Set(this.people.filter((p) => p.train === train && p.seat >= 0).map((p) => p.seat));
  }

  private inbound(p: Passenger) {
    const side = STATIONS[p.station].side;
    const gate = [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8][Math.floor(this.random() * 7)]!;
    p.door = DOOR_US[Math.floor(this.random() * DOOR_US.length)]!;
    const lane = this.random() < 0.7 ? 0.32 : -1.1;
    const line = side * (2.75 + this.random() * 0.4);
    const stand = side * (PLATFORM.halfWidth - 1.1 - this.random() * 0.7);
    const beside = p.door + (this.random() < 0.5 ? -1 : 1) * (0.95 + this.random() * 0.35);
    p.u = -38;
    p.v = (this.random() - 0.5) * 4;
    p.y = FLOOR;
    p.way = [
      { u: -30, v: gate * 0.6, y: FLOOR }, { u: GATES_U - 1.4, v: gate, y: FLOOR }, { u: GATES_U + 1.4, v: gate, y: FLOOR },
      { u: RISE.foot - 1.2, v: lane, y: FLOOR }, { u: RISE.foot, v: lane, y: FLOOR }, { u: RISE.top, v: lane, y: TOP },
      { u: RISE.top + 1.3, v: lane, y: TOP }, { u: RISE.top + 1.6, v: line, y: TOP },
      { u: beside, v: line, y: TOP }, { u: beside, v: stand, y: TOP },
    ];
  }

  private outbound(p: Passenger) {
    const side = STATIONS[p.station].side;
    const gate = [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8][Math.floor(this.random() * 7)]!;
    const line = side * (2.7 + this.random() * 0.3);
    p.way = [
      { u: p.u, v: line, y: TOP }, { u: RISE.top + 1.7, v: line, y: TOP }, { u: RISE.top + 1, v: 1.42, y: TOP }, { u: RISE.top, v: 1.42, y: TOP },
      { u: RISE.foot, v: 1.42, y: FLOOR }, { u: RISE.foot - 1.3, v: 1.42, y: FLOOR },
      { u: GATES_U + 1.4, v: gate, y: FLOOR }, { u: GATES_U - 1.4, v: gate, y: FLOOR }, { u: -30, v: gate * 0.6, y: FLOOR }, { u: -38, v: (this.random() - 0.5) * 4, y: FLOOR },
    ];
  }

  /** Walks towards the next place on the way; true once there are none left. */
  private walk(p: Passenger, dt: number, pace = p.pace): boolean {
    let left = pace * dt;
    while (p.way.length && left > 0) {
      const to = p.way[0]!;
      const [du, dv] = [to.u - p.u, to.v - p.v];
      const d = Math.hypot(du, dv);
      if (d <= left) {
        [p.u, p.v, p.y] = [to.u, to.v, to.y];
        left -= d;
        p.way.shift();
        continue;
      }
      const t = left / d;
      p.u += du * t;
      p.v += dv * t;
      p.y += (to.y - p.y) * t;
      p.yaw = Math.atan2(du, dv);
      left = 0;
    }
    p.moving = p.way.length > 0;
    return !p.way.length;
  }

  /** `block` is the player's place on a platform, whom people wait behind. */
  step(dt: number, block: { x: number; y: number; z: number } | null = null) {
    for (const t of this.trains) {
      if (this.legs.get(t) === legOf(t)) continue;
      // Turned back: the same places, seen the other way round.
      this.legs.set(t, legOf(t));
      for (const p of this.people) if (p.train === t) {
        [p.u, p.v] = [-p.u, -p.v];
        p.way = p.way.map((w) => ({ ...w, u: -w.u, v: -w.v }));
        p.yaw += Math.PI;
        const s = SEATS[p.seat];
        if (s) p.seat = SEATS.findIndex((o) => Math.abs(o.u + s.u) < 0.02 && Math.abs(o.v + s.v) < 0.25 && o.sit === s.sit);
      }
    }
    for (const p of this.people) {
      p.moving = false;
      p.timer -= dt;
      const at = STATIONS[p.station];
      if (block && (p.phase === 'arriving' || p.phase === 'leaving') && p.way.length) {
        const [x, z] = [at.x + p.u + Math.sin(p.yaw) * 0.6, at.z + p.v + Math.cos(p.yaw) * 0.6];
        if (Math.hypot(block.x - x, block.z - z) < 0.55 && Math.abs(block.y - p.y) < 1 && p.timer < 4) continue;
      }
      switch (p.phase) {
        case 'away':
          if (p.timer <= 0) {
            this.inbound(p);
            p.phase = 'arriving';
          }
          break;
        case 'arriving':
          if (this.walk(p, dt)) p.phase = 'waiting';
          break;
        case 'waiting': {
          p.yaw = at.side > 0 ? 0 : Math.PI;
          const train = this.trains.find((t) => dockedAt(t) === at);
          // Those inside get off first, and there must be time to step in.
          if (!train || train.timer < LET_OFF + (p.id % 4) * 0.5 || train.plan.stops[train.stop]!.dwell - train.timer < 4) break;
          const taken = this.taken(train);
          const door = toTrain(at, p.door, 0).u;
          const free = SEATS.map((s, i) => ({ i, far: Math.abs(s.u - door) + (s.sit ? 0 : 4) })).filter(({ i }) => !taken.has(i)).sort((a, b) => a.far - b.far);
          if (!free.length) break;
          p.seat = free[Math.min(free.length - 1, p.id % 3)]!.i;
          p.train = train;
          p.phase = 'boarding';
          p.way = [{ u: p.door, v: at.side * (PLATFORM.halfWidth - 0.7), y: TOP }];
          break;
        }
        case 'boarding': {
          const train = p.train!;
          const open = dockedAt(train) === at;
          if (p.y >= 0) {
            // Still on the platform.
            if (!open) {
              p.train = null;
              p.seat = -1;
              p.phase = 'arriving';
              p.way = [{ u: p.door + 1.1, v: at.side * (PLATFORM.halfWidth - 1.3), y: TOP }];
              break;
            }
            if (this.walk(p, dt)) {
              const seat = SEATS[p.seat]!;
              Object.assign(p, toTrain(at, p.u, p.v), { y: -1 });
              p.way = [{ u: p.u, v: -0.2, y: -1 }, { u: seat.u, v: 0.2 * Math.sign(seat.v), y: -1 }, { u: seat.u, v: seat.v, y: -1 }];
            }
          } else if (this.walk(p, dt)) {
            p.phase = 'riding';
            this.settle(p);
          }
          break;
        }
        case 'riding': {
          const stop = dockedAt(p.train!);
          if (!stop || stop === at) break;
          p.station = STATIONS.indexOf(stop) as 0 | 1;
          const out = DOOR_US.map((d) => toTrain(stop, d, 0).u).reduce((a, b) => (Math.abs(b - p.u) < Math.abs(a - p.u) ? b : a));
          p.phase = 'alighting';
          p.way = [{ u: p.u, v: 0.1, y: -1 }, { u: out, v: 0.1, y: -1 }, { u: out, v: -2, y: -1 }];
          break;
        }
        case 'alighting': {
          const train = p.train!;
          // Caught by the doors: stay aboard and get off next time round.
          if (dockedAt(train) !== STATIONS[p.station] && p.v > -1.3) {
            p.station = p.station ? 0 : 1;
            p.phase = 'riding';
            this.settle(p);
            break;
          }
          if (this.walk(p, dt, p.pace * 1.1)) {
            Object.assign(p, toPlatform(STATIONS[p.station], p), { y: TOP });
            p.train = null;
            p.seat = -1;
            p.phase = 'leaving';
            this.outbound(p);
          }
          break;
        }
        case 'leaving':
          if (this.walk(p, dt)) {
            p.phase = 'away';
            p.station = this.random() < 0.5 ? 0 : 1;
            p.timer = 4 + this.random() * 22;
          }
      }
    }
  }

  private settle(p: Passenger) {
    const seat = SEATS[p.seat]!;
    [p.u, p.v] = [seat.u, seat.v];
    p.way = [];
    p.moving = false;
    // Seated across the car, or looking out of the window opposite.
    p.yaw = seat.v < 0 ? 0 : Math.PI;
  }

  /** Where a person is in the world, or null while they are away from the metro. */
  place(p: Passenger): { x: number; y: number; z: number; yaw: number; sitting: boolean } | null {
    if (p.phase === 'away') return null;
    if (p.train && p.y < 0) {
      const at = seatPose(p.train, p as Place);
      return { x: at.x, y: at.y, z: at.z, yaw: at.yaw + TURN(p.yaw), sitting: p.phase === 'riding' && SEATS[p.seat]!.sit };
    }
    const station = STATIONS[p.station];
    // `yaw` is kept as from +v towards +u, which on the platform is from south towards east.
    return { x: station.x + p.u, y: p.y, z: station.z + p.v, yaw: p.yaw, sitting: false };
  }
}

/** A heading measured from the train's right towards its front, as one from its front. */
const TURN = (yaw: number) => yaw - Math.PI / 2;
