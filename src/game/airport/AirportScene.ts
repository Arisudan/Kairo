/**
 * The airport as it is seen: puts the parts in this folder together, and decides when. Nothing is
 * made until the viewer comes near; then one part is built each frame. Small things are drawn
 * only from close to, and all of it goes once the haze would hide it.
 */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { PARKED_VEHICLES, TERMINAL, TOWER } from '../../data/airportPlan.ts';
import { markings, paving } from './airfieldGround.ts';
import { Bridges } from './bridges.ts';
import { Parts } from './build.ts';
import { hangars, services, tower, trees } from './landmarks.ts';
import { hallAt, ROOFS, roofUnder } from './roofline.ts';
import { surfaces, type Surfaces } from './surfaces.ts';
import { GALLERY, interior, shell, walls } from './terminal.ts';
import { shape } from './vehicles.ts';

/** Metres from the airport at which building starts, and at which each layer is no longer drawn. */
export const BUILD_WITHIN = 540;
const DRAW_WITHIN = 1000;
const DETAIL_WITHIN = 420;

type Place = { x: number; y?: number; z: number };

/** Metres from a place to the terminal and its stands. */
const away = (p: Place) => Math.hypot(Math.max(0, TERMINAL.minX - 30 - p.x, p.x - TERMINAL.maxX - 70), Math.max(0, -760 - p.z, p.z + 590));

/** Inside the walls, and under the roof. */
export function indoors(p: Place, margin = 0) {
  return p.x > TERMINAL.minX - margin && p.x < TERMINAL.maxX + margin && p.z > TERMINAL.minZ - margin && p.z < TERMINAL.maxZ + margin &&
    (p.y ?? 0) < roofUnder(hallAt(p.x), p.x, p.z);
}

export class AirportScene {
  readonly group = new Group();
  /** Walls above the sill, the roofs and the gallery: lifted away to look down on someone inside. */
  readonly upper = new Group();
  /** What the follow camera keeps out of, as tall as the building itself. Never drawn. */
  readonly cameraRoots: Object3D[];
  private readonly detail = new Group();
  private surfaces: Surfaces | null = null;
  private bridges: Bridges | null = null;
  private queue: (() => void)[];
  private hour = -1;

  /** `low` is for phones. `ready` is called with the materials, to dress what moves. */
  constructor(private readonly low = false, ready: (s: Surfaces) => void = () => {}) {
    this.group.name = 'Airport';
    this.upper.name = 'TerminalUpper';
    this.detail.name = 'AirportDetail';
    this.group.add(this.upper, this.detail);
    const s = () => (this.surfaces ??= surfaces(this.low));
    this.queue = [
      () => void s(),
      ...ROOFS.map((hall) => () => shell(s(), hall, this.upper, true)),
      ...ROOFS.map((hall) => () => walls(s(), hall, this.group, this.upper)),
      () => interior(s(), this.detail, this.upper),
      () => paving(s(), this.group),
      () => markings(s(), this.detail),
      () => { this.bridges = new Bridges(s()); this.group.add(this.bridges.group); },
      () => { tower(s(), this.group); hangars(s(), this.group); },
      () => services(s(), this.detail),
      () => { trees(s(), this.detail, this.upper); this.standing(s()); },
      () => ready(s()),
    ];
    this.cameraRoots = cameraWalls();
  }

  get built() {
    return this.queue.length === 0;
  }

  /** Vehicles that never move, drawn together. */
  private standing(s: Surfaces) {
    const parts = new Parts();
    for (const { kind, x, z, yaw } of PARKED_VEHICLES) shape(s, parts.place(x, 0.17, z, yaw), kind);
    parts.build(this.detail, 'Standing_');
  }

  /** On phones only the roofs, bridges and vehicles throw shadows, not every bar of the glazing. */
  private lighten() {
    if (!this.low) return;
    this.group.traverse((o) => {
      if (/^(Facade|Walls|Gallery|Hall|Services|Hangar)_/.test(o.name)) o.castShadow = false;
    });
  }

  /** Builds whatever is left at once, for tests. */
  finish() {
    for (const step of this.queue.splice(0)) step();
    this.lighten();
    return this;
  }

  /** `docked` says, for gates A to C, whether an aircraft is standing there. */
  update(dt: number, person: Place, eye: Place, docked: readonly boolean[], hour: number) {
    const distance = Math.min(away(eye), away(person));
    if (this.queue.length && distance < BUILD_WITHIN) {
      this.queue.shift()!();
      if (!this.queue.length) this.lighten();
    }
    this.group.visible = distance < DRAW_WITHIN;
    this.detail.visible = distance < DETAIL_WITHIN;
    // Someone inside, watched from outside.
    this.upper.visible = !(indoors({ x: person.x, z: person.z }, 1) && !indoors(eye, 0.2));
    this.bridges?.update(dt, docked);
    if (this.surfaces && Math.abs(hour - this.hour) > 0.04) this.surfaces.setHour((this.hour = hour));
  }
}

function cameraWalls(): Mesh[] {
  const unseen = new MeshBasicMaterial();
  const block = (name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const mesh = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), unseen);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.name = `BLD_${name}`;
    mesh.visible = false;
    mesh.updateMatrixWorld();
    return mesh;
  };
  const { minX, maxX, minZ, maxZ } = TERMINAL;
  return [
    block('TerminalNorth', minX, maxX, 0, 13, minZ - 0.2, minZ + 0.2),
    block('TerminalSouth', minX, maxX, 0, 13, maxZ - 0.2, maxZ + 0.2),
    block('TerminalWest', minX - 0.2, minX + 0.2, 0, 11, minZ, maxZ),
    block('TerminalEast', maxX - 0.2, maxX + 0.2, 0, 11, minZ, maxZ),
    block('Gallery', minX, maxX, GALLERY.y - 0.7, GALLERY.y + 0.1, minZ, minZ + GALLERY.depth),
    block('TowerShaft', TOWER.x - 2.4, TOWER.x + 2.4, 0, 33, TOWER.z - 2.4, TOWER.z + 2.4),
  ];
}
