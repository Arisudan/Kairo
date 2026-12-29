/**
 * What the player sees of a craft: a card with its name, state and what can be done with it, and
 * while flying a strip with speed, height, heading and power. Nothing floats over a craft itself.
 */
import type { CraftSpec } from '../../data/airportFleet.ts';
import type { Action, CraftState, Choice as CraftChoice } from '../vehicles/Fleet.ts';

const KIND: Record<CraftSpec['category'], string> = { commercial: 'Airliner', fighter: 'Fast jet', helicopter: 'Helicopter' };
const STATE: Record<CraftState, string> = { parked: 'Parked', occupied: 'You are aboard', moving: 'Moving', airborne: 'Airborne' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...parts: (Node | string)[]) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...parts);
  return node;
}

export type Flying = { name: string; speed: number; height: number; heading: number; power: number; rise: number; view: string; keys: string; note: string; helicopter: boolean };

type Choice<A> = Omit<CraftChoice, 'action'> & { action: A };
type Card = { id: string; over: string; name: string; note: string; facts: [string, string][] };

export class VehiclePanel<A extends string = Action> {
  private readonly card = el('section', 'v-card');
  private readonly strip = el('div', 'v-strip');
  private shown = '';
  private flown = '';
  private choices: Choice<A>[] = [];
  private at = 0;
  open = false;
  private readonly chosen: (action: A) => void;

  constructor(chosen: (action: A) => void, id = 'w-vehicle', label = 'Vehicle') {
    this.chosen = chosen;
    this.card.id = id;
    this.card.className = 'v-card';
    this.card.hidden = this.strip.hidden = true;
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-label', label);
    this.strip.id = 'w-flight';
    document.body.append(this.card, this.strip);
  }

  showCraft(spec: CraftSpec, state: CraftState, choices: Choice<A>[]) {
    this.show({
      id: spec.id, over: `${KIND[spec.category]} · ${spec.stand}`, name: spec.name, note: spec.note,
      facts: [['State', STATE[state]], [spec.category === 'helicopter' ? 'Rotor' : 'Wingspan', `${spec.span} m`], ['Seats', String(spec.seats)]],
    }, choices);
  }

  show(card: Card, choices: Choice<A>[]) {
    const key = JSON.stringify([card.id, card.facts, choices]);
    this.open = true;
    this.card.hidden = false;
    this.choices = choices;
    if (key === this.shown) return;
    if (!this.shown.startsWith(`["${card.id}"`)) this.at = Math.max(0, choices.findIndex((c) => !c.blocked));
    this.shown = key;
    this.at = Math.min(this.at, Math.max(0, choices.length - 1));
    const list = el('div', 'v-choices');
    choices.forEach((c, i) => {
      const button = el('button', i === this.at ? 'on' : '', el('kbd', '', String(i + 1)), el('span', '', c.label, ...(c.blocked ? [el('small', '', c.blocked)] : [])));
      button.type = 'button';
      button.setAttribute('aria-disabled', String(!!c.blocked));
      button.addEventListener('click', () => this.chosen(c.action));
      list.append(button);
    });
    const close = el('button', 'v-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.close());
    this.card.replaceChildren(
      el('header', '', el('p', '', card.over), el('h2', '', card.name), close),
      el('p', 'v-note', card.note),
      el('dl', '', ...card.facts.map(([a, b]) => el('div', '', el('dt', '', a), el('dd', '', b)))),
      list,
    );
  }

  close() {
    this.open = false;
    this.card.hidden = true;
    this.shown = '';
  }

  /** The card's own keys. True when it used the one pressed. */
  key(code: string): boolean {
    if (!this.open) return false;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (digit) {
      const choice = this.choices[Number(digit[1]) - 1];
      if (choice) this.chosen(choice.action);
      return true;
    }
    if (code === 'ArrowUp' || code === 'ArrowDown') {
      this.at = (this.at + (code === 'ArrowDown' ? 1 : -1) + this.choices.length) % Math.max(1, this.choices.length);
      this.card.querySelectorAll('.v-choices button').forEach((b, i) => b.classList.toggle('on', i === this.at));
      return true;
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      const choice = this.choices[this.at];
      if (choice) this.chosen(choice.action);
      return true;
    }
    if (code === 'Escape' || code === 'KeyE') {
      this.close();
      return true;
    }
    return false;
  }

  fly(f: Flying | null) {
    this.strip.hidden = !f;
    // From inside, the deck's own screens carry the numbers; only the words stay over them.
    this.strip.classList.toggle('v-inside', f?.view === 'pilot' || f?.view === 'cockpit');
    if (!f) {
      this.flown = '';
      return;
    }
    const cells: [string, string][] = [
      ['Speed', `${Math.round(f.speed * 1.944)} kt`], ['Height', `${Math.round(f.height)} m`], ['Heading', `${String(Math.round(f.heading) % 360).padStart(3, '0')}°`],
      [f.helicopter ? 'Rotor' : 'Power', `${Math.round(f.power * 100)}%`], ['Climb', `${f.rise >= 0 ? '+' : '−'}${Math.abs(f.rise).toFixed(0)} m/s`],
    ];
    const key = JSON.stringify([f.name, cells, f.view, f.keys, f.note]);
    if (key === this.flown) return;
    this.flown = key;
    this.strip.replaceChildren(
      el('div', 'v-cells', ...cells.map(([a, b]) => el('span', '', el('small', '', a), el('b', '', b)))),
      ...(f.note ? [el('p', 'v-say', f.note)] : []),
      el('p', 'v-keys', `${f.keys} · C view (${f.view}) · E options`),
    );
  }
}

/** Fades the picture to black, does something, and brings it back. */
export function fade(then: () => void) {
  let veil = document.getElementById('w-veil');
  if (!veil) {
    veil = el('div');
    veil.id = 'w-veil';
    document.body.append(veil);
  }
  veil.classList.add('on');
  setTimeout(() => {
    then();
    setTimeout(() => veil.classList.remove('on'), 160);
  }, 420);
}
