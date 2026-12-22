import type { SaveData } from '../core/types';
import { sanitizeHouseAccent, sanitizeHouseStyle } from '../../data/contributorRegistry';

const STORAGE_KEY = 'kairo_save_v1';
const LEGACY_KEYS = ['arisudan_world_save_v1'] as const;

const DEFAULT_SAVE: SaveData = {
  version: 3,
  mode: 'town',
  character: 'male',
  islandId: 'main_city',
  position: [-1.2, 0.16, 2.2],
  yaw: 0,
  partnerPosition: [0.4, 0.16, 1.8],
  partnerYaw: Math.PI * 0.75,
  collectedStamps: [],
  unlockedIslands: ['main_city', 'contributor_island'],
  quality: 'high',
  muted: true,
  currency: 250,
  reputation: 10,
  inventory: { wood: 4, planks: 0, metal: 2, electronics: 1 },
  buildingLevels: {
    bld_eng_hq: 1,
    bld_uav_hangar: 1,
    bld_workshop: 1,
    bld_harbour: 1,
  },
  plots: {
    plot_town_01: { buildingId: null, stage: 'empty' },
    plot_town_02: { buildingId: null, stage: 'empty' },
  },
  completedOrders: [],
  contributorHouseCustom: {
    style: 'cottage',
    accent: 'terracotta',
  },
  missionProgress: {},
  completedMissions: [],
  timeOfDay: 10.0,
  weather: 'sunny',
};

export class SaveManager {
  private state: SaveData;
  hasExistingSave = false;
  migratedFrom: string | null = null;

  constructor() {
    this.state = this.load();
  }

  private migrate(rawParsed: Partial<SaveData>): SaveData {
    const unlocked = Array.isArray(rawParsed.unlockedIslands) && rawParsed.unlockedIslands.length
      ? Array.from(new Set([...rawParsed.unlockedIslands, 'main_city', 'contributor_island']))
      : ['main_city', 'contributor_island'];
    return {
      ...DEFAULT_SAVE,
      ...rawParsed,
      version: 3,
      position: Array.isArray(rawParsed.position) && rawParsed.position.length === 3 ? rawParsed.position : DEFAULT_SAVE.position,
      partnerPosition: Array.isArray(rawParsed.partnerPosition) && rawParsed.partnerPosition.length === 3
        ? rawParsed.partnerPosition
        : DEFAULT_SAVE.partnerPosition,
      collectedStamps: Array.isArray(rawParsed.collectedStamps) ? rawParsed.collectedStamps : [],
      unlockedIslands: unlocked,
      inventory: rawParsed.inventory ? { ...DEFAULT_SAVE.inventory, ...rawParsed.inventory } : { ...DEFAULT_SAVE.inventory },
      buildingLevels: rawParsed.buildingLevels
        ? { ...DEFAULT_SAVE.buildingLevels, ...rawParsed.buildingLevels }
        : { ...DEFAULT_SAVE.buildingLevels },
      plots:
        rawParsed.plots && typeof rawParsed.plots === 'object'
          ? { ...DEFAULT_SAVE.plots, ...rawParsed.plots }
          : { ...DEFAULT_SAVE.plots },
      completedOrders: Array.isArray(rawParsed.completedOrders)
        ? Array.from(new Set(rawParsed.completedOrders.filter((x): x is string => typeof x === 'string')))
        : [],
      contributorHouseCustom: {
        style: sanitizeHouseStyle(rawParsed.contributorHouseCustom?.style),
        accent: sanitizeHouseAccent(rawParsed.contributorHouseCustom?.accent),
      },
      currency: Math.max(0, Number.isFinite(rawParsed.currency) ? Number(rawParsed.currency) : DEFAULT_SAVE.currency),
      reputation: Math.max(0, Number.isFinite(rawParsed.reputation) ? Number(rawParsed.reputation) : DEFAULT_SAVE.reputation),
      missionProgress: rawParsed.missionProgress ?? {},
      completedMissions: Array.isArray(rawParsed.completedMissions) ? rawParsed.completedMissions : [],
    };
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.hasExistingSave = true;
        return this.migrate(JSON.parse(raw) as Partial<SaveData>);
      }
      for (const legacyKey of LEGACY_KEYS) {
        const legacyRaw = localStorage.getItem(legacyKey);
        if (legacyRaw) {
          const migrated = this.migrate(JSON.parse(legacyRaw) as Partial<SaveData>);
          this.hasExistingSave = true;
          this.migratedFrom = legacyKey;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          } catch {
            // Ignore storage quota errors
          }
          return migrated;
        }
      }
      return { ...DEFAULT_SAVE };
    } catch {
      return { ...DEFAULT_SAVE };
    }
  }

  get data(): SaveData {
    return this.state;
  }

  update(patch: Partial<SaveData>) {
    this.state = { ...this.state, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  reset(): SaveData {
    this.state = { ...DEFAULT_SAVE };
    this.hasExistingSave = false;
    this.migratedFrom = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    return this.state;
  }
}
