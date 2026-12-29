/** The flights passengers are taken on: the airliners' legs, and a helicopter's way across the bay. */
import { ISLAND_PAD } from '../../../data/airportFleet.ts';
import { CONNECTORS, ISLAND_STAND, RUNWAY, TAXIWAY } from '../../../data/airportPlan.ts';
import type { Leg } from '../../transport/AirportOps.ts';
import { clamp, ease, type Attitude } from './pilot.ts';

const taxi = (TAXIWAY.minZ + TAXIWAY.maxZ) / 2;
const run = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
const [, middle, east] = CONNECTORS.map((c) => (c.minX + c.maxX) / 2) as [number, number, number];

/** Back from a stand and round to the east end of the runway. */
const out = (x: number, z: number): Leg[] => {
  const before = east - 40 > x + 40 ? [[x + 20, taxi, 0, 14], [east - 40, taxi, 0, 18]] : [[x + 20, taxi, 0, 12]];
  return [
    { phase: 'pushback', reverse: true, points: [[x, z, 0, 1.2], [x, taxi + 18, 0, 5], [x - 5, taxi + 6, 0, 3.5], [x - 20, taxi, 0, 1.5]] },
    { phase: 'taxi-out', points: [[x - 20, taxi, 0, 2], ...before, [east - 4, taxi - 5, 0, 5], [east, taxi - 14, 0, 6], [east, run + 12, 0, 6], [east - 5, run + 3, 0, 4], [east - 15, run, 0, 2]] as [number, number, number, number][] },
  ];
};
const home = (x: number, z: number): Leg[] => [
  { phase: 'landing', points: [[1150, run, 84, 66], [780, run, 28, 58], [640, run, 6, 50], [560, run, 0, 46], [200, run, 0, 28], [middle + 18, run, 0, 6]] },
  {
    phase: 'taxi-in',
    points: [[middle + 18, run, 0, 5], [middle + 5, run + 3, 0, 4], [middle, run + 13, 0, 7], [middle, taxi - 12, 0, 8], [middle + 6, taxi - 4, 0, 6],
      ...(x - 40 > middle + 40 ? [[middle + 30, taxi, 0, 17]] : []), [x - 24, taxi, 0, 9], [x - 5, taxi + 5, 0, 5], [x, taxi + 18, 0, 5], [x, z, 0, 0.8]] as [number, number, number, number][],
  },
];

/** Out over the bay, round the city and back to the same stand. */
export const tourLegs = (x: number, z: number): Leg[] => [
  ...out(x, z),
  {
    phase: 'takeoff',
    points: [[east - 15, run, 0, 2], [east - 90, run, 0, 34], [120, run, 0, 58], [-140, run, 10, 62], [-460, run, 44, 66], [-760, -840, 74, 70], [-930, -690, 92, 72],
      [-900, -480, 104, 74], [-700, -290, 110, 74], [-420, -190, 112, 74], [-150, -170, 112, 74], [160, -210, 110, 74], [470, -280, 104, 74],
      [830, -370, 98, 74], [1130, -480, 94, 72], [1330, -640, 90, 70], [1330, -800, 87, 68], [1150, run, 84, 66]],
  },
  ...home(x, z),
];

/** To Contributor Island's strip, and home again: in from the east and out to the east, clear of the metro's bridge. */
export const islandLegs = (x: number, z: number): Leg[] => [
  ...out(x, z),
  {
    phase: 'takeoff',
    points: [[east - 15, run, 0, 3], [east - 90, run, 0, 34], [200, run, 0, 52], [0, run, 9, 56], [-300, run, 38, 60],
      [-560, -760, 66, 64], [-540, -440, 80, 66], [-340, -150, 78, 66], [-100, -40, 72, 66], [300, -110, 68, 66], [640, -110, 58, 62], [800, -70, 48, 58], [830, 0, 41, 54], [770, 30, 34, 52]],
  },
  { phase: 'landing', points: [[770, 30, 34, 52], [580, 30, 8, 44], [496, 30, 0, 36], [430, 30, 0, 13], [408, 30, 0, 5]] },
  { phase: 'taxi-in', points: [[408, 30, 0, 5], [398, 33, 0, 4], [ISLAND_STAND.x, 42, 0, 4], [ISLAND_STAND.x, ISLAND_STAND.z, 0, 1]] },
];
export const mainlandLegs = (x: number, z: number): Leg[] => [
  { phase: 'pushback', reverse: true, points: [[ISLAND_STAND.x, ISLAND_STAND.z, 0, 1.5], [ISLAND_STAND.x, 40, 0, 4], [387, 32, 0, 4], [374, 30, 0, 2]] },
  { phase: 'taxi-out', points: [[374, 30, 0, 2], [380, 30, 0, 4]] },
  {
    phase: 'takeoff',
    points: [[380, 30, 0, 4], [410, 30, 0, 24], [496, 30, 0, 42], [590, 30, 12, 50], [720, 10, 32, 56], [850, -90, 50, 62], [930, -260, 64, 66], [980, -560, 84, 68], [1180, -740, 85, 66], [1150, run, 84, 64]],
  },
  ...home(x, z),
];

/** Places a helicopter is set down on the mainland: in front of its own bay. */
export const APRON_SPOT = -700;
type Point = [x: number, y: number, z: number];

/** A way through the air, taken at a pace that suits each part of it. Heights are above the ground. */
export class HeliRoute {
  readonly pose: Attitude = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  spin = 0;
  done = false;
  airborne = false;
  speed = 0;
  private readonly points: Point[];
  private readonly lengths: number[] = [0];
  private s = 0;
  private wait: number;

  /** The first `towed` points are along the ground. */
  constructor(way: Point[], yaw: number, handling: { spool: number; top: number }, towed = 0) {
    const smooth: Point[] = way.slice(0, towed + 1);
    this.towedTo = 0;
    for (let i = 1; i < smooth.length; i++) this.towedTo += Math.hypot(...smooth[i]!.map((v, k) => v - smooth[i - 1]![k]!) as [number, number, number]);
    const air = way.slice(towed);
    for (let i = 0; i < air.length - 1; i++) {
      const [a, b, c, d] = [air[Math.max(0, i - 1)]!, air[i]!, air[i + 1]!, air[Math.min(air.length - 1, i + 2)]!];
      const n = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / 5));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        smooth.push([0, 1, 2].map((q) => 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * t * t + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * t ** 3)) as Point);
      }
    }
    this.points = smooth;
    for (let i = 1; i < smooth.length; i++) this.lengths.push(this.lengths[i - 1]! + Math.hypot(smooth[i]![0] - smooth[i - 1]![0], smooth[i]![1] - smooth[i - 1]![1], smooth[i]![2] - smooth[i - 1]![2]));
    this.top = handling.top * 0.75;
    this.wait = handling.spool;
    this.spool = handling.spool;
    [this.pose.x, this.pose.y, this.pose.z] = smooth[0]!;
    this.pose.yaw = yaw;
  }
  private readonly towedTo: number;
  private readonly top: number;
  private readonly spool: number;

  get length() {
    return this.lengths.at(-1)!;
  }

  skip() {
    this.s = this.length;
    this.wait = 0;
    this.done = true;
    [this.pose.x, this.pose.y, this.pose.z] = this.points.at(-1)!;
    this.pose.pitch = this.pose.roll = this.speed = 0;
    this.airborne = false;
  }

  update(dt: number) {
    if (this.done) {
      this.spin = Math.max(0, this.spin - dt / (this.spool * 1.6));
      return;
    }
    const towing = this.s < this.towedTo - 1e-3;
    if (!towing && this.wait > 0) {
      this.wait -= dt;
      this.spin = Math.min(1, this.spin + dt / this.spool);
      this.speed = 0;
      return;
    }
    const i = Math.max(1, this.lengths.findIndex((l) => l > this.s));
    const [a, b] = [this.points[i - 1]!, this.points[i]!];
    const span = this.lengths[i]! - this.lengths[i - 1]! || 1;
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]) / span;
    const left = (towing ? this.towedTo : this.length) - this.s;
    // Straight up and down is slow, and so are both ends.
    const pace = towing ? Math.min(2.6, 0.5 + left) : Math.min(3.5 + (this.top - 3.5) * flat ** 2, Math.max(0.7, Math.sqrt(2 * 2.4 * left)), Math.sqrt(9 + 2 * 3 * (this.s - this.towedTo)));
    const was = this.speed;
    this.speed += clamp(pace - this.speed, -5 * dt, 3.2 * dt);
    const push = dt > 0 ? (this.speed - was) / dt : 0;
    this.s = Math.min(towing ? this.towedTo : this.length, this.s + this.speed * dt);
    const j = Math.max(1, this.lengths.findIndex((l) => l >= this.s));
    const [p, q] = [this.points[j - 1]!, this.points[j]!];
    const t = clamp((this.s - this.lengths[j - 1]!) / (this.lengths[j]! - this.lengths[j - 1]! || 1), 0, 1);
    const pose = this.pose;
    [pose.x, pose.y, pose.z] = [0, 1, 2].map((k) => p[k]! + (q[k]! - p[k]!) * t) as Point;
    let turning = 0;
    if (flat > 0.3 && this.speed > 0.4) {
      const to = Math.atan2(b[0] - a[0], b[2] - a[2]);
      turning = clamp(Math.atan2(Math.sin(to - pose.yaw), Math.cos(to - pose.yaw)) * 1.8, -0.8, 0.8);
      pose.yaw += turning * dt;
    }
    this.airborne = !towing && pose.y > 0.3;
    pose.pitch = ease(pose.pitch, this.airborne ? clamp(-push * 0.05 * flat - 0.05 * flat, -0.2, 0.14) : 0, 2, dt);
    pose.roll = ease(pose.roll, this.airborne ? clamp((-turning * this.speed) / 14, -0.45, 0.45) : 0, 2, dt);
    if (this.s >= this.length - 1e-6) {
      this.done = true;
      this.airborne = false;
      this.speed = 0;
    }
  }
}

/** From its bay, or the apron before it, over the bay to the island's pad. */
export function toIslandPad(bay: number, z: number): { way: Point[]; towed: number } {
  const lift: Point[] = [[bay, 0, APRON_SPOT], [bay, 14, APRON_SPOT - 1], [bay + 20, 34, APRON_SPOT + 60], [bay + 90, 62, -480], [560, 74, -300], [548, 66, -120], [500, 40, 0], [448, 18, 46], [ISLAND_PAD.x, 7, ISLAND_PAD.z], [ISLAND_PAD.x, 0, ISLAND_PAD.z]];
  return z > APRON_SPOT + 4 ? { way: [[bay, 0, z], ...lift], towed: 1 } : { way: lift, towed: 0 };
}
export const toHeliport = (bay: number): { way: Point[]; towed: number } => ({
  way: [[ISLAND_PAD.x, 0, ISLAND_PAD.z], [ISLAND_PAD.x, 14, ISLAND_PAD.z - 1], [470, 34, 10], [560, 66, -120], [590, 76, -320], [560, 60, -520], [bay + 40, 34, -640 - 30], [bay, 12, APRON_SPOT - 2], [bay, 0, APRON_SPOT]], towed: 0,
});
