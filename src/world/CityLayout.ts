import type { BlockConfig, WorldBounds } from '../types';

// GTA 6 (Vice City / Leonida) coastal urban proportions (1 unit = 1 meter)
export const ROAD_WIDTH = 20;
export const BLOCK_SIZE = 96;
export const GRID_STEP = ROAD_WIDTH + BLOCK_SIZE; // 116

export const SIDEWALK_HEIGHT = 0.18;
export const SIDEWALK_WIDTH = 5.0;

export const CITY_HALF = BLOCK_SIZE + ROAD_WIDTH * 1.5; // 126 (total city 252m x 252m)
export const CITY_MIN_X = -CITY_HALF; // -126
export const CITY_MAX_X = CITY_HALF;  //  126
export const CITY_MIN_Z = -CITY_HALF; // -126
export const CITY_MAX_Z = CITY_HALF;  //  126

// Southern Nightclub District Extension (1 additional block south of Skid Row / Block SE)
export const SOUTH_EXT_MIN_X = -ROAD_WIDTH * 0.5;          // -10 (flush with Central Ave)
export const SOUTH_EXT_MAX_Z = CITY_MAX_Z + GRID_STEP;     // 242 (Block row 2 + South Club Road)
export const SOUTH_HIGHWAY_MAX_Z = 590;                    // Southern Coastal Highway & Cape Overlook
export const SOUTH_COAST_MAX_Z = 606;                      // Southern Rocky Cliff Headland player limit
export const CLUB_BLOCK_CENTER_X = (ROAD_WIDTH + BLOCK_SIZE) * 0.5; // 58
export const CLUB_BLOCK_CENTER_Z = CLUB_BLOCK_CENTER_X + GRID_STEP; // 174

export const BOARDWALK_HEIGHT = 0.22;
export const BOARDWALK_MIN_X = CITY_MAX_X; // 126
export const BOARDWALK_MAX_X = 142;        // 16m wide Ocean Drive promenade

export const BEACH_START_X = BOARDWALK_MAX_X; // 142
export const WATERLINE_X = 198;               // 56m steeper Vice Beach sand slope
export const WATER_Y = -1.45;
export const OCEAN_MAX_X = 620;

// Northern Coastal Harbor ("Palm Harbor": 340m N-S extension z ∈ [-466, -126])
export const HARBOR_MAX_Z = CITY_MIN_Z; // -126 (connects flush to Ocean Drive & Strandpromenade)
export const MARINA_MIN_Z = -306;       // 180m Yacht Marina ("Palm Bay Marina", z ∈ [-306, -126])
export const HARBOR_MIN_Z = -466;       // 160m Cargo Port ("Vice Frachthafen", z ∈ [-466, -306])
export const HARBOR_QUAY_X = BOARDWALK_MAX_X; // 142 (flush continuation of promenade seawall line)
export const HARBOR_ROAD_WEST_X = 96;         // West edge of Harbor Drive along Marina
export const CARGO_YARD_MIN_X = 62;           // West edge of Cargo Terminal asphalt yard
export const OUTER_MOLE_MAX_X = 336;          // Seaward bastion edge of the 30m Outer Mole Lighthouse

export const ROAD_CENTERS_X = [-GRID_STEP, 0, GRID_STEP] as const; // [-116, 0, 116]
export const ROAD_CENTERS_Z = [-GRID_STEP, 0, GRID_STEP, GRID_STEP * 2] as const; // [-116, 0, 116, 232]

export const SEAWALL_OPENINGS_Z = [-84, -42, 0, 42, 84, 126, 168, 210] as const;
export const SEAWALL_OPENING_HALF_WIDTH = 4.5;

export const PIER_Z = 34;
export const PIER_START_X = 186;
export const PIER_END_X = 256;
export const PIER_HALF_WIDTH = 3.6;
export const PIER_DECK_Y = 0.62;
export const PIER_PLATFORM_LENGTH = 12.0;
export const PIER_PLATFORM_HALF_WIDTH = 7.4;

export const LIFEGUARD_X = 180;
export const LIFEGUARD_Z = -38;

export const PLAYER_BOUNDS: WorldBounds = {
  minX: -213.2,
  maxX: OUTER_MOLE_MAX_X + 2.0,
  minZ: HARBOR_MIN_Z + 1.0,
  maxZ: SOUTH_COAST_MAX_Z,
};

export const VEHICLE_BOUNDS: WorldBounds = {
  minX: -212.0,
  maxX: WATERLINE_X - 6.0,
  minZ: HARBOR_MIN_Z + 2.0,
  maxZ: SOUTH_HIGHWAY_MAX_Z,
};

const BLOCK_CENTER = (ROAD_WIDTH + BLOCK_SIZE) * 0.5; // 58

export const DEFAULT_BLOCKS: BlockConfig[] = [
  { col: 0, row: 0, centerX: -BLOCK_CENTER, centerZ: -BLOCK_CENTER, name: 'Sunset Plaza', reserved: false },
  { col: 1, row: 0, centerX: BLOCK_CENTER, centerZ: -BLOCK_CENTER, name: 'Hotel Palmera', reserved: false },
  { col: 0, row: 1, centerX: -BLOCK_CENTER, centerZ: BLOCK_CENTER, name: 'Coral Suites', reserved: false },
  { col: 1, row: 1, centerX: BLOCK_CENTER, centerZ: BLOCK_CENTER, name: 'Ocean Club', reserved: false },
  {
    col: 1,
    row: 2,
    centerX: CLUB_BLOCK_CENTER_X,
    centerZ: CLUB_BLOCK_CENTER_Z,
    name: 'Club Eclipse',
    reserved: true,
  },
];

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isInsideBlock(x: number, z: number, blocks: readonly BlockConfig[] = DEFAULT_BLOCKS): BlockConfig | null {
  const half = BLOCK_SIZE * 0.5;
  for (const b of blocks) {
    if (
      x >= b.centerX - half &&
      x <= b.centerX + half &&
      z >= b.centerZ - half &&
      z <= b.centerZ + half
    ) {
      return b;
    }
  }
  return null;
}

export function getBeachSandHeight(x: number, z: number): number {
  if (x <= BEACH_START_X) {
    return BOARDWALK_HEIGHT - 0.04;
  }
  const t = (x - BEACH_START_X) / (WATERLINE_X - BEACH_START_X);
  if (t <= 1.0) {
    // Pronounced coastal slope accelerating toward the waterline
    const slope = Math.pow(t, 1.42) * 0.65 + t * 0.35;
    const base = 0.16 + (WATER_Y - 0.16) * slope;
    const duneFade = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
    const dune = (Math.sin(z * 0.045) * 0.13 + Math.cos(z * 0.095 + x * 0.035) * 0.06) * duneFade;
    return base + dune;
  }
  // Steep nearshore seabed drop-off reaching ~9.5 m depth for open-water swimming
  const seaDist = x - WATERLINE_X;
  return WATER_Y - 9.5 * (1 - Math.exp(-seaDist * 0.058));
}

export function getTerrainHeight(x: number, z: number, blocks: readonly BlockConfig[] = DEFAULT_BLOCKS): number {
  if (z < HARBOR_MAX_Z) {
    if (x > HARBOR_QUAY_X) {
      return WATER_Y - 6.0;
    }
    if (z >= MARINA_MIN_Z && x >= BOARDWALK_MIN_X && x <= HARBOR_QUAY_X) {
      return BOARDWALK_HEIGHT;
    }
    return 0;
  }
  if (x > BEACH_START_X) {
    return getBeachSandHeight(x, z);
  }
  if (x >= BOARDWALK_MIN_X && x <= BOARDWALK_MAX_X && z >= CITY_MIN_Z && z <= SOUTH_EXT_MAX_Z) {
    return BOARDWALK_HEIGHT;
  }
  if (x < CITY_MIN_X && x >= -214 && Math.abs(z) <= 48) {
    return 0.22;
  }
  if (isInsideBlock(x, z, blocks) !== null) {
    return SIDEWALK_HEIGHT;
  }
  return 0;
}

export function getBaseZoneName(x: number, z: number): string {
  if (z < MARINA_MIN_Z) {
    return 'Vice Frachthafen';
  }
  if (z < HARBOR_MAX_Z) {
    return x >= BOARDWALK_MIN_X ? 'Palm Bay Marina' : 'Harbor Drive';
  }
  const onPierWalkway =
    x >= PIER_START_X - 1 &&
    x <= PIER_END_X + 1 &&
    Math.abs(z - PIER_Z) <= PIER_HALF_WIDTH + 1.5;
  const onPierPlatform =
    x >= PIER_END_X - PIER_PLATFORM_LENGTH - 1 &&
    x <= PIER_END_X + 1 &&
    Math.abs(z - PIER_Z) <= PIER_PLATFORM_HALF_WIDTH + 1.5;
  if (onPierWalkway || onPierPlatform) {
    return 'Palm Pier';
  }
  if (z > SOUTH_EXT_MAX_Z) {
    return x > 136 ? 'Südliche Felsküste' : 'Küstenstraße — Felsküste';
  }
  if (x > BEACH_START_X) {
    return 'Palm Beach';
  }
  if (x >= BOARDWALK_MIN_X) {
    return 'Strandpromenade';
  }
  if (x >= CITY_MAX_X - ROAD_WIDTH) {
    return 'Ocean Drive';
  }
  if (z > CITY_MAX_Z) {
    return 'Club-Viertel';
  }
  if (Math.abs(z) <= ROAD_WIDTH * 0.5) {
    return 'Sunset Boulevard';
  }
  return 'Art-Deco-Viertel';
}
