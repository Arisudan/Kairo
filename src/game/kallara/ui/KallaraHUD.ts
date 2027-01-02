/**
 * KallaraHUD: First-person survival HUD with hunger, thirst, stats display.
 * Renders as HTML overlay on canvas.
 */
export class KallaraHUD {
  private container: HTMLDivElement | null = null;
  private hungerBar: HTMLDivElement | null = null;
  private thirstBar: HTMLDivElement | null = null;
  private healthBar: HTMLDivElement | null = null;
  private staminaBar: HTMLDivElement | null = null;
  private warningText: HTMLDivElement | null = null;

  constructor(private canvas: HTMLCanvasElement) {}

  /**
   * Initialize HUD DOM elements.
   */
  init(): void {
    // Main HUD container
    this.container = document.createElement('div');
    this.container.id = 'kallara-hud';
    this.container.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 20px;
      width: 200px;
      font-family: monospace;
      color: #fff;
      text-shadow: 0 0 4px rgba(0,0,0,0.8);
      z-index: 100;
    `;
    this.canvas.parentElement?.appendChild(this.container);

    // Health bar
    this.createBar('health-bar', 'Health', '#4a9d5f', 'healthBar');

    // Hunger bar
    this.createBar('hunger-bar', 'Hunger', '#d4a574', 'hungerBar');

    // Thirst bar
    this.createBar('thirst-bar', 'Thirst', '#4a7a9d', 'thirstBar');

    // Stamina bar
    this.createBar('stamina-bar', 'Stamina', '#9d5f4a', 'staminaBar');

    // Warning text
    this.warningText = document.createElement('div');
    this.warningText.id = 'kallara-warning';
    this.warningText.style.cssText = `
      margin-top: 12px;
      font-size: 12px;
      color: #ff6b6b;
      min-height: 16px;
    `;
    this.container.appendChild(this.warningText);
  }

  /**
   * Create a stat bar (health, hunger, thirst, stamina).
   */
  private createBar(
    id: string,
    label: string,
    color: string,
    ref: 'healthBar' | 'hungerBar' | 'thirstBar' | 'staminaBar',
  ): void {
    const barContainer = document.createElement('div');
    barContainer.style.cssText = `
      margin-bottom: 8px;
      font-size: 11px;
    `;

    const barLabel = document.createElement('div');
    barLabel.textContent = label;
    barLabel.style.cssText = 'margin-bottom: 2px;';

    const barBg = document.createElement('div');
    barBg.style.cssText = `
      width: 150px;
      height: 8px;
      background: rgba(0,0,0,0.5);
      border: 1px solid rgba(255,255,255,0.3);
      border-radius: 2px;
      overflow: hidden;
    `;

    const barFill = document.createElement('div');
    barFill.id = id;
    barFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: ${color};
      transition: width 0.1s linear;
    `;

    barBg.appendChild(barFill);
    barContainer.appendChild(barLabel);
    barContainer.appendChild(barBg);
    this.container?.appendChild(barContainer);

    if (ref === 'healthBar') this.healthBar = barFill;
    if (ref === 'hungerBar') this.hungerBar = barFill;
    if (ref === 'thirstBar') this.thirstBar = barFill;
    if (ref === 'staminaBar') this.staminaBar = barFill;
  }

  /**
   * Update HUD with survival stats.
   */
  updateStats(health: number, hunger: number, thirst: number, stamina: number): void {
    // Update bars (0-100 -> 0-100%)
    if (this.healthBar) this.healthBar.style.width = `${Math.max(0, health)}%`;
    if (this.hungerBar) this.hungerBar.style.width = `${Math.max(0, hunger)}%`;
    if (this.thirstBar) this.thirstBar.style.width = `${Math.max(0, thirst)}%`;
    if (this.staminaBar) this.staminaBar.style.width = `${Math.max(0, stamina)}%`;

    // Update bar colors based on values
    this.updateBarColor(this.hungerBar, hunger, [
      { threshold: 20, color: '#ff4a4a' }, // Red: critical
      { threshold: 60, color: '#ffd700' }, // Yellow: warning
      { threshold: 100, color: '#4a9d5f' }, // Green: healthy
    ]);

    this.updateBarColor(this.thirstBar, thirst, [
      { threshold: 20, color: '#ff4a4a' }, // Red: critical
      { threshold: 60, color: '#ffd700' }, // Yellow: warning
      { threshold: 100, color: '#4a7a9d' }, // Blue: healthy
    ]);

    // Warning text
    const warnings: string[] = [];
    if (hunger < 20) warnings.push('STARVING');
    if (thirst < 20) warnings.push('PARCHED');
    if (health < 30) warnings.push('CRITICAL');
    if (stamina < 20) warnings.push('EXHAUSTED');

    if (this.warningText) {
      this.warningText.textContent = warnings.join(' | ') || '';
    }
  }

  /**
   * Update bar color based on threshold.
   */
  private updateBarColor(
    bar: HTMLDivElement | null,
    value: number,
    thresholds: Array<{ threshold: number; color: string }>,
  ): void {
    if (!bar) return;
    for (let i = 0; i < thresholds.length; i++) {
      if (value <= thresholds[i].threshold) {
        bar.style.background = thresholds[i].color;
        break;
      }
    }
  }

  /**
   * Dispose HUD.
   */
  dispose(): void {
    if (this.container) {
      this.container.remove();
    }
  }
}
