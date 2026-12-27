/**
 * The player's freight shift at the cargo port: while a goods train stands at the quay, check its
 * manifest, tally its containers and authorise its departure, in that order. The train waits for
 * a player on shift, and the shipment pays once, when it is cleared to leave.
 */
import { PORT_POST, PORT_SPOTS } from '../../data/portPlan.ts';
import type { RailSim, Train } from '../transport/RailSim.ts';
import type { EventBus } from '../core/EventBus';
import type { SaveManager } from '../save/SaveManager';

export const PORT_TASKS = ['manifest', 'tally', 'clearance'] as const;
export type PortTask = (typeof PORT_TASKS)[number];
export const PORT_TRAINS = ['goods-0', 'goods-1'];

export const PORT_JOBS: Record<PortTask, string> = {
  manifest: 'inspect the manifest',
  tally: 'tally the containers',
  clearance: 'authorise departure',
};

export const PORT_PAY = 60;
export const PORT_REPUTATION = 3;
/** How close to the spot. */
export const PORT_REACH = 3;

type Spot = { x: number; z: number };
const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) <= PORT_REACH;
/** Stop 1 of a goods line is the quay. */
const atQuay = (train: Train) => train.stop === 1 && train.phase !== 'running';

/**
 * A shipment runs from a train coming in to the quay until the same train next does. Its finished
 * tasks are saved with the pay, so neither signing on again nor reloading offers them twice.
 */
export class FreightDuty {
  onShift = false;
  /** Whether each train was at the quay when last seen. */
  private parked = new Map<string, boolean>();
  /** Trains whose last shipment is still in the save: no work on them until it is cleared. */
  private stale = new Set<string>();

  constructor(private readonly save: SaveManager, private readonly bus: EventBus, private readonly sim: RailSim) {}

  toggle() {
    this.onShift = !this.onShift;
    this.say(this.onShift
      ? 'On freight duty. When a goods train is at the quay, follow the yellow ring: manifest, tally, departure.'
      : 'Signed off the port.');
  }

  /**
   * Watches the quay, on shift or not. A train already there when the game loads is not a new
   * arrival, as the simulation puts it back after every reload.
   */
  update() {
    for (const train of this.goods()) {
      const { id } = train.plan;
      const here = atQuay(train);
      if (here && this.parked.get(id) === false && this.save.data.portDuty?.[id]) this.stale.add(id);
      this.parked.set(id, here);
      // Tried again on every look until it reaches storage.
      if (this.stale.has(id)) {
        const { [id]: _gone, ...portDuty } = this.save.data.portDuty ?? {};
        if (this.save.commit({ portDuty })) this.stale.delete(id);
      }
    }
    if (this.onShift) {
      for (const train of this.goods()) if (this.waiting(train)) this.sim.hold(train);
    }
  }

  private goods() {
    return this.sim.trains.filter((train) => PORT_TRAINS.includes(train.plan.id));
  }

  private done(id: string): readonly PortTask[] {
    return this.save.data.portDuty?.[id] ?? [];
  }

  private waiting(train: Train) {
    const { id } = train.plan;
    return atQuay(train) && !this.stale.has(id) && this.done(id).length < PORT_TASKS.length;
  }

  /** The shipment to work on: of those at the quay, the one furthest along. */
  current() {
    if (!this.onShift) return null;
    const train = this.goods().filter((t) => this.waiting(t))
      .sort((a, b) => this.done(b.plan.id).length - this.done(a.plan.id).length)[0];
    if (!train) return null;
    const step = this.done(train.plan.id).length;
    const task = PORT_TASKS[step]!;
    return { train, task, step, ...PORT_SPOTS[task] };
  }

  /** What E would do here, or null. */
  prompt(from: Spot): string | null {
    const job = this.current();
    if (job && near(job, from)) return PORT_JOBS[job.task];
    if (near(PORT_POST, from)) return this.onShift ? 'sign off the port' : 'sign on for freight duty';
    return null;
  }

  /** Signs on or off, or does the task beside the player. False if there is nothing here. */
  work(from: Spot): boolean {
    const job = this.current();
    if (job && near(job, from)) {
      this.finish(job.train, job.task);
      return true;
    }
    if (!near(PORT_POST, from)) return false;
    this.toggle();
    return true;
  }

  private finish(train: Train, task: PortTask) {
    const { id, name } = train.plan;
    const tasks = [...this.done(id), task];
    const portDuty = { ...this.save.data.portDuty, [id]: tasks };
    const paid = tasks.length === PORT_TASKS.length;
    const currency = this.save.data.currency + (paid ? PORT_PAY : 0);
    const reputation = this.save.data.reputation + (paid ? PORT_REPUTATION : 0);
    if (!this.save.commit({ portDuty, currency, reputation })) {
      this.say('Blocked: could not save, nothing was changed');
      return;
    }
    if (!paid) {
      this.say(`${name}: ${tasks.length} of ${PORT_TASKS.length} done.`);
      return;
    }
    this.sim.hurry(train);
    this.bus.emit('economy:changed', { currency, reputation });
    this.say(`${name} cleared to leave: +${PORT_PAY} coins, +${PORT_REPUTATION} reputation`);
  }

  private say(message: string) {
    this.bus.emit('toast', { message });
  }
}
