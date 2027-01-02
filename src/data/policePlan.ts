/**
 * The police headquarters: four storeys on the free ground west of the airport road, the nearest
 * free plot to the Civic Quarter. Its forecourt faces south, away from the walkway to the airport.
 */
export const POLICE_HQ = { minX: -148, maxX: -119, minZ: -572, maxZ: -544, storeys: 4 };
/** Where the forecourt's two police motorcycles stand: x, z and yaw in radians. */
export const POLICE_BIKES = [
  { x: -140, z: -538, yaw: 0 },
  { x: -128, z: -538, yaw: 0 },
];
/** Lamps for the forecourt and the front of the building, as `ROAD_LAMPS` lays them. */
export const POLICE_LAMPS = [
  { x: -146, z: -541.5, height: 7, reach: 2.2, arms: [Math.PI / 2] },
  { x: -121.5, z: -541.5, height: 7, reach: 2.2, arms: [Math.PI / 2] },
  { x: -132, z: -541.5, height: 7, reach: 2.2, arms: [-Math.PI / 2] },
];
