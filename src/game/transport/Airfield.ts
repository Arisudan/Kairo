import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STANDS, STAND_Z } from '../../data/airportPlan.ts';
import { AirportOps, type FlightState } from './AirportOps.ts';

const GROUND = 0.17;

/** The aircraft at KAIRO Airport: two parked at gates and one flying its round. */
export class Airfield {
  readonly group = new Group();
  private readonly ops = new AirportOps();
  private readonly planes: Group[] = [];
  flight: FlightState | null = null;

  constructor() {
    this.group.name = 'Airfield';
    // Parked on the outer stands; the last one is the flyer, which starts at the middle gate.
    for (const x of [STANDS[0], STANDS[2], STANDS[1]]) {
      const plane = new Group();
      plane.position.set(x, GROUND, STAND_Z);
      plane.rotation.order = 'YXZ';
      this.planes.push(plane);
      this.group.add(plane);
    }
  }

  /** If the model fails to load, plain stand-ins are used. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    let model: Object3D;
    try {
      model = (await loader.loadAsync(`${base}/models/vehicles/airliner.glb`)).scene;
    } catch (error) {
      console.warn('KAIRO: using a placeholder aircraft', error);
      model = new Mesh(new BoxGeometry(3.5, 3.5, 32).translate(0, 3.3, 0), new MeshStandardMaterial({ color: 0xf5f5f0 }));
    }
    model.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    });
    for (const plane of this.planes) plane.add(model.clone(true));
  }

  update(dt: number, person?: { x: number; z: number }) {
    const flight = this.ops.update(dt, person);
    this.flight = flight;
    const plane = this.planes[this.planes.length - 1];
    plane.visible = flight.visible;
    plane.position.set(flight.x, GROUND + flight.y, flight.z);
    // The model's nose is +Z, so raising it is a negative turn about X.
    plane.rotation.set(-flight.pitch, flight.yaw, 0);
    const gear = plane.getObjectByName('Gear');
    if (gear) gear.visible = flight.gearDown;
  }
}
