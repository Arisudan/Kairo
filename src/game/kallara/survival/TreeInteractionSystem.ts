import {
  Camera,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import type { HarvestableTree } from '../world/KallaraSliceWorld';

export class TreeInteractionSystem {
  private readonly raycaster = new Raycaster();
  private readonly center = new Vector2(0, 0);

  constructor(
    private readonly physics: KallaraPhysics,
    private readonly onLog: (x: number, z: number) => void,
  ) {}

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
      this.onLog(tree.x + Math.sin(tree.fallAngle) * dist, tree.z + Math.cos(tree.fallAngle) * dist);
    }
  }

  /** Restores a tree felled in an earlier session; its logs are saved separately. */
  restoreFelled(tree: HarvestableTree): void {
    if (tree.felled) return;
    tree.felled = true;
    tree.health = 0;
    tree.logsSpawned = true;
    this.physics.removeCollider(tree.id);
    tree.group.removeFromParent();
  }

}
