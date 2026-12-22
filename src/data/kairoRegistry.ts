import { featured, perception, more, contributions } from './site';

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
  href: string;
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

export const KAIRO_EXHIBITS: KairoExhibitDef[] = [
  {
    id: 'ex_sweepsar',
    pinId: 'sweepsar',
    districtId: 'kairo_central',
    title: featured[0].name,
    tier: 'C',
    tierLabel: TIER_LABELS.C,
    summary: featured[0].text,
    stack: featured[0].stack,
    href: featured[0].href,
  },
  {
    id: 'ex_drone15',
    pinId: 'drone15',
    districtId: 'aviation',
    title: featured[1].name,
    tier: 'A',
    tierLabel: TIER_LABELS.A,
    summary: featured[1].text,
    stack: featured[1].stack,
    href: featured[1].href,
  },
  {
    id: 'ex_walle',
    pinId: 'walle',
    districtId: 'kairo_central',
    title: featured[2].name,
    tier: 'B',
    tierLabel: TIER_LABELS.B,
    summary: featured[2].text,
    stack: featured[2].stack,
    href: featured[2].href,
  },
  {
    id: 'ex_toolkit',
    pinId: 'toolkit',
    districtId: 'aviation',
    title: featured[3].name,
    tier: 'C',
    tierLabel: TIER_LABELS.C,
    summary: featured[3].text,
    stack: featured[3].stack,
    href: featured[3].href,
  },
  {
    id: 'ex_slam',
    pinId: 'slam',
    districtId: 'research',
    title: perception[0].name,
    tier: 'C',
    tierLabel: TIER_LABELS.C,
    summary: perception[0].text,
    stack: perception[0].stack,
    href: perception[0].href,
  },
  {
    id: 'ex_aster',
    pinId: 'embedded',
    districtId: 'innovation',
    title: more[0].name,
    tier: 'B',
    tierLabel: TIER_LABELS.B,
    summary: more[0].text,
    stack: more[0].stack,
    href: more[0].href,
  },
  {
    id: 'ex_oss',
    pinId: 'oss',
    districtId: 'innovation',
    title: `${contributions[0].repo} & OSS`,
    tier: 'C',
    tierLabel: TIER_LABELS.C,
    summary: 'Upstream flight-control fixes and open-source engineering contributions.',
    stack: ['PX4', 'ArduPilot', 'KOMPAS-GCS'],
    href: contributions[0].href,
  },
];

export function getExhibitByPinId(pinId: string): KairoExhibitDef | undefined {
  return KAIRO_EXHIBITS.find((e) => e.pinId === pinId);
}
