export type NPCArchetypeId =
  | 'npc_male_eng'
  | 'npc_male_survival'
  | 'npc_female_res'
  | 'npc_male_senior'
  | 'npc_female_casual';

export type ArchetypeAsset = {
  id: NPCArchetypeId;
  path: string;
  label: string;
};

export const NPC_ARCHETYPES: Record<NPCArchetypeId, ArchetypeAsset> = {
  npc_male_survival: {
    id: 'npc_male_survival',
    path: '/models/npcs/npc_male_survival.glb',
    label: 'Male Survivor',
  },
  npc_male_eng: {
    id: 'npc_male_eng',
    path: '/models/npcs/npc_male_eng.glb',
    label: 'Male Engineer',
  },
  npc_female_res: {
    id: 'npc_female_res',
    path: '/models/npcs/npc_female_res.glb',
    label: 'Female Researcher',
  },
  npc_male_senior: {
    id: 'npc_male_senior',
    path: '/models/npcs/npc_male_senior.glb',
    label: 'Senior Specialist',
  },
  npc_female_casual: {
    id: 'npc_female_casual',
    path: '/models/npcs/npc_female_casual.glb',
    label: 'Casual Resident',
  },
};
