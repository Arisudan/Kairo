/**
 * Paint on the runway, to the proportions used at real airports for a 45 m wide, 1,400 m long one.
 * The runway lies east to west, so its ends are 09 (landing eastwards) and 27 (landing westwards).
 */
import { Path, Shape, ShapeGeometry, type BufferGeometry } from 'three';
import type { Land } from './land.ts';

/** Distances from an end of the runway, in metres. */
const BARS = { from: 6, length: 30, count: 12 };
const NUMBER = { from: 48, height: 14, width: 5, stroke: 1.35, gap: 2.2 };
const AIMING = { from: 300, length: 45, width: 6, inner: 9 };
const TOUCHDOWN = { from: [150, 450], length: 22.5, width: 3, inner: 9 };
const CENTRE = { from: 74, stripe: 30, gap: 20, width: 0.9 };
/** No bar comes closer to the runway's side than this. */
const SIDE_MARGIN = 3;

/** Every rectangle of white paint. */
export function runwayPaint(runway: Land): Land[] {
  const mid = (runway.minZ + runway.maxZ) / 2;
  const paint: Land[] = [];
  /** `along` is measured in from the end that `dir` points away from. */
  const add = (dir: number, along: number, length: number, z: number, width: number) => {
    const a = dir > 0 ? runway.minX + along : runway.maxX - along;
    const b = a + dir * length;
    paint.push({ minX: Math.min(a, b), maxX: Math.max(a, b), minZ: z - width / 2, maxZ: z + width / 2 });
  };
  // Bars and spaces are equally wide, with a double space on the centre line.
  const bar = ((runway.maxZ - runway.minZ) / 2 - SIDE_MARGIN) / BARS.count;
  for (const dir of [1, -1]) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < BARS.count / 2; i++) add(dir, BARS.from, BARS.length, mid + side * bar * (1.5 + i * 2), bar);
      add(dir, AIMING.from, AIMING.length, mid + side * (AIMING.inner + AIMING.width / 2), AIMING.width);
      for (const from of TOUCHDOWN.from) add(dir, from, TOUCHDOWN.length, mid + side * (TOUCHDOWN.inner + TOUCHDOWN.width / 2), TOUCHDOWN.width);
    }
  }
  const length = runway.maxX - runway.minX;
  const pitch = CENTRE.stripe + CENTRE.gap;
  const stripes = Math.floor((length - 2 * CENTRE.from + CENTRE.gap) / pitch);
  const start = (length - (stripes * pitch - CENTRE.gap)) / 2;
  for (let i = 0; i < stripes; i++) add(1, start + i * pitch, CENTRE.stripe, mid, CENTRE.width);
  for (const z of [runway.minZ + 0.95, runway.maxZ - 0.95]) add(1, 1, length - 2, z, 0.9);
  return paint;
}

/** One digit's outline as flat pieces, standing on y = 0 with its left side at x = 0. */
function digit(value: string): Shape[] {
  const { width: w, height: h, stroke: s } = NUMBER;
  const r = w / 2;
  const polygon = (...points: [number, number][]) => {
    const shape = new Shape();
    points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    return shape;
  };
  /** A closed loop, `bottom` to `top`, with rounded ends. */
  const loop = (bottom: number, top: number) => {
    const outline = <T extends Path>(path: T, inset: number) => {
      path.absarc(r, bottom + r, r - inset, Math.PI, 2 * Math.PI, false);
      path.absarc(r, top - r, r - inset, 0, Math.PI, false);
      path.closePath();
      return path;
    };
    const shape = outline(new Shape(), 0);
    shape.holes.push(outline(new Path(), s));
    return shape;
  };
  /** Half a loop: the hook under a 9 or over a 2. */
  const hook = (y: number, from: number, to: number) => {
    const shape = new Shape();
    shape.absarc(r, y, r, from, to, false);
    shape.absarc(r, y, r - s, to, from, true);
    return shape;
  };
  switch (value) {
    case '0': return [loop(0, h)];
    case '9': return [loop(h * 0.42, h), polygon([w - s, r], [w, r], [w, h - r], [w - s, h - r]), hook(r, Math.PI, 2 * Math.PI)];
    case '2': return [hook(h - r, 0, Math.PI), polygon([w, h - r], [w - s, h - r], [0, s], [s * 1.25, s]), polygon([0, 0], [w, 0], [w, s], [0, s])];
    case '7': return [polygon([0, h - s], [w, h - s], [w, h], [0, h]), polygon([w, h - s], [w - s * 1.15, h - s], [s * 0.5, 0], [s * 1.75, 0])];
    default: throw new Error(`No runway digit ${value}`);
  }
}

/** The two numbers, lying flat at `top`, each the right way up for an aircraft landing over it. */
export function runwayNumbers(runway: Land, top: number): { text: string; geometry: BufferGeometry }[] {
  const mid = (runway.minZ + runway.maxZ) / 2;
  const { width, gap, from } = NUMBER;
  return ([['09', 1], ['27', -1]] as const).flatMap(([text, dir]) => [...text].flatMap((value, i) => {
    const left = i ? gap / 2 : -gap / 2 - width;
    return digit(value).map((shape) => ({
      text,
      // Laid flat with its top pointing north, then turned to face along the runway.
      geometry: new ShapeGeometry(shape, 14).translate(left, 0, 0).rotateX(-Math.PI / 2).rotateY(-dir * Math.PI / 2)
        .translate(dir > 0 ? runway.minX + from : runway.maxX - from, top, mid),
    }));
  }));
}

/** Where an aircraft leaving the taxiway stops for clearance, on each link; metres short of the runway's edge. */
export const HOLD_SHORT = 40;

/** Yellow hold lines across a link: two solid on the taxiway side, two broken on the runway side. */
export function holdLines(link: Land, runwayEdge: number): Land[] {
  const lines: Land[] = [];
  const line = 0.3;
  for (let row = 0; row < 4; row++) {
    const minZ = runwayEdge + HOLD_SHORT + row * line * 2;
    const at = { minZ, maxZ: minZ + line };
    if (row >= 2) lines.push({ minX: link.minX, maxX: link.maxX, ...at });
    else for (let x = link.minX; x < link.maxX - 0.1; x += 2) lines.push({ minX: x, maxX: Math.min(x + 1, link.maxX), ...at });
  }
  return lines;
}
