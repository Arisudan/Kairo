/** Title-menu movement: keyboard, pointer and gamepad pick an item, and the 3D scene behind follows. */
export function initTitleMenu(entry: HTMLElement) {
  const scenes = [...entry.querySelectorAll<HTMLElement>('[data-scene-view]')];
  const caption = entry.querySelector<HTMLElement>('#entry-caption');
  const isOpen = () => entry.isConnected && !entry.hidden && !entry.classList.contains('is-exiting')
    && !entry.classList.contains('is-loading');
  const items = () => [...entry.querySelectorAll<HTMLButtonElement>('.menu-item')]
    .filter((item) => item.offsetParent !== null);

  const showScene = (name: string) => {
    for (const scene of scenes) {
      const active = scene.dataset.sceneView === name;
      // Only the first view loads with the page; the others arrive when first looked at.
      if (active) {
        scene.querySelectorAll<HTMLSourceElement>('source[data-srcset]').forEach((s) => {
          s.srcset = s.dataset.srcset!;
          delete s.dataset.srcset;
        });
        const img = scene.querySelector('img');
        if (img?.dataset.src) {
          img.src = img.dataset.src;
          delete img.dataset.src;
        }
      }
      scene.classList.toggle('is-active', active);
    }
  };

  const select = (item: HTMLElement) => {
    items().forEach((other) => other.classList.toggle('is-selected', other === item));
    if (item.dataset.scene) showScene(item.dataset.scene);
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
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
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

  return { select, first: () => items()[0] };
}
