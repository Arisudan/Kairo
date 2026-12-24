/** Keyboard and screen reader focus for the details card. */
export function createCardFocus(
  card: HTMLElement,
  doc: Document = document,
  schedule: (fn: () => void) => void = (fn) => requestAnimationFrame(fn),
) {
  let opener: HTMLElement | null = null;

  // The card covers these. They leave the tab order and the accessibility tree, but a mouse can still click them.
  const behind = (hidden: boolean) => {
    doc.querySelectorAll?.('#world-pills button, #world-pins button, #w-ops-open').forEach((el) => {
      if (hidden) {
        el.setAttribute('tabindex', '-1');
        el.setAttribute('aria-hidden', 'true');
      } else {
        el.removeAttribute('tabindex');
        el.removeAttribute('aria-hidden');
      }
    });
  };

  /** Call after filling the card. `title` names it, and tells a new card from a redraw of the same one. */
  const open = (title: string) => {
    const wasOpen = card.classList.contains('on');
    const active = doc.activeElement as HTMLElement | null;
    const outside = !!active && active !== doc.body && !card.contains(active);
    if (!wasOpen || outside) opener = active;
    const redraw = wasOpen && !outside && card.getAttribute('aria-label') === title;
    card.setAttribute('aria-label', title);
    card.classList.add('on');
    if (redraw) return behind(true);
    // After the card is shown, so keyboard and screen reader users land in it.
    schedule(() => {
      if (!card.classList.contains('on')) return;
      card.querySelector<HTMLElement>('.c-close')?.focus({ preventScroll: true });
      behind(true); // once focus has left the pin or pill that opened the card
    });
  };

  const close = () => {
    if (!card.classList.contains('on')) return;
    behind(false);
    const active = doc.activeElement;
    if ((active === doc.body || card.contains(active)) && opener?.isConnected) opener.focus({ preventScroll: true });
    card.classList.remove('on');
  };

  return { open, close };
}
