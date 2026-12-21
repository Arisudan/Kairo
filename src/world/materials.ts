import {
  CanvasTexture,
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Warm stone plaza tiles with crisp bevels and subtle tonal variation. */
export function createStoneTileTexture(repeatX = 4, repeatY = 4): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ddd3c2';
  ctx.fillRect(0, 0, 512, 512);

  const cells = 8;
  const step = 512 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const v = ((x * 7 + y * 13) % 9) - 4;
      const r = 232 + v;
      const g = 223 + v;
      const b = 207 + v;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      // Subtle top-left highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, 2);
      ctx.fillRect(x * step + 2, y * step + 2, 2, step - 4);
    }
  }
  return toTexture(c, repeatX, repeatY);
}

/** Fine asphalt texture with subtle aggregate grain. */
export function createAsphaltTexture(repeatX = 2, repeatY = 2): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#3f444d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const shade = (i % 3 === 0) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }
  return toTexture(c, repeatX, repeatY);
}

/** Architectural brick facade texture with running-bond mortar lines. */
export function createBrickTexture(baseHex = '#a65442', repeatX = 2, repeatY = 2): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c8beb2'; // mortar
  ctx.fillRect(0, 0, 512, 512);

  const base = new Color(baseHex);
  const rows = 16;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const jitter = (((r * 17 + col * 31) % 11) - 5) * 0.015;
      const colColor = base.clone().offsetHSL(0, 0, jitter);
      ctx.fillStyle = '#' + colColor.getHexString();
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  return toTexture(c, repeatX, repeatY);
}

/** Concrete architectural cladding panels. */
export function createConcretePanelTexture(baseHex = '#dfd8cc', repeatX = 2, repeatY = 2): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(80, 70, 60, 0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  return toTexture(c, repeatX, repeatY);
}

/** Landscaped grass texture with subtle mowing bands. */
export function createGrassTexture(repeatX = 3, repeatY = 3): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#759656';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(i * 32, 0, 32, 256);
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220,240,180,0.08)' : 'rgba(30,50,20,0.07)';
    ctx.fillRect(x, y, 2, 3);
  }
  return toTexture(c, repeatX, repeatY);
}

/** Timber plank texture for decks, benches, and pergolas. */
export function createTimberTexture(baseHex = '#966b43', repeatX = 2, repeatY = 2): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  const planks = 8;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(i * pw, 0, pw - 2, 256);
    ctx.fillStyle = 'rgba(40,24,12,0.28)';
    ctx.fillRect((i + 1) * pw - 2, 0, 2, 256);
  }
  return toTexture(c, repeatX, repeatY);
}

export type PaletteMaterials = ReturnType<typeof createPaletteMaterials>;

export function createPaletteMaterials() {
  const stonePlaza = new MeshStandardMaterial({
    map: createStoneTileTexture(6, 6),
    roughness: 0.88,
    metalness: 0.02,
  });
  const sidewalk = new MeshStandardMaterial({
    map: createStoneTileTexture(3, 3),
    color: 0xf0e9dc,
    roughness: 0.86,
    metalness: 0.02,
  });
  const curb = new MeshStandardMaterial({ color: 0xcbc2b3, roughness: 0.84 });
  const road = new MeshStandardMaterial({
    map: createAsphaltTexture(3, 3),
    roughness: 0.92,
    metalness: 0.04,
  });
  const roadLine = new MeshStandardMaterial({ color: 0xf2ece1, roughness: 0.7 });
  const roadYellow = new MeshStandardMaterial({ color: 0xe6b64c, roughness: 0.7 });
  const grass = new MeshStandardMaterial({
    map: createGrassTexture(4, 4),
    roughness: 0.92,
    metalness: 0.0,
  });
  const water = new MeshStandardMaterial({
    color: 0x78aab0,
    roughness: 0.24,
    metalness: 0.08,
  });
  const earthEdge = new MeshStandardMaterial({ color: 0xb9aa96, roughness: 0.9 });

  const concreteLight = new MeshStandardMaterial({
    map: createConcretePanelTexture('#eae3d5', 2, 2),
    roughness: 0.82,
  });
  const concreteMid = new MeshStandardMaterial({
    map: createConcretePanelTexture('#cfc7b8', 2, 2),
    roughness: 0.84,
  });
  const concreteDark = new MeshStandardMaterial({ color: 0x5c6068, roughness: 0.78 });
  const brickRed = new MeshStandardMaterial({
    map: createBrickTexture('#a45340', 2, 2),
    roughness: 0.86,
  });
  const brickWarm = new MeshStandardMaterial({
    map: createBrickTexture('#b97352', 2, 2),
    roughness: 0.86,
  });
  const sandstone = new MeshStandardMaterial({ color: 0xdfd1ba, roughness: 0.84 });
  const slateRoof = new MeshStandardMaterial({ color: 0x3b424d, roughness: 0.72, metalness: 0.12 });
  const metalRoof = new MeshStandardMaterial({ color: 0x6b7480, roughness: 0.45, metalness: 0.55 });
  const terracotta = new MeshStandardMaterial({ color: 0xb85c43, roughness: 0.76 });
  const timber = new MeshStandardMaterial({
    map: createTimberTexture('#926842', 2, 2),
    roughness: 0.78,
  });
  const darkMetal = new MeshStandardMaterial({ color: 0x2c3038, roughness: 0.42, metalness: 0.65 });
  const brushedSteel = new MeshStandardMaterial({ color: 0xa7afb8, roughness: 0.35, metalness: 0.75 });
  const glass = new MeshPhysicalMaterial({
    color: 0x8db6c7,
    roughness: 0.1,
    metalness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.78,
  });
  const warmGlass = new MeshStandardMaterial({
    color: 0xf7d894,
    emissive: 0xffc864,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const accentRed = new MeshStandardMaterial({ color: 0xc24834, roughness: 0.6 });
  const accentBlue = new MeshStandardMaterial({ color: 0x3a6a8c, roughness: 0.6 });
  const accentGold = new MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.45, metalness: 0.3 });

  // Foliage materials
  const trunk = new MeshStandardMaterial({ color: 0x6b4e37, roughness: 0.9 });
  const leafGreen = new MeshStandardMaterial({ color: 0x5c8547, roughness: 0.85 });
  const leafOlive = new MeshStandardMaterial({ color: 0x74964f, roughness: 0.85 });
  const leafPine = new MeshStandardMaterial({ color: 0x3d6342, roughness: 0.86 });
  const leafAutumn = new MeshStandardMaterial({ color: 0xd98b34, roughness: 0.82 });
  const leafBlossom = new MeshStandardMaterial({ color: 0xe8a5b2, roughness: 0.82 });

  return {
    stonePlaza,
    sidewalk,
    curb,
    road,
    roadLine,
    roadYellow,
    grass,
    water,
    earthEdge,
    concreteLight,
    concreteMid,
    concreteDark,
    brickRed,
    brickWarm,
    sandstone,
    slateRoof,
    metalRoof,
    terracotta,
    timber,
    darkMetal,
    brushedSteel,
    glass,
    warmGlass,
    accentRed,
    accentBlue,
    accentGold,
    trunk,
    leafGreen,
    leafOlive,
    leafPine,
    leafAutumn,
    leafBlossom,
  };
}
