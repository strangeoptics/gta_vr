import type { CameraZoneVolume, WorldZoneVolume } from '../../types';
import { CLUB_BLOCK_CENTER_X, CLUB_BLOCK_CENTER_Z, SIDEWALK_HEIGHT } from '../CityLayout';

// ============================================================================
// CLUB ECLIPSE — Single Source of Truth for Coordinates, Elevations & Zones
// Block (col: 1, row: 2): center (58, 174), sidewalk x ∈ [10, 106], z ∈ [126, 222]
// ============================================================================

export const CLUB_BLOCK_MIN_X = CLUB_BLOCK_CENTER_X - 48; // 10
export const CLUB_BLOCK_MAX_X = CLUB_BLOCK_CENTER_X + 48; // 106
export const CLUB_BLOCK_MIN_Z = CLUB_BLOCK_CENTER_Z - 48; // 126
export const CLUB_BLOCK_MAX_Z = CLUB_BLOCK_CENTER_Z + 48; // 222

// Exterior building envelope (52m E-W × 58m N-S, front facing Ocean Drive +X)
export const CLUB_MIN_X = 40.0;
export const CLUB_MAX_X = 92.0;
export const CLUB_MIN_Z = 146.0;
export const CLUB_MAX_Z = 204.0;
export const CLUB_CENTER_X = (CLUB_MIN_X + CLUB_MAX_X) * 0.5; // 66
export const CLUB_CENTER_Z = (CLUB_MIN_Z + CLUB_MAX_Z) * 0.5; // 175

// Interior inner wall bounds (wall thickness 0.7m)
export const CLUB_WALL_T = 0.7;
export const CLUB_IN_MIN_X = CLUB_MIN_X + CLUB_WALL_T; // 40.7
export const CLUB_IN_MAX_X = CLUB_MAX_X - CLUB_WALL_T; // 91.3
export const CLUB_IN_MIN_Z = CLUB_MIN_Z + CLUB_WALL_T; // 146.7
export const CLUB_IN_MAX_Z = CLUB_MAX_Z - CLUB_WALL_T; // 203.3

// Elevations (strict >= 0.08m slab separation, <= 0.24m stair rises)
export const CLUB_SIDEWALK_Y = SIDEWALK_HEIGHT; // 0.18
export const CLUB_FLOOR_Y = 0.24;               // 6cm clean step-up from sidewalk
export const CLUB_STAGE_Y = 1.24;               // 1.0m raised DJ stage
export const CLUB_MEZZ_Y = 4.64;                // 4.40m above ground floor (22 steps × 0.20m)
export const CLUB_MEZZ_SLAB_T = 0.24;           // underside at 4.40 -> 4.16m ground headroom
export const CLUB_CEIL_Y = 9.44;                // 4.80m mezzanine headroom, 9.20m main atrium
export const CLUB_ROOF_Y = 10.6;
export const CLUB_PARAPET_Y = 11.4;

// Key interior sub-regions
export const VESTIBULE_MIN_X = 84.0;
export const VESTIBULE_MAX_X = CLUB_IN_MAX_X; // 91.3
export const VESTIBULE_MIN_Z = 169.0;
export const VESTIBULE_MAX_Z = 181.0;

export const MAIN_FLOOR_MIN_X = 52.0;
export const MAIN_FLOOR_MAX_X = 84.0;
export const MAIN_FLOOR_MIN_Z = 158.0;
export const MAIN_FLOOR_MAX_Z = 192.0;

export const MEZZ_NORTH_MAX_Z = 158.0;
export const MEZZ_SOUTH_MIN_Z = 192.0;
export const MEZZ_EAST_MIN_X = 77.0;
export const MEZZ_STAIR_TOP_X = 59.0;
export const MEZZ_STAIR_BOT_X = 50.2; // 8.8m horizontal run -> 22 steps × 0.40m tread

export const VIP_MIN_X = MEZZ_EAST_MIN_X; // 77.0
export const VIP_MAX_X = CLUB_IN_MAX_X;   // 91.3
export const VIP_MIN_Z = 160.0;
export const VIP_MAX_Z = 190.0;

export const RESTROOM_MIN_X = 76.0;
export const RESTROOM_MAX_X = CLUB_IN_MAX_X;
export const RESTROOM_MIN_Z = CLUB_IN_MIN_Z;
export const RESTROOM_MAX_Z = 162.0;

// Backstage & Manager's Office (NW corner: ground stairwell + mezzanine office)
export const OFFICE_MIN_X = CLUB_IN_MIN_X; // 40.7
export const OFFICE_MAX_X = 56.5;
export const OFFICE_MIN_Z = CLUB_IN_MIN_Z; // 146.7
export const OFFICE_MAX_Z = 158.0;

export const BACK_DOOR_X = 45.0;
export const BACK_DOOR_Z = CLUB_MIN_Z; // 146.0 (North side alley facing Skid Row)

// Key interaction anchor positions
export const CLUB_ENTRANCE_X = CLUB_MAX_X + 2.0; // 94.0
export const CLUB_ENTRANCE_Z = CLUB_CENTER_Z;    // 175.0
export const CLUB_BAR_SERVE_X = 69.5;
export const CLUB_BAR_SERVE_Z = 195.8;
export const CLUB_VIP_BOUNCER_X = 82.5;
export const CLUB_VIP_BOUNCER_Z = 159.4;
export const CLUB_SAFE_X = 42.0;
export const CLUB_SAFE_Y = CLUB_MEZZ_Y + 1.35;
export const CLUB_SAFE_Z = 151.0;

export type ClubAudioZone = 'outside' | 'muffled' | 'main';
export type ClubStyleId = 'synthwave' | 'techno' | 'disco';

export interface ClubStyleDef {
  readonly id: ClubStyleId;
  readonly label: string;
  readonly bpm: number;
  readonly primaryHex: number;
  readonly secondaryHex: number;
  readonly accentHex: number;
  readonly primaryCss: string;
  readonly secondaryCss: string;
}

export const CLUB_STYLE_ORDER: readonly ClubStyleId[] = ['synthwave', 'techno', 'disco'];

export const CLUB_STYLES: Readonly<Record<ClubStyleId, ClubStyleDef>> = {
  synthwave: {
    id: 'synthwave',
    label: 'Miami Synthwave',
    bpm: 126,
    primaryHex: 0x2cf6ff,
    secondaryHex: 0xff2ea6,
    accentHex: 0x9d4edd,
    primaryCss: '#2cf6ff',
    secondaryCss: '#ff2ea6',
  },
  techno: {
    id: 'techno',
    label: 'Acid Techno',
    bpm: 136,
    primaryHex: 0xff2442,
    secondaryHex: 0xff9f1c,
    accentHex: 0xff5c33,
    primaryCss: '#ff2442',
    secondaryCss: '#ff9f1c',
  },
  disco: {
    id: 'disco',
    label: '80s Disco',
    bpm: 118,
    primaryHex: 0xffd166,
    secondaryHex: 0xb5179e,
    accentHex: 0xff70a6,
    primaryCss: '#ffd166',
    secondaryCss: '#b5179e',
  },
};

export interface ClubAudioHint {
  zone: ClubAudioZone;
  /** 0..1 proximity weight outside (0 = >48m away, 1 = right at entrance/walls) */
  exteriorWeight: number;
  /** 0..1 subwoofer proximity boost on main floor */
  subBoost: number;
  style: ClubStyleId;
}

/**
 * Classifies player position into club audio occlusion zones with zero allocations.
 */
export function evaluateClubAudioHint(
  px: number,
  py: number,
  pz: number,
  out: ClubAudioHint
): ClubAudioHint {
  const insideBuilding =
    px >= CLUB_MIN_X &&
    px <= CLUB_MAX_X &&
    pz >= CLUB_MIN_Z &&
    pz <= CLUB_MAX_Z &&
    py >= CLUB_FLOOR_Y - 0.5 &&
    py <= CLUB_CEIL_Y + 0.5;

  if (insideBuilding) {
    const inVestibule =
      px >= VESTIBULE_MIN_X &&
      pz >= VESTIBULE_MIN_Z &&
      pz <= VESTIBULE_MAX_Z &&
      py < CLUB_MEZZ_Y - 0.4;
    const inRestroom =
      px >= RESTROOM_MIN_X &&
      pz <= RESTROOM_MAX_Z &&
      py < CLUB_MEZZ_Y - 0.4;
    const inOffice =
      px <= OFFICE_MAX_X &&
      pz <= OFFICE_MAX_Z &&
      py >= CLUB_MEZZ_Y - 0.6;
    const inBackStairs =
      px <= 50.0 &&
      pz <= 159.0 &&
      py < CLUB_MEZZ_Y - 0.6;

    if (inVestibule || inRestroom || inOffice || inBackStairs) {
      out.zone = 'muffled';
      out.exteriorWeight = 1;
      out.subBoost = 0;
      return out;
    }

    out.zone = 'main';
    out.exteriorWeight = 1;
    const djDist = Math.hypot(px - 50.0, pz - CLUB_CENTER_Z);
    out.subBoost = Math.max(0, Math.min(1, 1 - djDist / 26));
    return out;
  }

  // Distance to exterior club AABB
  const dx = px < CLUB_MIN_X ? CLUB_MIN_X - px : px > CLUB_MAX_X ? px - CLUB_MAX_X : 0;
  const dz = pz < CLUB_MIN_Z ? CLUB_MIN_Z - pz : pz > CLUB_MAX_Z ? pz - CLUB_MAX_Z : 0;
  const dist = Math.hypot(dx, dz);
  out.zone = 'outside';
  out.exteriorWeight = dist >= 50 ? 0 : Math.pow(1 - dist / 50, 1.45);
  out.subBoost = 0;
  return out;
}

export function createClubCameraZones(): CameraZoneVolume[] {
  return [
    // Ground floor under mezzanine / vestibule / bar / restrooms
    {
      id: 'club-eclipse-ground',
      minX: CLUB_MIN_X,
      maxX: CLUB_MAX_X,
      minZ: CLUB_MIN_Z,
      maxZ: CLUB_MAX_Z,
      maxPlayerY: CLUB_MEZZ_Y - 0.6,
      distance: 3.4,
      height: 1.72,
      maxCamY: CLUB_MEZZ_Y - 0.42,
      yLift: 0.22,
      blendSpeed: 7.0,
      minClipDist: 0.75,
      clipPad: 0.25,
    },
    // Mezzanine, VIP Lounge & Manager's Office
    {
      id: 'club-eclipse-mezzanine',
      minX: CLUB_MIN_X,
      maxX: CLUB_MAX_X,
      minZ: CLUB_MIN_Z,
      maxZ: CLUB_MAX_Z,
      maxPlayerY: CLUB_CEIL_Y + 0.2,
      distance: 3.6,
      height: 1.78,
      maxCamY: CLUB_CEIL_Y - 0.45,
      yLift: 0.25,
      blendSpeed: 7.0,
      minClipDist: 0.75,
      clipPad: 0.25,
    },
  ];
}

export function createClubZoneVolume(): WorldZoneVolume {
  return {
    minX: CLUB_BLOCK_MIN_X,
    maxX: CLUB_BLOCK_MAX_X,
    minZ: CLUB_BLOCK_MIN_Z,
    maxZ: CLUB_BLOCK_MAX_Z,
    priority: 25,
    resolveName(x: number, y: number, z: number): string {
      const inside =
        x >= CLUB_MIN_X &&
        x <= CLUB_MAX_X &&
        z >= CLUB_MIN_Z &&
        z <= CLUB_MAX_Z &&
        y >= CLUB_FLOOR_Y - 0.5;
      if (!inside) {
        if (z < CLUB_MIN_Z) return 'Club Eclipse — Seitengasse';
        return 'Club Eclipse — Vorplatz';
      }
      if (y >= CLUB_MEZZ_Y - 0.6) {
        if (x <= OFFICE_MAX_X && z <= OFFICE_MAX_Z) return 'Club Eclipse — Manager-Büro';
        if (x >= VIP_MIN_X && z >= VIP_MIN_Z && z <= VIP_MAX_Z) return 'Club Eclipse — VIP-Lounge';
        return 'Club Eclipse — Empore';
      }
      if (x >= VESTIBULE_MIN_X && z >= VESTIBULE_MIN_Z && z <= VESTIBULE_MAX_Z) {
        return 'Club Eclipse — Eingangsschleuse';
      }
      if (x >= RESTROOM_MIN_X && z <= RESTROOM_MAX_Z) return 'Club Eclipse — Toiletten';
      if (z >= MEZZ_SOUTH_MIN_Z) return 'Club Eclipse — Hauptbar';
      return 'Club Eclipse — Main Floor';
    },
  };
}
