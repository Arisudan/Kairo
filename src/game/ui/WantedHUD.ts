/** The wanted stars, top right, while the police are after a train. */
export class WantedHUD {
  private root: HTMLDivElement | null = null;
  private shown = 0;

  update(stars: number) {
    if (stars === 0) {
      this.root?.remove();
      this.root = null;
      this.shown = 0;
      return;
    }
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'w-wanted';
      this.root.style.cssText = 'position:fixed;top:80px;right:16px;z-index:30;background:#16323aee;color:#fff;'
        + 'border-radius:12px;padding:6px 12px;font:700 14px/1.4 system-ui,sans-serif;letter-spacing:.08em;pointer-events:none';
      document.body.append(this.root);
    }
    if (stars === this.shown) return;
    this.shown = stars;
    this.root.textContent = `WANTED ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`;
  }
}
