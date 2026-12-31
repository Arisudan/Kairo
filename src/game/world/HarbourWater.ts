/**
 * The cargo port's water effects, drawn on the graphics card over the sea plane (y −0.32):
 * foam where the water meets the north quay and the finger piers, ripple rings round the moored
 * boats, and spray thrown up off the breakwater. Waves themselves come from `Nature.ts`.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector4,
} from 'three';
import { BASIN, BREAKWATER } from './CargoPortConcept.ts';
import { PORT_BOATS } from './PortBoats.ts';
import { CARGO_LAND } from '../../data/portPlan.ts';

const SEA_Y = -0.32;
const SPRAY_COUNT = 160;
/** Pier and boat rectangles, as centre (x, z) and half size (x, z). */
const PIERS = BASIN.piers.map((x) => new Vector4(x + BASIN.width / 2, (BASIN.minZ + BASIN.maxZ) / 2, BASIN.width / 2, (BASIN.maxZ - BASIN.minZ) / 2));
const BOATS = PORT_BOATS.map((b) => new Vector4(b.x, b.z, 0.8, 3.5));

const foamMaterial = (time: { value: number }) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: time, uPiers: { value: PIERS }, uBoats: { value: BOATS }, uShore: { value: CARGO_LAND.maxZ } },
  vertexShader: `varying vec2 vXZ;
    void main() {
      vXZ = (modelMatrix * vec4(position, 1.0)).xz;
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `uniform float uTime, uShore;
    uniform vec4 uPiers[${PIERS.length}];
    uniform vec4 uBoats[${BOATS.length}];
    varying vec2 vXZ;
    float box(vec2 p, vec4 r) { vec2 q = abs(p - r.xy) - r.zw; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float wobble(vec2 p) { // slow noise, so the foam edge breaks up and moves
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      float d = 1e3;
      for (int i = 0; i < ${PIERS.length}; i++) d = min(d, box(vXZ, uPiers[i]));
      float shore = abs(vXZ.y - uShore); // the quay's north edge
      float edge = min(d, shore) + 0.35 * (wobble(vXZ * 1.7 + uTime * 0.15) - 0.5);
      float foam = 1.0 - smoothstep(0.05, 0.55, edge); // a band at the waterline
      float streak = smoothstep(0.6, 0.9, wobble(vXZ * 4.0 - vec2(uTime * 0.6, 0.0))) * (1.0 - smoothstep(0.0, 1.6, edge));
      float ring = 0.0;
      for (int i = 0; i < ${BOATS.length}; i++) { // ripples that spread out from each moored hull
        float db = box(vXZ, uBoats[i]);
        float phase = fract(uTime * 0.25 + float(i) * 0.37);
        ring = max(ring, (1.0 - smoothstep(0.0, 0.18, abs(db - phase * 1.6))) * (1.0 - phase) * step(0.0, db));
      }
      float a = clamp(foam * 0.8 + streak * 0.35 + ring * 0.45, 0.0, 0.9);
      gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a);
    }`,
});

/** Spray thrown up off the breakwater: each drop rises on an arc and falls back into the sea. */
const sprayMaterial = (time: { value: number }) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uTime: time },
  vertexShader: `attribute vec4 aSpray; // x, z of its base on the breakwater; phase; height
    uniform float uTime;
    varying float vLife;
    void main() {
      float life = fract(uTime * (0.45 + aSpray.w * 0.2) + aSpray.z);
      vec3 p = vec3(aSpray.x, ${SEA_Y.toFixed(2)} + 0.6, aSpray.y);
      p.xz += vec2(-0.6, 0.4) * life * 1.8;               // drift away from the wall
      p.y += 3.2 * life * (1.0 - life) * (0.6 + aSpray.w); // arc up and fall back
      vLife = sin(3.14159 * life);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      gl_PointSize = (3.0 + 5.0 * aSpray.w) * (1.0 / -(viewMatrix * vec4(p, 1.0)).z) * 40.0;
    }`,
  fragmentShader: `varying float vLife;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float a = (1.0 - smoothstep(0.2, 0.5, length(c))) * vLife * 0.7;
      gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), a);
    }`,
});

/** The harbour's water effects, to add to the scene beside the sea. `time` is the sea's clock. */
export function harbourWater(time: { value: number }): Group {
  const group = new Group();
  group.name = 'HarbourWater';
  const { minX, maxX } = { minX: BASIN.piers[0]!, maxX: BASIN.piers[BASIN.piers.length - 1]! + BASIN.width };
  const foam = new Mesh(new PlaneGeometry(maxX - minX + 20, 30), foamMaterial(time));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set((minX + maxX) / 2, SEA_Y + 0.02, BASIN.minZ + 10);
  foam.renderOrder = 2;
  group.add(foam);

  // Spray bases on the seaward faces of the breakwater: the head leg's north face and the corner leg's outer face.
  const head = BREAKWATER.legs[1]!, corner = BREAKWATER.legs[0]!;
  const spray = new Float32Array(SPRAY_COUNT * 4);
  for (let i = 0; i < SPRAY_COUNT; i++) {
    const onHead = i % 2 === 0, t = (i * 0.618) % 1;
    spray.set([
      onHead ? head.minX + (head.maxX - head.minX) * t : corner.maxX + 0.5,
      onHead ? head.minZ - 0.5 : corner.minZ + (corner.maxZ - corner.minZ) * t,
      (i * 0.3819) % 1,
      (i * 0.7071) % 1,
    ], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(SPRAY_COUNT * 3), 3));
  geometry.setAttribute('aSpray', new BufferAttribute(spray, 4));
  const drops = new Points(geometry, sprayMaterial(time));
  drops.frustumCulled = false;
  group.add(drops);
  return group;
}
