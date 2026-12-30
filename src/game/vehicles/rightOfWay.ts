/**
 * Right of way where lanes cross, merge or double back. Each lane is driven once on paper to find
 * the stretches where a vehicle on it could touch another; stretches that could meet share a zone,
 * and traffic lets one vehicle at a time into a zone. Following along one lane is not handled here.
 */
import type { Footprint } from './footprint';
import type { RoadLane } from './RoadNetwork';
import { laneLengths } from '../traffic/signals';
import stored from '../../data/rightOfWay';

export type LaneSize = { halfWidth: number; halfLength: number };
/** A stretch of one lane, in metres from its first waypoint; `from > to` when it runs over the end. */
export type Stretch = { zone: number; from: number; to: number };
export type Plan = Map<RoadLane, Stretch[]>;

/** Drivers ease their heading round at this rate, a second. */
export const TURN_RATE = 8;
const SPACING = 0.4;
const CELL = 10;
const MARGIN = 1;
const PAD = 0.03;
const CRAWL = 1.5;
/** Metres in which a driver's heading settles, whole steps of `SPACING`. */
const RUN_IN = 40;

/** `radius` is to a corner: no two further apart than both of theirs can meet. */
type Pose = Footprint & { s: number; lane: number; sin: number; cos: number; radius: number };

/**
 * `overlap(a, b) > 0` from `footprint.ts`, for the millions of pairs tried while loading: the
 * headings are already worked out, and it stops at the first axis that separates the two.
 */
function touches(a: Pose, b: Pose): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // The cosine and sine of the angle between them, which is all one needs of the other's heading.
  const c = Math.abs(a.sin * b.sin + a.cos * b.cos);
  const s = Math.abs(a.sin * b.cos - a.cos * b.sin);
  return Math.abs(dx * a.sin + dz * a.cos) < a.halfLength + c * b.halfLength + s * b.halfWidth &&
    Math.abs(dx * a.cos - dz * a.sin) < a.halfWidth + s * b.halfLength + c * b.halfWidth &&
    Math.abs(dx * b.sin + dz * b.cos) < b.halfLength + c * a.halfLength + s * a.halfWidth &&
    Math.abs(dx * b.cos - dz * b.sin) < b.halfWidth + s * a.halfLength + c * a.halfWidth;
}

/** The poses a vehicle takes on one lap, as `TrafficManager` steers it. */
function drive(lane: RoadLane, index: number, size: LaneSize, speed: number): Pose[] {
  const points = lane.waypoints;
  const lengths = laneLengths(points);
  const total = lengths[points.length];
  const poses: Pose[] = [];
  const dt = SPACING / speed / 4;
  let { x, z } = points[0];
  let yaw = Math.atan2(points[1].x - x, points[1].z - z);
  let next = 1;
  // A run-in to settle the heading, then one lap to record.
  const lead = Math.min(total, RUN_IN);
  const ease = 1 - Math.exp(-TURN_RATE * dt);
  let step = speed * dt;
  for (let travelled = 0; travelled < lead + total; travelled += step) {
    // Straight ahead with the wheel centred, nothing changes between one pose and the next.
    const ahead = points[next];
    const straight = Math.abs(Math.sin(Math.atan2(ahead.x - x, ahead.z - z) - yaw)) < 1e-4 && Math.hypot(ahead.x - x, ahead.z - z) > SPACING;
    step = straight ? SPACING : speed * dt;
    let go = step;
    let heading = yaw;
    while (go > 0) {
      const to = points[next];
      const d = Math.hypot(to.x - x, to.z - z);
      if (d > 0) heading = Math.atan2(to.x - x, to.z - z);
      if (d > go) {
        x += ((to.x - x) / d) * go;
        z += ((to.z - z) / d) * go;
        go = 0;
      } else {
        ({ x, z } = to);
        go -= d;
        next = (next + 1) % points.length;
      }
    }
    yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * ease;
    if (travelled < lead || travelled < lead + poses.length * SPACING) continue;
    const to = points[next];
    const s = (lengths[next || points.length] - Math.hypot(to.x - x, to.z - z) + total) % total;
    const halfWidth = size.halfWidth + PAD;
    const halfLength = size.halfLength + PAD;
    poses.push({
      s, lane: index, x, z, yaw, halfWidth, halfLength,
      sin: Math.sin(yaw), cos: Math.cos(yaw), radius: Math.hypot(halfWidth, halfLength),
    });
  }
  return poses;
}

/** Tells whether a stored plan was made for these lanes and vehicles. */
export function planKey(lanes: ReadonlyMap<RoadLane, LaneSize>): string {
  let hash = 0;
  const text = JSON.stringify([...lanes].map(([lane, size]) => [lane.waypoints.map(({ x, z }) => [x, z]), lane.speed, size.halfWidth, size.halfLength]));
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return `${text.length}:${hash}`;
}

/**
 * The plan for these lanes. Working it out holds up the start of the game, so the one for the city's
 * own traffic is stored; `scripts/store_right_of_way.mjs` renews it after a change to roads or cars.
 */
export function rightOfWay(lanes: ReadonlyMap<RoadLane, LaneSize>, saved: { key: string; plan: Stretch[][] } = stored): Plan {
  if (saved.key !== planKey(lanes)) return planRightOfWay(lanes);
  return new Map([...lanes.keys()].map((lane, i) => [lane, saved.plan[i]]));
}

export function planRightOfWay(lanes: ReadonlyMap<RoadLane, LaneSize>): Plan {
  const entries = [...lanes];
  const totals = entries.map(([lane]) => laneLengths(lane.waypoints)[lane.waypoints.length]);
  const cells = new Map<number, Pose[]>();
  // One number for a cell; the world is far narrower than this many of them.
  const keyOf = (i: number, k: number) => i * 65536 + k;
  const hits: [Pose, Pose][] = [];
  entries.forEach(([lane, size], index) => {
    // Fast and crawling drivers turn their noses at slightly different places.
    for (const pose of [...drive(lane, index, size, lane.speed), ...drive(lane, index, size, CRAWL)]) {
      const cx = Math.floor(pose.x / CELL);
      const cz = Math.floor(pose.z / CELL);
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (let k = cz - 1; k <= cz + 1; k++) {
          const near = cells.get(keyOf(i, k));
          if (!near) continue;
          for (const other of near) {
            if (other.lane === index) {
              // Cars this close along one lane are following each other.
              const apart = Math.abs(pose.s - other.s);
              if (Math.min(apart, totals[index] - apart) < size.halfLength * 2 + 4) continue;
            }
            // Too far apart to meet at any heading: skip the costlier test.
            const reach = pose.radius + other.radius;
            if ((pose.x - other.x) ** 2 + (pose.z - other.z) ** 2 > reach * reach) continue;
            if (touches(pose, other)) hits.push([pose, other]);
          }
        }
      }
      const key = keyOf(cx, cz);
      const cell = cells.get(key);
      if (cell) cell.push(pose);
      else cells.set(key, [pose]);
    }
  });

  // Join touching positions on a lane into stretches. A car must fit, clear of both, between two.
  const stretches = entries.map(([, size], index) => {
    const found: { from: number; to: number; id: number }[] = [];
    const at = hits.flatMap((pair) => pair.filter((p) => p.lane === index).map((p) => p.s)).sort((a, b) => a - b);
    const room = size.halfLength * 2 + 2;
    for (const s of at) {
      const last = found.at(-1);
      if (last && s - last.to <= room) last.to = s;
      else found.push({ from: s, to: s, id: 0 });
    }
    const first = found[0];
    const last = found.at(-1);
    if (first && last && first !== last && first.from + totals[index] - last.to <= room) {
      last.to = first.to;
      found.shift();
    }
    return found;
  });
  let count = 0;
  for (const lane of stretches) for (const stretch of lane) stretch.id = count++;

  const parent = Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const stretchOf = (p: Pose) => stretches[p.lane].find((r) =>
    (r.from <= r.to ? p.s >= r.from && p.s <= r.to : p.s >= r.from || p.s <= r.to))!;
  for (const [a, b] of hits) parent[root(stretchOf(a).id)] = root(stretchOf(b).id);

  return new Map(entries.map(([lane], index) => [lane, stretches[index].map((r) => ({
    zone: root(r.id),
    from: (r.from - MARGIN + totals[index]) % totals[index],
    to: (r.to + MARGIN) % totals[index],
  }))]));
}
