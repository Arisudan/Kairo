/**
 * The cabin of a road vehicle as the driver sees it: built from solid shapes when first sat in,
 * shown in place of the outside of the car, with the wheel and the instruments kept live.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleKind } from '../TrafficManager';
import { CABINS, driveReadout, type CabinSpec } from './specs';

type At = [x: number, y: number, z: number];
type Turn = [x: number, y: number, z: number];
type Paint = 'leather' | 'trim' | 'accent' | 'seats' | 'metal' | 'black' | 'liner' | 'paint' | 'glow';

/** Collects shapes by material, so a whole cabin is a handful of draw calls. */
export class Shapes {
  private readonly parts = new Map<Paint, BufferGeometry[]>();

  private add(paint: Paint, shape: BufferGeometry, at: At, turn: Turn) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1)));
    let list = this.parts.get(paint);
    if (!list) this.parts.set(paint, (list = []));
    list.push(flat);
  }

  box(paint: Paint, size: At, at: At, turn: Turn = [0, 0, 0]) {
    this.add(paint, new BoxGeometry(...size), at, turn);
  }

  /** A box with its edges taken off, for anything upholstered or moulded. */
  soft(paint: Paint, size: At, at: At, turn: Turn = [0, 0, 0], round = 0.04) {
    this.add(paint, new RoundedBoxGeometry(...size, 3, Math.min(round, Math.min(...size) / 2.2)), at, turn);
  }

  rod(paint: Paint, radius: number, length: number, at: At, turn: Turn = [0, 0, 0], sides = 12) {
    this.add(paint, new CylinderGeometry(radius, radius, length, sides), at, turn);
  }

  ring(paint: Paint, radius: number, tube: number, at: At, turn: Turn = [0, 0, 0]) {
    this.add(paint, new TorusGeometry(radius, tube, 10, 36), at, turn);
  }

  into(group: Group, materials: Record<Paint, MeshStandardMaterial | MeshBasicMaterial>) {
    for (const [paint, list] of this.parts) {
      const merged = mergeGeometries(list);
      if (merged) group.add(new Mesh(merged, materials[paint]));
      for (const shape of list) shape.dispose();
    }
  }
}

export function materials(spec: Pick<CabinSpec, 'leather' | 'trim' | 'accent' | 'seats' | 'paint'>): Record<Paint, MeshStandardMaterial | MeshBasicMaterial> {
  // A little of their own colour shows even where the sun does not reach, as under a roof.
  const skin = (color: number, roughness: number, metalness = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness, emissive: new Color(color).multiplyScalar(0.55) });
  return {
    leather: skin(spec.leather, 0.55), trim: skin(spec.trim, 0.7), accent: skin(spec.accent, 0.45, 0.2), seats: skin(spec.seats, 0.8),
    metal: skin(0xaab2bd, 0.3, 0.8), black: skin(0x0b0d10, 0.35), liner: skin(0x8d929a, 0.95), paint: skin(spec.paint, 0.35, 0.3),
    glow: new MeshBasicMaterial({ color: spec.accent }),
  };
}

/** A seat facing forwards, with its back and head rest. */
function seat(s: Shapes, x: number, floor: number, z: number, width = 0.46) {
  s.soft('seats', [width, 0.14, 0.48], [x, floor + 0.28, z]);
  s.soft('leather', [width + 0.04, 0.2, 0.44], [x, floor + 0.14, z]);
  s.soft('seats', [width - 0.02, 0.66, 0.14], [x, floor + 0.66, z - 0.27], [-0.12, 0, 0], 0.06);
  for (const side of [-1, 1]) s.soft('leather', [0.07, 0.6, 0.2], [x + side * (width / 2 - 0.02), floor + 0.64, z - 0.25], [-0.12, 0, 0]);
  s.soft('leather', [0.26, 0.17, 0.11], [x, floor + 1.09, z - 0.33], [-0.05, 0, 0], 0.05);
  for (const side of [-1, 1]) s.rod('metal', 0.008, 0.1, [x + side * 0.06, floor + 0.99, z - 0.32]);
}

export class CarInterior {
  readonly group = new Group();
  readonly spec: CabinSpec;
  readonly kind: VehicleKind;
  private readonly wheel = new Group();
  private readonly dials = document.createElement('canvas');
  private readonly dialTexture: CanvasTexture;
  private readonly mapTexture: CanvasTexture | null = null;
  private shown = '';
  private turn = 0;

  /** `map`: the minimap canvas, shown in the middle of the dashboard when given. */
  constructor(kind: VehicleKind, map?: HTMLCanvasElement) {
    this.kind = kind;
    const spec = (this.spec = CABINS[kind]);
    const paints = materials(spec);
    const s = new Shapes();
    const { eye, width: W, roof, screen } = spec;
    const half = W / 2;
    // Heights follow the eye, so a low car and a bus both sit right.
    const floor = eye.y - 1.05;
    const sill = eye.y - 0.27;
    const dash = eye.y - 0.34;
    const front = screen;
    const back = eye.z - (spec.rear === 'rows' ? 5.6 : spec.rear === 'bench' ? 1.35 : 0.75);
    const long = front - back;
    const mid = (front + back) / 2;

    // Floor, roof and its lining, and the two sides up to the glass.
    s.box('black', [W + 0.1, 0.06, long], [0, floor - 0.03, mid]);
    s.box('liner', [W, 0.05, long - 0.35], [0, roof, mid - 0.18]);
    s.box('paint', [W + 0.14, 0.04, long - 0.3], [0, roof + 0.05, mid - 0.18]);
    for (const side of [-1, 1]) {
      const x = side * (half + 0.04);
      s.box('trim', [0.08, sill - floor, long], [x, (floor + sill) / 2, mid]);
      s.soft('leather', [0.1, 0.09, long - 0.2], [x - side * 0.04, sill, mid]);
      s.box('glow', [0.006, 0.012, long * 0.55], [x - side * 0.056, sill - 0.1, eye.z]);
      s.soft('leather', [0.1, 0.07, 0.42], [x - side * 0.08, sill - 0.24, eye.z + 0.05]);
      s.box('metal', [0.02, 0.035, 0.13], [x - side * 0.06, sill - 0.13, eye.z + 0.34]);
      for (let i = 0; i < 4; i++) s.box('black', [0.035, 0.012, 0.03], [x - side * 0.1, sill - 0.198, eye.z - 0.05 + i * 0.045]);
      // Pillars: the windscreen's, leaning back; the middle one; and the last.
      s.box('leather', [0.075, Math.hypot(roof - dash, 0.42), 0.07], [x - side * 0.02, (roof + dash) / 2, front - 0.21], [-Math.atan2(0.42, roof - dash), 0, 0]);
      for (let z = eye.z - 0.42; z > back + 0.2; z -= spec.rear === 'rows' ? 1.05 : 0.95) s.box('leather', [0.07, roof - sill, 0.09], [x, (roof + sill) / 2, z]);
      // Door mirror outside the front window.
      s.soft('paint', [0.17, 0.12, 0.08], [side * (half + 0.2), sill + 0.09, front - 0.33]);
      s.box('metal', [0.14, 0.09, 0.008], [side * (half + 0.2), sill + 0.09, front - 0.375]);
    }
    s.box('trim', [W, roof - floor, 0.06], [0, (roof + floor) / 2 - (spec.rear === 'none' ? 0 : 0.55), back]);

    // Dashboard: its shelf up to the glass, the face, and a lit seam across it.
    s.soft('leather', [W, 0.09, 0.42], [0, dash, front - 0.26], [0.06, 0, 0]);
    s.soft('trim', [W, 0.24, 0.2], [0, dash - 0.14, front - 0.42], [-0.08, 0, 0], 0.07);
    s.box('glow', [W - 0.12, 0.012, 0.008], [0, dash - 0.06, front - 0.528]);
    s.box('leather', [W, 0.05, 0.1], [0, dash - 0.02, front - 0.02]);
    // Hood over the instruments, and vents.
    s.soft('leather', [0.42, 0.07, 0.2], [eye.x, dash + 0.14, front - 0.47], [0.1, 0, 0], 0.03);
    for (const x of [eye.x + 0.32, -0.02, -(half - 0.16), half - 0.09]) {
      s.soft('black', [0.15, 0.075, 0.02], [x, dash - 0.11, front - 0.528]);
      for (const dy of [-0.018, 0.006, 0.03]) s.box('metal', [0.13, 0.005, 0.012], [x, dash - 0.116 + dy, front - 0.536]);
    }
    // Climate knobs and the buttons under the centre screen.
    for (let i = 0; i < 3; i++) s.rod('metal', 0.022, 0.03, [-0.09 + i * 0.09, dash - 0.22, front - 0.53], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) s.box('black', [0.03, 0.018, 0.012], [-0.1 + i * 0.04, dash - 0.175, front - 0.524]);
    s.soft('trim', [0.6, 0.18, 0.04], [-0.38, dash - 0.17, front - 0.525]);
    s.box('metal', [0.11, 0.012, 0.012], [-0.38, dash - 0.11, front - 0.55]);

    // The bulkhead under the dashboard, so the road does not show through by the pedals.
    s.box('black', [W + 0.1, dash - floor, 0.06], [0, (dash + floor) / 2, front - 0.3]);
    // Pedals, and the console between the front seats with the selector and hand brake.
    for (const [x, w] of [[0.1, 0.07], [0, 0.09], [-0.13, 0.11]] as const) {
      s.box('metal', [w, 0.12, 0.02], [eye.x + x, floor + 0.14, front - 0.48], [-0.5, 0, 0]);
    }
    if (spec.extra !== 'bus') {
      s.soft('leather', [0.24, 0.24, 0.95], [0, floor + 0.2, eye.z + 0.15], [0, 0, 0], 0.06);
      s.box('glow', [0.006, 0.008, 0.7], [0.122, floor + 0.3, eye.z + 0.2]);
      s.soft('black', [0.14, 0.02, 0.22], [0, floor + 0.325, eye.z + 0.36]);
      s.rod('metal', 0.014, 0.12, [0, floor + 0.38, eye.z + 0.36], [-0.2, 0, 0]);
      s.soft('leather', [0.06, 0.07, 0.07], [0, floor + 0.45, eye.z + 0.345], [0, 0, 0], 0.028);
      s.rod('metal', 0.014, 0.2, [-0.05, floor + 0.37, eye.z + 0.05], [1.3, 0, 0]);
      s.soft('leather', [0.2, 0.07, 0.3], [0, floor + 0.35, eye.z - 0.2]);
      for (const z of [0.55, 0.64]) s.ring('metal', 0.04, 0.007, [0, floor + 0.325, eye.z + z - 0.3], [Math.PI / 2, 0, 0]);
    }

    // Mirror, sun visors and the lamp on the roof.
    s.rod('black', 0.008, 0.1, [0, roof - 0.07, front - 0.5]);
    s.soft('black', [0.24, 0.08, 0.035], [0, roof - 0.14, front - 0.5]);
    s.box('metal', [0.22, 0.062, 0.006], [0, roof - 0.14, front - 0.521]);
    for (const side of [-1, 1]) s.soft('liner', [0.34, 0.025, 0.16], [side * 0.45, roof - 0.04, front - 0.52]);
    s.soft('black', [0.16, 0.02, 0.1], [0, roof - 0.035, eye.z + 0.1]);
    s.box('glow', [0.1, 0.006, 0.05], [0, roof - 0.048, eye.z + 0.1]);

    // The nose of the car ahead of the glass, and two wipers at rest on it.
    const nose = spec.extra === 'bus' || spec.extra === 'cargo' ? 0.35 : 1.05;
    s.soft('paint', [W + 0.06, 0.12, nose], [0, dash - 0.13, front + nose / 2 + 0.02], [0.07, 0, 0], 0.05);
    for (const x of [eye.x - 0.05, -0.3]) s.box('black', [0.62, 0.014, 0.02], [x, dash + 0.06, front - 0.015], [0, 0, 0.05]);

    // Seats. The driver's own back and head rest are behind the eye.
    seat(s, eye.x, floor, eye.z - 0.05);
    if (spec.extra !== 'bus') seat(s, -eye.x, floor, eye.z - 0.05);
    if (spec.rear === 'bench') {
      s.soft('seats', [W - 0.1, 0.2, 0.46], [0, floor + 0.24, back + 0.42]);
      s.soft('seats', [W - 0.1, 0.62, 0.16], [0, floor + 0.62, back + 0.16], [-0.1, 0, 0], 0.07);
      for (const x of [-0.45, 0.45]) s.soft('leather', [0.24, 0.15, 0.1], [x, floor + 1.02, back + 0.12]);
    }

    if (spec.extra === 'meter') {
      s.soft('black', [0.2, 0.11, 0.07], [-0.16, dash + 0.1, front - 0.4]);
      s.box('glow', [0.14, 0.05, 0.004], [-0.16, dash + 0.1, front - 0.437]);
      for (const x of [-0.55, 0.55]) s.box('metal', [0.03, 0.5, 0.03], [x, floor + 1.0, eye.z - 0.5]);
      s.box('metal', [1.1, 0.03, 0.03], [0, floor + 1.25, eye.z - 0.5]);
    } else if (spec.extra === 'police') {
      s.soft('black', [0.34, 0.03, 0.22], [-0.3, dash - 0.02, eye.z + 0.42], [0, 0.35, 0]);
      s.soft('black', [0.34, 0.22, 0.025], [-0.34, dash + 0.1, eye.z + 0.54], [0.25, 0.35, 0]);
      s.box('glow', [0.3, 0.18, 0.004], [-0.337, dash + 0.1, eye.z + 0.524], [0.25, 0.35, 0]);
      s.soft('black', [0.2, 0.08, 0.1], [0, dash - 0.3, front - 0.55]);
      s.soft('black', [0.05, 0.11, 0.035], [0.06, floor + 0.55, eye.z + 0.5]);
      // The partition behind the front seats.
      for (let x = -0.75; x <= 0.76; x += 0.15) s.box('black', [0.012, 0.55, 0.012], [x, floor + 1.15, eye.z - 0.55]);
      for (let y = 0.9; y <= 1.41; y += 0.25) s.box('black', [W - 0.1, 0.012, 0.012], [0, floor + y, eye.z - 0.55]);
    } else if (spec.extra === 'sport') {
      s.box('accent', [0.02, 0.05, 0.3], [0, floor + 0.34, eye.z]);
    } else if (spec.extra === 'cargo') {
      for (const x of [-0.6, -0.2, 0.2, 0.6]) s.box('metal', [0.04, roof - floor - 0.1, 0.04], [x, (roof + floor) / 2, back + 0.06]);
      s.soft('trim', [0.34, 0.28, 0.34], [-0.55, floor + 0.14, eye.z - 0.4], [0, 0.2, 0]);
    } else if (spec.extra === 'bus') {
      // Passenger rows either side of the aisle, the hand rails, and the door by the front.
      for (let z = eye.z - 1.1; z > back + 0.5; z -= 0.82) {
        for (const x of [-0.82, -0.36, 0.36, 0.82]) {
          s.soft('seats', [0.42, 0.12, 0.4], [x, floor + 0.45, z]);
          s.soft('seats', [0.42, 0.6, 0.09], [x, floor + 0.8, z - 0.22], [-0.08, 0, 0]);
          s.rod('metal', 0.016, 0.42, [x, floor + 0.2, z]);
        }
      }
      for (const side of [-1, 1]) {
        s.rod('accent', 0.018, long - 1.4, [side * 0.16, roof - 0.28, mid - 0.6], [Math.PI / 2, 0, 0]);
        for (let z = eye.z - 0.7; z > back + 0.5; z -= 1.65) s.rod('accent', 0.018, roof - floor - 0.3, [side * 0.16, (roof + floor) / 2, z]);
      }
      for (const z of [front - 0.15, front - 0.65, front - 1.15]) s.box('black', [0.04, roof - floor - 0.3, 0.04], [-half + 0.02, (roof + floor) / 2, z]);
      s.soft('trim', [0.4, 0.5, 0.55], [eye.x - 0.55, floor + 0.55, eye.z + 0.35]);
      for (let i = 0; i < 8; i++) s.box(i % 3 ? 'black' : 'glow', [0.045, 0.02, 0.045], [eye.x - 0.67 + (i % 4) * 0.08, floor + 0.81, eye.z + 0.24 + Math.floor(i / 4) * 0.12]);
    }
    s.into(this.group, paints);

    // The wheel, on its column: rim, three spokes and the badge in the middle.
    const w = new Shapes();
    const R = spec.wheel;
    w.ring('leather', R, 0.022, [0, 0, 0]);
    w.ring('accent', R - 0.024, 0.0035, [0, 0, -0.012]);
    for (const a of [0, Math.PI, -Math.PI / 2]) w.soft('leather', [R, 0.04, 0.025], [(Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, 0], [0, 0, a], 0.012);
    w.rod('black', R * 0.34, 0.05, [0, 0, -0.005], [Math.PI / 2, 0, 0], 24);
    for (const a of [-1, 1]) for (let i = 0; i < 3; i++) w.box('metal', [0.014, 0.012, 0.008], [a * (R * 0.55 + i * 0.022), 0.028, -0.016]);
    w.into(this.wheel, paints);
    const badge = document.createElement('canvas');
    badge.width = 256;
    badge.height = 64;
    const ink = badge.getContext('2d')!;
    ink.font = 'italic 900 44px system-ui, sans-serif';
    ink.textAlign = 'center';
    ink.fillStyle = '#fff';
    ink.fillText('KAIRO', 128, 48);
    const badgeTexture = new CanvasTexture(badge);
    badgeTexture.colorSpace = SRGBColorSpace;
    const name = new Mesh(new PlaneGeometry(R * 0.6, R * 0.15), new MeshBasicMaterial({ map: badgeTexture, transparent: true }));
    name.position.z = -0.033;
    name.rotation.y = Math.PI;
    this.wheel.add(name);
    const column = new Group();
    column.position.set(eye.x, dash - 0.16, front - 0.68);
    column.rotation.x = spec.lean;
    column.add(this.wheel);
    this.group.add(column);

    // Instruments behind the wheel.
    this.dials.width = 512;
    this.dials.height = 192;
    this.dialTexture = new CanvasTexture(this.dials);
    this.dialTexture.colorSpace = SRGBColorSpace;
    const screenAt = (texture: CanvasTexture, width: number, height: number, at: At, lean: number) => {
      const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, toneMapped: false }));
      mesh.position.set(...at);
      // A plane faces +z; these face the driver, who is behind them.
      mesh.rotation.set(lean, Math.PI, 0, 'YXZ');
      this.group.add(mesh);
      const bezel = new Mesh(new RoundedBoxGeometry(width + 0.025, height + 0.025, 0.018, 2, 0.008), paints.black);
      bezel.position.set(at[0], at[1], at[2] + 0.012);
      bezel.rotation.copy(mesh.rotation);
      this.group.add(bezel);
    };
    screenAt(this.dialTexture, 0.32, 0.12, [eye.x, dash + 0.045, front - 0.54], -0.1);
    if (map) {
      this.mapTexture = new CanvasTexture(map);
      this.mapTexture.colorSpace = SRGBColorSpace;
      screenAt(this.mapTexture, 0.25, 0.19, [0.03, dash + 0.02, front - 0.56], -0.1);
    }

    // Glass: barely there, a shade darker than the air.
    const glass = new MeshPhysicalMaterial({ color: 0xbfd8e4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.07, depthWrite: false });
    const pane = new Mesh(new PlaneGeometry(W, Math.hypot(roof - dash, 0.42)), glass);
    pane.position.set(0, (roof + dash) / 2, front - 0.21);
    pane.rotation.x = -Math.atan2(0.42, roof - dash);
    this.group.add(pane);
    this.group.name = `cabin-${kind}`;
    this.draw(0);
  }

  /** `steer` is the stick or keys, right positive; `mapChanged` says the map canvas was redrawn. */
  update(dt: number, speed: number, steer: number, mapChanged = false) {
    this.turn += (Math.max(-1, Math.min(1, steer)) * 2.1 - this.turn) * (1 - Math.exp(-9 * dt));
    this.wheel.rotation.z = this.turn;
    if (mapChanged && this.mapTexture) this.mapTexture.needsUpdate = true;
    this.draw(speed);
  }

  private draw(speed: number) {
    const { kmh, gear } = driveReadout(speed);
    const key = `${kmh}${gear}`;
    if (key === this.shown) return;
    this.shown = key;
    const g = this.dials.getContext('2d')!;
    g.fillStyle = '#070b12';
    g.fillRect(0, 0, 512, 192);
    const accent = `#${this.spec.accent.toString(16).padStart(6, '0')}`;
    g.lineWidth = 14;
    g.lineCap = 'round';
    for (const [colour, to] of [['#26303f', 1], [accent, Math.min(1, kmh / 80)]] as const) {
      if (to <= 0) continue;
      g.strokeStyle = colour;
      g.beginPath();
      g.arc(256, 118, 92, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * to));
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '800 82px system-ui, sans-serif';
    g.fillText(String(kmh), 256, 128);
    g.font = '600 26px system-ui, sans-serif';
    g.fillStyle = '#9fb0c4';
    g.fillText('km/h', 256, 164);
    g.font = '800 56px system-ui, sans-serif';
    for (const [i, letter] of ['R', 'N', 'D'].entries()) {
      g.fillStyle = letter === gear ? accent : '#38455a';
      g.fillText(letter, 52 + i * 46, 112);
    }
    this.dialTexture.needsUpdate = true;
  }

  dispose() {
    this.group.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      for (const material of [node.material].flat()) {
        (material as MeshBasicMaterial).map?.dispose();
        material.dispose();
      }
    });
    this.group.removeFromParent();
  }
}
