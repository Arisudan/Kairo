/** Looking out from the driver's seat: which car's cabin is up, and putting everything back after. */
import type { Object3D } from 'three';
import type { TrafficCar } from '../TrafficManager';
import { CarInterior } from './CarInterior';

/** What the view needs of the camera: a seat to look out from, and a level look on leaving it. */
export type CabCamera = {
  cab: { x: number; y: number; z: number; yaw: number } | null;
  cabOutside: boolean;
  resetCabLook(pitch?: number): void;
};

export class DriverView {
  /** What the player last chose; it carries over to the next car they drive. */
  wanted = false;
  private cabin: { car: TrafficCar; inside: CarInterior } | null = null;
  /** The minimap, for the middle of the dashboard; set once the map exists. */
  mapCanvas: HTMLCanvasElement | null = null;

  private readonly scene: Object3D;
  private readonly camera: CabCamera;

  constructor(scene: Object3D, camera: CabCamera) {
    this.scene = scene;
    this.camera = camera;
  }

  /** True while a cabin stands in for the outside of a car. */
  get active() {
    return this.cabin !== null;
  }

  toggle() {
    this.wanted = !this.wanted;
  }

  /** `car` is the one being driven, or null on foot or away from Adventure Mode. `steer` is right positive. */
  update(dt: number, car: TrafficCar | null, speed: number, steer: number, mapChanged = false) {
    const want = this.wanted ? car : null;
    if (this.cabin && this.cabin.car !== want) {
      this.cabin.car.group.visible = true;
      this.cabin.inside.dispose();
      this.cabin = null;
      this.camera.cab = null;
      // The train's cab shares this look, so hand it back level.
      this.camera.resetCabLook();
    }
    if (!want) return;
    if (!this.cabin) {
      this.cabin = { car: want, inside: new CarInterior(want.kind, this.mapCanvas ?? undefined) };
      this.scene.add(this.cabin.inside.group);
      // A little down, to take in the wheel and the instruments.
      this.camera.resetCabLook(0.27);
    }
    const { inside } = this.cabin;
    want.group.visible = false;
    inside.group.position.copy(want.position);
    inside.group.rotation.y = want.yaw;
    inside.update(dt, speed, steer, mapChanged);
    const { eye } = inside.spec;
    const cos = Math.cos(want.yaw);
    const sin = Math.sin(want.yaw);
    this.camera.cabOutside = false;
    this.camera.cab = { x: want.position.x + eye.x * cos + eye.z * sin, y: want.position.y + eye.y, z: want.position.z - eye.x * sin + eye.z * cos, yaw: want.yaw };
  }
}
