import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  Scene,
} from 'three';
import { Tree } from '@dgreenheck/ez-tree';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createBoulderGeometry,
  createFernClusterGeometry,
} from './KallaraForestAssets';
import { createRecursiveTreeGeometry } from './KallaraSylvaTreeGen';
import { KallaraPBRMaterials } from './KallaraPBRMaterials';
import type { QualityPreset } from '../benchmark/PerformanceMonitor';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import { sampleIslandTerrain, type KallaraBiome, type KallaraRegionId } from './KallaraIslandMap';
import type { HarvestableTree } from './KallaraSliceWorld';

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

interface VegChunk {
  meshes: InstancedMesh[];
}

export class KallaraForestEcosystem {
  readonly harvestableTrees: HarvestableTree[] = [];
  private readonly chunks = new Map<string, VegChunk>();
  private lastChunkKey = '';
  private quality: QualityPreset = 'high';

  private trunkGeo: BufferGeometry;
  private crownGeo: BufferGeometry;
  private fernGeo: BufferGeometry;
  private rockGeo: BufferGeometry;
  private fallenGeo: BufferGeometry | null = null;
  private floorGeo: BufferGeometry | null = null;

  readonly materials = new KallaraPBRMaterials();
  private ezBarkMat: Material | null = null;
  private get trunkMat() { return this.ezBarkMat ?? this.materials.barkMat; }
  private get crownMat() { return this.materials.foliageMat; }
  private get fernMat() { return this.materials.fernMat; }
  private get rockMat() { return this.materials.rockMat; }

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
  ) {
    const ezTree = new Tree();
    ezTree.loadPreset('Oak Medium');
    ezTree.options.seed = 12345;
    ezTree.options.branch.segments = { 0: 7, 1: 5, 2: 4, 3: 3 };
    ezTree.options.leaves.count = 8;
    ezTree.generate();
    this.trunkGeo = ezTree.branchesMesh.geometry.clone();
    this.crownGeo = ezTree.leavesMesh.geometry.clone();
    this.ezBarkMat = ezTree.branchesMesh.material as Material;
    this.fernGeo = createFernClusterGeometry();
    this.rockGeo = createBoulderGeometry();
  }

  async loadGLBAssets(baseUrl = '/Kairo'): Promise<void> {
    const loader = new GLTFLoader();
    const extractMerged = async (file: string): Promise<BufferGeometry | null> => {
      try {
        const gltf = await loader.loadAsync(`${baseUrl}/models/kallara/${file}`);
        const geos: BufferGeometry[] = [];
        gltf.scene.traverse((obj) => {
          const m = obj as Mesh;
          if (m.isMesh && m.geometry) {
            const g = m.geometry.clone();
            m.updateWorldMatrix(true, false);
            g.applyMatrix4(m.matrixWorld);
            geos.push(g);
          }
        });
        if (geos.length === 0) return null;
        const merged = mergeGeometries(geos, false);
        geos.forEach((g) => g.dispose());
        return merged;
      } catch {
        return null;
      }
    };

    const [fern, rock, fallen, floor, broadleaf] = await Promise.all([
      extractMerged('kallara_fern.glb'),
      extractMerged('kallara_moss_rock.glb'),
      extractMerged('kallara_fallen_tree.glb'),
      extractMerged('kallara_forest_floor.glb'),
      loader.loadAsync(`${baseUrl}/models/kallara/kallara_broadleaf_tree.glb`).catch(() => null),
    ]);
    if (broadleaf) {
      const barkGeos: BufferGeometry[] = [];
      const leafGeos: BufferGeometry[] = [];
      broadleaf.scene.traverse((obj) => {
        const m = obj as Mesh;
        if (m.isMesh && m.geometry) {
          const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          m.updateWorldMatrix(true, false);
          g.applyMatrix4(m.matrixWorld);
          const matName = Array.isArray(m.material) ? '' : (m.material as { name?: string })?.name ?? '';
          const isLeaf = matName.includes('Leaf') || m.name.includes('Plane');
          if (isLeaf) leafGeos.push(g);
          else barkGeos.push(g);
        }
      });
      if (barkGeos.length > 0) {
        const mergedBark = mergeGeometries(barkGeos, false);
        if (mergedBark) {
          this.trunkGeo.dispose();
          this.trunkGeo = mergedBark;
        }
        barkGeos.forEach((g) => g.dispose());
      }
      if (leafGeos.length > 0) {
        const mergedLeaf = mergeGeometries(leafGeos, false);
        if (mergedLeaf) {
          this.crownGeo.dispose();
          this.crownGeo = mergedLeaf;
        }
        leafGeos.forEach((g) => g.dispose());
      }
    }
    if (fern) {
      this.fernGeo.dispose();
      this.fernGeo = fern;
    }
    if (rock) {
      this.rockGeo.dispose();
      this.rockGeo = rock;
    }
    if (fallen) this.fallenGeo = fallen;
    if (floor) this.floorGeo = floor;
    this.lastChunkKey = ''; // Rebuild active chunks with GLB geometries
  }

  setQuality(q: QualityPreset): void {
    if (this.quality === q) return;
    this.quality = q;
    this.lastChunkKey = ''; // Force rebuild with new density
  }

  update(playerX: number, playerZ: number): void {
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    const key = `${cx},${cz},${this.quality}`;
    if (key === this.lastChunkKey) return;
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

    for (const [k, chunk] of this.chunks) {
      if (!needed.has(k)) {
        for (const m of chunk.meshes) {
          this.scene.remove(m);
          m.dispose();
        }
        this.chunks.delete(k);
      }
    }
  }

  private buildChunk(cx: number, cz: number, key: string): void {
    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;
    const densityMult = this.quality === 'high' ? 1.0 : this.quality === 'medium' ? 0.65 : 0.35;

    const maxTrees = Math.round(48 * densityMult);
    const maxFerns = Math.round(420 * densityMult);
    const maxRocks = Math.round(28 * densityMult);

    const trunkMesh = new InstancedMesh(this.trunkGeo, this.trunkMat, maxTrees);
    const crownMesh = new InstancedMesh(this.crownGeo, this.crownMat, maxTrees);
    const fernMesh = new InstancedMesh(this.fernGeo, this.fernMat, maxFerns);
    const rockMesh = new InstancedMesh(this.rockGeo, this.rockMat, maxRocks);

    trunkMesh.castShadow = this.quality !== 'low';
    crownMesh.castShadow = this.quality !== 'low';
    fernMesh.receiveShadow = true;

    const m = new Matrix4();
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

      const scale = 0.8 + hash2D(wz, wx) * 0.65;
      m.makeScale(scale, scale * (prof.species === 'old_growth_fir' ? 1.25 : 1.0), scale);
      m.setPosition(wx, s.height, wz);
      trunkMesh.setMatrixAt(tCount, m);
      crownMesh.setMatrixAt(tCount, m);
      tCount++;

      // Register first 12 trees near player as interactive harvestable trees
      if (this.harvestableTrees.length < 18 && Math.hypot(wx, wz - 1480) < 60) {
        const id = `forest_${key}_${tCount}`;
        const g = new Group();
        g.position.set(wx, s.height, wz);
        const hitTrunk = new Mesh(this.trunkGeo, this.trunkMat);
        hitTrunk.userData.treeId = id;
        hitTrunk.visible = false;
        g.add(hitTrunk);
        this.scene.add(g);
        this.physics.addStaticCylinder(id, wx, s.height + 2, wz, 2.0, 0.35 * scale);
        this.harvestableTrees.push({
          id,
          x: wx,
          y: s.height,
          z: wz,
          scale,
          health: 4,
          maxHealth: 4,
          felled: false,
          fallProgress: 0,
          fallAngle: hash2D(wx, wz) * Math.PI * 2,
          shakeTimer: 0,
          group: g,
          logsSpawned: false,
        });
      }
    }

    const col = new Color();
    for (let i = 0; i < maxFerns; i++) {
      const wx = ox + hash2D(cx * 71 + i, cz * 11) * CHUNK_SIZE;
      const wz = oz + hash2D(cx * 13, cz * 89 + i) * CHUNK_SIZE;
      const s = sampleIslandTerrain(wx, wz);
      if (s.biome === 'ocean' || s.biome === 'lake') continue;
      const sc = 0.7 + hash2D(wx, wz) * 0.8;
      m.makeScale(sc, sc, sc);
      m.setPosition(wx, s.height, wz);
      fernMesh.setMatrixAt(fCount, m);
      col.setHSL(0.26 + hash2D(wx, wz) * 0.06, 0.38, 0.24 + hash2D(wz, wx) * 0.12);
      fernMesh.setColorAt(fCount, col);
      fCount++;
    }

    for (let i = 0; i < maxRocks; i++) {
      const wx = ox + hash2D(cx * 53 + i, cz * 29) * CHUNK_SIZE;
      const wz = oz + hash2D(cx * 37, cz * 61 + i) * CHUNK_SIZE;
      const s = sampleIslandTerrain(wx, wz);
      if (s.biome === 'ocean') continue;
      const sc = 0.6 + hash2D(wx, wz) * 1.1;
      m.makeScale(sc * 1.2, sc * 0.75, sc);
      m.setPosition(wx, s.height + sc * 0.25, wz);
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

    this.scene.add(trunkMesh, crownMesh, fernMesh, rockMesh);
    const chunkMeshes: InstancedMesh[] = [trunkMesh, crownMesh, fernMesh, rockMesh];

    if (this.fallenGeo) {
      const fallenCount = Math.round(5 * densityMult);
      const fallenMesh = new InstancedMesh(this.fallenGeo, this.trunkMat, fallenCount);
      const rotZ = new Matrix4().makeRotationZ(Math.PI / 2);
      const rotY = new Matrix4();
      for (let i = 0; i < fallenCount; i++) {
        const wx = ox + hash2D(cx * 41 + i, cz * 23) * CHUNK_SIZE;
        const wz = oz + hash2D(cx * 29, cz * 59 + i) * CHUNK_SIZE;
        const s = sampleIslandTerrain(wx, wz);
        rotY.makeRotationY(hash2D(wx, wz) * Math.PI * 2);
        m.multiplyMatrices(rotY, rotZ);
        m.setPosition(wx, s.height + 0.28, wz);
        fallenMesh.setMatrixAt(i, m);
      }
      fallenMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(fallenMesh);
      chunkMeshes.push(fallenMesh);
    }

    if (this.floorGeo) {
      const floorCount = Math.round(45 * densityMult);
      const floorMesh = new InstancedMesh(this.floorGeo, this.fernMat, floorCount);
      for (let i = 0; i < floorCount; i++) {
        const wx = ox + hash2D(cx * 67 + i, cz * 31) * CHUNK_SIZE;
        const wz = oz + hash2D(cx * 17, cz * 73 + i) * CHUNK_SIZE;
        const s = sampleIslandTerrain(wx, wz);
        m.makeRotationY(hash2D(wx, wz) * Math.PI * 2);
        m.setPosition(wx, s.height, wz);
        floorMesh.setMatrixAt(i, m);
      }
      floorMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(floorMesh);
      chunkMeshes.push(floorMesh);
    }

    this.chunks.set(key, { meshes: chunkMeshes });
  }

  dispose(): void {
    for (const chunk of this.chunks.values()) {
      for (const m of chunk.meshes) {
        this.scene.remove(m);
        m.dispose();
      }
    }
    this.chunks.clear();
    this.trunkGeo.dispose();
    this.crownGeo.dispose();
    this.fernGeo.dispose();
    this.rockGeo.dispose();
    this.fallenGeo?.dispose();
    this.floorGeo?.dispose();
    this.materials.dispose();
  }
}
