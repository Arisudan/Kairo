/** Keyboard and screen reader focus for the details card. */
export function createCardFocus(
  card: HTMLElement,
  doc: Document = document,
  schedule: (fn: () => void) => void = (fn) => requestAnimationFrame(fn),
) {
  let opener: HTMLElement | null = null;

  /** Call after filling the card. `title` names it, and tells a new card from a redraw of the same one. */
  const open = (title: string) => {
    const wasOpen = card.classList.contains('on');
    const active = doc.activeElement as HTMLElement | null;
    const outside = !!active && active !== doc.body && !card.contains(active);
    if (!wasOpen || outside) opener = active;
    const redraw = wasOpen && !outside && card.getAttribute('aria-label') === title;
    card.setAttribute('aria-label', title);
    card.classList.add('on');
    if (redraw) return;
    // After the card is shown, so keyboard and screen reader users land in it.
    schedule(() => {
      if (card.classList.contains('on')) card.querySelector<HTMLElement>('.c-close')?.focus({ preventScroll: true });
    });
  };

  const close = () => {
    if (!card.classList.contains('on')) return;
    const active = doc.activeElement;
    if ((active === doc.body || card.contains(active)) && opener?.isConnected) opener.focus({ preventScroll: true });
    card.classList.remove('on');
  };

  return { open, close };
}
