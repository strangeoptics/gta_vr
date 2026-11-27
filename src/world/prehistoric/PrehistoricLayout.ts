import type { WorldBounds } from '../../types';

export const PREHISTORIC_HALF_EXTENT = 176;

export const PREHISTORIC_PLAYER_BOUNDS: WorldBounds = {
  minX: -168,
  maxX: 168,
  minZ: -168,
  maxZ: 168,
};

export const PREHISTORIC_VEHICLE_BOUNDS: WorldBounds = {
  minX: -164,
  maxX: 164,
  minZ: -164,
  maxZ: 164,
};

// Central oasis watering hole ("Urzeit-Wasserloch")
export const WATERHOLE_X = 18.0;
export const WATERHOLE_Z = -12.0;
export const WATERHOLE_RADIUS_X = 24.0;
export const WATERHOLE_RADIUS_Z = 19.0;
export const DINO_WATER_Y = -0.58;

// Smooth open steppe landing & 88-MPH acceleration corridor (West-Southwest facing NNE)
export const CRETACEOUS_LANDING_SPAWN = {
  x: -58.0,
  z: 96.0,
  yaw: Math.PI - 0.24, // Rolling North-Northeast with vista of Watering Hole & Jungle
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Normalized elliptical distance from the center of the prehistoric watering hole.
 * `0` = center of pond, `1.0` = shoreline (`y ≈ DINO_WATER_Y`), `> 1.35` = dry steppe/jungle.
 */
export function getWaterholeNormDist(x: number, z: number): number {
  const dx = (x - WATERHOLE_X) / WATERHOLE_RADIUS_X;
  const dz = (z - WATERHOLE_Z) / WATERHOLE_RADIUS_Z;
  return Math.hypot(dx, dz);
}

/**
 * Returns `1` along the flat steppe landing & 88-MPH acceleration strip (`x ≈ -58, z ∈ [-115, 130]`),
 * smoothly fading to `0` outside so trees/boulders and steep bumps stay clear of the runway.
 */
export function getSteppeRunwayFactor(x: number, z: number): number {
  // Slight diagonal alignment matching CRETACEOUS_LANDING_SPAWN heading
  const centerLineX = -50.0 - (z - 20.0) * 0.12;
  const lateralDist = Math.abs(x - centerLineX);
  const lateralMask = 1.0 - smoothstep(14.0, 28.0, lateralDist);
  const zMask = (1.0 - smoothstep(122.0, 145.0, z)) * (1.0 - smoothstep(105.0, 132.0, -z));
  return lateralMask * zMask;
}

/**
 * Continuous biome blend weight in `[0, 1]`:
 * - `0.0` = Open golden prehistoric steppe / savanna (West & South)
 * - `0.25 .. 0.55` = Fern, cycad & araucaria transition belt
 * - `0.60 .. 1.0` = Dense primeval jungle (East & North)
 */
export function getJungleWeight(x: number, z: number): number {
  const waveZ = Math.sin(z * 0.031 + 0.7) * 14.0 + Math.cos(z * 0.073) * 5.5;
  const waveX = Math.cos(x * 0.029 - 0.4) * 14.0 + Math.sin(x * 0.067) * 5.5;

  // Steppe transitions organically eastward (x > 38) and northward (z < -72) into dense jungle
  const eastJungle = smoothstep(38.0, 96.0, x + waveZ);
  const northJungle = smoothstep(72.0, 128.0, -z + waveX);
  const neCornerBoost = smoothstep(22.0, 88.0, (x - z) * 0.52);

  let weight = Math.max(eastJungle, northJungle, neCornerBoost * 0.85);

  // Keep immediate watering hole basin & shore open oasis mud/ferns
  const whDist = getWaterholeNormDist(x, z);
  const oasisClear = smoothstep(1.08, 1.65, whDist);
  weight *= oasisClear;

  // Keep the steppe runway completely open
  const runwayClear = 1.0 - getSteppeRunwayFactor(x, z);
  weight *= runwayClear;

  return Math.max(0, Math.min(1, weight));
}

/**
 * Deterministic heightfield for the Cretaceous basin (`1 unit = 1 m`):
 * - Silky-smooth steppe plains & runway for 88-MPH driving
 * - Sunken oasis watering hole dipping below `DINO_WATER_Y`
 * - Gently rising primeval jungle floor & natural outer rim hills
 */
export function getPrehistoricGroundHeight(x: number, z: number): number {
  const runway = getSteppeRunwayFactor(x, z);
  const jungle = getJungleWeight(x, z);

  // Broad, car-friendly savanna undulations
  const macroRoll =
    Math.sin(x * 0.019 + 0.35) * Math.cos(z * 0.021 - 0.25) * 0.62 +
    Math.sin((x * 0.7 - z * 0.6) * 0.034) * 0.24;
  const dampedRoll = macroRoll * (1.0 - runway * 0.78);

  // Jungle floor rises slightly toward the lush canopy interior
  const jungleRise = jungle * 1.25 + jungle * jungle * 0.65;

  // Natural basin rim along the outer border so edges feel organic
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rimRise = smoothstep(154.0, 186.0, edgeDist) * 4.2;

  let h = 0.12 + dampedRoll + jungleRise + rimRise;

  // Smoothly carve the central watering hole depression
  const whDist = getWaterholeNormDist(x, z);
  if (whDist < 1.48) {
    const bowlBlend = 1.0 - smoothstep(0.0, 1.48, whDist);
    // At whDist = 0 -> -1.48 m; at whDist = 1.0 -> ~ -0.58 m (shoreline)
    const shoreShape = smoothstep(0.0, 1.48, whDist);
    const targetBowlY = -1.48 + shoreShape * 1.68;
    h = h * (1.0 - bowlBlend) + targetBowlY * bowlBlend;
  }

  return h;
}

export function getPrehistoricZoneName(x: number, z: number): string {
  const whDist = getWaterholeNormDist(x, z);
  if (whDist <= 1.42) {
    return 'Urzeit-Wasserloch · 66 Mio. v. Chr.';
  }
  const jungle = getJungleWeight(x, z);
  if (jungle >= 0.52) {
    return 'Dichter Urwald · 66 Mio. v. Chr.';
  }
  if (jungle >= 0.2) {
    return 'Urwaldrand · 66 Mio. v. Chr.';
  }
  return 'Urzeit-Steppe · 66 Mio. v. Chr.';
}
