import type { Shore } from '../land.ts';

/** Metres between the corners of the drawn coast. */
const STEP = 4;
const wander = (along: number) => Math.sin(along * 0.31 + 1.3) * 0.5 + Math.sin(along * 0.127) * 0.7 + Math.sin(along * 0.73 + 0.4) * 0.22;

/**
 * The coast as it is drawn: `[along, out]`, its corners rounded and its line wandering. It only ever
 * lies further out than the shore that is walked on, so nobody stands on water.
 */
export function drawnShore({ points }: Pick<Shore, 'points'>): [number, number][] {
  const [first, last] = [points[0]![0], points[points.length - 1]![0]];
  const reach = (along: number) => {
    for (let i = 1; i < points.length; i++) {
      const [[a, from], [b, to]] = [points[i - 1]!, points[i]!];
      if (along <= b) return from + ((to - from) * (Math.max(along, a) - a)) / (b - a);
    }
    return points[points.length - 1]![1];
  };
  const out = (along: number) => {
    let mean = 0;
    for (let i = -4; i <= 4; i++) mean += reach(along + i * 2) / 9;
    // Nothing at the ends, where another piece of land goes on.
    const free = Math.min(1, Math.min(along - first, last - along) / 7);
    return Math.max(reach(along), reach(along) + (mean - reach(along) + 1.5 + wander(along)) * free);
  };
  const stops = new Set(points.map(([along]) => along));
  for (let along = first + STEP; along < last; along += STEP) stops.add(along);
  return [...stops].sort((a, b) => a - b).map((along) => [along, out(along)]);
}
