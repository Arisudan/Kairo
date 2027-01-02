import { BufferAttribute, Color, Mesh, MeshLambertMaterial, type BufferGeometry, type Material, type Object3D } from 'three';
import { ripples } from './Sea.ts';

/** What a painted patch of ground is made of. */
export const SURFACE = { plain: 0, grass: 1, sand: 2, asphalt: 3, line: 4, kerb: 5 } as const;

/** After buildings and people, before the sea: ground that is hidden then costs nothing. */
export const GROUND_ORDER = 0.5;

const SAND = new Set([0xead9a8]);
const KERB = new Set([0xe6e0d2, 0xcfcac0]);
const LINE = new Set([0xf0ede4, 0xe6b832]);

/** Told from the colour it is painted in, which is all the builders of the districts give. */
export function surfaceOf(color: number): number {
  if (SAND.has(color)) return SURFACE.sand;
  if (KERB.has(color)) return SURFACE.kerb;
  if (LINE.has(color)) return SURFACE.line;
  const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (g === high && g - b > 30 && g - r > 15) return SURFACE.grass;
  if (high - low < 18 && high > 58 && high < 122) return SURFACE.asphalt;
  return SURFACE.plain;
}

const uniforms = { uGrain: { value: null as unknown }, uWet: { value: 0 }, uAir: { value: new Color() } };

const COLOUR = /* glsl */`
  #include <color_fragment>
  // Metres of ground to a pixel: whatever is finer is left out, or it would sparkle.
  vec2 spotX = dFdx( vSpot ), spotY = dFdy( vSpot );
  float grain = sqrt( max( dot( spotX, spotX ), dot( spotY, spotY ) ) );
  float level = smoothstep( 0.6, 0.95, vLevel );
  vec4 broad = texture2D( uGrain, vSpot * 0.0083 );
  vec4 mid = texture2D( uGrain, mat2( 0.83, 0.56, - 0.56, 0.83 ) * vSpot * 0.047 );
  vec4 fine = texture2D( uGrain, vSpot * 0.59 );
  // From far above its repeats would show.
  fine = mix( fine, vec4( 0.5 ), smoothstep( 0.02, 0.07, grain ) );
  // The faint sheen that everything has, which this cheaper kind of material leaves out.
  diffuseColor.rgb += 0.032;
  vec2 tilt = vec2( 0.0 );
  float pool = 0.0;
  if ( vSurface < 0.5 ) {
    // Paving and concrete: slabs, and the stains of years.
    vec2 slab = abs( fract( vSpot / 1.5 ) - 0.5 ) * 1.5;
    float joint = smoothstep( 0.735 - grain, 0.745, max( slab.x, slab.y ) ) * ( 1.0 - smoothstep( 0.02, 0.09, grain ) );
    diffuseColor.rgb *= 1.0 + level * ( ( mid.b - 0.5 ) * 0.13 + ( broad.a - 0.5 ) * 0.12 + ( fine.b - 0.5 ) * 0.1 - joint * 0.2 );
  } else if ( vSurface < 1.5 ) {
    // Grass: lush here, dry there, and tufts.
    float dry = smoothstep( 0.35, 0.95, broad.b * 0.6 + mid.a * 0.5 );
    float tuft = mid.b * 0.45 + fine.b * 0.55;
    diffuseColor.rgb *= mix( vec3( 0.72, 0.84, 0.74 ), vec3( 1.26, 1.06, 1.0 ), dry ) * ( 0.5 + 1.0 * tuft );
    tilt = ( mid.rg - 0.5 ) * 0.5 + ( fine.rg - 0.5 ) * 0.9;
  } else if ( vSurface < 2.5 ) {
    // Sand: ripples left by the wind, that come and go, and hollows.
    float phase = dot( vSpot, vec2( 5.1, 14.2 ) ) + mid.b * 15.0 + broad.a * 22.0;
    float blown = smoothstep( 0.4, 0.75, mid.a * 0.5 + broad.b * 0.5 ) * ( 1.0 - smoothstep( 0.05, 0.16, grain ) );
    diffuseColor.rgb *= mix( vec3( 0.86, 0.84, 0.81 ), vec3( 1.08, 1.07, 1.05 ), mid.b * 0.5 + broad.b * 0.5 ) * ( 0.93 + 0.14 * fine.b );
    diffuseColor.rgb *= 1.0 + 0.05 * blown * sin( phase );
    tilt = ( mid.rg - 0.5 ) * 0.55 + ( fine.rg - 0.5 ) * 0.5 + vec2( 0.05, 0.14 ) * blown * cos( phase );
  } else if ( vSurface < 4.5 ) {
    float paint = step( 3.5, vSurface );
    // Asphalt: bleached and stained, mended in places, cracked in others.
    float shade = 1.0 + ( broad.b - 0.5 ) * 0.34 + ( mid.a - 0.5 ) * 0.24 + ( fine.b - 0.5 ) * 0.26;
    vec2 plot = vSpot / vec2( 8.7, 6.1 ), cell = floor( plot );
    vec3 luck = fract( sin( dot( cell, vec2( 127.1, 311.7 ) ) + vec3( 0.0, 1.7, 4.1 ) ) * 43758.5453 );
    vec2 inside = ( 0.16 + 0.22 * luck.yz - abs( plot - cell - 0.5 ) ) * vec2( 8.7, 6.1 );
    float rim = min( inside.x, inside.y );
    float mended = step( 0.82, luck.x ) * level;
    float patched = mended * smoothstep( - grain, grain, rim );
    shade *= 1.0 - 0.2 * patched - 0.3 * mended * ( 1.0 - smoothstep( 0.04, 0.05 + grain, abs( rim ) ) ) * min( 1.0, 0.08 / grain );
    float vein = abs( mid.b + ( fine.b - 0.5 ) * 0.07 - 0.52 );
    float thin = 0.0035 + fwidth( vein );
    float crack = ( 1.0 - smoothstep( 0.0, thin, vein ) ) * min( 1.0, 0.009 / thin ) * smoothstep( 0.45, 0.62, broad.a ) * smoothstep( 0.4, 0.5, mid.a ) * ( 1.0 - patched );
    shade *= 1.0 - 0.55 * crack * level;
    // Paint is worn through where the road is rough.
    vec3 worn = mix( diffuseColor.rgb * ( 0.8 + 0.2 * shade ), vec3( 0.12 ), smoothstep( 0.6, 0.85, fine.b * 0.5 + mid.a * 0.5 ) * 0.6 + crack * 0.6 );
    diffuseColor.rgb = mix( diffuseColor.rgb * shade, worn, paint );
    // Water stands in the hollows: a few of them on a dry day, most of them in rain.
    float hollow = broad.b * 0.5 + mid.a * 0.5 + ( fine.a - 0.5 ) * 0.04;
    float brim = mix( 0.735, 0.54, uWet );
    pool = smoothstep( brim, brim + 0.02, hollow ) * level;
    float damp = max( smoothstep( brim - 0.07, brim, hollow ), uWet * 0.8 ) * level;
    diffuseColor.rgb *= 1.0 - 0.38 * damp - 0.2 * pool;
    tilt = ( fine.rg - 0.5 ) * 0.45 * ( 1.0 - pool );
  } else {
    // Kerbstones, a metre long, with dirt between them and at their foot.
    vec2 stone = abs( fract( vSpot ) - 0.5 );
    float joint = smoothstep( 0.485 - grain, 0.492, max( stone.x, stone.y ) ) * ( 1.0 - smoothstep( 0.05, 0.2, grain ) );
    diffuseColor.rgb *= mix( 0.55, 1.0, level ) * ( 0.9 + 0.2 * mid.b ) * ( 1.0 - 0.45 * joint );
  }`;

const material = new MeshLambertMaterial({ vertexColors: true });
material.name = 'Ground';
material.customProgramCacheKey = () => 'ground';
material.onBeforeCompile = (shader) => {
  uniforms.uGrain.value ??= ripples();
  Object.assign(shader.uniforms, uniforms);
  const varyings = 'varying vec2 vSpot;\nvarying float vLevel;\nvarying float vSurface;\n';
  shader.vertexShader = `attribute float surface;\n${varyings}${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
  vSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;
  vLevel = normalize( mat3( modelMatrix ) * objectNormal ).y;
  vSurface = surface;`);
  shader.fragmentShader = `uniform sampler2D uGrain;\nuniform float uWet;\nuniform vec3 uAir;\n${varyings}${shader.fragmentShader}`
    .replace('#include <color_fragment>', COLOUR)
    .replace('#include <normal_fragment_maps>', `vec3 flatNormal = normal;
  normal = normalize( normal - mat3( viewMatrix ) * vec3( tilt.x, 0.0, tilt.y ) * level );`)
    .replace('#include <opaque_fragment>', `vec3 toEye = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
  outgoingLight = mix( outgoingLight, uAir * 0.92, max( pool, uWet * 0.35 * step( vSurface, 0.5 ) * level ) * ( 0.05 + 0.85 * pow( 1.0 - max( dot( flatNormal, toEye ), 0.0 ), 4.0 ) ) );
  #include <opaque_fragment>`);
};

/** The one material of all flat ground; its geometry says what it is made of, corner by corner. */
export const groundMaterial = material;

export function markSurface(geometry: BufferGeometry, surface: number): BufferGeometry {
  return geometry.setAttribute('surface', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(surface), 1));
}

/** Gives the lawns and streets that come with the city's models the same ground as everywhere else. */
export function relayGround(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
    const { name, color } = object.material as Material & { color: Color };
    const surface = name === 'MAT_Grass' ? SURFACE.grass : name === 'MAT_Asphalt' ? SURFACE.asphalt : undefined;
    if (surface === undefined) return;
    const geometry = markSurface(object.geometry.clone(), surface);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: count }, () => color.toArray()).flat()), 3));
    object.geometry = geometry;
    object.material = material;
    object.renderOrder = GROUND_ORDER;
  });
}

/** `wet` is 1 in rain; streets take a few seconds to get wet and to dry. */
export function updateGround(air: Color, wet: number, dt: number) {
  uniforms.uAir.value.copy(air);
  uniforms.uWet.value += (wet - uniforms.uWet.value) * Math.min(1, dt * 0.35);
}
