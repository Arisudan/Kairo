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
