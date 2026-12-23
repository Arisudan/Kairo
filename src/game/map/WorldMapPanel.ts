import { WATER_AREAS, type AABB2D } from '../navigation/NavigationManager';
import {
  describeRoute, filterPlaces, islandNameAt, project,
  type MapPlace, type Route, type XZ,
} from './mapModel';

const SVG = 'http://www.w3.org/2000/svg';

export type WorldMapHost = {
  bounds(): AABB2D;
  obstacles(): AABB2D[];
  places(): MapPlace[];
  player(): XZ;
  route(place: MapPlace): Route;
  /** True when choosing a destination walks the explorer there (Town View, on foot). */
  canAutoWalk(): boolean;
  choose(place: MapPlace): void;
  onOpen(): void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function shape(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

export class WorldMapPanel {
  private root = el('div', 'world-map');
  private svg = shape('svg', { class: 'wm-svg', role: 'img', 'aria-label': 'Schematic map of KAIRO' }) as SVGSVGElement;
  private search = el('input', 'wm-search');
  private list = el('ul', 'wm-list');
  private context = el('p', 'wm-context');
  private title = el('b', '', 'Choose a place');
  private status = el('p', 'wm-status', 'Search or pick a place on the map.');
  private go = el('button', 'wm-go', 'Set destination');
  private close = el('button', 'wm-close', '×');
  private selected: MapPlace | null = null;
  private view = { x: 0, y: 0, w: 1, h: 1 };
  private returnFocus: HTMLElement | null = null;
  private host: WorldMapHost;

  constructor(host: WorldMapHost, parent: HTMLElement) {
    this.host = host;
    this.root.id = 'world-map';
    this.root.hidden = true;
    const sheet = el('div', 'wm-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'World map');

    const head = el('div', 'wm-head');
    const heading = el('div');
    heading.append(el('h2', '', 'World Map'), this.context);
    this.close.type = 'button';
    this.close.setAttribute('aria-label', 'Close map');
    head.append(heading, this.close);

    const stage = el('div', 'wm-stage');
    const tools = el('div', 'wm-tools');
    const tool = (label: string, text: string, action: () => void) => {
      const btn = el('button', '', text);
      btn.type = 'button';
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', action);
      tools.append(btn);
    };
    tool('Zoom map in', '+', () => this.zoom(1 / 1.4));
    tool('Zoom map out', '−', () => this.zoom(1.4));
    tool('Fit whole world', 'Fit', () => this.fit());
    stage.append(this.svg, tools);

    const side = el('div', 'wm-side');
    this.search.type = 'search';
    this.search.placeholder = 'Search places or districts';
    this.search.setAttribute('aria-label', 'Search places or districts');
    const detail = el('div', 'wm-detail');
    detail.setAttribute('aria-live', 'polite');
    this.go.type = 'button';
    this.go.hidden = true;
    detail.append(this.title, this.status, this.go);
    side.append(this.search, this.list, detail);

    sheet.append(head, stage, side);
    this.root.append(sheet);
    parent.append(this.root);

    this.close.addEventListener('click', () => this.hide());
    this.search.addEventListener('input', () => this.renderList());
    this.go.addEventListener('click', () => {
      if (!this.selected) return;
      this.host.choose(this.selected);
      this.hide();
    });
    this.root.addEventListener('keydown', (e) => this.onKey(e));
    this.bindDrag();
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show() {
    if (this.isOpen) return;
    this.host.onOpen();
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.root.hidden = false;
    this.search.value = '';
    this.fit();
    this.renderList();
    if (this.selected) this.select(this.selected.id);
    else this.draw();
    const pos = this.host.player();
    this.context.textContent = `You are on: ${islandNameAt(pos.x)}`;
    // The close button, not the search box: focusing a text field opens the keyboard on phones.
    this.close.focus({ preventScroll: true });
  }

  hide() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.returnFocus?.focus?.({ preventScroll: true });
  }

  toggle() {
    if (this.isOpen) this.hide();
    else this.show();
  }

  private onKey(e: KeyboardEvent) {
    const typing = e.target === this.search;
    if (e.code === 'Escape' || (e.code === 'KeyM' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) this.hide();
      return;
    }
    if (e.code === 'Tab') {
      const items = [...this.root.querySelectorAll<HTMLElement>('button, input')].filter((n) => !n.hidden);
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    }
    // Nothing typed or pressed inside the map reaches the game.
    e.stopPropagation();
  }

  private select(id: string) {
    const place = this.host.places().find((p) => p.id === id);
    if (!place) return;
    this.selected = place;
    const route = this.host.route(place);
    this.title.textContent = place.title;
    this.status.textContent = `${place.district} · ${describeRoute(route)}`;
    this.status.dataset.state = route.state;
    this.go.hidden = route.state !== 'ok';
    this.go.textContent = this.host.canAutoWalk() ? 'Walk there' : 'Guide me there';
    this.list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    this.draw(route);
  }

  private renderList() {
    const matches = filterPlaces(this.host.places(), this.search.value);
    this.list.replaceChildren(...matches.map((place) => {
      const item = el('li');
      const btn = el('button');
      btn.type = 'button';
      btn.dataset.id = place.id;
      btn.dataset.status = place.status;
      btn.setAttribute('aria-pressed', String(this.selected?.id === place.id));
      btn.append(el('b', '', place.title), el('span', '', `${place.district} · ${place.status === 'planned' ? 'Planned' : 'Open'}`));
      btn.addEventListener('click', () => this.select(place.id));
      item.append(btn);
      return item;
    }));
    if (!matches.length) this.list.append(el('li', 'wm-empty', 'No places match.'));
  }

  private draw(route?: Route) {
    const bounds = this.host.bounds();
    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxZ - bounds.minZ;
    const rect = (area: AABB2D, className: string) => {
      const x0 = Math.max(area.minX, bounds.minX);
      const x1 = Math.min(area.maxX, bounds.maxX);
      const z0 = Math.max(area.minZ, bounds.minZ);
      const z1 = Math.min(area.maxZ, bounds.maxZ);
      const p = project({ x: x0, z: z0 }, bounds);
      return shape('rect', { class: className, x: p.x, y: p.y, width: Math.max(0, x1 - x0), height: Math.max(0, z1 - z0) });
    };

    const nodes: SVGElement[] = [shape('rect', { class: 'wm-land', x: 0, y: 0, width, height })];
    for (const area of WATER_AREAS) nodes.push(rect(area, 'wm-water'));
    for (const block of this.host.obstacles()) nodes.push(rect(block, 'wm-block'));

    const player = project(this.host.player(), bounds);
    if (route?.state === 'ok') {
      const points = [this.host.player(), ...route.waypoints].map((w) => {
        const p = project(w, bounds);
        return `${p.x},${p.y}`;
      });
      nodes.push(shape('polyline', { class: 'wm-route', points: points.join(' ') }));
    }
    for (const place of this.host.places()) {
      if (!place.located) continue;
      const p = project(place, bounds);
      const dot = shape('circle', {
        class: `wm-pin ${place.status}${place.id === this.selected?.id ? ' selected' : ''}`,
        cx: p.x, cy: p.y, r: place.id === this.selected?.id ? 0.55 : 0.4, 'data-id': place.id,
      });
      const tip = shape('title', {});
      tip.textContent = place.title;
      dot.append(tip);
      nodes.push(dot);
    }
    nodes.push(shape('circle', { class: 'wm-player', cx: player.x, cy: player.y, r: 0.5 }));
    this.svg.replaceChildren(...nodes);
  }

  private fit() {
    const b = this.host.bounds();
    this.view = { x: -1, y: -1, w: b.maxX - b.minX + 2, h: b.maxZ - b.minZ + 2 };
    this.applyView();
  }

  private zoom(factor: number) {
    const b = this.host.bounds();
    const full = b.maxX - b.minX + 2;
    const w = Math.min(full, Math.max(8, this.view.w * factor));
    const h = this.view.h * (w / this.view.w);
    this.view = { x: this.view.x + (this.view.w - w) / 2, y: this.view.y + (this.view.h - h) / 2, w, h };
    this.applyView();
  }

  private applyView() {
    const { x, y, w, h } = this.view;
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  }

  private bindDrag() {
    let last: { x: number; y: number } | null = null;
    let travelled = 0;
    let pressed: string | undefined;
    this.svg.addEventListener('pointerdown', (e) => {
      last = { x: e.clientX, y: e.clientY };
      travelled = 0;
      pressed = (e.target as SVGElement).dataset?.id;
      this.svg.setPointerCapture(e.pointerId);
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (!last) return;
      const scale = this.svg.getScreenCTM()?.a || 1;
      const b = this.host.bounds();
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      travelled += Math.hypot(dx, dy);
      this.view.x = Math.min(b.maxX - b.minX - this.view.w / 2, Math.max(-this.view.w / 2, this.view.x - dx / scale));
      this.view.y = Math.min(b.maxZ - b.minZ - this.view.h / 2, Math.max(-this.view.h / 2, this.view.y - dy / scale));
      last = { x: e.clientX, y: e.clientY };
      this.applyView();
    });
    const end = () => { last = null; };
    this.svg.addEventListener('pointerup', () => {
      if (last && travelled < 6 && pressed) this.select(pressed);
      end();
    });
    this.svg.addEventListener('pointercancel', end);
    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });
  }
}
