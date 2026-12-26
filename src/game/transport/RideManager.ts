/**
 * One ride at a time: idle -> boarding -> riding -> arriving -> idle.
 * Only the ferry uses it so far; the other transports are meant to share it.
 */
export type Point = { x: number; y: number; z: number };

export type RideRoute = {
  from: Point;
  to: Point;
  /** The vehicle's path, from its berth at `from` to its berth at `to`. */
  path: [number, number][];
  /** The way aboard from the pier to the seat, relative to the vehicle; `x` is mirrored to face the pier. */
  boarding: Point[];
  /** Where the passenger sits, relative to the vehicle. */
  seat: Point;
  speed: number;
};

export type RidePhase = 'idle' | 'boarding' | 'riding' | 'arriving';

/** The gangway in use: which side of the vehicle, and how far down it is (0 folded, 1 on the pier). */
export type Gangway = { side: -1 | 1; down: number };

export type RideState = {
  phase: RidePhase;
  vehicle: { x: number; z: number; yaw: number };
  player: Point & { yaw: number };
  seated: boolean;
  gangway: Gangway;
  /** True on the one update where the passenger steps off. */
  finished: boolean;
};

const WALK_MPS = 4;
const MIN_STEP_SEC = 1.2;
const MAX_STEP_SEC = 5;
/** The vehicle waits this long for its gangway to fold before it moves off. */
const GANGWAY_SEC = 1.2;
const EASE_M = 20;

export class RideManager {
  private route: RideRoute | null = null;
  private phase: RidePhase = 'idle';
  private time = 0;
  private travelled = 0;
  private length = 0;

  get active() {
    return this.phase !== 'idle';
  }

  /** Where to put the passenger if the game is saved mid-ride. */
  get departure(): Point | null {
    return this.route?.from ?? null;
  }

  start(route: RideRoute): boolean {
    if (this.active) return false;
    this.route = route;
    this.phase = 'boarding';
    this.time = 0;
    this.travelled = 0;
    this.length = route.path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - route.path[i][0], z - route.path[i][1]), 0);
    return true;
  }

  /** Jumps to the far berth; the passenger still steps off as usual. */
  skip() {
    if (this.phase !== 'boarding' && this.phase !== 'riding') return;
    this.travelled = this.length;
    this.phase = 'arriving';
    this.time = 0;
  }

  cancel() {
    this.route = null;
    this.phase = 'idle';
  }

  update(dt: number): RideState | null {
    const route = this.route;
    if (!route) return null;
    this.time += dt;
    if (this.phase === 'riding' && this.time > GANGWAY_SEC) {
      const left = this.length - this.travelled;
      const ease = Math.min(1, 0.15 + Math.min(this.travelled, left) / EASE_M);
      this.travelled = Math.min(this.length, this.travelled + route.speed * ease * dt);
      if (this.travelled >= this.length) {
        this.phase = 'arriving';
        this.time = 0;
      }
    }

    const vehicle = pointOnPath(route.path, this.travelled);
    const seat = onVehicle(vehicle, route.seat);
    let player = { ...seat, yaw: vehicle.yaw };
    let seated = true;
    let finished = false;
    const gangway = berth(route, this.phase !== 'arriving').gangway;
    if (this.phase === 'riding') gangway.down = Math.max(0, 1 - this.time / GANGWAY_SEC);
    if (this.phase === 'arriving') gangway.down = Math.min(1, this.time / GANGWAY_SEC);

    if (this.phase === 'boarding' || this.phase === 'arriving') {
      const boarding = this.phase === 'boarding';
      const aboard = route.boarding.map((p) => onVehicle(vehicle, { ...p, x: gangway.side * p.x }));
      const walk = boarding ? [route.from, ...aboard, seat] : [seat, ...aboard.reverse(), route.to];
      const spans = walk.slice(1).map((p, i) => distance(walk[i], p));
      const total = spans.reduce((sum, d) => sum + d, 0);
      const k = Math.min(1, this.time / Math.min(MAX_STEP_SEC, Math.max(MIN_STEP_SEC, total / WALK_MPS)));
      let along = k * total;
      let i = 0;
      while (i < spans.length - 1 && along > spans[i]) along -= spans[i++];
      const [a, b] = [walk[i], walk[i + 1]];
      const part = Math.min(1, along / spans[i]);
      player = {
        x: a.x + (b.x - a.x) * part,
        y: a.y + (b.y - a.y) * part,
        z: a.z + (b.z - a.z) * part,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
      seated = false;
      if (k === 1 && boarding) {
        this.phase = 'riding';
        this.time = 0;
        player.yaw = vehicle.yaw;
        seated = true;
      } else if (k === 1) {
        finished = true;
        this.cancel();
      }
    }
    return { phase: this.phase, vehicle, player, seated, gangway, finished };
  }
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

/** The vehicle at one end of its route, with its gangway down on the side facing the pier. */
export function berth(route: RideRoute, departing: boolean): { vehicle: RideState['vehicle']; gangway: Gangway } {
  const vehicle = pointOnPath(route.path, departing ? 0 : Infinity);
  const dock = departing ? route.from : route.to;
  const localX = (dock.x - vehicle.x) * Math.cos(vehicle.yaw) - (dock.z - vehicle.z) * Math.sin(vehicle.yaw);
  return { vehicle, gangway: { side: localX < 0 ? -1 : 1, down: 1 } };
}

/** A point given relative to the vehicle, in world coordinates. */
export function onVehicle(vehicle: { x: number; z: number; yaw: number }, local: Point): Point {
  const sin = Math.sin(vehicle.yaw);
  const cos = Math.cos(vehicle.yaw);
  return { x: vehicle.x + local.x * cos + local.z * sin, y: local.y, z: vehicle.z - local.x * sin + local.z * cos };
}

/** How long a whole ride takes, boarding and stepping off included. */
export function rideSeconds(route: RideRoute): number {
  const rides = new RideManager();
  rides.start(route);
  const step = 1 / 30;
  let seconds = step;
  while (!rides.update(step)!.finished) seconds += step;
  return seconds;
}

function pointOnPath(path: [number, number][], distance: number) {
  let left = distance;
  for (let i = 1; ; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const span = Math.hypot(bx - ax, bz - az);
    if (left <= span || i === path.length - 1) {
      const k = Math.min(1, left / span);
      return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, yaw: Math.atan2(bx - ax, bz - az) };
    }
    left -= span;
  }
}
