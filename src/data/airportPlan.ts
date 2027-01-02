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
 * flights; D to F hold the aircraft players may board (`airportFleet.ts`), and are spaced for their wings.
 */
export const STANDS = [-40, 5, 50, -94, 95, 155];
export const PARKED_STANDS = STANDS.slice(3);
export const STAND_Z = -696;
/** The rebuilt terminal bay at gate C: its width, how deep its tall hall runs, and the apron's edge. */
export const BAY = { minX: 32, maxX: 72, depth: 20, apronZ: APRON.maxZ };
/** The two forked columns that carry the bay's canopy, clear of the bridge and the service road. */
export const BAY_COLUMNS = [{ x: 40, z: -662.6 }, { x: 64, z: -662.6 }];
/**
 * The port forward door each stand's bridge meets: metres out from the centre line, along z, and
 * how high its sill is. Gates A to C take `build_airliner.py`'s aircraft, the rest one type each.
 */
const DOCKS = new Map([
  [-94, { out: 2.9, z: -687.46, sill: 4.35 }],
  [95, { out: 1.95, z: -685.26, sill: 3.4 }],
  [155, { out: 2.96, z: -687.96, sill: 4.55 }],
]);
/** A stand's boarding bridge, and the door it is docked to. */
export function bridgeAt(stand: number) {
  const dock = DOCKS.get(stand);
  const door = { x: stand + (dock?.out ?? 1.76), z: dock?.z ?? STAND_Z + 11.1, floor: (dock?.sill ?? 2.75) + 0.15 };
  const rotunda = { x: stand + 8, z: -672.5, floor: 3.4 };
  const drive = dock ? { x: rotunda.x + (door.x + 1.5 - rotunda.x) * 0.72, z: rotunda.z + (door.z - rotunda.z) * 0.7 } : { x: stand + 4.5, z: -681 };
  return {
    rotunda, door, drive,
    /** The crew's steps down to the apron, beside the drive column. */
    stairs: { minX: drive.x + 1.5, maxX: drive.x + 2.7, minZ: drive.z - 3.6, maxZ: drive.z + 1 },
  };
}
/** Metres from a bridge's column centre to the edge of what blocks the ground. */
export const BRIDGE_FEET = { rotunda: 0.85, drive: 1.2 };

/**
 * The terminal's three halls, west to east. Each has its own curved roof; the middle one is the
 * tallest and laps over the other two.
 */
export const HALLS = [
  { id: 'west', minX: TERMINAL.minX, maxX: -24 },
  { id: 'centre', minX: -24, maxX: 104 },
  { id: 'east', minX: 104, maxX: TERMINAL.maxX },
] as const;
/** Forked columns under the canopies: between the stands airside, clear of the doors and of where buses turn landside. */
export const AIRSIDE_COLUMNS = { z: TERMINAL.minZ - 2.8, xs: [-113, -65, -17.5, 27.5, 72.5, 117.5, 171, 193] };
export const LANDSIDE_COLUMNS = { z: TERMINAL.maxZ + 2.2, xs: [-113, -82, -51, -19.5, 19.5, 67.5, 97.5, 128, 160, 193] };
/** Half the width of a forked column's foot. */
export const COLUMN_FOOT = 0.75;
/** Forked columns down the middle of the departure hall, and half the width of their feet. */
export const HALL_COLUMN_FOOT = 0.7;
export const HALL_COLUMNS = { z: -634, xs: [-104, -72, -40, -8, 24, 56, 88, 120, 152, 184] };
/** Shops backing on to the security screen, clear of the queue and its benches. */
export const SHOPS = [{ minX: -114, maxX: -34 }, { minX: 62, maxX: 194 }].map((s) => ({ ...s, minZ: -619.5, maxZ: -613.4 }));
/** Trees in planters: down the hall, and along the kerb outside. */
export const HALL_TREES = { z: -640, xs: [-88, -56, -24, 8, 72, 104, 136, 168] };
export const KERB_TREES = { z: -582, xs: [-120, -104, -88, -72, -56, 72, 78, 196, 206] };
/** Trees on the grass across the road from the terminal. */
export const LAWN_TREES: [x: number, z: number][] = [-116, -101, -86, -71, -58, -12, 1, 14, 46, 59, 72, 84].map((x, i) => [x, -569 + (i % 3) * 2.2]);
/** Floodlight masts at the head of the stands. */
export const MASTS = { z: -672.4, xs: [-112, -65, 72.5, 117.5, 176] };
/** The road for baggage trains and tugs, between the terminal and the heads of the stands. */
export const SERVICE_ROAD = { minX: -140, maxX: 226, minZ: -671.2, maxZ: -664.6 };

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
  // More of them in front of the shops, away from the way between security and gate C.
  ...[-98, -90, -66, -58, -34, 80, 96, 104, 128, 136, 160, 168].map((x) => ({ x, z: -626 })),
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

/** Flight screens hung in the departure hall, readable from both ways along it, above the follow camera. */
export const SCREENS = { z: -637, y: 5.7, width: 4.6, height: 1.42, xs: [-88, -56, -24, 8, 40, 72, 104, 136, 168] };

/** The opening in the middle hall's roof, under a glass dome: an oval, and the garden beneath it. */
export const ATRIUM = { x: 40, z: -631, rx: 14.5, rz: 11 };
export const GARDEN = { x: 40, z: -629, rx: 6, rz: 2.4 };

/** The upper floor: a gallery along the airfield side and another over the shops, both swelling out round the atrium. */
export const UPPER = { y: 5.4, minX: TERMINAL.minX + 0.4, maxX: TERMINAL.maxX - 0.4 };
/** The airport metro's second-floor hall: the train comes in through a gap in the west wall at this z. */
export const RAIL_HALL = { z: -644, halfWidth: 4, minX: TERMINAL.minX, maxX: -44 };
/** The stair from the concourse up to the rail hall: its foot at `bottom`, rising north to the hall's south edge at `top`. */
/** The staff walkway's door through the west wall, into the upper gallery. */
export const STAFF_DOOR = { minZ: -653, maxZ: -651 };
export const RAIL_STAIR = { minX: -98, maxX: -92, top: RAIL_HALL.z + RAIL_HALL.halfWidth, bottom: RAIL_HALL.z + RAIL_HALL.halfWidth + 8.4, steps: 30 };
const swell = (x: number) => 2.6 * Math.exp(-(((x - ATRIUM.x) / 26) ** 2));
export const galleryEdge = (x: number) => -651 + swell(x);
export const mezzanineEdge = (x: number) => -621.5 - swell(x);
export const MEZZANINE_BACK = -612.6;
export const MEZZANINE_POSTS = { z: -620.6, xs: [-112, -96, -80, -64, -48, -32, 0, 112, 128, 144, 160, 176, 192] };

/** Pairs of escalators, rising along x from the hall floor to an upper floor. */
export const ESCALATORS = [
  { x0: 66, x1: 77.4, z0: -624.9, z1: -622.1 },
  { x0: -16, x1: -4.6, z0: -650.6, z1: -647.8 },
];
export const LIFT = { minX: 59, maxX: 62.4, minZ: -626.4, maxZ: -623 };

/** Check-in rows either side of the ways in: a counter every `EVERY` metres before a timber wall. */
export const CHECK_IN_ROWS = [{ letter: 'A', minX: -106, count: 14 }, { letter: 'C', minX: 58, count: 9 }];
export const CHECK_IN_ROW = { every: 4.6, counter: { minZ: -608.9, maxZ: -607.9 }, wall: { minZ: -612.1, maxZ: -611.5 } };
/** Self-service check-in, in the open hall inside the second way in; their screens face the doors. */
export const KIOSKS = { z: -609, xs: [36, 38.6, 41.2, 43.8], half: [0.36, 0.28] } as const;
/** One queue to every two counters, held by a belt across its head. */
export const queues = () => CHECK_IN_ROWS.flatMap((r) =>
  Array.from({ length: Math.floor(r.count / 2) }, (_, i) => ({ minX: r.minX + (i * 2 + 0.15) * CHECK_IN_ROW.every, maxX: r.minX + (i * 2 + 1.75) * CHECK_IN_ROW.every, minZ: -606.4, maxZ: -604 })));

/** Where each gate's door is along the glass, and its desk beside it. */
export const gateDoor = (stand: number) => stand + 4.3;
export const GATE_DESKS = STANDS.map((x) => ({ x: gateDoor(x) + 3.6, z: -655.4 }));
/** Rows of seats along the glass, looking out at the aircraft. */
export const WINDOW_SEATS = { z: -655.6, xs: [-111, -101, -74, -64, -54, -24, -14, 0, 20, 30, 40, 68, 78, 88, 112, 122, 132, 153, 168.5, 177.5, 187] };
/** Café tables between the benches before the shops. */
export const TABLES: [x: number, z: number][] = [-84, -80, -76, -72, 109, 113, 117, 121].flatMap((x): [number, number][] => [[x, -623.4]]);
/** Palms in stone tubs, between the forked columns. */
export const PALMS = { z: -630.6, xs: [-96, -64, -32, 0, 72, 104, 136, 168] };

/** The wooded headland across the water, north of the runway. Scenery: nobody can reach it. */
export const HEADLAND = { minX: -430, maxX: 330, minZ: -1350, maxZ: -1070 };

/** Ground equipment left standing about the stands. `half` is what it covers, across x and along z. */
export const PARKED_VEHICLES: { kind: 'baggage' | 'fuel' | 'catering' | 'loader' | 'power' | 'tractor' | 'tug'; x: number; z: number; yaw: number; half: [number, number] }[] = [
  // Ahead of the noses and between the wings of the three wide stands, so that they can be pushed straight back.
  ...PARKED_STANDS.map((x) => ({ kind: 'power' as const, x: x - 5.4, z: -676.6, yaw: 0, half: [0.8, 1.4] as [number, number] })),
  { kind: 'fuel', x: -60.4, z: -686, yaw: Math.PI, half: [1.2, 4.1] },
  { kind: 'loader', x: -60.4, z: -697, yaw: 0, half: [0.9, 3.5] },
  { kind: 'catering', x: 118, z: -686, yaw: Math.PI, half: [1.2, 3.1] },
  { kind: 'loader', x: 117.4, z: -696, yaw: 0, half: [0.9, 3.5] },
  { kind: 'fuel', x: 71.4, z: -686, yaw: Math.PI, half: [1.2, 4.1] },
  { kind: 'power', x: 277, z: -686.5, yaw: 0, half: [0.8, 1.4] },
  { kind: 'power', x: 317.4, z: -686.5, yaw: 0, half: [0.8, 1.4] },
  // A made-up train waiting on the head of the stands, and tugs by the hangars.
  { kind: 'baggage', x: 214, z: -678, yaw: Math.PI / 2, half: [1.5, 1] },
  { kind: 'tug', x: -186, z: -690, yaw: 0.0, half: [1.4, 2.9] },
];

/** Lanes of the escalators: up on one side, down on the other. */
export const LANE_HALF = 0.5;
export const escalatorLanes = () => ESCALATORS.flatMap((e) => [
  { x0: e.x0, x1: e.x1, z: e.z0 + 0.7, speed: 0.7 },
  { x0: e.x0, x1: e.x1, z: e.z1 - 0.7, speed: -0.7 },
]);

/** The upper level of the kerb: a departures deck over the road, and the footbridge to it from the mezzanine. */
export const KERB_DECK = { minX: -30, maxX: 70, minZ: -597, maxZ: -585.3, footway: -592.2 };
export const FOOTBRIDGE = { minX: 28, maxX: 32 };
/** The ramp traffic takes up to the deck, clear of the road below. */
export const KERB_RAMP = { minX: 70, maxX: 130, minZ: -585.6, maxZ: -579.6 };
/** The bus turns round between x 44 and 64, so no pillar stands there. */
export const KERB_PILLARS = { xs: [-29, -12, 6, 24, 42, 69], zs: [-596.7, -585.45] };

/** Where to wait for a cab into town, and for the free shuttle round to the car park. */
export const TAXI_RANK = { x: 50, z: -583 };
export const SHUTTLE_STOPS = [{ x: 58, z: -583 }, { x: 140, z: -560.9 }] as const;

/** The people mover: a guideway along the south of the car park, with a station at each end. */
export const MOVER = { z: -561, y: 6, stations: [{ x: 70 }, { x: 196 }] } as const;
export const MOVER_POSTS = [84, 100, 116, 132, 156, 172, 184];

/** General aviation: the club's hangar and its light aircraft. */
export const GA = {
  hangar: { minX: 354, maxX: 398, minZ: -622, maxZ: -602 },
  planes: [{ x: 352, z: -650 }, { x: 370, z: -650 }, { x: 388, z: -650 }],
};
/** Air freight: the warehouse with its docks, and containers waiting on the apron. */
export const FREIGHT_TERMINAL = {
  shed: { minX: 544, maxX: 624, minZ: -650, maxZ: -622 },
  containers: [548, 556, 564, 572, 596, 604, 612].map((x, i) => ({ x, z: -668 - (i % 2) * 5 })),
  forklift: { x0: 550, x1: 618, z: -658 },
};

/** Cars standing on the car park's ground floor: a row of bays on each side of the aisle. */
export const PARKED_CARS = [-575.6, -566.6].flatMap((z, row) =>
  Array.from({ length: 30 }, (_, i) => ({ x: CAR_PARK.minX + 3 + i * 3.1, z })).filter((_, i) => (i * 7 + row * 3) % 5 > 1 && (i < 14 || i > 18)));

/**
 * The terminal's landside doors: automatic sliding doors that open for anyone who comes up to them. They hang
 * in the departures entrance, the 6 m gap in the south wall (`ENTRANCES` in `airport/terminal.ts`, and left
 * open in `Districts.ts`), halfway through its thickness. The sensor sees far enough to open ahead of someone
 * running. `y` is the ground at the threshold.
 */
export const ENTRANCE_DOORS = [
  { id: 'terminal_landside_main', kind: 'automatic' as const, x: 8, y: 0, z: TERMINAL.maxZ - 0.25, yaw: 0, width: 6, height: 3.05, sensorDepth: 4 },
];

/** Gate C's boarding bridge, as `bridgeAt` places it, with the link that TerminalBay draws from the terminal. */
// The cab floor meets the sill of main's airliner.glb door: 3.07 m up in the model, plus the 0.17 m the aircraft sits up.
const bridgeC = bridgeAt(STANDS[2]!);
export const BRIDGE_C = { ...bridgeC, door: { ...bridgeC.door, floor: 3.24 }, link: { x: STANDS[2]! + 8 } };
