import { VEHICLE_MODEL_SCALE } from '../world/scale.ts';
import { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { NavigationManager } from '../navigation/NavigationManager';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { TRAFFIC_HALF_EXTENTS, type TrafficCar } from './TrafficManager';

export type DrivingInput = {
  throttle: number; // -1..1
  steer: number;    // -1..1
  brake: boolean;
};

/**
 * Driving substate of Adventure Mode: enter/exit vehicles with KeyF,
 * arcade-physics acceleration, steering, braking, wheel spin, and collision resolution.
 */
export class VehicleController {
  activeCar: TrafficCar | null = null;
  private speed = 0;

  constructor(private readonly bus: EventBus) {}

  get isDriving(): boolean {
    return this.activeCar !== null;
  }

  enter(car: TrafficCar) {
    this.activeCar = car;
    car.occupiedByPlayer = true;
    this.speed = 0;
    this.bus.emit('vehicle:entered', { vehicleId: car.id });
  }

  exit(): Vector3 | null {
    if (!this.activeCar) return null;
    const car = this.activeCar;
    car.occupiedByPlayer = false;
    car.parked = true;
    car.vx = 0;
    car.vz = 0;
    const exitPos = new Vector3(
      car.position.x + Math.cos(car.yaw) * 2.2,
      0.16,
      car.position.z - Math.sin(car.yaw) * 2.2,
    );
    this.activeCar = null;
    this.speed = 0;
    this.bus.emit('vehicle:exited', { vehicleId: car.id });
    return exitPos;
  }

  update(dt: number, input: DrivingInput, nav: NavigationManager, phys: PhysicsWorld): Vector3 | null {
    const car = this.activeCar;
    if (!car) return null;

    const maxFwd = 16;
    const maxRev = -6;
    if (input.brake) {
      this.speed *= Math.exp(-9 * dt);
    } else if (Math.abs(input.throttle) > 0.05) {
      this.speed += input.throttle * 14 * dt;
      this.speed = Math.max(maxRev, Math.min(maxFwd, this.speed));
    } else {
      this.speed *= Math.exp(-2.8 * dt);
    }

    if (Math.abs(this.speed) > 0.15) {
      const steerSign = this.speed >= 0 ? 1 : -1;
      car.yaw -= input.steer * steerSign * 2.2 * dt;
    }

    const dirX = Math.sin(car.yaw);
    const dirZ = Math.cos(car.yaw);
    car.vx = dirX * this.speed;
    car.vz = dirZ * this.speed;

    const nx = car.position.x + car.vx * dt;
    const nz = car.position.z + car.vz * dt;
    const [rx, rz] = nav.resolveMovement(car.position.x, car.position.z, nx, nz, 1.2);
    if (Math.abs(rx - nx) > 0.02 || Math.abs(rz - nz) > 0.02) {
      this.speed *= 0.25;
    }
    car.position.x = rx;
    car.position.z = rz;

    for (const w of car.wheels) w.rotation.x += (this.speed * dt * 5.0) / VEHICLE_MODEL_SCALE[car.kind];
    car.group.position.copy(car.position);
    car.group.rotation.y = car.yaw;
    phys.syncKinematicVehicle(car.id, car.position.x, car.position.y + 0.9, car.position.z, car.yaw, TRAFFIC_HALF_EXTENTS);

    return car.position.clone();
  }
}
