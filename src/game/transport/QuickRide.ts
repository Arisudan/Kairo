import type { EventBus } from '../core/EventBus.ts';
import type { SaveManager } from '../save/SaveManager.ts';

export const CAB_FARE = 25;

/** The cab and the shuttle: the picture fades, and the rider is there. One ride at a time. */
export class QuickRide {
  /** Set from paying until arrival, so a second press neither pays nor leaves again. */
  due = false;

  constructor(private readonly fade: (then: () => void) => void) {}

  go(arrive: () => void): boolean {
    if (this.due) return false;
    this.due = true;
    this.fade(() => {
      this.due = false;
      arrive();
    });
    return true;
  }

  cab(save: Pick<SaveManager, 'data' | 'commit'>, bus: Pick<EventBus, 'emit'>, arrive: () => void): boolean {
    if (this.due) return false;
    const currency = save.data.currency - CAB_FARE;
    const refuse = (message: string) => {
      bus.emit('toast', { message });
      return false;
    };
    if (currency < 0) return refuse(`A cab into town costs ${CAB_FARE} coins`);
    if (!save.commit({ currency })) return refuse('Could not save, the cab did not leave');
    bus.emit('economy:changed', { currency, reputation: save.data.reputation });
    return this.go(arrive);
  }
}
