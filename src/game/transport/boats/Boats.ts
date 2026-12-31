import { Group, Vector3 } from 'three';
import { BERTHS, type Berth } from '../../../data/moorings.ts';
import { overlap, type Footprint } from '../../vehicles/footprint.ts';
import { ALL_LAND, BRIDGE, BRIDGE_CORNERS } from '../../world/land.ts';
import { atRest, CRAFT, edge, move, sail, type CraftSpec, type Helm, type Hull } from './handling.ts';
import { craftModel, HELM } from './models.ts';
import { Wake } from './Wake.ts';
import { Waters } from './Waters.ts';

/** How far from the hull a player can step aboard, and how far they can step off. */
const STEP_ABOARD = 2.6;
const STEP_ASHORE = 4;
/** She must have lost her way before anybody steps off, m/s. */
const STEPPING_SPEED = 2;
const VIEWS = [1, 1.7];

type Spot = { x: number; y: number; z: number };
type Craft = {
  berth: Berth; spec: CraftSpec; hull: Hull; group: Group; edge: [number, number][];
  /** Height, pitch and roll on the water, and the lean and trim that come from the way she is driven. */
  y: number; pitch: number; roll: number; lean: number; trim: number;
};
const inside = (x: number, z: number, land: (typeof ALL_LAND)[number]) => x >= land.minX && x <= land.maxX && z >= land.minZ && z <= land.maxZ;

/** The boats a player can take out: at their berths, under way, and wherever they were left. */
export class Boats {
  readonly group = new Group();
  readonly crafts: readonly Craft[];
  /** The one the player is at the helm of. */
  driving: Craft | null = null;
  /** Where the player stepped aboard: a game saved at sea resumes there. */
  safeSpot: Spot | null = null;
  private waters: Waters | null = null;
  private readonly wake = new Wake();
  private view = 0;
  private readonly helm = new Vector3();

  constructor(private readonly water: (x: number, z: number, time: number) => number) {
    this.group.name = 'Boats';
    this.crafts = BERTHS.map((berth) => {
      const spec = CRAFT[berth.kind];
      const group = craftModel(berth.kind);
      this.group.add(group);
      return { berth, spec, hull: atRest(berth.x, berth.z, berth.yaw), group, edge: edge(spec), y: water(berth.x, berth.z, 0), pitch: 0, roll: 0, lean: 0, trim: 0 };
    });
    this.group.add(this.wake.mesh);
    this.crafts.forEach((craft) => this.place(craft));
  }

  get riding(): boolean { return this.driving !== null; }
  /** Speed ahead, m/s. */
  get speed(): number { return this.driving?.hull.ahead ?? 0; }
  get name(): string { return this.driving?.spec.name ?? ''; }

  /** What the camera may not go into beside a boat. */
  get bodies() { return this.crafts.map((c) => ({ ...print(c), height: c.spec.halfLength > 5 ? 3.2 : 0.8 })); }

  /** The boat within a step of somebody on foot. */
  near(at: Spot): Craft | null {
    if (at.y > 1.2) return null;
    let best: Craft | null = null;
    let least = STEP_ABOARD;
    for (const craft of this.crafts) {
      const away = this.away(craft, at.x, at.z);
      if (away < least) [best, least] = [craft, away];
    }
    return best;
  }

  /** Metres from a point to a boat's side, taking the hull as a box. */
  private away({ hull, spec }: Craft, x: number, z: number): number {
    const [sin, cos] = [Math.sin(hull.yaw), Math.cos(hull.yaw)];
    const [dx, dz] = [x - hull.x, z - hull.z];
    return Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - spec.halfWidth), Math.max(0, Math.abs(dx * sin + dz * cos) - spec.halfLength));
  }

  board(craft: Craft, from: Spot) {
    this.driving = craft;
    this.safeSpot = { x: from.x, y: from.y, z: from.z };
    this.view = 0;
  }

  /** Steps off onto the nearest place to stand beside her. Gives the reason when there is none. */
  leave(stands: (x: number, z: number) => boolean): { x: number; z: number } | 'moving' | 'at sea' {
    const craft = this.driving;
    if (!craft) return 'at sea';
    if (Math.hypot(craft.hull.ahead, craft.hull.side) > STEPPING_SPEED) return 'moving';
    const spot = this.ashore(craft, stands);
    if (!spot) return 'at sea';
    Object.assign(craft.hull, { ahead: 0, side: 0, spin: 0, power: 0 });
    this.driving = this.safeSpot = null;
    return spot;
  }

  private ashore({ hull, spec, edge: spots }: Craft, stands: (x: number, z: number) => boolean) {
    const [sin, cos] = [Math.sin(hull.yaw), Math.cos(hull.yaw)];
    for (let out = 0.6; out <= STEP_ASHORE; out += 0.4) {
      let best: { x: number; z: number } | null = null;
      let least = Infinity;
      for (const [left, ahead] of spots) {
        // Straight out from the sides, and forward over the bow.
        for (const [l, a] of [[left + Math.sign(left || 1) * out, ahead], [left, ahead + Math.sign(ahead) * out]] as const) {
          const [x, z] = [hull.x + a * sin + l * cos, hull.z + a * cos - l * sin];
          const far = Math.hypot(l, a + spec.halfLength * 0.3);
          // The road bridge has rails and traffic; nobody climbs onto it.
          if (far >= least || [...BRIDGE, ...BRIDGE_CORNERS].some((b) => inside(x, z, b)) || !stands(x, z)) continue;
          [best, least] = [{ x, z }, far];
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Outside from near or from far. */
  cycleView() { this.view = (this.view + 1) % VIEWS.length; }

  /** For the camera, which goes round the whole boat. */
  get vehicle() {
    const { hull, spec, y } = this.driving!;
    return { x: hull.x, z: hull.z, yaw: hull.yaw, y: y + (spec.halfLength > 5 ? 0.6 : -1), reach: (spec.halfLength > 5 ? 1.05 : 0.48) * VIEWS[this.view]! };
  }

  /** Where the player is at the helm. */
  get seat() {
    const at = HELM[this.driving!.berth.kind];
    this.driving!.group.updateMatrixWorld();
    const { x, y, z } = this.helm.set(at.x, at.y, at.z).applyMatrix4(this.driving!.group.matrixWorld);
    return { place: { x, y, z }, yaw: this.driving!.hull.yaw, seated: at.seated };
  }

  /** `ferry` is the ferry's hull where it is now; `calm` is for whoever asked for less motion. */
  update(dt: number, time: number, helm: Helm, ferry: Footprint, light: number, calm = false) {
    this.waters ??= this.driving ? new Waters() : null;
    const step = 1 / 40;
    for (const craft of this.crafts) {
      if (craft === this.driving) {
        const others = [ferry, ...this.crafts.filter((c) => c !== craft).map(print)].filter((o) => Math.hypot(o.x - craft.hull.x, o.z - craft.hull.z) < 60);
        const hits = (x: number, z: number, yaw: number) => this.hits(craft, x, z, yaw, others);
        for (let left = dt; left > 1e-6; left -= step) {
          const part = Math.min(step, left);
          sail(craft.hull, craft.spec, helm, part);
          move(craft.hull, craft.spec, part, hits);
        }
      } else if (overlap(print(craft), ferry) > 0) {
        // The ferry is moved to whichever island the player is on, and does not steer round a boat
        // left in its way: that boat goes back to its own berth.
        craft.hull = atRest(craft.berth.x, craft.berth.z, craft.berth.yaw);
      }
      this.float(craft, dt, time, calm);
      this.place(craft);
    }
    const craft = this.driving;
    const stern = craft && { x: craft.hull.x - Math.sin(craft.hull.yaw) * craft.spec.halfLength, z: craft.hull.z - Math.cos(craft.hull.yaw) * craft.spec.halfLength, yaw: craft.hull.yaw, speed: craft.hull.ahead };
    this.wake.update(dt, stern, craft?.spec.halfWidth ?? 1, (x, z) => this.water(x, z, time), light);
  }

  /** How many spots round the hull, or other boats, are in something at a pose. */
  private hits({ spec, edge: spots }: Craft, x: number, z: number, yaw: number, others: Footprint[]): number {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    let found = 0;
    for (const [left, ahead] of spots) if (this.waters!.blocks(x + ahead * sin + left * cos, z + ahead * cos - left * sin, spec.height)) found++;
    const own = { x, z, yaw, halfWidth: spec.halfWidth * 0.9, halfLength: spec.halfLength * 0.95 };
    // Counted by depth, so that boats that are into each other can always part.
    for (const other of others) found += Math.max(0, overlap(own, other)) * 10;
    return found;
  }

  /** Lies on the waves under her: a long, heavy hull bridges the short ones and answers late. */
  private float(craft: Craft, dt: number, time: number, calm: boolean) {
    const { hull, spec } = craft;
    const [sin, cos] = [Math.sin(hull.yaw), Math.cos(hull.yaw)];
    const at = (left: number, ahead: number) => this.water(hull.x + ahead * sin + left * cos, hull.z + ahead * cos - left * sin, time);
    const [l, w] = [spec.halfLength * 0.7, spec.halfWidth * 0.8];
    const [bow, stern, left, right] = [at(0, l), at(0, -l), at(w, 0), at(-w, 0)];
    const ease = 1 - Math.exp(-dt * (spec.halfLength > 5 ? 1.8 : 7));
    craft.y += ((bow + stern + left + right) / 4 - craft.y) * ease;
    craft.pitch += (Math.atan2(stern - bow, 2 * l) - craft.pitch) * ease;
    craft.roll += (Math.atan2(left - right, 2 * w) - craft.roll) * ease;
    // A fast boat lifts her bow and leans into the turn; a ship leans out of it, a little.
    const run = hull.ahead / spec.top;
    const light = spec.halfLength < 5;
    const trim = calm ? 0 : light ? -0.075 * Math.max(0, run) - 0.05 * hull.power * (1 - Math.abs(run)) : -0.008 * hull.power;
    const lean = calm ? 0 : light ? -hull.spin * Math.max(0, hull.ahead) * 0.032 : hull.spin * hull.ahead * 0.035;
    const settle = 1 - Math.exp(-dt * (light ? 4 : 1.2));
    craft.trim += (trim - craft.trim) * settle;
    craft.lean += (Math.max(-0.4, Math.min(0.4, lean)) - craft.lean) * settle;
  }

  private place({ group, hull, spec, y, pitch, roll, trim, lean }: Craft) {
    // She turns about a spot well aft, so that the stern does not dig in.
    group.position.set(hull.x, y + Math.max(0, -trim) * spec.halfLength * 0.85, hull.z);
    group.rotation.set(pitch + trim, hull.yaw, roll + lean);
  }
}

const print = ({ hull, spec }: Craft): Footprint => ({ x: hull.x, z: hull.z, yaw: hull.yaw, halfWidth: spec.halfWidth * 0.9, halfLength: spec.halfLength * 0.95 });
