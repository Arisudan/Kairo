/**
 * KAIRO Airport, in metres. The buildings, the aircraft and the tests all read this.
 * North is -z. The airport stands on its own ground well north of the city and the railway,
 * reached by a causeway road. The terminal is landside to the south; the runway lies along the
 * north shore.
 */
export const RUNWAY = { minX: -800, maxX: 600, minZ: -900, maxZ: -855 };
export const TAXIWAY = { minX: -800, maxX: 600, minZ: -804, maxZ: -780 };
/** Short links between the taxiway and the runway: both ends and west of the gates. */
export const CONNECTORS = [-785, -200, 585].map((x) => ({ minX: x - 9, maxX: x + 9, minZ: -855, maxZ: -804 }));
export const APRON = { minX: -390, maxX: 340, minZ: -780, maxZ: -672 };
export const TERMINAL = { minX: -120, maxX: 200, minZ: -660, maxZ: -600 };
/**
 * Aircraft park nose to the terminal; `x` is the stand's centre line. Gates A to C are worked by
 * flights; D to F hold aircraft laid over for the day.
 */
export const STANDS = [-40, 5, 50, -90, 95, 140];
export const PARKED_STANDS = STANDS.slice(3);
export const STAND_Z = -696;
/** The rebuilt terminal bay at gate C: its width, how deep its tall hall runs, and the apron's edge. */
export const BAY = { minX: 32, maxX: 72, depth: 20, apronZ: APRON.maxZ };
/** The two forked columns that carry the bay's canopy, clear of the bridge and the service road. */
export const BAY_COLUMNS = [{ x: 40, z: -662.6 }, { x: 64, z: -662.6 }];
/**
 * The jet bridge at gate C. `door` is the port forward door of an aircraft parked at that stand
 * (`build_airliner.py`: fuselage side 1.75 m out, sill 2.75 m up, 11.1 m ahead of the middle).
 */
export const BRIDGE_C = {
  link: { x: STANDS[2]! + 8 },
  rotunda: { x: STANDS[2]! + 8, z: -672.5, floor: 3.4 },
  door: { x: STANDS[2]! + 1.76, z: STAND_Z + 11.1, floor: 2.9 },
  drive: { x: STANDS[2]! + 4.5, z: -681 },
};
export const TOWER = { x: 270, z: -618 };
export const HANGARS = [-370, -300, -230];
/** The car park beside the terminal. */
export const CAR_PARK = { minX: 92, maxX: 188, minZ: -579, maxZ: -563 };

/** The inside of the terminal: in at the south doors, check in, through security, out at the gate. */
export const SECURITY = { z: -613, gap: { minX: 17, maxX: 21 } };
export const DESK = { minX: -14, maxX: -4, minZ: -608, maxZ: -606.8 };
export const CHECK_IN = { x: -9, z: -605 };
export const GATE = { x: STANDS[2] + 4.3, z: -658 };
export const BENCHES = [
  { x: 22, z: -619.5 }, { x: 34, z: -619.5 }, { x: 44, z: -617.5 }, { x: -18, z: -620 },
  // Gate lounges, a row facing each pair of gates.
  ...[-100, -76, -52, -22, 26, 74, 98, 122, 150, 176].map((x) => ({ x, z: -646 })),
];

/** Contributor Island's airstrip, on made ground north of the island. */
export const ISLAND_STRIP = { minX: 352, maxX: 500, minZ: 20, maxZ: 42 };
export const ISLAND_APRON = { minX: 370, maxX: 414, minZ: 42, maxZ: 81.6 };
export const ISLAND_STAND = { x: 392, z: 62 };
/** Where passengers step on and off beside the aircraft. */
export const ISLAND_BOARD = { x: 383, z: 76 };

/** The baggage carousel in the arrivals corner, and where a passenger takes their bag off it. */
export const CAROUSEL = { x: -23, z: -608 };
export const BAGGAGE = { x: -18, z: -608 };

/** The crew station on the apron, and where fire and ambulance wait for an aircraft in trouble. */
export const CREW_BASE = { x: 228, z: -694 };
export const CREW_STAGE = { x: -34, z: -726 };
/** Air freight is collected here, on the landside forecourt. */
export const CARGO_DESK = { x: 48, z: -594 };

/** Where the player signs on to work the ramp, on the apron between gates A and B. */
export const RAMP_POST = { x: -18, z: -672 };
