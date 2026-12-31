/** Placement, material contribution, completion, collision and persistence of Kallara structures. */
import { CylinderGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion, Scene, Vector3 } from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics.ts';
import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem.ts';
import {
  contribute,
  createSite,
  distanceToFootprint,
  fitTerrain,
  footprintOf,
  isBuildable,
  isComplete,
  LOG_HOLDER_CAPACITY,
  validatePlacement,
  type CircleObstacle,
  type HeightFn,
  type SiteState,
  type StructureType,
} from './construction.ts';
import {
  buildGhost,
  buildStructure,
  createStructureMaterials,
  disposeStructure,
  STRUCTURE_COLLIDERS,
} from './structureModels.ts';

export const PLACEMENT_DISTANCE = 3.8;
export const ROTATION_STEP = Math.PI / 12;
/** How far from a structure's edge the player can work on it. */
export const REACH = 3.6;

export interface FireEffect {
  readonly position: Vector3;
  lit: boolean;
  toggle(): boolean;
  update(dt: number, time: number, playerPos: Vector3): void;
  dispose(): void;
}

export interface ConstructionDeps {
  scene: Scene;
  physics: KallaraPhysics;
  height: HeightFn;
  /** Trees, camp props and other things a structure may not be placed on. */
  obstacles: () => CircleObstacle[];
  /** Creates the flames for a finished campfire. */
  createFire: (x: number, z: number) => FireEffect;
}

export interface Site {
  state: SiteState;
  group: Group;
  fire: FireEffect | null;
  storedMeshes: Mesh[];
}

export class ConstructionSystem {
  readonly sites: Site[] = [];
  placing: StructureType | null = null;
  placementValid = false;
  placementReason = '';
  private rotation = 0;
  private ghost: Group | null = null;
  private readonly materials = createStructureMaterials();
  private readonly ghostMat = new MeshStandardMaterial({ color: 0x38d975, transparent: true, opacity: 0.45, depthWrite: false });
  private readonly storedGeo = new CylinderGeometry(0.13, 0.14, 1.35, 8).rotateZ(Math.PI / 2);
  private nextId = 1;

  constructor(private readonly deps: ConstructionDeps) {}

  startPlacement(type: string): boolean {
    this.cancelPlacement();
    if (!isBuildable(type)) return false;
    this.placing = type;
    this.rotation = 0;
    this.ghost = buildGhost(type, this.ghostMat);
    this.ghost.rotation.order = 'YXZ';
    this.deps.scene.add(this.ghost);
    return true;
  }

  cancelPlacement(): boolean {
    if (!this.placing) return false;
    this.placing = null;
    this.placementValid = false;
    if (this.ghost) disposeStructure(this.ghost);
    this.ghost = null;
    return true;
  }

  rotate(steps: number): void {
    if (this.placing) this.rotation += steps * ROTATION_STEP;
  }

  updateGhost(player: Vector3, playerYaw: number): void {
    if (!this.placing || !this.ghost) return;
    const x = player.x - Math.sin(playerYaw) * PLACEMENT_DISTANCE;
    const z = player.z - Math.cos(playerYaw) * PLACEMENT_DISTANCE;
    const yaw = playerYaw + this.rotation;
    const check = validatePlacement(footprintOf(this.placing, x, z, yaw), {
      height: this.deps.height,
      structures: this.sites.map((s) => footprintOf(s.state.type, s.state.position[0], s.state.position[2], s.state.yaw)),
      obstacles: this.deps.obstacles(),
      player,
    });
    this.placementValid = check.valid;
    this.placementReason = check.reason;
    this.ghost.position.set(x, check.fit.y, z);
    this.ghost.rotation.set(check.fit.pitch, yaw, check.fit.roll, 'YXZ');
    this.ghostMat.color.setHex(check.valid ? 0x38d975 : 0xe04848);
  }

  /** Commits the ghost where it is shown. */
  place(): Site | null {
    if (!this.placing || !this.ghost || !this.placementValid) return null;
    const type = this.placing;
    while (this.sites.some((s) => s.state.id === `site_${this.nextId}`)) this.nextId++;
    const { x, y, z } = this.ghost.position;
    const site = this.add(createSite(`site_${this.nextId++}`, type, [x, y, z], this.ghost.rotation.y));
    this.cancelPlacement();
    return site;
  }

  private add(state: SiteState): Site {
    const site: Site = { state, group: new Group(), fire: null, storedMeshes: [] };
    this.sites.push(site);
    this.rebuild(site);
    return site;
  }

  private rebuild(site: Site): void {
    const { state } = site;
    disposeStructure(site.group);
    const done = isComplete(state);
    // A burning campfire draws its own stones and sticks.
    site.group = done && state.type === 'campfire' ? new Group() : buildStructure(state.type, this.materials, state.contributed);
    const [x, y, z] = state.position;
    const fit = fitTerrain(footprintOf(state.type, x, z, state.yaw), this.deps.height);
    site.group.position.set(x, y, z);
    site.group.rotation.set(fit.pitch, state.yaw, fit.roll, 'YXZ');
    site.group.userData.siteId = state.id;
    this.deps.scene.add(site.group);
    this.showStored(site);
    if (!done) return;
    this.addColliders(site);
    if (state.type === 'campfire' && !site.fire) {
      site.fire = this.deps.createFire(x, z);
      if (!state.lit) site.fire.toggle();
    }
  }

  private colliderIds(site: Site): string[] {
    return STRUCTURE_COLLIDERS[site.state.type].map((_, i) => `${site.state.id}_c${i}`);
  }

  private addColliders(site: Site): void {
    const q = new Quaternion().setFromEuler(new Euler().copy(site.group.rotation));
    const ids = this.colliderIds(site);
    STRUCTURE_COLLIDERS[site.state.type].forEach((c, i) => {
      this.deps.physics.removeCollider(ids[i]);
      const p = new Vector3(...c.at).applyQuaternion(q).add(site.group.position);
      this.deps.physics.addStaticBox(ids[i], p.x, p.y, p.z, ...c.half, q);
    });
  }

  private showStored(site: Site): void {
    for (const m of site.storedMeshes) m.removeFromParent();
    site.storedMeshes = [];
    for (let i = 0; i < site.state.stored; i++) {
      const m = new Mesh(this.storedGeo, this.materials.wood);
      m.position.set(0, 0.29 + Math.floor(i / 3) * 0.27, -0.28 + (i % 3) * 0.28);
      m.castShadow = true;
      site.group.add(m);
      site.storedMeshes.push(m);
    }
  }

  /**
   * The closest structure within reach, optionally only unfinished ones. With `yaw`, a
   * structure the player is facing wins over one behind them.
   */
  nearest(player: Vector3, unfinishedOnly = false, yaw?: number): Site | null {
    let best: Site | null = null;
    let bestDist = Infinity;
    for (const site of this.sites) {
      if (unfinishedOnly && isComplete(site.state)) continue;
      const f = footprintOf(site.state.type, site.state.position[0], site.state.position[2], site.state.yaw);
      const d = distanceToFootprint(f, player.x, player.z);
      if (d >= REACH) continue;
      const behind = yaw !== undefined && d > 0 && (f.x - player.x) * -Math.sin(yaw) + (f.z - player.z) * -Math.cos(yaw) < 0;
      const score = behind ? d + REACH : d;
      if (score < bestDist) {
        best = site;
        bestDist = score;
      }
    }
    return best;
  }

  /** Adds one unit from the pack. Returns the item used, or null. */
  contribute(site: Site, inventory: KallaraInventorySystem): string | null {
    const item = contribute(site.state, inventory);
    if (item) this.rebuild(site);
    return item;
  }

  storeLog(site: Site, inventory: KallaraInventorySystem): boolean {
    if (site.state.type !== 'log_holder' || !isComplete(site.state)) return false;
    if (site.state.stored >= LOG_HOLDER_CAPACITY || !inventory.removeItem('log', 1)) return false;
    site.state.stored++;
    this.showStored(site);
    return true;
  }

  takeLog(site: Site, inventory: KallaraInventorySystem): boolean {
    if (site.state.type !== 'log_holder' || site.state.stored <= 0 || !inventory.addItem('log', 1)) return false;
    site.state.stored--;
    this.showStored(site);
    return true;
  }

  toggleFire(site: Site): boolean {
    if (!site.fire) return false;
    site.state.lit = site.fire.toggle();
    return true;
  }

  get fires(): FireEffect[] {
    return this.sites.flatMap((s) => (s.fire ? [s.fire] : []));
  }

  get completedShelters(): Site[] {
    return this.sites.filter((s) => s.state.type === 'temporary_shelter' && isComplete(s.state));
  }

  /** Removes a structure and returns the materials to hand back (unfinished ones only). */
  remove(site: Site): Record<string, number> {
    const index = this.sites.indexOf(site);
    if (index < 0) return {};
    this.sites.splice(index, 1);
    const refund: Record<string, number> = isComplete(site.state) ? {} : { ...site.state.contributed };
    if (site.state.stored) refund.log = (refund.log ?? 0) + site.state.stored;
    for (const id of this.colliderIds(site)) this.deps.physics.removeCollider(id);
    site.fire?.dispose();
    disposeStructure(site.group);
    return refund;
  }

  update(dt: number, time: number, player: Vector3): void {
    for (const s of this.sites) s.fire?.update(dt, time, player);
  }

  serialize(): SiteState[] {
    return this.sites.map((s) => ({ ...s.state, position: [...s.state.position], contributed: { ...s.state.contributed } }));
  }

  restore(records: Array<Partial<SiteState> & { id: string; type: string; position: [number, number, number]; yaw: number }>): void {
    for (const r of records) {
      if (!isBuildable(r.type) || this.sites.some((s) => s.state.id === r.id)) continue;
      const state = createSite(r.id, r.type, [...r.position], r.yaw);
      state.contributed = { ...r.contributed };
      state.stored = Math.min(LOG_HOLDER_CAPACITY, r.stored ?? 0);
      state.lit = r.lit ?? state.lit;
      this.add(state);
    }
  }

  dispose(): void {
    this.cancelPlacement();
    for (const site of [...this.sites]) this.remove(site);
    Object.values(this.materials).forEach((m) => m.dispose());
    this.ghostMat.dispose();
    this.storedGeo.dispose();
  }
}
