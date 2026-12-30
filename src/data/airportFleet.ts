/**
 * Every vehicle at the airport that can be boarded: who it is, where it stands, how it is entered,
 * what is solid about it, where its seats and eyes are and how it handles. The models are made by
 * `blender/scripts/build_fleet.py`, whose measurements these follow.
 *
 * A place on a craft is in its own metres: +z to the nose, +x to its left, y up from the ground.
 */
export type Category = 'commercial' | 'fighter' | 'helicopter';
type Spot = { x: number; y: number; z: number };
/** A solid part of a craft: half sizes across and along, and from how low to how high. */
export type Hull = { x: number; z: number; hw: number; hl: number; y0: number; y1: number };

export type WingHandling = {
  kind: 'wing';
  /** Metres a second below which the wings no longer carry it, and the most it does. */
  stall: number;
  top: number;
  /** Metres a second squared at full power, and on the brakes. */
  power: number;
  brakes: number;
  taxi: number;
  /** Nose wheel to main wheels. */
  wheelbase: number;
  /** Radians, and radians a second. */
  bank: number;
  /** How many times quicker it turns than its bank would have it. */
  agile: number;
  rollRate: number;
  pitchRate: number;
  climb: number;
  /** The hardest it may pull, in g. */
  pull: number;
  /** Seconds for the engines to follow the throttle. */
  spool: number;
  /** Metres a second of sink at touchdown past which it is an accident. */
  sink: number;
};
export type RotorHandling = {
  kind: 'rotor';
  /** Seconds for the rotor to come up to speed. */
  spool: number;
  top: number;
  climb: number;
  tilt: number;
  /** How quickly it leans, and how quickly it turns, radians a second. */
  lean: number;
  turn: number;
  sink: number;
};

export type CraftSpec = {
  id: string;
  name: string;
  category: Category;
  model: string;
  /** An airliner's fuselage: its radius, and how high its middle is. */
  body?: { r: number; axis: number };
  /** What the panel says of it. */
  note: string;
  stand: string;
  home: { x: number; z: number; yaw: number };
  length: number;
  span: number;
  height: number;
  hulls: Hull[];
  /** The sill of the door it is boarded by, and by what. */
  door: Spot;
  by: 'stairs' | 'ladder' | 'step';
  pilot: Spot;
  /** A window seat's eyes, looking out to the left; absent where there is nowhere to sit. */
  passenger?: Spot;
  seats: number;
  /** Metres the outside view stands off. */
  view: number;
  handling: WingHandling | RotorHandling;
  /** Where a passenger is taken. */
  route?: 'island' | 'tour';
};

const airliner = (h: Partial<WingHandling> & Pick<WingHandling, 'stall' | 'wheelbase'>): WingHandling => ({
  kind: 'wing', top: 92, power: 4.4, brakes: 4.2, taxi: 12, bank: 0.6, agile: 1.9, rollRate: 0.38, pitchRate: 0.13, climb: 0.27, pull: 1.6, spool: 2.6, sink: 5, ...h,
});
const jet = (h: Partial<WingHandling> & Pick<WingHandling, 'wheelbase'>): WingHandling => ({
  kind: 'wing', stall: 44, top: 170, power: 11, brakes: 6.5, taxi: 14, bank: 1.25, agile: 1, rollRate: 2.2, pitchRate: 0.62, climb: 1.05, pull: 6, spool: 1, sink: 7, ...h,
});
const fuselage = (hw: number, length: number, y0: number, y1: number): Hull => ({ x: 0, z: 0, hw, hl: length / 2, y0, y1 });
const wings = (z: number, span: number, hl: number, y0: number, y1: number): Hull => ({ x: 0, z, hw: span / 2, hl, y0, y1 });
const engines = (x: number, z: number, r: number, hl: number, y: number): Hull[] => [-x, x].map((at) => ({ x: at, z, hw: r, hl, y0: y - r, y1: y + r }));

/** The nose of every aircraft at the terminal stops on this line. */
export const NOSE_LINE = -681;
/** The two stands without a bridge, on the east of the apron. */
export const REMOTE = { g: 282, h: 322, nose: -690 };

/** The fenced area to the west: five hangars side by side, doors to the north. */
export const AIR_WING = {
  land: { minX: -706, maxX: -440, minZ: -752, maxZ: -604 },
  apron: { minX: -700, maxX: -446, minZ: -750, maxZ: -668 },
  /** Its own way out to the taxiway. */
  link: { minX: -586, maxX: -556, minZ: -780, maxZ: -750 },
  hangars: [-662, -616, -570, -524, -478],
  gate: { x: -440, minZ: -676, maxZ: -660 },
  guard: { x: -445, z: -654 },
};
export const HANGAR = { width: 34, minZ: -668, maxZ: -632, eave: 8.6, door: 25 };

/** One long hangar with three bays, east of the apron, and the pad in front of it. */
export const HELIPORT = {
  apron: { minX: 400, maxX: 524, minZ: -744, maxZ: -668 },
  bays: [432, 462, 492],
  building: { minX: 416, maxX: 508, minZ: -668, maxZ: -636, eave: 7.4, door: 24 },
  pad: { x: 462, z: -712, radius: 11 },
};
type Fitting = { kind: 'bench' | 'cabinet' | 'platform' | 'cart' | 'cylinders'; minX: number; maxX: number; minZ: number; maxZ: number; high: number };
/** What is kept along the back and sides of a fighter's hangar, clear of its wings and of the way in. */
export const hangarFittings = (x: number): Fitting[] => [
  { kind: 'bench', minX: x - 13, maxX: x - 7, minZ: -634.2, maxZ: -632.8, high: 1.1 },
  { kind: 'cabinet', minX: x - 6, maxX: x + 0.6, minZ: -634, maxZ: -632.8, high: 1.9 },
  { kind: 'bench', minX: x + 7, maxX: x + 13, minZ: -634.2, maxZ: -632.8, high: 1.1 },
  { kind: 'platform', minX: x - 14.6, maxX: x - 11.4, minZ: -656, maxZ: -650.6, high: 2.4 },
  { kind: 'cart', minX: x + 12, maxX: x + 14, minZ: -649, maxZ: -645.6, high: 1.3 },
  { kind: 'cylinders', minX: x + 13.6, maxX: x + 15.4, minZ: -659, maxZ: -657, high: 1.7 },
];
/** The same for one bay of the helicopters' hangar, outside the sweep of the rotor. */
export const bayFittings = (x: number): Fitting[] => [
  { kind: 'bench', minX: x - 10, maxX: x - 5, minZ: -638.2, maxZ: -636.8, high: 1.1 },
  { kind: 'cabinet', minX: x + 4, maxX: x + 10.6, minZ: -638, maxZ: -636.8, high: 1.9 },
  { kind: 'platform', minX: x - 13.6, maxX: x - 11, minZ: -651, maxZ: -646, high: 1.9 },
  { kind: 'cart', minX: x + 10.4, maxX: x + 12.2, minZ: -649, maxZ: -646, high: 1.3 },
];
/** The road that joins the terminal's to both. */
export const AIRSIDE_ROADS = [
  { minX: -446, maxX: -140, minZ: -671.2, maxZ: -664.6 },
  { minX: 226, maxX: 416, minZ: -671.2, maxZ: -664.6 },
];
/** Contributor Island's helicopter pad, on made ground beside the airstrip. */
export const ISLAND_PAD = { x: 430, z: 57, radius: 9 };

export const FLEET: readonly CraftSpec[] = [
  {
    id: 'kairo-auralis', name: 'Velora Auralis', category: 'commercial', model: 'auralis', body: { r: 2.98, axis: 5.05 }, note: 'Long-haul wide-body, 66.8 m long', stand: 'Gate F',
    home: { x: 155, z: NOSE_LINE - 33.4, yaw: 0 }, length: 66.8, span: 64.7, height: 17.1,
    hulls: [fuselage(2.6, 66, 1.9, 8), wings(-1, 63, 6, 3.6, 6.8), ...engines(10.4, 8.2, 1.95, 3.4, 2.62), wings(-28, 18, 3.5, 6, 7.4), { x: 0, z: -29, hw: 0.5, hl: 5, y0: 7, y1: 17 }],
    door: { x: 2.98, y: 4.55, z: 14.14 }, by: 'stairs', pilot: { x: 0.55, y: 6.1, z: 28.4 }, passenger: { x: 2.3, y: 5.75, z: 5.5 }, seats: 300, view: 74,
    handling: airliner({ stall: 47, wheelbase: 25, bank: 0.52, rollRate: 0.28, power: 4.2 }), route: 'tour',
  },
  {
    id: 'kairo-caelora', name: 'Velora Caelora', category: 'commercial', model: 'caelora', body: { r: 2.9, axis: 4.85 }, note: 'Long-haul wide-body, 62.8 m long', stand: 'Gate D',
    home: { x: -94, z: NOSE_LINE - 31.4, yaw: 0 }, length: 62.8, span: 60.1, height: 16.9,
    hulls: [fuselage(2.5, 62, 1.8, 7.8), wings(-1, 59, 6, 3.4, 7), ...engines(9.9, 7.8, 1.85, 3.1, 2.5), wings(-26.5, 18, 3.2, 5.7, 7), { x: 0, z: -27, hw: 0.5, hl: 5, y0: 7, y1: 16.9 }],
    door: { x: 2.9, y: 4.35, z: 13.34 }, by: 'stairs', pilot: { x: 0.55, y: 5.85, z: 26.6 }, passenger: { x: 2.2, y: 5.55, z: 5 }, seats: 290, view: 70,
    handling: airliner({ stall: 46, wheelbase: 24, bank: 0.54, rollRate: 0.3 }), route: 'tour',
  },
  {
    id: 'kairo-lumera', name: 'Velora Lumera', category: 'commercial', model: 'lumera', body: { r: 1.98, axis: 3.75 }, note: 'Short-haul airliner, 37.6 m long', stand: 'Gate E',
    home: { x: 95, z: NOSE_LINE - 18.8, yaw: 0 }, length: 37.6, span: 35.8, height: 11.8,
    hulls: [fuselage(1.7, 37, 1.6, 5.8), wings(0, 35, 3.4, 2.5, 4.4), ...engines(5.75, 5.4, 1.24, 2.2, 1.78), wings(-15.5, 12, 2, 4.5, 5.5), { x: 0, z: -15.6, hw: 0.4, hl: 3, y0: 5.4, y1: 11.7 }],
    door: { x: 1.5, y: 3.82, z: -11.66 }, by: 'stairs', pilot: { x: 0.5, y: 4.55, z: 15.4 }, passenger: { x: 1.45, y: 4.6, z: 4.6 }, seats: 180, view: 46,
    handling: airliner({ stall: 42, wheelbase: 12.6 }), route: 'tour',
  },
  {
    id: 'kairo-solenne', name: 'Orvane Solenne', category: 'commercial', model: 'solenne', body: { r: 1.88, axis: 3.2 }, note: 'Short-haul airliner, 39.5 m long', stand: 'Stand G',
    home: { x: REMOTE.g, z: REMOTE.nose - 19.75, yaw: 0 }, length: 39.5, span: 35.9, height: 12.3,
    hulls: [fuselage(1.6, 39, 1.2, 5.1), wings(0.4, 35.4, 3.6, 2, 5.6), ...engines(4.95, 5.6, 1.13, 2.3, 1.62), wings(-16.4, 14, 2, 3.9, 5), { x: 0, z: -16.6, hw: 0.4, hl: 3.2, y0: 4.7, y1: 12.2 }],
    door: { x: 1.86, y: 2.75, z: 15.44 }, by: 'stairs', pilot: { x: 0.5, y: 3.95, z: 16.5 }, passenger: { x: 1.36, y: 3.95, z: 4.8 }, seats: 178, view: 46,
    handling: airliner({ stall: 43, wheelbase: 15.6 }), route: 'tour',
  },
  {
    id: 'kairo-pelora', name: 'Orvane Pelora', category: 'commercial', model: 'pelora', body: { r: 1.38, axis: 2.55 }, note: 'Regional turboprop, 27.2 m long', stand: 'Stand H',
    home: { x: REMOTE.h, z: REMOTE.nose - 13.6, yaw: 0 }, length: 27.2, span: 27, height: 7.6,
    hulls: [fuselage(1.25, 27, 0.8, 4), wings(0.2, 27, 1.6, 3.6, 4.6), ...engines(4.05, 1.6, 0.7, 3, 3.75), wings(-12.4, 7.4, 1, 7.2, 7.7), { x: 0, z: -11.6, hw: 0.3, hl: 2.4, y0: 3.9, y1: 7.6 }],
    door: { x: 1.1, y: 1.46, z: -8.46 }, by: 'stairs', pilot: { x: 0.45, y: 3.05, z: 11 }, passenger: { x: 0.96, y: 2.62, z: 3.4 }, seats: 70, view: 34,
    handling: airliner({ stall: 36, wheelbase: 10.8, top: 80, power: 3.8, spool: 1.4, rollRate: 0.5, bank: 0.66 }), route: 'island',
  },
  {
    id: 'wing-zephrin', name: 'Tarvok Zephrin', category: 'fighter', model: 'zephrin', note: 'Twin-engined delta with canards. Unarmed.', stand: 'Hangar 1',
    home: { x: AIR_WING.hangars[0]!, z: -650, yaw: Math.PI }, length: 15.3, span: 10.9, height: 5.3,
    hulls: [fuselage(1.3, 15, 1.2, 3.2), wings(-2.6, 10.8, 2.8, 1.6, 2.1), { x: 0, z: -4.4, hw: 0.3, hl: 2, y0: 2.6, y1: 5.3 }],
    door: { x: 0.6, y: 2.5, z: 3.9 }, by: 'ladder', pilot: { x: 0, y: 2.98, z: 4.1 }, seats: 1, view: 21, handling: jet({ wheelbase: 4.5, rollRate: 2.6 }),
  },
  {
    id: 'wing-umbrix', name: 'Tarvok Umbrix', category: 'fighter', model: 'umbrix', note: 'Twin-engined, angular, leaning tails. Unarmed.', stand: 'Hangar 2',
    home: { x: AIR_WING.hangars[1]!, z: -650, yaw: Math.PI }, length: 18.9, span: 13.6, height: 5.1,
    hulls: [fuselage(1.9, 18.6, 1.2, 3.1), wings(-2.4, 13.4, 3.4, 1.7, 2.3), { x: 0, z: -6, hw: 3, hl: 2.4, y0: 2.3, y1: 5 }],
    door: { x: 0.7, y: 2.4, z: 5.1 }, by: 'ladder', pilot: { x: 0, y: 2.94, z: 5.2 }, seats: 1, view: 25, handling: jet({ wheelbase: 6.2, power: 12.5, top: 180 }),
  },
  {
    id: 'wing-draxen', name: 'Tarvok Draxen', category: 'fighter', model: 'draxen', note: 'Large twin-engined, canards and upright tails. Unarmed.', stand: 'Hangar 3',
    home: { x: AIR_WING.hangars[2]!, z: -650, yaw: Math.PI }, length: 21.9, span: 14.7, height: 6.4,
    hulls: [fuselage(1.4, 21.4, 1.1, 3.9), wings(-2.4, 14.6, 3.6, 2.2, 2.8), { x: 0, z: -7, hw: 2.4, hl: 2.6, y0: 2.5, y1: 6.3 }],
    door: { x: 0.65, y: 3.1, z: 5.3 }, by: 'ladder', pilot: { x: 0, y: 3.68, z: 5.4 }, seats: 2, view: 28, handling: jet({ wheelbase: 6.7, stall: 45, rollRate: 1.9 }),
  },
  {
    id: 'wing-veylan', name: 'Tarvok Veylan', category: 'fighter', model: 'veylan', note: 'Twin-engined, broad wing-root aprons. Unarmed.', stand: 'Hangar 4',
    home: { x: AIR_WING.hangars[3]!, z: -650, yaw: Math.PI }, length: 18.3, span: 13.6, height: 4.9,
    hulls: [fuselage(1.4, 18, 1.2, 3.3), wings(-2.4, 13.2, 3, 1.9, 2.5), { x: 0, z: -4.8, hw: 2.4, hl: 2, y0: 2.4, y1: 4.9 }],
    door: { x: 0.62, y: 2.55, z: 4.8 }, by: 'ladder', pilot: { x: 0, y: 3.07, z: 5 }, seats: 1, view: 25, handling: jet({ wheelbase: 6.7, stall: 42 }),
  },
  {
    id: 'wing-isken', name: 'Tarvok Isken', category: 'fighter', model: 'isken', note: 'Light single-engined delta. Unarmed.', stand: 'Hangar 5',
    home: { x: AIR_WING.hangars[4]!, z: -650, yaw: Math.PI }, length: 13.2, span: 8.2, height: 4.4,
    hulls: [fuselage(1.1, 12.8, 1.2, 3), wings(-2.4, 8.2, 2.4, 2, 2.5), { x: 0, z: -3.2, hw: 0.3, hl: 2.2, y0: 2.5, y1: 4.4 }],
    door: { x: 0.52, y: 2.3, z: 3.3 }, by: 'ladder', pilot: { x: 0, y: 2.76, z: 3.35 }, seats: 1, view: 18, handling: jet({ wheelbase: 4, power: 9.5, top: 155, rollRate: 2.9 }),
  },
  {
    id: 'heli-sival', name: 'Nimora Sival', category: 'helicopter', model: 'sival', note: 'Civil helicopter with a shrouded tail rotor', stand: 'Bay 1',
    home: { x: HELIPORT.bays[0]!, z: -652, yaw: Math.PI }, length: 14, span: 13.4, height: 4.1,
    hulls: [{ x: 0, z: 0.6, hw: 1.1, hl: 4.8, y0: 0.4, y1: 3.2 }, { x: 0, z: -6, hw: 0.5, hl: 2.8, y0: 1.7, y1: 4 }, wings(0.5, 13.4, 6.7, 3.6, 3.9)],
    door: { x: 1.12, y: 0.72, z: 0.75 }, by: 'step', pilot: { x: 0.45, y: 2.05, z: 3.35 }, passenger: { x: 0.68, y: 1.92, z: 0.85 }, seats: 12, view: 21,
    handling: { kind: 'rotor', spool: 5, top: 62, climb: 7.5, tilt: 0.36, lean: 2.6, turn: 1.15, sink: 4 }, route: 'island',
  },
  {
    id: 'heli-tulva', name: 'Nimora Tulva', category: 'helicopter', model: 'tulva', note: 'Utility helicopter on skids', stand: 'Bay 2',
    home: { x: HELIPORT.bays[1]!, z: -652, yaw: Math.PI }, length: 15.9, span: 13.2, height: 5.1,
    hulls: [{ x: 0, z: 0.8, hw: 1.1, hl: 5, y0: 0.3, y1: 3.4 }, { x: 0, z: -7, hw: 0.6, hl: 3.4, y0: 1.9, y1: 5 }, wings(0.4, 13.2, 6.6, 3.8, 4.1)],
    door: { x: 1.05, y: 0.86, z: 1 }, by: 'step', pilot: { x: 0.45, y: 2.2, z: 3.6 }, passenger: { x: 0.64, y: 2.08, z: 1.65 }, seats: 14, view: 22,
    handling: { kind: 'rotor', spool: 6, top: 58, climb: 8, tilt: 0.34, lean: 2.9, turn: 1.25, sink: 4.5 }, route: 'island',
  },
  {
    id: 'heli-orrin', name: 'Nimora Orrin', category: 'helicopter', model: 'orrin', note: 'Heavy utility helicopter. Unarmed.', stand: 'Bay 3',
    home: { x: HELIPORT.bays[2]!, z: -652, yaw: Math.PI }, length: 19.8, span: 16.4, height: 5.6,
    hulls: [{ x: 0, z: 1.2, hw: 1.2, hl: 5.8, y0: 0.5, y1: 3.1 }, { x: 0, z: -7.6, hw: 0.6, hl: 3.6, y0: 1.5, y1: 5.5 }, wings(0.9, 16.4, 8.2, 3.6, 3.9)],
    door: { x: 1.2, y: 0.82, z: 0.5 }, by: 'step', pilot: { x: 0.5, y: 2, z: 4.6 }, passenger: { x: 0.78, y: 1.86, z: 2.6 }, seats: 11, view: 26,
    handling: { kind: 'rotor', spool: 8, top: 66, climb: 9, tilt: 0.33, lean: 1.8, turn: 0.9, sink: 5 }, route: 'island',
  },
];

/** Airside vehicles that can be driven, parked where someone would want one. */
export const RAMP_FLEET = [
  { id: 'ramp-car-gate', kind: 'rampcar', name: 'Ramp car', x: 60, z: -676.5, yaw: -Math.PI / 2 },
  { id: 'ramp-car-wing', kind: 'rampcar', name: 'Ramp car', x: -456, z: -684, yaw: Math.PI / 2 },
  { id: 'ramp-car-heli', kind: 'rampcar', name: 'Ramp car', x: 408, z: -676, yaw: -Math.PI / 2 },
  { id: 'ramp-tug', kind: 'pushtug', name: 'Pushback tug', x: 206, z: -689, yaw: Math.PI },
  { id: 'ramp-fuel', kind: 'fueltruck', name: 'Fuel truck', x: 312, z: -676.6, yaw: Math.PI / 2 },
  { id: 'ramp-tractor', kind: 'bagtractor', name: 'Baggage tractor', x: 199, z: -688, yaw: Math.PI },
] as const;

/** Where a craft's boarding steps meet the ground, in its own metres. */
export function footOf(spec: CraftSpec): Spot {
  const run = spec.by === 'stairs' ? 1.5 + spec.door.y * 1.25 : spec.by === 'ladder' ? 1.35 : 1;
  return { x: spec.door.x + run, y: 0, z: spec.door.z };
}

/** A place on a craft as a place in the world, for a craft standing level. */
export function onCraft(at: { x: number; z: number; yaw: number }, p: { x: number; z: number }) {
  const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  return { x: at.x + p.x * cos + p.z * sin, z: at.z - p.x * sin + p.z * cos };
}
