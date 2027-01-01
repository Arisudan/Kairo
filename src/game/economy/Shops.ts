/** Buying at the airport's shops: the coins and the goods change in one write, or neither does. */
import { ITEMS } from '../../data/airportShops.ts';
import type { EventBus } from '../core/EventBus';
import type { SaveManager } from '../save/SaveManager';

export const MAX_OWNED = 99;

export function buy(save: Pick<SaveManager, 'data' | 'commit'>, bus: Pick<EventBus, 'emit'>, id: string): boolean {
  const item = ITEMS.get(id);
  if (!item) return false;
  const { currency, reputation, shopping = {} } = save.data;
  const owned = shopping[id] ?? 0;
  const refuse = currency < item.price ? `${item.name} costs ${item.price} coins` : owned >= MAX_OWNED ? `You have enough of those` : null;
  if (refuse) {
    bus.emit('toast', { message: refuse });
    return false;
  }
  const left = currency - item.price;
  if (!save.commit({ currency: left, shopping: { ...shopping, [id]: owned + 1 } })) {
    bus.emit('toast', { message: 'Could not save, nothing was bought' });
    return false;
  }
  bus.emit('economy:changed', { currency: left, reputation });
  bus.emit('toast', { message: `Bought: ${item.name} (−${item.price} coins)` });
  return true;
}
