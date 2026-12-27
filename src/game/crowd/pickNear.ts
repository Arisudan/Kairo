/** How much further than `range` someone already chosen may go before losing their place. */
export const SLACK = 3;

/**
 * Who gets a detailed figure: those who already have one keep it while they stay in range, so that
 * nobody changes shape back and forth, and the nearest of the rest fill the free places.
 */
export function pickNear(distances: ReadonlyMap<number, number>, held: readonly number[], max: number, range: number): number[] {
  const keep = held.filter((id) => (distances.get(id) ?? Infinity) <= range + SLACK).slice(0, max);
  const rest = [...distances]
    .filter(([id, d]) => d <= range && !keep.includes(id))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);
  return [...keep, ...rest.slice(0, max - keep.length)];
}
