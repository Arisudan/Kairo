/**
 * The terminal bay at gate C: a dark glass wall under a curved roof with a timber underside, carried
 * on two forked columns, a jet bridge docked to the aircraft's forward door, and the paving and markings in front of it. Geometry is built in code
 * and merged by material; flat colours share a material through vertex colours, to keep draw calls
 * low. The five textures are drawn here, so there is nothing to download: concrete joints, metal
 * seams, timber boards, a sky to reflect and a soft shadow.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, EquirectangularReflectionMapping, Float32BufferAttribute,
  Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace,
  Vector3, type Material, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAY, BAY_COLUMNS, BRIDGE_C, STANDS, STAND_Z, TERMINAL } from '../../data/airportPlan.ts';

/** Height the terminal's sill walls reach; everything above it lifts away with the roof. */
const SILL = 2.2;
/** The solid band between the ground floor and the tall glass above it. */
const BAND = [4.4, 5.3] as const;
/** The roof shell: how far it reaches past the end walls, and behind the bay. */
const PAST = 6;
const ROOF_BACK = TERMINAL.minZ + BAY.depth + 1.2;
const MID = (BAY.minX + BAY.maxX) / 2;
const HALF = (BAY.maxX - BAY.minX) / 2 + PAST;

const arch = (x: number) => Math.cos((Math.min(1, Math.abs(x - MID) / HALF) * Math.PI) / 2);
/** Where the canopy ends in front of the glass: furthest out at the crown. */
const lip = (x: number) => TERMINAL.minZ - 3.2 - 5.2 * arch(x);
/** An arch along the building that also lifts towards the airfield. */
const roofTop = (x: number, z: number) => 9.6 + 6.4 * arch(x) + 2.2 * ((ROOF_BACK - z) / 30) ** 2;
/** Deep over the hall and thin at the edges. */
const roofUnder = (x: number, z: number) => roofTop(x, z) - 0.45 - 0.75 * Math.max(0, Math.min(1, (z - lip(x)) / 8)) * arch(x);
/** How far the outer end of the bridge draws back when no aircraft is at the gate. */
export const RETRACT = 2.4;

type Surface = 'concrete' | 'seams' | 'timber';
/** A material, or one flat colour of a material that takes its colours from the vertices. */
type Look = Material | { of: MeshStandardMaterial; color: number };

/** Seeded, so every visit and both sides of a comparison get the same wear. */
function noise(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Draws one tile of a surface, `metres` across. Without a DOM there is no texture. */
function tile(surface: Surface, size: number): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const random = noise(surface.length * 7919 + 13);
  // The metal tile is nearly white: each part's vertex colour tints it.
  const base = surface === 'concrete' ? '#a9a8a2' : surface === 'timber' ? '#b9834f' : '#f2f3f4';
  pen.fillStyle = base;
  pen.fillRect(0, 0, size, size);
  const speckle = surface === 'concrete' ? 2600 : 700;
  for (let i = 0; i < speckle; i++) {
    const shade = random() < 0.5 ? 0 : 255;
    pen.fillStyle = `rgba(${shade},${shade},${shade},${0.03 + random() * 0.07})`;
    const r = 1 + random() * (size / 200);
    pen.fillRect(random() * size, random() * size, r, r);
  }
  const line = (x: number, y: number, w: number, h: number, colour: string) => {
    pen.fillStyle = colour;
    pen.fillRect(x, y, w, h);
  };
  const thin = Math.max(1, size / 256);
  if (surface === 'concrete') {
    // Soft oil and water stains, then the slab joints.
    for (let i = 0; i < 9; i++) {
      const x = random() * size;
      const y = random() * size;
      const r = size * (0.05 + random() * 0.12);
      const stain = pen.createRadialGradient(x, y, 0, x, y, r);
      stain.addColorStop(0, 'rgba(60,54,46,0.16)');
      stain.addColorStop(1, 'rgba(60,54,46,0)');
      pen.fillStyle = stain;
      pen.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const at of [0, size / 2]) {
      line(at, 0, thin, size, '#6f6e69');
      line(0, at, size, thin, '#6f6e69');
    }
  }
  if (surface === 'timber') {
    // Boards of slightly different tones, each with a dark gap beside it.
    const board = size / 12;
    for (let i = 0; i < 12; i++) {
      line(i * board, 0, board, size, random() < 0.5 ? `rgba(70,34,8,${random() * 0.28})` : `rgba(255,214,160,${random() * 0.22})`);
      line(i * board, 0, Math.max(1, size / 170), size, '#5a3719');
    }
  }
  if (surface === 'seams') {
    for (const at of [0, size / 2]) {
      line(at, 0, thin, size, '#8b9197');
      line(at + thin, 0, thin, size, '#ffffff');
    }
    line(0, 0, size, thin, '#b4b9bd');
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** A small sky and ground for glass and metal to reflect. */
function sky(): Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createLinearGradient(0, 0, 0, 128);
  for (const [at, colour] of [[0, '#5d8fd1'], [0.42, '#bcd7ee'], [0.5, '#f4f1e8'], [0.54, '#8c8a80'], [1, '#4d4c47']] as const) {
    fade.addColorStop(at, colour);
  }
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 256, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  return texture;
}

/** A round soft shadow, for where the sun's shadow map does not reach. */
function softShadow(): Material {
  const material = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  if (typeof document === 'undefined') return material;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.55, '#aaaaaa');
  fade.addColorStop(1, '#000000');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  material.alphaMap = new CanvasTexture(canvas);
  return material;
}

/** Level rectangles `[x, z, width, depth]` at height `y`, drawn together. */
function flats(spots: [number, number, number, number][], y: number, material: Material) {
  const parts = spots.map(([x, z, w, d]) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z));
  const mesh = new Mesh(mergeGeometries(parts), material);
  parts.forEach((g) => g.dispose());
  return mesh;
}

/** UVs from world positions, along whichever way each face looks, so every tile is true to size. */
function worldUV(geometry: BufferGeometry, metres: number) {
  const at = geometry.getAttribute('position');
  const way = geometry.getAttribute('normal');
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const [nx, ny, nz] = [Math.abs(way.getX(i)), Math.abs(way.getY(i)), Math.abs(way.getZ(i))];
    const u = ny >= nx && ny >= nz ? at.getX(i) : nx > nz ? at.getZ(i) : at.getX(i);
    const v = ny >= nx && ny >= nz ? at.getZ(i) : at.getY(i);
    uv.set([u / metres, v / metres], i * 2);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

/** Parts collected by material, then merged into one mesh each. */
class Parts {
  private readonly lists = new Map<Material, BufferGeometry[]>();

  add(look: Look, geometry: BufferGeometry) {
    const material = 'of' in look ? look.of : look;
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geometry.index) geometry.dispose();
    if ('of' in look) {
      const { r, g, b } = new Color(look.color);
      const colors = new Float32Array(part.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
      part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    const list = this.lists.get(material) ?? [];
    list.push(part);
    this.lists.set(material, list);
  }

  box(look: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.add(look, new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  }

  post(look: Look, x: number, z: number, y0: number, y1: number, radius: number, sides = 10) {
    this.add(look, new CylinderGeometry(radius, radius, y1 - y0, sides).translate(x, (y0 + y1) / 2, z));
  }

  /** A box `width` by `height` running from `a` to `b`, offset sideways and up from that line. */
  beam(look: Look, a: Vector3, b: Vector3, width: number, height: number, side = 0, lift = 0) {
    const run = b.clone().sub(a);
    const geometry = new BoxGeometry(width, height, run.length()).translate(side, lift, 0);
    geometry.applyMatrix4(new Matrix4().lookAt(b, a, new Vector3(0, 1, 0)));
    geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.add(look, geometry);
  }

  /** A square post that tapers from `r0` to `r1` on its way from `a` to `b`. */
  taper(look: Look, a: Vector3, b: Vector3, r0: number, r1: number) {
    const run = b.clone().sub(a);
    const smooth = new CylinderGeometry(r1, r0, run.length(), 4, 1).rotateY(Math.PI / 4);
    const geometry = smooth.toNonIndexed();
    smooth.dispose();
    geometry.computeVertexNormals();
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), run.normalize()));
    this.add(look, geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  }

  /** A curved surface through rows of points; it faces along (next row) x (next point). */
  sheet(look: Look, rows: Vector3[][]) {
    const wide = rows[0]!.length;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(rows.flat().flatMap((p) => p.toArray()), 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(rows.length * wide * 2), 2));
    const index: number[] = [];
    for (let r = 1; r < rows.length; r++) for (let i = 1; i < wide; i++) {
      const [a, b, c, d] = [(r - 1) * wide + i - 1, r * wide + i - 1, r * wide + i, (r - 1) * wide + i];
      index.push(a, b, c, a, c, d);
    }
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.add(look, geometry);
  }

  /** Only materials marked `casts` go through the shadow pass, which draws them a second time. */
  build(to: Group, scale: (material: Material) => number) {
    for (const [material, list] of this.lists) {
      const merged = mergeGeometries(list);
      list.forEach((g) => g.dispose());
      worldUV(merged, scale(material));
      const mesh = new Mesh(merged, material);
      mesh.castShadow = !!material.userData.casts;
      mesh.receiveShadow = !material.transparent;
      to.add(mesh);
    }
  }
}

export class TerminalBay {
  /** The paving, markings and bridge: always shown. */
  readonly group = new Group();
  /** Everything of the bay above the sill, hidden with the terminal roof. */
  readonly upper = new Group();
  /** The bridge's telescoping end and cab. */
  readonly head = new Group();
  private readonly reflective: MeshStandardMaterial[] = [];
  private shadow!: Mesh;
  private reach = 1;

  /** `low` is for phones: quarter-size textures and no reflections. */
  constructor(low = false) {
    this.group.name = 'TerminalBay';
    this.upper.name = 'TerminalBayUpper';
    this.head.name = 'JetBridgeHead';
    const size = low ? 256 : 512;
    const scales = new Map<Material, number>();
    const env = low ? null : sky();
    const textured = (surface: Surface, metres: number, options: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
      const map = tile(surface, size);
      const material = new MeshStandardMaterial({ ...options, map });
      scales.set(material, metres);
      return material;
    };
    const shine = <T extends MeshStandardMaterial>(material: T) => {
      material.envMap = env;
      this.reflective.push(material);
      return material;
    };
    const concrete = textured('concrete', 10, { color: typeof document === 'undefined' ? 0xa9a8a2 : 0xffffff, roughness: 0.92 });
    const metal = shine(textured('seams', 3, { vertexColors: true, roughness: 0.42, metalness: low ? 0.2 : 0.45 }));
    metal.userData.casts = true;
    const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const glass = shine(new MeshStandardMaterial({
      color: 0x35596a, roughness: 0.06, metalness: 0.55, transparent: true, opacity: low ? 0.7 : 0.6, depthWrite: false,
    }));
    const boards = textured('timber', 2.4, { color: typeof document === 'undefined' ? 0xb9834f : 0xffffff, roughness: 0.7 });
    boards.userData.casts = true; // The underside is what throws the roof's shadow.
    const lamp = new MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffe2a8, emissiveIntensity: 0.9 });
    // The lit wall at the back of the hall, which gives the dark glass its warmth.
    const glow = new MeshStandardMaterial({ color: 0xe6d3b3, emissive: 0xffc98a, emissiveIntensity: 0.95, roughness: 0.9 });
    const uv = (material: Material) => scales.get(material) ?? 4;
    const tinted = (of: MeshStandardMaterial, color: number) => ({ of, color });
    const panel = tinted(metal, 0xd9dbdc);
    const roof = tinted(metal, 0x969da4);
    const steel = tinted(metal, 0x4b535b);
    const frame = tinted(metal, 0xc9ced1);
    const rubber = tinted(paint, 0x1b1d20);
    const timber = tinted(paint, 0xa9805a);
    const pale = tinted(metal, 0xf1f1ee);
    const white = tinted(paint, 0xeeeae0);
    const yellow = tinted(paint, 0xe0b12e);
    const red = tinted(paint, 0xb8362a);
    const asphalt = tinted(paint, 0x43464a);
    const wear = tinted(paint, 0x6d6a64);

    const still = new Parts();
    this.pave(still, { concrete, asphalt, white, yellow, red, rubber, wear });
    this.building({ glass, frame: tinted(metal, 0x59636b), steel, roof, pale, glow, timber, boards, lamp }, uv);
    this.bridge(still, { glass, frame, steel, panel, roof, rubber, yellow }, uv);
    this.plinth(still, { glass, frame, steel });
    still.build(this.group, uv);

    // Under the fuselage, each engine and the main wheels of the aircraft at gate C.
    const stand = STANDS[2]!;
    const blots: [number, number, number, number][] = [[stand, STAND_Z, 7, 34], [stand, STAND_Z + 11, 1.6, 1.8]];
    for (const side of [-1, 1]) {
      blots.push([stand + side * 5.4, STAND_Z + 2.8, 3.4, 6], [stand + side * 2.6, STAND_Z + 0.4, 2.4, 2.4]);
    }
    this.shadow = flats(blots, 0.2, softShadow());
    this.group.add(this.shadow);
  }

  private pave(parts: Parts, m: Record<'concrete' | 'asphalt' | 'white' | 'yellow' | 'red' | 'rubber' | 'wear', Look>) {
    const { concrete, asphalt, white, yellow, red, rubber, wear } = m;
    const stand = STANDS[2]!;
    const edge = TERMINAL.minZ;
    // The stand and, where the lawn was, the strip up to the terminal with its service road.
    parts.box(concrete, stand - 21, stand + 21, 0.15, 0.171, STAND_Z - 22, BAY.apronZ);
    parts.box(concrete, BAY.minX - 4, BAY.maxX + 4, 0.15, 0.172, BAY.apronZ, edge);
    const road = { z0: BAY.apronZ + 0.6, z1: BAY.apronZ + 7.2 };
    parts.box(asphalt, BAY.minX - 4, BAY.maxX + 4, 0.172, 0.176, road.z0, road.z1);
    for (const z of [road.z0 + 0.15, road.z1 - 0.3]) parts.box(white, BAY.minX - 4, BAY.maxX + 4, 0.176, 0.179, z, z + 0.15);
    for (let x = BAY.minX - 3; x < BAY.maxX + 2; x += 5) {
      const z = (road.z0 + road.z1) / 2;
      parts.box(white, x, x + 2.4, 0.176, 0.179, z - 0.08, z + 0.08);
    }
    // The red line vehicles stay outside of while an aircraft is on the stand.
    const [left, right, back, front] = [stand - 17.5, stand + 17.5, STAND_Z - 19, BAY.apronZ - 1];
    for (const x of [left, right]) parts.box(red, x, x + 0.25, 0.171, 0.183, back, front);
    for (const z of [back, front]) parts.box(red, left, right + 0.25, 0.171, 0.183, z, z + 0.25);
    // Hatching under the bridge's drive column, which nothing may park on.
    const { x, z } = BRIDGE_C.drive;
    for (let i = -4; i <= 4; i++) {
      parts.beam(yellow, new Vector3(x - 1.8, 0.182, z + i * 0.9 - 1.2), new Vector3(x + 1.8, 0.182, z + i * 0.9 + 1.2), 0.18, 0.008);
    }
    // Drain channel along the building, and tyre marks on the way in.
    parts.box(rubber, BAY.minX - 4, BAY.maxX + 4, 0.172, 0.178, edge - 0.7, edge - 0.45);
    for (const [dx, from, to] of [[-2.9, -24, 1], [-2.3, -24, 1], [2.3, -24, 1], [2.9, -24, 1], [0.2, -22, 11]] as const) {
      parts.box(wear, stand + dx - 0.11, stand + dx + 0.11, 0.171, 0.1735, STAND_Z + from, STAND_Z + to);
    }
  }

  /** Glazes the sill wall under the bay, leaving the gate doorway. */
  private plinth(parts: Parts, m: Record<'glass' | 'frame' | 'steel', Look>) {
    const face = TERMINAL.minZ;
    const door = { minX: STANDS[2]! + 3, maxX: STANDS[2]! + 5.6 };
    for (const [from, to] of [[BAY.minX, door.minX], [door.maxX, BAY.maxX]] as const) {
      // A dark backing, as the wall behind is the old one.
      parts.box(m.steel, from, to, 0.17, SILL, face - 0.15, face - 0.02);
      parts.box(m.glass, from, to, 0.55, SILL, face - 0.19, face - 0.17);
      for (let x = from; x <= to; x += (to - from) / Math.round((to - from) / 2)) parts.box(m.frame, x - 0.04, x + 0.04, 0.55, SILL, face - 0.24, face - 0.15);
    }
  }

  private building(m: Record<'glass' | 'frame' | 'steel' | 'roof' | 'pale' | 'glow' | 'timber' | 'boards' | 'lamp', Look>, uv: (material: Material) => number) {
    const parts = new Parts();
    const { minX, maxX, depth } = BAY;
    const face = TERMINAL.minZ;
    const back = face + depth;
    const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
    const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
    const under = (x: number, z: number) => roofUnder(x, z) + 0.05;

    // Airside glass, up to the curve of the roof, with a mullion every 2 m and a transom every 2.2 m.
    const xs = steps(minX, maxX, (maxX - minX) / 2);
    parts.sheet(m.glass, xs.map((x) => [at(x, under(x, face), face + 0.12), at(x, SILL, face + 0.12)]));
    for (const x of xs) parts.box(m.frame, x - 0.05, x + 0.05, SILL, under(x, face), face, face + 0.26);
    const transoms = [SILL, 7.5, 9.7, 11.9, 14.1];
    for (const y of transoms) {
      const fits = xs.filter((x) => under(x, face) > y + 0.2);
      if (fits.length > 1) parts.box(m.frame, fits[0]!, fits[fits.length - 1]!, y, y + 0.1, face - 0.02, face + 0.28);
    }
    parts.box(m.pale, minX - 0.2, maxX + 0.2, BAND[0], BAND[1], face - 0.35, face + 0.3);
    // Both ends, from the roof of the terminal beside them.
    const zs = steps(face, back, 8);
    for (const [x, side] of [[minX, -1], [maxX, 1]] as const) {
      const rows = zs.map((z) => [at(x, under(x, z), z), at(x, 4.7, z)]);
      parts.sheet(m.glass, side < 0 ? rows.reverse() : rows);
      for (const z of zs) parts.box(m.frame, x - 0.07, x + 0.07, SILL, under(x, z), z - 0.07, z + 0.07);
      for (const y of transoms.slice(1, 3)) parts.box(m.frame, x - 0.08, x + 0.08, y, y + 0.1, face, back);
    }
    // Back wall above the departure hall, with a band of high windows. Its inner face is warm.
    for (const [z, look, flip] of [[back, m.pale, true], [back - 0.3, m.glow, false]] as const) {
      for (const [low, high] of [[() => 4.3, () => 8.4], [() => 10, (x: number) => under(x, z)]] as const) {
        parts.sheet(look, (flip ? [...xs].reverse() : xs).map((x) => [at(x, high(x), z), at(x, low(), z)]));
      }
    }
    for (const x of steps(minX, maxX, 10)) parts.box(m.frame, x - 0.08, x + 0.08, 8.4, 10, back - 0.3, back);
    parts.box(m.glass, minX, maxX, 8.4, 10, back - 0.17, back - 0.13);
    // Inside, seen through the glass: a gallery with its rail, and rows of warm lamps.
    parts.box(m.timber, minX + 0.3, maxX - 0.3, BAND[0], BAND[1], back - 9, back - 0.4);
    parts.box(m.frame, minX + 0.3, maxX - 0.3, 6.3, 6.38, back - 9.04, back - 8.92);
    for (const x of steps(minX + 0.3, maxX - 0.3, 10)) parts.box(m.frame, x - 0.03, x + 0.03, BAND[1], 6.3, back - 9.01, back - 8.95);
    for (const x of steps(minX + 2.4, maxX - 5.6, 6)) {
      for (const z of [face + 3.5, face + 8, face + 12.5]) {
        const y = Math.min(roofUnder(x, z), roofUnder(x + 3.2, z)) - 0.25;
        parts.box(m.lamp, x, x + 3.2, y, y + 0.08, z, z + 0.22);
      }
      parts.box(m.lamp, x, x + 3.2, BAND[0] - 0.09, BAND[0] - 0.01, back - 6, back - 5.8);
    }

    // The roof: metal on top, timber beneath, and a pale edge all the way round.
    const along = steps(MID - HALF, MID + HALF, 26);
    const across = [0, 0.12, 0.25, 0.4, 0.6, 0.8, 1];
    const deep = (x: number, t: number) => lip(x) + (ROOF_BACK - lip(x)) * t;
    parts.sheet(m.roof, [...along].reverse().map((x) => across.map((t) => at(x, roofTop(x, deep(x, t)), deep(x, t)))));
    parts.sheet(m.boards, along.map((x) => across.map((t) => at(x, roofUnder(x, deep(x, t)), deep(x, t)))));
    const edge = (points: [number, number][], ox: number, oz: number) => {
      parts.sheet(m.pale, points.map(([x, z]) => [
        at(x - ox, roofTop(x, z) + 0.12, z - oz), at(x, roofTop(x, z) + 0.12, z),
      ]));
      parts.sheet(m.pale, points.map(([x, z]) => [
        at(x, roofTop(x, z) + 0.12, z), at(x, roofUnder(x, z) - 0.08, z),
      ]));
      parts.sheet(m.pale, points.map(([x, z]) => [
        at(x, roofUnder(x, z) - 0.08, z), at(x - ox, roofUnder(x, z) - 0.03, z - oz),
      ]));
    };
    edge(along.map((x) => [x, lip(x)]), 0, -0.6);
    edge([...along].reverse().map((x) => [x, ROOF_BACK]), 0, 0.6);
    edge([...across].reverse().map((t) => [MID - HALF, deep(MID - HALF, t)]), -0.6, 0);
    edge(across.map((t) => [MID + HALF, deep(MID + HALF, t)]), 0.6, 0);
    // Rooflights laid on the curve, and small lamps set in the timber.
    for (let x = MID - 16; x < MID + 14; x += 8.5) {
      parts.sheet(m.glass, steps(x + 6, x, 3).map((px) => [face + 4, face + 9, face + 14].map((z) => at(px, roofTop(px, z) + 0.12, z))));
    }
    for (const x of steps(MID - 20, MID + 20, 10)) {
      const z = (lip(x) + face) / 2;
      const y = roofUnder(x, z);
      parts.box(m.lamp, x - 0.35, x + 0.35, y - 0.06, y + 0.04, z - 0.09, z + 0.09);
    }

    // Two forked columns: a foot, a trunk, two arms out to the canopy and one back to the wall head.
    for (const { x, z } of BAY_COLUMNS) {
      parts.box(m.pale, x - 0.7, x + 0.7, 0.17, 0.5, z - 0.7, z + 0.7);
      parts.taper(m.pale, at(x, 0.5, z), at(x, 6.6, z), 0.62, 0.86);
      const arms: [number, number, number, number][] = [[-5, -2.6, 0.62, 0.36], [5, -2.6, 0.62, 0.36], [0, 2.2, 0.45, 0.28]];
      for (const [dx, dz, r0, r1] of arms) {
        parts.taper(m.pale, at(x + Math.sign(dx) * 0.2, 6, z), at(x + dx, roofUnder(x + dx, z + dz) + 0.2, z + dz), r0, r1);
      }
    }
    // Gate entrance: a framed portal under the bridge.
    const gate = STANDS[2]! + 4.3;
    for (const x of [gate - 1.7, gate + 1.5]) parts.box(m.steel, x, x + 0.2, 0.17, 3, face - 0.45, face - 0.05);
    parts.box(m.steel, gate - 1.9, gate + 1.9, 3, 3.3, face - 1.4, face + 0.05);
    parts.box(m.lamp, gate - 1.2, gate + 1.2, 2.94, 3, face - 1, face - 0.6);
    parts.build(this.upper, uv);
  }

  private bridge(fixed: Parts, m: Record<'glass' | 'frame' | 'steel' | 'panel' | 'roof' | 'rubber' | 'yellow', Look>, uv: (material: Material) => number) {
    const moving = new Parts();
    const { link, rotunda, door, drive } = BRIDGE_C;
    const start = new Vector3(rotunda.x, rotunda.floor, rotunda.z);
    const end = new Vector3(door.x + 1.5, door.floor, door.z);
    // A tunnel: floor, roof, waist panels, a window band and ribs between `a` and `b`.
    const tunnel = (parts: Parts, a: Vector3, b: Vector3, width: number, height: number) => {
      const half = width / 2;
      parts.beam(m.steel, a, b, width, 0.24, 0, -0.12);
      parts.beam(m.roof, a, b, width + 0.12, 0.22, 0, height + 0.11);
      for (const side of [-half, half]) {
        parts.beam(m.panel, a, b, 0.1, 1.05, side, 0.52);
        parts.beam(m.glass, a, b, 0.04, height - 1.4, side, 1.05 + (height - 1.4) / 2);
        parts.beam(m.panel, a, b, 0.1, 0.35, side, height - 0.17);
      }
      const run = b.clone().sub(a);
      const across = new Vector3(run.z, 0, -run.x).normalize();
      for (let d = 0; d <= run.length(); d += 2.2) {
        const at = a.clone().addScaledVector(run, d / run.length());
        for (const side of [-half, half]) {
          const x = at.x + across.x * side;
          const z = at.z + across.z * side;
          parts.post(m.frame, x, z, at.y, at.y + height, 0.07, 6);
        }
      }
    };
    // Fixed link from the facade to the rotunda, level.
    tunnel(fixed, new Vector3(link.x, rotunda.floor, TERMINAL.minZ), start, 2.6, 2.7);
    // Rotunda drum, on its own column.
    fixed.post(m.steel, rotunda.x, rotunda.z, rotunda.floor - 0.35, rotunda.floor, 2, 20);
    fixed.post(m.panel, rotunda.x, rotunda.z, rotunda.floor, rotunda.floor + 1, 1.9, 20);
    fixed.post(m.glass, rotunda.x, rotunda.z, rotunda.floor + 1, rotunda.floor + 2.3, 1.86, 20);
    fixed.post(m.roof, rotunda.x, rotunda.z, rotunda.floor + 2.3, rotunda.floor + 3, 2.1, 20);
    fixed.post(m.steel, rotunda.x, rotunda.z, 0.17, rotunda.floor - 0.3, 0.55, 14);
    fixed.post(m.panel, rotunda.x, rotunda.z, 0.17, 0.55, 0.85, 14);
    // Outer tunnel stays; the inner one slides inside it, carrying the cab.
    const mid = start.clone().lerp(end, 0.62);
    tunnel(fixed, start.clone().lerp(end, 0.08), mid, 2.6, 2.7);
    tunnel(moving, start.clone().lerp(end, 0.45), end, 2.3, 2.45);
    // Drive column: two legs, a cross-beam and a wheeled bogie. It stays put, as its collision box does,
    // while the tunnel above slides back.
    const beneath = start.y + ((end.y - start.y) * (start.z - drive.z)) / (start.z - end.z) - 0.25;
    for (const dx of [-0.85, 0.85]) {
      fixed.post(m.steel, drive.x + dx, drive.z, 0.7, beneath, 0.16);
      fixed.add(m.rubber, new CylinderGeometry(0.55, 0.55, 0.42, 16).rotateZ(Math.PI / 2).translate(drive.x + dx * 1.15, 0.72, drive.z));
      fixed.add(m.frame, new CylinderGeometry(0.2, 0.2, 0.46, 10).rotateZ(Math.PI / 2).translate(drive.x + dx * 1.15, 0.72, drive.z));
    }
    fixed.box(m.yellow, drive.x - 1.1, drive.x + 1.1, 0.62, 0.95, drive.z - 0.22, drive.z + 0.22);
    fixed.box(m.steel, drive.x - 1.1, drive.x + 1.1, beneath - 0.25, beneath, drive.z - 0.2, drive.z + 0.2);
    // Cab against the door, and the folded bellows that seal to the fuselage.
    const skin = door.x;
    moving.box(m.steel, skin + 0.45, skin + 2.3, door.floor - 0.24, door.floor, door.z - 1.35, door.z + 1.35);
    moving.box(m.roof, skin + 0.45, skin + 2.3, door.floor + 2.35, door.floor + 2.6, door.z - 1.4, door.z + 1.4);
    for (const z of [door.z - 1.35, door.z + 1.27]) {
      moving.box(m.panel, skin + 0.45, skin + 2.3, door.floor, door.floor + 0.9, z, z + 0.08);
      moving.box(m.glass, skin + 0.45, skin + 2.3, door.floor + 0.9, door.floor + 2.35, z + 0.02, z + 0.06);
    }
    for (let i = 0; i < 4; i++) {
      const x0 = skin + i * 0.12;
      const grow = i % 2 ? 0.02 : 0.12;
      for (const z of [door.z - 0.72 - grow, door.z + 0.6]) moving.box(m.rubber, x0, x0 + 0.09, door.floor - 0.1, door.floor + 1.85 + grow, z, z + 0.12 + grow);
      moving.box(m.rubber, x0, x0 + 0.09, door.floor + 1.75, door.floor + 1.87 + grow, door.z - 0.72 - grow, door.z + 0.72 + grow);
    }
    moving.build(this.head, uv);
    this.group.add(this.head);
  }

  /** `docked` while the aircraft is at the gate; `hour` dims the reflections after dark. */
  update(dt: number, docked: boolean, hour: number) {
    const target = docked ? 1 : 0;
    this.reach += Math.sign(target - this.reach) * Math.min(Math.abs(target - this.reach), dt / 3);
    // The head draws back along the outer tunnel.
    const { rotunda, door } = BRIDGE_C;
    const back = new Vector3(rotunda.x - door.x - 1.5, rotunda.floor - door.floor, rotunda.z - door.z).normalize();
    this.head.position.copy(back.multiplyScalar((1 - this.reach) * RETRACT));
    this.shadow.visible = docked;
    const day = Math.max(0.15, Math.min(1, 1.3 - Math.abs(hour - 12.5) / 6));
    for (const material of this.reflective) material.envMapIntensity = day;
  }
}
