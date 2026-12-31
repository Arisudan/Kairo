import {
  CanvasTexture,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector4,
} from 'three';

function heightToNormalTexture(height: Float32Array, size: number, strength = 2.5): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;

      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = NoColorSpace;
  // DataTexture defaults to unfiltered, which made distant leaves and bark shimmer.
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBarkMaps(): { map: CanvasTexture; normalMap: DataTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b2b1e';
  ctx.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ridge = Math.sin(x * 0.22 + Math.sin(y * 0.05) * 2.0) * 0.5 + 0.5;
      const grain = Math.sin(y * 0.35 + x * 0.1) * 0.25 + 0.25;
      height[y * size + x] = ridge * 0.7 + grain * 0.3;
    }
  }

  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const w = 2 + Math.random() * 5;
    ctx.fillStyle = i % 3 === 0 ? '#241810' : i % 3 === 1 ? '#4d3a29' : '#2f3822';
    ctx.fillRect(x, 0, w, size);
  }
  const map = new CanvasTexture(c);
  map.anisotropy = 4;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(2, 4);
  map.colorSpace = SRGBColorSpace;

  const normalMap = heightToNormalTexture(height, size, 3.0);
  normalMap.repeat.set(2, 4);
  return { map, normalMap };
}

function createFoliageMaps(): { map: CanvasTexture; normalMap: DataTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b331d';
  ctx.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] = Math.sin(x * 0.4) * Math.cos(y * 0.4) * 0.5 + 0.5;
    }
  }

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = i % 2 === 0 ? '#122614' : '#284726';
    ctx.fillRect(x, y, 3, 10);
  }
  const map = new CanvasTexture(c);
  map.anisotropy = 4;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  return { map, normalMap: heightToNormalTexture(height, size, 2.0) };
}

function createRockMaps(): { map: CanvasTexture; normalMap: DataTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4c4f4e';
  ctx.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] =
        Math.sin(x * 0.12 + y * 0.08) * 0.4 + Math.cos(x * 0.31 - y * 0.27) * 0.3 + 0.5;
    }
  }

  for (let i = 0; i < 300; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 8;
    ctx.fillStyle = i % 2 === 0 ? '#3a3d3c' : '#5e6260';
    ctx.fillRect(x, y, r, r);
  }
  const map = new CanvasTexture(c);
  map.anisotropy = 4;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  return { map, normalMap: heightToNormalTexture(height, size, 3.2) };
}

export class KallaraPBRMaterials {
  readonly barkMat: MeshStandardMaterial;
  readonly foliageMat: MeshStandardMaterial;
  readonly fernMat: MeshStandardMaterial;
  readonly rockMat: MeshStandardMaterial;

  readonly windUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0.6 },
    uPush: { value: new Vector4(0, 0, 0, 1.4) },
  };

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    const bark = createBarkMaps();
    const foliage = createFoliageMaps();
    const rock = createRockMaps();
    this.disposables.push(bark.map, bark.normalMap, foliage.map, foliage.normalMap, rock.map, rock.normalMap);

    this.barkMat = new MeshStandardMaterial({
      map: bark.map,
      normalMap: bark.normalMap,
      roughness: 0.92,
      metalness: 0.02,
    });

    this.foliageMat = new MeshStandardMaterial({
      map: foliage.map,
      normalMap: foliage.normalMap,
      roughness: 0.85,
      metalness: 0.02,
      side: DoubleSide,
    });
    this.applyWindShader(this.foliageMat, 0.08);

    // Colour comes from the per-instance tint; a dark leaf map on top turned undergrowth black.
    this.fernMat = new MeshStandardMaterial({ roughness: 0.85, side: DoubleSide });
    this.applyWindShader(this.fernMat, 0.14, true);

    this.rockMat = new MeshStandardMaterial({
      map: rock.map,
      normalMap: rock.normalMap,
      roughness: 0.9,
      metalness: 0.05,
    });
  }

  /** @param grass  sways strongly at the tips and bends away from the player's feet */
  private applyWindShader(mat: MeshStandardMaterial, amp: number, grass = false): void {
    const flex = grass ? 'position.y * position.y * 2.2' : 'max(0.0, position.y * 0.25)';
    const push = `
           #ifdef USE_INSTANCING
           vec3 iw = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
           vec2 d2 = iw.xz - uPush.xz;
           float dist = length(d2);
           float pushK = (1.0 - smoothstep(0.15, uPush.w, dist)) * step(abs(iw.y - uPush.y), 1.0);
           vec3 awayWorld = vec3(d2.x, 0.0, d2.y) / max(dist, 0.05);
           vec3 awayLocal = transpose(mat3(instanceMatrix)) * awayWorld / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
           float bend = pushK * windFactor;
           transformed += awayLocal * bend * 0.75;
           transformed.y *= 1.0 - 0.6 * pushK;
           #endif`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniforms.uTime;
      shader.uniforms.uWindStrength = this.windUniforms.uStrength;
      shader.uniforms.uPush = this.windUniforms.uPush;
      shader.vertexShader =
        `uniform float uWindTime;\nuniform float uWindStrength;\nuniform vec4 uPush;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float windFactor = ${flex};
           transformed.x += sin(uWindTime * 2.1 + position.z * 0.7) * ${amp.toFixed(3)} * uWindStrength * windFactor;
           ${grass ? push : ''}`,
        );
    };
    // three.js reuses programs by the callback's source text, which is identical for both variants.
    mat.customProgramCacheKey = () => `kallara-wind-${amp}-${grass}`;
  }

  setWetness(wet: number): void {
    this.foliageMat.roughness = 0.85 - wet * 0.45;
    this.fernMat.roughness = 0.82 - wet * 0.42;
    this.barkMat.roughness = 0.92 - wet * 0.35;
    this.rockMat.roughness = 0.9 - wet * 0.4;
  }

  dispose(): void {
    this.barkMat.dispose();
    this.foliageMat.dispose();
    this.fernMat.dispose();
    this.rockMat.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
