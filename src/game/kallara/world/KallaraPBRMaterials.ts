import {
  CanvasTexture,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

function createBarkTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b2b1e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 256;
    const w = 2 + Math.random() * 5;
    ctx.fillStyle = i % 3 === 0 ? '#241810' : i % 3 === 1 ? '#4d3a29' : '#2f3822';
    ctx.fillRect(x, 0, w, 256);
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createFoliageTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b331d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 2 === 0 ? '#122614' : '#284726';
    ctx.fillRect(x, y, 3, 10);
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createRockTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4c4f4e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 300; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 2 + Math.random() * 8;
    ctx.fillStyle = i % 2 === 0 ? '#3a3d3c' : '#5e6260';
    ctx.fillRect(x, y, r, r);
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export class KallaraPBRMaterials {
  readonly barkMat: MeshStandardMaterial;
  readonly foliageMat: MeshStandardMaterial;
  readonly fernMat: MeshStandardMaterial;
  readonly rockMat: MeshStandardMaterial;

  readonly windUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0.6 },
  };

  private readonly textures: CanvasTexture[] = [];

  constructor() {
    const barkTex = createBarkTexture();
    const foliageTex = createFoliageTexture();
    const rockTex = createRockTexture();
    this.textures.push(barkTex, foliageTex, rockTex);

    this.barkMat = new MeshStandardMaterial({
      map: barkTex,
      bumpMap: barkTex,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.02,
    });

    this.foliageMat = new MeshStandardMaterial({
      map: foliageTex,
      bumpMap: foliageTex,
      bumpScale: 0.05,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.applyWindShader(this.foliageMat, 0.08);

    this.fernMat = new MeshStandardMaterial({
      map: foliageTex,
      color: 0x3b6334,
      roughness: 0.82,
    });
    this.applyWindShader(this.fernMat, 0.14);

    this.rockMat = new MeshStandardMaterial({
      map: rockTex,
      bumpMap: rockTex,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.05,
    });
  }

  private applyWindShader(mat: MeshStandardMaterial, amp: number): void {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniforms.uTime;
      shader.uniforms.uWindStrength = this.windUniforms.uStrength;
      shader.vertexShader =
        `uniform float uWindTime;\nuniform float uWindStrength;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float windFactor = max(0.0, position.y * 0.25);
           transformed.x += sin(uWindTime * 2.1 + position.z * 0.7) * ${amp.toFixed(3)} * uWindStrength * windFactor;`,
        );
    };
  }

  setWetness(wet: number): void {
    const rFoliage = 0.85 - wet * 0.45;
    const rBark = 0.92 - wet * 0.35;
    this.foliageMat.roughness = rFoliage;
    this.fernMat.roughness = rFoliage;
    this.barkMat.roughness = rBark;
    this.rockMat.roughness = 0.9 - wet * 0.4;
  }

  dispose(): void {
    this.barkMat.dispose();
    this.foliageMat.dispose();
    this.fernMat.dispose();
    this.rockMat.dispose();
    for (const t of this.textures) t.dispose();
  }
}
