/** A small north-up picture of what is around the explorer; tapping it opens the World Map. */
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
type Point = { x: number; z: number };
export type MinimapSources = {
  obstacles: () => readonly Box[];
  places: () => readonly Point[];
  player: () => Point & { yaw: number };
};

/** Metres from the explorer to the rim. */
const REACH = 60;
const SIZE = 192;

export class Minimap {
  readonly element = document.createElement('button');
  private readonly canvas = document.createElement('canvas');
  private drawn = '';

  constructor(private readonly sources: MinimapSources, open: () => void) {
    this.element.id = 'w-minimap';
    this.element.type = 'button';
    this.element.setAttribute('aria-label', 'Open the World Map');
    this.canvas.width = this.canvas.height = SIZE;
    this.element.append(this.canvas);
    this.element.addEventListener('click', open);
  }

  /** Redrawn only once the explorer has moved or turned enough to show. */
  draw() {
    const at = this.sources.player();
    const state = `${Math.round(at.x)},${Math.round(at.z)},${Math.round(at.yaw * 10)}`;
    if (state === this.drawn) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    this.drawn = state;
    const scale = SIZE / 2 / REACH;
    const px = (x: number) => SIZE / 2 + (x - at.x) * scale;
    const pz = (z: number) => SIZE / 2 + (z - at.z) * scale;
    ctx.clearRect(0, 0, SIZE, SIZE);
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
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2);
    // Yaw 0 faces +z, which is down the map.
    ctx.rotate(-at.yaw);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(8, -8);
    ctx.lineTo(-8, -8);
    ctx.fill();
    ctx.restore();
  }
}
