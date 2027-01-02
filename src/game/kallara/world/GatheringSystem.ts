/** Sticks and stones lying around the beach, plus anything the player has dropped. */
import { BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three';
import { sampleIslandTerrain } from './KallaraIslandMap.ts';

export interface LooseItem {
  id: string;
  itemId: string;
  x: number;
  z: number;
  mesh: Mesh;
  /** Dropped or refunded by the player, so it must be saved. */
  dropped: boolean;
}

export interface LooseRecord {
  id: string;
  itemId: string;
  x: number;
  z: number;
}

const STARTERS: Array<[string, number, number]> = [
  ['stick', -2.5, 1476],
  ['small_stone', 2.2, 1477],
  ['cooked_meat', -1.2, 1473.5],
  ['clean_water', 1.4, 1473.8],
  ['bandage', 0.4, 1475.5],
];

/** Fixed positions, so a collected item stays collected after reloading. */
export function gatheringSpots(): LooseRecord[] {
  const spots: LooseRecord[] = STARTERS.map(([itemId, x, z], i) => ({ id: `start_${i}`, itemId, x, z }));
  const scatter = (itemId: string, count: number, turn: number, offset: number) => {
    for (let i = 0; i < count; i++) {
      const a = i * turn + offset;
      const r = 4 + ((i * 7919) % 100) / 100 * 17;
      spots.push({ id: `${itemId}_${i}`, itemId, x: Math.cos(a) * r, z: 1480 + Math.sin(a) * r });
    }
  };
  scatter('stick', 32, 2.399963, 0.3);
  scatter('small_stone', 18, 2.399963, 1.9);
  return spots;
}

export class GatheringSystem {
  readonly items: LooseItem[] = [];
  readonly collected = new Set<string>();
  private readonly geometries: Record<string, BufferGeometry> = {
    stick: new CylinderGeometry(0.03, 0.04, 0.75, 6).rotateZ(Math.PI / 2),
    small_stone: new DodecahedronGeometry(0.14, 0),
    log: new CylinderGeometry(0.14, 0.15, 1.35, 8).rotateZ(Math.PI / 2),
    clean_water: new CylinderGeometry(0.08, 0.08, 0.28, 10),
    bandage: new BoxGeometry(0.22, 0.08, 0.16),
    other: new BoxGeometry(0.28, 0.22, 0.28),
  };
  private readonly materials: Record<string, MeshStandardMaterial> = {
    stick: new MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.92 }),
    small_stone: new MeshStandardMaterial({ color: 0x7c8082, roughness: 0.9 }),
    log: new MeshStandardMaterial({ color: 0x4a3321, roughness: 0.9 }),
    clean_water: new MeshStandardMaterial({ color: 0x2c6e8a, roughness: 0.3, metalness: 0.2 }),
    bandage: new MeshStandardMaterial({ color: 0xd8dad6, roughness: 0.85 }),
    other: new MeshStandardMaterial({ color: 0x8b6f47, roughness: 0.85 }),
  };
  private nextDrop = 0;

  constructor(private readonly scene: Scene) {}

  populate(collected: string[], dropped: LooseRecord[]): void {
    for (const id of collected) this.collected.add(id);
    for (const s of gatheringSpots()) if (!this.collected.has(s.id)) this.spawn(s, false);
    for (const d of dropped) this.spawn(d, true);
  }

  private spawn(record: LooseRecord, dropped: boolean): void {
    const key = record.itemId in this.geometries ? record.itemId : 'other';
    const mesh = new Mesh(this.geometries[key], this.materials[key]);
    mesh.position.set(record.x, sampleIslandTerrain(record.x, record.z).height + 0.1, record.z);
    mesh.rotation.y = (record.x * 13 + record.z * 7) % Math.PI;
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.items.push({ ...record, mesh, dropped });
  }

  drop(itemId: string, x: number, z: number): void {
    const n = this.nextDrop++;
    const jitter = (n % 5) * 0.18 - 0.36;
    this.spawn({ id: `drop_${Date.now()}_${n}`, itemId, x: x + jitter, z: z - jitter }, true);
  }

  nearest(pos: Vector3, reach = 1.9): LooseItem | null {
    let best: LooseItem | null = null;
    let bestDist = reach;
    for (const item of this.items) {
      const d = Math.hypot(item.x - pos.x, item.z - pos.z);
      if (d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  take(item: LooseItem): void {
    const i = this.items.indexOf(item);
    if (i < 0) return;
    this.items.splice(i, 1);
    this.scene.remove(item.mesh);
    if (!item.dropped) this.collected.add(item.id);
  }

  droppedRecords(): LooseRecord[] {
    return this.items.filter((i) => i.dropped).map(({ id, itemId, x, z }) => ({ id, itemId, x, z }));
  }

  dispose(): void {
    for (const i of this.items) this.scene.remove(i.mesh);
    this.items.length = 0;
    Object.values(this.geometries).forEach((g) => g.dispose());
    Object.values(this.materials).forEach((m) => m.dispose());
  }
}
