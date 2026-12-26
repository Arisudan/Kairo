/** The main thread's view of the signals, fed by the worker, or run here if there is none. */
import { JUNCTIONS } from './junctions.ts';
import { IntersectionSystem, STRIDE, type Group } from './signals.ts';
import type { ToWorker } from './worldWorker.ts';

const STEP = 0.05;

export class SignalClient {
  /** `STRIDE` bytes a junction; see `signals.ts`. */
  readonly state = new Uint8Array(JUNCTIONS.length * STRIDE);
  private worker: Worker | null = null;
  private local: IntersectionSystem | null = null;
  private buffer: ArrayBuffer | null = new ArrayBuffer(JUNCTIONS.length * STRIDE);
  private owed = 0;

  constructor() {
    try {
      this.worker = new Worker(new URL('./worldWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
        this.buffer = data;
        this.state.set(new Uint8Array(data));
      };
      this.worker.onerror = () => this.runHere();
    } catch {
      this.runHere();
    }
    this.state.set(new IntersectionSystem(JUNCTIONS).state);
  }

  private runHere() {
    this.worker?.terminate();
    this.worker = null;
    this.local = new IntersectionSystem(JUNCTIONS);
  }

  update(dt: number) {
    this.owed = Math.min(1, this.owed + dt);
    if (this.local) {
      for (; this.owed >= STEP; this.owed -= STEP) this.local.step(STEP);
      this.state.set(this.local.state);
    } else if (this.worker && this.buffer && this.owed >= STEP) {
      const message: ToWorker = { kind: 'tick', dt: this.owed, buffer: this.buffer };
      this.worker.postMessage(message, [this.buffer]);
      this.buffer = null;
      this.owed = 0;
    }
  }

  override(junction: number, mode: number, group: Group = 0) {
    this.local?.override(junction, mode, group);
    this.worker?.postMessage({ kind: 'override', junction, mode, group } satisfies ToWorker);
  }

  dispose() {
    this.worker?.terminate();
  }
}
