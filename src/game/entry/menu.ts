/** Title-menu movement: keyboard, pointer and gamepad pick an item, and the view behind leans towards it. */
export function initTitleMenu(entry: HTMLElement) {
  const stage = entry.querySelector<HTMLElement>('.entry-stage')!;
  const figures = [...entry.querySelectorAll<HTMLImageElement>('[data-explorer]')];
  const moves = !matchMedia('(prefers-reduced-motion: reduce)').matches
    && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const caption = entry.querySelector<HTMLElement>('#entry-caption');
  const isOpen = () => entry.isConnected && !entry.hidden && !entry.classList.contains('is-exiting')
    && !entry.classList.contains('is-loading');
  const items = () => [...entry.querySelectorAll<HTMLButtonElement>('.menu-item')]
    .filter((item) => item.offsetParent !== null);

  /** The Explorer of this profile stands on the ledge: a still at once, their idle once the page has settled. */
  const showExplorer = (gender: string) => {
    for (const figure of figures) {
      const shown = figure.dataset.explorer === gender;
      figure.classList.toggle('is-shown', shown);
      if (!shown) continue;
      if (!figure.src) figure.src = figure.dataset.src!;
      if (moves && document.readyState === 'complete') breathe(figure);
    }
  };
  const breathe = (figure: HTMLImageElement) => {
    if (!figure.dataset.idle || figure.src.endsWith(figure.dataset.idle)) return;
    const idle = new Image();
    idle.src = figure.dataset.idle;
    void idle.decode().then(() => {
      if (isOpen() && figure.classList.contains('is-shown')) figure.src = idle.src;
    }).catch(() => {});
  };
  addEventListener('load', () => setTimeout(() => {
    const shown = figures.find((figure) => figure.classList.contains('is-shown'));
    if (moves && shown && isOpen()) breathe(shown);
  }, 1200), { once: true });
  /** While the world loads the view stands still and costs nothing. */
  const hold = () => figures.forEach((figure) => {
    if (figure.src) figure.src = figure.dataset.src!;
  });

  const select = (item: HTMLElement) => {
    items().forEach((other) => other.classList.toggle('is-selected', other === item));
    if (item.dataset.scene) stage.dataset.view = item.dataset.scene;
    if (caption) caption.textContent = item.dataset.caption ?? '';
  };

  const move = (step: number) => {
    const list = items();
    if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const from = at >= 0 ? at : list.findIndex((item) => item.classList.contains('is-selected'));
    list[(from + step + list.length) % list.length].focus();
  };

  for (const type of ['focusin', 'pointerover'] as const) {
    entry.addEventListener(type, (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>('.menu-item');
      if (item) select(item);
    });
  }

  addEventListener('keydown', (event) => {
    if (!isOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement).matches?.('input, textarea, select')) return;
    const step = event.code === 'ArrowUp' || event.code === 'KeyW' ? -1
      : event.code === 'ArrowDown' || event.code === 'KeyS' ? 1 : 0;
    if (!step || !items().length) return;
    event.preventDefault();
    move(step);
  });

  // A slight drift of the view with the pointer, to give the still scene depth.
  if (moves) {
    entry.addEventListener('pointermove', (event) => {
      entry.style.setProperty('--look-x', String(event.clientX / innerWidth - 0.5));
      entry.style.setProperty('--look-y', String(event.clientY / innerHeight - 0.5));
    });
  }

  // Gamepad: stick or d-pad moves, A chooses, B goes back. Polled only while a pad is connected.
  let held = '';
  let polling = false;
  const poll = () => {
    const pad = navigator.getGamepads?.().find(Boolean);
    if (!pad) {
      polling = false;
      return;
    }
    const down = (i: number) => Boolean(pad.buttons[i]?.pressed);
    const now = down(12) || (pad.axes[1] ?? 0) < -0.6 ? 'up'
      : down(13) || (pad.axes[1] ?? 0) > 0.6 ? 'down'
        : down(0) ? 'a' : down(1) ? 'b' : '';
    if (now !== held && isOpen()) {
      if (now === 'up') move(-1);
      if (now === 'down') move(1);
      if (now === 'a' && entry.contains(document.activeElement)) (document.activeElement as HTMLElement).click();
      if (now === 'b') dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }
    held = now;
    requestAnimationFrame(poll);
  };
  addEventListener('gamepadconnected', () => {
    if (polling) return;
    polling = true;
    poll();
  });

  return { select, first: () => items()[0], showExplorer, hold };
}
