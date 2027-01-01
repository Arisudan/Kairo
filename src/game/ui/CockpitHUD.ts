/** The driver's desk of a touch screen: the cab around the view, the two levers, the instruments and the buttons. */
import '../../styles/cockpit.css';
import { NOTCHES, type CabDrive } from '../transport/CabDrive';
import { cockpitState, leverNotch, type Lamp } from './cockpit';
import { ICONS, LOGO } from './icons';

/** `code` is the desk key each control stands for. */
const DESK: readonly [label: string, code: string, icon: string][] = [
  ['Power', 'KeyP', ICONS.power], ['Brake', 'KeyS', ICONS.brake], ['Doors', 'KeyF', ICONS.doors], ['Signal', 'KeyQ', ICONS.signal],
  ['Pantograph', 'KeyR', ICONS.pantograph], ['View', 'KeyC', ICONS.view], ['Stop', 'Space', ICONS.stop],
];
const LAMP_ICONS: Record<Lamp['id'], string> = { power: ICONS.bolt, pantograph: ICONS.pantograph, headlights: ICONS.headlight, doors: ICONS.doors, signal: ICONS.signal };

/** The shell of the cab with the windscreen cut out of it, and the two wipers. Drawn, so it fits any screen. */
const FRAME = `<svg viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">
<path fill-rule="evenodd" fill="#4a505c" d="M0 0H1672V941H0ZM145 610V300C160 165 275 92 430 88C640 68 1030 68 1245 88C1400 95 1530 170 1542 300V610Z"/>
<path fill="none" stroke="#1b2029" stroke-width="12" d="M145 610V300C160 165 275 92 430 88C640 68 1030 68 1245 88C1400 95 1530 170 1542 300V610"/>
<path fill="#272d38" d="M0 640C300 590 1370 590 1672 640V941H0Z"/>
<path fill="#1a1f28" d="M330 625H1340L1420 941H250Z"/>
<path stroke="#10131a" stroke-width="14" stroke-linecap="round" d="M455 612L728 212M1330 612L1064 192"/>
<path stroke="#10131a" stroke-width="6" d="M490 612L640 340M1295 612L1150 330"/>
</svg>`;

function make(tag: string, className: string, html = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}

export type CockpitHooks = {
  press: (code: string) => void;
  /** The levers, as a handle position from full brake to full power. */
  handle: (notch: number) => void;
  command: (name: 'menu' | 'inventory' | 'map' | 'radio') => void;
};

export class CockpitHUD {
  private root: HTMLElement | null = null;
  private parts: Record<string, HTMLElement> = {};
  private readonly lamps = new Map<string, HTMLElement>();
  private shown = '';
  /** A lever under a finger, and the pointer that holds it. */
  private held: { side: 1 | -1; pointer: number } | null = null;

  constructor(private readonly hooks: CockpitHooks) {}

  /** A lever that lost its release must not go on pulling: traction is taken off, braking is left on. */
  release() {
    if (this.held?.side === 1) this.hooks.handle(0);
    this.held = null;
  }

  private control(className: string, label: string, html: string, run: () => void) {
    const button = make('button', className, html) as HTMLButtonElement;
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', run);
    return button;
  }

  private lever(side: 1 | -1) {
    const name = side === 1 ? 'Power' : 'Brake';
    const box = make('div', `ck-lever ck-${name.toLowerCase()}`);
    const step = this.control('ck-step', `${name} one step`, side === 1 ? ICONS.up : ICONS.down, () => this.hooks.press(side === 1 ? 'KeyW' : 'KeyS'));
    step.dataset.desk = side === 1 ? 'KeyW' : 'KeyS';
    const track = make('div', 'ck-track', '<i></i><b></b>');
    track.setAttribute('role', 'slider');
    track.setAttribute('aria-label', `${name} lever`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(NOTCHES));
    // Power is pushed up, brake is pulled down, as far as the finger goes.
    const set = (y: number) => {
      const r = track.getBoundingClientRect();
      const travel = side === 1 ? (r.bottom - y) / r.height : (y - r.top) / r.height;
      this.hooks.handle(side * leverNotch(travel));
    };
    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.held = { side, pointer: e.pointerId };
      track.setPointerCapture(e.pointerId);
      set(e.clientY);
    });
    track.addEventListener('pointermove', (e) => { if (this.held?.pointer === e.pointerId) set(e.clientY); });
    track.addEventListener('pointerup', (e) => { if (this.held?.pointer === e.pointerId) this.held = null; });
    track.addEventListener('pointercancel', () => this.release());
    box.append(step, track, make('span', '', name));
    this.parts[name.toLowerCase()] = track;
    return box;
  }

  private build() {
    const root = make('div', '');
    root.id = 'w-cab';
    const frame = make('div', 'ck-frame', FRAME);
    const rail = make('div', 'ck-rail');
    rail.append(
      this.control('', 'Inventory', ICONS.bag, () => this.hooks.command('inventory')),
      this.control('', 'Map', ICONS.map, () => this.hooks.command('map')),
      this.control('', 'Radio', ICONS.radio, () => this.hooks.command('radio')),
    );
    const banner = this.control('ck-banner', 'Objective', `${ICONS.target}<span><b></b><em></em></span>`, () => banner.classList.toggle('collapsed'));
    const panel = make('div', 'ck-panel');
    const route = make('div', 'ck-route', `<b><i></i><span></span></b><p>${ICONS.pin}<span></span></p><small></small>`);
    const gauge = make('div', 'ck-gauge', '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22 82A42 42 0 1 1 78 82"/><path class="fill" pathLength="100" d="M22 82A42 42 0 1 1 78 82"/></svg><output></output><span>km/h</span><em></em>');
    const list = make('div', 'ck-lamps');
    for (const id of ['power', 'pantograph', 'headlights', 'doors', 'signal'] as const) {
      const lamp = this.control('', id, `${LAMP_ICONS[id]}<span></span>`, () => { if (id === 'headlights') this.hooks.press('KeyH'); });
      if (id === 'headlights') lamp.dataset.desk = 'KeyH';
      this.lamps.set(id, lamp);
      list.append(lamp);
    }
    panel.append(route, gauge, list);
    const desk = make('div', 'ck-desk');
    for (const [label, code, icon] of DESK) {
      const button = this.control(`ck-${label.toLowerCase()}`, label, `${icon}<span>${label}</span>`, () => this.hooks.press(code));
      button.dataset.desk = code;
      desk.append(button);
      this.parts[`key${label}`] = button;
    }
    const exit = this.control('ck-exit', 'Leave the seat', ICONS.exit, () => this.hooks.press('KeyE'));
    exit.dataset.desk = 'KeyE';
    const camera = this.control('ck-camera', 'Outside view', ICONS.video, () => this.hooks.press('KeyC'));
    root.append(
      frame,
      this.control('ck-menu', 'Menu', ICONS.menu, () => this.hooks.command('menu')),
      make('div', 'ck-logo', LOGO),
      banner,
      camera,
      rail,
      make('div', 'ck-driver', `${ICONS.train}<span>Driver</span>`),
      exit,
      this.lever(1),
      panel,
      desk,
      this.lever(-1),
    );
    const text = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    Object.assign(this.parts, {
      frame, gauge, banner, camera,
      title: text('.ck-banner b'), objective: text('.ck-banner em'),
      line: text('.ck-route b span'), destination: text('.ck-route p span'), eta: text('.ck-route small'),
      speed: text('.ck-gauge output'), limit: text('.ck-gauge em'),
    });
    document.getElementById('world')!.append(root);
    return root;
  }

  update(drive: CabDrive | null, outside = false) {
    document.documentElement.classList.toggle('cockpit-on', Boolean(drive));
    if (!drive) {
      this.root?.remove();
      this.root = null;
      this.held = null;
      this.shown = '';
      return;
    }
    this.root ??= this.build();
    const state = cockpitState(drive);
    const key = JSON.stringify([state, outside]);
    if (key === this.shown) return;
    this.shown = key;
    const p = this.parts;
    p.frame!.hidden = outside;
    p.title!.textContent = `Metro ${state.line} Operation`;
    p.objective!.textContent = state.objective;
    p.line!.textContent = `Line ${state.line}`;
    p.destination!.textContent = state.destination;
    p.eta!.textContent = `${state.distance} · ETA ${state.eta}`;
    p.speed!.textContent = String(state.speed);
    p.limit!.textContent = `Limit ${state.limit}`;
    p.gauge!.classList.toggle('over', state.over);
    p.gauge!.style.setProperty('--fill', String(Math.min(100, (state.speed / Math.max(1, state.limit * 1.25)) * 100)));
    for (const [id, lamp] of this.lamps) {
      const now = state.lamps.find((l) => l.id === id);
      lamp.hidden = !now;
      if (!now) continue;
      lamp.querySelector('span')!.textContent = now.text;
      lamp.classList.toggle('bad', !now.good);
    }
    for (const [name, level] of [['power', Math.max(0, state.notch)], ['brake', Math.max(0, -state.notch)]] as const) {
      p[name]!.style.setProperty('--at', String(level / NOTCHES));
      p[name]!.setAttribute('aria-valuenow', String(level));
    }
    p.keyPower!.classList.toggle('live', drive.main);
    p.keySignal!.classList.toggle('alert', drive.warning !== null);
    p.keyStop!.classList.toggle('live', state.emergency);
    p.keyPantograph!.hidden = !drive.train.plan.electric;
  }
}
