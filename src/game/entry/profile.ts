export type ExplorerGender = 'male' | 'female';

export type ExplorerProfile = {
  version: 1;
  name: string;
  gender: ExplorerGender;
};

export const PROFILE_STORAGE_KEY = 'kairo_profile_v1';
const MAX_NAME_LENGTH = 18;

export function createProfile(name: string, gender: string): ExplorerProfile | null {
  const cleanName = String(name ?? '')
    .replace(/[\\u0000-\\u001f\\u007f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);

  if (cleanName.length < 2 || !/^[\\p{L}\\p{N} _.'-]+$/u.test(cleanName)) return null;
  if (gender !== 'male' && gender !== 'female') return null;

  return { version: 1, name: cleanName, gender };
}

export function parseProfile(raw: string | null | undefined): ExplorerProfile | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ExplorerProfile>;
    if (value.version !== 1 || typeof value.name !== 'string') return null;
    return createProfile(value.name, String(value.gender)) ?? null;
  } catch {
    return null;
  }
}
