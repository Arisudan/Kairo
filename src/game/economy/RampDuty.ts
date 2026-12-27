/**
 * The player's ramp shift: while an aircraft stands at gate A or B, chock it, fuel it and load
 * its bags before it leaves. Each job pays, with a bonus for all three.
 */
import { STAND_Z } from '../../data/airportPlan.ts';
import type { EventBus } from '../core/EventBus';
import type { SaveManager } from '../save/SaveManager';

export type Job = 'chocks' | 'fuel' | 'bags';

/** Where each is done, from the stand's centre line, and what to call it. */
export const RAMP_JOBS: Record<Job, { x: number; z: number; do: string }> = {
  chocks: { x: 2.5, z: 13, do: 'set the chocks' },
  fuel: { x: 9, z: -2, do: 'connect the fuel' },
  bags: { x: 6, z: 6, do: 'load the bags' },
};

export const PAY = 15;
export const BONUS = 25;
/** How close to the spot. */
export const REACH = 3;

export type Stand = { code: string; gate: string; x: number; state: { atGate: number | null; held: boolean } | null };

/**
 * A turnaround runs from an aircraft coming on to a stand until the next one does. Its finished
 * jobs are saved with the pay, so neither signing on again nor reloading offers them twice.
 */
export class RampDuty {
  onShift = false;
  /** Whether an aircraft was at each gate when last seen. */
  private parked = new Map<string, boolean>();
  /** The gates whose aircraft this shift has been told about. */
  private told = new Set<string>();
  /** Gates whose last turnaround is still in the save: no work there until it is cleared. */
  private stale = new Set<string>();

  constructor(private readonly save: SaveManager, private readonly bus: EventBus) {}

  toggle() {
    this.onShift = !this.onShift;
    this.told.clear();
    this.say(this.onShift ? 'On ramp duty. Work any aircraft standing at gate A or B: follow the yellow rings.' : 'Signed off the ramp.');
  }

  /**
   * Watches the stands, on shift or not: an arrival starts a new turnaround. The aircraft already
   * standing when the game loads is not one, as the simulation puts it back after every reload.
   */
  update(stands: readonly Stand[]) {
    for (const { code, gate, state } of stands) {
      if (!state) continue;
      const here = state.atGate !== null;
      if (here && this.parked.get(gate) === false && this.save.data.ramp?.[gate]) this.stale.add(gate);
      this.parked.set(gate, here);
      // Tried again on every look until it reaches storage.
      if (this.stale.has(gate)) {
        const { [gate]: _gone, ...ramp } = this.save.data.ramp ?? {};
        if (this.save.commit({ ramp })) this.stale.delete(gate);
      }
      if (!this.onShift || this.stale.has(gate)) continue;
      const left = 3 - this.done(gate).length;
      if (here && left && !this.told.has(gate)) {
        this.told.add(gate);
        this.say(`${code} is at gate ${gate}: chocks, fuel and bags.`);
      } else if (!here && this.told.delete(gate) && left) {
        this.say(`${code} left with ${left} ramp ${left === 1 ? 'job' : 'jobs'} not done.`);
      }
    }
  }

  private done(gate: string): readonly Job[] {
    return this.save.data.ramp?.[gate] ?? [];
  }

  /** The jobs still to do, the nearest stand first. */
  open(stands: readonly Stand[], from: { x: number; z: number }) {
    if (!this.onShift) return [];
    return stands.flatMap((stand) => stand.state?.atGate == null || this.stale.has(stand.gate) ? [] : (Object.keys(RAMP_JOBS) as Job[])
      .filter((job) => !this.done(stand.gate).includes(job))
      .map((job) => ({ gate: stand.gate, job, x: stand.x + RAMP_JOBS[job].x, z: STAND_Z + RAMP_JOBS[job].z })))
      .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
  }

  jobAt(stands: readonly Stand[], from: { x: number; z: number }) {
    const next = this.open(stands, from)[0];
    return next && Math.hypot(next.x - from.x, next.z - from.z) <= REACH ? next : null;
  }

  /** Does the job beside the player, and pays for it. */
  work(stands: readonly Stand[], from: { x: number; z: number }): boolean {
    const job = this.jobAt(stands, from);
    if (!job) return false;
    const done = this.done(job.gate);
    const all = done.length === 2;
    const coins = PAY + (all ? BONUS : 0);
    const currency = this.save.data.currency + coins;
    const ramp = { ...this.save.data.ramp, [job.gate]: [...done, job.job] };
    if (!this.save.commit({ currency, ramp })) {
      this.say('Blocked: could not save, nothing was changed');
      return false;
    }
    this.bus.emit('economy:changed', { currency, reputation: this.save.data.reputation });
    this.say(all ? `Gate ${job.gate} ready for departure: +${coins} coins` : `Done: ${RAMP_JOBS[job.job].do}. +${coins} coins`);
    return true;
  }

  private say(message: string) {
    this.bus.emit('toast', { message });
  }
}
