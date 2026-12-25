import { worldY } from '../world/scale.ts';
import { ALL_LAND, isOnLand, SHORE_SLABS, WORLD_BOUNDS } from '../world/land.ts';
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

function isInside(boxes: AABB2D[], x: number, z: number): boolean {
  return boxes.some((o) =>
    x >= o.minX - DETOUR_PAD && x <= o.maxX + DETOUR_PAD && z >= o.minZ - DETOUR_PAD && z <= o.maxZ + DETOUR_PAD);
}

export class NavigationManager {
  private obstacles: AABB2D[] = [];
  private readonly cellSize = 0.6;
  // Cells stay on the lattice the city was tuned on (origin -18, -70) however far the land reaches.
  private readonly minX = -18 - Math.ceil((-18 - WORLD_BOUNDS.minX) / 0.6) * 0.6;
  private readonly minZ = -70 - Math.ceil((-70 - WORLD_BOUNDS.minZ) / 0.6) * 0.6;
  private readonly maxX = WORLD_BOUNDS.maxX;
  private readonly maxZ = WORLD_BOUNDS.maxZ;
  private cols = 0;
  private rows = 0;
  private blocked: Uint8Array = new Uint8Array(0);

  private cityObstacles: AABB2D[] = [];
  private buildingObstacles: AABB2D[] = [];

  buildFromRoots(roots: Object3D[]) {
    this.cityObstacles = this.collect(roots);
    this.rebuildGrid();
  }

  /** Replaces the obstacles of buildings made in code; the city's own stay as they are. */
  setBuildingRoots(roots: Object3D[]) {
    this.buildingObstacles = this.collect(roots);
    this.rebuildGrid();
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

  private rebuildGrid() {
    this.obstacles = [...this.cityObstacles, ...this.buildingObstacles];
    this.cols = Math.ceil((this.maxX - this.minX) / this.cellSize);
    this.rows = Math.ceil((this.maxZ - this.minZ) / this.cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);

    // The world is mostly sea and open ground, so start with everything blocked, open the land
    // and then block only the cells each obstacle covers. Sea outside every land box is never
    // tested, and the inside of a rectangle needs no test: this runs during the first load.
    const pad = 0.24;
    this.blocked.fill(1);
    for (const l of ALL_LAND) this.fillCells(this.blocked, l, -pad, 0);
    const { cellSize: size, cols, minX, minZ } = this;
    for (const l of [...ALL_LAND, ...SHORE_SLABS]) {
      const [c0, c1, r0, r1] = this.cellRange(l, pad);
      for (let r = r0; r <= r1; r++) {
        const z = minZ + (r + 0.5) * size;
        for (let c = c0; c <= c1; c++) {
          if (this.blocked[r * cols + c] && isOnLand(minX + (c + 0.5) * size, z, pad)) this.blocked[r * cols + c] = 0;
        }
      }
    }
    for (const o of this.obstacles) this.markCells(this.blocked, o, pad);
  }

  /** First and last column and row whose centres lie in `box` grown by `pad`. */
  private cellRange(box: AABB2D, pad: number): [number, number, number, number] {
    const { cellSize: size, cols, rows, minX, minZ } = this;
    return [
      Math.max(0, Math.ceil((box.minX - pad - minX) / size - 0.5)),
      Math.min(cols - 1, Math.floor((box.maxX + pad - minX) / size - 0.5)),
      Math.max(0, Math.ceil((box.minZ - pad - minZ) / size - 0.5)),
      Math.min(rows - 1, Math.floor((box.maxZ + pad - minZ) / size - 0.5)),
    ];
  }

  private fillCells(grid: Uint8Array, box: AABB2D, pad: number, value: 0 | 1) {
    const [c0, c1, r0, r1] = this.cellRange(box, pad);
    for (let r = r0; r <= r1; r++) grid.fill(value, r * this.cols + c0, r * this.cols + Math.max(c0, c1 + 1));
  }

  private markCells(grid: Uint8Array, o: AABB2D, pad: number) {
    this.fillCells(grid, o, pad, 1);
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
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    return [c, r];
  }

  private toWorld(c: number, r: number): Vector3 {
    return new Vector3(
      this.minX + (c + 0.5) * this.cellSize,
      0.16,
      this.minZ + (r + 0.5) * this.cellSize,
    );
  }

  private findNearestWalkable(c: number, r: number, grid = this.blocked): [number, number] | null {
    if (!grid[r * this.cols + c]) return [c, r];
    for (let rad = 1; rad <= 12; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows && !grid[nr * this.cols + nc]) {
            return [nc, nr];
          }
        }
      }
    }
    return null;
  }

  /** True when both points resolve to one walkable cell, so findPath has nothing to add. */
  sharesCell(ax: number, az: number, bx: number, bz: number): boolean {
    if (!this.cols || !this.rows) return false;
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
    if (!this.cols || !this.rows) return [];
    const startRaw = this.toCell(from.x, from.z);
    const goalRaw = this.toCell(to.x, to.z);
    let grid = this.blocked;
    if (extra.length) {
      grid = grid.slice();
      for (const o of extra) this.markCells(grid, o, DETOUR_PAD);
    }
    const start = this.findNearestWalkable(startRaw[0], startRaw[1], grid);
    const goal = this.findNearestWalkable(goalRaw[0], goalRaw[1], grid);
    if (!start || !goal) return [];

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);

    const idx = (c: number, r: number) => r * this.cols + c;
    const sIdx = idx(start[0], start[1]);
    const gIdx = idx(goal[0], goal[1]);

    gScore[sIdx] = 0;
    fScore[sIdx] = Math.hypot(goal[0] - start[0], goal[1] - start[1]);
    const open: number[] = [sIdx];
    const push = (node: number) => {
      let i = open.push(node) - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (fScore[open[parent]] <= fScore[node]) break;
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
        if (child + 1 < open.length && fScore[open[child + 1]] < fScore[open[child]]) child++;
        if (fScore[open[child]] >= fScore[last]) break;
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
      if (closed[cur]) continue; // an older, costlier entry
      if (cur === gIdx) {
        const path: Vector3[] = [];
        let k = cur;
        while (k !== -1 && k !== sIdx) {
          const r = Math.floor(k / this.cols);
          const c = k % this.cols;
          path.push(this.toWorld(c, r));
          k = cameFrom[k];
        }
        path.reverse();
        // End where the player asked, not at the centre of that cell, when the spot is clear.
        if (path.length > 0 && goal[0] === goalRaw[0] && goal[1] === goalRaw[1] && !this.isPointBlocked(to.x, to.z) && !isInside(extra, to.x, to.z)) {
          path[path.length - 1] = new Vector3(to.x, 0.16, to.z);
        }
        return smoothPath(from, path, (a, b) => this.isLineClear(a, b, extra));
      }

      closed[cur] = 1;
      const cr = Math.floor(cur / this.cols);
      const cc = cur % this.cols;

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nIdx = idx(nc, nr);
        if (closed[nIdx] || grid[nIdx]) continue;
        // Prevent diagonal corner-cutting
        if (dc !== 0 && dr !== 0 && (grid[idx(cc + dc, cr)] || grid[idx(cc, cr + dr)])) continue;

        const tentative = gScore[cur] + cost;
        if (tentative < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentative;
          fScore[nIdx] = tentative + Math.hypot(goal[0] - nc, goal[1] - nr);
          push(nIdx);
        }
      }
    }

    return [];
  }
}
