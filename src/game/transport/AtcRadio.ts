/**
 * The tower's radio: what is said as each aircraft's state changes. Calls are kept in order and
 * handed out a few seconds apart, as on one shared frequency.
 */
export const FREQUENCY = '118.700';
const RUNWAY_END = 'two seven';
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];

/** `KA 204` is said "Kairo two zero four". */
export const callsign = (code: string) => `Kairo ${[...code.replace(/\D/g, '')].map((d) => DIGITS[Number(d)]).join(' ')}`;

export type Traffic = { id: string; name: string; phase: string };

const CALLS: Record<string, (who: string) => string[]> = {
  pushback: (w) => [`Tower, ${w}, request push and start.`, `${w}, push and start approved.`],
  'taxi-out': (w) => [`${w}, taxi to holding point, runway ${RUNWAY_END}.`, `Holding point ${RUNWAY_END}, ${w}.`],
  takeoff: (w) => [`${w}, runway ${RUNWAY_END}, cleared for take-off.`, `Cleared for take-off, ${w}.`],
  away: (w) => [`${w}, contact departure. Good day.`],
  landing: (w) => [`Tower, ${w}, final runway ${RUNWAY_END}.`, `${w}, runway ${RUNWAY_END}, cleared to land.`],
  'taxi-in': (w) => [`${w}, vacate and taxi to your stand.`],
  gate: (w) => [`${w}, on stand. Shutting down.`],
  // The boardable fleet has no timetable: it moves or it flies.
  moving: (w) => [`Tower, ${w}, request taxi.`, `${w}, taxi approved. Give way to scheduled traffic.`],
  airborne: (w) => [`${w}, airborne. Report returning to the field.`],
  parked: (w) => [`${w}, parked. Good day.`],
};

export class AtcRadio {
  private readonly seen = new Map<string, string>();
  private readonly waiting: string[] = [];
  private quiet = 0;
  on = true;

  /** Returns a call to be heard now, if there is one. */
  update(dt: number, traffic: readonly Traffic[]): string | null {
    for (const { id, name, phase } of traffic) {
      const before = this.seen.get(id);
      this.seen.set(id, phase);
      // The first sighting is not a change.
      if (before === undefined || before === phase) continue;
      this.waiting.push(...(CALLS[phase]?.(name) ?? []));
    }
    // Old calls are not worth saying late.
    if (this.waiting.length > 6) this.waiting.splice(0, this.waiting.length - 6);
    this.quiet -= dt;
    if (this.quiet > 0 || !this.waiting.length) return null;
    this.quiet = 4;
    const call = this.waiting.shift()!;
    return this.on ? call : null;
  }
}
