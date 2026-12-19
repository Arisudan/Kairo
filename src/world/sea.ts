/**
 * The sea around the islands: a shaded water plane with shallows and foam,
 * boats and ships sailing lanes, and slow clay clouds that fade out when they
 * would cover the player.
 */
import {
  BufferGeometry, Camera, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4,
} from 'three';
import { PAL, box, cone, cyl } from './clay';

export const WATER_Y = -1.0;
export type Rect = { x: number; z: number; hw: number; hd: number };

const VERT = `
varying vec2 vXZ;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vXZ = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
precision highp float;
varying vec2 vXZ;
uniform float uTime;
uniform vec4 uRects[16];
uniform int uCount;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
float sdBox(vec2 p, vec4 r) { vec2 d = abs(p - r.xy) - r.zw; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float d = 1e3;
  for (int i = 0; i < 16; i++) { if (i >= uCount) break; d = min(d, sdBox(vXZ, uRects[i])); }
  float n = noise(vXZ * 0.9 + uTime * 0.12) * 0.6 + noise(vXZ * 2.3 - uTime * 0.2) * 0.4;
  float shallow = 1.0 - smoothstep(0.0, 3.2 + n * 1.2, d);
  vec3 col = mix(uDeep, uShallow, shallow * 0.9);
  // soft wave lines
  float w = sin((vXZ.x + vXZ.y * 0.4) * 2.2 + uTime * 0.7 + n * 5.0);
  col += 0.025 * smoothstep(0.82, 1.0, w);
  // foam along the shore
  float ring = smoothstep(0.55 + n * 0.12, 0.0, d - 0.02);
  float bands = 0.65 + 0.35 * sin(d * 16.0 - uTime * 1.3 + n * 6.0);
  col = mix(col, uFoam, clamp(ring * bands, 0.0, 1.0) * 0.85);
  // sparkle
  float sp = smoothstep(0.93, 1.0, noise(vXZ * 6.0 + uTime * 0.6));
  col += sp * 0.07;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ---------- boats ---------- */
function sailboat(hull: number, sail: number) {
  const g = new Group();
  g.add(box(0.5, 0.2, 1.5, hull, 0, 0, 0, 0.09), cyl(0.025, 0.025, 1.5, PAL.ink, 0, 0.2, 0.05, 6));
  const tri = new BufferGeometry();
  tri.setAttribute('position', new Float32BufferAttribute([0, 0.4, 0.05, 0, 1.6, 0.05, 0, 0.4, -0.65], 3));
  tri.computeVertexNormals();
  const s = new Mesh(tri, new MeshStandardMaterial({ color: sail, roughness: 0.9, side: DoubleSide }));
  s.castShadow = true; g.add(s);
  const jib = new BufferGeometry();
  jib.setAttribute('position', new Float32BufferAttribute([0, 0.4, 0.15, 0, 1.3, 0.15, 0, 0.4, 0.7], 3));
  jib.computeVertexNormals();
  g.add(new Mesh(jib, new MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.9, side: DoubleSide })));
  return g;
}
function cargoShip() {
  const g = new Group();
  g.add(box(1.5, 0.45, 5.4, 0x41505a, 0, 0, 0, 0.14), box(1.54, 0.08, 5.44, PAL.red, 0, 0.4, 0, 0.03));
  g.add(box(1.2, 0.9, 1.0, PAL.white, 0, 0.45, -2.0, 0.08), box(1.3, 0.1, 1.1, PAL.cream, 0, 1.3, -2.0, 0.04), cyl(0.12, 0.12, 0.5, 0xb8432f, 0, 1.4, -2.2, 12));
  const cols = [0xc4452f, 0x3f62a2, 0xd6a746, 0x2f8a73, 0xdd6a36, 0xf3ecd9];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) for (let h = 0; h < 2; h++) {
    g.add(box(0.5, 0.36, 0.95, cols[(i * 3 + k * 2 + h) % cols.length], -0.28 + k * 0.56, 0.48 + h * 0.37, -0.9 + i * 1.05, 0.03));
  }
  g.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
  return g;
}
function tugboat() {
  const g = new Group();
  g.add(box(0.8, 0.28, 2.0, 0xb8432f, 0, 0, 0, 0.12), box(0.84, 0.06, 2.04, PAL.cream, 0, 0.26, 0, 0.02), box(0.55, 0.5, 0.7, PAL.white, 0, 0.3, -0.1, 0.08), cyl(0.1, 0.12, 0.4, PAL.ink, 0, 0.75, -0.2, 12), box(0.45, 0.06, 0.6, PAL.rockDark, 0, 0.8, -0.1, 0.02));
  g.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
  return g;
}
function wakeMesh(len: number, w: number) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, -w, 0, -len, w, 0, -len], 3));
  const m = new Mesh(geo, new MeshBasicMaterial({ color: 0xf7f3ea, transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide }));
  m.position.y = 0.03;
  return m;
}

type Lane = { x0: number; x1: number; z0: number; z1: number };
const loopAt = (l: Lane, s: number) => {
  // Rounded-rectangle ring parameterised by distance s; returns x, z and heading.
  const W = l.x1 - l.x0, H = l.z1 - l.z0, P = 2 * (W + H);
  const d = ((s % P) + P) % P;
  let x: number, z: number, h: number;
  if (d < W) { x = l.x0 + d; z = l.z1; h = Math.PI / 2; }
  else if (d < W + H) { x = l.x1; z = l.z1 - (d - W); h = Math.PI; }
  else if (d < 2 * W + H) { x = l.x1 - (d - W - H); z = l.z0; h = -Math.PI / 2; }
  else { x = l.x0; z = l.z0 + (d - 2 * W - H); h = 0; }
  return { x, z, h, P };
};

/* ---------- clouds ---------- */
function cloudModel(seed: number) {
  const g = new Group();
  const mat = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 1, transparent: true, opacity: 0.94 });
  const n = 4 + (seed % 3);
  for (let i = 0; i < n; i++) {
    const r = 0.9 + ((seed * 7 + i * 13) % 10) / 12;
    const m = new Mesh(new SphereGeometry(r, 14, 10), mat);
    m.position.set((i - n / 2) * 1.1, Math.sin(i * 1.7 + seed) * 0.25, Math.cos(i * 2.3 + seed) * 0.6);
    m.scale.y = 0.72;
    g.add(m);
  }
  g.userData.mat = mat;
  return g;
}

export function createSea(parent: Group, rects: Rect[]) {
  const group = new Group(); parent.add(group);

  const uRects = Array.from({ length: 16 }, () => new Vector4(0, 0, 0, 0));
  rects.slice(0, 16).forEach((r, i) => uRects[i].set(r.x, r.z, r.hw, r.hd));
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 }, uRects: { value: uRects }, uCount: { value: Math.min(16, rects.length) },
      uDeep: { value: new Color(0x6b97a1) }, uShallow: { value: new Color(0xa5cbc3) }, uFoam: { value: new Color(0xf7f3ea) },
    },
  });
  const water = new Mesh(new PlaneGeometry(420, 420), mat);
  water.rotation.x = -Math.PI / 2; water.position.set(25, WATER_Y, 0); water.receiveShadow = false;
  group.add(water);
  const DEEP = [new Color(0x6b97a1), new Color(0x62708f)], SHAL = [new Color(0xa5cbc3), new Color(0x9aa6c0)];

  /* boats on three lanes around the whole chain */
  const minX = Math.min(...rects.map((r) => r.x - r.hw)) - 6, maxX = Math.max(...rects.map((r) => r.x + r.hw)) + 6;
  const lanes: Lane[] = [
    { x0: minX, x1: maxX, z0: -10.5, z1: 10.5 },
    { x0: minX - 4, x1: maxX + 4, z0: -13.5, z1: 13.5 },
  ];
  const fleet = [
    { m: sailboat(0xf3ecd9, 0xffffff), lane: 0, s: 5, v: 0.8, wake: 0.7 },
    { m: sailboat(0xdd6a36, 0xfff1d6), lane: 0, s: 52, v: 0.7, wake: 0.7 },
    { m: sailboat(0x3f62a2, 0xf3ecd9), lane: 0, s: 96, v: 0.9, wake: 0.7 },
    { m: tugboat(), lane: 1, s: 20, v: 1.0, wake: 1.0 },
    { m: cargoShip(), lane: 1, s: 90, v: 0.8, wake: 1.4 },
    { m: cargoShip(), lane: 1, s: 190, v: 0.7, wake: 1.4 },
  ].map((b) => {
    const g = new Group(); g.add(b.m);
    const wk = wakeMesh(b.wake * 3.2, b.wake * 0.55); wk.position.z = -0.6 * b.wake; g.add(wk);
    group.add(g);
    return { ...b, g, wk };
  });

  /* clouds around the edges of the map */
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const m = cloudModel(i + 2);
    const north = i % 2 === 0;
    const x = minX + ((i * 37) % 100) / 100 * (maxX - minX + 20);
    const z = north ? -15 - (i % 3) * 3 : 15 + (i % 3) * 3;
    m.position.set(x, 7 + (i % 3) * 1.2, z);
    m.scale.setScalar(0.55 + (i % 4) * 0.12);
    group.add(m);
    const sh = new Mesh(new CircleGeometry(1, 28), new MeshBasicMaterial({ color: 0x28485a, transparent: true, opacity: 0.06, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.scale.set(3.2, 2, 1);
    group.add(sh);
    return { m, sh, sp: 0.18 + (i % 4) * 0.05, o: 0.94 };
  });

  const tmp = new Vector3(), pn = new Vector2();

  return {
    group, water,
    update(t: number, dt: number, camera: Camera, px: number, py: number, pz: number, dusk: number, zoom: number) {
      const cloudShow = Math.min(1, Math.max(0, (zoom - 26) / 14));
      mat.uniforms.uTime.value = t;
      mat.uniforms.uDeep.value.copy(DEEP[0]).lerp(DEEP[1], dusk);
      mat.uniforms.uShallow.value.copy(SHAL[0]).lerp(SHAL[1], dusk);
      for (const b of fleet) {
        b.s += b.v * dt;
        const p = loopAt(lanes[b.lane], b.s);
        b.g.position.set(p.x, WATER_Y + 0.05 + Math.sin(t * 1.2 + b.s) * 0.03, p.z);
        b.g.rotation.y = p.h; b.g.rotation.z = Math.sin(t * 0.9 + b.s * 0.3) * 0.03;
      }
      tmp.set(px, py + 0.9, pz).project(camera); pn.set(tmp.x, tmp.y);
      for (const c of clouds) {
        c.m.position.x += c.sp * dt;
        if (c.m.position.x > maxX + 25) c.m.position.x = minX - 25;
        c.sh.position.set(c.m.position.x + 1.2, WATER_Y + 0.04, c.m.position.z + 1.5);
        tmp.copy(c.m.position).project(camera);
        const near = Math.hypot((tmp.x - pn.x) * 1.4, tmp.y - pn.y) < 0.32;
        c.o += ((near ? 0.0 : 0.94 * cloudShow) - c.o) * (1 - Math.exp(-dt * 4));
        (c.m.userData.mat as MeshStandardMaterial).opacity = c.o;
        c.m.visible = c.o > 0.02;
      }
    },
  };
}
export type Sea = ReturnType<typeof createSea>;
void cone;
