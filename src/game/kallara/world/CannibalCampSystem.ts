import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  Vector3,
} from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics.ts';
import { sampleIslandTerrain } from './KallaraIslandMap.ts';

export interface CannibalCamp {
  id: string;
  name: string;
  position: Vector3;
  discovered: boolean;
  group: Group;
}

/** All on dry ground, clear of the river mouth west of the landing beach. */
export const CAMP_SPECS: Array<{ id: string; name: string; x: number; z: number }> = [
  { id: 'camp_south_ridge', name: 'Southern Ridge Outpost', x: 22, z: 1396 },
  { id: 'camp_east_clearing', name: 'Eastern Hunting Camp', x: 62, z: 1420 },
  { id: 'camp_inland_village', name: 'Inland Tribal Settlement', x: 60, z: 1330 },
];

export class CannibalCampSystem {
  readonly camps: CannibalCamp[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
  ) {
    this.spawnInitialCamps();
  }

  private spawnInitialCamps(): void {
    const woodMat = new MeshStandardMaterial({ color: 0x4a3320, roughness: 0.9 });
    const stoneMat = new MeshStandardMaterial({ color: 0x55585c, roughness: 0.95 });
    const effigyMat = new MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.85 });
    const hutGeo = new CylinderGeometry(0.1, 1.4, 2.2, 6);
    const fireRingGeo = new CylinderGeometry(0.7, 0.8, 0.25, 8);
    const effigyGeo = new BoxGeometry(0.18, 2.4, 0.18);
    const crateGeo = new BoxGeometry(0.7, 0.55, 0.55);
    this.disposables.push(woodMat, stoneMat, effigyMat, hutGeo, fireRingGeo, effigyGeo, crateGeo);

    for (const spec of CAMP_SPECS) {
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

      const crate = new Mesh(crateGeo, woodMat);
      crate.position.set(-1.5, 0.28, 2.0);
      crate.castShadow = true;

      // Stand each prop on the ground below it, not on the camp centre's height.
      for (const prop of [hut, fireRing, effigy, crate]) {
        prop.position.y += sampleIslandTerrain(spec.x + prop.position.x, spec.z + prop.position.z).height - y - 0.05;
      }
      this.physics.addStaticCylinder(`${spec.id}_hut`, spec.x - 2.4, y + 1.1, spec.z - 1.8, 1.3, 1.2);
      this.physics.addStaticCylinder(`${spec.id}_effigy`, spec.x + 2.6, y + 1.2, spec.z + 1.4, 1.4, 0.14);
      this.physics.addStaticCylinder(`${spec.id}_fire`, spec.x, y + 0.12, spec.z, 0.35, 0.75);
      this.physics.addStaticBox(`${spec.id}_crate`, spec.x - 1.5, y + 0.28, spec.z + 2.0, 0.35, 0.4, 0.28);

      group.add(hut, fireRing, effigy, crate);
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
