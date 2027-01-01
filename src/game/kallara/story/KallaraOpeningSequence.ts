export type OpeningPhase = 'flight' | 'emergency' | 'crash' | 'awakening' | 'complete';

export interface OpeningBeat {
  phase: OpeningPhase;
  title: string;
  subtitle: string;
  durationMs: number;
}

export const KR721_OPENING_BEATS: OpeningBeat[] = [
  {
    phase: 'flight',
    title: 'KAIRO AIRWAYS · FLIGHT KR-721',
    subtitle: 'Departed KAIRO Central · Cruising at 34,000 ft · Minor turbulence ahead.',
    durationMs: 2800,
  },
  {
    phase: 'emergency',
    title: 'CABIN PRESSURE & NAVIGATION FAILURE',
    subtitle: 'Unexplained electromagnetic interference. Emergency lighting engaged.',
    durationMs: 2800,
  },
  {
    phase: 'crash',
    title: 'IMPACT — KALLARA ISLAND',
    subtitle: 'Brace for impact…',
    durationMs: 1800,
  },
  {
    phase: 'awakening',
    title: 'OBJECTIVE: SURVIVE THE WRECKAGE',
    subtitle: 'Escape the damaged fuselage, find clean water, and gather supplies.',
    durationMs: 2400,
  },
];
