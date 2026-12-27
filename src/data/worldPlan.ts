/**
 * The irregular coastline, in metres. The districts stand on the rectangles in
 * `game/world/land.ts`; these capes and coves are walkable shore beyond their seaward edges.
 *
 * Each point is [position along the edge, how far the shore reaches out from it], with
 * straight coast between points. Profiles start and end at 0 so the corners stay closed.
 */
export type ShoreSide = 'north' | 'south' | 'east' | 'west';

export type ShorePlan = {
  island: 'main_city' | 'contributor_island';
  side: ShoreSide;
  /** The edge it grows from, where that is not the outermost land (the airfield sticks out further). */
  base?: number;
  points: readonly (readonly [number, number])[];
};

export const COASTLINE: readonly ShorePlan[] = [
  {
    island: 'main_city',
    side: 'west',
    base: -115,
    points: [[-14, 0], [-8, 5], [14, 12], [33, 17], [50, 9], [62, 0]],
  },
  // Beyond the west park, whose land juts out from the west coast.
  {
    island: 'main_city',
    side: 'west',
    base: -227,
    points: [[-126, 0], [-104, 9], [-76, 4], [-48, 11], [-14, 0]],
  },
  {
    island: 'main_city',
    side: 'north',
    points: [[-860, 0], [-790, 14], [-690, 8], [-600, 21], [-505, 9], [-410, 17], [-300, 7], [-226, 12], [-141, 14],
      [-71, 17], [-22, 5], [27, 21], [95, 10], [190, 13], [285, 22], [390, 9], [480, 16], [570, 7], [660, 0]],
  },
  {
    island: 'main_city',
    side: 'east',
    base: 170,
    points: [[-135, 0], [-124, 14], [-102, 9], [-79, 5], [-55, 13], [-30, 9], [-12, 0]],
  },
  {
    island: 'main_city',
    side: 'south',
    points: [[-115, 0], [-99, 10], [-82, 15], [-63, 7], [-45, 4], [-24, 12], [-3, 16], [17, 9],
      [33, 5], [45, 8], [55.8, 0]],
  },
  // The bridge comes ashore on the island's west side, and south of the pier the ferry does.
  { island: 'contributor_island', side: 'west', points: [[95.4, 0], [96.6, 3], [98, 5], [99.5, 0]] },
  // Its north side runs straight into the airstrip's apron.
  { island: 'contributor_island', side: 'east', points: [[81.6, 0], [87, 7], [95, 4], [103, 8], [111, 0]] },
  { island: 'contributor_island', side: 'south', points: [[373.2, 0], [381, 5], [390, 9], [399, 4], [406, 6], [411.6, 0]] },
];
