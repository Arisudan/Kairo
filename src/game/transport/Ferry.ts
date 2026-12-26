import { Group, Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildFerry } from '../world/Districts.ts';
import type { Gangway } from './RideManager';
import { ferryBerth, FERRY_GANGWAY } from './TransportManager.ts';
import type { IslandId } from '../map/mapModel';

/** How far a gangway turns from resting on the pier to standing upright at the rail. */
const DOWN = -Math.atan2(FERRY_GANGWAY.hinge.y - FERRY_GANGWAY.foot.y, FERRY_GANGWAY.foot.x - FERRY_GANGWAY.hinge.x);
const UP = 1.5;

/** The boat as it is drawn: the authored model, or boxes until it has loaded. */
export class Ferry {
  readonly group = new Group();
  private gangways: { node: Object3D; side: number }[] = [];
  private gangway: Gangway = { side: -1, down: 1 };

  constructor() {
    this.group.name = 'Ferry';
    this.use(buildFerry());
  }

  /** Swaps the boxes for the model; if it fails to load the boxes stay. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    try {
      this.use((await loader.loadAsync(`${base}/models/vehicles/ferry.glb`)).scene);
    } catch (error) {
      console.warn('KAIRO: keeping the placeholder ferry', error);
    }
  }

  /** Ties up at an island, gangway down, ready to leave for the other one. */
  moor(island: IslandId) {
    const { vehicle, gangway } = ferryBerth(island);
    this.place(vehicle, gangway);
  }

  place(vehicle: { x: number; z: number; yaw: number }, gangway: Gangway) {
    this.group.position.set(vehicle.x, 0, vehicle.z);
    this.group.rotation.y = vehicle.yaw;
    this.gangway = gangway;
    for (const { node, side } of this.gangways) {
      const down = side === gangway.side ? gangway.down : 0;
      node.rotation.set(0, 0, side * (UP + (DOWN - UP) * down));
    }
  }

  private use(model: Object3D) {
    const gangways = ['Ferry_Gangway_Left', 'Ferry_Gangway_Right'].map((name) => model.getObjectByName(name));
    if (gangways.some((g) => !g)) throw new Error('ferry model is missing a gangway');
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const glass = (o.material as MeshStandardMaterial).transparent;
      o.castShadow = !glass;
      o.receiveShadow = !glass;
    });
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as MeshStandardMaterial).dispose();
    });
    this.group.clear();
    this.group.add(model);
    this.gangways = gangways.map((node) => ({ node: node!, side: Math.sign(node!.position.x) }));
    this.place({ x: this.group.position.x, z: this.group.position.z, yaw: this.group.rotation.y }, this.gangway);
  }
}
