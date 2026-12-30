/** Metres a second. Slower than this, a vehicle does not bump a resident or make them wait for it. */
export const MOVING_SPEED = 0.35;

/**
 * Slower than this, stopped, creeping or reversing, people walk round a vehicle and step out
 * from under it. From this speed the townspeople get out of its way instead (`CrowdSim.threat`).
 */
export const OBSTACLE_SPEED = 1.5;

/** How far ahead, in seconds of travel, a creeping vehicle already counts as taking up the ground. */
export const SWEEP_SECONDS = 0.8;

/** How far beyond its nose, in metres, a creeping driver looks for someone on foot and stops. */
export const YIELD_GAP = 1;
/**
 * How far ahead the standing box of a driver who has stopped for someone reaches. Long, so that
 * the nearest way out of it is to the side: people who step out ahead stay in the way.
 */
export const YIELD_CLEAR = 3;
