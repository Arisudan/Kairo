/**
 * How the boats answer the wheel and the throttle, in metres and seconds. Forward is +z at yaw 0,
 * as for the cars. No drawing here, so that the tests can sail them.
 */
export type CraftKind = 'motorboat' | 'ship';

export type CraftSpec = {
  name: string;
  halfLength: number;
  halfWidth: number;
  /** From the water to the highest part: what has to pass under a bridge. */
  height: number;
  top: number;
  astern: number;
  /** Pull of the engine from rest, m/s². The ship's is small: it is heavy. */
  thrust: number;
  /** Seconds for the engine to take up a new setting. */
  spool: number;
  /** Drag that grows with speed, 1/s; the rest of the drag grows with its square. */
  drag: number;
  /** Radius of the tightest turn, and the fastest turn in rad/s. */
  radius: number;
  turn: number;
  /** What the propeller's stream turns it by with no way on, rad/s. */
  wash: number;
  /** Seconds the hull takes to start and stop turning. */
  yawLag: number;
  /** How quickly the hull stops sliding sideways, 1/s. */
  grip: number;
};

export const CRAFT: Record<CraftKind, CraftSpec> = {
  motorboat: {
    name: 'Motorboat', halfLength: 3.4, halfWidth: 1.1, height: 2.3, top: 14, astern: 3.5,
    thrust: 3.4, spool: 0.35, drag: 0.1, radius: 9, turn: 0.95, wash: 0.3, yawLag: 0.35, grip: 1.5,
  },
  ship: {
    name: 'Harbour ship', halfLength: 9, halfWidth: 2.5, height: 5.2, top: 7.5, astern: 2.2,
    thrust: 0.62, spool: 1.6, drag: 0.03, radius: 26, turn: 0.24, wash: 0.07, yawLag: 1.7, grip: 0.7,
  },
};

export type Hull = {
  x: number; z: number; yaw: number;
  /** Speed ahead, speed to the hull's left (+x at yaw 0), and turning, rad/s. */
  ahead: number; side: number; spin: number;
  /** The engine's setting now, -1 to 1. */
  power: number;
};
export type Helm = { throttle: number; steer: number; stop: boolean };

export const atRest = (x: number, z: number, yaw: number): Hull => ({ x, z, yaw, ahead: 0, side: 0, spin: 0, power: 0 });

/** Works the engine, the drag and the rudder on the hull's speeds. */
export function sail(hull: Hull, spec: CraftSpec, helm: Helm, dt: number): void {
  // The stop button works the engine against the way she has on.
  const wanted = helm.stop ? Math.max(-1, Math.min(1, -hull.ahead * 2)) : helm.throttle;
  hull.power += (wanted - hull.power) * (1 - Math.exp(-dt / spec.spool));
  const limit = hull.power >= 0 ? spec.top : spec.astern;
  // Drag equals the pull at top speed, either way.
  const pull = hull.power >= 0 || hull.ahead > 0 ? spec.thrust : spec.thrust * 0.6;
  const square = (pull - spec.drag * limit) / (limit * limit);
  hull.ahead += (hull.power * pull - spec.drag * hull.ahead - Math.max(0, square) * hull.ahead * Math.abs(hull.ahead)) * dt;
  if (!helm.throttle && Math.abs(hull.ahead) < 0.03) hull.ahead = 0;

  // A rudder needs water running past it: it turns her by the speed, up to a limit, and the other way astern.
  const flow = Math.max(-spec.turn, Math.min(spec.turn, hull.ahead / spec.radius));
  const stream = spec.wash * Math.abs(hull.power) * (1 - Math.min(1, Math.abs(flow) / spec.wash)) * (hull.ahead < -0.3 ? -1 : 1);
  const turning = -helm.steer * (flow + stream);
  hull.spin += (turning - hull.spin) * (1 - Math.exp(-dt / spec.yawLag));

  // The way she has on stays where it was pointed while the hull turns under it; the water stops the slide.
  const turned = hull.spin * dt;
  const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
  [hull.ahead, hull.side] = [hull.ahead * cos + hull.side * sin, hull.side * cos - hull.ahead * sin];
  hull.side *= Math.exp(-spec.grip * dt);
}

/** Half the width of a hull at `t`, from -1 at the stern to 1 at the bow, as part of its widest. */
export const outline = (t: number): number => (t < 0.1 ? 1 - 0.12 * Math.max(0, -t - 0.3) : Math.max(0, 1 - ((t - 0.1) / 0.9) ** 2.2));

/** Spots round the edge of a hull, no more than `step` apart, as [to the left, ahead]. */
export function edge(spec: CraftSpec, step = 0.8): [number, number][] {
  const spots: [number, number][] = [];
  const n = Math.ceil((spec.halfLength * 2) / step);
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    const w = outline(t) * spec.halfWidth;
    spots.push([w, t * spec.halfLength], [-w, t * spec.halfLength]);
  }
  for (let w = -spec.halfWidth + step; w < spec.halfWidth; w += step) spots.push([w, -spec.halfLength]);
  return spots;
}

/**
 * Moves the hull by its speeds. `hits` counts how much of the hull would be in something solid at a pose.
 * Against a quay she slides along it, and may be pushed off it a little to swing. Gives the speed lost in a bump.
 */
export function move(hull: Hull, spec: CraftSpec, dt: number, hits: (x: number, z: number, yaw: number) => number): number {
  const [sin, cos] = [Math.sin(hull.yaw), Math.cos(hull.yaw)];
  const dx = (hull.ahead * sin + hull.side * cos) * dt;
  const dz = (hull.ahead * cos - hull.side * sin) * dt;
  const turned = hull.spin * dt;
  const now = hits(hull.x, hull.z, hull.yaw);
  // Something that came against her, as the ferry may, never holds her for good.
  const free = (x: number, z: number, yaw: number) => {
    const there = hits(x, z, yaw);
    return there === 0 || (now > 0 && there <= now);
  };
  const shove = Math.abs(turned) * spec.halfLength * 1.4 + 0.004;
  const tries: [number, number, number][] = [[dx, dz, turned], [dx, dz, 0], [dx, 0, turned], [0, dz, turned], [dx, 0, 0], [0, dz, 0]];
  if (turned) for (const s of [1, -1]) tries.push([dx + s * cos * shove, dz - s * sin * shove, turned], [s * cos * shove, -s * sin * shove, turned]);
  const before = Math.hypot(hull.ahead, hull.side);
  for (const [mx, mz, my] of tries) {
    if (!free(hull.x + mx, hull.z + mz, hull.yaw + my)) continue;
    hull.x += mx;
    hull.z += mz;
    hull.yaw += my;
    if (!my) hull.spin = 0;
    if ((mx !== dx || mz !== dz) && dt > 0) {
      // Only the way that was really made is kept.
      const [vx, vz] = [Math.abs(mx) <= Math.abs(dx) ? mx / dt : 0, Math.abs(mz) <= Math.abs(dz) ? mz / dt : 0];
      hull.ahead = vx * sin + vz * cos;
      hull.side = vx * cos - vz * sin;
    }
    return before - Math.hypot(hull.ahead, hull.side);
  }
  // Stopped dead, with a little of it given back.
  hull.ahead *= -0.15;
  hull.side *= -0.15;
  hull.spin = 0;
  return before;
}
