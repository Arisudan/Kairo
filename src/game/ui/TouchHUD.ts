/**
 * The layout for touch screens: the world first, everything that is not being used right now in
 * a drawer. The buttons themselves are the page's own, moved in and out, so they keep working as
 * they do on a desktop.
 */
import type { Minimap } from './Minimap';
import { DEFAULT_TOUCH_PREFS, TOUCH_LIMITS, TOUCH_PREFS_KEY, parseTouchPrefs, type TouchPrefs } from './touchInput';

/** A phone held upright: too narrow to play on. Tablets are left alone. */
export const UPRIGHT_PHONE = '(pointer: coarse) and (orientation: portrait) and (max-width: 600px)';

/** The driving desk's buttons, by the key each one stands for. */
const DESK = [
  ['KeyW', 'Power'], ['KeyS', 'Brake'], ['KeyT', 'Doors'], ['KeyQ', 'Signal'], ['KeyR', 'Pantograph'],
  ['KeyC', 'View'], ['KeyG', 'Leave'], ['Space', 'Stop'],
] as const;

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
  /** Metres per second. */
  speed: number;
  objective: { title: string; progress: number; target: number } | null;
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
  private readonly menu = button('w-touch-menu', 'Menu', '☰ KAIRO');
  private readonly drawer = make('div', 'w-touch-drawer');
  private readonly slot = make('div', 'w-touch-slot');
  private readonly objective = button('w-objective', 'Current objective');
  private readonly speed = make('output', 'w-speed');
  private readonly upright = matchMedia(UPRIGHT_PHONE);
  private readonly gate = make('div', 'w-rotate');
  private readonly desk = make('div', 'w-desk');
  private readonly drive = button('w-drive-train', 'Drive train', 'Drive train');
  private readonly homes = new Map<Element, Comment>();
  private shown = '';
  private collapsed = false;

  /** `released` is called whenever a held control may have lost its release. */
  constructor(
    private readonly world: HTMLElement,
    private readonly released: () => void,
    press: (key: string) => void,
    private readonly minimap: Minimap,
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

    for (const [key, label] of DESK) {
      const control = button('', label, label);
      control.dataset.desk = key;
      control.addEventListener('click', () => press(key));
      this.desk.append(control);
    }
    this.drive.addEventListener('click', () => press('KeyG'));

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

    this.speed.setAttribute('aria-label', 'Speed');
    this.world.append(this.menu, this.objective, this.speed, this.minimap.element, this.drive, this.desk, this.drawer, this.gate);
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
    touch?.classList.toggle('driving', view.driving);
    touch?.classList.toggle('aboard', view.aboard);
    document.documentElement.classList.toggle('touch-cab', view.cab);
    document.documentElement.classList.toggle('touch-mapped', view.mapped);
    this.drive.hidden = !view.trainHere;
    this.desk.querySelector<HTMLElement>('[data-desk="KeyR"]')!.hidden = !view.electric;
    if (this.active && view.mapped) this.minimap.draw();
    document.documentElement.classList.toggle('touch-driving', view.driving);
    const use = touch?.querySelector('button[data-action="interact"]');
    const label = view.driving ? 'Exit' : 'Interact';
    if (use && use.textContent !== label) use.textContent = label;
    const kmh = `${Math.round(Math.abs(view.speed) * 3.6)} km/h`;
    if (this.speed.textContent !== kmh) this.speed.textContent = kmh;
    const goal = view.objective;
    const text = goal ? `${goal.title} · ${goal.progress}/${goal.target}` : '';
    if (text === this.shown) return;
    this.shown = text;
    this.objective.hidden = !goal;
    this.objective.textContent = text;
  }

  /** Puts the chrome in the drawer on a touch screen, and back where it was otherwise. */
  private arrange() {
    const touch = this.coarse.matches;
    document.documentElement.classList.toggle('touch-hud', touch);
    if (!touch) this.open(false);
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
    const slider = (key: 'size' | 'opacity' | 'look', label: string) => {
      const input = make('input', `w-touch-${key}`);
      input.type = 'range';
      [input.min, input.max] = TOUCH_LIMITS[key].map(String);
      input.step = '0.05';
      input.addEventListener('input', () => this.change({ [key]: Number(input.value) }));
      inputs.push(() => { input.value = String(this.prefs[key]); });
      box.append(make('label', '', label, input));
    };
    slider('size', 'Size');
    slider('opacity', 'Opacity');
    slider('look', 'Look speed');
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
  }
}
