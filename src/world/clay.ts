import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry,
  MeshBasicMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, ConeGeometry, Color,
  type BufferGeometry, type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const PAL = {
  cream: 0xf0e0cb,
  sand: 0xe4cfb4,
  rock: 0xcfb597,
  rockDark: 0xb99d7e,
  sage: 0xc4d3b4,
  sageDark: 0xa9bd98,
  sky: 0xbfd3d6,
  blush: 0xe9c3ae,
  terracotta: 0xc9715a,
  ink: 0x4a3d33,
  inkSoft: 0x6d5d50,
  white: 0xfbf4e8,
  gold: 0xe5a526,
  goldLight: 0xf4cf73,
} as const;

const mats = new Map<number, MeshStandardMaterial>();
/** Matte clay material, cached per colour. */
export function clay(color: number): MeshStandardMaterial {
  let m = mats.get(color);
  if (!m) {
    m = new MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 });
    mats.set(color, m);
  }
  return m;
}
export const goldMat = new MeshStandardMaterial({ color: PAL.gold, roughness: 0.45, metalness: 0.25 });
export const glowMat = new MeshBasicMaterial({ color: PAL.goldLight });

function place<T extends Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

/** Box with its base on y. Position is the centre of the base. */
export function box(w: number, h: number, d: number, color: number | Material, x = 0, y = 0, z = 0, round = 0.06) {
  const g: BufferGeometry = round > 0
    ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2.2, h / 2.2, d / 2.2))
    : new BoxGeometry(w, h, d);
  const m = new Mesh(g, typeof color === 'number' ? clay(color) : color);
  return place(m, x, y + h / 2, z);
}

export function cyl(rt: number, rb: number, h: number, color: number | Material, x = 0, y = 0, z = 0, seg = 28) {
  const m = new Mesh(new CylinderGeometry(rt, rb, h, seg), typeof color === 'number' ? clay(color) : color);
  return place(m, x, y + h / 2, z);
}

export function ball(r: number, color: number | Material, x = 0, y = 0, z = 0) {
  const m = new Mesh(new SphereGeometry(r, 20, 14), typeof color === 'number' ? clay(color) : color);
  return place(m, x, y, z);
}

export function ring(r: number, tube: number, color: number | Material, x = 0, y = 0, z = 0) {
  const m = new Mesh(new TorusGeometry(r, tube, 8, 48), typeof color === 'number' ? clay(color) : color);
  m.rotation.x = Math.PI / 2;
  return place(m, x, y, z);
}

/** A round clay tree: trunk plus one or two soft crowns. */
export function tree(x: number, z: number, s = 1, color: number = PAL.sage): Group {
  const g = new Group();
  g.add(cyl(0.07 * s, 0.1 * s, 0.4 * s, PAL.rock));
  g.add(ball(0.38 * s, color, 0, 0.62 * s, 0));
  g.add(ball(0.26 * s, color, 0.1 * s, 0.98 * s, 0.04 * s));
  g.position.set(x, 0, z);
  return g;
}

export function pine(x: number, z: number, s = 1): Group {
  const g = new Group();
  g.add(cyl(0.06 * s, 0.08 * s, 0.3 * s, PAL.rock));
  for (let i = 0; i < 3; i++) {
    const c = new Mesh(new ConeGeometry((0.42 - i * 0.1) * s, 0.5 * s, 14), clay(i % 2 ? PAL.sageDark : PAL.sage));
    place(c, 0, (0.55 + i * 0.28) * s, 0);
    g.add(c);
  }
  g.position.set(x, 0, z);
  return g;
}

export function flatTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return { tex: t, canvas: cv };
}

/** Soft round shadow blob that sits under floating things. */
let blobTex: CanvasTexture | null = null;
export function blob(size: number, opacity = 0.28): Mesh {
  if (!blobTex) {
    blobTex = flatTexture(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(70,50,30,0.9)');
      g.addColorStop(1, 'rgba(70,50,30,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }).tex;
  }
  const m = new Mesh(
    new PlaneGeometry(size, size),
    new MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -1;
  return m;
}

export type Drone = { group: Group; spin(dt: number, rate: number): void };

/** The quadcopter: a clay body, gold motors and propellers that turn. */
export function createDrone(scale = 1): Drone {
  const g = new Group();
  const props: Group[] = [];
  const body = box(0.9, 0.22, 0.9, PAL.white, 0, 0.12, 0, 0.1);
  g.add(body);
  g.add(box(0.62, 0.12, 0.62, PAL.cream, 0, 0.32, 0, 0.05));
  g.add(box(0.36, 0.1, 0.5, PAL.ink, 0, 0.42, 0, 0.04));
  g.add(ball(0.09, goldMat, 0, 0.18, 0.5));
  g.add(box(0.2, 0.16, 0.14, PAL.inkSoft, 0, 0.12, 0.5, 0.05));
  const a = 1.15;
  const dirs: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  dirs.forEach(([sx, sz], i) => {
    const arm = box(0.14, 0.1, 1.5, PAL.cream, 0, 0.14, 0, 0.04);
    arm.position.set(sx * a * 0.45, 0.14 + 0.05, sz * a * 0.45);
    arm.rotation.y = Math.atan2(sx, sz) + Math.PI / 2 - Math.PI / 2;
    arm.rotation.y = (sx * sz > 0 ? 1 : -1) * Math.PI / 4;
    g.add(arm);
    const m = cyl(0.14, 0.16, 0.2, goldMat, sx * a * 0.8, 0.14, sz * a * 0.8, 20);
    g.add(m);
    const p = new Group();
    p.position.set(sx * a * 0.8, 0.42, sz * a * 0.8);
    p.add(box(1.0, 0.025, 0.12, PAL.ink, 0, 0, 0, 0.012));
    p.add(box(0.12, 0.025, 1.0, PAL.ink, 0, 0, 0, 0.012));
    p.add(cyl(0.07, 0.07, 0.05, goldMat, 0, 0.0, 0, 12));
    p.userData.dir = i % 2 ? 1 : -1;
    g.add(p);
    props.push(p);
  });
  g.scale.setScalar(scale);
  return {
    group: g,
    spin(dt, rate) {
      for (const p of props) p.rotation.y += dt * rate * (p.userData.dir as number);
    },
  };
}

export const tint = (hex: number, k: number) => new Color(hex).multiplyScalar(k).getHex();
