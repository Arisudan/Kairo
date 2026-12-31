import {
  type BufferGeometry,
  type Camera,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  Vector3,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap.ts';

export const TREE_HITS = 4;
const LOGS_PER_TREE = 3;

export interface HarvestableTree {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  radius: number;
  health: number;
  maxHealth: number;
  fallAngle: number;
}

export interface CollectibleLog {
  id: string;
  mesh: Mesh;
}

/** The part of the forest that chopping needs. */
export interface TreeSource {
  treesNear(x: number, z: number, range: number): HarvestableTree[];
  /** Removes the standing tree and its collider. */
  fell(tree: HarvestableTree): void;
  treeParts(): Array<{ geometry: BufferGeometry; material: Material }>;
}

interface FallingTree {
  tree: HarvestableTree;
  pivot: Group;
  progress: number;
}

export class TreeInteractionSystem {
  readonly logs: CollectibleLog[] = [];
  private readonly falling: FallingTree[] = [];
  private readonly stumps = new Map<string, Mesh>();
  private readonly logGeo = new CylinderGeometry(0.14, 0.15, 1.35, 8);
  private readonly stumpGeo = new CylinderGeometry(0.92, 1.08, 0.5, 12);
  private readonly logMat = new MeshStandardMaterial({ color: 0x4a3321, roughness: 0.9 });
  private readonly cutMat = new MeshStandardMaterial({ color: 0x9a7448, roughness: 0.92 });
  private readonly dir = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly forest: TreeSource,
    /** Logs the player already took, so they are not handed out again after a reload. */
    private readonly gathered: Set<string>,
  ) {
    this.logGeo.rotateZ(Math.PI / 2);
  }

  /** Nearest trunk under the crosshair within axe reach. */
  getTargetTree(camera: Camera): HarvestableTree | null {
    const o = camera.position;
    camera.getWorldDirection(this.dir);
    const flat = Math.hypot(this.dir.x, this.dir.z);
    if (flat < 0.2) return null;
    const dx = this.dir.x / flat;
    const dz = this.dir.z / flat;
    let best: HarvestableTree | null = null;
    let bestT = 3.4;
    for (const t of this.forest.treesNear(o.x, o.z, 8)) {
      const ex = t.x - o.x;
      const ez = t.z - o.z;
      const along = ex * dx + ez * dz;
      const off = Math.abs(ex * dz - ez * dx);
      if (along < 0 || off > t.radius) continue;
      const hit = along - Math.sqrt(t.radius * t.radius - off * off);
      const y = o.y + (this.dir.y / flat) * hit;
      if (hit < bestT && y > t.y - 0.2 && y < t.y + 6) {
        best = t;
        bestT = hit;
      }
    }
    return best;
  }

  /** Returns true when this blow brings the tree down. */
  strikeTree(tree: HarvestableTree): boolean {
    if (tree.health <= 0) return false;
    tree.health -= 1;
    if (tree.health > 0) return false;
    this.forest.fell(tree);
    const pivot = new Group();
    pivot.position.set(tree.x, tree.y, tree.z);
    const body = new Group();
    body.rotation.y = tree.yaw - tree.fallAngle;
    body.scale.setScalar(tree.scale);
    for (const p of this.forest.treeParts()) {
      const m = new Mesh(p.geometry, p.material);
      m.castShadow = true;
      body.add(m);
    }
    pivot.add(body);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = tree.fallAngle;
    this.scene.add(pivot);
    this.falling.push({ tree, pivot, progress: 0 });
    this.addStump(tree);
    return true;
  }

  /** Called when a chunk holding an already felled tree streams back in. */
  restoreFelled(tree: HarvestableTree): void {
    if (this.stumps.has(tree.id)) return;
    this.addStump(tree);
    this.spawnLogs(tree);
  }

  private addStump(tree: HarvestableTree): void {
    const stump = new Mesh(this.stumpGeo, [this.logMat, this.cutMat, this.logMat]);
    stump.scale.set(tree.radius, 1, tree.radius);
    stump.position.set(tree.x, tree.y + 0.15, tree.z);
    stump.castShadow = stump.receiveShadow = true;
    this.scene.add(stump);
    this.stumps.set(tree.id, stump);
  }

  getNearbyLog(playerPos: Vector3): CollectibleLog | null {
    return this.logs.find((l) => l.mesh.position.distanceTo(playerPos) < 2.6) ?? null;
  }

  collectLog(log: CollectibleLog): boolean {
    const i = this.logs.indexOf(log);
    if (i < 0) return false;
    this.logs.splice(i, 1);
    this.gathered.add(log.id);
    this.scene.remove(log.mesh);
    return true;
  }

  update(dt: number): void {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.progress += dt * 0.5;
      const ease = Math.min(1, f.progress) ** 2.4;
      f.pivot.rotation.x = ease * Math.PI * 0.49;
      // Once down, the trunk settles into the undergrowth and leaves the logs.
      if (f.progress > 1.3) f.pivot.position.y -= dt * 3;
      if (f.progress > 2.2) {
        this.scene.remove(f.pivot);
        this.falling.splice(i, 1);
        this.spawnLogs(f.tree);
      }
    }
  }

  private spawnLogs(tree: HarvestableTree): void {
    for (let i = 0; i < LOGS_PER_TREE; i++) {
      const id = `${tree.id}_log_${i}`;
      if (this.gathered.has(id)) continue;
      const dist = tree.radius + 0.9 + i * 0.8;
      const x = tree.x + Math.sin(tree.fallAngle) * dist;
      const z = tree.z + Math.cos(tree.fallAngle) * dist;
      const mesh = new Mesh(this.logGeo, this.logMat);
      mesh.position.set(x, sampleIslandTerrain(x, z).height + 0.13, z);
      mesh.rotation.y = tree.fallAngle + i * 0.2;
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.logs.push({ id, mesh });
    }
  }

  dispose(): void {
    for (const f of this.falling) this.scene.remove(f.pivot);
    for (const s of this.stumps.values()) this.scene.remove(s);
    for (const l of this.logs) this.scene.remove(l.mesh);
    this.falling.length = this.logs.length = 0;
    this.stumps.clear();
    for (const d of [this.logGeo, this.stumpGeo, this.logMat, this.cutMat]) d.dispose();
  }
}
