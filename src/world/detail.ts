/**
 * Detail that makes the clay islands read as places: window facades, paved
 * ground, a stone quay wall, lamps, flower beds and lawns. Everything is
 * generated here with canvas textures and primitives.
 */
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, type Material } from 'three';
import { PAL, ball, box, cyl, flatTexture } from './clay';

const cache = new Map<string, MeshStandardMaterial>();
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const shade = (n: number, k: number) => {
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * k))), g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * k))), b = Math.min(255, Math.max(0, Math.round((n & 255) * k)));
  return (r << 16) | (g << 8) | b;
};
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** A wall material with a grid of windows; cols and floors set the repeat. */
export function facade(wall: number, cols: number, floors: number, glass = 0x7fa3ab, frame = 0xfbf4e6): MeshStandardMaterial {
  const key = `f${wall}-${cols}-${floors}-${glass}`;
  let m = cache.get(key);
  if (m) return m;
  const tex = flatTexture(128, 128, (c, w, h) => {
    c.fillStyle = hex(wall); c.fillRect(0, 0, w, h);
    c.fillStyle = hex(shade(wall, 0.93)); c.fillRect(0, h - 10, w, 10); // floor band
    const ww = 58, wh = 70, x = (w - ww) / 2, y = 16;
    c.fillStyle = hex(frame); c.fillRect(x - 5, y - 5, ww + 10, wh + 10);
    c.fillStyle = hex(shade(glass, 0.78)); c.fillRect(x, y, ww, wh);
    const gr = c.createLinearGradient(x, y, x + ww, y + wh);
    gr.addColorStop(0, hex(shade(glass, 1.25))); gr.addColorStop(1, hex(shade(glass, 0.85)));
    c.fillStyle = gr; c.fillRect(x, y, ww, wh);
    c.fillStyle = hex(frame); c.fillRect(x + ww / 2 - 2, y, 4, wh); c.fillRect(x, y + wh * 0.42, ww, 4);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 4, y + 4, 12, wh * 0.38);
    c.fillStyle = hex(shade(wall, 0.84)); c.fillRect(x - 8, y + wh + 6, ww + 16, 5); // sill
  });
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(cols, floors);
  m = new MeshStandardMaterial({ map: tex, roughness: 0.92 });
  cache.set(key, m);
  return m;
}

/** Paving for the island top: one-unit slabs with slight variation. */
export function pavers(): MeshStandardMaterial {
  let m = cache.get('pave');
  if (m) return m;
  const tex = flatTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#eadbc3'; c.fillRect(0, 0, w, h);
    const n = 8, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = 0.96 + rnd() * 0.08;
      c.fillStyle = hex(shade(0xf1e4cd, k)); c.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
  });
  m = new MeshStandardMaterial({ map: tex, roughness: 0.95 });
  cache.set('pave', m);
  return m;
}

/** Stone quay wall with courses of blocks and a dark water line. */
export function quayStone(): MeshStandardMaterial {
  let m = cache.get('quay');
  if (m) return m;
  const tex = flatTexture(512, 64, (c, w, h) => {
    c.fillStyle = '#d9c7ab'; c.fillRect(0, 0, w, h);
    const rows = 2, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let i = 0; i < 12; i++) {
      const off = r % 2 ? 20 : 0, bw = w / 12;
      c.fillStyle = hex(shade(0xdccbb0, 0.95 + rnd() * 0.1)); c.fillRect(i * bw + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
    }
  });
  tex.wrapS = RepeatWrapping; tex.repeat.set(2, 1);
  m = new MeshStandardMaterial({ map: tex, roughness: 0.97 });
  cache.set('quay', m);
  return m;
}

export const TREE_COLORS = [0x93a96a, 0x8fb06a, 0xa7bf86, 0x93a96a, 0xe8b73a, 0xeda3b6, 0xcf5a32, 0x7f9c5c];
export const treeColor = (x: number, z: number) => TREE_COLORS[Math.abs(Math.round(x * 7.3 + z * 13.1)) % TREE_COLORS.length];

function lamp(x: number, z: number) {
  const g = new Group();
  g.add(cyl(0.035, 0.045, 1.15, PAL.ink, 0, 0, 0, 8), cyl(0.07, 0.04, 0.09, PAL.ink, 0, 1.12, 0, 8), ball(0.085, 0xffe2b0, 0, 1.26, 0));
  (g.children[2] as Mesh).material = new MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffd08a, emissiveIntensity: 0.9 });
  g.position.set(x, 0, z);
  return g;
}
function flowerBed(x: number, z: number, w: number, d: number) {
  const g = new Group();
  g.add(box(w, 0.14, d, 0xc9b49c, 0, 0, 0, 0.05), box(w - 0.12, 0.05, d - 0.12, 0x7f9c5c, 0, 0.12, 0, 0.02));
  const cols = [0xeda3b6, 0xf3ecd9, 0xe8b73a, 0xcf5a32];
  for (let i = 0; i < 7; i++) g.add(ball(0.06, cols[i % cols.length], (rnd() - 0.5) * (w - 0.3), 0.22, (rnd() - 0.5) * (d - 0.3)));
  g.position.set(x, 0, z);
  return g;
}
function bush(x: number, z: number, s = 1) {
  const g = new Group();
  g.add(ball(0.26 * s, 0x6f8f55, 0, 0.2 * s, 0), ball(0.2 * s, 0x7f9c5c, 0.2 * s, 0.17 * s, 0.05 * s), ball(0.18 * s, 0x6f8f55, -0.18 * s, 0.15 * s, 0.1 * s));
  g.position.set(x, 0, z);
  return g;
}
function rock(x: number, z: number, s: number) {
  const m = ball(s, 0xcdb99f, x, s * 0.4, z);
  m.scale.set(1.2, 0.7, 1);
  return m;
}

/** Quay wall, lamps, beds and bushes around the rim. Leaves gaps where bridges meet the island. */
export function dressIsland(parent: Group, index: number, last: number) {
  seed = 100 + index * 17;
  const g = new Group();
  const E = 3.66, H = 0.26;
  const wall = (x: number, z: number, len: number, alongX: boolean) => {
    g.add(box(alongX ? len : 0.18, H, alongX ? 0.18 : len, 0xdccbb0, x, 0, z, 0.05));
  };
  // north and south edges
  for (const z of [-E, E]) for (let x = -3.4; x < 3.4; x += 1.1) wall(x + 0.55, z, 1.0, true);
  // west and east edges, skipping the bridge gaps
  for (let zz = -3.4; zz < 3.4; zz += 1.1) {
    const c = zz + 0.55;
    if (Math.abs(c) < 1.2) continue;
    if (index > 0) wall(-E, c, 1.0, false);
    if (index < last) wall(E, c, 1.0, false);
    if (index === 0) wall(-E, c, 1.0, false);
    if (index === last) wall(E, c, 1.0, false);
  }
  for (const x of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) g.add(box(0.26, 0.4, 0.26, 0xcfbc9f, x, 0, z, 0.06));
  // lamps near the corners
  g.add(lamp(-3.3, -3.3), lamp(3.3, 3.3));
  // beds and bushes
  g.add(flowerBed(-3.0 + rnd() * 0.2, 3.1, 1.3, 0.5), bush(3.2, -3.1, 1.1), bush(-3.3, -3.2, 0.9), bush(3.45, 0.9, 0.8));
  // rocks at the waterline
  g.add(rock(-4.1, 1.5 + rnd(), 0.28), rock(4.15, -1.5 - rnd(), 0.22), rock(1.2, 4.1, 0.25), rock(-1.4, -4.15, 0.3));
  parent.add(g);
}

export function setFacadeMaterials(wall: number, w: number, d: number, h: number): Material[] {
  const floors = Math.max(1, Math.round(h / 0.62));
  const front = facade(wall, Math.max(2, Math.round(w / 0.55)), floors);
  const side = facade(wall, Math.max(2, Math.round(d / 0.55)), floors);
  const plain = new MeshStandardMaterial({ color: wall, roughness: 0.95 });
  return [side, side, plain, plain, front, front];
}

/** A small painted sign board; faces +z. */
export function sign(text: string, w: number, h: number, bg = '#fbf7f0', fg = '#4a3d33') {
  const g = new Group();
  const tex = flatTexture(512, Math.max(64, Math.round((512 * h) / w)), (c, cw, ch) => {
    c.fillStyle = bg; c.fillRect(0, 0, cw, ch);
    c.strokeStyle = 'rgba(74,61,51,.25)'; c.lineWidth = 8; c.strokeRect(6, 6, cw - 12, ch - 12);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    let size = ch * 0.52;
    c.font = `800 ${size}px system-ui, sans-serif`;
    while (c.measureText(text).width > cw - 40 && size > 12) { size -= 3; c.font = `800 ${size}px system-ui, sans-serif`; }
    c.fillText(text, cw / 2, ch / 2 + 3);
  });
  g.add(box(w + 0.06, h + 0.06, 0.05, 0xcfbc9f, 0, 0, 0, 0.02));
  const face = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: tex }));
  face.position.set(0, (h + 0.06) / 2, 0.03);
  g.add(face);
  return g;
}
