import {
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
  private readonly mat: MeshStandardMaterial;
  private readonly ocean: Mesh;
  private readonly oceanUniforms = { uTime: { value: 0 } };
  private readonly shipwreck = new Group();
  private lastChunkKey = '';

  constructor(private readonly scene: Scene) {
    const groundTex = this.createGroundDetailTexture();
    this.mat = new MeshStandardMaterial({
      vertexColors: true,
      map: groundTex,
      bumpMap: groundTex,
      bumpScale: 0.06,
      roughness: 0.92,
      metalness: 0.02,
    });

    const oceanGeo = new PlaneGeometry(5000, 5000, 64, 64);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new MeshStandardMaterial({
      color: 0x0d3447,
      roughness: 0.16,
      metalness: 0.35,
    });
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uOceanTime = this.oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uOceanTime;\nvarying float vWaveHeight;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float w = sin(position.x * 0.06 + uOceanTime * 1.4) * 0.18 + cos(position.z * 0.08 + uOceanTime * 1.1) * 0.14;
           transformed.y += w;
           vWaveHeight = w;`,
        );
      shader.fragmentShader =
        `varying float vWaveHeight;\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float foam = smoothstep(0.18, 0.30, vWaveHeight);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.85, 0.90), foam * 0.55);`,
        );
    };
    this.ocean = new Mesh(oceanGeo, oceanMat);
    this.ocean.position.y = 0;
    this.scene.add(this.ocean);

    this.buildShipwreckLandmark();
    this.buildAircraftCrashSite();
  }

  private createGroundDetailTexture(): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const s = 1 + Math.random() * 3;
      ctx.fillStyle = i % 2 === 0 ? '#bdbdbd' : '#efefef';
      ctx.fillRect(x, y, s, s);
    }
    const tex = new CanvasTexture(c);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }

  private buildShipwreckLandmark(): void {
    const loader = new GLTFLoader();
    loader.load('/Kairo/models/kallara/kallara_shipwreck.glb', (gltf) => {
      const root = gltf.scene;
      // Blender Z-up -> Three.js Y-up: lay the vessel horizontally along Z
      root.rotation.x = Math.PI / 2;
      root.traverse((obj) => {
        const m = obj as Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.material && !Array.isArray(m.material)) {
            m.material.side = DoubleSide;
          }
        }
      });
      this.shipwreck.add(root);
    });
    const wreckY = sampleIslandTerrain(-14, 1492).height - 0.35;
    this.shipwreck.position.set(-14, wreckY, 1492);
    this.shipwreck.rotation.set(0.06, 0.45, -0.18);
    this.scene.add(this.shipwreck);
  }

  private buildAircraftCrashSite(): void {
    const loader = new GLTFLoader();
    loader.load('/Kairo/models/kallara/kallara_aircraft_wreck.glb', (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        const m = obj as Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      const crashY = sampleIslandTerrain(0, 120).height - 0.25;
      root.position.set(0, crashY, 120);
      root.rotation.set(0.04, 0.55, -0.08);
      this.scene.add(root);
    });
  }

  update(playerX: number, playerZ: number, time = 0): void {
    this.oceanUniforms.uTime.value = time;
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
      if (sample.biome === 'beach' && sample.height < 1.4) {
        // Smooth tidal wet-sand gradient (0.0m..1.4m)
        const t = Math.max(0, Math.min(1, sample.height / 1.4));
        const wetFactor = 0.52 + 0.48 * t;
        tmp.multiplyScalar(wetFactor);
      } else {
        const micro = 0.92 + Math.sin(wx * 0.15 + wz * 0.13) * 0.08;
        tmp.multiplyScalar(micro);
      }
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
