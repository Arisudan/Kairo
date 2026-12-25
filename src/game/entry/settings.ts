/** Sound and graphics chosen on the title menu. The save stays the record; a choice made
 *  before the game has loaded waits under its own key until the engine takes it. */
export const SETTINGS_STORAGE_KEY = 'kairo_settings_v1';

export type Quality = 'high' | 'medium' | 'low';
export type EntrySettings = { muted?: boolean; quality?: Quality };

export function parseSettings(raw: string | null | undefined): EntrySettings {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    const out: EntrySettings = {};
    if (typeof value?.muted === 'boolean') out.muted = value.muted;
    if (value?.quality === 'high' || value?.quality === 'medium' || value?.quality === 'low') out.quality = value.quality;
    return out;
  } catch {
    return {};
  }
}

/** The most device pixels drawn per CSS pixel at each graphics setting. */
export function pixelRatioFor(quality: Quality, devicePixelRatio: number, coarse: boolean): number {
  const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.25 : coarse ? 1.5 : 2;
  return Math.min(devicePixelRatio || 1, cap);
}
