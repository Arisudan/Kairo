/** The strip that tells a metro passenger where they are, what is next and how the line is running. */
import type { MetroStatus } from '../transport/metro/Metro';

export class MetroHUD {
  private root: HTMLDivElement | null = null;
  private shown = '';

  update(status: MetroStatus | null) {
    if (!status) {
      this.root?.remove();
      this.root = null;
      this.shown = '';
      return;
    }
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'w-metro';
      this.root.setAttribute('role', 'status');
      document.body.append(this.root);
    }
    const text = JSON.stringify(status);
    if (text === this.shown) return;
    this.shown = text;
    const badge = document.createElement('b');
    badge.textContent = 'M';
    const words = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = status.title;
    words.append(title, ...status.lines.map((line) => {
      const row = document.createElement('span');
      row.textContent = line;
      return row;
    }));
    this.root.replaceChildren(badge, words);
  }
}
