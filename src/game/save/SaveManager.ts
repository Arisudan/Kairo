import type { SaveData } from '../core/types';

const STORAGE_KEY = 'arisudan_world_save_v1';

const DEFAULT_SAVE: SaveData = {
  version: 1,
  mode: 'town',
  character: 'male',
  islandId: 'main_city',
  position: [-1.2, 0.16, 2.2],
  yaw: 0,
  collectedStamps: [],
  unlockedIslands: ['main_city'],
  quality: 'high',
  muted: true,
};

export class SaveManager {
  private state: SaveData;

  constructor() {
    this.state = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SAVE };
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        position: Array.isArray(parsed.position) && parsed.position.length === 3 ? parsed.position : DEFAULT_SAVE.position,
        collectedStamps: Array.isArray(parsed.collectedStamps) ? parsed.collectedStamps : [],
        unlockedIslands: Array.isArray(parsed.unlockedIslands) && parsed.unlockedIslands.length ? parsed.unlockedIslands : ['main_city'],
      };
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
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    return this.state;
  }
}
