import {
  type BufferGeometry,
  Color,
  InstancedMesh,
  type Material,
  Matrix4,
  Vector3,
  Scene,
} from 'three';
import { Tree } from '@dgreenheck/ez-tree';
import {
  createBoulderGeometry,
  createGrassTuftGeometry,
  thinLeafCards,
} from './KallaraForestAssets';
import { KallaraPBRMaterials } from './KallaraPBRMaterials';
import type { QualityPreset } from '../benchmark/PerformanceMonitor';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import { CAMP_SPECS } from './CannibalCampSystem';
import { sampleIslandTerrain, type KallaraBiome, type KallaraRegionId } from './KallaraIslandMap';
import { type HarvestableTree, TREE_HITS, type TreeSource } from '../survival/TreeInteractionSystem';

const CHUNK_SIZE = 128;
const VEG_RADIUS_CHUNKS = 1; // 3x3 active vegetation chunks (384m x 384m)

export type TreeSpecies = 'coastal_pine' | 'old_growth_fir' | 'wetland_willow' | 'highland_spruce' | 'dead_tree';

export function getBiomeVegetationProfile(biome: KallaraBiome, regionId: KallaraRegionId): {
  density: number;
  species: TreeSpecies;
} {
  if (biome === 'ocean' || biome === 'lake') return { density: 0, species: 'coastal_pine' };
  if (regionId === 'northeastern_hostile') return { density: 0.72, species: 'dead_tree' };
  if (biome === 'snow' || regionId === 'northern_highlands') return { density: 0.32, species: 'highland_spruce' };
  if (biome === 'wetland' || regionId === 'western_wetlands') return { density: 0.52, species: 'wetland_willow' };
  if (biome === 'beach' || regionId === 'southern_coast') return { density: 0.28, species: 'coastal_pine' };
  return { density: 0.92, species: 'old_growth_fir' };
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Trees closer than this get the full model. */
const NEAR_TREE_RANGE = 36;
/** How far the player walks before the near trees are picked again. */
const NEAR_REFRESH = 4;
/** Share of the trunk mesh kept far away: ez-tree lists the large branches first, the twigs last. */
const FAR_TRUNK_SHARE = 0.4;
const MAX_NEAR_TREES = 64;

function treeMatrix(t: HarvestableTree, out: Matrix4): Matrix4 {
  return out.makeRotationY(t.yaw).scale(new Vector3(t.scale, t.scale, t.scale)).setPosition(t.x, t.y, t.z);
}

interface VegChunk {
  meshes: InstancedMesh[];
  trunks: InstancedMesh;
  crowns: InstancedMesh;
  trees: Map<string, { tree: HarvestableTree; index: number }>;
  colliders: string[];
}

export class KallaraForestEcosystem implements TreeSource {
  private readonly chunks = new Map<string, VegChunk>();
  private lastChunkKey = '';
  private quality: QualityPreset = 'high';
  private nearTrunks!: InstancedMesh;
  private nearCrowns!: InstancedMesh;
  private nearFrom: { x: number; z: number } | null = null;

  private readonly trunkGeo: BufferGeometry;
  private readonly crownGeo: BufferGeometry;
  private readonly farTrunkGeo: BufferGeometry;
  private readonly farCrownGeo: BufferGeometry;
  private readonly tuftGeo = createGrassTuftGeometry();
  private readonly rockGeo = createBoulderGeometry();
  /** Trunk radius at chest height for a tree of scale 1. */
  private readonly trunkRadius: number;

  readonly materials = new KallaraPBRMaterials();
  private readonly trunkMat: Material;
  /** Set by the game mode: puts back the stump and logs of a tree felled earlier. */
  onFelledTreeLoaded: (tree: HarvestableTree) => void = () => {};

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
    readonly felled: Set<string>,
  ) {
    const near = this.generateTree({ 0: 7, 1: 5, 2: 4, 3: 3 });
    this.trunkGeo = near.branchesMesh.geometry.clone();
    this.crownGeo = near.leavesMesh.geometry.clone();
    this.trunkMat = near.branchesMesh.material as Material;
    // Same seed with fewer sides, so the far tree keeps its silhouette.
    const far = this.generateTree({ 0: 5, 1: 3, 2: 3, 3: 3 });
    this.farTrunkGeo = far.branchesMesh.geometry.clone();
    this.farCrownGeo = thinLeafCards(this.crownGeo);
    const farIndex = this.farTrunkGeo.index!;
    this.farTrunkGeo.setIndex(Array.from(farIndex.array.slice(0, Math.floor((farIndex.count * FAR_TRUNK_SHARE) / 3) * 3)));

    const p = this.trunkGeo.attributes.position;
    let r = 0.3;
    for (let i = 0; i < p.count; i++) {
      const radial = Math.hypot(p.getX(i), p.getZ(i));
      if (p.getY(i) < 3 && radial < 4) r = Math.max(r, radial);
    }
    this.trunkRadius = r * 0.92;

    this.nearTrunks = new InstancedMesh(this.trunkGeo, this.trunkMat, MAX_NEAR_TREES);
    this.nearCrowns = new InstancedMesh(this.crownGeo, this.materials.foliageMat, MAX_NEAR_TREES);
    for (const mesh of [this.nearTrunks, this.nearCrowns]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.scene.add(mesh);
    }
    this.nearTrunks.receiveShadow = true;
  }

  private generateTree(segments: Record<number, number>): Tree {
    const tree = new Tree();
    tree.loadPreset('Oak Medium');
    tree.options.seed = 12345;
    tree.options.branch.segments = segments as typeof tree.options.branch.segments;
    tree.options.leaves.count = 8;
    tree.generate();
    return tree;
  }

  treesNear(x: number, z: number, range: number): HarvestableTree[] {
    const out: HarvestableTree[] = [];
    for (const c of this.chunks.values()) {
      for (const { tree } of c.trees.values()) {
        if (Math.abs(tree.x - x) < range && Math.abs(tree.z - z) < range) out.push(tree);
      }
    }
    return out;
  }

  treeParts(): Array<{ geometry: BufferGeometry; material: Material }> {
    return [
      { geometry: this.trunkGeo, material: this.trunkMat },
      { geometry: this.crownGeo, material: this.materials.foliageMat },
    ];
  }

  fell(tree: HarvestableTree): void {
    this.felled.add(tree.id);
    this.physics.removeCollider(tree.id);
    for (const c of this.chunks.values()) {
      const entry = c.trees.get(tree.id);
      if (!entry) continue;
      const gone = new Matrix4().makeScale(0, 0, 0);
      for (const mesh of [c.trunks, c.crowns]) {
        mesh.setMatrixAt(entry.index, gone);
        mesh.instanceMatrix.needsUpdate = true;
      }
      c.trees.delete(tree.id);
    }
    this.nearFrom = null;
    this.refreshNear(tree.x, tree.z);
  }

  /** Draws the trees around the player at full detail, and hides their far copies meanwhile. */
  private refreshNear(x: number, z: number): void {
    if (this.nearFrom && Math.hypot(x - this.nearFrom.x, z - this.nearFrom.z) < NEAR_REFRESH) return;
    this.nearFrom = { x, z };
    const m = new Matrix4();
    const hidden = new Matrix4().makeScale(0, 0, 0);
    let n = 0;
    for (const chunk of this.chunks.values()) {
      for (const { tree, index } of chunk.trees.values()) {
        const near = n < MAX_NEAR_TREES && Math.hypot(tree.x - x, tree.z - z) < NEAR_TREE_RANGE;
        treeMatrix(tree, m);
        if (near) {
          this.nearTrunks.setMatrixAt(n, m);
          this.nearCrowns.setMatrixAt(n, m);
          n++;
        }
        for (const mesh of [chunk.trunks, chunk.crowns]) {
          mesh.setMatrixAt(index, near ? hidden : m);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
    for (const mesh of [this.nearTrunks, this.nearCrowns]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.nearTrunks.castShadow = this.nearCrowns.castShadow = this.quality !== 'low';
  }

  setQuality(q: QualityPreset): void {
    if (this.quality === q) return;
    this.quality = q;
    for (const key of [...this.chunks.keys()]) this.dropChunk(key);
    this.lastChunkKey = '';
  }

  private dropChunk(key: string): void {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    for (const m of chunk.meshes) {
      this.scene.remove(m);
      m.dispose();
    }
    for (const id of chunk.colliders) this.physics.removeCollider(id);
    this.chunks.delete(key);
  }

  update(playerX: number, playerZ: number): void {
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    const key = `${cx},${cz},${this.quality}`;
    if (key === this.lastChunkKey) {
      this.refreshNear(playerX, playerZ);
      return;
    }
    this.lastChunkKey = key;

    const needed = new Set<string>();
    for (let dz = -VEG_RADIUS_CHUNKS; dz <= VEG_RADIUS_CHUNKS; dz++) {
      for (let dx = -VEG_RADIUS_CHUNKS; dx <= VEG_RADIUS_CHUNKS; dx++) {
        const k = `${cx + dx},${cz + dz}`;
        needed.add(k);
        if (!this.chunks.has(k)) {
          this.buildChunk(cx + dx, cz + dz, k);
        }
      }
    }

    for (const k of [...this.chunks.keys()]) if (!needed.has(k)) this.dropChunk(k);

    this.nearFrom = null;
    this.refreshNear(playerX, playerZ);
  }

  private buildChunk(cx: number, cz: number, key: string): void {
    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;
    const densityMult = this.quality === 'high' ? 1.0 : this.quality === 'medium' ? 0.65 : 0.35;

    const maxTrees = Math.round(48 * densityMult);
    const maxTufts = Math.round(1500 * densityMult);
    const maxRocks = Math.round(28 * densityMult);

    const trunkMesh = new InstancedMesh(this.farTrunkGeo, this.trunkMat, maxTrees);
    const crownMesh = new InstancedMesh(this.farCrownGeo, this.materials.foliageMat, maxTrees);
    const fernMesh = new InstancedMesh(this.tuftGeo, this.materials.fernMat, maxTufts);
    const rockMesh = new InstancedMesh(this.rockGeo, this.materials.rockMat, maxRocks);
    const trees: VegChunk['trees'] = new Map();
    const colliders: string[] = [];

    trunkMesh.castShadow = crownMesh.castShadow = this.quality !== 'low';
    trunkMesh.receiveShadow = true;
    rockMesh.castShadow = rockMesh.receiveShadow = true;
    fernMesh.receiveShadow = true;

    const m = new Matrix4();
    const scaling = new Matrix4();
    let tCount = 0;
    let fCount = 0;
    let rCount = 0;

    for (let i = 0; i < maxTrees * 2 && tCount < maxTrees; i++) {
      const wx = ox + hash2D(cx * 31 + i, cz * 17) * CHUNK_SIZE;
      const wz = oz + hash2D(cx * 19, cz * 43 + i) * CHUNK_SIZE;
      // Keep starting beach clearing (0, 1480) open
      if (Math.hypot(wx, wz - 1480) < 14) continue;

      const s = sampleIslandTerrain(wx, wz);
      const prof = getBiomeVegetationProfile(s.biome, s.regionId);
      if (hash2D(wx, wz) > prof.density) continue;

      // Keep trunks out of the sea, the camps and the wrecks.
      if (s.height < 0.2) continue;
      if (CAMP_SPECS.some((c) => Math.hypot(wx - c.x, wz - c.z) < 9)) continue;
      if (Math.hypot(wx + 14, wz - 1492) < 9 || Math.hypot(wx, wz - 120) < 11) continue;

      const scale = 0.8 + hash2D(wz, wx) * 0.65;
      const yaw = hash2D(wx + 3.1, wz) * Math.PI * 2;
      const id = `tree_${cx}_${cz}_${i}`;
      const tree: HarvestableTree = {
        id, x: wx, y: s.height, z: wz, scale, yaw,
        radius: this.trunkRadius * scale,
        health: TREE_HITS,
        maxHealth: TREE_HITS,
        fallAngle: hash2D(wx, wz) * Math.PI * 2,
      };
      if (this.felled.has(id)) {
        this.onFelledTreeLoaded(tree);
        continue;
      }
      m.makeRotationY(yaw).multiply(scaling.makeScale(scale, scale, scale));
      m.setPosition(wx, s.height, wz);
      trunkMesh.setMatrixAt(tCount, m);
      crownMesh.setMatrixAt(tCount, m);
      this.physics.addStaticCylinder(id, wx, s.height + 3, wz, 3.2, tree.radius);
      colliders.push(id);
      trees.set(id, { tree, index: tCount });
      tCount++;
    }

    const col = new Color();
    for (let i = 0; i < maxTufts; i++) {
      const wx = ox + hash2D(cx * 71 + i, cz * 11) * CHUNK_SIZE;
      const wz = oz + hash2D(cx * 13, cz * 89 + i) * CHUNK_SIZE;
      const s = sampleIslandTerrain(wx, wz);
      if (s.height < 0.6 || s.biome === 'lake') continue;
      if (s.biome === 'beach' && hash2D(wz, wx) > 0.35) continue;
      const sc = 0.7 + hash2D(wx, wz) * 0.8;
      m.makeRotationY(hash2D(wx + 1.7, wz) * Math.PI * 2).multiply(scaling.makeScale(sc, sc, sc));
      m.setPosition(wx, s.height, wz);
      fernMesh.setMatrixAt(fCount, m);
      col.setHSL(0.26 + hash2D(wx, wz) * 0.06, 0.42, 0.2 + hash2D(wz, wx) * 0.12);
      fernMesh.setColorAt(fCount, col);
      fCount++;
    }

    for (let i = 0; i < maxRocks; i++) {
      const wx = ox + hash2D(cx * 53 + i, cz * 29) * CHUNK_SIZE;
      const wz = oz + hash2D(cx * 37, cz * 61 + i) * CHUNK_SIZE;
      const s = sampleIslandTerrain(wx, wz);
      if (s.biome === 'ocean' || Math.hypot(wx, wz - 1480) < 9) continue;
      const sc = 0.6 + hash2D(wx, wz) * 1.1;
      m.makeRotationY(hash2D(wx + 5.3, wz) * Math.PI * 2).multiply(scaling.makeScale(sc * 1.2, sc * 0.75, sc));
      m.setPosition(wx, s.height + sc * 0.25, wz);
      const id = `rock_${cx}_${cz}_${i}`;
      this.physics.addStaticSphere(id, wx, s.height + sc * 0.15, wz, sc * 0.75);
      colliders.push(id);
      rockMesh.setMatrixAt(rCount++, m);
    }

    trunkMesh.count = tCount;
    crownMesh.count = tCount;
    fernMesh.count = fCount;
    rockMesh.count = rCount;
    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    fernMesh.instanceMatrix.needsUpdate = true;
    rockMesh.instanceMatrix.needsUpdate = true;

    // Fixed now, while every tree is in place: near trees are hidden from these meshes later.
    trunkMesh.computeBoundingSphere();
    crownMesh.computeBoundingSphere();
    this.scene.add(trunkMesh, crownMesh, fernMesh, rockMesh);
    const chunkMeshes = [trunkMesh, crownMesh, fernMesh, rockMesh];
    this.chunks.set(key, { meshes: chunkMeshes, trunks: trunkMesh, crowns: crownMesh, trees, colliders });
  }

  dispose(): void {
    for (const key of [...this.chunks.keys()]) this.dropChunk(key);
    for (const mesh of [this.nearTrunks, this.nearCrowns]) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    for (const g of [this.trunkGeo, this.crownGeo, this.farTrunkGeo, this.farCrownGeo, this.tuftGeo, this.rockGeo]) g.dispose();
    this.trunkMat.dispose();
    this.materials.dispose();
  }
}
