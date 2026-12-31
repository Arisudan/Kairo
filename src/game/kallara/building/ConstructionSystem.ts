import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  Vector3,
} from 'three';
import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem.ts';
import type { SavedStructure } from '../persistence/KallaraSaveSchema.ts';
import type { KallaraPhysics } from '../physics/KallaraPhysics.ts';
import { sampleIslandTerrain } from '../world/KallaraIslandMap.ts';
import { type BuildingRecipe, getRecipe } from './BuildingRecipes.ts';

export const LOG_HOLDER_CAPACITY = 12;

export interface Structure {
  id: string;
  recipe: BuildingRecipe;
  position: Vector3;
  yaw: number;
  contributed: Record<string, number>;
  completed: boolean;
  storedLogs: number;
  group: Group;
}

/** One visible part. It turns from blueprint to solid when unit `unit` of `item` is contributed. */
interface Piece {
  item: string;
  unit: number;
  mesh: Mesh;
  solid: Material;
}

interface Footprint {
  /** Clear radius required around the centre. */
  radius: number;
  maxSlope: number;
}

const FOOTPRINTS: Record<string, Footprint> = {
  temporary_shelter: { radius: 1.6, maxSlope: 0.7 },
  defensive_wall: { radius: 1.05, maxSlope: 0.7 },
  log_holder: { radius: 1.1, maxSlope: 0.5 },
  campfire: { radius: 0.8, maxSlope: 0.4 },
};

const PLACE_DISTANCE = 3.8;
const REACH = 3.4;

/** Blueprint placement, material contribution, staged construction, collision and persistence. */
export class ConstructionSystem {
  readonly structures: Structure[] = [];
  placing: BuildingRecipe | null = null;
  invalidReason = '';

  private readonly pieces = new Map<string, Piece[]>();
  private readonly ghost = new Group();
  private readonly ghostPos = new Vector3();
  private ghostYaw = 0;
  private rotation = 0;
  private nextId = 1;
  private readonly geometries: BufferGeometry[] = [];

  private readonly ghostMat = new MeshStandardMaterial({ color: 0x38d975, transparent: true, opacity: 0.42, depthWrite: false });
  private readonly planMat = new MeshStandardMaterial({ color: 0x56b4e9, transparent: true, opacity: 0.28, depthWrite: false });
  private readonly woodMat = new MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.92 });
  private readonly cutMat = new MeshStandardMaterial({ color: 0x9a7448, roughness: 0.9 });
  private readonly thatchMat = new MeshStandardMaterial({ color: 0x5f5a31, roughness: 0.98 });
  private readonly stoneMat = new MeshStandardMaterial({ color: 0x54585a, roughness: 0.95 });

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
    /** Told when a campfire is finished, so it can be lit and give warmth. */
    private readonly onCampfireBuilt: (s: Structure) => void = () => {},
  ) {
    this.ghost.visible = false;
    this.scene.add(this.ghost);
  }

  beginPlacement(recipeId: string): boolean {
    const recipe = getRecipe(recipeId);
    if (!recipe?.available) return false;
    this.placing = recipe;
    this.rotation = 0;
    this.ghost.clear();
    for (const p of this.createPieces(recipe.id)) {
      p.mesh.material = this.ghostMat;
      this.ghost.add(p.mesh);
    }
    this.ghost.visible = true;
    return true;
  }

  cancelPlacement(): void {
    this.placing = null;
    this.ghost.visible = false;
    this.ghost.clear();
  }

  rotatePlacement(steps = 1): void {
    if (this.placing) this.rotation += (steps * Math.PI) / 12;
  }

  updateGhost(playerPos: Vector3, yaw: number): void {
    if (!this.placing) return;
    const x = playerPos.x - Math.sin(yaw) * PLACE_DISTANCE;
    const z = playerPos.z - Math.cos(yaw) * PLACE_DISTANCE;
    this.ghostPos.set(x, sampleIslandTerrain(x, z).height, z);
    this.ghostYaw = yaw + this.rotation;
    this.ghost.position.copy(this.ghostPos);
    this.ghost.rotation.y = this.ghostYaw;
    this.invalidReason = this.checkPlacement(this.placing.id, x, z);
    this.ghostMat.color.setHex(this.invalidReason ? 0xe04848 : 0x38d975);
  }

  /** Empty string when the spot is usable, otherwise the reason to show the player. */
  checkPlacement(type: string, x: number, z: number): string {
    const fp = FOOTPRINTS[type];
    if (!fp) return 'Cannot be built yet';
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 9; i++) {
      const r = i === 8 ? 0 : fp.radius;
      const a = (i / 8) * Math.PI * 2;
      const s = sampleIslandTerrain(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (s.height < 0.25 || (s.waterLevel !== null && s.height < s.waterLevel)) return 'Too close to water';
      min = Math.min(min, s.height);
      max = Math.max(max, s.height);
    }
    if (max - min > fp.maxSlope) return 'Ground is too steep';
    // Unfinished blueprints have no collider yet, so they are tested here.
    for (const s of this.structures) {
      if (Math.hypot(s.position.x - x, s.position.z - z) < fp.radius + FOOTPRINTS[s.recipe.id].radius) {
        return 'Overlaps another structure';
      }
    }
    if (this.physics.overlapsCircle(x, z, fp.radius)) return 'Something is in the way';
    return '';
  }

  /** Places the ghost as a blueprint. Costs nothing: materials are used one at a time by `contribute`. */
  place(): Structure | null {
    if (!this.placing || this.checkPlacement(this.placing.id, this.ghostPos.x, this.ghostPos.z)) return null;
    const s = this.create(`s${this.nextId++}`, this.placing, this.ghostPos, this.ghostYaw, {}, 0);
    this.cancelPlacement();
    return s;
  }

  remaining(s: Structure, item: string): number {
    return (s.recipe.requirements[item] ?? 0) - (s.contributed[item] ?? 0);
  }

  /** Moves exactly one unit from the pack into the structure. Returns the item used, or null. */
  contribute(s: Structure, inventory: KallaraInventorySystem): string | null {
    if (s.completed) return null;
    for (const item of Object.keys(s.recipe.requirements)) {
      if (this.remaining(s, item) > 0 && inventory.removeItem(item, 1)) {
        s.contributed[item] = (s.contributed[item] ?? 0) + 1;
        this.refresh(s);
        return item;
      }
    }
    return null;
  }

  storeLog(s: Structure, inventory: KallaraInventorySystem): boolean {
    if (s.recipe.id !== 'log_holder' || !s.completed || s.storedLogs >= LOG_HOLDER_CAPACITY) return false;
    if (!inventory.removeItem('log', 1)) return false;
    s.storedLogs++;
    this.refreshStoredLogs(s);
    return true;
  }

  takeLog(s: Structure, inventory: KallaraInventorySystem): boolean {
    if (s.recipe.id !== 'log_holder' || !s.completed || s.storedLogs <= 0) return false;
    if (!inventory.addItem('log', 1)) return false;
    s.storedLogs--;
    this.refreshStoredLogs(s);
    return true;
  }

  nearest(pos: Vector3, filter: (s: Structure) => boolean): Structure | null {
    let best: Structure | null = null;
    let bestDist = REACH;
    for (const s of this.structures) {
      const d = Math.hypot(s.position.x - pos.x, s.position.z - pos.z);
      if (d < bestDist && filter(s)) {
        best = s;
        bestDist = d;
      }
    }
    return best;
  }

  isSheltered(pos: Vector3): boolean {
    return this.structures.some(
      (s) => s.completed && s.recipe.id === 'temporary_shelter' && Math.hypot(s.position.x - pos.x, s.position.z - pos.z) < 2.2,
    );
  }

  serialize(): SavedStructure[] {
    return this.structures.map((s) => ({
      id: s.id,
      type: s.recipe.id,
      position: s.position.toArray(),
      yaw: s.yaw,
      contributed: { ...s.contributed },
      storedLogs: s.storedLogs,
    }));
  }

  restore(saved: SavedStructure[]): void {
    for (const r of saved) {
      const recipe = getRecipe(r.type);
      if (!recipe?.available || !Array.isArray(r.position) || !r.position.every(Number.isFinite)) continue;
      const contributed: Record<string, number> = {};
      for (const [item, need] of Object.entries(recipe.requirements)) {
        contributed[item] = clampInt(r.contributed?.[item], need);
      }
      const id = this.structures.some((s) => s.id === r.id) ? `s${this.nextId}` : r.id;
      this.nextId = Math.max(this.nextId + 1, Number(/^s(\d+)$/.exec(id)?.[1] ?? 0) + 1);
      this.create(id, recipe, new Vector3(...r.position), Number(r.yaw) || 0, contributed, clampInt(r.storedLogs, LOG_HOLDER_CAPACITY));
    }
  }

  private create(id: string, recipe: BuildingRecipe, pos: Vector3, yaw: number, contributed: Record<string, number>, storedLogs: number): Structure {
    const group = new Group();
    group.position.copy(pos);
    group.rotation.y = yaw;
    const pieces = this.createPieces(recipe.id);
    for (const p of pieces) group.add(p.mesh);
    this.scene.add(group);
    const s: Structure = { id, recipe, position: pos.clone(), yaw, contributed, completed: false, storedLogs, group };
    this.structures.push(s);
    this.pieces.set(id, pieces);
    this.refresh(s);
    return s;
  }

  private refresh(s: Structure): void {
    for (const p of this.pieces.get(s.id) ?? []) {
      const built = (s.contributed[p.item] ?? 0) > p.unit;
      p.mesh.material = built ? p.solid : this.planMat;
      p.mesh.castShadow = built;
      p.mesh.receiveShadow = built;
    }
    if (s.completed || Object.keys(s.recipe.requirements).some((i) => this.remaining(s, i) > 0)) return;
    s.completed = true;
    this.addColliders(s);
    if (s.recipe.id === 'log_holder') this.refreshStoredLogs(s);
    if (s.recipe.id === 'campfire') this.onCampfireBuilt(s);
  }

  private addColliders(s: Structure): void {
    const { x, y, z } = s.position;
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    if (s.recipe.id === 'temporary_shelter') {
      SHELTER_POSTS.forEach(([lx, h, lz], i) =>
        this.physics.addStaticCylinder(`${s.id}_post${i}`, x + lx * c + lz * n, y + h / 2, z - lx * n + lz * c, h / 2, 0.11),
      );
    } else if (s.recipe.id === 'defensive_wall') {
      this.physics.addStaticBox(s.id, x, y + 1.1, z, 1.0, 1.1, 0.22, s.yaw);
    } else if (s.recipe.id === 'log_holder') {
      this.physics.addStaticBox(s.id, x, y + 0.6, z, 0.95, 0.6, 0.35, s.yaw);
    } else if (s.recipe.id === 'campfire') {
      this.physics.addStaticCylinder(s.id, x, y + 0.15, z, 0.15, 0.55);
    }
  }

  private refreshStoredLogs(s: Structure): void {
    for (const old of s.group.children.filter((c) => c.name === 'stored_log')) s.group.remove(old);
    const geo = this.geo('stored_log', () => new CylinderGeometry(0.12, 0.13, 1.5, 8).rotateZ(Math.PI / 2));
    for (let i = 0; i < s.storedLogs; i++) {
      const m = new Mesh(geo, this.woodMat);
      m.name = 'stored_log';
      m.position.set(0, 0.36 + Math.floor(i / 3) * 0.24, ((i % 3) - 1) * 0.24);
      m.castShadow = true;
      s.group.add(m);
    }
  }

  private readonly geoCache = new Map<string, BufferGeometry>();
  private geo(key: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geoCache.get(key);
    if (!g) {
      this.geoCache.set(key, (g = make()));
      this.geometries.push(g);
    }
    return g;
  }

  private createPieces(type: string): Piece[] {
    const out: Piece[] = [];
    const add = (item: string, unit: number, geo: BufferGeometry, solid: Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const mesh = new Mesh(geo, solid);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      out.push({ item, unit, mesh, solid });
    };

    if (type === 'temporary_shelter') {
      SHELTER_POSTS.forEach(([x, h, z], i) =>
        add('log', i < 2 ? 0 : 1, this.geo(`post${h}`, () => new CylinderGeometry(0.08, 0.1, h, 8)), this.woodMat, x, h / 2, z),
      );
      const beam = this.geo('beam', () => new CylinderGeometry(0.07, 0.07, 2.6, 8).rotateZ(Math.PI / 2));
      add('log', 0, beam, this.woodMat, 0, 1.95, -0.95);
      add('log', 1, beam, this.woodMat, 0, 1.25, 0.95);
      const pitch = Math.atan2(0.7, 1.9);
      const rafter = this.geo('rafter', () => new CylinderGeometry(0.045, 0.045, 2.35, 6).rotateX(Math.PI / 2));
      for (let i = 0; i < 6; i++) add('log', 2, rafter, this.woodMat, -1.15 + i * 0.46, 1.67, 0, pitch);
      const thatch = this.geo('thatch', () => new BoxGeometry(2.7, 0.07, 0.56));
      for (let i = 0; i < 5; i++) {
        const z = -1.0 + i * 0.5;
        add('log', 3, thatch, this.thatchMat, 0, 1.77 - z * Math.tan(pitch), z, pitch + 0.1);
      }
    } else if (type === 'defensive_wall') {
      const log = this.geo('stake', () => new CylinderGeometry(0.19, 0.2, 1.9, 8));
      const tip = this.geo('stake_tip', () => new ConeGeometry(0.19, 0.45, 8));
      const rail = this.geo('stake_rail', () => new CylinderGeometry(0.05, 0.05, 2.0, 6).rotateZ(Math.PI / 2));
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 0.4;
        const h = (i % 2) * 0.08;
        add('log', i, log, this.woodMat, x, 0.9 + h, 0);
        add('log', i, tip, this.cutMat, x, 2.07 + h, 0);
      }
      add('log', 4, rail, this.cutMat, 0, 0.6, 0.22);
      add('log', 4, rail, this.cutMat, 0, 1.45, 0.22);
    } else if (type === 'log_holder') {
      const post = this.geo('rack_post', () => new CylinderGeometry(0.05, 0.06, 1.2, 7));
      const rail = this.geo('rack_rail', () => new CylinderGeometry(0.05, 0.05, 1.9, 7).rotateZ(Math.PI / 2));
      [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]].forEach(([x, z], i) => add('stick', i, post, this.woodMat, x, 0.6, z));
      add('stick', 4, rail, this.woodMat, 0, 0.2, -0.25);
      add('stick', 5, rail, this.woodMat, 0, 0.2, 0.25);
    } else if (type === 'campfire') {
      const stone = this.geo('ring_stone', () => new DodecahedronGeometry(0.17, 0));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add('small_stone', Math.floor(i / 2), stone, this.stoneMat, Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52, i, i * 1.7);
      }
      const stick = this.geo('fire_stick', () => new CylinderGeometry(0.045, 0.05, 0.8, 7));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add('stick', i, stick, this.woodMat, Math.cos(a) * 0.15, 0.3, -Math.sin(a) * 0.15, 0, a, 0.5);
      }
    }
    return out;
  }

  dispose(): void {
    this.scene.remove(this.ghost);
    for (const s of this.structures) this.scene.remove(s.group);
    this.structures.length = 0;
    this.pieces.clear();
    for (const g of this.geometries) g.dispose();
    for (const m of [this.ghostMat, this.planMat, this.woodMat, this.cutMat, this.thatchMat, this.stoneMat]) m.dispose();
  }
}

/** x, height, z. The roof runs from the tall rear pair down to the front pair. */
const SHELTER_POSTS: Array<[number, number, number]> = [
  [-1.15, 1.95, -0.95],
  [1.15, 1.95, -0.95],
  [-1.15, 1.25, 0.95],
  [1.15, 1.25, 0.95],
];

function clampInt(v: unknown, max: number): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
}
