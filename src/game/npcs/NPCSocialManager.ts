import type { NPCController } from './NPCController';

type SocialPair = {
  a: NPCController;
  b: NPCController;
  timer: number;
};

/**
 * Coordinates spontaneous NPC social conversations:
 * nearby idle/walking NPCs pause, face each other, exchange talking/listening gestures
 * and facial expressions, then resume their daily schedules.
 */
export class NPCSocialManager {
  private pairs: SocialPair[] = [];
  private cooldowns: Map<string, number> = new Map();

  /** Ends a chat without ending this NPC's talk, for when the player starts talking to them. */
  release(npc: NPCController) {
    const i = this.pairs.findIndex((p) => p.a === npc || p.b === npc);
    if (i < 0) return;
    const { a, b } = this.pairs[i];
    (a === npc ? b : a).endTalk();
    this.cooldowns.set(a.def.id, 14);
    this.cooldowns.set(b.def.id, 14);
    this.pairs.splice(i, 1);
  }

  update(dt: number, npcs: NPCController[]) {
    for (const [id, cd] of this.cooldowns) {
      if (cd - dt <= 0) this.cooldowns.delete(id);
      else this.cooldowns.set(id, cd - dt);
    }

    // Update active conversation pairs
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const pair = this.pairs[i];
      pair.timer -= dt;
      if (
        pair.timer <= 0 ||
        (pair.a.fsm.state !== 'talking' && pair.a.fsm.state !== 'listening') ||
        (pair.b.fsm.state !== 'talking' && pair.b.fsm.state !== 'listening')
      ) {
        if (pair.a.fsm.state === 'talking' || pair.a.fsm.state === 'listening') pair.a.endTalk();
        if (pair.b.fsm.state === 'talking' || pair.b.fsm.state === 'listening') pair.b.endTalk();
        this.cooldowns.set(pair.a.def.id, 14);
        this.cooldowns.set(pair.b.def.id, 14);
        this.pairs.splice(i, 1);
      }
    }

    // Opportunistically pair two nearby available NPCs
    if (this.pairs.length >= 2) return;
    for (let i = 0; i < npcs.length; i++) {
      const a = npcs[i];
      if (this.cooldowns.has(a.def.id)) continue;
      if (a.fsm.state !== 'idle' && a.fsm.state !== 'looking') continue;

      for (let j = i + 1; j < npcs.length; j++) {
        const b = npcs[j];
        if (this.cooldowns.has(b.def.id)) continue;
        if (b.fsm.state !== 'idle' && b.fsm.state !== 'looking') continue;

        const d = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        if (d < 1.85 && d > 0.55) {
          a.beginSocialChat(b.position, true);
          b.beginSocialChat(a.position, false);
          this.pairs.push({ a, b, timer: 4.5 });
          return;
        }
      }
    }
  }
}
