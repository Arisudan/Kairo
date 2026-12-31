/**
 * Police cars sent after a wanted train. Each is put on the road nearest the train, and steered
 * back to the road nearest it whenever it falls well behind; between times it drives its lane
 * as the rest of the traffic does.
 */
import { Vector3 } from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { createStylizedCarMesh, syncVehicleBody, type TrafficCar, type TrafficManager } from '../vehicles/TrafficManager';
import { VEHICLE_MODEL_SCALE } from '../world/scale';

/** Most police cars a train can have after it. */
const MAX = 5;
/** Metres from the nearest road point within which a chaser is left to its lane. */
const CLOSE = 15;
/** Metres back along its lane that a new chaser starts, so that it drives up to the train rather than appearing beside it. */
const BEHIND = 12;
/** Where a retired chaser's collision box is put, out of the way. */
const AWAY = new Vector3(0, -500, 0);

type Road = { lane: TrafficCar['lane']; wpIdx: number; point: Vector3 };

export class Pursuit {
  /** The chasers out on the road, in slot order. */
  private readonly out: TrafficCar[] = [];
  /** Every chaser made so far, reused slot by slot. */
  private readonly made: TrafficCar[] = [];

  constructor(private readonly traffic: TrafficManager, private readonly phys: PhysicsWorld) {}

  get count() {
    return this.out.length;
  }

  /** The waypoint nearest (x, z) on any lane the traffic uses, or null when there are none. */
  nearestRoad(x: number, z: number): Road | null {
    let best: Road | null = null;
    let bestDistance = Infinity;
    for (const lane of new Set(this.traffic.cars.map((car) => car.lane))) {
      for (const [wpIdx, point] of lane.waypoints.entries()) {
        const distance = Math.hypot(point.x - x, point.z - z);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { lane, wpIdx, point: point.clone() };
        }
      }
    }
    return best;
  }

  /** Brings the chasers to `count` (at most MAX), each new one put on the road nearest (x, z). */
  sync(count: number, x: number, z: number) {
    while (this.out.length > Math.min(count, MAX)) this.retireOne();
    while (this.out.length < Math.min(count, MAX) && this.spawn(x, z)) continue;
  }

  /** Each chaser far from the road nearest (x, z) is steered onto it. */
  steer(x: number, z: number) {
    if (!this.out.some((car) => !car.join)) return;
    const road = this.nearestRoad(x, z);
    if (!road) return;
    for (const car of this.out) {
      if (car.join || Math.hypot(car.position.x - road.point.x, car.position.z - road.point.z) < CLOSE) continue;
      car.lane = road.lane;
      car.wpIdx = road.wpIdx;
      car.join = road.point.clone();
      car.speed = road.lane.speed;
      car.parked = false;
    }
  }

  /** Distance from (x, z) to the nearest chaser, or Infinity with none out. */
  nearest(x: number, z: number) {
    return this.out.reduce((best, car) => Math.min(best, Math.hypot(car.position.x - x, car.position.z - z)), Infinity);
  }

  /** Takes every chaser off the road. */
  retire() {
    while (this.out.length) this.retireOne();
  }

  /** The waypoint BEHIND metres back along the road point's lane, and where the chaser starts from. */
  private behind(road: Road): { wpIdx: number; point: Vector3 } {
    const { waypoints } = road.lane;
    let wpIdx = road.wpIdx, walked = 0;
    for (;;) {
      const prev = (wpIdx - 1 + waypoints.length) % waypoints.length;
      const step = waypoints[wpIdx]!.distanceTo(waypoints[prev]!);
      if (prev === road.wpIdx || walked + step > BEHIND) break;
      walked += step;
      wpIdx = prev;
    }
    return { wpIdx, point: waypoints[wpIdx]!.clone() };
  }

  private spawn(x: number, z: number): boolean {
    const road = this.nearestRoad(x, z);
    if (!road) return false;
    const from = this.behind(road);
    const slot = this.out.length;
    let car = this.made[slot];
    if (!car) {
      const { group, wheels } = createStylizedCarMesh(0xf5f5f0, 'police');
      group.scale.setScalar(VEHICLE_MODEL_SCALE.police);
      car = {
        id: `chaser_${slot}`, kind: 'police', group, wheels, lane: road.lane, wpIdx: 0, position: new Vector3(), yaw: 0,
        speed: 0, vx: 0, vz: 0, occupiedByPlayer: false,
      };
      this.made[slot] = car;
    }
    const { waypoints } = road.lane;
    const wpIdx = (from.wpIdx + 1) % waypoints.length;
    const next = waypoints[wpIdx]!;
    car.lane = road.lane;
    car.wpIdx = wpIdx;
    car.position.copy(from.point);
    car.yaw = Math.atan2(next.x - from.point.x, next.z - from.point.z);
    car.speed = road.lane.speed;
    car.join = undefined;
    car.parked = false;
    car.group.position.copy(from.point);
    car.group.rotation.y = car.yaw;
    this.traffic.group.add(car.group);
    this.traffic.cars.push(car);
    syncVehicleBody(this.phys, car);
    this.out.push(car);
    return true;
  }

  private retireOne() {
    const car = this.out.pop()!;
    this.traffic.cars.splice(this.traffic.cars.indexOf(car), 1);
    car.group.removeFromParent();
    car.join = undefined;
    car.position.copy(AWAY);
    syncVehicleBody(this.phys, car);
  }
}
