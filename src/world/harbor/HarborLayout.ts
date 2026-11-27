import {
  BOARDWALK_HEIGHT,
  BOARDWALK_MIN_X,
  CARGO_YARD_MIN_X,
  HARBOR_MAX_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  HARBOR_ROAD_WEST_X,
  MARINA_MIN_Z,
  WATER_Y,
} from '../CityLayout';

export {
  BOARDWALK_HEIGHT,
  BOARDWALK_MIN_X,
  CARGO_YARD_MIN_X,
  HARBOR_MAX_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  HARBOR_ROAD_WEST_X,
  MARINA_MIN_Z,
  WATER_Y,
};

export interface HarborRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

// ============================================================================
// Marina Piers, Floating Pontoons & Breakwaters
// ============================================================================

/** Main concrete & timber Superyacht Pier (matches the Stabia Main Port red-pin pier) */
export const MAIN_MARINA_PIER_Z = -208.0;
export const MAIN_MARINA_PIER_START_X = HARBOR_QUAY_X; // 142
export const MAIN_MARINA_PIER_END_X = 216.0;           // 74m long main pier
export const MAIN_MARINA_PIER_HALF_W = 4.2;
export const MAIN_MARINA_PIER_DECK_Y = 0.52;

/** Three floating yacht pontoons inside the sheltered Marina basin (generous 32-44m fairways!) */
export const PONTOON_DECK_Y = WATER_Y + 0.48; // -0.97m (walkable via gangway ramps from quay)
export const PONTOON_ZS = [-152.0, -252.0, -288.0] as const;
export const PONTOON_END_XS = [188.0, 184.0, 180.0] as const;
export const PONTOON_HALF_W = 1.65;

/** Separating industrial concrete finger pier between Marina and Cargo Port (like Fincantieri pier) */
export const FINGER_PIER_Z = -308.0;
export const FINGER_PIER_START_X = HARBOR_QUAY_X; // 142
export const FINGER_PIER_END_X = 188.0;           // 46m finger pier
export const FINGER_PIER_HALF_W = 3.0;
export const FINGER_PIER_DECK_Y = 0.36;

/** Curved Southern Hook Breakwater (separating Palm Beach sand on the right from the Marina) */
export const HOOK_MOLE_DECK_Y = 0.62;
export const HOOK_MOLE_SEGMENTS: ReadonlyArray<{
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
}> = [
  { x0: HARBOR_QUAY_X - 0.5, z0: -128.5, x1: 204.0, z1: -131.5, width: 4.8 },
  { x0: 203.0, z0: -131.5, x1: 238.0, z1: -140.5, width: 4.6 },
  { x0: 237.2, z0: -140.0, x1: 252.0, z1: -151.0, width: 4.4 },
  { x0: 251.5, z0: -150.5, x1: 248.0, z1: -158.0, width: 4.4 },
];
export const HOOK_MOLE_BEACON = { x: 248.0, z: -158.0 };

/** Long Outer Breakwater Mole (>300m) shielding the Cargo Ship & Marina with a 90m+ shipping mouth */
export const OUTER_MOLE_DECK_Y = 0.72;
export const OUTER_MOLE_SEGMENTS: ReadonlyArray<{
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
}> = [
  { x0: HARBOR_QUAY_X - 1.0, z0: -462.0, x1: 205.0, z1: -444.0, width: 6.4 },
  { x0: 204.0, z0: -444.4, x1: 266.0, z1: -386.0, width: 6.2 },
  { x0: 265.2, z0: -387.0, x1: 304.0, z1: -308.0, width: 6.0 },
  { x0: 303.4, z0: -309.0, x1: 326.0, z1: -224.0, width: 5.8 },
];
export const OUTER_MOLE_LIGHTHOUSE = { x: 326.0, z: -224.0 };

// ============================================================================
// Superyacht ("MY PALM ROYALE") & Cargo Ship ("MV ATLANTIC STAR") Berths
// ============================================================================

/** 44m Walkable Superyacht moored along the south side of the Main Marina Pier */
export const SUPERYACHT_CENTER_X = 184.0;
export const SUPERYACHT_CENTER_Z = MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W + 5.65; // -198.15
export const SUPERYACHT_LENGTH_X = 44.0;
export const SUPERYACHT_BEAM_Z = 9.6;
export const SUPERYACHT_MAIN_DECK_Y = 1.08;
export const SUPERYACHT_BRIDGE_DECK_Y = 3.96;
export const SUPERYACHT_SUN_DECK_Y = 6.68;

/** VIP Cash Pickup location on the Superyacht upper Sun Deck / Helipad */
export const SUPERYACHT_CASH_POS = {
  x: SUPERYACHT_CENTER_X - 7.5,
  y: SUPERYACHT_SUN_DECK_Y,
  z: SUPERYACHT_CENTER_Z,
};

/** 78m Container Cargo Ship moored alongside the Cargo Terminal quay under 2 gantry cranes */
export const CARGO_SHIP_CENTER_X = HARBOR_QUAY_X + 9.2; // 151.2 (hull port side hugs quay fenders)
export const CARGO_SHIP_CENTER_Z = -392.0;              // spans z ∈ [-431, -353] (41m+ bow clearance!)
export const CARGO_SHIP_LENGTH_Z = 78.0;
export const CARGO_SHIP_BEAM_X = 14.8;
export const CARGO_SHIP_DECK_Y = 3.85;

// ============================================================================
// Stolen Car Export Dock ("Vice Auto-Export") in the Cargo Terminal
// ============================================================================

export const CAR_EXPORT_BAY_CENTER_X = 88.0;
export const CAR_EXPORT_BAY_CENTER_Z = -382.0;

/** Yellow-black striped drop-off rectangle where stolen cars are parked & sold with [F] */
export const CAR_EXPORT_TRIGGER_ZONE: HarborRect = {
  minX: CAR_EXPORT_BAY_CENTER_X - 5.2,
  maxX: CAR_EXPORT_BAY_CENTER_X + 5.2,
  minZ: CAR_EXPORT_BAY_CENTER_Z - 6.8,
  maxZ: CAR_EXPORT_BAY_CENTER_Z + 6.8,
};

/** Safe pedestrian exit spot right next to Enzo's Export Office container after selling a car */
export const CAR_EXPORT_PLAYER_EXIT = {
  x: CAR_EXPORT_BAY_CENTER_X + 7.2,
  y: 0,
  z: CAR_EXPORT_BAY_CENTER_Z + 2.5,
  yaw: -Math.PI * 0.5,
};
