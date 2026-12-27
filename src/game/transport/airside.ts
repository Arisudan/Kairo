/** Who may walk where at the airport: the apron is watched, the runway and taxiway are not for walking. */
import { RUNWAY, TAXIWAY, TERMINAL } from '../../data/airportPlan.ts';

export type Zone = 'landside' | 'apron' | 'movement';

export function airportZone(x: number, z: number): Zone {
  if (x < RUNWAY.minX - 25 || x > RUNWAY.maxX + 25 || z >= TERMINAL.minZ - 3 || z < RUNWAY.minZ - 12) return 'landside';
  return z < TAXIWAY.maxZ + 4 ? 'movement' : 'apron';
}

/** Seconds a trespasser has on the runway or taxiway before security fetches them. */
export const GRACE = 8;

export class AirsideWatch {
  private zone: Zone = 'landside';
  private overstay = 0;

  /** Someone is on the runway side now. */
  get trespassing() {
    return this.zone === 'movement';
  }

  /** Returns what to say, and whether security takes the person back to the terminal. */
  update(dt: number, person: { x: number; z: number } | null): { say?: string; escort?: boolean } {
    const zone = person ? airportZone(person.x, person.z) : 'landside';
    const was = this.zone;
    this.zone = zone;
    if (zone !== 'movement') {
      this.overstay = 0;
      return zone === 'apron' && was === 'landside' ? { say: 'Airside: stay clear of the aircraft.' } : {};
    }
    const before = this.overstay;
    this.overstay += dt;
    if (before === 0) return { say: 'Airport security: you are on the runway side. Turn back now.' };
    if (this.overstay >= GRACE) {
      this.overstay = 0;
      this.zone = 'landside';
      return { say: 'Security escorted you back to the terminal.', escort: true };
    }
    return {};
  }
}
