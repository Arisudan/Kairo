import {
  Camera,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';
import type { HarvestableTree } from '../world/KallaraSliceWorld';

export interface CollectibleLog {
  id: string;
  mesh: Mesh;
  collected: boolean;
}

export class TreeInteractionSystem {
  private readonly raycaster = new Raycaster();
  private readonly center = new Vector2(0, 0);
  private readonly logs: CollectibleLog[] = [];
  private readonly logGeo = new CylinderGeometry(0.14, 0.15, 1.35, 8);
  private readonly logMat = new MeshStandardMaterial({ color: 0x4a3321, roughness: 0.9 });

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
  ) {
    this.logGeo.rotateZ(Math.PI / 2);
  }

  getTargetTree(camera: Camera, trees: HarvestableTree[]): HarvestableTree | null {
    this.raycaster.setFromCamera(this.center, camera);
    this.raycaster.far = 3.4;
    const candidates = trees.filter((t) => !t.felled).map((t) => t.group);
    const hits = this.raycaster.intersectObjects(candidates, true);
    if (hits.length === 0) return null;
    const treeId = hits[0].object.userData.treeId as string | undefined;
    if (!treeId) return null;
    return trees.find((t) => t.id === treeId) ?? null;
  }

  strikeTree(tree: HarvestableTree): boolean {
    if (tree.felled) return false;
    tree.health -= 1;
    tree.shakeTimer = 0.18;
    if (tree.health <= 0) {
      tree.felled = true;
      this.physics.removeCollider(tree.id);
      return true;
    }
    return false;
  }

  getNearbyLog(playerPos: Vector3): CollectibleLog | null {
    for (const log of this.logs) {
      if (log.collected) continue;
      if (log.mesh.position.distanceTo(playerPos) < 2.6) {
        return log;
      }
    }
    return null;
  }

  collectLog(log: CollectibleLog): boolean {
    if (log.collected) return false;
    log.collected = true;
    log.mesh.visible = false;
    this.scene.remove(log.mesh);
    return true;
  }

  update(dt: number, trees: HarvestableTree[]): void {
    for (const tree of trees) {
      if (tree.shakeTimer > 0) {
        tree.shakeTimer = Math.max(0, tree.shakeTimer - dt);
        tree.group.rotation.z = Math.sin(tree.shakeTimer * 45) * 0.04;
      } else if (!tree.felled) {
        tree.group.rotation.z = 0;
      }

      if (tree.felled && tree.fallProgress < 1) {
        tree.fallProgress = Math.min(1, tree.fallProgress + dt * 0.85);
        const ease = tree.fallProgress * tree.fallProgress;
        tree.group.rotation.order = 'YXZ';
        tree.group.rotation.y = tree.fallAngle;
        tree.group.rotation.x = ease * (Math.PI * 0.48);

        if (tree.fallProgress >= 1 && !tree.logsSpawned) {
          tree.logsSpawned = true;
          this.spawnLogsForTree(tree);
        }
      }
    }
  }

  private spawnLogsForTree(tree: HarvestableTree): void {
    for (let i = 0; i < 3; i++) {
      const dist = 1.6 + i * 1.4;
      const lx = tree.x + Math.sin(tree.fallAngle) * dist;
      const lz = tree.z + Math.cos(tree.fallAngle) * dist;
      const ly = sampleIslandTerrain(lx, lz).height + 0.15;
      const mesh = new Mesh(this.logGeo, this.logMat);
      mesh.position.set(lx, ly, lz);
      mesh.rotation.y = tree.fallAngle + i * 0.2;
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.logs.push({ id: `${tree.id}_log_${i}`, mesh, collected: false });
    }
  }

  dispose(): void {
    this.logGeo.dispose();
    this.logMat.dispose();
  }
}
