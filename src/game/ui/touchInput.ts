/** The arithmetic behind the touch controls, kept apart from the page so it can be tested. */

export type TouchPrefs = {
  /** Joystick and button size, as a factor of the default. */
  size: number;
  opacity: number;
  /** How far the view turns for a drag, as a factor of the default. */
  look: number;
  invertY: boolean;
  /** How strongly the stick answers the thumb, as a factor: at 1.5, full speed takes two thirds of the travel. */
  stick: number;
  /** Pixels the controls are raised from the bottom edge. */
  lift: number;
  /** Run only while the sprint button is held, instead of switching it on and off. */
  sprintHold: boolean;
};

export const TOUCH_PREFS_KEY = 'kairo_touch_v1';
export const DEFAULT_TOUCH_PREFS: TouchPrefs = { size: 1, opacity: 1, look: 1, invertY: false, stick: 1, lift: 0, sprintHold: false };
export const TOUCH_LIMITS = { size: [0.8, 1.3], opacity: [0.4, 1], look: [0.5, 2], stick: [0.6, 1.5], lift: [0, 60] } as const;

/** Stored preferences, with anything missing or out of range put right. */
export function parseTouchPrefs(raw: string | null): TouchPrefs {
  let value: Partial<Record<keyof TouchPrefs, unknown>> = {};
  try {
    value = JSON.parse(raw ?? '{}') ?? {};
  } catch {
    /* A damaged entry is the same as none. */
  }
  const within = (key: keyof typeof TOUCH_LIMITS) => {
    const [low, high] = TOUCH_LIMITS[key];
    const n = value[key];
    return typeof n === 'number' && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : DEFAULT_TOUCH_PREFS[key];
  };
  return { size: within('size'), opacity: within('opacity'), look: within('look'), invertY: value.invertY === true, stick: within('stick'), lift: within('lift'), sprintHold: value.sprintHold === true };
}

/** Share of the stick's travel that a resting thumb may wander without moving anyone. */
export const DEADZONE = 0.14;
/** Pushed this far out, the explorer runs. */
export const SPRINT_AT = 0.96;

export type Stick = {
  /** Right and forward, each -1..1, never longer than 1 together. */
  x: number;
  y: number;
  /** Where to draw the knob, in pixels from the middle. */
  knobX: number;
  knobY: number;
  sprint: boolean;
};

/** A thumb at (dx, dy) pixels from the middle of a stick whose knob travels `reach` pixels. */
export function stickVector(dx: number, dy: number, reach: number, sensitivity = 1): Stick {
  const distance = Math.hypot(dx, dy);
  if (!(distance > 0) || !(reach > 0)) return { x: 0, y: 0, knobX: 0, knobY: 0, sprint: false };
  const push = Math.min(1, (distance * sensitivity) / reach);
  const ux = dx / distance;
  const uy = dy / distance;
  // Past the deadzone the speed starts from nothing, so there is no jump.
  const strength = Math.max(0, push - DEADZONE) / (1 - DEADZONE);
  return { x: ux * strength, y: 0 - uy * strength, knobX: ux * push * reach, knobY: uy * push * reach, sprint: push >= SPRINT_AT };
}
