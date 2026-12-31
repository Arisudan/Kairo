/**
 * The cars of an M1 train as places: where each is on the track, where a person inside may stand,
 * and which seat is which. `u` is metres along the train towards the way it is heading and `v`
 * metres to the right. At a platform a train already heads the way it will leave, and so has the
 * platform on its left at both stations. Pure.
 */
import { M1_CARS, M1_LENGTH, PLATFORM_TRACK, STATIONS, type StationPlan } from '../../../data/metroPlan.ts';
import { along, legAt, type Path, type Train } from '../RailSim.ts';
import { benches, BOGIE_SPREAD, CAB, CAR_FLOOR, DOOR_HALF, doorsOf } from './MetroTrain.ts';

export type Pose = { x: number; y: number; z: number; yaw: number; pitch?: number };
export type Place = { u: number; v: number };

/** Where a car stands: on its two bogies, which each follow the rails. `pitch` is the nose-up slope between them. */
export function carPose(line: Path, s: number, offset: number, length: number): Pose {
  const half = (length * BOGIE_SPREAD) / 2;
  const a = along(line, s, undefined, offset - half);
  const b = along(line, s, undefined, offset + half);
  return {
    x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2,
    yaw: Math.atan2(b.x - a.x, b.z - a.z), pitch: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)),
  };
}

export const CAR_LENGTH = (M1_LENGTH - (M1_CARS - 1)) / M1_CARS;
export const CARS = Array.from({ length: M1_CARS }, (_, i) => {
  const cabAt = (i === 0 ? 1 : i === M1_CARS - 1 ? -1 : 0) as 0 | 1 | -1;
  const middle = M1_LENGTH / 2 - CAR_LENGTH / 2 - i * (CAR_LENGTH + 1);
  return { cabAt, middle, doors: doorsOf(CAR_LENGTH, cabAt), benches: benches(CAR_LENGTH, cabAt) };
});
/** As far forward as a passenger can go: the door of the cab. */
export const CAB_DOOR = M1_LENGTH / 2 - CAB - 0.35;

const carAt = (u: number) => CARS.reduce((best, car) => (Math.abs(car.middle - u) < Math.abs(best.middle - u) ? car : best));

/** Where a place in a train is in the world. */
export function seatPose(train: Train, { u, v }: Place): Pose {
  const car = carAt(u);
  const at = carPose(train.plan.line, train.s, car.middle, CAR_LENGTH);
  const on = u - car.middle;
  return {
    x: at.x + Math.sin(at.yaw) * on - Math.cos(at.yaw) * v,
    y: at.y + CAR_FLOOR,
    z: at.z + Math.cos(at.yaw) * on + Math.sin(at.yaw) * v,
    yaw: at.yaw,
  };
}

/** Is someone at `u` in front of a door, and by how much to spare? */
export const byDoor = (u: number, reach = DOOR_HALF - 0.15) => {
  const car = carAt(u);
  const door = car.doors.find((d) => Math.abs(d - (u - car.middle)) <= reach);
  return door === undefined ? null : door + car.middle;
};

/** Whether a person fits here, clear of the seats, walls and the narrow ways between cars. */
export function fits({ u, v }: Place, open = false): boolean {
  if (Math.abs(u) > CAB_DOOR) return false;
  const car = carAt(u);
  const on = u - car.middle;
  if (byDoor(u) !== null) return open ? v > -1.12 && v < 1.62 : Math.abs(v) < 1.12;
  // Through the gangway.
  if (Math.abs(on) > CAR_LENGTH / 2 - 0.45) return Math.abs(v) < 0.42;
  if (car.benches.some(([a, b]) => on > a - 0.25 && on < b + 0.25)) return Math.abs(v) < 0.6;
  return Math.abs(v) < 1.05;
}

/** One step inside, sliding along whatever is in the way. */
export function stepInside(at: Place, du: number, dv: number, open: boolean): Place {
  for (const next of [{ u: at.u + du, v: at.v + dv }, { u: at.u + du, v: at.v }, { u: at.u, v: at.v + dv }]) if (fits(next, open)) return next;
  return at;
}

/** Every seat, facing the aisle, then standing room by the poles. */
export const SEATS: readonly (Place & { sit: boolean })[] = CARS.flatMap((car) => {
  const seats = car.benches.flatMap(([a, b]) => {
    const n = Math.floor((b - a) / 0.58);
    return [-1, 1].flatMap((side) => Array.from({ length: n }, (_, i) => ({ u: car.middle + a + ((b - a) * (i + 0.5)) / n, v: side * 1.08, sit: true })));
  });
  const standing = car.doors.flatMap((d) => [-0.4, 0.4].map((k) => ({ u: car.middle + d + k, v: k > 0 ? 0.42 : 0.55, sit: false })));
  return [...seats, ...standing];
});

/** The station a train stands at with its doors open, or null. */
export function dockedAt(train: Train): StationPlan | null {
  if (train.phase !== 'dwell' || train.doors < 1 || train.speed > 0) return null;
  return STATIONS.find((s) => s.id === train.plan.stops[train.stop]!.id) ?? null;
}
/** A platform place as one in the train standing there, and back. */
export const toTrain = (station: StationPlan, u: number, v: number): Place => ({ u: u * station.mouth, v: (v - station.side * PLATFORM_TRACK) * station.mouth });
export const toPlatform = (station: StationPlan, { u, v }: Place): Place => ({ u: u * station.mouth, v: v * station.mouth + station.side * PLATFORM_TRACK });

/**
 * Which run a train is on. The line turns its trains round on U-turns, so a train's heading turns smoothly and
 * its seats never face about: nothing is mirrored, and this stays 0.
 */
export const legOf = (_train: Train) => 0;
