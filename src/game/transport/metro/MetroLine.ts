/** Line M1 in the world: its viaduct, sea bridge, track, wires, signals and two stations. */
import { CARGO_LINK } from '../../../data/roadPlan.ts';
import { Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import {
  BRIDGE_SPAN, CABLES, CENTRE, CROSSOVERS, FLOOR, HOME_FROM, LINE_LENGTH, M1_RING, PLATFORM, PYLONS, SECTIONS, SOUTH_LOOP, SOUTH_OUT, SOUTH_PLATFORM, SOUTH_SECTIONS, SOUTH_STAIR, STATIONS, STATION_S, TRACK_A, TRACK_B, spread,
} from '../../../data/metroPlan.ts';
import type { RailSim } from '../RailSim.ts';
import type { Block } from '../../vehicles/flight/airspace.ts';
import type { Looks } from './looks.ts';
import { DECK_DROP, frameAt, MetroWay, off, pier } from './MetroWay.ts';
import { MetroStation } from './MetroStation.ts';
import { Shape, type P3 } from './shape.ts';

/** From the middle of the line to the outer face of its deck. */
export const deckHalf = (s: number) => spread(s) + 2.9;
/** The stretch the cables carry. */
export const SLIM = { from: PYLONS[0]! - 35, to: PYLONS[1]! + 35 };
const SEABED = -4;
/** From the rail to the top of the masts that carry the wires. */
const MAST = 7;
/** Top of a station's roof above the ground. */
const ROOF = 19;
/** From the rail to the top of a pylon. */
export const TOWER = 26;

/** Where the ordinary piers stand, as metres along the middle of the line. */
export const PIERS: readonly number[] = (() => {
  const found: number[] = [];
  const fill = (from: number, to: number, every: number) => {
    const n = Math.max(1, Math.round((to - from) / every));
    for (let i = 0; i <= n; i++) found.push(from + ((to - from) * i) / n);
  };
  fill(STATION_S[0] + 47, SLIM.from, 25);
  fill(SLIM.to, STATION_S[1] - 47, 25);
  // A pier that would stand in the cargo road moves along the line to the nearest clear place.
  const inRoad = (s: number) => {
    const { x, z } = frameAt(CENTRE, s);
    return Math.hypot(Math.max(CARGO_LINK.minX - x, 0, x - CARGO_LINK.maxX), Math.max(CARGO_LINK.minZ - z, 0, z - CARGO_LINK.maxZ)) < 3.2;
  };
  return found.map((s) => {
    for (let off = 0; ; off += 0.5) {
      if (!inRoad(s - off)) return s - off;
      if (!inRoad(s + off)) return s + off;
    }
  });
})();

/** What an aircraft can fly into: the deck and its wires, the stays and pylons over it, and the stations' roofs. */
export function flightHazards(): Block[] {
  const blocks: Block[] = [];
  const EVERY = 4;
  for (let s = STATION_S[0]; s < STATION_S[1]; s += EVERY) {
    const f = frameAt(CENTRE, s);
    const half = deckHalf(s);
    // The deck runs askew, so its box is that of a slice of it.
    const [rx, rz] = [Math.abs(Math.cos(f.yaw)) * half + Math.abs(Math.sin(f.yaw)) * (EVERY / 2), Math.abs(Math.sin(f.yaw)) * half + Math.abs(Math.cos(f.yaw)) * (EVERY / 2)];
    // The stays come down in a straight line from the crown of the nearer pylon.
    const off = Math.min(...PYLONS.map((p) => Math.abs(p - s)));
    const last = CABLES.at(-1)!;
    const up = Math.max(MAST, off < last ? TOWER * (1 - off / last) : 0);
    blocks.push({ minX: f.x - rx, maxX: f.x + rx, minZ: f.z - rz, maxZ: f.z + rz, y0: f.y - 4, y1: f.y + up });
  }
  for (const s of PYLONS) {
    const f = frameAt(CENTRE, s);
    const out = deckHalf(s) + 2.5;
    blocks.push({ minX: f.x - out, maxX: f.x + out, minZ: f.z - 2.5, maxZ: f.z + 2.5, y0: 0, y1: f.y + TOWER + 1 });
  }
  for (const { x, z } of STATIONS) blocks.push({ minX: x - 40, maxX: x + 40, minZ: z - 11, maxZ: z + 11, y0: 5, y1: ROOF });
  return blocks;
}

export class MetroLine {
  readonly group = new Group();
  readonly way: MetroWay;
  readonly stations: MetroStation[];
  private readonly lamps: { material: MeshBasicMaterial; section: number }[] = [];
  private readonly southLamps: { material: MeshBasicMaterial; section: number }[] = [];

  constructor(looks: Looks) {
    this.group.name = 'MetroM1';
    this.way = new MetroWay(looks, {
      centre: CENTRE, from: 0.5, to: LINE_LENGTH - 0.5, half: deckHalf, tracks: [TRACK_A, TRACK_B, SOUTH_OUT], links: CROSSOVERS,
      gaps: STATION_S.map((s) => ({ from: Math.max(0, s - 40), to: Math.min(LINE_LENGTH, s + 40) })), slim: SLIM,
    });
    this.group.add(this.way.group);
    this.stations = STATIONS.map((plan, i) => new MetroStation(looks, plan, STATIONS[1 - i]!.name));
    for (const station of this.stations) this.group.add(station.group);
    this.bridge(looks);
    this.signals(looks);
    this.southTrack(looks);
  }

  /** The south shuttle's supports and signals: it stands on its own piers south of the hall. */
  private southTrack(looks: Looks) {
    const stone = new Shape();
    for (let s = 6; s < SOUTH_OUT.total - 4; s += 14) {
      const f = frameAt(SOUTH_OUT, s);
      // Up under the bed, so the support meets the track rather than stopping short of it.
      pier(stone, f, -DECK_DROP + 0.2, 0, 1.8);
    }
    // The south platform: a slab on its own columns, and a stair sloping down to the ground at its far end.
    const [cx, cz] = [STATIONS[0].x, STATIONS[0].z];
    const vMid = (SOUTH_PLATFORM.v0 + SOUTH_PLATFORM.v1) / 2;
    const vWidth = SOUTH_PLATFORM.v1 - SOUTH_PLATFORM.v0;
    const piers = new Mesh(stone.build(), looks.concrete);
    piers.castShadow = piers.receiveShadow = true;
    this.group.add(piers);
    const platform = new Shape();
    platform.bar(0xc8c4b8, [cx - PLATFORM.halfLength, PLATFORM.top - 0.4, cz + vMid], [cx + PLATFORM.halfLength, PLATFORM.top - 0.4, cz + vMid], vWidth, 0.8, 4);
    for (let u = -PLATFORM.halfLength + 4; u < PLATFORM.halfLength; u += 14) {
      platform.bar(0x7f7d77, [cx + u, 0, cz + vMid], [cx + u, PLATFORM.top - 0.8, cz + vMid], 1.4, 1.4, 8);
    }
    const stairU = (SOUTH_STAIR.u0 + SOUTH_STAIR.u1) / 2;
    platform.bar(0xb9b4a6, [cx + stairU, PLATFORM.top - 0.2, cz + SOUTH_STAIR.top], [cx + stairU, FLOOR, cz + SOUTH_STAIR.foot], SOUTH_STAIR.u1 - SOUTH_STAIR.u0, 0.3, 4);
    const deck = new Mesh(platform.build(), looks.concrete);
    deck.castShadow = deck.receiveShadow = true;
    this.group.add(deck);
    const post = new Shape();
    const bulb = new SphereGeometry(0.17, 10, 8);
    for (const section of SOUTH_SECTIONS) {
      const f = frameAt(SOUTH_OUT, Math.min(SOUTH_OUT.total, section.from));
      const v = -2.6;
      post.bar(0x3e444c, off(f, v, -DECK_DROP), off(f, v, 2.6), 0.14, 0.14, 8);
      const material = new MeshBasicMaterial({ color: 0x2ee05a, toneMapped: false });
      const lamp = new Mesh(bulb, material);
      const [x, y, z] = off(f, v, 3.15);
      lamp.position.set(x, y, z);
      this.group.add(lamp);
      this.southLamps.push({ material, section: SOUTH_SECTIONS.indexOf(section) });
    }
    this.group.add(new Mesh(post.build(), looks.metal));
  }

  private bridge(looks: Looks) {
    const stone = new Shape();
    const steel = new Shape();
    const lamp = new Shape();
    for (const s of PIERS) {
      const f = frameAt(CENTRE, s);
      const wet = s > BRIDGE_SPAN.from && s < BRIDGE_SPAN.to;
      const under = -DECK_DROP - (s < SLIM.from - 1 || s > SLIM.to + 1 ? 2 : 1.5);
      pier(stone, f, under, wet ? SEABED : 0, deckHalf(s) * 0.72);
      // Fenders and a footing at the waterline.
      if (wet) stone.bar(0x7f7d77, [f.x, SEABED, f.z], [f.x, 0.4, f.z], 5.4, 5.4, 12);
    }
    for (const s of PYLONS) {
      const f = frameAt(CENTRE, s);
      const deck = -DECK_DROP;
      const out = deckHalf(s) + 1.3;
      const footY = SEABED - f.y;
      stone.bar(0x7f7d77, off(f, 0, footY), off(f, 0, 1 - f.y), 19, 9, 16);
      for (const side of [-1, 1]) {
        // Legs lean in from the footing to the crown, passing outside the deck.
        const leg = (up: number) => {
          const t = (up - (1 - f.y)) / (TOWER - (1 - f.y));
          return side * (t < 0.42 ? out + (0.42 - t) * 2.2 : out - (t - 0.42) * (out - 1.1) * 1.72);
        };
        const heights = [1 - f.y, deck - 1.6, deck + 6, TOWER * 0.55, TOWER * 0.78, TOWER];
        for (let i = 1; i < heights.length; i++) {
          const [a, b] = [heights[i - 1]!, heights[i]!];
          stone.bar(0xd2d1cb, off(f, leg(a), a), off(f, leg(b), b), 1.7 - i * 0.13, 2.3 - i * 0.16);
        }
        // Stays: a fan down to the edge of the deck, both ways.
        CABLES.forEach((reach, i) => {
          const up = TOWER * 0.62 + i * 2.1;
          for (const way of [-1, 1]) {
            const g = frameAt(CENTRE, s + way * reach);
            steel.bar(0xe6e8ea, off(f, leg(up), up), off(g, side * (deckHalf(g.s) + 0.3), deck + 0.1), 0.13, 0.13, 6);
            steel.span(0x5b636c, ...around(off(g, side * (deckHalf(g.s) + 0.3), deck + 0.05), 0.22));
          }
        });
      }
      const beam = (y: number, half: number, deep: number) => stone.bar(0xc6c5bf, off(f, -half, y), off(f, half, y), 1.5, deep);
      beam(deck - 2.4, out + 0.5, 1.5);
      beam(TOWER - 0.9, 1.5, 2.4);
      lamp.span(0xff3b2e, ...around(off(f, 0, TOWER + 0.7), 0.24));
    }
    // Lamps down the edge of the bridge.
    for (let s = BRIDGE_SPAN.from; s < BRIDGE_SPAN.to; s += 13) for (const side of [-1, 1]) {
      const f = frameAt(CENTRE, s);
      lamp.span(0xffd999, ...around(off(f, side * (deckHalf(s) + 0.06), -DECK_DROP + 0.32), 0.09));
    }
    const add = (shape: Shape, material: typeof looks.concrete | typeof looks.lamp, shadow: boolean) => {
      const mesh = new Mesh(shape.build(), material);
      mesh.castShadow = mesh.receiveShadow = shadow;
      this.group.add(mesh);
    };
    add(stone, looks.concrete, true);
    add(steel, looks.metal, false);
    add(lamp, looks.lamp, false);
  }

  /** A signal at the start of every section, on the outside of its track. */
  private signals(looks: Looks) {
    const post = new Shape();
    const bulb = new SphereGeometry(0.17, 10, 8);
    const out = HOME_FROM;
    SECTIONS.forEach((section, n) => {
      const home = section.from >= out && section.from < M1_RING.total;
      const s = Math.min(LINE_LENGTH, Math.max(0, home ? LINE_LENGTH - (section.from - out) : section.from));
      const f = frameAt(CENTRE, s);
      const side = home ? 1 : -1;
      const v = side * (deckHalf(s) - 0.55);
      post.bar(0x3e444c, off(f, v, -DECK_DROP), off(f, v, 2.6), 0.14, 0.14, 8);
      post.span(0x14161a, ...around(off(f, v, 3.05), 0.3, 0.55));
      const material = new MeshBasicMaterial({ color: 0x2ee05a, toneMapped: false });
      const lamp = new Mesh(bulb, material);
      // Facing the train that comes to it.
      const ahead = home ? 0.26 : -0.26;
      const [x, y, z] = off(f, v, 3.15);
      lamp.position.set(x + Math.sin(f.yaw) * ahead, y, z + Math.cos(f.yaw) * ahead);
      this.group.add(lamp);
      this.lamps.push({ material, section: n });
    });
    this.group.add(new Mesh(post.build(), looks.metal));
  }

  update(sim: RailSim) {
    const busy = SECTIONS.map((section) => sim.occupant(section, M1_RING) !== null);
    for (const { material, section } of this.lamps) {
      const next = busy[(section + 1) % busy.length];
      material.color.setHex(busy[section] || !sim.live ? 0xff2d20 : next ? 0xffb21f : 0x2ee05a);
    }
    for (const { material, section } of this.southLamps) {
      const busy = sim.occupant(SOUTH_SECTIONS[section]!, SOUTH_LOOP) !== null;
      material.color.setHex(busy || !sim.live ? 0xff2d20 : 0x2ee05a);
    }
  }
}

const around = ([x, y, z]: P3, half: number, high = half): [number, number, number, number, number, number] => [x - half, x + half, y - high, y + high, z - half, z + half];
