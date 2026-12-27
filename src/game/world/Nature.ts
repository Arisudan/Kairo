/**
 * The living backdrop, all of it worked out on the graphics card: a wave spectrum on the sea,
 * drifting noise clouds with a glow round the sun, and grass that sways.
 */
import {
  BackSide, Color, ConeGeometry, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion,
  ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONNECTORS, RUNWAY, TAXIWAY } from '../../data/airportPlan.ts';
import { HALTS, TRACKS_Z } from '../../data/railPlan.ts';
import { WEST_PARK_LAND } from './land.ts';

/** Gives a water material moving waves by bending its normals; no extra triangles. */
export function addWaves(material: MeshStandardMaterial, time: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `varying vec2 vSea;\n${shader.vertexShader}`.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n  vSea = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = `uniform float uTime;\nvarying vec2 vSea;\n${shader.fragmentShader}`.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // Waves of falling height and rising frequency, each running its own way, at deep-water speed.
    vec2 slope = vec2(0.0);
    float k = 0.22;
    float steep = 0.11;
    float turn = 0.6;
    for (int i = 0; i < 6; i++) {
      vec2 way = vec2(cos(turn), sin(turn));
      slope += way * cos(dot(way, vSea) * k + uTime * sqrt(9.81 * k)) * steep;
      k *= 1.72;
      steep *= 0.82;
      turn += 2.39;
    }
    // Calmer far away, where the ripples would only shimmer.
    slope *= 1.0 - smoothstep(60.0, 320.0, length(vViewPosition));
    normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);
  }`);
  };
}

/** A dome of sky that goes with the camera: fractal-noise clouds and the sun's glow. */
export function skyDome() {
  const material = new ShaderMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 }, uSky: { value: new Color() }, uSun: { value: new Vector3(36, 52, 28).normalize() }, uCover: { value: 0.5 }, uLight: { value: 1 } },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uTime, uCover, uLight;
      uniform vec3 uSky, uSun;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
      }
      float fbm(vec2 p) {
        float sum = 0.0, amp = 0.5;
        for (int i = 0; i < 4; i++) { sum += noise(p) * amp; p *= 2.13; amp *= 0.5; }
        return sum;
      }
      void main() {
        float up = max(vDir.y, 0.0);
        vec2 p = vDir.xz / (up + 0.18) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
        float cloud = smoothstep(1.0 - uCover, 1.0 - uCover + 0.28, fbm(p)) * smoothstep(0.015, 0.16, vDir.y);
        float sun = pow(max(dot(vDir, uSun), 0.0), 24.0);
        vec3 lit = mix(uSky, vec3(1.0, 0.98, 0.94), 0.85 * uLight + 0.1);
        vec3 colour = mix(uSky, lit, cloud) + vec3(1.0, 0.85, 0.6) * sun * 0.45 * uLight;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a = max(cloud, sun * uLight) * smoothstep(-0.02, 0.05, vDir.y);
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(430, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Grass tufts over the open green, swaying. */
export function meadow(time: { value: number }) {
  const blade = (x: number, z: number, height: number, lean: number) =>
    new ConeGeometry(0.06, height, 3, 1, true).translate(0, height / 2, 0).rotateZ(lean).translate(x, 0, z);
  const tuft = mergeGeometries([blade(0, 0, 0.55, 0), blade(0.12, 0.05, 0.4, -0.3), blade(-0.1, 0.08, 0.44, 0.28), blade(0.02, -0.12, 0.36, 0.1)])!;
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec2 at = instanceMatrix[3].xz;
    float gust = sin(uTime * 1.7 + at.x * 0.21 + at.y * 0.13) + 0.4 * sin(uTime * 3.9 + at.x * 0.57);
    transformed.xz += vec2(0.11, 0.05) * gust * position.y * position.y * 2.2;
  }`);
  };

  const areas = [
    { ...WEST_PARK_LAND, count: 2600 },
    { minX: RUNWAY.minX, maxX: RUNWAY.maxX, minZ: RUNWAY.maxZ + 2, maxZ: TAXIWAY.minZ - 2, count: 1600 },
  ];
  const mesh = new InstancedMesh(tuft, material, areas.reduce((sum, a) => sum + a.count, 0));
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const colour = new Color();
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  let i = 0;
  for (const area of areas) {
    for (let n = 0; n < area.count; n++, i++) {
      let size = 0.6 + random() * 0.8;
      const at = new Vector3(area.minX + random() * (area.maxX - area.minX), 0.16, area.minZ + random() * (area.maxZ - area.minZ));
      // No grass on the West Line or its platform, where it crosses the park.
      const platform = HALTS[0]!.platform;
      if (Math.abs(at.z - TRACKS_Z[0]!) < 3 || (at.x > platform.minX && at.x < platform.maxX && at.z > platform.minZ && at.z < platform.maxZ)) size = 0;
      // Nor on the paved links between the taxiway and the runway.
      if (CONNECTORS.some((c) => at.x > c.minX - 0.5 && at.x < c.maxX + 0.5 && at.z > c.minZ && at.z < c.maxZ)) size = 0;
      matrix.compose(
        at,
        turn.setFromAxisAngle(up, random() * Math.PI * 2), new Vector3(size, size, size));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour.setHSL(0.24 + random() * 0.07, 0.4, 0.28 + random() * 0.14));
    }
  }
  mesh.receiveShadow = true;
  return mesh;
}
