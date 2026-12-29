/** What sets one road vehicle's cabin apart from another's, in metres from the middle of the car on the ground. */
import type { VehicleKind } from '../TrafficManager';

export type CabinSpec = {
  /** The driver's eye: to the left of centre, above the road, and ahead of the middle. */
  eye: { x: number; y: number; z: number };
  /** Inside width, roof height, and how far ahead the windscreen's foot is. */
  width: number;
  roof: number;
  screen: number;
  /** Steering wheel radius, and how far it leans back from upright. */
  wheel: number;
  lean: number;
  seats: number;
  leather: number;
  trim: number;
  accent: number;
  paint: number;
  /** What only this kind carries. */
  extra: 'none' | 'meter' | 'police' | 'cargo' | 'bus' | 'sport' | 'screen';
  rear: 'bench' | 'none' | 'rows';
};

const saloon: CabinSpec = {
  eye: { x: 0.38, y: 1.34, z: -0.22 }, width: 1.72, roof: 1.62, screen: 0.95, wheel: 0.19, lean: 0.38,
  seats: 0x454b56, leather: 0x2a2e37, trim: 0x59616d, accent: 0xf7941d, paint: 0x3b729c, extra: 'screen', rear: 'bench',
};

export const CABINS: Readonly<Record<VehicleKind, CabinSpec>> = {
  sedan: saloon,
  hatchback: { ...saloon, seats: 0x5a6375, trim: 0x474d57, accent: 0xd8dde4, paint: 0x7a8699, roof: 1.66 },
  taxi: { ...saloon, seats: 0x8a6a2a, accent: 0xf2c230, paint: 0xe6b832, extra: 'meter' },
  police: { ...saloon, seats: 0x1c2230, trim: 0x454d5a, accent: 0x3b82f6, paint: 0xf5f5f0, extra: 'police', rear: 'bench' },
  sports: { ...saloon, eye: { x: 0.4, y: 1.1, z: -0.4 }, roof: 1.34, screen: 0.85, wheel: 0.175, lean: 0.28, seats: 0x8f1f1a, accent: 0xd8342b, paint: 0xc4452f, rear: 'none' },
  coupe: { ...saloon, eye: { x: 0.39, y: 1.2, z: -0.3 }, roof: 1.46, seats: 0x6b4a32, trim: 0x6a5c4e, accent: 0xc9a06a, paint: 0x2c6e7a },
  van: { ...saloon, eye: { x: 0.45, y: 1.74, z: 0.38 }, width: 1.85, roof: 2.15, screen: 1.55, wheel: 0.21, lean: 0.6, accent: 0x9aa3ad, paint: 0xd96b43, extra: 'cargo', rear: 'none' },
  schoolbus: { ...saloon, eye: { x: 0.62, y: 2.14, z: 2.2 }, width: 2.3, roof: 2.75, screen: 3.45, wheel: 0.27, lean: 0.9, seats: 0x27476b, trim: 0x5a626e, accent: 0xf0b429, paint: 0xf0b429, extra: 'bus', rear: 'rows' },
  // The airport's ground vehicles, seated where their cabs are in `airport/vehicles.ts`.
  rampcar: { ...saloon, eye: { x: 0.42, y: 1.6, z: 0.1 }, width: 1.8, roof: 1.88, screen: 1.45, accent: 0x2356a8, paint: 0xf5f5f0, extra: 'screen', rear: 'none' },
  pushtug: { ...saloon, eye: { x: 0.4, y: 1.86, z: 0 }, width: 1.9, roof: 2.12, screen: 1, wheel: 0.22, lean: 0.55, accent: 0xe9b010, paint: 0xf5f5f0, extra: 'none', rear: 'none' },
  fueltruck: { ...saloon, eye: { x: 0.55, y: 2.18, z: 2.85 }, width: 2.1, roof: 2.45, screen: 3.85, wheel: 0.25, lean: 0.8, accent: 0xc23a2c, paint: 0xf5f5f0, extra: 'none', rear: 'none' },
  bagtractor: { ...saloon, eye: { x: 0.32, y: 1.68, z: -0.4 }, width: 1.4, roof: 1.95, screen: 0.5, wheel: 0.18, lean: 0.55, accent: 0xe9b010, paint: 0xf5f5f0, extra: 'none', rear: 'none' },
};

/** What the dashboard reads. The game has no engine, so there is no rev, fuel or heat to show. */
export function driveReadout(speed: number) {
  return { kmh: Math.round(Math.abs(speed) * 3.6), gear: speed < -0.1 ? 'R' : speed > 0.1 ? 'D' : 'N' };
}
