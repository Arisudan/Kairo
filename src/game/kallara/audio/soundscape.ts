/** Which ambient sounds are heard, how loud, and what a footstep lands on. No Web Audio here, so tests can read it. */
import type { KallaraWeather } from '../persistence/KallaraSaveSchema';
import type { KallaraBiome } from '../world/KallaraIslandMap';

export const AMBIENCE = ['amb_jungle', 'amb_birds', 'amb_night', 'amb_wind', 'amb_rain', 'amb_rain_heavy'] as const;
export type Ambience = (typeof AMBIENCE)[number];
export type Surface = 'leaves' | 'sand' | 'stone' | 'water';

export function ambienceMix(timeOfDay: number, weather: KallaraWeather, inCave: boolean): Record<Ambience, number> {
  const night = timeOfDay < 5.5 || timeOfDay > 19.5;
  const wet = weather === 'rain' || weather === 'storm';
  // Inside a cave only a trace of the weather gets in.
  const open = inCave ? 0.1 : 1;
  return {
    amb_jungle: (night ? 0 : wet ? 0.15 : 0.45) * open,
    amb_birds: (night || wet ? 0 : weather === 'fog' ? 0.1 : 0.3) * open,
    amb_night: (night ? (wet ? 0.15 : 0.5) : 0) * open,
    amb_wind: (weather === 'storm' ? 0.7 : weather === 'fog' ? 0.15 : 0.25) * open,
    amb_rain: (weather === 'rain' ? 0.6 : weather === 'storm' ? 0.3 : 0) * open,
    amb_rain_heavy: (weather === 'storm' ? 0.7 : 0) * open,
  };
}

export function surfaceAt(biome: KallaraBiome, groundHeight: number, waterLevel: number | null): Surface {
  if (waterLevel !== null && groundHeight < waterLevel) return 'water';
  if (biome === 'beach') return 'sand';
  if (biome === 'rock' || biome === 'snow') return 'stone';
  return 'leaves';
}
