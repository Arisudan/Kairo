/**
 * Fishing boats moored in the cargo port basin, one between each pair of finger piers. Each boat is
 * the authored GLB (`models/vehicles/boats/fishing_boat.glb`) once it loads; until then, and if the
 * file is missing, a procedural boat of boxes stands in. Length runs along z, as the piers do.
 */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BASIN } from './CargoPortConcept.ts';

const GROUND = 0.155;
const WHITE = 0xf5f5f0, RED = 0xc4452f;

/** One mooring per gap between the finger piers, centred on the basin's middle. */
export const PORT_BOATS = BASIN.piers.slice(0, -1).map((x) => ({ x: x + BASIN.width + 3.8, z: (BASIN.minZ + BASIN.maxZ) / 2 - 0.5 }));

function box(color: number, w: number, h: number, l: number, y: number) {
  const mesh = new Mesh(new BoxGeometry(w, h, l), new MeshStandardMaterial({ color }));
  mesh.position.y = y;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** The placeholder boat: a white hull with a red sheer strake. */
function placeholder(): Group {
  const boat = new Group();
  boat.add(box(WHITE, 1.6, 1, 7, GROUND + 0.2), box(RED, 1.62, 0.25, 7.05, GROUND + 0.225));
  boat.name = 'PortBoatPlaceholder';
  return boat;
}

export class PortBoats {
  readonly group = new Group();
  private warned = false;

  constructor() {
    this.group.name = 'PortBoats';
    for (const spot of PORT_BOATS) this.place(placeholder(), spot);
  }

  /** Swaps the placeholders for the authored boat; if it fails to load the placeholders stay. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
    try {
      const model = (await loader.loadAsync(`${base}/models/vehicles/boats/fishing_boat.glb`)).scene;
      for (const old of [...this.group.children]) {
        old.traverse((o) => {
          if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); }
        });
      }
      this.group.clear();
      for (const spot of PORT_BOATS) this.place(model.clone(true), spot);
    } catch (error) {
      if (!this.warned) console.warn('KAIRO: keeping the placeholder port boats', error);
      this.warned = true;
    }
  }

  private place(boat: Object3D, spot: { x: number; z: number }) {
    boat.position.set(spot.x, 0, spot.z);
    this.group.add(boat);
  }
}
