/** The signalled junctions and crossings on the main road. */
import { FORECOURT, HOSPITAL_CORNER, PORT_CORNER, SIDE_CORNER } from '../../data/roadPlan.ts';
import type { Junction } from './signals.ts';

const usual = { green: 9, yellow: 3, allRed: 1.5, walk: 10 };
/** The divided road is wider, and takes longer to walk over and to clear. */
const wide = { green: 12, yellow: 3, allRed: 2.5, walk: 15 };

export const JUNCTIONS: readonly Junction[] = [
  { id: 'hospital_corner', box: HOSPITAL_CORNER, approaches: ['west', 'east', 'south', 'north'], timing: wide },
  { id: 'quarter_side_street', box: SIDE_CORNER, approaches: ['west', 'east', 'north'], timing: wide },
  { id: 'port', box: PORT_CORNER, approaches: ['west', 'east', 'north'], timing: wide },
  // A pedestrian crossing from the car park side to the terminal doors.
  { id: 'airport_crossing', box: { minX: 6.5, maxX: 9.5, minZ: FORECOURT.minZ, maxZ: FORECOURT.maxZ }, approaches: ['west', 'east'], timing: { ...usual, green: 14 } },
];
