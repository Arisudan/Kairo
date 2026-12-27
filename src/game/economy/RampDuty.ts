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

export class RampDuty {
  onShift = false;
  private done = new Map<string, Set<Job>>();

  constructor(private readonly save: SaveManager, private readonly bus: EventBus) {}

  toggle() {
    this.onShift = !this.onShift;
    this.done.clear();
    this.say(this.onShift ? 'On ramp duty. Work any aircraft standing at gate A or B: follow the yellow rings.' : 'Signed off the ramp.');
  }

  /** Forgets an aircraft's jobs once it has left, and says when one has come in. */
  update(stands: readonly Stand[]) {
    if (!this.onShift) return;
    for (const stand of stands) {
      const here = stand.state?.atGate != null;
      const jobs = this.done.get(stand.gate);
      if (here && !jobs) {
        this.done.set(stand.gate, new Set());
        this.say(`${stand.code} is at gate ${stand.gate}: chocks, fuel and bags.`);
      } else if (!here && jobs) {
        this.done.delete(stand.gate);
        const left = 3 - jobs.size;
        if (left) this.say(`${stand.code} left with ${left} ramp ${left === 1 ? 'job' : 'jobs'} not done.`);
      }
    }
  }

  /** The jobs still to do, the nearest stand first. */
  open(stands: readonly Stand[], from: { x: number; z: number }) {
    if (!this.onShift) return [];
    return stands.flatMap((stand) => stand.state?.atGate == null ? [] : (Object.keys(RAMP_JOBS) as Job[])
      .filter((job) => !this.done.get(stand.gate)?.has(job))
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
    const done = this.done.get(job.gate) ?? new Set<Job>();
    const all = done.size === 2;
    const coins = PAY + (all ? BONUS : 0);
    const currency = this.save.data.currency + coins;
    if (!this.save.commit({ currency })) {
      this.say('Blocked: could not save, nothing was changed');
      return false;
    }
    done.add(job.job);
    this.done.set(job.gate, done);
    this.bus.emit('economy:changed', { currency, reputation: this.save.data.reputation });
    this.say(all ? `Gate ${job.gate} ready for departure: +${coins} coins` : `Done: ${RAMP_JOBS[job.job].do}. +${coins} coins`);
    return true;
  }

  private say(message: string) {
    this.bus.emit('toast', { message });
  }
}
