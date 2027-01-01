/** The lettering over the shops and on the towers: one texture and one draw for the whole city. */
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Board = { x: number; y: number; z: number; yaw: number; text: string; width: number; height: number; color: string };

const [WIDTH, ROW, COLUMNS] = [2048, 64, 4];
let shared: MeshBasicMaterial | null = null;

/** Lit from within after dark, and only paint by day. */
export function boardsAtNight(on: boolean) {
  shared?.color.setScalar(on ? 1.5 : 0.82);
}

export function lettering(boards: Board[]): Mesh | null {
  if (!boards.length || typeof document === 'undefined') return null;
  const names = [...new Set(boards.map((b) => `${b.text}|${b.color}`))];
  const cell = WIDTH / COLUMNS;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = 2 ** Math.ceil(Math.log2(Math.ceil(names.length / COLUMNS) * ROW));
  const pen = canvas.getContext('2d')!;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  const widths = names.map((name, i) => {
    const [text, color] = name.split('|') as [string, string];
    pen.font = '700 44px system-ui, sans-serif';
    pen.fillStyle = color;
    const wide = Math.min(cell - 12, pen.measureText(text).width);
    pen.fillText(text, (i % COLUMNS + 0.5) * cell, (Math.floor(i / COLUMNS) + 0.54) * ROW, cell - 12);
    return wide;
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  shared = new MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  boardsAtNight(false);
  const mesh = new Mesh(mergeGeometries(boards.map((b) => {
    const i = names.indexOf(`${b.text}|${b.color}`);
    const wide = widths[i]! + 8;
    // As large as fits the board without stretching the letters.
    const scale = Math.min((b.width * 0.92) / wide, (b.height * 1.15) / ROW);
    const plane = new PlaneGeometry(wide * scale, ROW * scale);
    const uv = plane.getAttribute('uv');
    const [middle, row] = [(i % COLUMNS + 0.5) * cell, Math.floor(i / COLUMNS)];
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (middle + (uv.getX(k) - 0.5) * wide) / WIDTH, 1 - ((row + 1 - uv.getY(k)) * ROW) / canvas.height);
    return plane.rotateY(b.yaw).translate(b.x, b.y, b.z);
  })), shared);
  mesh.name = 'ShopSigns';
  return mesh;
}
