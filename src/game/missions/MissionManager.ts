import type { EventBus } from '../core/EventBus';
import type { GameState } from '../core/GameState';
import type { SaveManager } from '../save/SaveManager';

export type MissionDef = {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  rewardRep: number;
};

export const MISSION_REGISTRY: MissionDef[] = [
  {
    id: 'm1_talk_npc',
    title: 'Meet a Local',
    description: 'Speak with any resident or engineer in Town View or Adventure Mode.',
    target: 1,
    rewardCoins: 80,
    rewardRep: 10,
  },
  {
    id: 'm2_drive_car',
    title: 'Coastal Cruise',
    description: 'Enter and drive a city vehicle (press F near a car).',
    target: 1,
    rewardCoins: 120,
    rewardRep: 20,
  },
  {
    id: 'm3_deliver_goods',
    title: 'Supply Run',
    description: 'Deliver produced goods to the Harbour or Town Economy.',
    target: 1,
    rewardCoins: 160,
    rewardRep: 25,
  },
  {
    id: 'm4_upgrade_facility',
    title: 'Township Builder',
    description: 'Upgrade any Engineering or Robotics facility to Level 2.',
    target: 1,
    rewardCoins: 200,
    rewardRep: 35,
  },
];

export class MissionManager {
  constructor(
    private readonly save: SaveManager,
    private readonly state: GameState,
    private readonly bus: EventBus,
  ) {
    this.bus.on('vehicle:entered', () => this.advance('m2_drive_car', 1));
    this.bus.on('delivery:completed', () => this.advance('m3_deliver_goods', 1));
    this.bus.on('building:upgraded', () => this.advance('m4_upgrade_facility', 1));
  }

  recordNpcTalk() {
    this.advance('m1_talk_npc', 1);
  }

  getActiveMission(): { def: MissionDef; progress: number } | null {
    const done = new Set(this.save.data.completedMissions);
    const next = MISSION_REGISTRY.find((m) => !done.has(m.id));
    if (!next) return null;
    return { def: next, progress: this.save.data.missionProgress[next.id] ?? 0 };
  }

  advance(missionId: string, delta: number) {
    const def = MISSION_REGISTRY.find((m) => m.id === missionId);
    if (!def) return;
    if (this.save.data.completedMissions.includes(missionId)) return;

    const cur = this.save.data.missionProgress[missionId] ?? 0;
    const next = Math.min(def.target, cur + delta);
    const missionProgress = { ...this.save.data.missionProgress, [missionId]: next };
    const completed = next >= def.target;

    const completedMissions = completed
      ? [...this.save.data.completedMissions, missionId]
      : this.save.data.completedMissions;

    this.save.update({ missionProgress, completedMissions });
    this.bus.emit('mission:updated', { missionId, progress: next, completed });

    if (completed) {
      this.state.addCurrency(def.rewardCoins);
      this.state.addReputation(def.rewardRep);
      this.bus.emit('toast', { message: `Mission Complete: ${def.title} (+${def.rewardCoins} coins)` });
    }
  }
}
