import { KALLARA_CONFIG } from './core/config';
import { KallaraGameMode, type KallaraLaunchOptions } from './core/KallaraGameMode';

export { KALLARA_CONFIG } from './core/config';
export { KallaraGameMode, type KallaraLaunchOptions } from './core/KallaraGameMode';
export {
  KALLARA_SAVE_VERSION,
  KallaraSaveManager,
  createDefaultKallaraSave,
  type KallaraSaveData,
  type KallaraWeather,
} from './persistence/KallaraSaveSchema';

export interface KallaraRegistration {
  id: string;
  title: string;
  tagline: string;
  version: string;
}

export function registerKallaraMode(): KallaraRegistration {
  return {
    id: KALLARA_CONFIG.id,
    title: KALLARA_CONFIG.title,
    tagline: KALLARA_CONFIG.tagline,
    version: KALLARA_CONFIG.version,
  };
}

export async function enterKallaraMode(options: KallaraLaunchOptions): Promise<KallaraGameMode> {
  const mode = new KallaraGameMode(options);
  await mode.init();
  mode.start();
  return mode;
}
