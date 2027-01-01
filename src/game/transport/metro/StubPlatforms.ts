import { Group, Mesh } from 'three';
import { PLATFORM, PLATFORM_TRACK, RAIL_Y, STATIONS } from '../../../data/metroPlan.ts';
import type { Looks } from './looks.ts';
import { Shape } from './shape.ts';

/**
 * Stage 1 of the third and fourth platforms: two stub tracks south of the Central hall, each with a
 * first-floor platform beside it. Not connected to M1 and not in service yet; no trains,
 * stops or passengers use them.
 */
export const STUB = {
  /** Platform 3's middle, in z; platform 4's middle is 20 m further along -z. */
  platform3Z: STATIONS[0].z - 18,
  platform4Z: STATIONS[0].z - 38,
  /** Spacing of the posts that carry each track and platform down to the ground. */
  post: 12,
};

const TOP = PLATFORM.top;
const BED_TOP = RAIL_Y;
const BED_DEPTH = 0.6;

/** Track, platform and posts for one stub: `trackZ` is its rail, `platformZ` the platform's middle. */
function stub(shape: Shape, x0: number, x1: number, trackZ: number, platformZ: number) {
  const W = PLATFORM.halfWidth;
  // The bed carries the rails; two rails on top of it.
  shape.bar(0x6b6760, [x0, BED_TOP - BED_DEPTH / 2, trackZ], [x1, BED_TOP - BED_DEPTH / 2, trackZ], 2.2, BED_DEPTH, 4);
  for (const side of [-0.6, 0.6]) {
    shape.bar(0xa9abad, [x0, BED_TOP + 0.08, trackZ + side], [x1, BED_TOP + 0.08, trackZ + side], 0.12, 0.16, 4);
  }
  // Buffers at both ends of the track.
  for (const x of [x0 + 0.2, x1 - 0.2]) shape.span(0x8a3b2c, x - 0.3, x + 0.3, BED_TOP, BED_TOP + 0.7, trackZ - 0.45, trackZ + 0.45);
  // The platform slab beside its track, its top at the first floor.
  const [a, b] = [platformZ - W, platformZ + W];
  shape.span(0xc8c4b8, x0 + 2, x1 - 2, TOP - 0.22, TOP, a, b);
  shape.span(0x8d8e8b, x0 + 2, x1 - 2, TOP - 1.55, TOP - 0.22, a, b);
  // Posts carry the bed and the slab down to the ground.
  for (let x = x0 + 2; x <= x1 - 2; x += STUB.post) {
    shape.bar(0x7f7d77, [x, 0, trackZ], [x, BED_TOP - BED_DEPTH, trackZ], 1.2, 1.2, 4);
    shape.bar(0x7f7d77, [x, 0, platformZ], [x, TOP - 1.55, platformZ], 1.2, 1.2, 4);
  }
}

/** The stub tracks and platforms, as one mesh. The rails' gauge and the platform width follow M1. */
export function stubPlatforms(looks: Looks): Group {
  const group = new Group();
  group.name = 'StubPlatforms';
  const x0 = STATIONS[0].x - PLATFORM.halfLength;
  const x1 = STATIONS[0].x + PLATFORM.halfLength;
  // Each track lies PLATFORM_TRACK from its platform's middle: track 3 on the lower-z side of platform 3, track 4 on the higher-z side of platform 4.
  const track3 = STUB.platform3Z - PLATFORM_TRACK;
  const track4 = STUB.platform4Z + PLATFORM_TRACK;
  const shape = new Shape();
  stub(shape, x0, x1, track3, STUB.platform3Z);
  stub(shape, x0, x1, track4, STUB.platform4Z);
  group.add(new Mesh(shape.build(), looks.concrete));
  return group;
}
