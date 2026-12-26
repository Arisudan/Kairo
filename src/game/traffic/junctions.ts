/** The signalled junctions and crossings on the main road. */
import type { Junction } from './signals.ts';

const ROAD = { minZ: -48.25, maxZ: -38.05 };
const usual = { green: 9, yellow: 3, allRed: 1.5, walk: 10 };

export const JUNCTIONS: readonly Junction[] = [
  { id: 'hospital_corner', box: { minX: -42.25, maxX: -32.05, ...ROAD }, approaches: ['west', 'east', 'south', 'north'], timing: usual },
  { id: 'quarter_side_street', box: { minX: 12.3, maxX: 18, ...ROAD }, approaches: ['west', 'east', 'north'], timing: usual },
  { id: 'port', box: { minX: 100, maxX: 117, ...ROAD }, approaches: ['west', 'east', 'north'], timing: usual },
  // A pedestrian crossing from the car park side to the terminal doors.
  { id: 'airport_crossing', box: { minX: 6.5, maxX: 9.5, minZ: -148.25, maxZ: -138.05 }, approaches: ['west', 'east'], timing: { ...usual, green: 14 } },
];
