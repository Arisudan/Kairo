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

const exhibit = (id: string, pinId: string, districtId: string): KairoExhibitDef => {
  const pin = pins.find((p) => p.id === pinId)!;
  return { id, pinId, districtId, title: pin.title, tier: 'C', tierLabel: TIER_LABELS.C, summary: pin.text, stack: pin.tags };
};

export const KAIRO_EXHIBITS: KairoExhibitDef[] = [
  exhibit('ex_sweepsar', 'sweepsar', 'kairo_central'),
  exhibit('ex_drone15', 'drone15', 'aviation'),
  exhibit('ex_walle', 'walle', 'kairo_central'),
  exhibit('ex_toolkit', 'toolkit', 'aviation'),
  exhibit('ex_slam', 'slam', 'research'),
  exhibit('ex_aster', 'embedded', 'innovation'),
  exhibit('ex_oss', 'oss', 'innovation'),
];

export function getExhibitByPinId(pinId: string): KairoExhibitDef | undefined {
  return KAIRO_EXHIBITS.find((e) => e.pinId === pinId);
}
