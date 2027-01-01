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
  { id: 'robotics_yard', name: 'Robotics Yard', theme: 'Transport depot, field workbench & ground robots', status: 'implemented' },
  { id: 'research', name: 'Research District', theme: 'Visual SLAM, ROS 2, edge-AI & computer-vision labs', status: 'planned' },
  { id: 'industrial', name: 'Industrial District', theme: 'Factories, resource production chains & deliveries', status: 'planned' },
  { id: 'innovation', name: 'Innovation District', theme: 'Open-source studios, infotainment & hardware demos', status: 'planned' },
  { id: 'harbour', name: 'Harbour District', theme: 'Port, freight logistics & inter-island sea transport', status: 'implemented' },
  { id: 'hospital', name: 'Hospital District', theme: 'General hospital, pharmacy & recovery garden', status: 'implemented' },
  { id: 'railway', name: 'Railway District', theme: 'Station, platform & level crossing', status: 'implemented' },
  { id: 'airport', name: 'Airport District', theme: 'Terminal, control tower, hangar & runway', status: 'implemented' },
  { id: 'beach', name: 'Beach District', theme: 'South shore sand, huts & lifeguard tower', status: 'implemented' },
  { id: 'business', name: 'Business District', theme: 'Towers, plaza, hotel & convention centre', status: 'implemented' },
  { id: 'market', name: 'Market District', theme: 'Mall, cafés, cinema & flats over shops', status: 'implemented' },
  { id: 'uptown', name: 'Uptown', theme: 'Homes, gardens, school & community hall', status: 'implemented' },
  { id: 'civic', name: 'Civic Quarter', theme: 'Government, university, arena, police & fire', status: 'implemented' },
  { id: 'marina', name: 'Marina', theme: 'Promenade, pontoons, resort & restaurants', status: 'implemented' },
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
  ['toolkit', 'robotics_yard'],
  ['slam', 'research'],
  ['stack', 'industrial'],
  ['embedded', 'innovation'],
  ['more', 'innovation'],
  ['oss', 'innovation'],
  ['hello', 'harbour'],
  ['hospital', 'hospital'],
  ['station', 'railway'],
  ['airport', 'airport'],
  ['beach', 'beach'],
  ['harbourfront', 'harbour'],
  ['port', 'harbour'],
  ...['business', 'market', 'uptown', 'civic', 'marina'].map((id) => [id, id]),
]);

const exhibit = (id: string, pinId: string): KairoExhibitDef => {
  const districtId = PIN_DISTRICTS[pinId];
  const pin = pins.find((p) => p.id === pinId)!;
  return { id, pinId, districtId, title: pin.title, tier: 'C', tierLabel: TIER_LABELS.C, summary: pin.text, stack: pin.tags };
};

export const KAIRO_EXHIBITS: KairoExhibitDef[] = [
  exhibit('ex_sweepsar', 'sweepsar'),
  exhibit('ex_walle', 'walle'),
  exhibit('ex_toolkit', 'toolkit'),
  exhibit('ex_slam', 'slam'),
  exhibit('ex_aster', 'embedded'),
  exhibit('ex_oss', 'oss'),
];

export function getExhibitByPinId(pinId: string): KairoExhibitDef | undefined {
  return KAIRO_EXHIBITS.find((e) => e.pinId === pinId);
}
