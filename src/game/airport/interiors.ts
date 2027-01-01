/**
 * What is inside an aircraft: its flight deck, and the part of the cabin round a window seat.
 * Made the first time someone sits there and drawn only while the camera is within. The outside
 * skin is not seen from inside, so the windows here are simply where nothing is built.
 */
import { CanvasTexture, Group, MeshBasicMaterial, SRGBColorSpace } from 'three';
import type { CraftSpec } from '../../data/airportFleet.ts';
import type { Controls } from '../vehicles/flight/pilot.ts';
import { Parts, type Look, type P3 } from './build.ts';
import type { Surfaces } from './surfaces.ts';

export type Reading = { speed: number; height: number; heading: number; pitch: number; roll: number; power: number; rise: number; gear: boolean; hands?: Controls };

/** One live picture for every flight deck: only one is ever looked at. */
export class Instruments {
  readonly material: MeshBasicMaterial;
  private readonly pen: CanvasRenderingContext2D | null = null;
  private readonly texture: CanvasTexture | null = null;
  private wait = 0;
  readonly headUp = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  private headPen: CanvasRenderingContext2D | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      this.pen = canvas.getContext('2d');
      this.texture = new CanvasTexture(canvas);
      this.texture.colorSpace = SRGBColorSpace;
    }
    this.material = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    this.material.name = 'Instruments';
    this.headUp.name = 'HeadUp';
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      this.headPen = canvas.getContext('2d');
      this.headUp.map = new CanvasTexture(canvas);
      this.headUp.map.colorSpace = SRGBColorSpace;
    } else this.headUp.visible = false;
  }

  private drawHeadUp(r: Reading) {
    const p = this.headPen;
    if (!p) return;
    p.clearRect(0, 0, 256, 256);
    p.strokeStyle = p.fillStyle = '#6dff9a';
    p.lineWidth = 3;
    p.textAlign = 'center';
    p.font = '700 22px system-ui, sans-serif';
    p.fillText(`${String(Math.round(r.heading)).padStart(3, '0')}°`, 128, 30);
    p.fillText(String(Math.round(r.speed * 1.944)), 34, 132);
    p.fillText(String(Math.round(r.height * 3.281)), 220, 132);
    // The horizon, and the mark that stays put.
    p.save();
    p.translate(128, 128);
    p.rotate(-r.roll);
    p.beginPath();
    p.moveTo(-62, r.pitch * 260);
    p.lineTo(-20, r.pitch * 260);
    p.moveTo(20, r.pitch * 260);
    p.lineTo(62, r.pitch * 260);
    p.stroke();
    p.restore();
    p.beginPath();
    p.arc(128, 128, 7, 0, Math.PI * 2);
    p.moveTo(105, 128); p.lineTo(121, 128);
    p.moveTo(135, 128); p.lineTo(151, 128);
    p.stroke();
    this.headUp.map!.needsUpdate = true;
  }

  update(dt: number, r: Reading) {
    this.wait -= dt;
    if (!this.pen || this.wait > 0) return;
    this.wait = 1 / 12;
    this.drawHeadUp(r);
    const p = this.pen;
    p.fillStyle = '#05080a';
    p.fillRect(0, 0, 512, 256);
    // Horizon.
    p.save();
    p.beginPath();
    p.rect(52, 20, 152, 170);
    p.clip();
    p.translate(128, 105);
    p.rotate(-r.roll);
    const lift = r.pitch * 260;
    p.fillStyle = '#2f7fd0';
    p.fillRect(-200, -400 + lift, 400, 400);
    p.fillStyle = '#7a5230';
    p.fillRect(-200, lift, 400, 400);
    p.strokeStyle = p.fillStyle = '#fff';
    p.lineWidth = 2;
    for (let d = -3; d <= 3; d++) {
      const y = lift - (d * 10 * Math.PI * 260) / 180;
      p.beginPath();
      p.moveTo(d ? -22 : -200, y);
      p.lineTo(d ? 22 : 200, y);
      p.stroke();
    }
    p.restore();
    p.strokeStyle = '#ffd23e';
    p.lineWidth = 4;
    p.beginPath();
    p.moveTo(84, 105); p.lineTo(114, 105); p.lineTo(120, 113);
    p.moveTo(172, 105); p.lineTo(142, 105); p.lineTo(136, 113);
    p.stroke();
    p.textAlign = 'center';
    p.fillStyle = '#e8f4ff';
    p.font = '700 24px system-ui, sans-serif';
    p.fillText(String(Math.round(r.speed * 1.944)), 26, 112);
    p.fillText(String(Math.round(r.height * 3.281)), 228, 112);
    p.font = '600 13px system-ui, sans-serif';
    p.fillStyle = '#7fb8d8';
    p.fillText('KT', 26, 132);
    p.fillText('FT', 228, 132);
    p.fillStyle = '#5fe07a';
    p.font = '700 20px system-ui, sans-serif';
    p.fillText(`${String(Math.round(r.heading)).padStart(3, '0')}°`, 128, 220);
    p.fillText(`${r.rise >= 0 ? '+' : ''}${Math.round(r.rise * 197)}`, 220, 220);
    // Engines, wheels and a compass rose.
    p.textAlign = 'left';
    p.fillStyle = '#7fb8d8';
    p.font = '600 14px system-ui, sans-serif';
    p.fillText('POWER', 280, 40);
    p.fillStyle = '#20313b';
    p.fillRect(280, 52, 200, 16);
    p.fillStyle = r.power > 0.95 ? '#ffb340' : '#5fe07a';
    p.fillRect(280, 52, 200 * r.power, 16);
    p.fillStyle = r.gear ? '#5fe07a' : '#51616b';
    p.fillText(r.gear ? 'GEAR DOWN' : 'GEAR UP', 280, 96);
    p.save();
    p.translate(380, 176);
    p.strokeStyle = '#7fb8d8';
    p.lineWidth = 2;
    p.beginPath();
    p.arc(0, 0, 58, 0, Math.PI * 2);
    p.stroke();
    p.rotate((-r.heading * Math.PI) / 180);
    p.fillStyle = '#e8f4ff';
    p.textAlign = 'center';
    p.font = '700 15px system-ui, sans-serif';
    for (const word of ['N', 'E', 'S', 'W']) {
      p.fillText(word, 0, -40);
      p.rotate(Math.PI / 2);
    }
    p.restore();
    p.fillStyle = '#ffd23e';
    p.beginPath();
    p.moveTo(380, 160); p.lineTo(372, 188); p.lineTo(388, 188);
    p.fill();
    this.texture!.needsUpdate = true;
  }
}

const TRIM = 0xb9c0c5;
/** Where a control's end goes for each full deflection, in radians. */
const THROW = { stick: 0.22, column: 0.14, wheel: 0.8, lever: 0.7, collective: 0.25, pedal: 0.05 };
const CLOTH: Record<string, number> = { auralis: 0x7c1f2e, caelora: 0x24365f, lumera: 0x3b5478, solenne: 0x1c6d75, pelora: 0x33557d };

/** A seat facing the nose: cushion, back and head rest. */
function seat(s: Surfaces, parts: Parts, x: number, floor: number, z: number, cloth: number, wide = 0.46) {
  const c: Look = { material: s.look.seat.material, color: cloth };
  const h = wide / 2;
  parts.box(c, x - h, x + h, floor + 0.3, floor + 0.46, z - 0.24, z + 0.26);
  parts.strut(c, [x, floor + 0.44, z - 0.24], [x, floor + 1.04, z - 0.4], 0.12, wide);
  parts.box({ material: s.look.seat.material, color: 0xe9ebea }, x - h * 0.7, x + h * 0.7, floor + 0.98, floor + 1.2, z - 0.45, z - 0.34);
  parts.box(s.look.steel, x - h * 0.8, x + h * 0.8, floor, floor + 0.3, z - 0.16, z - 0.08);
  for (const side of [-h, h]) parts.box(s.look.dark, x + side - 0.03, x + side + 0.03, floor + 0.56, floor + 0.62, z - 0.24, z + 0.16);
}

/** Seven rows either side of the seat with the view. */
function airlinerCabin(s: Surfaces, spec: CraftSpec, to: Group) {
  const { r, axis } = spec.body!;
  const eye = spec.passenger!;
  const floor = eye.y - 1.2;
  const parts = new Parts();
  const inner = r - 0.1;
  const wall: Look = { material: s.paint, color: 0xe4e5e2 };
  const [z0, z1] = [eye.z - 5.4, eye.z + 5.4];
  const at = (y: number) => Math.sqrt(Math.max(0, inner * inner - (y - axis) ** 2));
  const [low, high] = [floor + 1.0, floor + 1.5];
  const top = Math.min(floor + 2.25, axis + inner * 0.9);
  const curve = (from: number, till: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((till - from) * i) / n);
  const pitch = 0.78;
  for (const side of [-1, 1]) {
    const strip = (ys: number[], a: number, b: number, look: Look = wall) => parts.sheet(look, [a, b].map((z) => ys.map((y): P3 => [side * at(y), y, z])), side < 0);
    strip(curve(floor, low, 3), z0, z1);
    strip(curve(high, top, 4), z0, z1);
    // Between the windows, one of which is at the shoulder.
    for (let z = eye.z + 0.18 - pitch * 7; z < z1; z += pitch) strip(curve(low, high, 2), Math.max(z0, z + 0.17), Math.min(z1, z + pitch - 0.17));
    for (let z = eye.z + 0.18 - pitch * 7; z < z1; z += pitch) for (const [a, b] of [[z - 0.2, z - 0.15], [z + 0.15, z + 0.2]] as const) if (a > z0 && b < z1) strip(curve(low - 0.03, high + 0.03, 2), a, b, { material: s.paint, color: TRIM });
    // Lockers, with a line of light under them.
    const bin = top - 0.42;
    const reach = at(bin) - 0.02;
    const deep = Math.min(0.62, r * 0.34);
    parts.box({ material: s.paint, color: 0xf1f2f0 }, Math.min(side * reach, side * (reach - deep)), Math.max(side * reach, side * (reach - deep)), bin, top, z0, z1);
    for (let z = z0 + 0.9; z < z1; z += 1) parts.box(s.look.frame, side * (reach - deep) - 0.006, side * (reach - deep) + 0.006, bin + 0.03, top - 0.03, z, z + 0.015);
    parts.box(s.look.lamp, Math.min(side * (reach - deep + 0.05), side * (reach - deep + 0.12)), Math.max(side * (reach - deep + 0.05), side * (reach - deep + 0.12)), bin - 0.02, bin, z0, z1);
  }
  const half = at(floor);
  parts.flat(s.look.carpet, -half, half, z0, z1, floor);
  parts.quad(wall, [-at(top), top, z0], [at(top), top, z0], [at(top), top, z1], [-at(top), top, z1]);
  parts.box(s.look.lamp, -0.2, 0.2, top - 0.03, top - 0.01, z0, z1);
  for (const [z, d] of [[z0, 1], [z1, -1]] as const) parts.box(wall, -half - 0.4, half + 0.4, floor, top, Math.min(z, z + d * 0.05), Math.max(z, z + d * 0.05));
  const cloth = CLOTH[spec.model] ?? 0x24478f;
  const abreast = r > 2.5 ? 3 : r > 1.6 ? 3 : 2;
  for (let row = -5; row <= 6; row++) {
    const z = eye.z - 0.12 + row * 0.82;
    if (z < z0 + 0.5 || z > z1 - 0.5) continue;
    for (const side of [-1, 1]) for (let i = 0; i < abreast; i++) {
      // The seat being sat in is left out: only its neighbours are seen.
      if (row === 0 && side === 1 && i === 0) continue;
      seat(s, parts, side * (eye.x - i * 0.49), floor, z, cloth);
    }
    if (r > 2.5) for (const x of [-0.49, 0, 0.49]) seat(s, parts, x * 0.96, floor, z, cloth, 0.44);
  }
  parts.build(to, 'Cabin_');
}

/** A bench or two by the door of a helicopter, with the glass left open. */
function helicopterCabin(s: Surfaces, spec: CraftSpec, to: Group) {
  const parts = new Parts();
  const eye = spec.passenger!;
  const wide = spec.hulls[0]!.hw - 0.06;
  const floor = spec.door.y + 0.02;
  const top = floor + 1.72;
  const [z0, z1] = [eye.z - 1.9, spec.pilot.z - 0.75];
  const wall: Look = { material: s.paint, color: spec.model === 'sival' ? 0xd9dcdb : 0x6d7362 };
  parts.flat(s.look.carpet, -wide, wide, z0, z1, floor);
  parts.quad(wall, [-wide, top, z0], [wide, top, z0], [wide, top, z1], [-wide, top, z1]);
  parts.box(wall, -wide, wide, floor, top, z0 - 0.05, z0);
  for (const side of [-1, 1]) {
    const x = side * wide;
    const panel = (y0: number, y1: number, a: number, b: number) => parts.box(wall, x - 0.03, x + 0.03, y0, y1, a, b);
    panel(floor, floor + 0.72, z0, z1);
    panel(floor + 1.5, top, z0, z1);
    for (const z of [z0, eye.z - 0.72, eye.z + 0.62, z1 - 0.1]) panel(floor + 0.72, floor + 1.5, z, z + 0.12);
    parts.box(s.look.frame, x - side * 0.08 - 0.02, x - side * 0.08 + 0.02, floor + 1.4, floor + 1.44, z0, z1);
  }
  for (const x of [-eye.x, 0, eye.x]) {
    if (x !== eye.x) seat(s, parts, x, floor, eye.z - 0.1, 0x2c3a4c);
    seat(s, parts, x, floor, eye.z - 1.2, 0x2c3a4c);
  }
  parts.build(to, 'Cabin_');
}

/** Panel, pedestal, controls, seats and window posts, laid out round the pilot's eyes. */
function deck(s: Surfaces, spec: CraftSpec, live: Instruments, to: Group): (r: Reading) => void {
  const movers: ((r: Reading, hands: Controls) => void)[] = [];
  /** A part that turns or slides about `pivot`; its shapes are given from there. */
  const moving = (name: string, pivot: P3, make: (p: Parts) => void, move: (g: Group, r: Reading, hands: Controls) => void, into = to) => {
    const g = new Group();
    g.name = name;
    g.position.set(...pivot);
    const p = new Parts();
    make(p);
    p.build(g, 'Deck_');
    into.add(g);
    movers.push((r, hands) => move(g, r, hands));
    return g;
  };
  const still: Controls = { power: 0, turn: 0, climb: 0, slide: 0, brake: false, free: false };
  const move = (r: Reading) => { for (const m of movers) m(r, r.hands ?? still); };
  const { look } = s;
  const { x: ex, y: ey, z: ez } = spec.pilot;
  const parts = new Parts();
  const glass: Look = { material: live.material };
  const grey: Look = { material: s.paint, color: 0x5b646b };
  const dark: Look = { material: s.look.seat.material, color: 0x24282b };
  const picture = (x0: number, x1: number, y0: number, y1: number, z: number, u0: number, u1: number) =>
    parts.quad(glass, [x1, y0, z], [x0, y0, z], [x0, y1, z - 0.0], [x1, y1, z - 0.0], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  if (spec.category === 'fighter') {
    const panel = ez + 0.62;
    // The tub: consoles to each side and a coaming over one wide screen.
    for (const side of [-1, 1]) {
      const [a, b] = [side * 0.24, side * 0.46];
      parts.box(dark, Math.min(a, b), Math.max(a, b), ey - 0.95, ey - 0.5, ez - 0.5, panel);
      parts.box(grey, Math.min(side * 0.42, side * 0.5), Math.max(side * 0.42, side * 0.5), ey - 0.6, ey - 0.3, ez - 0.6, panel + 0.2);
      for (let i = 0; i < 5; i++) parts.box(i % 2 ? look.steel : { material: s.lamp, color: 0x7dffa0 }, side * 0.33 - 0.03, side * 0.33 + 0.03, ey - 0.5, ey - 0.485, ez - 0.2 + i * 0.14, ez - 0.13 + i * 0.14);
    }
    parts.box(dark, -0.44, 0.44, ey - 0.9, ey - 0.11, panel, panel + 0.12);
    parts.box(dark, -0.45, 0.45, ey - 0.12, ey - 0.1, panel - 0.03, panel + 0.22);
    picture(-0.36, 0.36, ey - 0.42, ey - 0.13, panel - 0.004, 0, 1);
    // The head-up glass and its frame, and the canopy's arch.
    for (const x of [-0.13, 0.13]) parts.strut(look.dark, [x, ey - 0.1, panel + 0.1], [x, ey + 0.12, panel + 0.16], 0.01, 0.03);
    parts.strut(look.dark, [-0.13, ey + 0.12, panel + 0.16], [0.13, ey + 0.12, panel + 0.16], 0.01, 0.02);
    for (let i = 0; i < 12; i++) {
      const p = (k: number): P3 => [Math.cos((k / 12) * Math.PI) * 0.5, ey - 0.3 + Math.sin((k / 12) * Math.PI) * 0.66, panel + 0.28];
      parts.strut(look.dark, p(i), p(i + 1), 0.03, 0.05);
    }
    moving('Stick', [0, ey - 1, ez + 0.32], (p) => {
      p.post(dark, 0, 0, 0, 0.4, 0.022, 8);
      p.box(dark, -0.03, 0.03, 0.38, 0.53, -0.035, 0.035);
      p.box(look.steel, -0.012, 0.012, 0.53, 0.55, -0.012, 0.012);
    }, (g, _, h) => g.rotation.set(-h.climb * THROW.stick, 0, h.turn * THROW.stick));
    moving('Throttle', [0.33, ey - 0.56, ez + 0.3], (p) => {
      p.strut(look.steel, [0, 0, 0], [0, 0.13, 0], 0.025, 0.025);
      p.box(dark, -0.035, 0.035, 0.12, 0.18, -0.03, 0.05);
    }, (g, r) => { g.rotation.x = (r.power - 0.5) * THROW.lever; });
    for (const side of [-1, 1]) moving('Pedal', [side * 0.13, ey - 1.02, ez + 0.52], (p) => p.box(look.steel, -0.05, 0.05, -0.06, 0.06, -0.012, 0.012), (g, _, h) => { g.position.z = ez + 0.52 + side * h.slide * THROW.pedal; });
    parts.quad({ material: live.headUp }, [0.12, ey - 0.095, panel + 0.11], [-0.12, ey - 0.095, panel + 0.11], [-0.12, ey + 0.115, panel + 0.155], [0.12, ey + 0.115, panel + 0.155], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) parts.box(i ? dark : { material: s.lamp, color: 0xffb340 }, side * 0.39 - 0.025, side * 0.39 + 0.025, ey - 0.13, ey - 0.085, panel - 0.015 - i * 0.001, panel);
    parts.box({ material: s.look.seat.material, color: 0x3a4148 }, -0.22, 0.22, ey - 0.5, ey + 0.14, ez - 0.42, ez - 0.28);
    parts.build(to, 'Deck_');
    return move;
  }
  const heli = spec.category === 'helicopter';
  const wide = heli ? spec.hulls[0]!.hw - 0.05 : Math.min(1.5, spec.body!.r * 0.68);
  const floor = ey - 1.22;
  const [sill, head] = heli ? [ey - 0.27, ey + 0.4] : [ey - 0.24, ey + 0.36];
  const panel = ez + (heli ? 0.72 : 0.78);
  parts.box(dark, -wide * 0.86, wide * 0.86, floor + 0.2, sill - 0.08, panel, panel + 0.2);
  parts.box(dark, -wide * 0.9, wide * 0.9, sill - 0.09, sill - 0.04, panel - 0.16, panel + 0.34);
  for (const side of [-1, 1]) picture(side * ex - 0.34, side * ex + 0.34, sill - 0.46, sill - 0.11, panel - 0.004, 0, 1);
  if (ex > 0.48) picture(-0.12, 0.12, sill - 0.46, sill - 0.11, panel - 0.004, 0.52, 0.98);
  // The pedestal with its levers, and a stick or a yoke each.
  parts.box(grey, -0.17, 0.17, floor, ey - 0.72, ez - 0.2, panel);
  if (!heli) for (const x of [-0.06, 0.06]) moving('Throttle', [x, ey - 0.72, ez + 0.32], (p) => {
    p.strut(look.steel, [0, 0, 0], [0, 0.17, 0], 0.028, 0.035);
    p.box({ material: s.paint, color: 0xd9dde0 }, -0.045, 0.045, 0.16, 0.22, -0.035, 0.045);
  }, (g, r) => { g.rotation.x = (r.power - 0.5) * THROW.lever; });
  for (const x of [-ex, ex]) {
    if (heli) {
      // The cyclic between the knees, and the collective by the seat.
      moving('Stick', [x, floor, ez + 0.42], (p) => {
        p.strut(dark, [0, 0, 0], [0, 0.56, -0.02], 0.035, 0.035);
        p.box(dark, -0.03, 0.03, 0.54, 0.68, -0.05, 0.03);
        p.box({ material: s.lamp, color: 0xff5040 }, -0.01, 0.01, 0.68, 0.695, -0.025, -0.005);
      }, (g, _, h) => g.rotation.set(h.power * THROW.stick, 0, h.slide * THROW.stick));
      moving('Collective', [x + 0.3, floor + 0.3, ez - 0.25], (p) => {
        p.strut(look.steel, [0, 0, 0], [0, 0.1, 0.46], 0.03, 0.03);
        p.strut(dark, [0, 0.1, 0.44], [0, 0.135, 0.6], 0.05, 0.05);
      }, (g, _, h) => { g.rotation.x = -(0.1 + h.climb * THROW.collective); });
    } else {
      const column = moving('Yoke', [x, floor, ez + 0.5], (p) => p.strut(dark, [0, 0, 0], [0, 0.6, -0.08], 0.06, 0.06), (g, _, h) => { g.rotation.x = -h.climb * THROW.column; });
      moving('Wheel', [0, 0.62, -0.09], (p) => {
        p.box(dark, -0.15, 0.15, -0.03, 0.02, -0.025, 0.025);
        for (const side of [-1, 1]) p.strut(dark, [side * 0.14, -0.01, 0], [side * 0.165, 0.13, -0.02], 0.038, 0.038);
        p.box(look.steel, -0.04, 0.04, -0.035, 0.035, -0.035, -0.025);
      }, (g, _, h) => { g.rotation.z = h.turn * THROW.wheel; }, column);
    }
    for (const side of [-1, 1]) moving('Pedal', [x + side * 0.11, floor + 0.16, panel - 0.08], (p) => p.box(look.steel, -0.05, 0.05, -0.08, 0.08, -0.015, 0.015), (g, _, h) => { g.position.z = panel - 0.08 + side * h.turn * THROW.pedal; });
    // Seats, set back so that they are beside and behind the eye.
    if (x !== ex) seat(s, parts, x, floor + 0.12, ez - 0.05, 0x2f3b45, 0.5);
  }
  parts.flat(look.carpet, -wide, wide, ez - 1.6, panel + 0.2, floor);
  // The nose ahead of the panel and the window posts, round in an arc.
  const middle = ez - 0.25;
  const reach = heli ? 1.35 : 1.42;
  const point = (a: number, y: number, k = 1): P3 => [Math.sin(a) * wide * k, y, middle + Math.cos(a) * reach * k];
  const angles = Array.from({ length: 17 }, (_, i) => -1.62 + (3.24 * i) / 16);
  const wall: Look = { material: s.paint, color: heli && spec.model !== 'sival' ? 0x5d6455 : 0x87919a };
  parts.sheet(wall, [floor, sill].map((y) => angles.map((a) => point(a, y))), true);
  parts.sheet(wall, [head, head + 0.26].map((y, i) => angles.map((a) => point(a, y, 1 - i * 0.16))), true);
  for (const a of heli ? [-1.5, -0.86, 0, 0.86, 1.5] : [-1.55, -1.0, -0.52, 0, 0.52, 1.0, 1.55]) parts.strut(wall, point(a, sill - 0.02), point(a, head + 0.02, 0.98), a ? 0.055 : 0.07, 0.07);
  for (const side of [-1, 1]) parts.box(wall, Math.min(side * wide, side * (wide - 0.05)), Math.max(side * wide, side * (wide - 0.05)), floor, sill, ez - 1.6, middle);
  // Overhead switches, and a lining behind.
  parts.quad(wall, [-wide, head + 0.24, ez - 1.6], [wide, head + 0.24, ez - 1.6], [wide * 0.84, head + 0.24, middle + reach * 0.8], [-wide * 0.84, head + 0.24, middle + reach * 0.8]);
  parts.box(dark, -0.3, 0.3, head + 0.1, head + 0.22, ez - 0.4, ez + 0.4);
  for (let i = 0; i < 12; i++) parts.box(i % 4 ? look.steel : look.lamp, -0.24 + (i % 4) * 0.16 - 0.02, -0.24 + (i % 4) * 0.16 + 0.02, head + 0.08, head + 0.1, ez - 0.3 + (i >> 2) * 0.24, ez - 0.26 + (i >> 2) * 0.24);
  if (!heli) {
    parts.box(wall, -wide, wide, floor, head + 0.24, ez - 1.64, ez - 1.6);
    // The autopilot's row of windows and knobs along the glare shield (there is no autopilot behind them).
    parts.box(grey, -0.42, 0.42, sill - 0.095, sill - 0.035, panel - 0.19, panel - 0.165);
    for (let i = 0; i < 6; i++) {
      const x = -0.35 + i * 0.14;
      parts.box({ material: s.lamp, color: 0x9ad8ff }, x - 0.028, x + 0.028, sill - 0.07, sill - 0.048, panel - 0.196, panel - 0.19);
      parts.box(look.steel, x + 0.042, x + 0.064, sill - 0.076, sill - 0.054, panel - 0.21, panel - 0.19);
    }
    // Two keypads with their small screens, and the radios behind, on the pedestal.
    for (const x of [-0.09, 0.09]) {
      parts.quad(glass, [x + 0.065, ey - 0.715, ez + 0.54], [x - 0.065, ey - 0.715, ez + 0.54], [x - 0.065, ey - 0.715, ez + 0.66], [x + 0.065, ey - 0.715, ez + 0.66], [[0, 0], [0.4, 0], [0.4, 1], [0, 1]]);
      for (let i = 0; i < 12; i++) parts.box(dark, x - 0.055 + (i % 4) * 0.032, x - 0.033 + (i % 4) * 0.032, ey - 0.72, ey - 0.708, ez + 0.43 + (i >> 2) * 0.03, ez + 0.452 + (i >> 2) * 0.03);
    }
    for (let i = 0; i < 6; i++) parts.box(i % 3 ? look.steel : look.lamp, -0.1 + (i % 3) * 0.1 - 0.018, -0.1 + (i % 3) * 0.1 + 0.018, ey - 0.72, ey - 0.69, ez - 0.02 + (i > 2 ? 0.08 : 0), ez + 0.016 + (i > 2 ? 0.08 : 0));
    // The door to the cabin.
    parts.box({ material: s.paint, color: 0x6c747c }, -0.34, 0.34, floor, head + 0.1, ez - 1.6, ez - 1.57);
    parts.box(look.steel, -0.26, -0.2, ey - 0.45, ey - 0.4, ez - 1.57, ez - 1.54);
  }
  // The overhead panel, sloping down towards the glass.
  parts.strut(grey, [0, head + 0.2, ez + 0.02], [0, head + 0.12, ez + 0.62], 0.5, 0.04);
  for (let i = 0; i < 24; i++) {
    const [x, z] = [-0.2 + (i % 6) * 0.08, ez + 0.14 + (i >> 2) % 4 * 0.11];
    const y = head + 0.2 - ((z - ez - 0.02) / 0.6) * 0.08 - 0.03;
    parts.box(i % 7 ? look.steel : { material: s.lamp, color: 0xffb340 }, x - 0.012, x + 0.012, y - 0.012, y + 0.004, z - 0.016, z + 0.016);
  }
  parts.build(to, 'Deck_');
  return move;
}

export type Interior = { group: Group; deck: Group; cabin: Group; move(r: Reading): void };
export function interior(s: Surfaces, spec: CraftSpec, live: Instruments): Interior {
  const made = { group: new Group(), deck: new Group(), cabin: new Group(), move: (_: Reading) => {} };
  made.group.name = 'Interior';
  made.group.add(made.deck, made.cabin);
  made.move = deck(s, spec, live, made.deck);
  if (spec.passenger) (spec.body ? airlinerCabin : helicopterCabin)(s, spec, made.cabin);
  made.group.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  return made;
}

/** What is brought up to a door: a stair truck, a cockpit ladder or a step. It stands out along +x from the sill. */
export function steps(s: Surfaces, spec: CraftSpec): Group {
  const { look } = s;
  const parts = new Parts();
  const { x, y: top, z } = spec.door;
  const yellow: Look = { material: s.paint, color: 0xe9b010 };
  if (spec.by === 'stairs') {
    const start = x + 0.12;
    const landing = start + 1.3;
    const foot = landing + top * 1.25;
    const n = Math.max(4, Math.round(top / 0.24));
    parts.box(look.pale, start, landing, top - 0.12, top, z - 0.85, z + 0.85);
    for (let i = 1; i < n; i++) {
      const [px, py] = [landing + ((foot - landing) * i) / n, top * (1 - i / n)];
      parts.box(look.steel, px - 0.19, px + 0.17, py - 0.05, py, z - 0.72, z + 0.72);
    }
    for (const side of [-0.82, 0.82]) {
      parts.strut(look.white, [landing, top - 0.12, z + side], [foot, 0.08, z + side], 0.07, 0.34);
      parts.strut({ material: s.paint, color: 0x2356a8 }, [landing, top + 0.6, z + side], [foot, 0.72, z + side], 0.04, 0.62);
      parts.box({ material: s.paint, color: 0x2356a8 }, start, landing, top, top + 0.94, z + side - 0.03, z + side + 0.03);
      parts.strut(look.frame, [landing, top + 1, z + side], [foot, 1.1, z + side], 0.05, 0.05);
    }
    // The truck under it.
    const [a, b] = [start + 0.5, foot - 0.7];
    if (top > 2) {
      parts.box(look.white, a, b, 0.42, 0.86, z - 0.8, z + 0.8);
      for (const px of [a + 0.5, landing - 0.1]) for (const side of [-0.7, 0.7]) parts.box(look.frame, px - 0.07, px + 0.07, 0.8, top - 0.1 - Math.max(0, px - landing) / 1.25, z + side - 0.07, z + side + 0.07);
    }
    for (const px of [a + 0.4, b - 0.5]) for (const side of [-0.86, 0.86]) {
      // Wheels lie across z here, so each is a short post on its side.
      const ring = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI * 2);
      parts.sheet(look.dark, [-0.1, 0.1].map((d) => ring.map((t): P3 => [px + Math.cos(t) * 0.3, 0.3 + Math.sin(t) * 0.3, z + side + d])), true);
      for (const d of [-0.1, 0.1]) for (let i = 1; i < 13; i++) {
        const p = (t: number): P3 => [px + Math.cos(t) * 0.3, 0.3 + Math.sin(t) * 0.3, z + side + d];
        const c: P3 = [px, 0.3, z + side + d];
        if (d > 0) parts.quad(look.dark, c, c, p(ring[i - 1]!), p(ring[i]!));
        else parts.quad(look.dark, c, c, p(ring[i]!), p(ring[i - 1]!));
      }
    }
  } else if (spec.by === 'ladder') {
    const foot = x + 1.05;
    for (const side of [-0.24, 0.24]) parts.strut(yellow, [x + 0.05, top + 0.25, z + side], [foot, 0.02, z + side], 0.05, 0.07);
    const n = Math.round(top / 0.3);
    for (let i = 1; i <= n; i++) {
      const [px, py] = [foot - ((foot - x - 0.1) * i) / n, (top * i) / n];
      parts.box(look.steel, px - 0.05, px + 0.05, py - 0.03, py, z - 0.24, z + 0.24);
    }
    parts.strut(yellow, [x - 0.12, top + 0.22, z - 0.24], [x + 0.08, top + 0.25, z - 0.24], 0.05, 0.05);
    parts.strut(yellow, [x - 0.12, top + 0.22, z + 0.24], [x + 0.08, top + 0.25, z + 0.24], 0.05, 0.05);
  } else {
    parts.box(yellow, x + 0.18, x + 0.72, 0.3, 0.36, z - 0.42, z + 0.42);
    for (const px of [x + 0.22, x + 0.68]) for (const side of [-0.38, 0.38]) parts.box(look.steel, px - 0.03, px + 0.03, 0, 0.3, z + side - 0.03, z + side + 0.03);
  }
  const group = parts.build(new Group(), 'Steps_') as Group;
  return group;
}
