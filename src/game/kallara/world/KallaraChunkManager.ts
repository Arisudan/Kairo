import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
} from 'three';
import { sampleIslandTerrain, type KallaraBiome } from './KallaraIslandMap';

const CHUNK_SIZE = 128;
const CHUNK_SEGS = 28;
const VIEW_RADIUS_CHUNKS = 2; // 5x5 active chunks (~640m x 640m)

const BIOME_COLORS: Record<KallaraBiome, number> = {
  ocean: 0x0b222e,
  beach: 0x85755a,
  wetland: 0x2e3624,
  forest: 0x22361f,
  lake: 0x164454,
  rock: 0x45484a,
  snow: 0xdbe4eb,
};

export class KallaraChunkManager {
  private readonly chunks = new Map<string, Mesh>();
  private readonly mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
  private readonly ocean: Mesh;
  private readonly shipwreck = new Group();
  private lastChunkKey = '';

  constructor(private readonly scene: Scene) {
    const oceanGeo = new PlaneGeometry(5000, 5000);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new MeshStandardMaterial({ color: 0x0a212e, roughness: 0.25, metalness: 0.25 });
    this.ocean = new Mesh(oceanGeo, oceanMat);
    this.ocean.position.y = 0;
    this.scene.add(this.ocean);

    this.buildShipwreckLandmark();
  }

  private buildShipwreckLandmark(): void {
    const hullMat = new MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92 });
    const hull = new Mesh(new BoxGeometry(5.5, 2.4, 14), hullMat);
    hull.position.set(-14, 1.4, 1492);
    hull.rotation.set(0.14, 0.35, -0.22);
    hull.castShadow = true;
    this.shipwreck.add(hull);
    this.scene.add(this.shipwreck);
  }

  update(playerX: number, playerZ: number): void {
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    const key = `${cx},${cz}`;
    if (key === this.lastChunkKey) return;
    this.lastChunkKey = key;

    const needed = new Set<string>();
    for (let dz = -VIEW_RADIUS_CHUNKS; dz <= VIEW_RADIUS_CHUNKS; dz++) {
      for (let dx = -VIEW_RADIUS_CHUNKS; dx <= VIEW_RADIUS_CHUNKS; dx++) {
        const k = `${cx + dx},${cz + dz}`;
        needed.add(k);
        if (!this.chunks.has(k)) {
          this.createChunk(cx + dx, cz + dz, k);
        }
      }
    }

    for (const [k, mesh] of this.chunks) {
      if (!needed.has(k)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.chunks.delete(k);
      }
    }
  }

  private createChunk(cx: number, cz: number, key: string): void {
    const geo = new PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGS, CHUNK_SEGS);
    geo.rotateX(-Math.PI / 2);

    const ox = cx * CHUNK_SIZE + CHUNK_SIZE * 0.5;
    const oz = cz * CHUNK_SIZE + CHUNK_SIZE * 0.5;

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const tmp = new Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + ox;
      const wz = pos.getZ(i) + oz;
      const sample = sampleIslandTerrain(wx, wz);
      pos.setY(i, sample.height);
      tmp.setHex(BIOME_COLORS[sample.biome]);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new Mesh(geo, this.mat);
    mesh.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.chunks.set(key, mesh);
  }

  dispose(): void {
    for (const mesh of this.chunks.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.mat.dispose();
    this.ocean.geometry.dispose();
    (this.ocean.material as MeshStandardMaterial).dispose();
  }
}
