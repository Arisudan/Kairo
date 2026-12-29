/**
 * The walls of the city's buildings. One material draws them all: window bays, frames, shopfronts,
 * the rooms behind the glass and the ones lit at night are worked out for each pixel, so a tower costs
 * a few triangles and a whole district one draw. Nothing is downloaded.
 */
import {
  BufferGeometry, Color, DataTexture, EquirectangularReflectionMapping, Float32BufferAttribute, LinearFilter, Mesh, MeshStandardMaterial,
  RepeatWrapping, RGBAFormat, ShapeUtils, SRGBColorSpace, Vector2,
} from 'three';

/** How a wall is made. Lengths in metres; `open` is the share of a bay and of a storey that is glass. */
export type Look = {
  wall: number;
  glass: number;
  bay: number;
  storey: number;
  open: [number, number];
  /** A tall glazed storey at street level, with goods on show, or a lobby. */
  shop?: boolean | 'lobby';
  /** 0 for plaster and stone, up to 1 for polished metal. */
  gloss?: number;
  /** Glazing bars that divide each window. */
  bars?: number;
};
export type Outline = readonly (readonly [x: number, z: number])[];
/** Height of a shop storey. */
export const SHOP = 4.5;

/** A footprint's corners in the order the walls need: along the south side, then the east. */
export const rect = (minX: number, maxX: number, minZ: number, maxZ: number, cut = 0): Outline => (cut
  ? [[minX + cut, maxZ], [maxX - cut, maxZ], [maxX, maxZ - cut], [maxX, minZ + cut], [maxX - cut, minZ], [minX + cut, minZ], [minX, minZ + cut], [minX, maxZ - cut]]
  : [[minX, maxZ], [maxX, maxZ], [maxX, minZ], [minX, minZ]]);
export const oval = (x: number, z: number, rx: number, rz: number, sides = 28): Outline =>
  Array.from({ length: sides }, (_, i) => [x - rx * Math.cos((i / sides) * Math.PI * 2), z + rz * Math.sin((i / sides) * Math.PI * 2)] as const);

const FIELDS = { position: 3, normal: 3, aUv: 2, aSize: 4, aWall: 3, aGlass: 3, aLook: 4 } as const;

/** Collects walls and roofs, and turns them into one mesh. */
export class Walls {
  private readonly data = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, [] as number[]])) as Record<keyof typeof FIELDS, number[]>;
  private count = 0;

  private corner(x: number, y: number, z: number, n: readonly number[], u: number, v: number, size: readonly number[], wall: Color, glass: Color, look: readonly number[]) {
    const d = this.data;
    d.position.push(x, y, z);
    d.normal.push(n[0]!, n[1]!, n[2]!);
    d.aUv.push(u, v);
    d.aSize.push(...size);
    d.aWall.push(wall.r, wall.g, wall.b);
    d.aGlass.push(glass.r, glass.g, glass.b);
    d.aLook.push(...look);
    this.count++;
  }

  /** Walls round `outline` from `y0` to `y1`, and a flat roof. A narrower `top` makes them lean in. */
  prism(look: Look, outline: Outline, y0: number, y1: number, { roof = 0x8b8d8c, top = outline, cap = true }: { roof?: number | undefined; top?: Outline | undefined; cap?: boolean } = {}) {
    const wall = new Color(look.wall);
    const glass = new Color(look.glass);
    const height = y1 - y0;
    const base = look.shop ? SHOP : 0;
    const storey = (height - base) / Math.max(1, Math.round((height - base) / look.storey));
    outline.forEach((a, i) => {
      const j = (i + 1) % outline.length;
      const [b, c, d] = [outline[j]!, top[j]!, top[i]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.01) return;
      const bay = length / Math.max(1, Math.round(length / look.bay));
      const n = [-(b[1] - a[1]) / length, 0, (b[0] - a[0]) / length];
      // Windows in the narrowest strips would be slits.
      const size = length < 1.2 ? [bay, 0, 0, 0] : [bay, storey, ...look.open];
      const extra = [((this.count * 7) % 97) / 97, look.shop ? (look.shop === 'lobby' ? 1 : 2) : 0, look.gloss ?? 0, look.bars ?? 0];
      const put = (p: readonly [number, number], y: number, u: number) => this.corner(p[0], y, p[1], n, u, y - y0, size, wall, glass, extra);
      put(a, y0, 0); put(b, y0, length); put(c, y1, length);
      put(a, y0, 0); put(c, y1, length); put(d, y1, 0);
    });
    if (cap) this.roof(roof, top, y1);
  }

  roof(color: number, outline: Outline, y: number) {
    const wall = new Color(color);
    const points = outline.map(([x, z]) => new Vector2(x, -z));
    for (const face of ShapeUtils.triangulateShape(points, [])) {
      for (const i of face) this.corner(points[i]!.x, y, -points[i]!.y, [0, 1, 0], points[i]!.x, -points[i]!.y, [1, 0, 0, 0], wall, wall, [0, 0, 0, 0]);
    }
  }

  mesh(name: string): Mesh | null {
    if (!this.count) return null;
    const geometry = new BufferGeometry();
    for (const [key, size] of Object.entries(FIELDS)) geometry.setAttribute(key, new Float32BufferAttribute(this.data[key as keyof typeof FIELDS], size));
    const mesh = new Mesh(geometry, material());
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** A blue sky, a bright haze and a dark city below it, for the glass to reflect. */
function sky(): DataTexture {
  const [w, h] = [128, 64];
  const pixels = new Uint8Array(w * h * 4);
  const stops: [number, number][] = [[0, 0x4d5257], [0.44, 0x6d7274], [0.5, 0xf4ead6], [0.56, 0xcfe0ee], [0.75, 0x7fb0e0], [1, 0x3f76bd]];
  const at = new Color();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Rooftops of different heights along the horizon.
    const v = y / (h - 1) - 0.035 * (((Math.floor(x / 3) * 37) % 11) / 11) * (y > 28 && y < 36 ? 1 : 0);
    const i = Math.max(1, stops.findIndex(([s]) => s >= v));
    const [[from, a], [to, b]] = [stops[i - 1]!, stops[i]!];
    at.set(a).lerp(new Color(b), Math.min(1, Math.max(0, (v - from) / (to - from)))).convertLinearToSRGB();
    pixels.set([at.r * 255, at.g * 255, at.b * 255, 255], (y * w + x) * 4);
  }
  const texture = new DataTexture(pixels, w, h, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const night = { value: 0 };
let shared: MeshStandardMaterial | null = null;

/** Lights the rooms and dims what the glass reflects. */
export function facadesAtNight(on: boolean) {
  night.value = on ? 1 : 0;
  if (shared) shared.envMapIntensity = on ? 0.08 : 0.85;
}

function material(): MeshStandardMaterial {
  if (shared) return shared;
  shared = new MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMap: sky(), envMapIntensity: 0.85 });
  shared.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aUv; attribute vec4 aSize; attribute vec3 aWall; attribute vec3 aGlass; attribute vec4 aLook;
varying vec2 vAt; varying vec4 vSize; varying vec3 vWall; varying vec3 vGlass; varying vec4 vLook; varying vec3 vSpot; varying vec3 vOut;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vAt = aUv; vSize = aSize; vWall = aWall; vGlass = aGlass; vLook = aLook; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uNight;
varying vec2 vAt; varying vec4 vSize; varying vec3 vWall; varying vec3 vGlass; varying vec4 vLook; varying vec3 vSpot; varying vec3 vOut;
float pick(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', PIXEL)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.88, 0.32, vLook.z), 0.07, pane);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vLook.z * 0.55, 0.62, pane);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  return shared;
}

const PIXEL = /* glsl */ `
float pane = 0.0;
vec3 glow = vec3(0.0);
diffuseColor.rgb = vWall;
if (vSize.y > 0.0) {
  vec2 cell = vSize.xy;
  vec2 open = vSize.zw;
  float up = vAt.y;
  bool shop = vLook.y > 0.5 && up < ${SHOP.toFixed(1)};
  if (shop) { cell.y = ${SHOP.toFixed(1)}; open = vec2(0.94, 0.76); }
  else if (vLook.y > 0.5) up -= ${SHOP.toFixed(1)};
  vec2 blur = max(fwidth(vAt) / cell, vec2(0.0005));
  vec2 grid = vec2(vAt.x, up) / cell;
  vec2 id = floor(grid);
  vec2 f = grid - id;
  vec2 low = (1.0 - open) * vec2(0.5, shop ? 0.14 : 0.5);
  vec2 high = low + open;
  vec2 cut = smoothstep(low - blur, low + blur, f) * (1.0 - smoothstep(high - blur, high + blur, f));
  // Too far off to tell the windows apart: their average.
  float far = clamp(max(blur.x, blur.y) * 1.8 - 0.35, 0.0, 1.0);
  pane = mix(cut.x * cut.y, open.x * open.y, far);
  vec2 rim = min(f - low, high - f) * cell;
  vec2 soft = blur * cell;
  float bars = 1.0 - smoothstep(0.05, 0.05 + soft.x, rim.x) * smoothstep(0.05, 0.05 + soft.y, rim.y);
  if (vLook.w > 0.5) {
    float part = open.x / (vLook.w + 1.0);
    float bar = abs(fract((f.x - low.x) / part + 0.5) - 0.5) * part * cell.x;
    bars = max(bars, 1.0 - smoothstep(0.03, 0.03 + soft.x, bar));
  }
  bars *= 1.0 - far;
  // The room behind: a box that the line of sight is followed into.
  vec3 n = normalize(vOut);
  vec3 along = vec3(n.z, 0.0, -n.x);
  vec3 sight = normalize(vSpot - cameraPosition);
  vec3 ray = vec3(dot(sight, along), sight.y, max(0.02, -dot(sight, n)));
  vec3 room = vec3(cell, shop ? 7.0 : 4.5);
  vec3 from = vec3(f * cell, 0.0);
  vec3 reach = vec3((ray.x > 0.0 ? room.x - from.x : -from.x) / (abs(ray.x) < 0.001 ? 0.001 : ray.x), (ray.y > 0.0 ? room.y - from.y : -from.y) / (abs(ray.y) < 0.001 ? 0.001 : ray.y), room.z / ray.z);
  float t = min(reach.x, min(reach.y, reach.z));
  vec3 hit = from + ray * t;
  float chance = pick(vec3(id + 3.0, vLook.x * 91.0));
  float other = pick(vec3(id.yx + 17.0, vLook.x * 53.0));
  vec3 tint = mix(vec3(0.72, 0.68, 0.6), vec3(0.62, 0.68, 0.74), other);
  vec3 inside = t == reach.z ? tint * 0.8 : t == reach.x ? tint * 0.6 : ray.y > 0.0 ? vec3(0.95) : vec3(0.32, 0.27, 0.22);
  // Things standing against the back wall, and a ceiling light.
  if (shop && vLook.y > 1.5 && t < reach.y) {
    // Shelves of goods along the back and side walls, and a lit panel over them.
    float side = t == reach.z ? hit.x : hit.z;
    vec2 shelf = vec2(side * 3.4, hit.y * 2.4);
    float goods = pick(vec3(floor(shelf), chance * 40.0));
    vec3 ware = goods < 0.4 ? vec3(0.86, 0.82, 0.74) : goods < 0.55 ? vec3(0.3, 0.38, 0.46) : goods < 0.7 ? vec3(0.62, 0.42, 0.28) : goods < 0.85 ? vec3(0.42, 0.5, 0.38) : vec3(0.72, 0.36, 0.28);
    vec2 gap = fract(shelf);
    float full = step(0.12, gap.x) * step(0.16, gap.y) * step(gap.y, 0.5 + goods * 0.45);
    if (hit.y < 2.5) inside = mix(tint * 0.5, ware, full * 0.8);
    else inside = mix(tint, vec3(1.0, 0.95, 0.85), 0.5);
  } else if (t == reach.z && hit.y < room.y * 0.45 && pick(vec3(floor(hit.x * 1.6), id)) > 0.45) inside *= vec3(0.45);
  inside *= 1.0 - 0.45 * clamp(hit.z / room.z, 0.0, 1.0);
  // Blinds, let down by different amounts.
  float blind = shop ? 0.0 : step(high.y - f.y, open.y * (chance > 0.55 ? (chance - 0.55) * 1.7 : 0.0));
  inside = mix(inside, vec3(0.8, 0.78, 0.72), blind * 0.8);
  inside = mix(inside, vec3(0.42), far);
  float lit = shop ? 1.0 : step(0.52, other);
  lit = mix(lit, 0.45, far);
  vec3 lamp = shop ? vec3(1.0, 0.82, 0.58) : mix(vec3(1.0, 0.78, 0.5), vec3(0.86, 0.93, 1.0), step(0.8, chance));
  float clear = pane * (1.0 - bars) * (1.0 - 0.7 * pow(1.0 - ray.z, 3.0));
  glow = inside * lamp * clear * mix(shop ? 0.55 : 0.14, lit * (shop ? 1.1 : 0.72), uNight);
  // Joints between storeys, and a little unevenness from panel to panel.
  float joint = (1.0 - smoothstep(0.02, 0.02 + soft.y, min(f.y, 1.0 - f.y) * cell.y)) * (1.0 - far);
  vec3 wall = vWall * (0.96 + 0.08 * pick(vec3(id, 5.0))) * (1.0 - 0.28 * joint);
  // The window sits back in the wall, so its head is in shade.
  float shade = mix(1.0, smoothstep(0.0, 0.5, (high.y - f.y) * cell.y), 0.5 * (1.0 - far));
  vec3 glass = vGlass * shade;
  if (shop) glass *= 0.45;
  // Rain and dust darken the foot of a wall.
  wall *= 0.86 + 0.14 * smoothstep(0.0, 1.6, vAt.y);
  diffuseColor.rgb = mix(wall, mix(glass, vWall * 0.35 + 0.05, bars), pane);
  pane *= 1.0 - bars * 0.8;
} else if (vOut.y > 0.5) {
  diffuseColor.rgb *= 0.94 + 0.12 * pick(vec3(floor(vAt * 0.6), 2.0));
}
`;
