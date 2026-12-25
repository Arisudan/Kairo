import { VEHICLE_MODEL_SCALE } from '../world/scale.ts';
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AABB2D } from '../navigation/NavigationManager';
import type { VehicleSample } from '../npcs/NPCBehaviourManager';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { CITY_ROAD_LANES, type RoadLane } from './RoadNetwork';

/** Half width, height and length of a traffic car's collision box; its length runs along z. */
export const TRAFFIC_HALF_EXTENTS: [number, number, number] = [1.1, 0.8, 2.2];

export type TrafficCar = {
  id: string;
  kind: 'sedan' | 'hatchback' | 'van' | 'taxi';
  group: Group;
  wheels: Object3D[];
  lane: RoadLane;
  wpIdx: number;
  position: Vector3;
  yaw: number;
  speed: number;
  vx: number;
  vz: number;
  occupiedByPlayer: boolean;
  /** Left by the player: stays where it is instead of driving cross-country back to its lane. */
  parked?: boolean;
};

export function createStylizedCarMesh(colorHex: number, kind: TrafficCar['kind']): { group: Group; wheels: Mesh[] } {
  const g = new Group();
  const bodyMat = new MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.15 });
  const glassMat = new MeshStandardMaterial({ color: '#2b3e4f', roughness: 0.15, metalness: 0.3 });
  const wheelMat = new MeshStandardMaterial({ color: '#202226', roughness: 0.85 });

  const len = kind === 'van' ? 1.55 : kind === 'sedan' ? 1.38 : 1.24;
  const chassis = new Mesh(new BoxGeometry(0.68, 0.28, len), bodyMat);
  chassis.position.y = 0.24;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  const cabinLen = kind === 'van' ? len * 0.78 : len * 0.54;
  const cabin = new Mesh(new BoxGeometry(0.58, 0.24, cabinLen), glassMat);
  cabin.position.set(0, 0.46, kind === 'van' ? -0.06 : -0.04);
  cabin.castShadow = true;
  g.add(cabin);

  const wheelGeo = new CylinderGeometry(0.12, 0.12, 0.08, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: Mesh[] = [];
  for (const [wx, wz] of [[-0.33, len * 0.32], [0.33, len * 0.32], [-0.33, -len * 0.32], [0.33, -len * 0.32]]) {
    const w = new Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.12, wz);
    w.castShadow = true;
    g.add(w);
    wheels.push(w);
  }
  return { group: g, wheels };
}

/** Replace a car's placeholder boxes with its authored model; `wheels` keeps the FL, FR, RL, RR order. */
export function applyCarModel(car: Pick<TrafficCar, 'group' | 'wheels'>, model: Object3D) {
  const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map((name) => model.getObjectByName(name));
  if (wheels.some((w) => !w)) throw new Error('vehicle model is missing a wheel');
  model.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
  });
  car.group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.material as MeshStandardMaterial).dispose();
  });
  car.group.clear();
  car.group.add(model);
  car.wheels = wheels as Object3D[];
}

export class TrafficManager {
  readonly group = new Group();
  readonly cars: TrafficCar[] = [];

  init(phys: PhysicsWorld) {
    const specs: { id: string; color: number; kind: TrafficCar['kind']; laneIdx: number; wpIdx: number }[] = [
      { id: 'car_taxi', color: 0xe6b832, kind: 'taxi', laneIdx: 0, wpIdx: 0 },
      { id: 'car_sedan', color: 0x3b729c, kind: 'sedan', laneIdx: 0, wpIdx: 2 },
      { id: 'car_van', color: 0xd96b43, kind: 'van', laneIdx: 1, wpIdx: 0 },
    ];

    for (const s of specs) {
      const lane = CITY_ROAD_LANES[s.laneIdx];
      const start = lane.waypoints[s.wpIdx].clone();
      const { group, wheels } = createStylizedCarMesh(s.color, s.kind);
      group.position.copy(start);
      group.scale.setScalar(VEHICLE_MODEL_SCALE[s.kind]);
      this.group.add(group);
      this.cars.push({
        id: s.id,
        kind: s.kind,
        group,
        wheels,
        lane,
        wpIdx: (s.wpIdx + 1) % lane.waypoints.length,
        position: start,
        yaw: 0,
        speed: lane.speed,
        vx: 0,
        vz: 0,
        occupiedByPlayer: false,
      });
      phys.syncKinematicVehicle(s.id, start.x, start.y + 0.9, start.z, 0, TRAFFIC_HALF_EXTENTS);
    }
  }

  /** Load the authored models; a car whose model fails keeps its placeholder. */
  async loadModels(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    await Promise.all(this.cars.map(async (car) => {
      try {
        applyCarModel(car, (await loader.loadAsync(`${base}/models/vehicles/${car.kind}.glb`)).scene);
      } catch (error) {
        console.warn(`KAIRO: keeping the placeholder ${car.kind}`, error);
      }
    }));
  }

  getNearestAvailable(pos: Vector3, maxDist = 4.5): TrafficCar | null {
    let best: TrafficCar | null = null;
    let bestD = maxDist;
    for (const c of this.cars) {
      if (c.occupiedByPlayer) continue;
      const d = Math.hypot(pos.x - c.position.x, pos.z - c.position.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  /** Ground footprint of every car nobody is driving, as walkers have to get round it. */
  boxes(): AABB2D[] {
    const [halfWidth, , halfLength] = TRAFFIC_HALF_EXTENTS;
    return this.cars.filter((c) => !c.occupiedByPlayer).map((c) => {
      const cos = Math.abs(Math.cos(c.yaw));
      const sin = Math.abs(Math.sin(c.yaw));
      const x = cos * halfWidth + sin * halfLength;
      const z = sin * halfWidth + cos * halfLength;
      return { minX: c.position.x - x, maxX: c.position.x + x, minZ: c.position.z - z, maxZ: c.position.z + z };
    });
  }

  update(dt: number, phys: PhysicsWorld, playerPos: Vector3): VehicleSample[] {
    const samples: VehicleSample[] = [];
    for (const c of this.cars) {
      if (c.occupiedByPlayer || c.parked) {
        samples.push({ id: c.id, x: c.position.x, z: c.position.z, vx: c.vx, vz: c.vz });
        continue;
      }
      const target = c.lane.waypoints[c.wpIdx];
      const dx = target.x - c.position.x;
      const dz = target.z - c.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.8) {
        c.wpIdx = (c.wpIdx + 1) % c.lane.waypoints.length;
      } else {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        // Slow/stop if player is directly ahead on the road
        const pdx = playerPos.x - c.position.x;
        const pdz = playerPos.z - c.position.z;
        const pDist = Math.hypot(pdx, pdz);
        const ahead = pDist < 5.5 && (pdx * dirX + pdz * dirZ) > 1;
        const spd = ahead ? 0 : c.speed;

        c.vx = dirX * spd;
        c.vz = dirZ * spd;
        c.position.x += c.vx * dt;
        c.position.z += c.vz * dt;

        const desiredYaw = Math.atan2(dirX, dirZ);
        const diff = Math.atan2(Math.sin(desiredYaw - c.yaw), Math.cos(desiredYaw - c.yaw));
        c.yaw += diff * (1 - Math.exp(-8 * dt));
        for (const w of c.wheels) w.rotation.x += (spd * dt * 5.0) / VEHICLE_MODEL_SCALE[c.kind];
      }

      c.group.position.copy(c.position);
      c.group.rotation.y = c.yaw;
      phys.syncKinematicVehicle(c.id, c.position.x, c.position.y + 0.9, c.position.z, c.yaw, TRAFFIC_HALF_EXTENTS);
      samples.push({ id: c.id, x: c.position.x, z: c.position.z, vx: c.vx, vz: c.vz });
    }
    return samples;
  }
}
