/**
 * The driver's cab on a computer's screen. The heritage train has none modelled, so one is built
 * round the eye: window frames, desk, three screens, the power and brake handle, and wipers that run
 * in rain. The metro's cab is part of its model, so there only live screens are laid on its desk.
 * The eye is the origin and the train runs towards +z.
 */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { CabDrive } from '../../transport/CabDrive';
import { cockpitState } from '../../ui/cockpit';
import { materials, Shapes } from './CarInterior';

const FLOOR = -1.45;
const NOTCHES = 4;
/** Where each screen goes, from the eye: speed, then route on the left, then lamps on the right. */
type Place = { at: [number, number, number]; turn: number; lean: number; width: number; height: number };
const BUILT: Place[] = [0, 0.36, -0.36].map((x) => ({ at: [x, -0.54, 0.86], turn: x * 0.55, lean: -0.5, width: 0.31, height: 0.19 }));
/** The metro's three coloured panels (`MetroTrain.ts`), just proud of their faces. */
const METRO: Place[] = [0, 0.62, -0.62].map((x) => ({ at: [x, -0.43, 0.787], turn: 0, lean: 0, width: 0.42, height: 0.16 }));

export class TrainCab {
  readonly group = new Group();
  private readonly lever = new Group();
  private readonly wipers: Group[] = [];
  private readonly screens: { pen: CanvasRenderingContext2D; texture: CanvasTexture; shown: string }[] = [];
  private sweep = 0;

  constructor(readonly metro: boolean) {
    this.group.name = 'TrainCab';
    this.screensAt(metro ? METRO : BUILT);
    if (!metro) this.build();
  }

  private screensAt(places: Place[]) {
    for (const { at, turn, lean, width, height } of places) {
      const canvas = document.createElement('canvas');
      canvas.height = 200;
      canvas.width = Math.round((200 * width) / height);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const screen = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, toneMapped: false }));
      screen.position.set(...at);
      screen.rotation.set(lean, Math.PI + turn, 0, 'YXZ');
      this.group.add(screen);
      this.screens.push({ pen: canvas.getContext('2d')!, texture, shown: '' });
    }
  }

  private build() {
    const paints = materials({ leather: 0x22262d, trim: 0x4a525e, accent: 0xf7941d, seats: 0x333a46, paint: 0x2f4058 });
    const s = new Shapes();
    // Floor, the wall under the windscreen, and the roof's header above it.
    s.box('black', [2.9, 0.06, 2.4], [0, FLOOR, -0.1]);
    s.box('trim', [2.9, 0.85, 0.1], [0, FLOOR + 0.42, 1.12]);
    s.box('leather', [2.9, 0.22, 0.12], [0, 0.72, 1.16]);
    s.box('glow', [2.4, 0.012, 0.01], [0, 0.605, 1.095]);
    s.box('trim', [2.9, 0.05, 2.2], [0, 0.86, 0.05]);
    for (const side of [-1, 1]) {
      // Corner pillars leaning in, side walls with a window, and an arm of the seat.
      s.box('leather', [0.13, 1.45, 0.1], [side * 1.3, 0.16, 1.13], [0, 0, side * 0.09]);
      s.box('trim', [0.09, 0.8, 2.1], [side * 1.45, FLOOR + 0.4, 0.05]);
      s.box('leather', [0.1, 0.1, 2.1], [side * 1.43, -0.62, 0.05]);
      s.box('leather', [0.09, 1.45, 0.14], [side * 1.45, 0.14, 0]);
      s.soft('seats', [0.12, 0.09, 0.5], [side * 0.36, -0.78, 0.02]);
      // The desk's wings, angled towards the seat.
      s.soft('trim', [0.6, 0.09, 0.55], [side * 0.98, -0.72, 0.6], [0.12, side * 0.45, 0]);
      for (let i = 0; i < 4; i++) s.rod(i === 0 ? 'accent' : 'metal', 0.022, 0.035, [side * (0.82 + i * 0.09), -0.66 + i * 0.002, 0.62 - side * 0 - i * 0.035], [0.12, 0, 0]);
      for (let i = 0; i < 3; i++) s.box('black', [0.07, 0.015, 0.05], [side * (0.86 + i * 0.11), -0.665, 0.46 - i * 0.045], [0.12, side * 0.45, 0]);
    }
    // The desk and its hood.
    s.soft('leather', [1.75, 0.1, 0.55], [0, -0.74, 0.82], [0.14, 0, 0]);
    s.soft('trim', [1.75, 0.34, 0.14], [0, -0.93, 1.0]);
    s.soft('leather', [1.5, 0.05, 0.22], [0, -0.43, 1.02], [0.22, 0, 0], 0.025);
    s.soft('black', [0.2, 0.03, 0.34], [0.55, -0.675, 0.68], [0.14, 0, 0]);
    // What the screens stand in.
    for (const { at, turn, lean, width, height } of BUILT) s.soft('black', [width + 0.03, height + 0.03, 0.03], [at[0], at[1] - 0.011, at[2] + 0.02], [-lean, turn, 0], 0.012);
    // The radio and its handset, and the seat below.
    s.soft('black', [0.14, 0.05, 0.2], [-0.62, -0.67, 0.68], [0.14, 0, 0]);
    s.rod('black', 0.022, 0.14, [-0.62, -0.625, 0.68], [Math.PI / 2, 0, 0.3]);
    s.soft('seats', [0.55, 0.12, 0.5], [0, -0.95, -0.12]);
    s.into(this.group, paints);

    const handle = new Shapes();
    handle.rod('metal', 0.018, 0.2, [0, 0.1, 0]);
    handle.soft('leather', [0.16, 0.06, 0.07], [0, 0.21, 0], [0, 0, 0], 0.028);
    handle.box('glow', [0.1, 0.008, 0.02], [0, 0.245, 0]);
    handle.into(this.lever, paints);
    this.lever.position.set(0.55, -0.67, 0.68);
    this.lever.name = 'Handle';
    this.group.add(this.lever);

    for (const x of [-0.55, 0.55]) {
      const arm = new Shapes();
      arm.box('black', [0.018, 0.62, 0.012], [0, 0.31, 0]);
      arm.box('black', [0.035, 0.46, 0.018], [0, 0.4, 0]);
      const wiper = new Group();
      wiper.name = 'Wiper';
      arm.into(wiper, paints);
      wiper.position.set(x, -0.5, 1.2);
      wiper.rotation.z = -1.3;
      this.wipers.push(wiper);
      this.group.add(wiper);
    }
  }

  update(dt: number, drive: CabDrive, raining: boolean) {
    const state = cockpitState(drive);
    this.lever.rotation.x = (state.notch / NOTCHES) * 0.55;
    // Out and back while it rains, then home.
    this.sweep = raining || Math.sin(this.sweep) > 0.02 ? (this.sweep + dt * 3.2) % Math.PI : 0;
    for (const wiper of this.wipers) wiper.rotation.z = -1.3 + Math.sin(this.sweep) * 1.9;

    const [speed, route, lamps] = this.screens as [(typeof this.screens)[0], (typeof this.screens)[0], (typeof this.screens)[0]];
    this.draw(speed, [String(state.speed), 'km/h', `limit ${state.limit}`], (g) => {
      g.fillStyle = state.over ? '#ff6a5c' : '#fff';
      g.font = '800 92px system-ui, sans-serif';
      g.fillText(String(state.speed), 160, 108);
      g.font = '600 24px system-ui, sans-serif';
      g.fillStyle = '#9fb0c4';
      g.fillText('km/h', 160, 138);
      g.fillStyle = '#ffd23e';
      g.fillText(`limit ${state.limit}`, 160, 180);
    });
    this.draw(route, [state.line, state.destination, state.distance, state.eta], (g) => {
      g.fillStyle = '#f7941d';
      g.font = '800 34px system-ui, sans-serif';
      g.fillText(state.line, 160, 40);
      g.fillStyle = '#fff';
      g.font = '700 28px system-ui, sans-serif';
      g.fillText(state.destination, 160, 90, 300);
      g.font = '800 46px system-ui, sans-serif';
      g.fillText(state.distance, 160, 145);
      g.font = '600 24px system-ui, sans-serif';
      g.fillStyle = '#9fb0c4';
      g.fillText(`in ${state.eta}`, 160, 182);
    });
    this.draw(lamps, state.lamps.map((lamp) => `${lamp.text}${lamp.good}`), (g) => {
      g.textAlign = 'left';
      g.font = '700 24px system-ui, sans-serif';
      for (const [i, lamp] of state.lamps.entries()) {
        g.fillStyle = lamp.good ? '#5fe07a' : '#ffb340';
        g.fillRect(18, 16 + i * 36, 16, 16);
        g.fillStyle = '#e8f4ff';
        g.fillText(lamp.text, 46, 32 + i * 36, 260);
      }
    });
  }

  /** Redraws a screen only when what it says has changed. */
  private draw(screen: TrainCab['screens'][number], says: string[], paint: (g: CanvasRenderingContext2D) => void) {
    const key = says.join('|');
    if (key === screen.shown) return;
    screen.shown = key;
    const g = screen.pen;
    g.fillStyle = '#070b12';
    g.fillRect(0, 0, g.canvas.width, 200);
    g.textAlign = 'center';
    g.save();
    g.translate((g.canvas.width - 320) / 2, 0);
    paint(g);
    g.restore();
    screen.texture.needsUpdate = true;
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
