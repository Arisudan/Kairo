import { pins } from './world';

export type ExhibitTier = 'A' | 'B' | 'C';

export type KairoDistrictDef = {
  id: string;
  name: string;
  theme: string;
  status: 'implemented' | 'planned';
};

export type KairoExhibitDef = {
  id: string;
  pinId: string;
  districtId: string;
  title: string;
  tier: ExhibitTier;
  tierLabel: string;
  summary: string;
  stack: string[];
};

export const KAIRO_DISTRICTS: KairoDistrictDef[] = [
  { id: 'kairo_central', name: 'KAIRO Central', theme: 'Civic plaza, town ops, residential & road network', status: 'implemented' },
  { id: 'aviation', name: 'Aviation District', theme: 'UAV hangar, helipad, flight-test cage & drone R&D', status: 'implemented' },
  { id: 'research', name: 'Research District', theme: 'Visual SLAM, ROS 2, edge-AI & computer-vision labs', status: 'planned' },
  { id: 'industrial', name: 'Industrial District', theme: 'Factories, resource production chains & deliveries', status: 'planned' },
  { id: 'innovation', name: 'Innovation District', theme: 'Open-source studios, infotainment & hardware demos', status: 'planned' },
  { id: 'harbour', name: 'Harbour District', theme: 'Port, freight logistics & inter-island sea transport', status: 'implemented' },
];

export const TIER_LABELS: Record<ExhibitTier, string> = {
  A: 'Playable Simulation',
  B: 'Interactive Demo',
  C: 'Inspectable Exhibit',
};

/** The district each city pin stands in. Its status decides whether the map offers a route. */
export const PIN_DISTRICTS: Record<string, string> = Object.fromEntries([
  ['sweepsar', 'kairo_central'],
  ['walle', 'kairo_central'],
  ['ieee', 'kairo_central'],
  ['drone15', 'aviation'],
  ['toolkit', 'aviation'],
  ['slam', 'research'],
  ['stack', 'industrial'],
  ['embedded', 'innovation'],
  ['more', 'innovation'],
  ['oss', 'innovation'],
  ['hello', 'harbour'],
]);

const exhibit = (id: string, pinId: string): KairoExhibitDef => {
  const districtId = PIN_DISTRICTS[pinId];
  const pin = pins.find((p) => p.id === pinId)!;
  return { id, pinId, districtId, title: pin.title, tier: 'C', tierLabel: TIER_LABELS.C, summary: pin.text, stack: pin.tags };
};

export const KAIRO_EXHIBITS: KairoExhibitDef[] = [
  exhibit('ex_sweepsar', 'sweepsar'),
  exhibit('ex_drone15', 'drone15'),
  exhibit('ex_walle', 'walle'),
  exhibit('ex_toolkit', 'toolkit'),
  exhibit('ex_slam', 'slam'),
  exhibit('ex_aster', 'embedded'),
  exhibit('ex_oss', 'oss'),
];

export function getExhibitByPinId(pinId: string): KairoExhibitDef | undefined {
  return KAIRO_EXHIBITS.find((e) => e.pinId === pinId);
}
