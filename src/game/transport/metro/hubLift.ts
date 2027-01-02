/**
 * The lift car in the Central hub's tower: it runs between the hall floor and the ring deck, waiting a few
 * seconds at each end. People ride it because the walkway takes its height as the floor under them.
 */
import { FLOOR, HUB_WAY } from '../../../data/metroPlan.ts';

const DWELL = 6;
const SPEED = 2;

export class HubLift {
  /** Height of the car's floor. */
  y = FLOOR;
  private phase: 'bottom' | 'up' | 'top' | 'down' = 'bottom';
  private timer = DWELL;

  update(dt: number) {
    if (this.phase === 'bottom' || this.phase === 'top') {
      this.timer -= dt;
      if (this.timer <= 0) this.phase = this.phase === 'bottom' ? 'up' : 'down';
      return;
    }
    this.y += (this.phase === 'up' ? 1 : -1) * SPEED * dt;
    if (this.phase === 'up' && this.y >= HUB_WAY.deckTop) {
      [this.y, this.phase, this.timer] = [HUB_WAY.deckTop, 'top', DWELL];
    } else if (this.phase === 'down' && this.y <= FLOOR) {
      [this.y, this.phase, this.timer] = [FLOOR, 'bottom', DWELL];
    }
  }
}
