/** A small north-up picture of what is around the explorer; tapping it opens the World Map. */
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
type Point = { x: number; z: number };
export type MinimapSources = {
  obstacles: () => readonly Box[];
  places: () => readonly Point[];
  player: () => Point & { yaw: number };
  /** Where the explorer is heading. */
  target?: () => Point | null;
  /** The line being driven, as points on the ground. */
  route?: () => readonly (readonly (number | undefined)[])[] | null;
};

/** Metres from the explorer to the rim. */
const REACH = 60;
const SIZE = 192;

export class Minimap {
  readonly element = document.createElement('button');
  /** Shared with a car's dashboard screen. */
  readonly canvas = document.createElement('canvas');
  private drawn = '';
  /** Set when the picture is redrawn; `takeChanged` reads and clears it. */
  private changed = false;

  constructor(private readonly sources: MinimapSources, open: () => void) {
    this.element.id = 'w-minimap';
    this.element.type = 'button';
    this.element.setAttribute('aria-label', 'Open the World Map');
    this.canvas.width = this.canvas.height = SIZE;
    this.element.append(this.canvas);
    this.element.addEventListener('click', open);
  }

  /** True once since the last call when the picture was redrawn. */
  takeChanged(): boolean {
    const c = this.changed;
    this.changed = false;
    return c;
  }

  /** Redrawn only once the explorer has moved or turned enough to show. */
  draw(): boolean {
    const at = this.sources.player();
    const target = this.sources.target?.() ?? null;
    const state = `${Math.round(at.x)},${Math.round(at.z)},${Math.round(at.yaw * 10)},${target?.x},${target?.z}`;
    if (state === this.drawn) return false;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return false;
    this.drawn = state;
    this.changed = true;
    const scale = SIZE / 2 / REACH;
    const px = (x: number) => SIZE / 2 + (x - at.x) * scale;
    const pz = (z: number) => SIZE / 2 + (z - at.z) * scale;
    ctx.fillStyle = '#1d2736';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#8b98a8';
    for (const b of this.sources.obstacles()) {
      if (b.maxX < at.x - REACH || b.minX > at.x + REACH || b.maxZ < at.z - REACH || b.minZ > at.z + REACH) continue;
      ctx.fillRect(px(b.minX), pz(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
    }
    ctx.fillStyle = '#ff8a3d';
    for (const place of this.sources.places()) {
      ctx.beginPath();
      ctx.arc(px(place.x), pz(place.z), 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const route = this.sources.route?.() ?? null;
    if (route) {
      ctx.strokeStyle = '#ffb52e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      route.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x!), pz(z!)));
      ctx.stroke();
    }
    if (target) {
      // Held on the rim when it is farther off than the map reaches.
      const away = Math.hypot(target.x - at.x, target.z - at.z);
      const k = away > REACH * 0.86 ? (REACH * 0.86) / away : 1;
      ctx.fillStyle = '#ffd23d';
      ctx.strokeStyle = '#1b2029';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px(at.x + (target.x - at.x) * k), pz(at.z + (target.z - at.z) * k), 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2);
    // Yaw 0 faces +z, which is down the map.
    ctx.rotate(-at.yaw);
    ctx.scale(1.4, 1.4);
    ctx.fillStyle = '#f7941d';
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(8, -8);
    ctx.lineTo(-8, -8);
    ctx.fill();
    ctx.restore();
    return true;
  }
}
