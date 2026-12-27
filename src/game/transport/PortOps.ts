/**
 * The quay cranes of the cargo port. While a goods train stands at the quay, the crane over each
 * wagon lifts its container across to the ship; wagons are loaded again back at the yard.
 */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { GOODS_Z, SHIP_Z } from '../../data/portPlan.ts';
import type { RailSim, Train } from './RailSim.ts';

/** Seconds for one container: down, up, across, down into the ship and back. */
export const LIFT = 8;
const BEAM = 14;
const WAGON_TOP = 2.2;

export type Wagon = { train: Train; x: number; cargo: { visible: boolean } };

type Crane = { x: number; trolley: Group; cable: Mesh; load: Mesh; t: number; from: number; wagon: Wagon | null };

const paint = (color: number) => new MeshStandardMaterial({ color, roughness: 0.7 });
const box = (w: number, h: number, d: number, material: MeshStandardMaterial) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.castShadow = true;
  return mesh;
};

export class PortOps {
  readonly group = new Group();
  /** The crane legs, to walk and drive round. */
  readonly solids: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private readonly cranes: Crane[] = [];
  private readonly wagons: Wagon[] = [];

  /** `xs` are where the wagons of a train standing at the quay come to rest. */
  constructor(xs: readonly number[]) {
    this.group.name = 'PortCranes';
    const yellow = paint(0xe6b832);
    const dark = paint(0x33373d);
    const north = SHIP_Z - 4;
    const south = GOODS_Z[0]! + 7;
    for (const x of xs) {
      for (const z of [south, -418]) {
        for (const side of [-4.6, 4.6]) {
          const leg = box(0.7, BEAM, 0.7, yellow);
          leg.position.set(x + side, BEAM / 2, z);
          this.group.add(leg);
          this.solids.push({ minX: x + side - 0.4, maxX: x + side + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
        }
        const tie = box(10, 0.6, 0.8, yellow);
        tie.position.set(x, BEAM - 0.6, z);
        this.group.add(tie);
      }
      const beam = box(1.4, 1, south - north, yellow);
      beam.position.set(x, BEAM + 0.3, (south + north) / 2);
      const trolley = new Group();
      const cab = box(2.4, 1.2, 2.4, dark);
      const cable = box(0.12, 1, 0.12, dark);
      const load = box(2.6, 2.4, 9, paint(0xc4452f));
      trolley.add(cab, cable, load);
      trolley.position.set(x, BEAM - 0.6, GOODS_Z[0]!);
      this.group.add(beam, trolley);
      this.cranes.push({ x, trolley, cable, load, t: 0, from: GOODS_Z[0]!, wagon: null });
      this.pose(this.cranes[this.cranes.length - 1]!, 0, false);
    }
  }

  watch(wagon: Wagon) {
    this.wagons.push(wagon);
  }

  /** Puts a crane's hook `low` metres above the ground with or without a container on it. */
  private pose(crane: Crane, low: number, loaded: boolean) {
    const drop = crane.trolley.position.y - low;
    crane.cable.scale.y = drop;
    crane.cable.position.y = -drop / 2;
    crane.load.position.y = -drop;
    crane.load.visible = loaded;
  }

  update(dt: number, sim: RailSim) {
    // Back at the yard, the wagons are filled again.
    for (const wagon of this.wagons) {
      if (wagon.train.phase === 'dwell' && wagon.train.stop === 0) wagon.cargo.visible = true;
    }
    this.cranes.forEach((crane) => {
      if (!crane.wagon) {
        const wagon = this.wagons.find((w) => w.cargo.visible && w.train.stop === 1 && w.train.phase === 'dwell'
          && Math.abs(w.x - crane.x) < 1.5);
        if (!wagon) return;
        crane.wagon = wagon;
        crane.from = GOODS_Z[Number(wagon.train.plan.id.slice(-1))]!;
        crane.t = 0;
        sim.hold(wagon.train);
      }
      const wagon = crane.wagon;
      crane.t += dt / LIFT;
      const t = Math.min(1, crane.t);
      const top = BEAM - 3.5;
      // Lower to the wagon, lift, run out over the ship, set down, come back.
      const part = (a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
      const out = part(0.3, 0.55) - part(0.8, 1);
      crane.trolley.position.z = crane.from + (SHIP_Z - crane.from) * out;
      const low = t < 0.15 ? top + (WAGON_TOP - top) * part(0, 0.15)
        : t < 0.6 ? WAGON_TOP + (top - WAGON_TOP) * part(0.15, 0.3)
          : top + (3 - top) * (part(0.55, 0.7) - part(0.72, 0.85));
      const loaded = t >= 0.15 && t < 0.7;
      if (t >= 0.15) wagon.cargo.visible = false;
      this.pose(crane, low, loaded);
      if (t >= 1) crane.wagon = null;
    });
  }

  /** True while any crane is over a wagon of the train. */
  busy(train: Train) {
    return this.cranes.some((c) => c.wagon?.train === train && c.t < 0.35);
  }
}
