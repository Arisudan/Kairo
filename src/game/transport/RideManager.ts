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
  /** Where the passenger stands on deck, relative to the vehicle. */
  deck: Point;
  speed: number;
};

export type RidePhase = 'idle' | 'boarding' | 'riding' | 'arriving';

export type RideState = {
  phase: RidePhase;
  vehicle: { x: number; z: number; yaw: number };
  player: Point & { yaw: number };
  /** True on the one update where the passenger steps off. */
  finished: boolean;
};

const STEP_SEC = 1.2;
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
    const sin = Math.sin(vehicle.yaw);
    const cos = Math.cos(vehicle.yaw);
    const { deck } = route;
    const onDeck = { x: vehicle.x + deck.x * cos + deck.z * sin, y: deck.y, z: vehicle.z - deck.x * sin + deck.z * cos };
    let player = { ...onDeck, yaw: vehicle.yaw };
    let finished = false;

    if (this.phase === 'boarding' || this.phase === 'arriving') {
      const [a, b] = this.phase === 'boarding' ? [route.from, onDeck] : [onDeck, route.to];
      const k = Math.min(1, this.time / STEP_SEC);
      player = {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        z: a.z + (b.z - a.z) * k,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
      if (k === 1 && this.phase === 'boarding') this.phase = 'riding';
      else if (k === 1) {
        finished = true;
        this.cancel();
      }
    }
    return { phase: this.phase, vehicle, player, finished };
  }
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
