/**
 * Licensed models laid over ground that already works without them: modular road deck on the
 * bridges, and the underground station with its tunnel, fetched when the player comes near.
 */
import { DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CARGO_ROAD } from '../../data/portPlan.ts';
import { STATION, TUNNEL } from '../../data/undergroundPlan.ts';
import { BRIDGE } from './land.ts';

const FLOOR = 0.19;
/** The deck model: its length, its width and how high its road surface is. */
const DECK = { length: 10, width: 10.6, top: 0.2 };
/** How near the player must be for the station to be fetched. */
const NEAR = 150;

type Loader = Pick<GLTFLoader, 'loadAsync'>;

export class ImportedDressing {
  readonly group = new Group();
  private source: { loader: Loader; base: string } | null = null;
  private fetched = false;

  async load(loader: Loader, base: string) {
    this.source = { loader, base };
    try {
      await this.roads();
    } catch (error) {
      console.warn('KAIRO: keeping the plain bridge decks', error);
    }
  }

  private async roads() {
    const { loader, base } = this.source!;
    const scene = (await loader.loadAsync(`${base}/models/rail/road.glb`)).scene;
    const deck = scene.getObjectByName('Deck') as Mesh;
    const places: Matrix4[] = [];
    const up = new Vector3(0, 1, 0);
    // The last stretch of the island bridge is the island platform beside it, not road.
    for (const { minX, maxX, minZ, maxZ } of [...BRIDGE.slice(0, 3), ...CARGO_ROAD]) {
      const eastWest = maxX - minX > maxZ - minZ;
      const long = eastWest ? maxX - minX : maxZ - minZ;
      const wide = eastWest ? maxZ - minZ : maxX - minX;
      const count = Math.ceil(long / DECK.length);
      const step = long / count;
      for (let i = 0; i < count; i++) {
        const along = (i + 0.5) * step;
        places.push(new Matrix4().compose(
          new Vector3(eastWest ? minX + along : (minX + maxX) / 2, FLOOR + 0.02 - DECK.top, eastWest ? (minZ + maxZ) / 2 : minZ + along),
          new Quaternion().setFromAxisAngle(up, eastWest ? Math.PI / 2 : 0),
          new Vector3(wide / DECK.width, 1, step / DECK.length),
        ));
      }
    }
    const mesh = new InstancedMesh(deck.geometry, deck.material, places.length);
    places.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.name = 'BridgeDecks';
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Fetches the station the first time the player comes within reach of it. */
  update(at: { x: number; z: number }) {
    if (this.fetched || !this.source || Math.hypot(at.x - (STATION.x + 50), at.z - STATION.z) > NEAR) return;
    this.fetched = true;
    void this.station().catch((error) => console.warn('KAIRO: the underground station did not load', error));
  }

  private async station() {
    const { loader, base } = this.source!;
    const [station, tunnel] = await Promise.all(['station', 'tunnel'].map(async (name) =>
      (await loader.loadAsync(`${base}/models/rail/${name}.glb`)).scene));
    // Its light is painted on, and only inner faces are drawn, so the camera sees in from above.
    station!.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const map = (o.material as MeshStandardMaterial).map;
      o.material = new MeshBasicMaterial({ map, color: map ? 0xffffff : 0x55514c });
    });
    station!.position.set(STATION.x, FLOOR, STATION.z);
    station!.rotation.y = -Math.PI / 2;
    tunnel!.traverse((o) => {
      if (o instanceof Mesh) (o.material as MeshStandardMaterial).side = DoubleSide;
    });
    tunnel!.position.set(TUNNEL.x, FLOOR + 0.3, TUNNEL.z);
    tunnel!.rotation.y = Math.PI / 2;
    tunnel!.scale.setScalar(TUNNEL.scale);
    this.group.add(station!, tunnel!);
  }
}
