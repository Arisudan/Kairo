export type BuildingCategory = 'shelters' | 'defence' | 'storage' | 'survival';

export interface BuildingRecipe {
  id: string;
  name: string;
  category: BuildingCategory;
  description: string;
  requirements: Record<string, number>;
}

export const BUILDING_RECIPES: BuildingRecipe[] = [
  {
    id: 'temporary_shelter',
    name: 'Temporary Shelter',
    category: 'shelters',
    description: 'Lean-to frame of timber logs. Protects from rain and wind.',
    requirements: { log: 4 },
  },
  {
    id: 'small_cabin',
    name: 'Small Cabin',
    category: 'shelters',
    description: 'Enclosed log cabin offering full weather insulation and rest.',
    requirements: { log: 8 },
  },
  {
    id: 'defensive_wall',
    name: 'Defensive Wall',
    category: 'defence',
    description: 'Palisade wall of sharpened logs to block hostile inhabitants.',
    requirements: { log: 5 },
  },
  {
    id: 'defensive_spikes',
    name: 'Defensive Spikes',
    category: 'defence',
    description: 'Angled wooden stakes that deter and injure charging enemies.',
    requirements: { stick: 6 },
  },
  {
    id: 'log_holder',
    name: 'Log Holder',
    category: 'storage',
    description: 'Timber rack for storing felled logs near your camp.',
    requirements: { stick: 6 },
  },
  {
    id: 'campfire',
    name: 'Campfire',
    category: 'survival',
    description: 'Stone-ringed fire pit for warmth, light, and cooking.',
    requirements: { stick: 4, small_stone: 4 },
  },
  {
    id: 'drying_rack',
    name: 'Drying Rack',
    category: 'survival',
    description: 'Wooden frame for curing raw meat so it lasts longer.',
    requirements: { stick: 5 },
  },
  {
    id: 'water_collector',
    name: 'Water Collector',
    category: 'survival',
    description: 'Elevated basin that gathers clean rainwater.',
    requirements: { stick: 4, log: 2 },
  },
];

/** Recipes that have a world model; the rest are listed but cannot be placed yet. */
const BUILDABLE = new Set(['temporary_shelter', 'campfire', 'defensive_wall', 'log_holder']);

export class BuildingBookSystem {
  isOpen = false;
  selectedId = 'temporary_shelter';
  private root: HTMLDivElement | null = null;
  private onSelectBlueprint: ((recipe: BuildingRecipe) => void) | null = null;

  constructor(onSelectBlueprint?: (recipe: BuildingRecipe) => void) {
    this.onSelectBlueprint = onSelectBlueprint ?? null;
  }

  toggle(): boolean {
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.render();
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.root) {
      this.root.style.display = 'none';
    }
    return this.isOpen;
  }

  private render(): void {
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'kallara-building-book';
      this.root.style.cssText = [
        'position:fixed', 'inset:0', 'display:flex', 'align-items:center', 'justify-content:center',
        'background:rgba(12,10,8,0.72)', 'z-index:40', 'font-family:Georgia,serif',
      ].join(';');
      document.body.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    const selected = BUILDING_RECIPES.find((r) => r.id === this.selectedId) ?? BUILDING_RECIPES[0];
    const reqText = Object.entries(selected.requirements)
      .map(([k, v]) => `${v}× ${k.replace(/_/g, ' ')}`)
      .join(' · ');

    this.root.innerHTML = `
      <div style="width:min(760px,92vw);background:#e7dcc6;color:#2a1f14;border:3px solid #5c4328;border-radius:8px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,0.65);display:grid;grid-template-columns:1fr 1.2fr;gap:20px;">
        <div style="border-right:1px solid #bba98a;padding-right:16px;">
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#6e5539;">Field Survival Guide</div>
          <h2 style="margin:4px 0 12px;font-size:22px;">Structures</h2>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${BUILDING_RECIPES.map(
              (r) => `<button data-recipe="${r.id}" style="text-align:left;padding:8px 10px;border-radius:4px;border:1px solid ${r.id === selected.id ? '#5c4328' : '#cbbba0'};background:${r.id === selected.id ? '#d5c3a3' : 'transparent'};color:#2a1f14;cursor:pointer;font-family:inherit;font-size:14px;">${r.name} <span style="opacity:0.65;font-size:11px;">(${r.category})</span></button>`,
            ).join('')}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6e5539;">${selected.category}</div>
            <h3 style="margin:4px 0 8px;font-size:24px;">${selected.name}</h3>
            <p style="font-size:14px;line-height:1.5;margin:0 0 16px;">${selected.description}</p>
            <div style="padding:10px 12px;background:#dccdb0;border-radius:4px;font-size:13px;">
              <strong>Required Materials:</strong> ${reqText}
            </div>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px;">
            <button id="kallara-book-close" style="padding:8px 14px;background:transparent;border:1px solid #5c4328;border-radius:4px;cursor:pointer;font-family:inherit;">Close (B)</button>
            <button id="kallara-book-place" ${BUILDABLE.has(selected.id) ? '' : 'disabled'} style="padding:8px 16px;background:#4a3520;color:#f5ebd6;border:none;border-radius:4px;cursor:pointer;font-family:inherit;opacity:${BUILDABLE.has(selected.id) ? 1 : 0.45};">${BUILDABLE.has(selected.id) ? 'Place Blueprint' : 'Not yet buildable'}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-recipe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedId = (btn as HTMLElement).dataset.recipe ?? 'temporary_shelter';
        this.render();
      });
    });
    this.root.querySelector('#kallara-book-close')?.addEventListener('click', () => this.toggle());
    this.root.querySelector('#kallara-book-place')?.addEventListener('click', () => {
      this.toggle();
      this.onSelectBlueprint?.(selected);
    });
  }

  dispose(): void {
    this.root?.remove();
    this.root = null;
  }
}
