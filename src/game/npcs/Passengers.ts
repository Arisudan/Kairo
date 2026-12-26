/** The people at KAIRO Airport, built from the same characters as the townsfolk. */
import { CHECK_IN, GATE, ISLAND_BOARD } from '../../data/airportPlan.ts';
import type { NPCDef, NPCScheduleStep } from './NPCRegistry.ts';

type Spot = [number, number];
const stay = (at: Spot, seconds: number, faceYaw: number, action: 'wait' | 'work' | 'look' = 'wait'): NPCScheduleStep =>
  ({ action, target: at, duration: seconds, faceYaw });
const walk = (to: Spot): NPCScheduleStep => ({ action: 'walk', target: to, duration: 1 });

type Look = Pick<NPCDef, 'archetype' | 'skinColor' | 'jacketColor' | 'pantsColor' | 'hairColor'>;
const person = (id: string, name: string, role: string, look: Look, dialogueId: string, schedule: NPCScheduleStep[]): NPCDef => ({
  id, name, role, category: 'airport_passenger', ...look, walkSpeed: 1.3, defaultEmotion: 'happy',
  spawn: schedule[0].target as Spot, schedule, dialogueId,
});

/** Faces south (0) towards a traveller coming in, or north towards the gates. */
const NORTH = Math.PI;

export const PASSENGERS: NPCDef[] = [
  person('pax_agent', 'Meera', 'Check-in Agent', { archetype: 'npc_female_res', skinColor: 0xb58362, jacketColor: 0x2c6e7a, pantsColor: 0x2b303a, hairColor: 0x1e1916 },
    'air_agent', [stay([CHECK_IN.x - 2, -161], 60, 0, 'work')]),
  person('pax_guard', 'Ravi', 'Security Officer', { archetype: 'npc_male_eng', skinColor: 0x9c6b4a, jacketColor: 0x2b303a, pantsColor: 0x2b303a, hairColor: 0x14110f },
    'air_guard', [stay([23, -166], 60, 0)]),
  person('pax_one', 'Anil', 'Passenger', { archetype: 'npc_male_senior', skinColor: 0xc09070, jacketColor: 0x8a5a2c, pantsColor: 0x3a3f4a, hairColor: 0x8d8d8d },
    'air_passenger', [stay([2, -156], 8, NORTH), walk([19, -162]), walk([19, -169]), walk([28, -169.5]), stay([28, -169.5], 14, NORTH), walk([19, -162]), walk([2, -156])]),
  person('pax_two', 'Sara', 'Passenger', { archetype: 'npc_female_casual', skinColor: 0xd2a679, jacketColor: 0xc4452f, pantsColor: 0x35586b, hairColor: 0x3b2414 },
    'air_passenger', [stay([38, -173.5], 20, 0), walk([48, -174]), stay([48, -174], 10, NORTH, 'look'), walk([38, -173.5])]),
  person('pax_three', 'Vikram', 'Passenger', { archetype: 'npc_male_eng', skinColor: 0xa87856, jacketColor: 0x6b8f4e, pantsColor: 0x4a4038, hairColor: 0x1e1916 },
    'air_passenger', [walk([40, -156]), stay([40, -156], 6, NORTH, 'look'), walk([-12, -155]), stay([-12, -155], 8, NORTH)]),
  person('pax_island', 'Lakshmi', 'Island Ground Crew', { archetype: 'npc_female_res', skinColor: 0xb07a58, jacketColor: 0xd99b26, pantsColor: 0x2b303a, hairColor: 0x2a1d14 },
    'air_island', [stay([ISLAND_BOARD.x - 2, ISLAND_BOARD.z + 3], 60, 0)]),
];

const LOOKS: Look[] = [
  { archetype: 'npc_female_casual', skinColor: 0xc09070, jacketColor: 0xd99b26, pantsColor: 0x2b303a, hairColor: 0x2a1d14 },
  { archetype: 'npc_male_senior', skinColor: 0x9c6b4a, jacketColor: 0x2c6e7a, pantsColor: 0x4a4038, hairColor: 0x8d8d8d },
  { archetype: 'npc_female_res', skinColor: 0xd2a679, jacketColor: 0x7a8699, pantsColor: 0x35586b, hairColor: 0x3b2414 },
];

/** One person at each of three crossings, going over and back. */
export const CROSSERS: NPCDef[] = ([['Devi', 11, -36.8, -49.6], ['Arun', -30.9, -49.6, -36.8], ['Fathima', 5.3, -136, -150.3]] as const)
  .map(([name, x, from, to], i) => person(`cross_${i}`, name, 'Resident', LOOKS[i], 'town_walker',
    [stay([x, from], 6, 0), walk([x, to]), stay([x, to], 6, NORTH), walk([x, from])]));
