/**
 * Plank deliveries the player drives across town. Positions are in metres and lie on roads,
 * so that every run can be driven.
 */
export type DeliveryRun = {
  id: string;
  title: string;
  place: string;
  x: number;
  z: number;
  planks: number;
  coins: number;
  rep: number;
};

export const DELIVERY_RUNS: readonly DeliveryRun[] = [
  { id: 'run_port', title: 'Port crates', place: 'Port turning yard', x: 108.5, z: -44.6, planks: 2, coins: 90, rep: 8 },
  { id: 'run_hospital', title: 'Hospital repairs', place: 'Hospital road', x: -37, z: -68, planks: 2, coins: 100, rep: 10 },
  { id: 'run_airport', title: 'Airport fencing', place: 'Airport forecourt', x: 0, z: -591, planks: 3, coins: 170, rep: 14 },
  { id: 'run_island', title: 'Island homes', place: 'Island end of the bridge', x: 366, z: 90.3, planks: 4, coins: 280, rep: 22 },
];

/**
 * Air freight taken at the airport cargo desk. It costs no planks: each flight brings one load,
 * which is what limits it.
 */
export const CARGO_RUNS: readonly DeliveryRun[] = [
  { id: 'cargo_port', title: 'Air freight', place: 'Port turning yard', x: 108.5, z: -44.6, planks: 0, coins: 60, rep: 6 },
  { id: 'cargo_hospital', title: 'Medical supplies', place: 'Hospital road', x: -37, z: -68, planks: 0, coins: 70, rep: 9 },
  { id: 'cargo_island', title: 'Island mail', place: 'Island end of the bridge', x: 366, z: 90.3, planks: 0, coins: 180, rep: 14 },
];

export const deliveryRun = (id: unknown): DeliveryRun | null =>
  [...DELIVERY_RUNS, ...CARGO_RUNS].find((run) => run.id === id) ?? null;
