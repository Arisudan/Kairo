/**
 * The layout for touch screens: the world first, everything that is not being used right now in
 * a drawer. The buttons themselves are the page's own, moved in and out, so they keep working as
 * they do on a desktop.
 */
import { ICONS, LOGO } from './icons';
import type { Minimap } from './Minimap';
import { DEFAULT_TOUCH_PREFS, TOUCH_LIMITS, TOUCH_PREFS_KEY, parseTouchPrefs, type TouchPrefs } from './touchInput';

/** A phone held upright: too narrow to play on. Tablets are left alone. */
export const UPRIGHT_PHONE = '(pointer: coarse) and (orientation: portrait) and (max-width: 600px)';

/** The driving desk's buttons, by the key each one stands for. */
const DESK: readonly (readonly [key: string, label: string, icon: string])[] = [
  ['KeyW', 'Power', ICONS.up], ['KeyS', 'Brake', ICONS.brake], ['KeyT', 'Doors', ICONS.doors], ['KeyQ', 'Signal', ICONS.signal], ['KeyR', 'Pantograph', ICONS.pantograph],
  ['KeyC', 'View', ICONS.view], ['KeyG', 'Leave', ICONS.exit], ['Space', 'Stop', ICONS.stop],
];

export type TouchView = {
  /** At a train's driving desk. */
  cab: boolean;
  /** That train draws its power from the wire. */
  electric: boolean;
  /** Standing where a train can be taken over. */
  trainHere: boolean;
  /** On foot or at the wheel, in Adventure Mode. */
  mapped: boolean;
  /** At the wheel of a car. */
  driving: boolean;
  /** Carried by a ferry, a flight or a train. */
  aboard: boolean;
  /** Flying one themselves. */
  piloting: 'heli' | 'plane' | null;
  /** Metres per second. */
  speed: number;
  objective: { title: string; detail: string } | null;
  /** Metres to what the explorer is heading for. */
  distance: number | null;
  /** Breath left, 0 to 1. */
  stamina: number;
  spent: boolean;
  /** There is something at hand to use. */
  usable: boolean;
  /** Something in the township waits to be collected. */
  ready: boolean;
};

export type TouchCommand = 'inventory' | 'camera' | 'eye';

/** The pictures on the page's own touch buttons. */
const FACES: Record<string, string> = {
  run: ICONS.sprint, jump: ICONS.jump, crouch: ICONS.crouch, interact: ICONS.hand,
  brake: ICONS.brakePedal, gas: ICONS.gasPedal, climb: ICONS.up, descend: ICONS.down, handbrake: ICONS.handbrake, left: ICONS.left, right: ICONS.right, horn: ICONS.horn,
};

/** What the drawer takes over, in the order it is listed there. */
const RELOCATED = ['#w-game-hud', '.r-nav', '.r-modes'];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, ...parts: (Node | string)[]) {
  const node = document.createElement(tag);
  if (id) node.id = id;
  node.append(...parts);
  return node;
}

function button(id: string, label: string, ...parts: (Node | string)[]) {
  const node = make('button', id, ...parts);
  node.type = 'button';
  node.className = 'tile';
  node.setAttribute('aria-label', label);
  return node;
}

export class TouchHUD {
  prefs: TouchPrefs;
  private readonly coarse = matchMedia('(pointer: coarse)');
  private readonly menu = button('w-touch-menu', 'Menu');
  private readonly logo = make('div', 'w-logo');
  private readonly top = make('div', 'w-top');
  private readonly chip = make('output', 'w-distance');
  private readonly breath = make('div', 'w-stamina');
  private readonly arrows = make('div', 'w-joy-arrows');
  private readonly desk = make('div', 'w-desk');
  private readonly drawer = make('div', 'w-touch-drawer');
  private readonly slot = make('div', 'w-touch-slot');
  private readonly objective = button('w-objective', 'Current objective');
  private readonly speed = make('div', 'w-speed');
  private readonly kmh = make('output', '');
  private readonly upright = matchMedia(UPRIGHT_PHONE);
  private readonly gate = make('div', 'w-rotate');
  private readonly drive = button('w-drive-train', 'Drive train', 'Drive train');
  private readonly homes = new Map<Element, Comment>();
  private shown = '';
  private mode = '';
  private faced = '';
  private mapLabel: string | null = null;
  private collapsed = false;

  /** `released` is called whenever a held control may have lost its release. */
  constructor(
    private readonly world: HTMLElement,
    private readonly released: () => void,
    press: (key: string) => void,
    private readonly minimap: Minimap,
    command: (name: TouchCommand) => void,
  ) {
    let stored: string | null = null;
    try { stored = localStorage.getItem(TOUCH_PREFS_KEY); } catch { /* Storage may be off. */ }
    this.prefs = parseTouchPrefs(stored);

    this.drawer.className = 'tile';
    this.drawer.hidden = true;
    this.drawer.setAttribute('role', 'dialog');
    this.drawer.setAttribute('aria-label', 'KAIRO menu');
    this.menu.setAttribute('aria-controls', this.drawer.id);
    this.menu.setAttribute('aria-expanded', 'false');
    const close = button('w-touch-close', 'Close menu', '×');
    this.drawer.append(make('header', '', make('b', '', 'KAIRO'), close), this.slot, this.settings());

    const full = button('w-rotate-full', 'Play full screen', 'Play full screen');
    full.addEventListener('click', () => void this.lockLandscape());
    const leave = button('w-rotate-leave', 'Leave the game', 'Leave the game');
    leave.addEventListener('click', () => document.dispatchEvent(new CustomEvent('kairo:open-menu')));
    this.gate.setAttribute('role', 'alertdialog');
    this.gate.setAttribute('aria-label', 'Turn your phone sideways');
    this.gate.append(make('b', '', 'Turn your phone sideways'), make('p', '', 'KAIRO plays in landscape.'), full, leave);

    this.menu.innerHTML = ICONS.menu;
    this.logo.innerHTML = LOGO;
    const round = (id: string, label: string, icon: string, run: () => void) => {
      const node = button(id, label);
      node.innerHTML = icon;
      node.addEventListener('click', run);
      return node;
    };
    this.top.append(
      round('w-top-bag', 'Inventory', ICONS.bag, () => command('inventory')),
      round('w-top-camera', 'Camera distance', ICONS.camera, () => command('camera')),
      round('w-top-gear', 'Settings', ICONS.gear, () => {
        this.open(true);
        this.drawer.querySelector('details')!.open = true;
        this.drawer.querySelector('#w-touch-settings')!.scrollIntoView();
      }),
      round('w-top-eye', 'First or third person', ICONS.eye, () => command('eye')),
    );
    this.breath.innerHTML = `${ICONS.bolt}<i><b></b></i>`;
    this.breath.setAttribute('role', 'meter');
    this.breath.setAttribute('aria-label', 'Stamina');
    this.objective.innerHTML = `${ICONS.target}<span><b></b><em></em></span>${ICONS.chevron}`;
    for (const node of document.querySelectorAll<HTMLButtonElement>('#w-touch button[data-action]')) {
      node.setAttribute('aria-label', node.textContent!.trim());
      node.innerHTML = FACES[node.dataset.action!] ?? '';
    }
    for (const way of ['up', 'down', 'left', 'right']) {
      const arrow = make('s', '');
      arrow.className = way;
      this.arrows.append(arrow);
    }
    document.querySelector('#w-touch .joy')?.prepend(this.arrows);
    this.drive.addEventListener('click', () => press('KeyG'));
    this.desk.setAttribute('role', 'group');
    this.desk.setAttribute('aria-label', 'Driving desk');
    for (const [key, label, icon] of DESK) {
      const control = button('', label);
      control.innerHTML = `${icon}<span>${label}</span>`;
      control.dataset.desk = key;
      control.addEventListener('click', () => press(key));
      this.desk.append(control);
    }

    this.menu.addEventListener('click', () => this.open(Boolean(this.drawer.hidden)));
    close.addEventListener('click', () => this.open(false));
    // Anything chosen takes the player back to the world, except what is picked from here in turn.
    this.slot.addEventListener('click', (event) => {
      const chosen = (event.target as Element).closest('button');
      if (chosen && !chosen.matches('#w-work, #w-char-switch')) this.open(false);
    });
    // A card from the World menu lies over the drawer, and closing it returns there. Any other
    // destination is in the world, so the drawer makes way for it.
    this.world.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('#w-work-menu button')) return;
      setTimeout(() => {
        if (!document.getElementById('w-card')?.classList.contains('on')) this.open(false);
      });
    });
    this.world.addEventListener('pointerdown', (event) => {
      const target = event.target as Element;
      if (target.id === 'world-canvas') this.open(false);
    });
    addEventListener('keydown', (event) => { if (event.key === 'Escape') this.open(false); });
    this.objective.addEventListener('click', () => {
      this.collapsed = !this.collapsed;
      this.objective.classList.toggle('collapsed', this.collapsed);
    });
    addEventListener('orientationchange', () => this.released());
    this.upright.addEventListener('change', () => this.turned());

    this.kmh.setAttribute('aria-label', 'Speed');
    this.speed.innerHTML = '<svg viewBox="0 0 120 66" aria-hidden="true"><path d="M8 62A52 52 0 0 1 112 62"/><path class="fill" pathLength="100" d="M8 62A52 52 0 0 1 112 62"/></svg>';
    this.speed.append(this.kmh, make('span', '', 'km/h'));
    this.world.append(this.menu, this.logo, this.objective, this.top, this.chip, this.breath, this.speed, this.minimap.element, this.drive, this.desk, this.drawer, this.gate);
    this.coarse.addEventListener('change', () => this.arrange());
    this.arrange();
    this.apply();
    this.turned();
  }

  /** True while the phone is upright, when nothing may move. */
  get blocked() {
    return this.upright.matches;
  }

  private turned() {
    document.documentElement.classList.toggle('touch-gate', this.blocked);
    this.released();
    if (this.blocked) this.open(false);
  }

  /** Browsers that allow it only do so in full screen, and some not at all: the gate stays either way. */
  private async lockLandscape() {
    try {
      await document.documentElement.requestFullscreen();
      await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
    } catch { /* Turning the phone by hand still works. */ }
  }

  get active() {
    return this.coarse.matches;
  }

  open(open: boolean) {
    if (open === !this.drawer.hidden) return;
    this.drawer.hidden = !open;
    this.menu.setAttribute('aria-expanded', String(open));
    if (open) this.released();
  }

  update(view: TouchView) {
    const touch = document.getElementById('w-touch');
    // The controls under a thumb change with what is being done, so nothing held may carry over.
    const mode = view.driving ? 'drive' : view.cab ? 'cab' : view.piloting ?? (view.aboard ? 'aboard' : 'foot');
    if (this.active && mode !== this.mode) this.released();
    this.mode = mode;
    touch?.classList.toggle('driving', view.driving);
    touch?.classList.toggle('aboard', view.aboard && !view.piloting);
    touch?.classList.toggle('heli', view.piloting === 'heli');
    touch?.classList.toggle('plane', view.piloting === 'plane');
    document.documentElement.classList.toggle('touch-cab', view.cab);
    document.documentElement.classList.toggle('touch-mapped', view.mapped);
    this.drive.hidden = !view.trainHere;
    this.desk.querySelector<HTMLElement>('[data-desk="KeyR"]')!.hidden = !view.electric;
    if (this.active && (view.mapped || view.cab)) this.minimap.draw();
    const root = document.documentElement.classList;
    root.toggle('touch-driving', view.driving);
    root.toggle('touch-foot', view.mapped && !view.driving && !view.aboard);
    const use = touch?.querySelector<HTMLElement>('button[data-action="interact"]');
    use?.setAttribute('aria-label', view.driving ? 'Exit' : 'Interact');
    use?.classList.toggle('ready', view.usable);
    if (use && mode !== this.faced) use.innerHTML = view.driving ? ICONS.exit : ICONS.hand;
    this.faced = mode;
    this.top.querySelector('#w-top-bag')!.classList.toggle('news', view.ready);
    this.chip.hidden = view.distance === null;
    if (view.distance !== null) this.text(this.chip, `${Math.round(view.distance)} m`);
    this.breath.style.setProperty('--level', String(view.stamina));
    this.breath.classList.toggle('spent', view.spent);
    this.breath.setAttribute('aria-valuenow', String(Math.round(view.stamina * 100)));
    const kmh = Math.round(Math.abs(view.speed) * 3.6);
    this.text(this.kmh, String(kmh));
    this.speed.style.setProperty('--fill', String(Math.min(100, kmh / 1.2)));
    const goal = view.objective;
    const key = goal ? `${goal.title}|${goal.detail}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.objective.hidden = !goal;
    this.objective.querySelector('b')!.textContent = goal?.title ?? '';
    this.objective.querySelector('em')!.textContent = goal?.detail ?? '';
  }

  private text(node: Element, value: string) {
    if (node.textContent !== value) node.textContent = value;
  }

  /** Puts the chrome in the drawer on a touch screen, and back where it was otherwise. */
  private arrange() {
    const touch = this.coarse.matches;
    document.documentElement.classList.toggle('touch-hud', touch);
    if (!touch) this.open(false);
    // The page's own map button wears the icon on a touch screen.
    const map = document.getElementById('w-map-open');
    if (map) {
      this.mapLabel ??= map.innerHTML;
      map.innerHTML = touch ? ICONS.map : this.mapLabel;
      if (touch) map.setAttribute('aria-label', 'Map');
      else map.removeAttribute('aria-label');
    }
    for (const selector of RELOCATED) {
      const node = this.world.querySelector(selector);
      if (!node) continue;
      if (touch && !this.homes.has(node)) {
        const home = document.createComment(selector);
        node.before(home);
        this.homes.set(node, home);
        this.slot.append(node);
      } else if (!touch && this.homes.has(node)) {
        this.homes.get(node)!.replaceWith(node);
        this.homes.delete(node);
      }
    }
  }

  private settings() {
    const box = make('details', 'w-touch-settings', make('summary', '', 'Touch controls'));
    const inputs: (() => void)[] = [];
    const slider = (key: 'size' | 'opacity' | 'look' | 'stick' | 'lift', label: string) => {
      const input = make('input', `w-touch-${key}`);
      input.type = 'range';
      [input.min, input.max] = TOUCH_LIMITS[key].map(String);
      input.step = key === 'lift' ? '2' : '0.05';
      input.addEventListener('input', () => this.change({ [key]: Number(input.value) }));
      inputs.push(() => { input.value = String(this.prefs[key]); });
      box.append(make('label', '', label, input));
    };
    slider('size', 'Button size');
    slider('lift', 'Raise controls');
    slider('opacity', 'Opacity');
    slider('look', 'Look speed');
    slider('stick', 'Stick sensitivity');
    const hold = make('input', 'w-touch-hold');
    hold.type = 'checkbox';
    hold.addEventListener('change', () => this.change({ sprintHold: hold.checked }));
    inputs.push(() => { hold.checked = this.prefs.sprintHold; });
    box.append(make('label', '', 'Sprint only while held', hold));
    const invert = make('input', 'w-touch-invert');
    invert.type = 'checkbox';
    invert.addEventListener('change', () => this.change({ invertY: invert.checked }));
    inputs.push(() => { invert.checked = this.prefs.invertY; });
    const reset = make('button', 'w-touch-reset', 'Reset');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      this.change(DEFAULT_TOUCH_PREFS);
      inputs.forEach((show) => show());
    });
    box.append(make('label', '', 'Invert look up/down', invert), reset);
    inputs.forEach((show) => show());
    return box;
  }

  private change(change: Partial<TouchPrefs>) {
    this.prefs = { ...this.prefs, ...change };
    this.apply();
    try { localStorage.setItem(TOUCH_PREFS_KEY, JSON.stringify(this.prefs)); } catch { /* Kept for this visit only. */ }
  }

  private apply() {
    this.world.style.setProperty('--touch-size', String(this.prefs.size));
    this.world.style.setProperty('--touch-opacity', String(this.prefs.opacity));
    this.world.style.setProperty('--touch-lift', `${this.prefs.lift}px`);
  }
}
