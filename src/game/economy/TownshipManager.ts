import type { EventBus } from '../core/EventBus';
import type { GameState } from '../core/GameState';
import type { SaveManager } from '../save/SaveManager';
import type { SaveData } from '../core/types';

export type TownPlotDef = {
  id: string;
  label: string;
  position: [number, number, number];
  waterBlocked?: boolean;
  blockedReason?: string;
};

export type TownBuildingRecipe = {
  id: string;
  name: string;
  planksCost: number;
  coinsCost: number;
  repReward: number;
};

export type TownOrderDef = {
  id: string;
  title: string;
  requiredPlotId: string;
  requiredBuildingId: string;
  requiredPlanks: number;
  coinReward: number;
  repReward: number;
};

export type ActionResult = {
  ok: boolean;
  reason?: string;
};

export const TOWN_PLOTS: TownPlotDef[] = [
  { id: 'plot_town_01', label: 'Plot 1 (West Lawn, Workshop Pad)', position: [-27, 0.16, -4] },
  { id: 'plot_town_02', label: 'Plot 2 (West Lawn, Cottage Pad)', position: [-27, 0.16, 7] },
  {
    id: 'plot_water_invalid',
    label: 'Harbour Water Basin',
    position: [55.5, 0.16, -3],
    waterBlocked: true,
    blockedReason: 'Blocked: invalid terrain (open water)',
  },
];

export const TOWN_RECIPES: Record<string, TownBuildingRecipe> = {
  town_workshop: {
    id: 'town_workshop',
    name: 'Plank Workshop',
    planksCost: 2,
    coinsCost: 60,
    repReward: 15,
  },
  town_cottage: {
    id: 'town_cottage',
    name: 'Timber Cottage',
    planksCost: 2,
    coinsCost: 50,
    repReward: 12,
  },
};

export const TOWN_ORDERS: TownOrderDef[] = [
  {
    id: 'order_sawmill_01',
    title: 'Harbour Timber Crate Order',
    requiredPlotId: 'plot_town_01',
    requiredBuildingId: 'town_workshop',
    requiredPlanks: 1,
    coinReward: 120,
    repReward: 25,
  },
  {
    id: 'order_cottage_01',
    title: 'Coastal Cottage Supply Order',
    requiredPlotId: 'plot_town_02',
    requiredBuildingId: 'town_cottage',
    requiredPlanks: 1,
    coinReward: 95,
    repReward: 20,
  },
];

export class TownshipManager {
  selectedPlotId = 'plot_town_01';
  selectedRecipeId = 'town_workshop';

  constructor(
    private readonly state: GameState,
    private readonly save: SaveManager,
    private readonly bus: EventBus,
  ) {}

  getPlotState(plotId: string): { buildingId: string | null; stage: 'empty' | 'built' } {
    return this.save.data.plots[plotId] ?? { buildingId: null, stage: 'empty' };
  }

  isOrderCompleted(orderId: string): boolean {
    return this.save.data.completedOrders.includes(orderId);
  }

  /**
   * Sawmill recipe: 2 wood -> 2 planks.
   */
  canProcessSawmill(): ActionResult {
    const wood = this.state.inventory.wood ?? 0;
    if (wood < 2) {
      return { ok: false, reason: `Blocked: need 2 wood (have ${wood})` };
    }
    return { ok: true };
  }

  processSawmill(): ActionResult {
    const check = this.canProcessSawmill();
    if (!check.ok) {
      this.bus.emit('toast', { message: check.reason! });
      return check;
    }
    this.state.addResource('wood', -2);
    this.state.addResource('planks', 2);
    this.bus.emit('township:changed', {});
    this.bus.emit('toast', { message: 'Sawmill processed 2 wood -> 2 planks' });
    return { ok: true };
  }

  validatePlacement(plotId: string, recipeId: string): ActionResult {
    const plot = TOWN_PLOTS.find((p) => p.id === plotId);
    if (!plot) return { ok: false, reason: 'Blocked: unknown plot' };
    if (plot.waterBlocked) return { ok: false, reason: plot.blockedReason ?? 'Blocked: invalid terrain' };

    const cur = this.getPlotState(plotId);
    if (cur.stage === 'built' || cur.buildingId) {
      return { ok: false, reason: 'Blocked: plot already occupied' };
    }

    const recipe = TOWN_RECIPES[recipeId];
    if (!recipe) return { ok: false, reason: 'Blocked: unknown building recipe' };

    const planks = this.state.inventory.planks ?? 0;
    if (planks < recipe.planksCost) {
      return { ok: false, reason: `Blocked: need ${recipe.planksCost} planks (have ${planks})` };
    }
    if (this.state.currency < recipe.coinsCost) {
      return { ok: false, reason: `Blocked: need ${recipe.coinsCost} coins (have ${this.state.currency})` };
    }
    return { ok: true };
  }

  buildOnPlot(plotId: string, recipeId = 'town_workshop'): ActionResult {
    const check = this.validatePlacement(plotId, recipeId);
    if (!check.ok) {
      this.bus.emit('toast', { message: check.reason! });
      return check;
    }
    const recipe = TOWN_RECIPES[recipeId];
    const plots = {
      ...this.save.data.plots,
      [plotId]: { buildingId: recipe.id, stage: 'built' as const },
    };
    const failed = this.commitTrade(-recipe.planksCost, -recipe.coinsCost, recipe.repReward, { plots });
    if (failed) return failed;
    this.bus.emit('township:changed', { plotId, buildingId: recipe.id });
    this.bus.emit('toast', { message: `Built ${recipe.name} on ${plotId} (+${recipe.repReward} rep)` });
    return { ok: true };
  }

  canCompleteOrder(orderId: string): ActionResult {
    const order = TOWN_ORDERS.find((o) => o.id === orderId);
    if (!order) return { ok: false, reason: 'Blocked: unknown order' };
    if (this.isOrderCompleted(order.id)) {
      return { ok: false, reason: 'Completed (reward already claimed)' };
    }
    const plot = this.getPlotState(order.requiredPlotId);
    if (plot.stage !== 'built' || plot.buildingId !== order.requiredBuildingId) {
      const reqName = TOWN_RECIPES[order.requiredBuildingId]?.name ?? order.requiredBuildingId;
      return { ok: false, reason: `Blocked: build ${reqName} on ${order.requiredPlotId} first` };
    }
    const planks = this.state.inventory.planks ?? 0;
    if (planks < order.requiredPlanks) {
      return { ok: false, reason: `Blocked: need ${order.requiredPlanks} plank (have ${planks})` };
    }
    return { ok: true };
  }

  completeOrder(orderId: string): ActionResult {
    const check = this.canCompleteOrder(orderId);
    if (!check.ok) {
      this.bus.emit('toast', { message: check.reason! });
      return check;
    }
    const order = TOWN_ORDERS.find((o) => o.id === orderId)!;
    const completedOrders = [...this.save.data.completedOrders, order.id];
    const failed = this.commitTrade(-order.requiredPlanks, order.coinReward, order.repReward, { completedOrders });
    if (failed) return failed;
    this.bus.emit('township:changed', { orderId: order.id });
    this.bus.emit('toast', { message: `Order complete: +${order.coinReward} coins, +${order.repReward} rep` });
    return { ok: true };
  }

  /** Saves planks, coins, reputation and the township change in one write. Returns the failure, if any. */
  private commitTrade(planks: number, coins: number, rep: number, patch: Partial<SaveData>): ActionResult | null {
    const { inventory, currency, reputation } = this.save.data;
    const next = {
      inventory: { ...inventory, planks: Math.max(0, (inventory.planks ?? 0) + planks) },
      currency: Math.max(0, currency + coins),
      reputation: Math.max(0, reputation + rep),
    };
    if (!this.save.commit({ ...patch, ...next })) {
      const reason = 'Blocked: could not save, nothing was changed';
      this.bus.emit('toast', { message: reason });
      return { ok: false, reason };
    }
    this.bus.emit('inventory:changed', { inventory: next.inventory });
    this.bus.emit('economy:changed', { currency: next.currency, reputation: next.reputation });
    return null;
  }
}
