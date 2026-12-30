import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { ripples } from '../../world/look/Sea.ts';

const ROWS = 72;
const ACROSS = 9;
const LIFE = 9;

type Spot = { x: number; z: number; rightX: number; rightZ: number; age: number; power: number };

const VERTEX = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec3 trail;
varying vec3 vTrail;
varying vec2 vAt;
void main() {
  vTrail = trail;
  vAt = position.xz;
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// trail: from side to side (-1 to 1), age (0 to 1), and how strong it was made.
const FRAGMENT = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uRipple;
uniform float uLight;
varying vec3 vTrail;
varying vec2 vAt;
void main() {
  float side = abs( vTrail.x );
  float age = vTrail.y;
  vec4 broad = texture2D( uRipple, vAt * 0.09 );
  vec4 fine = texture2D( uRipple, vAt * 0.31 + broad.rg * 0.4 );
  float lace = fine.b * 0.6 + broad.a * 0.4;
  // Churned water behind the propeller, and a crest running out to each side.
  float churn = smoothstep( mix( 0.75, 0.32, age ), 0.0, side ) * pow( 1.0 - age, 1.6 );
  float arm = smoothstep( 0.62, 0.86, side ) * smoothstep( 1.0, 0.9, side ) * pow( 1.0 - age, 1.1 ) * 0.75;
  float foam = smoothstep( 0.42, 0.95, lace * 0.62 + ( churn + arm ) * 0.62 ) * vTrail.z;
  foam *= smoothstep( 0.0, 0.25, churn + arm );
  gl_FragColor = vec4( vec3( 0.80, 0.85, 0.86 ) * ( 0.15 + 0.85 * uLight ), foam * 0.85 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** The foam a boat leaves: a strip along where its stern has been, that widens and fades. */
export class Wake {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly spots: Spot[] = [];

  constructor() {
    const geometry = new BufferGeometry();
    for (const name of ['position', 'trail']) geometry.setAttribute(name, new Float32BufferAttribute(new Float32Array(ROWS * ACROSS * 3), 3).setUsage(DynamicDrawUsage));
    const index: number[] = [];
    for (let r = 0; r < ROWS - 1; r++) for (let i = 0; i < ACROSS - 1; i++) {
      const a = r * ACROSS + i;
      index.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
    }
    geometry.setIndex(index);
    const material = new ShaderMaterial({
      name: 'Wake', fog: true, transparent: true, depthWrite: false, side: 2, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      uniforms: UniformsUtils.merge([UniformsLib.fog, { uLight: { value: 1 }, uRipple: { value: null } }]),
    });
    material.uniforms.uRipple!.value = ripples();
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'Wake';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** The stern is at `x`, `z`, moving `speed` along `yaw`; `half` is half the hull's width there. */
  update(dt: number, stern: { x: number; z: number; yaw: number; speed: number } | null, half: number, water: (x: number, z: number) => number, light: number) {
    for (const s of this.spots) s.age += dt;
    while (this.spots.length && this.spots.at(-1)!.age > LIFE) this.spots.pop();
    if (stern) {
      const power = Math.min(1, Math.max(0, (Math.abs(stern.speed) - 0.7) / 4));
      const last = this.spots[1];
      const gap = Math.max(0.7, (Math.abs(stern.speed) * LIFE) / (ROWS - 4));
      const here: Spot = { x: stern.x, z: stern.z, rightX: Math.cos(stern.yaw), rightZ: -Math.sin(stern.yaw), age: 0, power };
      // The first row stays with the stern; one is left behind every so often.
      if (!last || Math.hypot(last.x - here.x, last.z - here.z) > gap) this.spots.unshift(here);
      else this.spots[0] = here;
      this.spots.length = Math.min(this.spots.length, ROWS);
    }
    const { spots } = this;
    this.mesh.visible = spots.length > 2 && spots.some((s) => s.power > 0);
    if (!this.mesh.visible) return;
    const at = this.mesh.geometry.getAttribute('position') as Float32BufferAttribute;
    const trail = this.mesh.geometry.getAttribute('trail') as Float32BufferAttribute;
    for (let r = 0; r < spots.length; r++) {
      const s = spots[r]!;
      const wide = half * 0.9 + s.age * (0.35 + 1.1 * s.power);
      for (let i = 0; i < ACROSS; i++) {
        const u = (i / (ACROSS - 1)) * 2 - 1;
        const x = s.x + s.rightX * u * wide;
        const z = s.z + s.rightZ * u * wide;
        const v = r * ACROSS + i;
        at.setXYZ(v, x, water(x, z) + 0.05, z);
        trail.setXYZ(v, u, Math.min(1, s.age / LIFE), s.power);
      }
    }
    at.needsUpdate = trail.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (spots.length - 1) * (ACROSS - 1) * 6);
    this.mesh.material.uniforms.uLight!.value = light;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
