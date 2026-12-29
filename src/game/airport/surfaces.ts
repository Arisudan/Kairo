/**
 * The airport's materials. Every texture is drawn here in a canvas, so there is nothing to
 * download and nothing licensed: concrete, asphalt, roof seams, timber slats, a polished floor,
 * lit shopfronts, a sky to reflect, a soft shadow, leaves, and one sheet of lettering.
 */
import {
  CanvasTexture, DoubleSide, EquirectangularReflectionMapping, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping,
  SRGBColorSpace, type Material, type MeshStandardMaterialParameters,
} from 'three';
import { random, type Look, type P3, type Parts } from './build.ts';

type Pen = CanvasRenderingContext2D;
/** Without a DOM, as in the tests, there are no textures. */
const drawable = typeof document !== 'undefined';

function draw(width: number, height: number, paint: (pen: Pen, w: number, h: number) => void): CanvasTexture | null {
  if (!drawable) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function speckle(pen: Pen, size: number, count: number, strength: number, seed: number) {
  const next = random(seed);
  for (let i = 0; i < count; i++) {
    const shade = next() < 0.5 ? 0 : 255;
    pen.fillStyle = `rgba(${shade},${shade},${shade},${strength * (0.3 + next())})`;
    const r = 0.8 + next() * (size / 220);
    pen.fillRect(next() * size, next() * size, r, r);
  }
}

/** Broad soft patches, drawn again across the edges so that the tile repeats without a seam. */
function patches(pen: Pen, size: number, count: number, colour: string, alpha: number, seed: number) {
  const next = random(seed);
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [next() * size, next() * size, size * (0.05 + next() * 0.16)];
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const fade = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      fade.addColorStop(0, `rgba(${colour},${alpha})`);
      fade.addColorStop(1, `rgba(${colour},0)`);
      pen.fillStyle = fade;
      pen.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
}

const concrete = (size: number) => draw(size, size, (pen) => {
  pen.fillStyle = '#8f9396';
  pen.fillRect(0, 0, size, size);
  patches(pen, size, 14, '52,54,58', 0.16, 101);
  patches(pen, size, 10, '206,210,214', 0.12, 131);
  speckle(pen, size, 5200, 0.05, 11);
  // Slabs, each a shade apart, with sealed joints.
  const next = random(17);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    pen.fillStyle = `rgba(${next() < 0.5 ? '0,0,0' : '255,255,255'},${next() * 0.055})`;
    pen.fillRect((i * size) / 4, (j * size) / 4, size / 4, size / 4);
  }
  pen.fillStyle = 'rgba(48,50,54,0.7)';
  for (let i = 0; i < 4; i++) {
    pen.fillRect((i * size) / 4, 0, Math.max(1, size / 340), size);
    pen.fillRect(0, (i * size) / 4, size, Math.max(1, size / 340));
  }
});

const asphalt = (size: number) => draw(size, size, (pen) => {
  pen.fillStyle = '#5d6369';
  pen.fillRect(0, 0, size, size);
  patches(pen, size, 12, '24,27,32', 0.2, 211);
  patches(pen, size, 9, '150,156,162', 0.1, 223);
  speckle(pen, size, 9000, 0.09, 29);
  // Sealed cracks.
  const next = random(41);
  pen.strokeStyle = 'rgba(26,26,28,0.55)';
  pen.lineWidth = Math.max(1, size / 300);
  for (let i = 0; i < 5; i++) {
    let [x, y] = [next() * size, next() * size];
    pen.beginPath();
    pen.moveTo(x, y);
    for (let k = 0; k < 9; k++) pen.lineTo((x += (next() - 0.35) * size * 0.07), (y += (next() - 0.5) * size * 0.08));
    pen.stroke();
  }
});

const seams = (size: number) => draw(size, size, (pen) => {
  pen.fillStyle = '#dfe2e4';
  pen.fillRect(0, 0, size, size);
  patches(pen, size, 8, '120,128,134', 0.14, 311);
  speckle(pen, size, 1200, 0.03, 37);
  for (let i = 0; i < 8; i++) {
    const x = (i * size) / 8;
    pen.fillStyle = 'rgba(96,104,110,0.8)';
    pen.fillRect(x, 0, Math.max(1, size / 200), size);
    pen.fillStyle = 'rgba(255,255,255,0.8)';
    pen.fillRect(x + size / 200, 0, Math.max(1, size / 260), size);
  }
  pen.fillStyle = 'rgba(110,118,124,0.55)';
  pen.fillRect(0, 0, size, Math.max(1, size / 260));
});

const timber = (size: number) => draw(size, size, (pen) => {
  const next = random(53);
  const boards = 16;
  for (let i = 0; i < boards; i++) {
    const shade = 0.82 + next() * 0.3;
    pen.fillStyle = `rgb(${(178 * shade) | 0},${(122 * shade) | 0},${(72 * shade) | 0})`;
    pen.fillRect(0, (i * size) / boards, size, size / boards);
    for (let k = 0; k < 14; k++) {
      pen.fillStyle = `rgba(82,46,20,${0.05 + next() * 0.12})`;
      pen.fillRect(next() * size, ((i + next()) * size) / boards, size * (0.1 + next() * 0.5), 1);
    }
    pen.fillStyle = 'rgba(38,22,10,0.85)';
    pen.fillRect(0, (i * size) / boards, size, Math.max(1.5, size / 130));
  }
});

/** Timber slats with dark gaps between, running along the hall. */
const slats = (size: number) => draw(size, size, (pen) => {
  const next = random(59);
  const count = 14;
  const pitch = size / count;
  pen.fillStyle = '#2a170b';
  pen.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const shade = 0.86 + next() * 0.26;
    const y = i * pitch;
    const round = pen.createLinearGradient(0, y, 0, y + pitch * 0.68);
    const tone = (k: number) => `rgb(${(202 * shade * k) | 0},${(138 * shade * k) | 0},${(80 * shade * k) | 0})`;
    round.addColorStop(0, tone(0.72));
    round.addColorStop(0.35, tone(1.06));
    round.addColorStop(1, tone(0.8));
    pen.fillStyle = round;
    pen.fillRect(0, y, size, pitch * 0.68);
    for (let k = 0; k < 9; k++) {
      pen.fillStyle = `rgba(86,48,20,${0.05 + next() * 0.12})`;
      pen.fillRect(next() * size, y + next() * pitch * 0.6, size * (0.1 + next() * 0.5), 1);
    }
    // The joint between one length and the next.
    pen.fillStyle = 'rgba(40,22,10,0.6)';
    pen.fillRect(next() * size, y, 1.5, pitch * 0.68);
  }
});

/** What polished stone sees inside the hall: a warm lit ceiling, daylight along both sides. */
const hallView = () => {
  const texture = draw(512, 256, (pen, w, h) => {
    const up = pen.createLinearGradient(0, 0, 0, h);
    for (const [at, colour] of [[0, '#c99a68'], [0.3, '#b98755'], [0.41, '#d8c3a4'], [0.5, '#d9d6cf'], [0.52, '#a19b92'], [1, '#6f6a64']] as const) up.addColorStop(at, colour);
    pen.fillStyle = up;
    pen.fillRect(0, 0, w, h);
    // The glass, north and south, and the lines of light overhead.
    for (const x of [w * 0.25, w * 0.75]) {
      const day = pen.createLinearGradient(x - w * 0.17, 0, x + w * 0.17, 0);
      day.addColorStop(0, 'rgba(206,226,240,0)');
      day.addColorStop(0.5, 'rgba(222,236,246,1)');
      day.addColorStop(1, 'rgba(206,226,240,0)');
      pen.fillStyle = day;
      pen.fillRect(x - w * 0.17, h * 0.27, w * 0.34, h * 0.23);
    }
    pen.fillStyle = '#fff3d6';
    for (let i = 0; i < 7; i++) pen.fillRect(0, h * (0.05 + i * 0.05), w, 2.5);
  });
  if (texture) texture.mapping = EquirectangularReflectionMapping;
  return texture;
};

const polished = (size: number) => draw(size, size, (pen) => {
  pen.fillStyle = '#d9d6cf';
  pen.fillRect(0, 0, size, size);
  patches(pen, size, 10, '170,166,156', 0.2, 401);
  const next = random(61);
  for (let i = 0; i < size * 7; i++) {
    pen.fillStyle = ['rgba(120,112,100,0.35)', 'rgba(255,255,255,0.45)', 'rgba(96,104,112,0.3)'][(next() * 3) | 0]!;
    pen.fillRect(next() * size, next() * size, 1.6, 1.6);
  }
  pen.fillStyle = 'rgba(120,116,108,0.6)';
  pen.fillRect(0, 0, size, 1.5);
  pen.fillRect(0, 0, 1.5, size);
});

/** Eight shop windows side by side, lit from within. The names are KAIRO's own. */
const SHOP_NAMES = ['SKYLARK COFFEE', 'TIDEWAY BOOKS', 'KAIRO DUTY FREE', 'HARBOUR KITCHEN', 'NORTH QUARTER', 'LANTERN NOODLES', 'FAR ISLAND GIFTS', 'THE LONG RUNWAY'];
const shops = (size: number) => draw(size * 4, size / 2, (pen, w, h) => {
  const next = random(71);
  const wide = w / SHOP_NAMES.length;
  SHOP_NAMES.forEach((name, i) => {
    const x = i * wide;
    const glow = pen.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, '#ffe9bf');
    glow.addColorStop(0.7, ['#d79a5a', '#b98a63', '#c9b08a', '#c8803f'][i % 4]!);
    glow.addColorStop(1, '#7a5636');
    pen.fillStyle = glow;
    pen.fillRect(x, 0, wide, h);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 13; k++) {
      pen.fillStyle = ['#7d2f28', '#2f5e78', '#e8d9b0', '#3f6b46', '#4a3626', '#d9a441'][(next() * 6) | 0]!;
      pen.globalAlpha = 0.75;
      pen.fillRect(x + wide * (0.05 + k * 0.07), h * (0.42 + row * 0.16), wide * 0.045, h * (0.06 + next() * 0.06));
    }
    pen.globalAlpha = 1;
    pen.fillStyle = 'rgba(58,40,26,0.9)';
    for (let row = 0; row < 3; row++) pen.fillRect(x + wide * 0.04, h * (0.54 + row * 0.16), wide * 0.92, h * 0.016);
    // A counter, and someone at it.
    pen.fillRect(x + wide * 0.56, h * 0.74, wide * 0.36, h * 0.26);
    pen.fillStyle = '#2a2522';
    pen.beginPath();
    pen.arc(x + wide * 0.7, h * 0.56, h * 0.045, 0, 7);
    pen.fill();
    pen.fillRect(x + wide * 0.67, h * 0.6, wide * 0.06, h * 0.2);
    // Fascia with the name, and the frames of the window.
    pen.fillStyle = ['#1c2b36', '#33241c', '#10222c', '#2c1d18'][i % 4]!;
    pen.fillRect(x, h * 0.12, wide, h * 0.2);
    pen.fillStyle = '#fff6df';
    pen.font = `700 ${h * 0.11}px sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(name, x + wide / 2, h * 0.225, wide * 0.9);
    pen.fillStyle = '#d9dcde';
    pen.fillRect(x, 0, wide, h * 0.1);
    pen.fillStyle = '#4b5359';
    for (const at of [0, 0.33, 0.66]) pen.fillRect(x + wide * at - 1.5, h * 0.32, 4, h);
    pen.fillStyle = '#c9ced1';
    pen.fillRect(x - wide * 0.02, 0, wide * 0.04, h);
  });
});

/** A sky with cloud and a hazy horizon over grey ground, for glass and metal to reflect. */
const sky = () => {
  const texture = draw(512, 256, (pen, w, h) => {
    const fade = pen.createLinearGradient(0, 0, 0, h);
    for (const [at, colour] of [[0, '#3f7cc8'], [0.3, '#7fb0e4'], [0.46, '#d3e4f1'], [0.5, '#f3efe4'], [0.525, '#8f9388'], [0.6, '#77777a'], [1, '#5a5a5c']] as const) {
      fade.addColorStop(at, colour);
    }
    pen.fillStyle = fade;
    pen.fillRect(0, 0, w, h);
    const next = random(83);
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = [next() * w, h * (0.14 + next() * 0.28), 8 + next() * 26];
      const puff = pen.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, 'rgba(255,255,255,0.34)');
      puff.addColorStop(1, 'rgba(255,255,255,0)');
      pen.fillStyle = puff;
      pen.fillRect(x - r, y - r / 2, r * 2, r);
    }
  });
  if (texture) texture.mapping = EquirectangularReflectionMapping;
  return texture;
};

const blur = () => draw(64, 64, (pen) => {
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.5, '#9a9a9a');
  fade.addColorStop(1, '#000000');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
});

const leaves = () => draw(128, 128, (pen) => {
  const next = random(97);
  for (let i = 0; i < 95; i++) {
    const a = next() * Math.PI * 2;
    const r = Math.sqrt(next()) * 50;
    pen.save();
    pen.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    pen.rotate(next() * 7);
    const g = 88 + next() * 74;
    pen.fillStyle = `rgb(${(g * 0.62) | 0},${g | 0},${(g * 0.36) | 0})`;
    pen.beginPath();
    pen.ellipse(0, 0, 8.5, 3.6, 0, 0, 7);
    pen.fill();
    pen.restore();
  }
});

/** One sheet of words, so that every painted number and lit letter is a single draw. */
class Lettering {
  readonly places = new Map<string, { u0: number; u1: number; v0: number; v1: number; ratio: number }>();
  readonly texture: CanvasTexture | null;

  constructor(words: string[], size: number) {
    const row = size / Math.ceil(words.length / 4);
    this.texture = draw(size, size, (pen) => {
      pen.fillStyle = '#ffffff';
      pen.textBaseline = 'middle';
      pen.textAlign = 'center';
      words.forEach((word, i) => {
        const [x, y] = [((i % 4) * size) / 4, Math.floor(i / 4) * row];
        pen.font = `700 ${row * 0.8}px "Space Grotesk", "Helvetica Neue", Arial, sans-serif`;
        const wide = Math.min(pen.measureText(word).width, size / 4 - 6);
        pen.fillText(word, x + size / 8, y + row * 0.53, wide);
        const pad = (size / 4 - wide) / 2;
        this.places.set(word, { u0: (x + pad) / size, u1: (x + size / 4 - pad) / size, v0: 1 - (y + row * 0.92) / size, v1: 1 - (y + row * 0.12) / size, ratio: wide / (row * 0.8) });
      });
    });
  }

  of(word: string) {
    return this.places.get(word) ?? { u0: 0, u1: 1, v0: 0, v1: 1, ratio: word.length * 0.6 };
  }
}

const WORDS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'GATE A', 'GATE B', 'GATE C', 'GATE D', 'GATE E', 'GATE F', '27', '09', 'NO ENTRY', 'KEEP CLEAR', 'STOP',
  'T1', 'T2', 'T3', '09-27', '27-09', 'DEPARTURES', 'ARRIVALS', 'TAXI', 'STAFF ONLY', 'FIRE', 'AIR RESCUE', 'KAIRO', 'International Airport', 'HANGAR 1',
  'HANGAR 2', 'HANGAR 3', 'HANGAR 4', 'HANGAR 5', 'SERVICE 1', 'SERVICE 2', 'SERVICE 3', 'G', 'H', 'BAY 1', 'BAY 2', 'BAY 3', 'AIR WING', 'HELIPORT', 'RESTRICTED AREA', 'SIGN IN', 'SLOW 20', 'FUEL', 'AIR CARGO', 'BAGGAGE', 'TAXIS', 'SHUTTLE', 'PEOPLE MOVER', 'FLYING CLUB', 'KAIRO CARGO',
];

/** Signs inside the terminal, on a sheet of their own. */
const SIGNS = [
  '← Gates A  B  D', 'Gates C  E  F →', '↑ Gates E  F', '↑ Gates A  B  D', '↑ Security', '← Check-in A', 'Check-in C →', '↑ Shops & Cafés', 'Check-in', 'All gates →', '← All gates',
  'Food hall ↗', 'Upper lounge ↗', 'Lift', 'DUTY FREE', 'CAFÉ', 'BOOKS', 'FASHION', 'PHARMACY', 'WATCHES', 'NEWS', 'GIFTS', 'BAKERY', 'TRAVEL', 'SUSHI', 'JUICE BAR', 'TECH',
  'SKY LOUNGE', 'FOOD HALL', 'BOARDING', 'Information', 'Self check-in',
  ...Array.from({ length: 14 }, (_, i) => `A${String(i + 1).padStart(2, '0')}`), ...Array.from({ length: 9 }, (_, i) => `C${String(i + 1).padStart(2, '0')}`),
];

export type Surfaces = ReturnType<typeof surfaces>;

/** `low` is for phones: smaller textures, and no reflections. */
export function surfaces(low: boolean) {
  const size = low ? 256 : 512;
  const env = low ? null : sky();
  const reflective: MeshStandardMaterial[] = [];
  const lit: { material: MeshStandardMaterial; day: number; night: number }[] = [];
  const standard = (name: string, options: MeshStandardMaterialParameters & { casts?: boolean; metres?: number; shine?: boolean }) => {
    const { casts, metres, shine, ...rest } = options;
    if (rest.map === null) delete rest.map;
    const material = new MeshStandardMaterial(rest);
    material.name = name;
    Object.assign(material.userData, { casts, metres });
    if (shine && env) {
      material.envMap = env;
      reflective.push(material);
    }
    return material;
  };
  // Paving lies on the flat ground the districts draw, and paint on the paving: the offsets keep
  // them apart at any distance without raising them.
  const layer = (n: number) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });

  const paint = standard('Paint', { vertexColors: true, roughness: 0.48, metalness: 0.08, casts: true, shine: true });
  const matt = standard('Matt', { vertexColors: true, roughness: 0.9 });
  const roof = standard('Roof', { map: seams(size), color: 0xc3c9cd, roughness: 0.42, metalness: low ? 0.1 : 0.45, metres: 6, casts: true, shine: true });
  const soffit = standard('Timber', { map: timber(size), color: drawable ? 0xe6d6c8 : 0xb27a48, roughness: 0.62, metres: 3.2, emissive: 0x7a5433, emissiveIntensity: 0.55 });
  const ceiling = standard('Ceiling', { map: slats(size), color: drawable ? 0xffffff : 0xb27a48, roughness: 0.6, metres: 2.4, emissive: 0xffe2c0, emissiveIntensity: 0.5 });
  // Lit through its own picture, so that the gaps between the slats stay dark.
  if (ceiling.map) ceiling.emissiveMap = ceiling.map;
  const glass = standard('Glass', { color: low ? 0x4f7f8d : 0x3c6473, roughness: low ? 0.3 : 0.04, metalness: low ? 0 : 0.85, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide, shine: true });
  const skylight = standard('Skylight', { color: 0x31495a, roughness: 0.12, metalness: low ? 0.2 : 0.7, shine: true });
  const slab = standard('Concrete', { map: concrete(size * 2), roughness: 0.93, metres: 24, ...layer(1) });
  const tar = standard('Asphalt', { map: asphalt(size * 2), vertexColors: true, roughness: 0.95, metres: 14, ...layer(2) });
  const marking = standard('Marking', { vertexColors: true, roughness: 0.8, ...layer(4) });
  const floor = standard('Floor', { map: polished(size), color: low ? 0xe4e6e6 : 0xa9adb0, roughness: 0.22, metalness: 0.05, metres: 3, ...layer(1) });
  if (env) floor.envMap = hallView();
  const shopfront = standard('Shops', { map: shops(low ? 256 : 384), roughness: 0.6, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 });
  if (shopfront.map) shopfront.emissiveMap = shopfront.map;
  const lamp = standard('Lamp', { color: 0xfff4dc, emissive: 0xffe3b0, emissiveIntensity: 1 });
  /** Screens and lit walls: their own colour, unshaded. */
  const glow = new MeshBasicMaterial({ vertexColors: true });
  glow.name = 'Glow';
  const leaf = standard('Leaves', { map: leaves(), color: drawable ? 0xffffff : 0x5f8f3f, alphaTest: 0.45, side: DoubleSide, roughness: 0.9, casts: true });
  const lettering = new Lettering(WORDS, low ? 1024 : 2048);
  const letters = new MeshBasicMaterial({ map: lettering.texture, vertexColors: true, transparent: true, alphaTest: 0.08, depthWrite: false, ...layer(6) });
  letters.name = 'Lettering';
  const signSheet = new Lettering(SIGNS, low ? 512 : 1024);
  const signs = letters.clone();
  signs.map = signSheet.texture;
  signs.name = 'Signs';
  signs.userData.order = 2;
  // Read through nothing: lettering goes on after the glass behind it.
  letters.userData.order = 2;
  glass.userData.order = 1;
  const shadow = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, alphaMap: blur(), depthWrite: false, ...layer(5) });
  shadow.name = 'SoftShadow';
  lit.push({ material: lamp, day: 0.9, night: 2.4 }, { material: shopfront, day: 0.6, night: 1.05 }, { material: ceiling, day: 0.5, night: 0.62 }, { material: soffit, day: 0.55, night: 0.3 });

  let [indoors, daylight] = [false, 1];
  const clear = () => {
    glass.opacity = indoors ? 0.1 : 0.26 + 0.3 * daylight;
    glass.color.setHex(low ? 0x4f7f8d : indoors ? 0x9fb9c2 : 0x3c6473);
  };
  const of = (material: Material, color?: number): Look => ({ material, color });
  return {
    paint, matt, roof, soffit, ceiling, glass, skylight, slab, tar, marking, floor, shopfront, lamp, leaf, letters, shadow, glow,
    /** The sky that glass and metal reflect, or null on phones. */
    env, reflective,
    /** The colours in use, each drawn with one of the materials above. */
    look: {
      white: of(paint, 0xe9ebea), pale: of(paint, 0xcfd3d4), frame: of(paint, 0x6f7a81), steel: of(paint, 0x4a5258), dark: of(paint, 0x23282c),
      glass: of(glass), roof: of(roof), soffit: of(soffit), ceiling: of(ceiling), skylight: of(skylight), lamp: of(lamp), slab: of(slab), floor: of(floor),
      asphalt: of(tar, 0xffffff), taxiway: of(tar, 0xd8d6d0), runway: of(tar, 0x9b9da0), shops: of(shopfront), leaf: of(leaf), shadow: of(shadow),
      mark: of(marking, 0xf2f0e8), yellow: of(marking, 0xe9b010), red: of(marking, 0xc23a2c), black: of(marking, 0x1d1f21), rubber: of(marking, 0x3a3b3d),
      soil: of(matt, 0x4a3a2c), bark: of(matt, 0x6d5138), hedge: of(matt, 0x4c7a38), planter: of(matt, 0xb9b8b2), seat: of(matt, 0x3f4549), wood: of(matt, 0xa87850), carpet: of(marking, 0x82868a), inlay: of(marking, 0x8f8a80),
      stone: of(paint, 0xd8d3c8), timber: of(paint, 0xa9713f), brass: of(paint, 0xb08d57), screen: of(paint, 0x1c4f9c), palm: of(matt, 0x3f7a34), palmLight: of(matt, 0x6a9c46),
    },
    /** Lettering laid from `origin` along `right`, `height` tall along `up`, centred. */
    write(parts: Parts, word: string, origin: P3, right: P3, up: P3, height: number, color = 0xffffff, stretch = 1) {
      const onSigns = SIGNS.includes(word);
      const { u0, u1, v0, v1, ratio } = (onSigns ? signSheet : lettering).of(word);
      const half = (height * ratio * stretch) / 2;
      const corner = (s: number, t: number): P3 =>
        [0, 1, 2].map((i) => origin[i]! + right[i]! * half * s + up[i]! * (height / 2) * t) as unknown as P3;
      parts.quad({ material: onSigns ? signs : letters, color }, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    },
    /** From inside, daylight comes through the glass; from outside it mostly shows the sky. */
    within(inside: boolean) {
      if (inside === indoors) return;
      indoors = inside;
      clear();
    },
    /** Dims the reflections after dark and turns the lights up. */
    setHour(hour: number) {
      const day = Math.max(0, Math.min(1, 2.2 - Math.abs(hour - 12.75) / 3.6));
      for (const material of reflective) material.envMapIntensity = 0.12 + 0.88 * day;
      // After dark the lit hall shows through the glass instead of the sky showing in it.
      daylight = day;
      clear();
      for (const { material, day: d, night } of lit) material.emissiveIntensity = night + (d - night) * day;
    },
  };
}
