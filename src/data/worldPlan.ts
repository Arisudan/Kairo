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
    points: [[-135, 0], [-118, 14], [-96, 4], [-74, 8], [-52, 18], [-29, 13], [-8, 5], [14, 12],
      [33, 17], [50, 9], [62, 0]],
  },
  {
    island: 'main_city',
    side: 'north',
    points: [[-300, 0], [-268, 7], [-226, 12], [-190, 5], [-141, 14], [-96, 9], [-71, 17], [-48, 8],
      [-22, 5], [4, 13], [27, 21], [49, 12], [70, 4], [95, 10], [121, 18], [146, 8], [190, 13], [225, 6], [250, 0]],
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
  // The island keeps its west shore south of the pier clear, where the ferry comes in.
  { island: 'contributor_island', side: 'west', points: [[81.6, 0], [86, 4], [92, 5], [99.5, 0]] },
  { island: 'contributor_island', side: 'north', points: [[373.2, 0], [380, 6], [388, 4], [397, 9], [405, 5], [411.6, 0]] },
  { island: 'contributor_island', side: 'east', points: [[81.6, 0], [87, 7], [95, 4], [103, 8], [111, 0]] },
  { island: 'contributor_island', side: 'south', points: [[373.2, 0], [381, 5], [390, 9], [399, 4], [406, 6], [411.6, 0]] },
];
