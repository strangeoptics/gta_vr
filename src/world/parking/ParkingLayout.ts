import { SIDEWALK_HEIGHT } from '../CityLayout';

/**
 * Single source of truth for "SUNSET PARKHAUS '86" in Block NW (Sunset Plaza),
 * NW corner — maximally far from Palm Pier (~290 m) and directly north of Pay 'n' Spray.
 */
export const PARK_MIN_X = -102.0;
export const PARK_MAX_X = -48.0;
export const PARK_MIN_Z = -102.0;
export const PARK_MAX_Z = -57.5;
export const PARK_CENTER_X = (PARK_MIN_X + PARK_MAX_X) * 0.5; // -75.0
export const PARK_CENTER_Z = (PARK_MIN_Z + PARK_MAX_Z) * 0.5; // -79.75
export const PARK_WIDTH = PARK_MAX_X - PARK_MIN_X; // 54.0
export const PARK_DEPTH = PARK_MAX_Z - PARK_MIN_Z; // 44.5

export const FLOOR_STEP = 4.2;
export const SLAB_THICKNESS = 0.32;
export const PARAPET_HEIGHT = 1.05;

export const DECK_YS = [
  SIDEWALK_HEIGHT,                  // 0.18  — EG (Ebene 0)
  SIDEWALK_HEIGHT + FLOOR_STEP,     // 4.38  — 1. OG (Ebene 1)
  SIDEWALK_HEIGHT + FLOOR_STEP * 2, // 8.58  — 2. OG (Ebene 2)
  SIDEWALK_HEIGHT + FLOOR_STEP * 3, // 12.78 — Dachdeck (Ebene 3)
] as const;

export const DECK_NAMES = [
  'Sunset Parkhaus — EG',
  'Sunset Parkhaus — Ebene 1',
  'Sunset Parkhaus — Ebene 2',
  'Sunset Parkhaus — Dachdeck',
] as const;

export interface Rect2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface RampSpec {
  readonly fromDeck: number;
  readonly toDeck: number;
  readonly minX: number;
  readonly maxX: number;
  readonly startZ: number; // bottom of ramp (lower deck Y)
  readonly endZ: number;   // top of ramp (upper deck Y)
}

// Switchback straight driving ramps (7.0 m wide, 19 m long, ~12.5 deg grade)
export const EAST_RAMP_MIN_X = -55.6;
export const EAST_RAMP_MAX_X = -48.6;
export const WEST_RAMP_MIN_X = -101.4;
export const WEST_RAMP_MAX_X = -94.4;
export const RAMP_SOUTH_Z = -71.5;
export const RAMP_NORTH_Z = -90.5;

export const PARKING_RAMPS: readonly RampSpec[] = [
  // Ramp 0 -> 1: East side climbing North (-Z)
  {
    fromDeck: 0,
    toDeck: 1,
    minX: EAST_RAMP_MIN_X,
    maxX: EAST_RAMP_MAX_X,
    startZ: RAMP_SOUTH_Z,
    endZ: RAMP_NORTH_Z,
  },
  // Ramp 1 -> 2: West side climbing South (+Z)
  {
    fromDeck: 1,
    toDeck: 2,
    minX: WEST_RAMP_MIN_X,
    maxX: WEST_RAMP_MAX_X,
    startZ: RAMP_NORTH_Z,
    endZ: RAMP_SOUTH_Z,
  },
  // Ramp 2 -> 3: East side climbing North (-Z)
  {
    fromDeck: 2,
    toDeck: 3,
    minX: EAST_RAMP_MIN_X,
    maxX: EAST_RAMP_MAX_X,
    startZ: RAMP_SOUTH_Z,
    endZ: RAMP_NORTH_Z,
  },
];

// Pedestrian stairwell tower along South-Center edge (opens to South alley & every deck)
export const STAIR_MIN_X = -79.0;
export const STAIR_MAX_X = -71.0;
export const STAIR_MIN_Z = -62.9;
export const STAIR_MAX_Z = -57.9;

// West vehicle entrance apron (x = -106..-102, z = -70.5..-60.5)
export const ENTRY_GATE_Z_MIN = -70.5;
export const ENTRY_GATE_Z_MAX = -60.5;
export const ENTRY_BARRIER_X = -100.6;
export const ENTRY_BARRIER_Z = -65.5;

// Ticket booth (Kassenhäuschen) just north of the vehicle entry lane
export const BOOTH_CENTER_X = -99.6;
export const BOOTH_CENTER_Z = -73.2;

// Mission giver (Parkwächter Vinnie) at the ticket booth window
export const VINNIE_POS = { x: -97.4, y: DECK_YS[0], z: -73.2 } as const;

// Rooftop drivable bonus car spawn (clear of ramps & mission pickup)
export const ROOFTOP_CAR_SPAWN = {
  x: -84.0,
  y: DECK_YS[3],
  z: -80.0,
  yaw: Math.PI * 0.5,
} as const;

export interface MissionDropSpec {
  readonly id: string;
  readonly deckIndex: number;
  readonly bayLabel: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

// 3 courier briefcases spread across Ebene 1, Ebene 2, and Dachdeck
export const MISSION_DROPS: readonly MissionDropSpec[] = [
  {
    id: 'park-drop-1',
    deckIndex: 1,
    bayLabel: 'Ebene 1 · Bucht 104',
    x: -69.0,
    y: DECK_YS[1],
    z: -96.8,
  },
  {
    id: 'park-drop-2',
    deckIndex: 2,
    bayLabel: 'Ebene 2 · Bucht 207',
    x: -85.0,
    y: DECK_YS[2],
    z: -62.5,
  },
  {
    id: 'park-drop-3',
    deckIndex: 3,
    bayLabel: 'Dachdeck · Bucht D03',
    x: -67.0,
    y: DECK_YS[3],
    z: -80.0,
  },
];

// Delivery zone right outside the West exit apron on the quiet side street
export const MISSION_DELIVERY_POINT = {
  x: -108.5,
  y: 0.0,
  z: -65.5,
  radius: 5.5,
} as const;

/**
 * Non-overlapping floor slab rectangles for deck `deckIndex` (1..3),
 * leaving clean voids over the incoming driving ramp and the south-center stairwell.
 */
export function getUpperDeckSlabs(deckIndex: 1 | 2 | 3): Rect2D[] {
  const eastCut = deckIndex === 1 || deckIndex === 3;
  if (eastCut) {
    // Cutout 1 (East ramp): x ∈ [EAST_RAMP_MIN_X, PARK_MAX_X], z ∈ [RAMP_NORTH_Z, RAMP_SOUTH_Z]
    // Cutout 2 (Stairwell): x ∈ [STAIR_MIN_X, STAIR_MAX_X],    z ∈ [STAIR_MIN_Z, PARK_MAX_Z]
    return [
      // North full-width band (z = -100 .. -90)
      { minX: PARK_MIN_X, maxX: PARK_MAX_X, minZ: PARK_MIN_Z, maxZ: RAMP_NORTH_Z },
      // Middle-west band left of East ramp (z = -90 .. -72, x = -100 .. -67.2)
      { minX: PARK_MIN_X, maxX: EAST_RAMP_MIN_X, minZ: RAMP_NORTH_Z, maxZ: RAMP_SOUTH_Z },
      // South-upper full-width strip above stairwell (z = -72 .. -65.4)
      { minX: PARK_MIN_X, maxX: PARK_MAX_X, minZ: RAMP_SOUTH_Z, maxZ: STAIR_MIN_Z },
      // SW corner left of stairwell (z = -65.4 .. -60, x = -100 .. -84)
      { minX: PARK_MIN_X, maxX: STAIR_MIN_X, minZ: STAIR_MIN_Z, maxZ: PARK_MAX_Z },
      // SE corner right of stairwell (z = -65.4 .. -60, x = -76 .. -60)
      { minX: STAIR_MAX_X, maxX: PARK_MAX_X, minZ: STAIR_MIN_Z, maxZ: PARK_MAX_Z },
    ];
  }

  // deckIndex === 2: West ramp cutout x ∈ [PARK_MIN_X, WEST_RAMP_MAX_X], z ∈ [-90, -72]
  return [
    // North full-width band (z = -100 .. -90)
    { minX: PARK_MIN_X, maxX: PARK_MAX_X, minZ: PARK_MIN_Z, maxZ: RAMP_NORTH_Z },
    // Middle-east band right of West ramp (z = -90 .. -72, x = -92.8 .. -60)
    { minX: WEST_RAMP_MAX_X, maxX: PARK_MAX_X, minZ: RAMP_NORTH_Z, maxZ: RAMP_SOUTH_Z },
    // South-upper full-width strip above stairwell (z = -72 .. -65.4)
    { minX: PARK_MIN_X, maxX: PARK_MAX_X, minZ: RAMP_SOUTH_Z, maxZ: STAIR_MIN_Z },
    // SW corner left of stairwell (z = -65.4 .. -60, x = -100 .. -84)
    { minX: PARK_MIN_X, maxX: STAIR_MIN_X, minZ: STAIR_MIN_Z, maxZ: PARK_MAX_Z },
    // SE corner right of stairwell (z = -65.4 .. -60, x = -76 .. -60)
    { minX: STAIR_MAX_X, maxX: PARK_MAX_X, minZ: STAIR_MIN_Z, maxZ: PARK_MAX_Z },
  ];
}

const UPPER_SLABS_BY_DECK: Readonly<Record<1 | 2 | 3, readonly Rect2D[]>> = {
  1: getUpperDeckSlabs(1),
  2: getUpperDeckSlabs(2),
  3: getUpperDeckSlabs(3),
};

export function isInsideParkingGarageFootprint(x: number, z: number): boolean {
  return x >= PARK_MIN_X - 0.5 && x <= PARK_MAX_X + 0.5 && z >= PARK_MIN_Z - 0.5 && z <= PARK_MAX_Z + 0.5;
}

function pointInRect(x: number, z: number, r: Rect2D): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

/**
 * Analytical multi-story drivable surface height at `(x, z)` relative to `currentY`.
 * Returns the highest valid deck or sloped ramp surface `<= currentY + 0.85`,
 * or `null` if `(x, z)` is outside the parking garage footprint.
 */
export function getParkingGarageSurfaceHeight(
  x: number,
  z: number,
  currentY?: number
): number | null {
  // West driveway apron smoothing road (y = 0 at x = -106) to EG slab (y = 0.18 at x = -102)
  if (
    x >= -106.0 &&
    x < PARK_MIN_X &&
    z >= ENTRY_GATE_Z_MIN - 0.5 &&
    z <= ENTRY_GATE_Z_MAX + 0.5
  ) {
    const t = Math.max(0, Math.min(1, (x + 106.0) / (PARK_MIN_X + 106.0)));
    return SIDEWALK_HEIGHT * t;
  }

  if (x < PARK_MIN_X || x > PARK_MAX_X || z < PARK_MIN_Z || z > PARK_MAX_Z) {
    return null;
  }

  // If no elevation hint is given (legacy 2D caller), return ground-floor deck height
  if (currentY === undefined) {
    return DECK_YS[0];
  }

  const maxReachY = currentY + 0.85;
  let bestY: number = DECK_YS[0];

  // Check upper flat deck slabs (1, 2, 3)
  for (let d = 1 as 1 | 2 | 3; d <= 3; d = (d + 1) as 1 | 2 | 3) {
    const deckY = DECK_YS[d];
    if (deckY > maxReachY) continue;
    const slabs = UPPER_SLABS_BY_DECK[d];
    for (let i = 0; i < slabs.length; i++) {
      if (pointInRect(x, z, slabs[i])) {
        if (deckY > bestY) bestY = deckY;
        break;
      }
    }
  }

  // Check all 3 sloped driving ramps
  for (let i = 0; i < PARKING_RAMPS.length; i++) {
    const ramp = PARKING_RAMPS[i];
    if (x < ramp.minX - 0.25 || x > ramp.maxX + 0.25) continue;
    const minZ = Math.min(ramp.startZ, ramp.endZ);
    const maxZ = Math.max(ramp.startZ, ramp.endZ);
    if (z < minZ - 0.35 || z > maxZ + 0.35) continue;

    const rawT = (z - ramp.startZ) / (ramp.endZ - ramp.startZ);
    const t = Math.max(0, Math.min(1, rawT));
    const rampY = DECK_YS[ramp.fromDeck] + (DECK_YS[ramp.toDeck] - DECK_YS[ramp.fromDeck]) * t;
    if (rampY <= maxReachY && rampY > bestY) {
      bestY = rampY;
    }
  }

  return bestY;
}

export function resolveParkingDeckName(y: number): string {
  if (y >= DECK_YS[3] - 1.2) return DECK_NAMES[3];
  if (y >= DECK_YS[2] - 1.2) return DECK_NAMES[2];
  if (y >= DECK_YS[1] - 1.2) return DECK_NAMES[1];
  return DECK_NAMES[0];
}
