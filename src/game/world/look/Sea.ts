import {
  BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, RGBAFormat, ShaderMaterial,
  UniformsLib, UniformsUtils, Vector3, Vector4,
} from 'three';
import { ALL_LAND, BRIDGE, BRIDGE_CORNERS, HALT_LAND, HARBOUR_PIERS, MARINA_PIERS, SHORES, shorePoint, TOWN_BOUNDS } from '../land.ts';
import { drawnShore } from './Coast.ts';

/** Height of still water, in metres. */
export const SEA_LEVEL = -0.32;
/** The farthest from land that the shore map tells, in metres. */
export const SHORE_REACH = 40;

/**
 * Eight waves, four long and four short: length, the way they run in degrees, and height, all in metres.
 * No length is a multiple of another, and no two run the same way, so the sum does not come round again.
 */
export const WAVES = [
  [47.3, 18, 0.085], [31.7, -21, 0.07], [23.3, 52, 0.05], [15.1, -47, 0.036],
  [9.7, 77, 0.026], [6.13, -9, 0.019], [3.71, 39, 0.0125], [2.29, -68, 0.008],
] as const;
const LONG = 4;

/** Direction, wave number and angular speed (deep water: longer waves run faster) of each. */
const waves = WAVES.map(([length, turn, height]) => {
  const k = (2 * Math.PI) / length;
  const a = (turn * Math.PI) / 180;
  return { x: Math.cos(a), z: Math.sin(a), k, speed: Math.sqrt(9.81 * k), height };
});
/** Height of the four long waves over still water, as the vertex shader below moves them; for what floats. */
export function swellAt(x: number, z: number, time: number): number {
  let [fromX, fromZ, height] = [x, z, 0];
  // A crest is drawn a little away from where it was worked out: look there instead.
  for (let i = 0; i < 2; i++) {
    let [mx, mz] = [0, 0];
    height = 0;
    for (const w of waves.slice(0, LONG)) {
      const ph = w.k * (w.x * fromX + w.z * fromZ) - time * w.speed;
      mx += w.x * w.height * 0.8 * Math.cos(ph);
      mz += w.z * w.height * 0.8 * Math.cos(ph);
      height += w.height * Math.sin(ph);
    }
    [fromX, fromZ] = [x - mx, z - mz];
  }
  return height;
}

const n = (value: number) => value.toFixed(5);

/** Written out one by one: the graphics card then need not look anything up in a loop. */
const lifted = waves.slice(0, LONG).map((w) => `
  ph = ${n(w.k)} * dot( vec2( ${n(w.x)}, ${n(w.z)} ), at.xz ) - uTime * ${n(w.speed)};
  move += vec3( ${n(w.x * w.height * 0.8)}, ${n(w.height)}, ${n(w.z * w.height * 0.8)} ) * vec3( cos( ph ), sin( ph ), cos( ph ) );`).join('');
const sloped = waves.map((w, i) => `
  ph = ${n(w.k)} * dot( vec2( ${n(w.x)}, ${n(w.z)} ), at ) - uTime * ${n(w.speed)};
  part = ${i < LONG ? 'swell' : 'chop'} * ( 1.0 - smoothstep( ${n(0.12 / w.k)}, ${n(0.6 / w.k)}, grain ) );
  slope += vec2( ${n(w.x * w.k * w.height)}, ${n(w.z * w.k * w.height)} ) * cos( ph ) * part;${i < LONG ? `
  crest += sin( ph ) * ${n(w.height / 0.241)};` : ''}`).join('');

const VERTEX = /* glsl */`
#include <common>
#include <fog_pars_vertex>
uniform float uTime;
uniform sampler2D uShore;
uniform vec4 uArea;
varying vec3 vAt;
void main() {
  vec4 at = modelMatrix * vec4( position, 1.0 );
  vec2 shore = textureLod( uShore, ( at.xz - uArea.xy ) * uArea.zw, 0.0 ).rg;
  float ph;
  vec3 move = vec3( 0.0 );${lifted}
  // Flat under the land and out of sight, and lower as the water gets shallow.
  float away = distance( at.xz, cameraPosition.xz );
  move *= smoothstep( 0.0, 0.7, shore.r ) * ( 1.0 - smoothstep( 260.0, 420.0, away ) );
  // The water runs up the sand and back.
  move.y += shore.g * ( 1.0 - smoothstep( 0.05, 0.4, shore.r ) ) * 0.055 * sin( uTime * 0.75 + 5.0 * sin( at.x * 0.037 ) + 3.0 * sin( at.z * 0.061 ) );
  at.xyz += move;
  vAt = at.xyz;
  vec4 mvPosition = viewMatrix * at;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform float uLight;
uniform vec3 uSky;
uniform vec3 uSun;
uniform sampler2D uShore;
uniform sampler2D uRipple;
uniform vec4 uArea;
varying vec3 vAt;
void main() {
  vec2 at = vAt.xz;
  vec3 eye = isOrthographic ? vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) : normalize( cameraPosition - vAt );
  // Metres of sea to a pixel: waves finer than that are left out, or they would sparkle.
  vec2 dx = dFdx( at ), dy = dFdy( at );
  float grain = sqrt( max( dot( dx, dx ), dot( dy, dy ) ) );
  vec2 shore = texture2D( uShore, ( at - uArea.xy ) * uArea.zw ).rg;
  float off = shore.r * ${n(SHORE_REACH)};
  float beach = shore.g;
  vec4 broad = texture2D( uRipple, at * 0.0043 + uTime * vec2( 0.0009, 0.0004 ) );
  vec4 fine = texture2D( uRipple, at * 0.061 + uTime * vec2( 0.013, 0.007 ) + broad.rg * 0.6 );
  vec4 finer = texture2D( uRipple, mat2( 0.79, 0.61, - 0.61, 0.79 ) * at * 0.173 - uTime * vec2( 0.019, 0.026 ) );
  // Gusts roughen some stretches and leave others smooth.
  float gust = 0.55 + 0.9 * broad.b;
  float ph, part, crest = 0.0;
  float swell = smoothstep( 0.0, 0.7, shore.r );
  float chop = gust * ( 0.35 + 0.65 * smoothstep( 0.0, 0.4, shore.r ) );
  vec2 slope = vec2( 0.0 );${sloped}
  slope += ( ( fine.rg - 0.5 ) * 0.2 + ( finer.rg - 0.5 ) * 0.17 ) * chop;
  vec3 up = normalize( vec3( - slope.x, 1.0, - slope.y ) );

  float facing = max( dot( up, eye ), 0.02 );
  float mirror = 0.02 + 0.98 * pow( 1.0 - facing, 5.0 ) * 0.72;
  vec3 back = reflect( - eye, up );
  vec3 sky = uSky * mix( vec3( 1.06, 1.04, 1.02 ), vec3( 0.6, 0.74, 0.9 ), smoothstep( 0.0, 0.7, back.y ) );
  // Light that has been down in the water: blue-green where it is deep, sand showing through by a beach.
  float depth = max( off - 2.2, 0.0 );
  vec3 deep = vec3( 0.012, 0.070, 0.092 ) * ( 0.85 + 0.35 * broad.b ) + vec3( 0.0, 0.022, 0.02 ) * crest;
  vec3 shallow = mix( vec3( 0.045, 0.16, 0.165 ), vec3( 0.10, 0.31, 0.29 ), beach );
  vec3 body = mix( deep, shallow, exp( - depth * 0.13 ) );
  body = mix( body, vec3( 0.42, 0.37, 0.24 ), beach * exp( - depth * 0.62 ) * 0.85 );
  // The side of a wave that leans to the sun lets more light in.
  body *= clamp( 1.0 - dot( slope, uSun.xz ) * 5.0, 0.55, 1.7 );
  vec3 colour = mix( body * ( 0.12 + 0.88 * uLight ), sky, mirror );

  float glint = pow( max( dot( back, uSun ), 0.0 ), 220.0 );
  colour += vec3( 1.0, 0.86, 0.66 ) * glint * uLight * 2.4;

  // Surf: broken lines that run in to the beach, and lace where they end.
  float lace = fine.b * 0.55 + finer.b * 0.45;
  float wash = sin( off * 0.62 + uTime * 0.7 + broad.b * 9.0 + fine.a );
  float lines = smoothstep( 0.55, 1.0, wash ) * smoothstep( 15.0, 5.0, off ) * 0.8;
  float edge = smoothstep( 5.2 + 0.9 * wash, 2.7, off );
  float surf = beach * max( lines, edge ) + ( 1.0 - beach ) * 0.55 * smoothstep( 1.8, 0.2, off );
  float foam = smoothstep( 0.62, 0.95, lace * 0.75 + surf * 0.62 ) * step( 0.01, surf );
  colour = mix( colour, vec3( 0.78, 0.82, 0.82 ) * ( 0.15 + 0.85 * uLight ), foam * 0.92 );

  gl_FragColor = vec4( colour, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * How far each spot of sea is from land, and whether that land is beach. Only the squares round each
 * piece of land are worked out, so it takes a few milliseconds.
 */
export function shoreMap(size = 512) {
  const pad = SHORE_REACH + 5;
  const { minX, maxX, minZ, maxZ } = TOWN_BOUNDS;
  const area = { x: minX - pad, z: minZ - pad, w: maxX - minX + 2 * pad, d: maxZ - minZ + 2 * pad };
  const away = new Float32Array(size * size).fill(SHORE_REACH);
  const sand = new Uint8Array(size * size);
  const each = (a: { minX: number; maxX: number; minZ: number; maxZ: number }, isSand: boolean, far: (x: number, z: number) => number) => {
    const col = (x: number) => Math.min(size - 1, Math.max(0, Math.floor(((x - area.x) / area.w) * size)));
    const row = (z: number) => Math.min(size - 1, Math.max(0, Math.floor(((z - area.z) / area.d) * size)));
    for (let j = row(a.minZ - pad); j <= row(a.maxZ + pad); j++) {
      const z = area.z + ((j + 0.5) / size) * area.d;
      for (let i = col(a.minX - pad); i <= col(a.maxX + pad); i++) {
        const at = j * size + i;
        const d = far(area.x + ((i + 0.5) / size) * area.w, z);
        if (d < away[at]!) {
          away[at] = d;
          sand[at] = isSand ? 1 : 0;
        }
      }
    }
  };
  // Bridges and piers stand over the water; the sea goes on under them.
  const over = new Set([...BRIDGE, ...BRIDGE_CORNERS, ...HALT_LAND, ...HARBOUR_PIERS, ...MARINA_PIERS]);
  for (const l of ALL_LAND) {
    if (!over.has(l)) each(l, false, (x, z) => Math.hypot(Math.max(0, l.minX - x, x - l.maxX), Math.max(0, l.minZ - z, z - l.maxZ)));
  }
  for (const shore of SHORES) {
    const sign = shore.side === 'west' || shore.side === 'north' ? -1 : 1;
    const sideways = shore.side === 'west' || shore.side === 'east';
    const points = drawnShore(shore);
    for (let k = 1; k < points.length; k++) {
      const [[a, ra], [b, rb]] = [points[k - 1]!, points[k]!];
      const [[ax, az], [bx, bz]] = [shorePoint(shore, a, ra), shorePoint(shore, b, rb)];
      const long = (bx - ax) ** 2 + (bz - az) ** 2;
      each({ minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) }, true, (x, z) => {
        const [along, out] = sideways ? [z, (x - shore.base) * sign] : [x, (z - shore.base) * sign];
        if (along >= a && along <= b && out >= 0 && out <= ra + ((rb - ra) * (along - a)) / (b - a)) return 0;
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long));
        return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
      });
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < away.length; i++) data.set([Math.round((away[i]! / SHORE_REACH) * 255), sand[i]! * 255, 0, 255], i * 4);
  return { data, size, area };
}

/** Small ripples that repeat without a seam: their slope in red and green, and two cloudy noises for foam and gusts. */
let made: DataTexture | undefined;
export const ripples = () => (made ??= drawRipples());

function drawRipples(size = 128) {
  const data = new Uint8Array(size * size * 4);
  let seed = 20261;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = (cells: number) => Array.from({ length: cells * cells }, next);
  const layers = [[4, 0.42], [8, 0.27], [16, 0.19], [32, 0.12]].map(([cells, part]) => ({ cells: cells!, part: part!, a: grid(cells!), b: grid(cells!) }));
  const soft = (t: number) => t * t * (3 - 2 * t);
  // Layer by layer, as the places between the cells are the same for every row and column.
  const noise = (from: 'a' | 'b') => {
    const sum = new Float64Array(size * size);
    for (const { cells, part, [from]: grid } of layers) {
      const cell = Array.from({ length: size }, (_, x) => Math.floor((x / size) * cells));
      const share = cell.map((i, x) => soft((x / size) * cells - i));
      for (let y = 0; y < size; y++) {
        const [near, far, g] = [cell[y]! * cells, ((cell[y]! + 1) % cells) * cells, share[y]!];
        for (let x = 0; x < size; x++) {
          const [i, k, f] = [cell[x]!, (cell[x]! + 1) % cells, share[x]!];
          sum[y * size + x]! += part * ((grid[near + i]! * (1 - f) + grid[near + k]! * f) * (1 - g) + (grid[far + i]! * (1 - f) + grid[far + k]! * f) * g);
        }
      }
    }
    return sum;
  };
  const height = new Float32Array(noise('a'));
  const gusts = noise('b');
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]!;
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const stretch = (v: number) => (v - 0.5) * 1.7 + 0.5;
    data.set([byte(0.5 + (h(x + 1, y) - h(x - 1, y)) * 4), byte(0.5 + (h(x, y + 1) - h(x, y - 1)) * 4), byte(stretch(h(x, y))), byte(stretch(gusts[y * size + x]!))], (y * size + x) * 4);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

/** Rings that widen from the middle: fine where waves are seen to rise and fall, coarse out to the horizon. */
function rings(spokes = 80, count = 50) {
  const position = [0, 0, 0];
  const index: number[] = [];
  for (let r = 0; r < count; r++) {
    const radius = r < 34 ? 1.6 * (r + 1) + 0.075 * r * r : 138 * 1.17 ** (r - 33);
    for (let s = 0; s < spokes; s++) {
      const turn = ((s + (r % 2) / 2) / spokes) * Math.PI * 2;
      position.push(Math.cos(turn) * radius, 0, Math.sin(turn) * radius);
      const [a, b] = [1 + r * spokes + s, 1 + r * spokes + ((s + 1) % spokes)];
      if (r === 0) index.push(0, b, a);
      else index.push(a - spokes, b, a, a - spokes, b - spokes, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

export class Sea {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private frames = 0;
  private shore: ReturnType<typeof shoreMap> | null = null;

  constructor() {
    const everywhere = new DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, RGBAFormat);
    everywhere.needsUpdate = true;
    const material = new ShaderMaterial({
      name: 'Sea', fog: true, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: UniformsUtils.merge([UniformsLib.fog, {
        uTime: { value: 0 }, uLight: { value: 1 }, uSky: { value: new Color() }, uSun: { value: new Vector3(0, 1, 0) },
        uShore: { value: null }, uRipple: { value: null }, uArea: { value: new Vector4(0, 0, 1, 1) },
      }]),
    });
    material.uniforms.uShore!.value = everywhere;
    material.uniforms.uRipple!.value = ripples();
    this.mesh = new Mesh(rings(), material);
    this.mesh.name = 'Sea';
    this.mesh.position.y = SEA_LEVEL;
    this.mesh.frustumCulled = false;
    // After everything solid, so that nothing is spent on the sea under the land.
    this.mesh.renderOrder = 1;
  }

  /** Goes with whoever is watching. `light` is 1 by day; `time` stands still for whoever asked for less motion. */
  update(eye: Vector3, sky: Color, sun: Vector3, light: number, time: number) {
    const { uniforms } = this.mesh.material;
    this.mesh.position.set(eye.x, SEA_LEVEL, eye.z);
    uniforms.uSky!.value.copy(sky);
    uniforms.uSun!.value.copy(sun).normalize();
    uniforms.uLight!.value = light;
    uniforms.uTime!.value = time;
    // The first pictures do without the shore.
    if (++this.frames === 20) this.findShore();
  }

  /** Height of the water, in metres, where something floats: lower waves in the shallows, as they are drawn. */
  heightAt(x: number, z: number, time: number): number {
    const swell = swellAt(x, z, time);
    if (!this.shore) return SEA_LEVEL + swell;
    const { data, size, area } = this.shore;
    const [i, j] = [((x - area.x) / area.w) * size - 0.5, ((z - area.z) / area.d) * size - 0.5];
    const red = (p: number, q: number) => data[(Math.max(0, Math.min(size - 1, q)) * size + Math.max(0, Math.min(size - 1, p))) * 4]! / 255;
    const [p, q] = [Math.floor(i), Math.floor(j)];
    const off = (red(p, q) * (1 - i + p) + red(p + 1, q) * (i - p)) * (1 - j + q) + (red(p, q + 1) * (1 - i + p) + red(p + 1, q + 1) * (i - p)) * (j - q);
    const t = Math.min(1, off / 0.7);
    return SEA_LEVEL + swell * t * t * (3 - 2 * t);
  }

  private findShore() {
    const { data, size, area } = this.shore = shoreMap();
    const texture = new DataTexture(data, size, size, RGBAFormat);
    texture.magFilter = texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    const { uniforms } = this.mesh.material;
    uniforms.uShore!.value.dispose();
    uniforms.uShore!.value = texture;
    uniforms.uArea!.value.set(area.x, area.z, 1 / area.w, 1 / area.d);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.uniforms.uShore!.value.dispose();
    this.mesh.material.uniforms.uRipple!.value.dispose();
    this.mesh.material.dispose();
  }
}
