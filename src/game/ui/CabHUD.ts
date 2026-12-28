/** The driving desk: speed, limit, handle, signal, the next stop and the controls. */
import { NOTCHES, type CabDrive } from '../transport/CabDrive';

const kmh = (speed: number) => Math.round(speed * 3.6);
const clock = (seconds: number) => `${seconds < 0 ? '-' : ''}${Math.floor(Math.abs(seconds) / 60)}:${String(Math.floor(Math.abs(seconds) % 60)).padStart(2, '0')}`;

type Part = Node | string;

/** An element whose string children are always text, never markup. */
function el(tag: string, style: string, ...parts: Part[]) {
  const node = document.createElement(tag);
  if (style) node.style.cssText = style;
  node.append(...parts);
  return node;
}

/** The desk's buttons on a touch screen, and the key each stands for. */
const BUTTONS: readonly [label: string, code: string][] = [
  ['Power', 'KeyW'], ['Brake', 'KeyS'], ['Doors', 'KeyF'], ['Stop', 'Space'], ['Signal OK', 'KeyQ'], ['Pantograph', 'KeyR'], ['View', 'KeyC'], ['Leave', 'KeyE'],
];

export class CabHUD {
  private root: HTMLDivElement | null = null;
  private readonly dials = document.createElement('div');
  private shown = '';

  /** `press` works the desk from buttons; without it the panel lists the keys. */
  constructor(private readonly press: ((code: string) => void) | null = null) {}

  /** Made with the panel and kept, so that a finger never loses the button under it. */
  private buttons(press: (code: string) => void) {
    return el('div', 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px;pointer-events:auto', ...BUTTONS.map(([label, code]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.desk = code;
      button.textContent = label;
      button.style.cssText = `min-height:48px;padding:0 2px;border:0;border-radius:12px;font:700 12px/1.2 system-ui,sans-serif;touch-action:manipulation;color:#fff;background:${code === 'Space' ? '#b3261e' : '#ffffff2e'}`;
      button.addEventListener('click', () => press(code));
      return button;
    }));
  }

  update(drive: CabDrive | null) {
    if (!drive) {
      this.root?.remove();
      this.root = null;
      this.shown = '';
      return;
    }
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'w-cab';
      this.root.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:30;background:#16323aee;color:#fff;'
        + 'border-radius:14px;padding:10px 16px;font:600 13px/1.5 system-ui,sans-serif;text-align:center;pointer-events:none;width:min(92vw,620px);'
        + `box-sizing:border-box;bottom:${this.press ? 'max(12px,env(safe-area-inset-bottom))' : '64px'}`;
      this.root.append(this.dials, ...(this.press ? [this.buttons(this.press)] : []));
      document.body.append(this.root);
    }
    const speed = kmh(drive.train.speed);
    const limit = kmh(drive.limit);
    const signal = drive.signal;
    const handle = drive.emergency ? 'EMERGENCY' : drive.notch > 0 ? `POWER ${drive.notch}/${NOTCHES}` : drive.notch < 0 ? `BRAKE ${-drive.notch}/${NOTCHES}` : 'COAST';
    const ahead = signal === null ? 'clear' : `${Math.round(signal)} m`;
    const stop = `${drive.target.name} · ${Math.round(drive.distance)} m · time ${clock(drive.due - drive.elapsed)} · doors ${drive.doorsOpen ? 'OPEN' : 'shut'}`;
    const warning = drive.warning !== null;
    const electric = Boolean(drive.train.plan?.electric);
    const supply = !electric ? '' : `Line M1 · ${drive.powered ? 'power on' : drive.train.raise ? 'NO POWER' : 'NO POWER, pantograph down'} · pantograph ${drive.train.pantograph === 1 ? 'up' : drive.train.pantograph === 0 ? 'down' : 'moving'} · headlights ${drive.lights ? 'on' : 'off'}`;
    // Rebuild only when something on the desk changes.
    const state = JSON.stringify([speed, limit, handle, drive.aspect, ahead, stop, warning, supply]);
    if (state === this.shown) return;
    this.shown = state;
    this.dials.replaceChildren(
      el('div', 'display:flex;justify-content:space-between;gap:12px;font-size:15px',
        el('span', '', el('b', `font-size:30px;color:${speed > limit ? '#ff6b5e' : '#fff'}`, String(speed)), ` km/h · limit ${limit}`),
        el('span', 'align-self:center', handle),
        el('span', 'align-self:center', el('b', `color:${drive.aspect === 'red' ? '#ff5a4a' : '#5fe07a'}`, '●'), ` ${ahead}`)),
      el('div', '', stop),
      ...(supply ? [el('div', `color:${drive.powered ? '#9fd8ff' : '#ffc53d'}`, supply)] : []),
      ...(warning ? [el('div', 'color:#ffc53d;font-size:16px', this.press ? '⚠ PRESS SIGNAL OK' : '⚠ PRESS Q')] : []),
      ...(this.press ? [] : [el('div', 'opacity:.7;font-weight:500', electric
        ? 'W power · S brake · Space emergency · F doors · R pantograph · H headlights · N horn · Q acknowledge · C view · E leave the seat'
        : 'W power · S brake · Space emergency · T doors · Q acknowledge · C view · G leave at a station')]),
    );
  }
}
