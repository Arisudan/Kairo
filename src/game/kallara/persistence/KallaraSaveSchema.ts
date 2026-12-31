import { KALLARA_CONFIG } from '../core/config.ts';

export const KALLARA_SAVE_VERSION = 1;
const STORAGE_PREFIX = 'kairo_kallara_save_v1_slot_';

export type KallaraWeather = 'clear' | 'fog' | 'rain' | 'storm' | 'snow';

export interface SavedStructure {
  id: string;
  type: string;
  position: [number, number, number];
  yaw: number;
  /** Units of each material already added. Absent in saves made before construction existed. */
  contributed?: Record<string, number>;
  storedLogs?: number;
}

export interface SavedDrop {
  itemId: string;
  x: number;
  z: number;
}

export interface KallaraSaveData {
  version: number;
  slotId: number;
  updatedAt: string;
  player: {
    position: [number, number, number];
    rotation: [number, number]; // [yaw, pitch]
  };
  survival: {
    health: number;
    stamina: number;
    hunger: number;
    thirst: number;
    energy: number;
    temperature: number;
    sanity: number;
    sleepDeprivation: number;
    bleeding: number;
    infected: boolean;
  };
  inventory: {
    items: Record<string, number>;
    equippedSlot: string | null;
  };
  world: {
    dayCount: number;
    timeOfDay: number; // 0..24
    weather: KallaraWeather;
  };
  gatheredResources: string[];
  environmentalChanges: {
    felledTrees: string[];
    builtStructures: SavedStructure[];
    /** Items the player dropped and has not picked up again. */
    droppedItems: SavedDrop[];
    /** Campfires that are out: `starter` or a structure id. */
    unlitFires: string[];
  };
  story: {
    discoveredClues: string[];
    flags: Record<string, boolean>;
  };
}

export function createDefaultKallaraSave(slotId = 1): KallaraSaveData {
  return {
    version: KALLARA_SAVE_VERSION,
    slotId,
    updatedAt: new Date().toISOString(),
    player: {
      position: [...KALLARA_CONFIG.defaultSpawn],
      rotation: [...KALLARA_CONFIG.defaultRotation],
    },
    survival: {
      health: 100,
      stamina: 100,
      hunger: 100,
      thirst: 100,
      energy: 100,
      temperature: 37.0,
      sanity: 100,
      sleepDeprivation: 0,
      bleeding: 0,
      infected: false,
    },
    inventory: {
      items: {},
      equippedSlot: null,
    },
    world: {
      dayCount: 1,
      timeOfDay: 9.5, // Crisp morning daylight
      weather: 'clear',
    },
    gatheredResources: [],
    environmentalChanges: {
      felledTrees: [],
      builtStructures: [],
      droppedItems: [],
      unlitFires: [],
    },
    story: {
      discoveredClues: [],
      flags: {},
    },
  };
}

export class KallaraSaveManager {
  private readonly slotId: number;
  private state: KallaraSaveData;

  constructor(slotId = 1) {
    this.slotId = slotId;
    this.state = this.load(slotId);
  }

  private getKey(slotId: number): string {
    return `${STORAGE_PREFIX}${slotId}`;
  }

  get data(): KallaraSaveData {
    return this.state;
  }

  load(slotId = this.slotId): KallaraSaveData {
    if (typeof localStorage === 'undefined') {
      return createDefaultKallaraSave(slotId);
    }
    try {
      const raw = localStorage.getItem(this.getKey(slotId));
      if (!raw) return createDefaultKallaraSave(slotId);
      const parsed = JSON.parse(raw) as Partial<KallaraSaveData>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== KALLARA_SAVE_VERSION) {
        return createDefaultKallaraSave(slotId);
      }
      // Merge each section, so a save from an older build gains the fields added since.
      const base = createDefaultKallaraSave(slotId);
      return {
        ...base,
        ...parsed,
        player: { ...base.player, ...parsed.player },
        survival: { ...base.survival, ...parsed.survival },
        inventory: { ...base.inventory, ...parsed.inventory },
        world: { ...base.world, ...parsed.world },
        environmentalChanges: { ...base.environmentalChanges, ...parsed.environmentalChanges },
        story: { ...base.story, ...parsed.story },
        slotId,
      };
    } catch {
      return createDefaultKallaraSave(slotId);
    }
  }

  save(): boolean {
    if (typeof localStorage === 'undefined') return false;
    try {
      this.state.updatedAt = new Date().toISOString();
      localStorage.setItem(this.getKey(this.slotId), JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }

  reset(): void {
    this.state = createDefaultKallaraSave(this.slotId);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(this.getKey(this.slotId));
      } catch {
        // Ignore storage errors
      }
    }
  }
}
