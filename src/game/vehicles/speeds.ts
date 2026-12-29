/** Metres a second. Slower than this, a vehicle does not bump a resident or make them wait for it. */
export const MOVING_SPEED = 0.35;

/**
 * Slower than this, stopped, creeping or reversing, people walk round a vehicle and step out
 * from under it. From this speed the townspeople get out of its way instead (`CrowdSim.threat`).
 */
export const OBSTACLE_SPEED = 1.5;

/** How far ahead, in seconds of travel, a creeping vehicle already counts as taking up the ground. */
export const SWEEP_SECONDS = 0.8;
