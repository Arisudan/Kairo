/** Loads the licensed props after the game is playable and sets them out. */
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PARKED_BIKES, ROAD_PROPS, TREES } from '../../data/sceneryPlan.ts';
import { terrainHeight } from './terrain.ts';

const GROUND = 0.16;
type Spot = [x: number, z: number, yaw: number];

/** Metres apart at which two copies are drawn separately, so that the far one can be left out. */
const APART = 90;

/** Sorts places into neighbourhoods: each place is within `APART` of another in its own. */
export function neighbourhoods(spots: readonly Spot[]): Spot[][] {
  const groups: Spot[][] = [];
  for (const spot of spots) {
    const near = groups.filter((g) => g.some(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) < APART));
    for (const g of near) groups.splice(groups.indexOf(g), 1);
    groups.push([...near.flat(), spot]);
  }
  return groups;
}

/** One instanced mesh per part of `model`, so any number of copies costs the same draw calls. */
function scatter(model: Object3D, spots: Spot[], shadows: boolean): Group {
  const group = new Group();
  model.updateMatrixWorld(true);
  const up = new Vector3(0, 1, 0);
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mesh = new InstancedMesh(o.geometry, o.material, spots.length);
    spots.forEach(([x, z, yaw], i) => {
      const at = new Matrix4().compose(new Vector3(x, GROUND + terrainHeight(x, z), z),
        new Quaternion().setFromAxisAngle(up, yaw), new Vector3(1, 1, 1));
      mesh.setMatrixAt(i, at.multiply(o.matrixWorld));
    });
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}

export class Scenery {
  readonly group = new Group();

  /** A prop that fails to load is left out; the game plays the same without it. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    this.group.name = 'Scenery';
    const model = async (name: string) => (await loader.loadAsync(`${base}/models/props/${name}.glb`)).scene;
    await Promise.all([
      model('trees').then((pack) => {
        for (const [name, spots] of Object.entries(TREES)) {
          const tree = pack.getObjectByName(name);
          const placed = spots.map(([x, z], i): Spot => [x, z, i * 2.4]);
          if (tree) for (const near of neighbourhoods(placed)) this.group.add(scatter(tree, near, true));
        }
      }),
      model('motorbike').then((bike) => {
        for (const near of neighbourhoods(PARKED_BIKES)) this.group.add(scatter(bike, near, true));
      }),
      model('roadworks').then((pack) => {
        for (const name of new Set(ROAD_PROPS.map(([n]) => n))) {
          const prop = pack.getObjectByName(name);
          const spots: Spot[] = ROAD_PROPS.filter(([n]) => n === name).map(([, x, z, yaw]) => [x, z, yaw]);
          if (prop) for (const near of neighbourhoods(spots)) this.group.add(scatter(prop, near, false));
        }
      }),
    ].map((task) => task.catch((error) => console.warn('KAIRO: a prop did not load', error))));
  }
}
