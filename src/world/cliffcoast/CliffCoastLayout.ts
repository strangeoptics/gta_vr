import type { CameraZoneVolume, WorldZoneVolume } from '../../types';
import { ROAD_WIDTH, SOUTH_EXT_MAX_Z, WATER_Y } from '../CityLayout';

// ============================================================================
// SOUTHERN ROCKY COAST & CLIFFSIDE LUXURY VILLA — Single Source of Truth
// Starts seamlessly at SOUTH_EXT_MAX_Z (242); Villa ~300 m south of Club Eclipse
// ============================================================================

export const COAST_START_Z = SOUTH_EXT_MAX_Z; // 242 (flush with Ocean Drive & Club South Road)
export const COAST_BEACH_END_Z = 308;         // Sandy cove tapers into rocky cliff coast
export const COAST_HIGHWAY_END_Z = 588;       // Cape turnaround overlook
export const COAST_TERRAIN_MAX_Z = 626;       // Southern rocky headland tip
export const COAST_CLIFF_MIN_X = 46;          // Western mountain ridge crest
export const COAST_LOD_NEAR_Z = 115;          // Full detail active south of z = 115

export const VILLA_ROAD_Y = 8.20;             // Cliff highway elevation at the Villa (~9.65m above sea)
export const VILLA_RENT_PRICE = 5000;         // 3rd Safehouse rental price ($5,000)
export const VILLA_SAFE_CASH_ID = 'cliff-villa-wall-safe';
export const VILLA_SAFE_CASH_AMOUNT = 750;

// Forecourt & 4 Private Parking Bays (West of Villa, flush with Coastal Highway)
export const VILLA_FORECOURT_MIN_X = 113.0;
export const VILLA_FORECOURT_MAX_X = 128.5;
export const VILLA_FORECOURT_MIN_Z = 488.0;
export const VILLA_FORECOURT_MAX_Z = 548.0;
export const VILLA_FORECOURT_Y = 8.22;        // +2cm smooth apron above highway 8.20m

export interface VillaParkingBaySpec {
  readonly index: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly isVipHomeSpot: boolean;
}

export const VILLA_PARKING_BAYS: readonly VillaParkingBaySpec[] = [
  { index: 0, x: 122.2, z: 494.5, yaw: -Math.PI * 0.5, isVipHomeSpot: true },
  { index: 1, x: 122.2, z: 499.8, yaw: -Math.PI * 0.5, isVipHomeSpot: false },
  { index: 2, x: 122.2, z: 505.1, yaw: -Math.PI * 0.5, isVipHomeSpot: false },
  { index: 3, x: 122.2, z: 510.4, yaw: -Math.PI * 0.5, isVipHomeSpot: false },
];

export const VILLA_SAVE_PARKING_BOUNDS = {
  minX: 114.2,
  maxX: 127.8,
  minZ: 490.0,
  maxZ: 545.0,
} as const;

// Main 2-Story Villa Building Footprint (21 m E-W × 28 m N-S)
export const VILLA_MIN_X = 128.5;
export const VILLA_MAX_X = 149.5;
export const VILLA_MIN_Z = 492.0;
export const VILLA_MAX_Z = 520.0;
export const VILLA_WALL_T = 0.50;

// Elevations (strict >= 0.08m slab separation -> zero coplanar Z-fighting!)
export const VILLA_GF_Y = 8.38;               // Ground floor (+0.16m step from forecourt)
export const VILLA_GF_CEIL_Y = 12.68;         // 4.30m clear ground-floor ceiling
export const VILLA_UF_Y = 13.00;              // Upper floor Master Suite (21 steps × 0.22m)
export const VILLA_UF_CEIL_Y = 17.10;         // 4.10m clear upper-floor ceiling
export const VILLA_ROOF_TOP_Y = 17.64;

// Key Doorways & Gates
export const VILLA_FRONT_DOOR_Z = 516.2;      // Grand walnut pivot entrance on West wall (x = 128.5)
export const VILLA_SIDE_GATE_Z = 523.6;       // Side glass gate from forecourt to Lanai/Pool (x = 128.5)

// Covered Lanai, Teak Sun Deck & Swimmable Infinity Pool (South/East Cliff Cantilever)
export const VILLA_LANAI_MIN_Z = VILLA_MAX_Z; // 520.0
export const VILLA_LANAI_MAX_Z = 527.5;
export const VILLA_LANAI_MAX_X = 152.2;
export const VILLA_LANAI_Y = 8.36;

export const VILLA_DECK_MIN_X = 127.0;
export const VILLA_DECK_MAX_X = 140.0;
export const VILLA_DECK_MIN_Z = 527.5;
export const VILLA_DECK_MAX_Z = 551.5;
export const VILLA_DECK_Y = 8.38;

// Infinity Pool Basin & Raised Jacuzzi
export const VILLA_POOL_MIN_X = 140.0;
export const VILLA_POOL_MAX_X = 152.6;
export const VILLA_POOL_MIN_Z = 527.5;
export const VILLA_POOL_MAX_Z = 550.2;
export const VILLA_POOL_WATER_Y = 8.24;
export const VILLA_POOL_FLOOR_Y = 6.72;       // 1.52m water depth -> triggers swimming naturally!

export const VILLA_JACUZZI_MIN_X = 145.6;
export const VILLA_JACUZZI_MAX_X = 150.2;
export const VILLA_JACUZZI_MIN_Z = 528.2;
export const VILLA_JACUZZI_MAX_Z = 532.8;

// Private Ocean Boat Pier & Moored 32m Luxury Yacht ("MY Cliffside Horizon")
export const VILLA_PIER_DECK_Y = WATER_Y + 0.52; // -0.93m (0.52m above ocean surface)
export const VILLA_PIER_HEAD_MIN_X = 168.4;
export const VILLA_PIER_HEAD_MAX_X = 176.0;
export const VILLA_PIER_HEAD_MIN_Z = 552.0;
export const VILLA_PIER_HEAD_MAX_Z = 558.4;
export const VILLA_PIER_FINGER_MIN_X = 171.8;
export const VILLA_PIER_FINGER_MAX_X = 176.0;
export const VILLA_PIER_FINGER_MIN_Z = 524.0;
export const VILLA_PIER_FINGER_MAX_Z = 552.0;

export const VILLA_YACHT_CENTER_X = 180.0;
export const VILLA_YACHT_CENTER_Z = 538.0;
export const VILLA_YACHT_LENGTH = 26.5;
export const VILLA_YACHT_BEAM = 6.4;
export const VILLA_YACHT_MAIN_DECK_Y = WATER_Y + 1.48;  // +0.03m
export const VILLA_YACHT_FLYBRIDGE_Y = WATER_Y + 3.82;  // +2.37m

// Cape Overlook Turnaround Loop south of Villa (continuous teardrop cul-de-sac z = 548..588)
export const CAPE_OVERLOOK_NECK_Z = 548.0;
export const CAPE_OVERLOOK_CENTER_X = 111.0;
export const CAPE_OVERLOOK_CENTER_Z = 571.0;
export const CAPE_OVERLOOK_TIP_Z = 588.0;
export const CAPE_OVERLOOK_RADIUS = 16.0;

function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

/**
 * Smooth S-curve centerline X of the southern Coastal Highway (`z >= 242`).
 * Starts tangent-continuous with Ocean Drive (`x = 116`) at `z = 242`.
 */
export function getCoastalRoadCenterX(z: number): number {
  if (z <= COAST_START_Z) return 116.0;
  if (z <= 355.0) {
    const t = (z - COAST_START_Z) / (355.0 - COAST_START_Z);
    return 116.0 + 5.0 * 0.5 * (1 - Math.cos(Math.PI * t));
  }
  if (z <= 486.0) {
    const t = (z - 355.0) / (486.0 - 355.0);
    return 121.0 + (105.5 - 121.0) * 0.5 * (1 - Math.cos(Math.PI * t));
  }
  if (z <= CAPE_OVERLOOK_NECK_Z) {
    return 105.5;
  }
  if (z <= CAPE_OVERLOOK_CENTER_Z) {
    const tEnd = smoothstep01(
      (z - CAPE_OVERLOOK_NECK_Z) / (CAPE_OVERLOOK_CENTER_Z - CAPE_OVERLOOK_NECK_Z)
    );
    return 105.5 + (CAPE_OVERLOOK_CENTER_X - 105.5) * tEnd;
  }
  return CAPE_OVERLOOK_CENTER_X;
}

/**
 * Half-width of the southern Coastal Highway & Cape Overlook Turnaround (`z ∈ [242, 588]`):
 * - Tapers from `10.0m` (Ocean Drive) at `z = 242` to `7.5m` by `z = 290`
 * - Widens smoothly from `7.5m` (`z = 548`) into a `32m`-wide (`hw = 16m`) turnaround plaza (`z = 571`)
 * - Closes in a smooth semi-circular overlook cap (`z = 571..588`)
 */
export function getCoastalRoadHalfWidth(z: number): number {
  if (z <= COAST_START_Z) return ROAD_WIDTH * 0.5;
  if (z <= CAPE_OVERLOOK_NECK_Z) {
    const t = smoothstep01((z - COAST_START_Z) / 48.0);
    return ROAD_WIDTH * 0.5 - 2.5 * t;
  }
  if (z <= CAPE_OVERLOOK_CENTER_Z) {
    const u = smoothstep01(
      (z - CAPE_OVERLOOK_NECK_Z) / (CAPE_OVERLOOK_CENTER_Z - CAPE_OVERLOOK_NECK_Z)
    );
    return 7.5 + (CAPE_OVERLOOK_RADIUS - 7.5) * u;
  }
  if (z <= CAPE_OVERLOOK_TIP_Z) {
    const v = (z - CAPE_OVERLOOK_CENTER_Z) / (CAPE_OVERLOOK_TIP_Z - CAPE_OVERLOOK_CENTER_Z);
    return Math.max(0.35, CAPE_OVERLOOK_RADIUS * Math.sqrt(Math.max(0, 1 - v * v)));
  }
  return 0;
}

/**
 * Smooth elevation profile of the southern Coastal Highway (`0.0m -> 8.20m`).
 */
export function getCoastalRoadElevation(z: number): number {
  if (z <= 248.0) return 0.0;
  if (z >= 484.0) return VILLA_ROAD_Y;
  const t = smoothstep01((z - 248.0) / (484.0 - 248.0));
  return VILLA_ROAD_Y * t;
}

/**
 * Seaward waterline X coordinate for ocean waves, shore foam, and marine vessel collisions
 * along the southern cove (`z = 242..308`) and rocky cliff headland (`z > 308`).
 */
export function getSouthernCoastWaterlineX(z: number): number {
  if (z <= COAST_START_Z) return 198.0;
  if (z <= COAST_BEACH_END_Z) {
    const t = smoothstep01((z - COAST_START_Z) / (COAST_BEACH_END_Z - COAST_START_Z));
    return 198.0 + (160.0 - 198.0) * t;
  }
  // Rugged rocky cliff base undulating around x ≈ 158..167 (wrapping around Villa cliff at z = 490..554)
  const villaBump =
    z >= 482 && z <= 562
      ? 6.5 * Math.sin(((z - 482) / 80) * Math.PI)
      : 0;
  return 159.0 + Math.sin(z * 0.055) * 3.8 + Math.cos(z * 0.11) * 1.8 + villaBump;
}

/**
 * Deterministic procedural heightfield for the southern rocky coast, highway,
 * Villa forecourt, swimmable Infinity Pool basin, and Cape Overlook (`z > 242`).
 */
export function getCliffCoastGroundHeight(x: number, z: number): number {
  // 0. Submerged walk-out teak water steps at South edge of Villa Boat Pier (enables effortless swim-to-pier exit!)
  if (x >= 169.6 && x <= 172.6 && z >= VILLA_PIER_HEAD_MAX_Z - 0.1 && z <= VILLA_PIER_HEAD_MAX_Z + 3.4) {
    const t = smoothstep01((z - VILLA_PIER_HEAD_MAX_Z) / 3.2);
    return VILLA_PIER_DECK_Y - t * (VILLA_PIER_DECK_Y - (WATER_Y - 1.25));
  }

  // 1. Inside Villa Infinity Pool basin (enables natural player swimming at y = 8.24m!)
  if (
    x >= VILLA_POOL_MIN_X + 0.35 &&
    x <= VILLA_POOL_MAX_X - 0.35 &&
    z >= VILLA_POOL_MIN_Z + 0.35 &&
    z <= VILLA_POOL_MAX_Z - 0.35
  ) {
    // Jacuzzi raised bench area in NE corner
    if (
      x >= VILLA_JACUZZI_MIN_X &&
      x <= VILLA_JACUZZI_MAX_X &&
      z >= VILLA_JACUZZI_MIN_Z &&
      z <= VILLA_JACUZZI_MAX_Z
    ) {
      return VILLA_POOL_WATER_Y - 0.68;
    }
    // Shallow walk-in steps at NW corner (z = 527.8..531.4, x = 140.3..143.2)
    if (x <= 143.2 && z <= 531.4) {
      const stepT = smoothstep01((z - 527.8) / 3.6);
      return VILLA_DECK_Y - 0.18 - stepT * (VILLA_DECK_Y - 0.18 - VILLA_POOL_FLOOR_Y);
    }
    return VILLA_POOL_FLOOR_Y;
  }

  // 2. Villa Main Building, Lanai & Teak Sun Deck structural platform
  if (
    x >= VILLA_MIN_X &&
    x <= VILLA_LANAI_MAX_X &&
    z >= VILLA_MIN_Z &&
    z <= VILLA_LANAI_MAX_Z
  ) {
    return x <= VILLA_MAX_X && z <= VILLA_MAX_Z ? VILLA_GF_Y : VILLA_LANAI_Y;
  }
  if (
    x >= VILLA_DECK_MIN_X &&
    x <= VILLA_POOL_MAX_X + 0.5 &&
    z >= VILLA_DECK_MIN_Z &&
    z <= VILLA_DECK_MAX_Z
  ) {
    return VILLA_DECK_Y;
  }

  // 3. Villa Private Slate Forecourt & Parking Apron
  if (
    x >= VILLA_FORECOURT_MIN_X &&
    x <= VILLA_FORECOURT_MAX_X &&
    z >= VILLA_FORECOURT_MIN_Z &&
    z <= VILLA_FORECOURT_MAX_Z
  ) {
    const blendIn = smoothstep01((x - VILLA_FORECOURT_MIN_X) / 1.4);
    return VILLA_ROAD_Y + (VILLA_FORECOURT_Y - VILLA_ROAD_Y) * blendIn;
  }

  // 4. Coastal Highway Roadbed & Continuous Cape Overlook Turnaround (z = 242..588)
  const roadCx = getCoastalRoadCenterX(z);
  const roadHw = getCoastalRoadHalfWidth(z);
  const roadY = getCoastalRoadElevation(z);
  if (z <= CAPE_OVERLOOK_TIP_Z + 0.6 && Math.abs(x - roadCx) <= roadHw + 1.0) {
    return roadY;
  }
  // Bridge terrace pocket between Villa Forecourt/Deck (z = 548..552) and flaring Overlook
  if (z >= VILLA_FORECOURT_MAX_Z && z <= VILLA_DECK_MAX_Z + 0.8 && x >= roadCx && x <= 127.5) {
    return VILLA_ROAD_Y;
  }

  // 5. Southern Promenade Bastion (z = 242..252, x = 126..142)
  if (z <= 252.0 && x >= 126.0 && x <= 142.0) {
    return 0.22;
  }

  // 7. Tapering Sandy Cove (z = 242..308, east of seawall/promenade)
  const waterlineX = getSouthernCoastWaterlineX(z);
  if (z <= COAST_BEACH_END_Z && x > roadCx + roadHw + 1.2) {
    const beachStart = z <= 252.0 ? 142.0 : roadCx + roadHw + 2.5;
    if (x <= beachStart) {
      return Math.max(0.18, roadY * 0.6);
    }
    const t = (x - beachStart) / Math.max(8.0, waterlineX - beachStart);
    if (t <= 1.0) {
      const coveBlend = 1 - smoothstep01((z - 285.0) / 23.0);
      const slope = Math.pow(t, 1.35);
      const sandY = 0.22 + (WATER_Y - 0.22) * slope;
      const rockLedge = (1 - coveBlend) * (1 - t) * (roadY * 0.75);
      return sandY + rockLedge;
    }
    const seaDist = x - waterlineX;
    return WATER_Y - 9.5 * (1 - Math.exp(-seaDist * 0.06));
  }

  // 8. West Inland Rocky Mountain Cliffs (x < road west edge)
  const clampedRoadZ = Math.min(z, CAPE_OVERLOOK_TIP_Z);
  const westEdge =
    z <= CAPE_OVERLOOK_TIP_Z
      ? getCoastalRoadCenterX(clampedRoadZ) - getCoastalRoadHalfWidth(clampedRoadZ) - 0.8
      : CAPE_OVERLOOK_CENTER_X;
  if (x < westEdge) {
    const intoHill = westEdge - x;
    const southGrow = smoothstep01((z - COAST_START_Z) / 52.0);
    const strata =
      Math.sin(z * 0.07 + x * 0.05) * 1.65 +
      Math.cos(z * 0.14 - x * 0.09) * 0.85;
    const capeTaper = z > CAPE_OVERLOOK_TIP_Z ? Math.max(0.2, 1 - (z - CAPE_OVERLOOK_TIP_Z) / 42.0) : 1.0;
    const hillRise = Math.min(34.0, Math.pow(intoHill, 1.08) * 0.72) * southGrow * capeTaper;
    return roadY * capeTaper + (hillRise + Math.max(0, strata) * southGrow * capeTaper);
  }

  // 9. East Seaward Rocky Cliff Drop-off & Ocean Seabed
  const eastShoulderX =
    z >= VILLA_FORECOURT_MIN_Z && z <= VILLA_DECK_MAX_Z
      ? VILLA_POOL_MAX_X
      : z <= CAPE_OVERLOOK_TIP_Z
        ? roadCx + roadHw + 0.8
        : CAPE_OVERLOOK_CENTER_X;

  if (x <= waterlineX) {
    const span = Math.max(4.0, waterlineX - eastShoulderX);
    const t = smoothstep01((x - eastShoulderX) / span);
    const crag = (Math.sin(z * 0.13 + x * 0.19) * 0.65 + Math.cos(z * 0.27) * 0.35) * Math.sin(t * Math.PI);
    return roadY * (1 - t) + WATER_Y * t + crag;
  }

  const seaDist = x - waterlineX;
  return WATER_Y - 9.5 * (1 - Math.exp(-seaDist * 0.062));
}

/**
 * Returns local swimmable water surface Y (`VILLA_POOL_WATER_Y` inside the Cliffside Villa
 * Infinity Pool, or `WATER_Y` for the open ocean).
 */
export function getCliffCoastWaterSurfaceY(x: number, z: number): number {
  if (
    x >= VILLA_POOL_MIN_X &&
    x <= VILLA_POOL_MAX_X &&
    z >= VILLA_POOL_MIN_Z &&
    z <= VILLA_POOL_MAX_Z
  ) {
    return VILLA_POOL_WATER_Y;
  }
  return WATER_Y;
}

export function isInsideVillaSafeInterior(x: number, y: number, z: number): boolean {
  return (
    x >= VILLA_MIN_X &&
    x <= VILLA_MAX_X &&
    z >= VILLA_MIN_Z &&
    z <= VILLA_MAX_Z &&
    y >= VILLA_GF_Y - 0.4 &&
    y <= VILLA_UF_CEIL_Y + 0.5
  );
}

export function createCliffVillaCameraZones(): CameraZoneVolume[] {
  return [
    // Ground floor open living room, kitchen, foyer & weapon vault
    {
      id: 'cliff-villa-ground',
      minX: VILLA_MIN_X,
      maxX: VILLA_MAX_X,
      minZ: VILLA_MIN_Z,
      maxZ: VILLA_MAX_Z,
      maxPlayerY: VILLA_UF_Y - 0.55,
      distance: 3.25,
      height: 1.66,
      maxCamY: VILLA_GF_CEIL_Y - 0.36,
      yLift: 0.22,
      blendSpeed: 7.5,
      minClipDist: 0.72,
      clipPad: 0.24,
    },
    // Upper floor Master Suite, Walk-in Closet & Spa Bath
    {
      id: 'cliff-villa-upper',
      minX: VILLA_MIN_X,
      maxX: VILLA_MAX_X,
      minZ: VILLA_MIN_Z,
      maxZ: VILLA_MAX_Z,
      maxPlayerY: VILLA_UF_CEIL_Y + 0.3,
      distance: 3.2,
      height: 1.62,
      maxCamY: VILLA_UF_CEIL_Y - 0.36,
      yLift: 0.22,
      blendSpeed: 7.5,
      minClipDist: 0.72,
      clipPad: 0.24,
    },
  ];
}

export function createCliffVillaZoneVolume(): WorldZoneVolume {
  return {
    minX: 96.0,
    maxX: 192.0,
    minZ: VILLA_FORECOURT_MIN_Z - 4.0,
    maxZ: VILLA_PIER_HEAD_MAX_Z + 6.0,
    priority: 26,
    resolveName(x: number, y: number, z: number): string {
      if (isInsideVillaSafeInterior(x, y, z)) {
        if (y >= VILLA_UF_Y - 0.45) {
          if (x <= 138.0 && z <= 501.8) return 'Cliffside Villa — Ankleide & Spiegel';
          if (x > 138.0 && z <= 502.0) return 'Cliffside Villa — Marmor-Spa-Bad';
          return 'Cliffside Villa — Master Suite';
        }
        if (x <= 136.8 && z <= 502.2) return 'Cliffside Villa — Büro & Waffenkammer';
        if (z <= 504.8) return 'Cliffside Villa — Designer-Küche & Bar';
        return 'Cliffside Villa — Wohnlounge';
      }
      if (
        x >= VILLA_YACHT_CENTER_X - VILLA_YACHT_BEAM * 0.65 &&
        x <= VILLA_YACHT_CENTER_X + VILLA_YACHT_BEAM * 0.65 &&
        z >= VILLA_YACHT_CENTER_Z - VILLA_YACHT_LENGTH * 0.55 &&
        z <= VILLA_YACHT_CENTER_Z + VILLA_YACHT_LENGTH * 0.55 &&
        y >= WATER_Y - 0.2
      ) {
        return 'MY Cliffside Horizon — Privat-Yacht';
      }
      if (
        x >= VILLA_PIER_HEAD_MIN_X - 1.0 &&
        x <= VILLA_PIER_HEAD_MAX_X + 1.5 &&
        z >= VILLA_PIER_FINGER_MIN_Z - 1.0 &&
        z <= VILLA_PIER_HEAD_MAX_Z + 1.5 &&
        y <= 1.2
      ) {
        return 'Cliffside Villa — Privater Bootssteg';
      }
      if (
        y >= VILLA_UF_Y - 0.45 &&
        x >= VILLA_MIN_X &&
        x <= VILLA_LANAI_MAX_X + 1.0 &&
        z >= VILLA_MIN_Z &&
        z <= VILLA_LANAI_MAX_Z
      ) {
        return 'Cliffside Villa — Panoramabalkon';
      }
      if (
        x >= VILLA_POOL_MIN_X &&
        x <= VILLA_POOL_MAX_X &&
        z >= VILLA_POOL_MIN_Z &&
        z <= VILLA_POOL_MAX_Z
      ) {
        return 'Cliffside Villa — Infinity-Pool';
      }
      if (x >= VILLA_DECK_MIN_X && z >= VILLA_LANAI_MIN_Z && z <= VILLA_DECK_MAX_Z) {
        return 'Cliffside Villa — Sonnendeck';
      }
      if (x >= VILLA_FORECOURT_MIN_X && x <= VILLA_FORECOURT_MAX_X) {
        return 'Cliffside Villa — Vorplatz & Parkplätze';
      }
      return 'Küstenstraße — Felsküste';
    },
  };
}
