/** What the driver's desk on a touch screen says, worked out from the train. Pure, so it can be tested. */
import { NOTCHES, type CabDrive } from '../transport/CabDrive.ts';

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** How far a lever is dragged, 0 to 1, as a handle position. */
export const leverNotch = (travel: number) => Math.round(Math.max(0, Math.min(1, travel)) * NOTCHES);

export type Lamp = { id: 'power' | 'pantograph' | 'headlights' | 'doors' | 'signal'; text: string; good: boolean };

export function cockpitState(drive: CabDrive) {
  const { train } = drive;
  const speed = Math.round(train.speed * 3.6);
  const limit = Math.round(drive.limit * 3.6);
  const metres = Math.max(0, drive.distance);
  const signal = drive.signal;
  const electric = Boolean(train.plan.electric);
  // At the pace being made, or at most of the limit while stood or barely moving.
  const eta = metres < 1 ? 0 : metres / Math.max(train.speed, drive.limit * 0.7, 1);
  const lamps: Lamp[] = [
    { id: 'power', text: drive.powered ? 'Power ON' : 'Power OFF', good: drive.powered },
    ...(electric ? [{ id: 'pantograph' as const, text: `Pantograph ${train.pantograph === 1 ? 'UP' : train.pantograph === 0 ? 'DOWN' : 'moving'}`, good: train.pantograph === 1 }] : []),
    { id: 'headlights', text: `Headlights ${drive.lights ? 'ON' : 'OFF'}`, good: drive.lights },
    { id: 'doors', text: `Doors ${drive.doorsOpen ? 'OPEN' : 'CLOSED'}`, good: !drive.doorsOpen },
    {
      id: 'signal',
      text: drive.warning !== null ? 'Press SIGNAL' : drive.aspect === 'green' ? 'Signal OK' : `Red in ${Math.round(signal ?? 0)} m`,
      good: drive.warning === null && drive.aspect === 'green',
    },
  ];
  return {
    line: train.plan.name.replace(/^Metro /, ''),
    destination: drive.target.name,
    distance: `${Math.round(metres)} m`,
    eta: clock(eta),
    speed,
    limit,
    over: speed > limit,
    notch: drive.emergency ? -NOTCHES : drive.notch,
    emergency: drive.emergency,
    lamps,
    objective: objective(drive, speed, limit),
  };
}

/** The one thing to do next. */
function objective(drive: CabDrive, speed: number, limit: number): string {
  const { train } = drive;
  if (drive.emergency) return 'Emergency brake on. Wait for the train to stand.';
  if (!drive.underWay) {
    if (train.plan.electric && train.pantograph !== 1) return 'Raise the pantograph.';
    if (!drive.main) return 'Switch the power on.';
    return drive.doorsOpen ? 'Close the doors and give power.' : 'Give power to set off.';
  }
  if (drive.warning !== null) return 'Acknowledge the signal warning.';
  if (speed > limit) return `Too fast: brake to ${limit} km/h.`;
  if (drive.distance < 80) {
    if (speed > 0) return 'Brake to stop at the mark.';
    return drive.distance > 6 ? `Draw up ${Math.round(drive.distance)} m to the mark.` : 'Open the doors.';
  }
  return drive.signal !== null && drive.aspect === 'red' ? 'Stop at the red signal.' : `Run to ${drive.target.name}.`;
}
