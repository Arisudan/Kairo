/** What the departures board says about each flight. Pure text; `AirportDressing.ts` draws it. */
import { HOURS_PER_SECOND } from '../core/GameClock.ts';
import type { FlightState } from './AirportOps.ts';
import { turnaroundStage } from './Turnaround.ts';

export type Listing = {
  code: string;
  to: string;
  gate: string;
  state: FlightState;
  untilPushback: number | null;
  untilParked: number;
};

export type Row = { code: string; to: string; gate: string; time: string; status: string };

/** `hour` on the game clock, `seconds` of play from now, as HH:MM. */
export function clockAfter(hour: number, seconds: number): string {
  const minutes = Math.round((hour + seconds * HOURS_PER_SECOND) * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const AWAY: Partial<Record<FlightState['phase'], string>> = {
  takeoff: 'DEPARTED', away: 'EN ROUTE', landing: 'LANDING', 'taxi-in': 'ARRIVING', pushback: 'PUSHING BACK', 'taxi-out': 'TAXIING',
};

/**
 * One row. The time is when it leaves while it is at its stand or about to, and when it is due
 * back once it has gone.
 */
export function listing({ code, to, gate, state, untilPushback, untilParked }: Listing, hour: number): Row {
  const waiting = state.queued;
  const stood = state.atGate !== null;
  const status = waiting ? 'DELAYED' : stood ? turnaroundStage(state.atGate!) : AWAY[state.phase] ?? 'BOARDING';
  const time = clockAfter(hour, untilPushback ?? (waiting && state.phase === 'pushback' ? 0 : untilParked));
  return { code, to, gate, time, status };
}
