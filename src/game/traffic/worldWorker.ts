/**
 * Runs the signals on a fixed step, away from the main thread. The state buffer goes back
 * and forth by transfer, so nothing is copied between the two threads.
 */
import { JUNCTIONS } from './junctions.ts';
import { IntersectionSystem, type Group } from './signals.ts';

export const SIGNAL_STEP = 0.05;

export type ToWorker =
  | { kind: 'tick'; dt: number; buffer: ArrayBuffer }
  | { kind: 'override'; junction: number; mode: number; group: Group };

const system = new IntersectionSystem(JUNCTIONS);
let owed = 0;

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToWorker>) => void;
  postMessage: (message: ArrayBuffer, transfer: Transferable[]) => void;
};

scope.onmessage = ({ data }) => {
  if (data.kind === 'override') {
    system.override(data.junction, data.mode, data.group);
    return;
  }
  owed += data.dt;
  while (owed >= SIGNAL_STEP) {
    system.step(SIGNAL_STEP);
    owed -= SIGNAL_STEP;
  }
  new Uint8Array(data.buffer).set(system.state);
  scope.postMessage(data.buffer, [data.buffer]);
};
