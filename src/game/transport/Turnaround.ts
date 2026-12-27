/**
 * What happens to an aircraft at its stand: which vehicle drives up when, and when it leaves.
 * Pure positions; `AirportDressing.ts` draws them.
 */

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
  { kind: 'steps', home: [-22, 24], work: [-6.5, 9], from: 1, until: 31 },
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
  if (seconds < 24) return 'UNLOADING · REFUELLING';
  if (seconds < 31) return 'BOARDING';
  return 'DOORS CLOSED';
}
