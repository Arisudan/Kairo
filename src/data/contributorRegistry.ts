export type ContributionCategory =
  | 'code'
  | 'art'
  | 'animation'
  | 'design'
  | 'docs'
  | 'testing'
  | 'accessibility'
  | 'audio'
  | 'community';

export type HouseStyle = 'cottage' | 'modern' | 'studio';
export type HouseAccent = 'terracotta' | 'teal' | 'ochre' | 'sage';

export type Contributor = {
  id: string;
  displayName: string;
  handle?: string;
  roleTags: string[];
  bio?: string;
  links: { label: string; url: string }[];
  houseId: string;
  contributionIds: string[];
  profileVisible: boolean;
  isSample?: boolean;
};

export type Contribution = {
  id: string;
  contributorId: string;
  category: ContributionCategory;
  title: string;
  summary: string;
  sourceUrl?: string;
  status: 'proposed' | 'accepted' | 'reverted';
  acceptedAt?: string;
};

export type ContributorPlotDef = {
  houseId: string;
  label: string;
  position: [number, number, number];
};

export const HOUSE_STYLE_LABELS: Record<HouseStyle, string> = {
  cottage: 'Coastal Cottage',
  modern: 'Timber Studio',
  studio: 'Harbour Loft',
};

export const HOUSE_ACCENT_HEX: Record<HouseAccent, { label: string; hex: number }> = {
  terracotta: { label: 'Terracotta', hex: 0xc84b31 },
  teal: { label: 'Coastal Teal', hex: 0x2c6e7a },
  ochre: { label: 'Sunlit Ochre', hex: 0xd99b26 },
  sage: { label: 'Harbour Sage', hex: 0x5c8057 },
};

export const CONTRIBUTOR_PLOTS: ContributorPlotDef[] = [
  { houseId: 'plot_contrib_01', label: 'Plot C1', position: [28.0, 0.16, 1.0] },
  { houseId: 'plot_contrib_02', label: 'Plot C2 (Open)', position: [32.0, 0.16, 1.0] },
  { houseId: 'plot_contrib_03', label: 'Plot C3 (Open)', position: [32.0, 0.16, 5.2] },
];

export const CONTRIBUTOR_REGISTRY: Contributor[] = [
  {
    id: 'contrib_sample_qa',
    displayName: 'Sample Contributor (QA Demo)',
    handle: 'sample-demo',
    roleTags: ['QA Sample', 'Community'],
    bio: 'Seeded QA sample house demonstrating Contributor Island layout, safe customisation, and opt-in contribution cards. Not a real person.',
    links: [],
    houseId: 'plot_contrib_01',
    contributionIds: ['c_sample_01'],
    profileVisible: true,
    isSample: true,
  },
];

export const CONTRIBUTION_REGISTRY: Contribution[] = [
  {
    id: 'c_sample_01',
    contributorId: 'contrib_sample_qa',
    category: 'testing',
    title: 'Sample QA Verification House',
    summary: 'Demonstrates opt-in contributor housing, catalogue customisation, and visitor navigation.',
    status: 'accepted',
    acceptedAt: '2026-12-22',
  },
];

export function isSafeHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeHouseStyle(style: unknown): HouseStyle {
  return style === 'cottage' || style === 'modern' || style === 'studio' ? style : 'cottage';
}

export function sanitizeHouseAccent(accent: unknown): HouseAccent {
  return accent === 'terracotta' || accent === 'teal' || accent === 'ochre' || accent === 'sage'
    ? accent
    : 'terracotta';
}

export function getContributorForPlot(houseId: string): Contributor | null {
  const c = CONTRIBUTOR_REGISTRY.find((x) => x.houseId === houseId && x.profileVisible);
  if (!c) return null;
  return {
    ...c,
    links: c.links.filter((l) => isSafeHttpUrl(l.url)),
  };
}

export function getContributionsForContributor(contributorId: string): Contribution[] {
  return CONTRIBUTION_REGISTRY.filter((c) => c.contributorId === contributorId && c.status === 'accepted');
}

export function validateContributorRegistry(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const seenHouses = new Set<string>();
  const validPlots = new Set(CONTRIBUTOR_PLOTS.map((p) => p.houseId));

  for (const c of CONTRIBUTOR_REGISTRY) {
    if (seenIds.has(c.id)) errors.push(`Duplicate contributor id: ${c.id}`);
    seenIds.add(c.id);

    if (c.profileVisible) {
      if (seenHouses.has(c.houseId)) errors.push(`Duplicate houseId for opted-in contributor: ${c.houseId}`);
      seenHouses.add(c.houseId);
      if (!validPlots.has(c.houseId)) errors.push(`Unknown contributor plot: ${c.houseId}`);
    }

    for (const l of c.links) {
      if (!isSafeHttpUrl(l.url)) errors.push(`Unsafe link URL on ${c.id}: ${l.url}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
