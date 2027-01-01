import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Vector3,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';
import { CAMP_PROPS } from './campProps';

export interface CannibalCamp {
  id: string;
  name: string;
  position: Vector3;
  discovered: boolean;
  group: Group;
}

export class CannibalCampSystem {
  readonly camps: CannibalCamp[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(private readonly scene: Scene) {
    this.spawnInitialCamps();
  }

  private spawnInitialCamps(): void {
    const campSpecs: Array<{ id: string; name: string; x: number; z: number }> = [
      { id: 'camp_south_ridge', name: 'Southern Ridge Outpost', x: 39, z: 1340 },
      { id: 'camp_east_clearing', name: 'Eastern Hunting Camp', x: 46, z: 1410 },
      { id: 'camp_inland_village', name: 'Inland Tribal Settlement', x: 24, z: 1271 },
    ];

    const woodMat = new MeshStandardMaterial({ color: 0x4a3320, roughness: 0.9 });
    const stoneMat = new MeshStandardMaterial({ color: 0x55585c, roughness: 0.95 });
    const effigyMat = new MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.85 });
    const hutGeo = new CylinderGeometry(0.1, 1.4, 2.2, 6);
    const fireRingGeo = new CylinderGeometry(0.7, 0.8, 0.25, 8);
    const effigyGeo = new BoxGeometry(0.18, 2.4, 0.18);
    this.disposables.push(woodMat, stoneMat, effigyMat, hutGeo, fireRingGeo, effigyGeo);

    for (const spec of campSpecs) {
      const y = sampleIslandTerrain(spec.x, spec.z).height;
      const group = new Group();
      group.position.set(spec.x, y, spec.z);

      const hut = new Mesh(hutGeo, woodMat);
      hut.position.set(-2.4, 1.1, -1.8);
      hut.castShadow = true;

      const fireRing = new Mesh(fireRingGeo, stoneMat);
      fireRing.position.set(0, 0.12, 0);

      const effigy = new Mesh(effigyGeo, effigyMat);
      effigy.position.set(2.6, 1.2, 1.4);
      effigy.castShadow = true;

      group.add(hut, fireRing, effigy);
      this.scene.add(group);

      this.camps.push({
        id: spec.id,
        name: spec.name,
        position: new Vector3(spec.x, y, spec.z),
        discovered: false,
        group,
      });
    }
  }

  /** Stands the props in every camp once their models have arrived. */
  furnish(props: Map<string, Group>): void {
    for (const camp of this.camps) {
      for (const [name, x, z, yaw] of CAMP_PROPS) {
        const model = props.get(name);
        if (!model) continue;
        const prop = model.clone();
        const ground = sampleIslandTerrain(camp.position.x + x, camp.position.z + z).height;
        prop.position.set(x, ground - camp.position.y, z);
        prop.rotation.y = yaw;
        camp.group.add(prop);
      }
    }
  }

  update(playerPos: Vector3): CannibalCamp | null {
    for (const camp of this.camps) {
      if (!camp.discovered && camp.position.distanceTo(playerPos) <= 18) {
        camp.discovered = true;
        return camp;
      }
    }
    return null;
  }

  dispose(): void {
    for (const c of this.camps) this.scene.remove(c.group);
    this.camps.length = 0;
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
