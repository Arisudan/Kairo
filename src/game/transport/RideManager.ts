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
  /** The doorway the passenger walks through, relative to the vehicle; `x` is mirrored to face the pier. */
  door: Point;
  /** Where the passenger sits, relative to the vehicle. */
  seat: Point;
  speed: number;
};

export type RidePhase = 'idle' | 'boarding' | 'riding' | 'arriving';

export type RideState = {
  phase: RidePhase;
  vehicle: { x: number; z: number; yaw: number };
  player: Point & { yaw: number };
  seated: boolean;
  /** True on the one update where the passenger steps off. */
  finished: boolean;
};

const WALK_MPS = 4;
const MIN_STEP_SEC = 1.2;
const MAX_STEP_SEC = 3;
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
    if (this.phase === 'riding') {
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

    if (this.phase === 'boarding' || this.phase === 'arriving') {
      const boarding = this.phase === 'boarding';
      // Whichever doorway faces the pier.
      const dock = boarding ? route.from : route.to;
      const localX = (dock.x - vehicle.x) * Math.cos(vehicle.yaw) - (dock.z - vehicle.z) * Math.sin(vehicle.yaw);
      const door = onVehicle(vehicle, { ...route.door, x: Math.sign(localX || 1) * route.door.x });
      const walk = boarding ? [route.from, door, seat] : [seat, door, route.to];
      const first = distance(walk[0], walk[1]);
      const total = first + distance(walk[1], walk[2]);
      const k = Math.min(1, this.time / Math.min(MAX_STEP_SEC, Math.max(MIN_STEP_SEC, total / WALK_MPS)));
      const along = k * total;
      const [a, b, part] = along <= first ? [walk[0], walk[1], along / first] : [walk[1], walk[2], (along - first) / (total - first)];
      player = {
        x: a.x + (b.x - a.x) * part,
        y: a.y + (b.y - a.y) * part,
        z: a.z + (b.z - a.z) * part,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
      seated = false;
      if (k === 1 && boarding) {
        this.phase = 'riding';
        player.yaw = vehicle.yaw;
        seated = true;
      } else if (k === 1) {
        finished = true;
        this.cancel();
      }
    }
    return { phase: this.phase, vehicle, player, seated, finished };
  }
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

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
