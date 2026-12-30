/**
 * Something that runs between two stops and carries one passenger at a time: the lift, and the
 * people mover. It waits where it was left, so from the other stop it has to be called first.
 */
export type Stop = { x: number; y: number; z: number };

export class Carriage {
  /** 0 at the first stop, 1 at the second. */
  at = 0;
  private target = 0;
  riding = false;

  constructor(readonly stops: readonly [Stop, Stop], readonly seconds: number) {}

  get moving() {
    return this.at !== this.target;
  }

  /** The car's floor, eased in and out. */
  get position(): Stop {
    const [a, b] = this.stops;
    const t = this.at * this.at * (3 - 2 * this.at);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }

  /** Someone at `stop` presses the button: they board if it is there, and it comes if not. */
  press(stop: 0 | 1): 'boarded' | 'called' | 'busy' {
    if (this.moving) return 'busy';
    if (this.at !== stop) {
      this.target = stop;
      return 'called';
    }
    this.riding = true;
    this.target = 1 - stop;
    return 'boarded';
  }

  /** Returns the stop a passenger has just arrived at, once. */
  update(dt: number): 0 | 1 | null {
    if (!this.moving) return null;
    const step = dt / this.seconds;
    this.at = this.target > this.at ? Math.min(this.target, this.at + step) : Math.max(this.target, this.at - step);
    if (this.moving || !this.riding) return null;
    this.riding = false;
    return this.at as 0 | 1;
  }
}
