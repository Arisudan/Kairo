/** Runs the townspeople on a fixed step, off the main thread. */
import { SMART_OBJECTS, ZONES } from '../../data/crowdPlan.ts';
import { CrowdSim, type CrowdInput, type Grid } from './CrowdSim.ts';

export type ToCrowd =
  | { kind: 'start'; grid: Grid }
  | { kind: 'tick'; dt: number; input: CrowdInput; buffer: ArrayBuffer }
  | { kind: 'greet'; x: number; z: number };

export const STEP = 1 / 15;
let sim: CrowdSim | null = null;
let owed = 0;
const post = self.postMessage.bind(self) as (message: unknown, transfer: Transferable[]) => void;

self.onmessage = ({ data }: MessageEvent<ToCrowd>) => {
  if (data.kind === 'start') sim = new CrowdSim(data.grid, SMART_OBJECTS, ZONES);
  else if (data.kind === 'greet') sim?.greet(data.x, data.z);
  else if (sim) {
    owed = Math.min(0.5, owed + data.dt);
    for (; owed >= STEP; owed -= STEP) sim.step(STEP, data.input);
    new Float32Array(data.buffer).set(sim.buffer);
    post(data.buffer, [data.buffer]);
  }
};
