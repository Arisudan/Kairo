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

export interface ShelterBlueprint {
  group: Group;
  logsInserted: number;
  requiredLogs: number;
  completed: boolean;
  position: Vector3;
}

export class ShelterSystem {
  placementMode = false;
  readonly ghostGroup = new Group();
  readonly shelters: ShelterBlueprint[] = [];
  private readonly ghostMat = new MeshStandardMaterial({
    color: 0x38d975,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  private readonly woodMat = new MeshStandardMaterial({ color: 0x4d3522, roughness: 0.92 });
  private readonly roofGeo = new BoxGeometry(2.6, 0.14, 2.2);
  private readonly postGeo = new CylinderGeometry(0.08, 0.09, 1.8, 6);
  private placementValid = true;

  constructor(private readonly scene: Scene) {
    this.buildVisual(this.ghostGroup, this.ghostMat);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
  }

  private buildVisual(target: Group, mat: MeshStandardMaterial): void {
    const postPositions: Array<[number, number, number]> = [
      [-1.1, 0.9, -0.9],
      [1.1, 0.9, -0.9],
      [-1.1, 0.65, 0.9],
      [1.1, 0.65, 0.9],
    ];
    for (const [x, y, z] of postPositions) {
      const p = new Mesh(this.postGeo, mat);
      p.position.set(x, y, z);
      target.add(p);
    }
    const roof = new Mesh(this.roofGeo, mat);
    roof.position.set(0, 1.55, 0);
    roof.rotation.x = 0.22;
    target.add(roof);
  }

  togglePlacementMode(): boolean {
    this.placementMode = !this.placementMode;
    this.ghostGroup.visible = this.placementMode;
    return this.placementMode;
  }

  updateGhost(playerPos: Vector3, yaw: number): void {
    if (!this.placementMode) return;
    const dist = 3.8;
    const x = playerPos.x - Math.sin(yaw) * dist;
    const z = playerPos.z - Math.cos(yaw) * dist;
    const y = sampleIslandTerrain(x, z).height;
    this.ghostGroup.position.set(x, y, z);
    this.ghostGroup.rotation.y = yaw;

    // Validate: not underwater / not too steep
    this.placementValid = y > -0.15;
    this.ghostMat.color.setHex(this.placementValid ? 0x38d975 : 0xe04848);
  }

  placeBlueprint(): boolean {
    if (!this.placementMode || !this.placementValid) return false;
    const group = new Group();
    group.position.copy(this.ghostGroup.position);
    group.rotation.copy(this.ghostGroup.rotation);

    const bpMat = new MeshStandardMaterial({
      color: 0x56b4e9,
      transparent: true,
      opacity: 0.35,
      wireframe: true,
    });
    this.buildVisual(group, bpMat);
    this.scene.add(group);

    this.shelters.push({
      group,
      logsInserted: 0,
      requiredLogs: 4,
      completed: false,
      position: group.position.clone(),
    });

    this.placementMode = false;
    this.ghostGroup.visible = false;
    return true;
  }

  getNearbyIncompleteShelter(playerPos: Vector3): ShelterBlueprint | null {
    for (const s of this.shelters) {
      if (!s.completed && s.position.distanceTo(playerPos) < 3.4) {
        return s;
      }
    }
    return null;
  }

  insertLog(shelter: ShelterBlueprint): boolean {
    if (shelter.completed) return false;
    shelter.logsInserted += 1;
    if (shelter.logsInserted >= shelter.requiredLogs) {
      shelter.completed = true;
      shelter.group.clear();
      this.buildVisual(shelter.group, this.woodMat);
    }
    return true;
  }

  dispose(): void {
    this.ghostMat.dispose();
    this.woodMat.dispose();
    this.roofGeo.dispose();
    this.postGeo.dispose();
  }
}
