/**
 * What happens to an aircraft at its stand: which vehicle drives up when, and when it leaves.
 * Pure positions; `AirportDressing.ts` draws them.
 */

import { TERMINAL } from '../../data/airportPlan.ts';

export type ServiceKind = 'steps' | 'baggage' | 'fuel' | 'catering';

type Job = {
  kind: ServiceKind;
  /** Where it waits and where it works, from the stand's centre. */
  home: [number, number];
  work: [number, number];
  /** Seconds after the aircraft stops: when it sets off and when it starts back. */
  from: number;
  until: number;
};

/** Seconds a vehicle takes each way. */
export const DRIVE = 5;

export const JOBS: readonly Job[] = [
  { kind: 'steps', home: [-22, 24], work: [-6.5, 9], from: 1, until: 35 },
  { kind: 'baggage', home: [21, 24], work: [8, 6], from: 3, until: 24 },
  { kind: 'fuel', home: [24, -4], work: [12, -2], from: 5, until: 29 },
  { kind: 'catering', home: [-24, -2], work: [-6.5, -7], from: 9, until: 27 },
];

export type ServicePose = { x: number; z: number; yaw: number; working: boolean };

/** Where a job's vehicle is `seconds` after the aircraft stopped; at home if there is none. */
export function serviceAt(job: Job, stand: { x: number; z: number }, seconds: number | null): ServicePose {
  const [hx, hz] = job.home;
  const [wx, wz] = job.work;
  let t = 0;
  let returning = false;
  if (seconds !== null) {
    if (seconds >= job.until) {
      t = 1 - Math.min(1, (seconds - job.until) / DRIVE);
      returning = true;
    } else t = Math.min(1, Math.max(0, (seconds - job.from) / DRIVE));
  }
  const ease = t * t * (3 - 2 * t);
  return {
    x: stand.x + hx + (wx - hx) * ease,
    z: stand.z + hz + (wz - hz) * ease,
    yaw: Math.atan2(wx - hx, wz - hz) + (returning && t < 1 && t > 0 ? Math.PI : 0),
    working: seconds !== null && !returning && t === 1,
  };
}

/** What the departures board says while an aircraft stands. */
export function turnaroundStage(seconds: number): string {
  if (seconds < 6) return 'ARRIVED';
  if (seconds < 21) return 'UNLOADING · REFUELLING';
  if (seconds < 35) return 'BOARDING';
  return 'DOORS CLOSED';
}

/** People walking between a stood aircraft and the terminal: off first, then the next lot on. */
export const WALKERS = 8;
const WALK_SPEED = 4.3;
/** When the first one leaves the aircraft, and when the first one leaves the terminal. */
const OFF = 6;
const ON = 21;

export type Walker = { x: number; z: number; yaw: number } | null;

/** Where walker `i` is, `seconds` after the aircraft stopped; null when not out on the apron. */
export function walkerAt(i: number, stand: { x: number; z: number }, seconds: number | null): Walker {
  if (seconds === null) return null;
  const boarding = seconds >= ON;
  const path: [number, number][] = [
    [stand.x - 6.5, stand.z + 9],
    [stand.x - 8, stand.z + 20],
    // The terminal's apron side, kept within its walls for the end stand.
    [Math.max(stand.x + 4.3, TERMINAL.minX + 2), TERMINAL.minZ - 1.5],
  ];
  if (boarding) path.reverse();
  let go = (seconds - (boarding ? ON : OFF) - i) * WALK_SPEED;
  if (go < 0) return null;
  for (let n = 0; n < path.length - 1; n++) {
    const [ax, az] = path[n]!;
    const [bx, bz] = path[n + 1]!;
    const span = Math.hypot(bx - ax, bz - az);
    if (go < span) {
      return { x: ax + ((bx - ax) * go) / span, z: az + ((bz - az) * go) / span, yaw: Math.atan2(bx - ax, bz - az) };
    }
    go -= span;
  }
  return null;
}
