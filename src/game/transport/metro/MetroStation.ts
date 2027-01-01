/**
 * One metro station: a glazed hall at street level with ticket machines and gates; stairs, two
 * escalators and a lift; and an island platform behind half-height screen doors, under a glass
 * vault on white ribs. Built in the station's own `u` (along) and `v` (across).
 */
import { BoxGeometry, CanvasTexture, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Material } from 'three';
import {
  COLUMN_US, FLOOR, GATES_U, GATE_POSTS, HALL, LANES, LIFT, NORTH_BAY, PLATFORM, RAIL_Y, RISE, type StationPlan,
} from '../../../data/metroPlan.ts';
import { board } from '../AirportDressing.ts';
import type { Looks } from './looks.ts';
import { DOOR_HALF } from './MetroTrain.ts';
import { DECK_DROP } from './MetroWay.ts';
import { Shape, type P3 } from './shape.ts';
import { DOOR_US } from './walkways.ts';

const RIB = 0xe7e9ea, FRAME = 0x4a525b, TILE = 0xc4c3bd, STONE = 0x9fa19f, YELLOW = 0xe6b832, NAVY = 0x15306b, STEEL = 0xaab1b8, DARK = 0x23272d, WARM = 0xffd999;
const TOP = PLATFORM.top;
/** The vault: how far out and how high it springs from, and how far along it reaches. */
// The crown is 22.5 m: 2 m above the ring's track on the hub deck, so the glass covers the track.
const VAULT = { half: 10.6, foot: RAIL_Y - 0.3, rise: 14.8, u0: -44, u1: 88 };
const STEPS = 22;

/** The vault's outline, `t` from -1 at one foot to 1 at the other. */
function vault(t: number): [v: number, y: number] {
  const angle = (t * Math.PI) / 2;
  const pull = (n: number, power: number) => Math.sign(n) * Math.abs(n) ** power;
  return [pull(Math.sin(angle), 0.82) * VAULT.half, VAULT.foot + pull(Math.cos(angle), 0.82) * VAULT.rise];
}

/** A blue metro sign: the M in its box, then up to two lines of lettering. */
function metroSign(width: number, height: number, lines: string[]) {
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: 0x15306b, toneMapped: false }));
  if (typeof document === 'undefined') return mesh;
  const canvas = document.createElement('canvas');
  const scale = Math.min(110, 1536 / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext('2d')!;
  const [w, h] = [canvas.width, canvas.height];
  pen.fillStyle = '#12285c';
  pen.fillRect(0, 0, w, h);
  const box = h * 0.66;
  const at = h * 0.17;
  pen.fillStyle = '#2f73f0';
  pen.beginPath();
  pen.roundRect(at, at, box, box, box * 0.16);
  pen.fill();
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = box * 0.05;
  pen.beginPath();
  pen.roundRect(at + box * 0.07, at + box * 0.07, box * 0.86, box * 0.86, box * 0.12);
  pen.stroke();
  pen.fillStyle = '#ffffff';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = `800 ${box * 0.66}px sans-serif`;
  pen.fillText('M', at + box / 2, at + box * 0.54);
  pen.textAlign = 'left';
  const left = at * 2 + box;
  const room = w - left - at;
  const row = (h * 0.78) / lines.length;
  lines.forEach((line, i) => {
    let size = row * 0.8;
    pen.font = `700 ${size}px sans-serif`;
    size *= Math.min(1, room / pen.measureText(line).width);
    pen.font = `700 ${size}px sans-serif`;
    pen.fillText(line, left, h * 0.11 + row * (i + 0.52));
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  (mesh.material as MeshBasicMaterial).map = texture;
  (mesh.material as MeshBasicMaterial).color.setHex(0xffffff);
  return mesh;
}

export class MetroStation {
  readonly group = new Group();
  private readonly gates: { mesh: Mesh; way: 1 | -1 }[] = [];
  private readonly steps: InstancedMesh;
  private readonly liftCar: Mesh;
  private readonly boards: { write(lines: string[]): void; shown: string }[] = [];
  private readonly fine = new Group();
  private time = 0;

  constructor(private readonly looks: Looks, readonly plan: StationPlan, other: string) {
    this.group.name = `MetroStation_${plan.id}`;
    this.group.position.set(plan.x, 0, plan.z);
    this.group.rotation.y = plan.yaw ?? 0;
    this.group.add(this.fine);
    this.structure();
    this.platform();
    this.hall();
    this.wayUp();
    this.northBay();
    this.signs(other);

    // Steps of the two escalators.
    this.steps = new InstancedMesh(new BoxGeometry((RISE.top - RISE.foot) / STEPS, 0.24, 0.9), looks.metal, STEPS * 2);
    this.steps.frustumCulled = false;
    this.fine.add(this.steps);
    const car = new Shape();
    const [u, half] = [(LIFT.u1 - LIFT.u0) / 2 - 0.12, LIFT.half - 0.12];
    car.span(STEEL, -u, u, -0.12, 0, -half, half);
    car.span(0xf3f1ea, -u, u, 2.35, 2.45, -half, half);
    for (const x of [-u, u - 0.06]) for (const z of [-half, half - 0.06]) car.span(STEEL, x, x + 0.06, 0, 2.35, z, z + 0.06);
    car.span(STEEL, -u, -u + 0.05, 0, 2.35, -half, half);
    this.liftCar = this.add(car, looks.inside, this.fine)!;
    this.liftCar.position.set((LIFT.u0 + LIFT.u1) / 2, FLOOR, 0);
    this.escalate();
  }

  private add(shape: Shape, material: Material, to: Group = this.group, shadow = false): Mesh | null {
    if (shape.empty) return null;
    const mesh = new Mesh(shape.build(), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    if (material === this.looks.glass) mesh.renderOrder = 1;
    to.add(mesh);
    return mesh;
  }

  /** Columns to the ground, and the vault over the tracks. */
  private structure() {
    const { looks } = this;
    const stone = new Shape();
    const rib = new Shape();
    const glass = new Shape();
    const lamp = new Shape();
    const lining = new Shape();
    const soffit = RAIL_Y - DECK_DROP - 0.28;
    for (const u of COLUMN_US) {
      for (const v of [-6.6, 6.6]) {
        stone.bar(0xb9b8b2, [u, 0, v], [u, soffit - 0.9, v], 1.05, 1.05, 12);
        stone.bar(0xc9c8c2, [u, soffit - 1.3, v], [u, soffit - 0.85, v], 1.5, 1.5, 12);
      }
      stone.span(0xc6c5bf, u - 0.75, u + 0.75, soffit - 0.9, soffit, -9, 9);
    }
    for (const v of [-9, 9]) stone.span(0xc6c5bf, VAULT.u0, VAULT.u1, soffit - 0.55, RAIL_Y + 0.35, v - 0.16, v + 0.16);

    const N = 18;
    const at = (i: number) => vault((i / N) * 2 - 1);
    const every = 8;
    for (let u = VAULT.u0; u <= VAULT.u1 + 0.01; u += every) {
      const end = u === VAULT.u0 || u >= VAULT.u1 - 0.01;
      for (let i = 0; i < N; i++) {
        const [a, b] = [at(i), at(i + 1)];
        rib.bar(RIB, [u, a[1], a[0]], [u, b[1], b[0]], end ? 0.5 : 0.32, end ? 0.75 : 0.55);
      }
      // Each rib comes down outside the hall to a foot on the ground.
      if (Math.round((u - VAULT.u0) / every) % 2 === 0) for (const side of [-1, 1]) {
        const v = side * VAULT.half;
        rib.bar(RIB, [u, VAULT.foot + 0.1, v], [u, VAULT.foot - 1.3, side * 9.1], 0.4, 0.5);
      }
    }
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i), at(i + 1)];
      // A solid crown with light strips under it, glass on the shoulders.
      const crown = i >= 7 && i <= 10;
      const [p, q, r, s]: P3[] = [[VAULT.u0, a[1], a[0]], [VAULT.u1, a[1], a[0]], [VAULT.u1, b[1], b[0]], [VAULT.u0, b[1], b[0]]];
      if (crown) {
        rib.quad(0xd7dadc, p!, q!, r!, s!);
        lining.quad(0xf4eee0, [p![0], p![1] - 0.12, p![2]], [s![0], s![1] - 0.12, s![2]], [r![0], r![1] - 0.12, r![2]], [q![0], q![1] - 0.12, q![2]]);
      } else glass.quad(0xffffff, p!, q!, r!, s!);
      if (i % 2 === 1 || crown) rib.bar(FRAME, [VAULT.u0, a[1], a[0]], [VAULT.u1, a[1], a[0]], 0.1, 0.12);
    }
    for (const v of [-2.6, 2.6]) {
      const y = VAULT.foot + VAULT.rise - 0.75;
      for (let u = VAULT.u0 + 1; u < VAULT.u1 - 4; u += 8) {
        lamp.span(WARM, u + 0.6, u + 6.4, y, y + 0.08, v - 0.12, v + 0.12);
        rib.span(FRAME, u + 0.5, u + 6.5, y + 0.08, y + 0.16, v - 0.16, v + 0.16);
      }
    }
    // The glazed ends, open below for the trains.
    const sill = RAIL_Y + 7.1;
    for (const u of [VAULT.u0, VAULT.u1]) {
      for (let i = 0; i < N; i++) {
        const [a, b] = [at(i), at(i + 1)];
        if (a[1] < sill && b[1] < sill) continue;
        glass.quad(0xffffff, [u, sill, a[0]], [u, Math.max(sill, a[1]), a[0]], [u, Math.max(sill, b[1]), b[0]], [u, sill, b[0]]);
        if (i % 2 === 0 && a[1] > sill) rib.bar(RIB, [u, sill, a[0]], [u, a[1], a[0]], 0.12, 0.2);
      }
      rib.span(RIB, u - 0.2, u + 0.2, sill - 0.2, sill + 0.15, -8.6, 8.6);
    }
    // A pale ceiling under the deck.
    lining.span(0xe4e1d8, HALL.u0, HALL.u1, soffit - 0.04, soffit - 0.01, -8.8, 8.8);
    this.add(lining, looks.inside);
    this.add(stone, looks.concrete, this.group, true);
    this.add(rib, looks.metal, this.group, true);
    this.add(glass, looks.glass);
    this.add(lamp, looks.lamp);
  }

  private platform() {
    const { looks, plan } = this;
    const floor = new Shape();
    const fitting = new Shape();
    const glass = new Shape();
    const lamp = new Shape();
    const [L, W] = [PLATFORM.halfLength, PLATFORM.halfWidth];
    const slab = (u0: number, u1: number, v0: number, v1: number) => {
      floor.span(TILE, u0, u1, TOP - 0.22, TOP, v0, v1);
      floor.span(0x8d8e8b, u0, u1, TOP - 1.55, TOP - 0.22, v0, v1);
    };
    // Round the stair well, then round the lift.
    const well = RISE.halfWidth + 0.12;
    slab(-L, RISE.foot, -W, W);
    for (const [a, b] of [[-W, -well], [well, W]] as const) slab(RISE.foot, RISE.top, a, b);
    slab(RISE.top, LIFT.u0, -W, W);
    for (const [a, b] of [[-W, -LIFT.half], [LIFT.half, W]] as const) slab(LIFT.u0, LIFT.u1, a, b);
    slab(LIFT.u1, L, -W, W);
    // Joints between the paving, the tactile strip and the edge.
    for (let u = -L + 2; u < L; u += 2) for (const [a, b] of [[-W + 0.95, -well], [well, W - 0.95]] as const) floor.span(0xadaca6, u - 0.012, u + 0.012, TOP, TOP + 0.003, a, b);
    for (const side of [-1, 1]) {
      const strip = (hex: number, a: number, b: number, up: number) => floor.span(hex, -L, L, TOP, TOP + up, Math.min(side * a, side * b), Math.max(side * a, side * b));
      strip(YELLOW, W - 0.92, W - 0.6, 0.012);
      strip(0xf0efe9, W - 0.12, W, 0.008);
      for (let u = -L + 0.2; u < L; u += 0.4) floor.span(0xc99d22, u - 0.05, u + 0.05, TOP + 0.012, TOP + 0.02, Math.min(side * (W - 0.88), side * (W - 0.64)), Math.max(side * (W - 0.88), side * (W - 0.64)));
    }
    // Screen doors: a fixed barrier with a pair of gates at each train door; the far side has no gates.
    for (const side of [-1, 1] as const) {
      const v = side * (W - 0.12);
      const service = side === plan.side;
      const cuts = service ? DOOR_US.flatMap((d) => [d - DOOR_HALF - 0.12, d + DOOR_HALF + 0.12]) : [];
      const ends = [-L, ...cuts, L];
      for (let i = 0; i < ends.length; i += 2) {
        const [a, b] = [ends[i]!, ends[i + 1]!];
        glass.quad(0xffffff, [a, TOP + 0.12, v], [b, TOP + 0.12, v], [b, TOP + 1.22, v], [a, TOP + 1.22, v]);
        fitting.span(STEEL, a, b, TOP, TOP + 0.12, v - 0.09, v + 0.09);
        fitting.span(STEEL, a, b, TOP + 1.2, TOP + 1.28, v - 0.08, v + 0.08);
        for (const u of [a + 0.06, b - 0.06]) fitting.span(FRAME, u - 0.08, u + 0.08, TOP, TOP + 1.3, v - 0.1, v + 0.1);
      }
      if (service) for (const d of DOOR_US) {
        // Where to stand, and a lamp for the gates.
        lamp.span(0x5fe07a, d - 0.9, d - 0.82, TOP + 1.3, TOP + 1.36, v - 0.05, v + 0.05);
        for (const du of [-0.95, 0.95]) floor.span(0x3f8f5a, d + du - 0.12, d + du + 0.12, TOP + 0.003, TOP + 0.006, Math.min(side * (W - 2.1), side * (W - 1.1)), Math.max(side * (W - 2.1), side * (W - 1.1)));
      }
    }
    for (const way of [-1, 1] as const) {
      const leaf = new Shape();
      for (const d of DOOR_US) {
        const [a, b] = way > 0 ? [d + 0.01, d + DOOR_HALF + 0.05] : [d - DOOR_HALF - 0.05, d - 0.01];
        for (const [y0, y1] of [[0.05, 0.16], [1.1, 1.2]] as const) leaf.span(STEEL, a, b, TOP + y0, TOP + y1, -0.03, 0.03);
        for (const u of [a, b - 0.05]) leaf.span(YELLOW, u, u + 0.05, TOP + 0.05, TOP + 1.2, -0.032, 0.032);
      }
      const mesh = this.add(leaf, looks.metal, this.fine)!;
      mesh.position.z = plan.side * (W - 0.05);
      this.gates.push({ mesh, way });
    }
    // Glass round the well, open at the top of the stairs.
    for (const side of [-1, 1]) {
      const v = side * (RISE.halfWidth + 0.2);
      glass.quad(0xffffff, [RISE.foot - 0.3, TOP, v], [RISE.top, TOP, v], [RISE.top, TOP + 1.1, v], [RISE.foot - 0.3, TOP + 1.1, v]);
      fitting.span(STEEL, RISE.foot - 0.3, RISE.top, TOP + 1.1, TOP + 1.16, v - 0.04, v + 0.04);
    }
    glass.quad(0xffffff, [RISE.foot - 0.3, TOP, -2.1], [RISE.foot - 0.3, TOP, 2.1], [RISE.foot - 0.3, TOP + 1.1, 2.1], [RISE.foot - 0.3, TOP + 1.1, -2.1]);
    fitting.span(STEEL, RISE.foot - 0.34, RISE.foot - 0.26, TOP + 1.1, TOP + 1.16, -2.14, 2.14);
    // Benches back to back down the middle, bins and lamp posts.
    for (const u of [-27, -21.5, -15.5, 21.5, 27]) {
      fitting.span(0x7a5533, u - 1.1, u + 1.1, TOP + 0.42, TOP + 0.48, -0.55, 0.55);
      fitting.span(0x7a5533, u - 1.1, u + 1.1, TOP + 0.55, TOP + 0.95, -0.05, 0.05);
      for (const d of [-0.85, 0.85]) fitting.span(FRAME, u + d - 0.05, u + d + 0.05, TOP, TOP + 0.42, -0.45, 0.45);
    }
    for (const u of [-24, 24.2]) fitting.bar(0x3b6b4a, [u, TOP, 0], [u, TOP + 0.95, 0], 0.5, 0.5, 10);
    this.add(floor, looks.inside);
    this.add(fitting, looks.metal, this.fine);
    this.add(glass, looks.glass);
    this.add(lamp, looks.lamp);
  }

  /** Street level: paving, glass walls, ticket machines, the gate line and lighting. */
  private hall() {
    const { looks } = this;
    const floor = new Shape();
    const wall = new Shape();
    const glass = new Shape();
    const lamp = new Shape();
    const { u0, u1, half } = HALL;
    floor.span(0xb9b7b0, u0 - 7, u1 + 1, 0.15, 0.178, -half - 2.5, half + 2.5);
    floor.span(0xd6d3ca, u0, u1, 0.178, 0.186, -half, half);
    for (let u = u0 + 3; u < u1; u += 3) floor.span(0xbcb9b0, u - 0.015, u + 0.015, 0.186, 0.189, -half, half);
    for (let v = -6; v <= 6; v += 3) floor.span(0xbcb9b0, u0, u1, 0.186, 0.189, v - 0.015, v + 0.015);
    // A tactile way from the door through the wide gate to the stairs and lift.
    floor.span(YELLOW, u0 - 5, RISE.foot - 1, 0.189, 0.194, -0.18, 0.18);
    const top = RAIL_Y - DECK_DROP - 0.3;
    const pane = (a: P3, b: P3) => {
      glass.quad(0xffffff, a, b, [b[0], top, b[2]], [a[0], top, a[2]]);
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.6));
      for (let i = 0; i <= n; i++) {
        const p: P3 = [a[0] + ((b[0] - a[0]) * i) / n, 0.17, a[2] + ((b[2] - a[2]) * i) / n];
        wall.bar(FRAME, p, [p[0], top, p[2]], 0.12, 0.16);
      }
      for (const y of [0.3, 3.1, top - 0.1]) wall.bar(FRAME, [a[0], y, a[2]], [b[0], y, b[2]], 0.1, 0.12);
    };
    for (const v of [-half, half]) {
      pane([u0, 0.17, v], [-26, 0.17, v]);
      pane([-20, 0.17, v], [u1, 0.17, v]);
      wall.span(FRAME, -26, -20, 3.02, 3.2, v - 0.1, v + 0.1);
    }
    pane([u1, 0.17, -half], [u1, 0.17, half]);
    pane([u0, 0.17, -half], [u0, 0.17, -3.5]);
    pane([u0, 0.17, 3.5], [u0, 0.17, half]);
    // Entrance canopy.
    wall.span(RIB, u0 - 4.5, u0 + 0.2, 3.5, 3.72, -5, 5);
    for (const v of [-4.6, 4.6]) wall.bar(RIB, [u0 - 4.1, 0.17, v], [u0 - 4.1, 3.5, v], 0.2, 0.2, 10);
    lamp.span(WARM, u0 - 4.2, u0, 3.47, 3.5, -0.2, 0.2);
    // Ceiling lamps.
    for (let u = u0 + 2; u < u1 - 1; u += 4) for (const v of [-7.4, -3.4, 3.4, 7.4]) lamp.span(WARM, u, u + 2.4, top - 0.12, top - 0.05, v - 0.1, v + 0.1);
    // Gates: cabinets, a reader on each and a pair of flaps.
    for (const v of GATE_POSTS) {
      wall.span(STEEL, GATES_U - 0.9, GATES_U + 0.9, 0.18, 1.12, v - 0.13, v + 0.13);
      wall.span(DARK, GATES_U - 0.92, GATES_U + 0.92, 1.12, 1.16, v - 0.15, v + 0.15);
      lamp.span(0x4aa8ff, GATES_U - 0.86, GATES_U - 0.62, 1.16, 1.175, v - 0.09, v + 0.09);
      lamp.span(0x5fe07a, GATES_U - 0.915, GATES_U - 0.905, 0.75, 0.95, v - 0.05, v + 0.05);
    }
    for (const side of [-1, 1]) wall.bar(STEEL, [GATES_U, 1.05, side * 7.3], [GATES_U, 1.05, side * half], 0.06);
    // Ticket machines along the walls by the entrance, and a help point.
    for (const side of [-1, 1]) for (const u of [-19, -17.6].map((n) => n - 10)) {
      const v = side * (half - 0.55);
      wall.span(NAVY, u - 0.5, u + 0.5, 0.18, 2.05, v - 0.32, v + 0.32);
      const face = v - side * 0.33;
      lamp.span(0x9fd0ff, u - 0.34, u + 0.34, 1.2, 1.7, Math.min(face, face - side * 0.01), Math.max(face, face - side * 0.01));
      lamp.span(0xffb03a, u - 0.34, u + 0.34, 0.95, 1.02, Math.min(face, face - side * 0.01), Math.max(face, face - side * 0.01));
    }
    for (const u of [-23.5, 11.5]) for (const v of [-4.6, 4.6]) {
      wall.span(0x7a5533, u - 1, u + 1, 0.6, 0.66, v - 0.28, v + 0.28);
      for (const d of [-0.8, 0.8]) wall.span(FRAME, u + d - 0.05, u + d + 0.05, 0.18, 0.6, v - 0.22, v + 0.22);
    }
    this.add(floor, looks.inside);
    this.add(wall, looks.metal);
    this.add(glass, looks.glass);
    this.add(lamp, looks.lamp);
  }

  /**
   * The northern extension: its floor and glass walls, a barrel vault running north to south, and the switchback stair
   * from the hall floor to the hub deck, with a mid-height landing. The lift shaft stands beside the top landing.
   */
  private northBay() {
    const { looks } = this;
    const B = NORTH_BAY;
    const floor = new Shape(), stair = new Shape(), glass = new Shape(), rib = new Shape();
    const MID = FLOOR + B.rise, TOP_Y = FLOOR + 2 * B.rise;
    floor.span(0xd6d3ca, B.u0, B.u1, 0.178, 0.186, B.v0, B.v1);
    // Glass walls to the vault's foot, on the west, east and north sides.
    glass.span(0xffffff, B.u0, B.u0 + 0.2, FLOOR, VAULT.foot, B.v0, B.v1);
    glass.span(0xffffff, B.u1 - 0.2, B.u1, FLOOR, VAULT.foot, B.v0, B.v1);
    glass.span(0xffffff, B.u0, B.u1, FLOOR, VAULT.foot, B.v0, B.v0 + 0.2);
    // The switchback: each flight in treads, with a yellow nosing at the front of each step.
    const N = 30;
    const flight = (f: { u0: number; u1: number; from: number; to: number }, yAt: (v: number) => number) => {
      for (let i = 0; i < N; i++) {
        const [a, b] = [f.from + ((f.to - f.from) * i) / N, f.from + ((f.to - f.from) * (i + 1)) / N];
        const [lo, hi] = [Math.min(a, b), Math.max(a, b)], y = yAt((a + b) / 2);
        stair.span(STONE, f.u0, f.u1, y - 0.3, y, lo, hi);
        stair.span(YELLOW, f.u0, f.u1, y, y + 0.004, lo, lo + 0.08);
      }
    };
    const rise = (from: number, to: number, base: number, at: number) => base + (B.rise * (at - from)) / (to - from);
    flight(B.flightA, (v) => rise(B.flightA.from, B.flightA.to, FLOOR, v));
    flight(B.flightB, (v) => rise(B.flightB.from, B.flightB.to, MID, v));
    stair.span(STONE, B.landing.u0, B.landing.u1, MID - 0.3, MID, B.landing.v0, B.landing.v1);
    stair.span(STONE, B.top.u0, B.top.u1, TOP_Y - 0.3, TOP_Y, B.top.v0, B.top.v1);
    // The lift shaft, glazed, beside the top landing.
    const L = B.lift;
    glass.span(0xbfe3ea, L.u0, L.u1, FLOOR, TOP_Y, L.v0, L.v1);
    rib.span(FRAME, L.u0 - 0.1, L.u1 + 0.1, TOP_Y, TOP_Y + 0.2, L.v0 - 0.1, L.v1 + 0.1);
    // The barrel vault over the extension: its section runs across u, and it runs north from the hall.
    const M = 14, uc = (B.u0 + B.u1) / 2, half = (B.u1 - B.u0) / 2;
    const pull = (n: number, power: number) => Math.sign(n) * Math.abs(n) ** power;
    const arc = (v: number): P3[] => Array.from({ length: M + 1 }, (_, i) => {
      const a = ((i / M) * 2 - 1) * (Math.PI / 2);
      return [uc + pull(Math.sin(a), 0.82) * half, VAULT.foot + pull(Math.cos(a), 0.82) * VAULT.rise, v];
    });
    const vs = [B.v1, -17, -25, -33, -41, B.v0];
    const arcs = vs.map(arc);
    arcs.forEach((pts, k) => {
      for (let i = 0; i < M; i++) rib.bar(RIB, pts[i]!, pts[i + 1]!, 0.32, 0.55);
      if (k > 0) for (let i = 0; i <= M; i++) rib.bar(FRAME, arcs[k - 1]![i]!, pts[i]!, 0.1, 0.12);
    });
    for (let k = 0; k < arcs.length - 1; k++) {
      for (let i = 0; i < M; i++) {
        const [a, b, c, d] = [arcs[k]![i]!, arcs[k]![i + 1]!, arcs[k + 1]![i + 1]!, arcs[k + 1]![i]!];
        glass.quad(0xffffff, a, b, c, d);
      }
    }
    this.add(floor, looks.concrete);
    this.add(stair, looks.concrete, this.group, true);
    this.add(rib, looks.metal, this.group, true);
    this.add(glass, looks.glass);
  }

  /** Stairs, escalators and the lift shaft. */
  private wayUp() {
    const { looks } = this;
    const body = new Shape();
    const metal = new Shape();
    const glass = new Shape();
    const lamp = new Shape();
    const run = RISE.top - RISE.foot;
    const rise = TOP - FLOOR;
    const height = (u: number) => FLOOR + (rise * (u - RISE.foot)) / run;
    const [stairs, up, down] = LANES;
    const n = 53;
    for (let i = 0; i < n; i++) {
      const u = RISE.foot + (run * i) / n;
      const y = FLOOR + (rise * (i + 1)) / n;
      body.span(STONE, u, u + run / n + 0.02, y - 0.32, y, stairs.v0, stairs.v1);
      body.span(YELLOW, u, u + 0.04, y, y + 0.004, stairs.v0, stairs.v1);
    }
    // Sloping sides, soffit and handrails.
    const slab = (hex: number, v0: number, v1: number, below: number, above: number, to = body) => {
      const c = (u: number, d: number, v: number): P3 => [u, height(u) + d, v];
      const [a, b] = [RISE.foot, RISE.top];
      to.quad(hex, c(a, below, v1), c(b, below, v1), c(b, above, v1), c(a, above, v1));
      to.quad(hex, c(b, below, v0), c(a, below, v0), c(a, above, v0), c(b, above, v0));
      to.quad(hex, c(a, above, v1), c(b, above, v1), c(b, above, v0), c(a, above, v0));
      to.quad(hex, c(a, below, v0), c(b, below, v0), c(b, below, v1), c(a, below, v1));
    };
    slab(0xc6c5bf, -RISE.halfWidth - 0.08, RISE.halfWidth + 0.08, -0.75, -0.36);
    slab(STEEL, up.v0 - 0.1, up.v0, -0.4, 0.25, metal);
    slab(STEEL, up.v1, down.v0, -0.4, 0.25, metal);
    slab(STEEL, down.v1, down.v1 + 0.08, -0.4, 0.25, metal);
    slab(STEEL, stairs.v0 - 0.08, stairs.v0, -0.4, 0.12, metal);
    for (const v of [stairs.v0 - 0.04, up.v0 - 0.05, (up.v1 + down.v0) / 2, down.v1 + 0.04]) {
      const c = (u: number, d: number): P3 => [u, height(u) + d, v];
      glass.quad(0xffffff, c(RISE.foot, 0.2), c(RISE.top, 0.2), c(RISE.top, 0.92), c(RISE.foot, 0.92));
      metal.bar(DARK, c(RISE.foot - 0.5, 0.95 + (rise / run) * 0.5), c(RISE.foot, 0.95), 0.08);
      metal.bar(DARK, c(RISE.foot, 0.95), c(RISE.top, 0.95), 0.08);
      metal.bar(DARK, c(RISE.top, 0.95), [RISE.top + 0.9, TOP + 0.95, v], 0.08);
      metal.bar(STEEL, [RISE.top + 0.85, TOP, v], [RISE.top + 0.85, TOP + 0.95, v], 0.06);
    }
    for (const lane of [up, down]) for (const u of [RISE.foot - 0.8, RISE.top]) {
      const y = u < 0 ? FLOOR + 0.03 : TOP;
      metal.span(0x7b838b, u, u + 0.8, y, y + 0.012, lane.v0, lane.v1);
      for (let k = 0; k < 8; k++) metal.span(YELLOW, u + 0.08 + k * 0.09, u + 0.1 + k * 0.09, y + 0.012, y + 0.016, lane.v0 + 0.05, lane.v1 - 0.05);
    }
    // The closed space under the flight.
    for (const v of [-RISE.halfWidth - 0.05, RISE.halfWidth + 0.05]) {
      const a: P3 = [RISE.foot, 0.17, v], b: P3 = [RISE.top, 0.17, v], c: P3 = [RISE.top, height(RISE.top) - 0.72, v];
      body.tri(0xd8d5cc, a, b, c);
      body.tri(0xd8d5cc, a, c, b);
    }
    body.span(0xd8d5cc, RISE.top - 0.05, RISE.top, 0.17, TOP - 1.5, -RISE.halfWidth, RISE.halfWidth);
    // Lift shaft: glass on a steel frame, with a door at each level.
    const { u0, u1, half } = LIFT;
    const high = TOP + 3;
    for (const u of [u0, u1]) for (const v of [-half, half]) metal.span(FRAME, u - 0.07, u + 0.07, 0.17, high, v - 0.07, v + 0.07);
    for (const y of [3, 6, TOP - 0.1, high]) {
      for (const v of [-half, half]) metal.span(FRAME, u0, u1, y - 0.06, y + 0.06, v - 0.05, v + 0.05);
      for (const u of [u0, u1]) metal.span(FRAME, u - 0.05, u + 0.05, y - 0.06, y + 0.06, -half, half);
    }
    for (const v of [-half, half]) glass.quad(0xffffff, [u0, 0.17, v], [u1, 0.17, v], [u1, high, v], [u0, high, v]);
    for (const u of [u0, u1]) glass.quad(0xffffff, [u, 0.17, -half], [u, 0.17, half], [u, high, half], [u, high, -half]);
    metal.span(FRAME, u0 - 0.15, u1 + 0.15, high, high + 0.18, -half - 0.15, half + 0.15);
    for (const y of [FLOOR, TOP]) lamp.span(0x4aa8ff, u1 + 0.08, u1 + 0.1, y + 1.1, y + 1.25, half - 0.3, half - 0.15);
    this.add(body, looks.inside);
    this.add(metal, looks.metal);
    this.add(glass, looks.glass);
    this.add(lamp, looks.lamp);
  }

  private hang(mesh: Mesh, u: number, y: number, v: number, turn: number, to: Group = this.group) {
    mesh.position.set(u, y, v);
    mesh.rotation.y = turn;
    to.add(mesh);
    return mesh;
  }

  private signs(other: string) {
    const { plan } = this;
    const name = plan.name;
    const back = new Shape();
    const deck = RAIL_Y - 0.1;
    // The name in lights along both sides, over each end and at the door.
    for (const side of [-1, 1]) {
      this.hang(metroSign(15, 2.5, [name, 'Metro Station']), -8, deck + 1.2, side * 10.95, side > 0 ? 0 : Math.PI);
      back.span(DARK, -15.7, -0.3, deck - 0.2, deck + 2.6, Math.min(side * 10.7, side * 10.93), Math.max(side * 10.7, side * 10.93));
    }
    for (const end of [-1, 1]) {
      this.hang(metroSign(9, 1.5, [name]), end * 40.35, RAIL_Y + 8.3, 0, (end * Math.PI) / 2);
      back.span(DARK, Math.min(end * 40.1, end * 40.32), Math.max(end * 40.1, end * 40.32), RAIL_Y + 7.45, RAIL_Y + 9.15, -4.6, 4.6);
    }
    this.hang(metroSign(8, 1.2, [`${name} Metro`]), HALL.u0 - 4.56, 4.3, 0, -Math.PI / 2);
    back.span(DARK, HALL.u0 - 4.54, HALL.u0 - 4.4, 3.65, 4.95, -4.1, 4.1);
    this.add(back, this.looks.metal);
    // Way-finding, on hanging boards seen from both sides.
    const both = (w: number, h: number, lines: string[], u: number, y: number, v: number, along = false) => {
      for (const flip of [0, 1]) this.hang(board(w, h, lines, '#12285c').mesh, u + (along ? 0 : flip ? 0.02 : -0.02), y, v + (along ? (flip ? -0.02 : 0.02) : 0), (along ? 0 : -Math.PI / 2) + flip * Math.PI, this.fine);
    };
    both(5.2, 0.6, ['↑  M1 trains · stairs and lift'], GATES_U, 3.2, 0);
    const [service, spare] = [plan.side, -plan.side];
    both(2.4, 0.42, ['Way out ↓'], RISE.top + 1, TOP + 2.55, spare * 3.1);
    for (const u of [-20, 23]) {
      both(4.2, 0.55, [`Platform 1  ·  to ${other}`], u, TOP + 2.65, service * 3, true);
      both(4.2, 0.55, ['Platform 2  ·  No service'], u, TOP + 2.65, spare * 3, true);
      both(4.6, 0.5, [name], u + 5, TOP + 2.65, service * 3, true);
    }
    // Live departures: in the hall, and twice on the platform.
    for (const [u, y, v, turn] of [[GATES_U - 1.2, 4.3, 0, -Math.PI / 2], [-13, TOP + 3.2, 0, Math.PI / 2], [-13.1, TOP + 3.2, 0, -Math.PI / 2], [12.6, TOP + 3.2, 0, -Math.PI / 2], [12.7, TOP + 3.2, 0, Math.PI / 2]] as const) {
      const made = board(4.6, 1.5, ['METRO M1'], '#0a0c10', '#ffb21f');
      this.hang(made.mesh, u, y, v, turn, y > TOP ? this.fine : this.group);
      this.boards.push({ write: made.write, shown: '' });
    }
  }

  private escalate() {
    const at = new Matrix4();
    [LANES[1], LANES[2]].forEach((lane, n) => {
      for (let i = 0; i < STEPS; i++) {
        const t = (((i / STEPS + (this.time * lane.carry) / (RISE.top - RISE.foot)) % 1) + 1) % 1;
        this.steps.setMatrixAt(n * STEPS + i, at.makeTranslation(RISE.foot + (RISE.top - RISE.foot) * t, FLOOR + (TOP - FLOOR) * t - 0.12, (lane.v0 + lane.v1) / 2));
      }
    });
    this.steps.instanceMatrix.needsUpdate = true;
  }

  /** `open` is how far the screen doors stand open, `lift` the height of the lift's floor. */
  update(dt: number, eye: { x: number; z: number }, open: number, lift: number, departures: string[]) {
    const away = Math.hypot(eye.x - this.plan.x, eye.z - this.plan.z);
    this.group.visible = away < 700;
    this.fine.visible = away < 140;
    if (!this.fine.visible) return;
    this.time += dt;
    this.escalate();
    for (const { mesh, way } of this.gates) mesh.position.x = way * open * (DOOR_HALF + 0.02);
    this.liftCar.position.y = lift;
    const text = departures.join('|');
    for (const made of this.boards) if (made.shown !== text) {
      made.shown = text;
      made.write(departures);
    }
  }
}
