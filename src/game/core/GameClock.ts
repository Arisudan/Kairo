export type DayPhase = 'morning' | 'afternoon' | 'sunset' | 'night';

/**
 * Continuous in-game 24-hour clock for lighting, sky, streetlights, and NPC schedules.
 * 1 real second = 0.04 game hours (~10 real minutes per full 24h cycle by default).
 */
/** How fast the day goes by. */
export const HOURS_PER_SECOND = 0.04;

export class GameClock {
  timeOfDay: number; // 0..24
  autoCycle = true;
  private readonly hoursPerSecond = HOURS_PER_SECOND;

  constructor(initialHour = 10.0) {
    this.timeOfDay = ((initialHour % 24) + 24) % 24;
  }

  setPhase(phase: DayPhase) {
    switch (phase) {
      case 'morning': this.timeOfDay = 8.5; break;
      case 'afternoon': this.timeOfDay = 13.5; break;
      case 'sunset': this.timeOfDay = 18.2; break;
      case 'night': this.timeOfDay = 22.5; break;
    }
  }

  get phase(): DayPhase {
    if (this.timeOfDay >= 6 && this.timeOfDay < 11.5) return 'morning';
    if (this.timeOfDay >= 11.5 && this.timeOfDay < 17.0) return 'afternoon';
    if (this.timeOfDay >= 17.0 && this.timeOfDay < 20.0) return 'sunset';
    return 'night';
  }

  get isNight(): boolean {
    return this.timeOfDay < 6.0 || this.timeOfDay >= 19.2;
  }

  get formatted(): string {
    const h = Math.floor(this.timeOfDay) % 24;
    const m = Math.floor((this.timeOfDay - Math.floor(this.timeOfDay)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt: number) {
    if (!this.autoCycle) return;
    this.timeOfDay = (this.timeOfDay + dt * this.hoursPerSecond) % 24;
  }
}
