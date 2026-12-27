/** What pressing E can do where the player stands, once nothing being ridden or boarded claims it. */
export type Nearby = { npc: boolean; ferry: boolean; marker: boolean; collect: boolean; terminal: boolean; passerby: boolean };

/** Highest first. A passer-by is greeted only when there is nothing else to do. */
const ORDER = ['npc', 'ferry', 'marker', 'collect', 'terminal', 'passerby'] as const;

export const contextAction = (nearby: Nearby): keyof Nearby | null => ORDER.find((action) => nearby[action]) ?? null;
