import type { NPCArchetypeId } from '../characters/CharacterAssetRegistry';
import type { FacialEmotion } from '../characters/FacialAnimationManager';

export type NPCCategory =
  | 'resident'
  | 'student'
  | 'engineer'
  | 'researcher'
  | 'airport_passenger'
  | 'railway_passenger'
  | 'harbour_worker'
  | 'shopkeeper'
  | 'maintenance'
  | 'gardener';

export type NPCScheduleStep = {
  action: 'walk' | 'work' | 'sit' | 'wait' | 'look';
  target: [number, number];
  duration: number;
  faceYaw?: number;
};

export type NPCDef = {
  id: string;
  name: string;
  role: string;
  category: NPCCategory;
  archetype: NPCArchetypeId;
  skinColor: number;
  walkSpeed: number;
  defaultEmotion: FacialEmotion;
  jacketColor: number;
  pantsColor: number;
  hairColor: number;
  spawn: [number, number];
  schedule: NPCScheduleStep[];
  dialogueId: string;
};

export const NPC_REGISTRY: NPCDef[] = [
  {
    id: 'npc_eng_lead',
    name: 'Karthik',
    role: 'Systems Engineer',
    category: 'engineer',
    archetype: 'npc_male_eng',
    skinColor: 0xb58362,
    walkSpeed: 1.52,
    defaultEmotion: 'focused',
    jacketColor: 0x2c5e8a,
    pantsColor: 0x2b303a,
    hairColor: 0x1e1916,
    spawn: [-0.5, 2.0],
    schedule: [
      { action: 'walk', target: [6.5, 2.0], duration: 1.0 },
      { action: 'look', target: [6.5, 2.0], duration: 2.0, faceYaw: 0.0 },
      { action: 'walk', target: [-0.5, 2.0], duration: 1.0 },
      { action: 'work', target: [-0.5, 2.0], duration: 2.0, faceYaw: Math.PI },
    ],
    dialogueId: 'eng_lead',
  },
  {
    id: 'npc_hangar_tech',
    name: 'Meera',
    role: 'Flight Operations Researcher',
    category: 'researcher',
    archetype: 'npc_female_res',
    skinColor: 0xc29070,
    walkSpeed: 1.46,
    defaultEmotion: 'happy',
    jacketColor: 0xc24834,
    pantsColor: 0x333942,
    hairColor: 0x2c1b12,
    spawn: [9.8, -2.0],
    schedule: [
      { action: 'walk', target: [9.8, -2.5], duration: 1.0 },
      { action: 'work', target: [9.8, -2.5], duration: 5.0, faceYaw: 0.5 },
      { action: 'walk', target: [10.8, -0.4], duration: 1.0 },
      { action: 'look', target: [10.8, -0.4], duration: 3.5, faceYaw: 0.0 },
    ],
    dialogueId: 'hangar_tech',
  },
  {
    id: 'npc_resident_park',
    name: 'Ananya',
    role: 'Local Resident',
    category: 'resident',
    archetype: 'npc_female_casual',
    skinColor: 0xd9ad8e,
    walkSpeed: 1.32,
    defaultEmotion: 'happy',
    jacketColor: 0xd98b34,
    pantsColor: 0x3a4a5e,
    hairColor: 0x241712,
    spawn: [-2.2, 1.5],
    schedule: [
      { action: 'walk', target: [-1.4, 1.4], duration: 1.0 },
      { action: 'sit', target: [-1.4, 1.4], duration: 5.5, faceYaw: 0.0 },
      { action: 'walk', target: [-2.6, 2.8], duration: 1.0 },
      { action: 'look', target: [-2.6, 2.8], duration: 3.0, faceYaw: 1.2 },
    ],
    dialogueId: 'resident_park',
  },
  {
    id: 'npc_gardener',
    name: 'Suresh',
    role: 'Campus Gardener',
    category: 'gardener',
    archetype: 'npc_male_senior',
    skinColor: 0x9f6f52,
    walkSpeed: 1.18,
    defaultEmotion: 'neutral',
    jacketColor: 0x4b7a3c,
    pantsColor: 0x4a3b2c,
    hairColor: 0x262220,
    spawn: [-2.2, 0.7],
    schedule: [
      { action: 'walk', target: [-2.2, 1.8], duration: 1.0 },
      { action: 'work', target: [-2.2, 1.8], duration: 3.0, faceYaw: -1.4 },
      { action: 'walk', target: [-3.0, 2.6], duration: 1.0 },
      { action: 'work', target: [-3.0, 2.6], duration: 3.0, faceYaw: -0.8 },
    ],
    dialogueId: 'gardener',
  },
  {
    id: 'npc_harbour_worker',
    name: 'Vikram',
    role: 'Harbour Dock Technician',
    category: 'harbour_worker',
    archetype: 'npc_male_senior',
    skinColor: 0xa87858,
    walkSpeed: 1.42,
    defaultEmotion: 'neutral',
    jacketColor: 0xd9a13b,
    pantsColor: 0x2a323d,
    hairColor: 0x1b1817,
    spawn: [11.6, 4.3],
    schedule: [
      { action: 'walk', target: [15.4, 4.3], duration: 1.0 },
      { action: 'work', target: [15.4, 4.3], duration: 3.0, faceYaw: 0.0 },
      { action: 'walk', target: [11.6, 4.3], duration: 1.0 },
      { action: 'wait', target: [11.6, 4.3], duration: 2.5, faceYaw: 0.0 },
    ],
    dialogueId: 'harbour_worker',
  },
  {
    id: 'npc_student',
    name: 'Divya',
    role: 'Robotics Intern',
    category: 'student',
    archetype: 'npc_female_casual',
    skinColor: 0xc99676,
    walkSpeed: 1.58,
    defaultEmotion: 'happy',
    jacketColor: 0x5f4b8b,
    pantsColor: 0x2e3440,
    hairColor: 0x211510,
    spawn: [6.5, 2.0],
    schedule: [
      { action: 'walk', target: [-0.5, 2.0], duration: 1.0 },
      { action: 'look', target: [-0.5, 2.0], duration: 2.0, faceYaw: Math.PI },
      { action: 'walk', target: [6.5, 2.0], duration: 1.0 },
      { action: 'wait', target: [6.5, 2.0], duration: 2.0, faceYaw: 0.0 },
    ],
    dialogueId: 'student',
  },
  {
    id: 'npc_bus_passenger',
    name: 'Rohan',
    role: 'Commuter',
    category: 'railway_passenger',
    archetype: 'npc_male_eng',
    skinColor: 0xbd8a6a,
    walkSpeed: 1.38,
    defaultEmotion: 'neutral',
    jacketColor: 0x3b6e75,
    pantsColor: 0x30363d,
    hairColor: 0x191716,
    spawn: [13.6, 2.2],
    schedule: [
      { action: 'walk', target: [10.2, 2.2], duration: 1.0 },
      { action: 'wait', target: [10.2, 2.2], duration: 3.0, faceYaw: 0.0 },
      { action: 'walk', target: [13.8, 2.2], duration: 1.0 },
      { action: 'look', target: [13.8, 2.2], duration: 2.5, faceYaw: 0.6 },
    ],
    dialogueId: 'commuter',
  },
  {
    id: 'npc_maintenance',
    name: 'Arjun',
    role: 'Facility Maintenance',
    category: 'maintenance',
    archetype: 'npc_male_eng',
    skinColor: 0xb07e5e,
    walkSpeed: 1.45,
    defaultEmotion: 'focused',
    jacketColor: 0xe07a38,
    pantsColor: 0x2c3038,
    hairColor: 0x1f1b19,
    spawn: [4.4, -1.5],
    schedule: [
      { action: 'walk', target: [8.2, -1.5], duration: 1.0 },
      { action: 'work', target: [8.2, -1.5], duration: 3.0, faceYaw: -1.5 },
      { action: 'walk', target: [4.4, -1.5], duration: 1.0 },
      { action: 'work', target: [4.4, -1.5], duration: 3.0, faceYaw: 1.5 },
    ],
    dialogueId: 'maintenance',
  },
];
