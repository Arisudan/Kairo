import { worldY } from '../world/scale.ts';
import { ALL_LAND, isOnLand, SHORE_SLABS, WORLD_BOUNDS } from '../world/land.ts';
import { islandAt } from '../map/mapModel.ts';
import { isOnRaisedGround } from '../world/terrain.ts';
import { smoothPath, type Point } from '../characters/locomotion';
import { Box3, Mesh, Vector3, type Object3D } from 'three';

const IGNORED_PREFIXES = [
  'ENG_EarthBase', 'ENG_WaterStep', 'ENG_Curb', 'ENG_Plaza', 'ENG_ParkRetain', 'ENG_ParkLawn',
  'ENG_ParkHill', 'ENG_Stepping', 'ENG_Tuft', 'ENG_Pebble', 'ENG_Road_',
  'ROB_EarthBase', 'ROB_WaterStep', 'ROB_Curb', 'ROB_Plaza', 'ROB_Road_', 'ROB_TestLawn',
  'ROB_Tuft', 'ROB_Pebble',
  'MARKER_', 'Hangar_Floor', 'Pier_',
];

export type AABB2D = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Room left around a moving thing when a walk is routed round it: the walker's capsule and some slack. */
const DETOUR_PAD = 0.4;

const CELL = 0.5;
/** A chunk is 128 x 128 cells: 64 m on a side. */
const SHIFT = 7;
const SPAN = 1 << SHIFT;
const MASK = SPAN - 1;
const AREA = SPAN * SPAN;
/** A search node is its chunk's number above its place in the chunk. */
const NODE_SHIFT = SHIFT * 2;
/** Clearance the walking grid keeps from the sea and from obstacles: the walker's own radius. */
const GRID_PAD = 0.28;

/** One search's working values for the cells of one chunk. */
type Page = { g: Float32Array; f: Float32Array; from: Int32Array; closed: Uint8Array };

function isInside(boxes: AABB2D[], x: number, z: number): boolean {
  return boxes.some((o) =>
    x >= o.minX - DETOUR_PAD && x <= o.maxX + DETOUR_PAD && z >= o.minZ - DETOUR_PAD && z <= o.maxZ + DETOUR_PAD);
}

export class NavigationManager {
  private obstacles: AABB2D[] = [];
  private readonly minX = WORLD_BOUNDS.minX;
  private readonly minZ = WORLD_BOUNDS.minZ;
  private readonly maxX = WORLD_BOUNDS.maxX;
  private readonly maxZ = WORLD_BOUNDS.maxZ;
  // Chunk edges fall on whole multiples of 64 m, outside the bounds where need be.
  private readonly originX = Math.floor(WORLD_BOUNDS.minX / (SPAN * CELL)) * SPAN * CELL;
  private readonly originZ = Math.floor(WORLD_BOUNDS.minZ / (SPAN * CELL)) * SPAN * CELL;
  private readonly cols = Math.ceil((WORLD_BOUNDS.maxX - this.originX) / CELL);
  private readonly rows = Math.ceil((WORLD_BOUNDS.maxZ - this.originZ) / CELL);
  private readonly chunksAcross = Math.ceil(this.cols / SPAN);
  /** Blocked cells by chunk, made the first time a walk comes to that part of the world. */
  private chunks: (Uint8Array | undefined)[] = [];
  private built = false;

  private cityObstacles: AABB2D[] = [];
  private buildingObstacles: AABB2D[] = [];

  buildFromRoots(roots: Object3D[]) {
    this.cityObstacles = this.collect(roots);
    this.resetGrid();
  }

  /** Replaces the obstacles of buildings made in code; the city's own stay as they are. */
  setBuildingRoots(roots: Object3D[]) {
    this.buildingObstacles = this.collect(roots);
    this.resetGrid();
  }

  private collect(roots: Object3D[]): AABB2D[] {
    const found: AABB2D[] = [];
    const box = new Box3();

    for (const root of roots) {
      root.updateWorldMatrix(true, true); // the scaled parent may not have rendered yet
      root.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        const n = obj.name;
        if (IGNORED_PREFIXES.some((p) => n.startsWith(p))) return;

        box.setFromObject(obj);
        // Only treat objects at character height (0.22m .. 2.2m) as walkable obstacles
        if (box.max.y < worldY(0.23) || box.min.y > worldY(2.0)) return;
        const w = box.max.x - box.min.x;
        const d = box.max.z - box.min.z;
        if (w > 30 || d > 30) return; // skip huge ground slabs

        found.push({
          minX: box.min.x,
          maxX: box.max.x,
          minZ: box.min.z,
          maxZ: box.max.z,
        });
      });
    }
    return found;
  }

  private resetGrid() {
    this.obstacles = [...this.cityObstacles, ...this.buildingObstacles];
    this.chunks = [];
    this.built = true;
  }

  /** How many chunks have been made since the obstacles last changed. */
  get chunkCount(): number {
    return this.chunks.filter(Boolean).length;
  }

  /** First and last column and row whose centres lie in `box` grown by `pad`. */
  private cellRange(box: AABB2D, pad: number): [number, number, number, number] {
    const { cols, rows, originX, originZ } = this;
    return [
      Math.max(0, Math.ceil((box.minX - pad - originX) / CELL - 0.5)),
      Math.min(cols - 1, Math.floor((box.maxX + pad - originX) / CELL - 0.5)),
      Math.max(0, Math.ceil((box.minZ - pad - originZ) / CELL - 0.5)),
      Math.min(rows - 1, Math.floor((box.maxZ + pad - originZ) / CELL - 0.5)),
    ];
  }

  /** Calls `visit` for each cell of one chunk that lies in `box` grown by `pad`. */
  private eachCell(box: AABB2D, pad: number, cx: number, cz: number, visit: (i: number, c: number, r: number) => void) {
    const [c0, c1, r0, r1] = this.cellRange(box, pad);
    const left = cx * SPAN;
    const top = cz * SPAN;
    for (let r = Math.max(r0, top); r <= Math.min(r1, top + MASK); r++) {
      for (let c = Math.max(c0, left); c <= Math.min(c1, left + MASK); c++) visit(((r - top) << SHIFT) | (c - left), c, r);
    }
  }

  private buildChunk(cx: number, cz: number): Uint8Array {
    // The world is mostly sea and open ground, so start with everything blocked, open the land
    // and then block only the cells each obstacle covers. Sea outside every land box is never
    // tested, and the inside of a rectangle needs no test.
    const grid = new Uint8Array(SPAN * SPAN).fill(1);
    const { originX, originZ } = this;
    for (const l of ALL_LAND) this.eachCell(l, -GRID_PAD, cx, cz, (i) => { grid[i] = 0; });
    for (const l of [...ALL_LAND, ...SHORE_SLABS]) {
      this.eachCell(l, GRID_PAD, cx, cz, (i, c, r) => {
        if (grid[i] && isOnLand(originX + (c + 0.5) * CELL, originZ + (r + 0.5) * CELL, GRID_PAD)) grid[i] = 0;
      });
    }
    for (const o of this.obstacles) this.eachCell(o, GRID_PAD, cx, cz, (i) => { grid[i] = 1; });
    return grid;
  }

  private cellBlocked(c: number, r: number): boolean {
    const cx = c >> SHIFT;
    const cz = r >> SHIFT;
    const key = cz * this.chunksAcross + cx;
    const chunk = this.chunks[key] ??= this.buildChunk(cx, cz);
    return chunk[((r & MASK) << SHIFT) | (c & MASK)] === 1;
  }

  /** The cells covered by things that are not part of the grid. */
  private cellsUnder(boxes: AABB2D[]): Set<number> {
    const cells = new Set<number>();
    for (const o of boxes) {
      const [c0, c1, r0, r1] = this.cellRange(o, DETOUR_PAD);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells.add(r * this.cols + c);
    }
    return cells;
  }

  getBounds(): AABB2D {
    return { minX: this.minX, maxX: this.maxX, minZ: this.minZ, maxZ: this.maxZ };
  }

  getObstacles(): AABB2D[] {
    return this.obstacles;
  }

  snapToWalkable(x: number, z: number, pad = 0.25): [number, number] {
    if (!this.isPointBlocked(x, z, pad)) return [x, z];
    for (let r = 0.35; r <= 10; r += 0.35) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (!this.isPointBlocked(nx, nz, pad)) return [nx, nz];
      }
    }
    return [x, z];
  }

  isInsideBounds(x: number, z: number): boolean {
    return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ;
  }

  isPointBlocked(x: number, z: number, pad = 0.28): boolean {
    if (!isOnLand(x, z, pad)) return true;
    for (const o of this.obstacles) {
      if (x >= o.minX - pad && x <= o.maxX + pad && z >= o.minZ - pad && z <= o.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  /** Smooth circle-vs-AABB collision sliding for Adventure Mode WASD movement. */
  resolveMovement(curX: number, curZ: number, nextX: number, nextZ: number, radius = 0.28, walker = false): [number, number] {
    let x = Math.min(this.maxX - radius, Math.max(this.minX + radius, nextX));
    let z = Math.min(this.maxZ - radius, Math.max(this.minZ + radius, nextZ));

    // People only, never vehicles. Inside an obstacle (pushed or spawned there): walk out to the nearest open spot.
    if (walker && this.isPointBlocked(curX, curZ, 0.02)) {
      const [ox, oz] = this.snapToWalkable(curX, curZ, radius);
      const away = Math.hypot(ox - curX, oz - curZ);
      const step = away > 0 ? Math.min(1, Math.hypot(nextX - curX, nextZ - curZ) / away) : 0;
      return [curX + (ox - curX) * step, curZ + (oz - curZ) * step];
    }

    // Already inside the safety margin: every step would be refused, so only keep out of the obstacle itself.
    if (walker && this.isPointBlocked(curX, curZ, radius)) radius = 0.02;

    // Vehicles do not follow ground height, so raised ground is solid to them.
    const blocked = (px: number, pz: number) => this.isPointBlocked(px, pz, radius) || (!walker && isOnRaisedGround(px, pz, radius));

    // Try X then Z separately if combined target hits an obstacle
    if (blocked(x, z)) {
      const xOk = !blocked(x, curZ);
      const zOk = !blocked(curX, z);
      if (xOk && !zOk) return [x, curZ];
      if (zOk && !xOk) return [curX, z];
      return [curX, curZ];
    }
    return [x, z];
  }

  private toCell(x: number, z: number): [number, number] {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.originX) / CELL)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.originZ) / CELL)));
    return [c, r];
  }

  private toWorld(c: number, r: number): Vector3 {
    return new Vector3(this.originX + (c + 0.5) * CELL, 0.16, this.originZ + (r + 0.5) * CELL);
  }

  private findNearestWalkable(c: number, r: number, extra?: Set<number>): [number, number] | null {
    const free = (nc: number, nr: number) => !extra?.has(nr * this.cols + nc) && !this.cellBlocked(nc, nr);
    if (free(c, r)) return [c, r];
    for (let rad = 1; rad <= 15; rad++) { // 7.5 m
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows && free(nc, nr)) return [nc, nr];
        }
      }
    }
    return null;
  }

  /** True when both points resolve to one walkable cell, so findPath has nothing to add. */
  sharesCell(ax: number, az: number, bx: number, bz: number): boolean {
    if (!this.built) return false;
    const a = this.findNearestWalkable(...this.toCell(ax, az));
    const b = this.findNearestWalkable(...this.toCell(bx, bz));
    return !!a && !!b && a[0] === b[0] && a[1] === b[1];
  }

  /** A* pathfinding for Town View point-and-click character navigation. */
  private isLineClear(a: Point, b: Point, extra: AABB2D[]): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (this.isPointBlocked(x, z, 0.28) || isInside(extra, x, z)) return false;
    }
    return true;
  }

  /** `extra` holds things that are not part of the grid, such as vehicles standing right now. */
  findPath(from: Vector3, to: Vector3, extra: AABB2D[] = []): Vector3[] {
    if (!this.built) return [];
    // Open sea lies between the islands: searching would only walk all over this one to find that out.
    if (islandAt(from.x) !== islandAt(to.x)) return [];
    const startRaw = this.toCell(from.x, from.z);
    const goalRaw = this.toCell(to.x, to.z);
    const under = extra.length ? this.cellsUnder(extra) : undefined;
    const start = this.findNearestWalkable(startRaw[0], startRaw[1], under);
    const goal = this.findNearestWalkable(goalRaw[0], goalRaw[1], under);
    if (!start || !goal) return [];

    const pages: (Page | undefined)[] = [];
    const page = (node: number): Page => pages[node >>> NODE_SHIFT] ??= {
      g: new Float32Array(AREA).fill(Infinity),
      f: new Float32Array(AREA).fill(Infinity),
      from: new Int32Array(AREA).fill(-1),
      closed: new Uint8Array(AREA),
    };
    /** Steps over an 8-way grid to the goal: straight ones, and diagonals that save a part of one. */
    const remaining = (c: number, r: number) => {
      const dc = Math.abs(goal[0] - c);
      const dr = Math.abs(goal[1] - r);
      return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
    };
    const score = (node: number) => pages[node >>> NODE_SHIFT]!.f[node & (AREA - 1)];
    const nodeAt = (c: number, r: number) =>
      (((r >> SHIFT) * this.chunksAcross + (c >> SHIFT)) << NODE_SHIFT) | ((r & MASK) << SHIFT) | (c & MASK);
    const cellOf = (node: number): [number, number] => {
      const chunk = node >>> NODE_SHIFT;
      return [
        (chunk % this.chunksAcross) * SPAN + (node & MASK),
        Math.floor(chunk / this.chunksAcross) * SPAN + ((node >> SHIFT) & MASK),
      ];
    };

    const sIdx = nodeAt(start[0], start[1]);
    const gIdx = nodeAt(goal[0], goal[1]);

    const first = page(sIdx);
    first.g[sIdx & (AREA - 1)] = 0;
    first.f[sIdx & (AREA - 1)] = remaining(start[0], start[1]);
    const open: number[] = [sIdx];
    const push = (node: number) => {
      let i = open.push(node) - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (score(open[parent]) <= score(node)) break;
        open[i] = open[parent];
        i = parent;
      }
      open[i] = node;
    };
    const pop = () => {
      const top = open[0];
      const last = open.pop()!;
      if (open.length === 0) return top;
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= open.length) break;
        if (child + 1 < open.length && score(open[child + 1]) < score(open[child])) child++;
        if (score(open[child]) >= score(last)) break;
        open[i] = open[child];
        i = child;
      }
      open[i] = last;
      return top;
    };

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
    ];

    while (open.length > 0) {
      const cur = pop();
      const here = page(cur);
      const i = cur & (AREA - 1);
      if (here.closed[i]) continue; // an older, costlier entry
      if (cur === gIdx) {
        const path: Vector3[] = [];
        let k = cur;
        while (k !== -1 && k !== sIdx) {
          path.push(this.toWorld(...cellOf(k)));
          k = page(k).from[k & (AREA - 1)];
        }
        path.reverse();
        // End where the player asked, not at the centre of that cell, when the spot is clear.
        if (path.length > 0 && goal[0] === goalRaw[0] && goal[1] === goalRaw[1] && !this.isPointBlocked(to.x, to.z) && !isInside(extra, to.x, to.z)) {
          path[path.length - 1] = new Vector3(to.x, 0.16, to.z);
        }
        return smoothPath(from, path, (a, b) => this.isLineClear(a, b, extra));
      }

      here.closed[i] = 1;
      const [cc, cr] = cellOf(cur);

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nIdx = nodeAt(nc, nr);
        const next = page(nIdx);
        const j = nIdx & (AREA - 1);
        if (next.closed[j] || this.cellBlocked(nc, nr) || under?.has(nr * this.cols + nc)) continue;
        // Prevent diagonal corner-cutting
        if (dc !== 0 && dr !== 0 && (this.cellBlocked(cc + dc, cr) || this.cellBlocked(cc, cr + dr)
          || under?.has(cr * this.cols + cc + dc) || under?.has((cr + dr) * this.cols + cc))) continue;

        const tentative = here.g[i] + cost;
        if (tentative < next.g[j]) {
          next.from[j] = cur;
          next.g[j] = tentative;
          next.f[j] = tentative + remaining(nc, nr);
          push(nIdx);
        }
      }
    }

    return [];
  }
}
