/**
 * KAIRO Airport, in metres. The buildings, the aircraft and the tests all read this.
 * North is -z. The terminal is landside to the south; the runway lies along the north shore.
 */
export const RUNWAY = { minX: -275, maxX: 225, minZ: -325, maxZ: -295 };
export const TAXIWAY = { minX: -275, maxX: 225, minZ: -270, maxZ: -256 };
/** Short links between the taxiway and the runway: both ends and the middle. */
export const CONNECTORS = [-265, -23, 208].map((x) => ({ minX: x - 7, maxX: x + 7, minZ: -295, maxZ: -270 }));
export const APRON = { minX: -180, maxX: 130, minZ: -256, maxZ: -190 };
export const TERMINAL = { minX: -30, maxX: 58, minZ: -178, maxZ: -152 };
/** Aircraft park nose to the terminal; `x` is the stand's centre line. */
export const STANDS = [-40, 5, 50];
export const STAND_Z = -214;
export const TOWER = { x: 96, z: -170 };
export const HANGARS = [-168, -108];

/** The inside of the terminal: in at the south doors, check in, through security, out at the gate. */
export const SECURITY = { z: -165, gap: { minX: 17, maxX: 21 } };
export const DESK = { minX: -14, maxX: -4, minZ: -160, maxZ: -158.8 };
export const CHECK_IN = { x: -9, z: -157 };
export const GATE = { x: STANDS[2] + 4.3, z: -176 };
export const BENCHES = [{ x: 22, z: -171.5 }, { x: 34, z: -171.5 }, { x: 44, z: -169.5 }, { x: -18, z: -172 }];

/** Contributor Island's airstrip, on made ground north of the island. */
export const ISLAND_STRIP = { minX: 352, maxX: 500, minZ: 20, maxZ: 42 };
export const ISLAND_APRON = { minX: 370, maxX: 414, minZ: 42, maxZ: 81.6 };
export const ISLAND_STAND = { x: 392, z: 62 };
/** Where passengers step on and off beside the aircraft. */
export const ISLAND_BOARD = { x: 383, z: 76 };

/** The baggage carousel in the arrivals corner, and where a passenger takes their bag off it. */
export const CAROUSEL = { x: -23, z: -160 };
export const BAGGAGE = { x: -18, z: -160 };

/** The crew station on the apron, and where fire and ambulance wait for an aircraft in trouble. */
export const CREW_BASE = { x: 112, z: -212 };
export const CREW_STAGE = { x: -34, z: -244 };
/** Air freight is collected here, on the landside forecourt. */
export const CARGO_DESK = { x: 48, z: -146 };

/** Where the player signs on to work the ramp, on the apron between gates A and B. */
export const RAMP_POST = { x: -18, z: -190 };
