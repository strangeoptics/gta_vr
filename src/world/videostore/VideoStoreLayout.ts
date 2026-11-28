import * as THREE from 'three';
import { SIDEWALK_HEIGHT } from '../CityLayout';

/**
 * Single source of truth for "Sunset Video" (1980s VHS Video Rental Store)
 * in the SW quadrant of Block NE (Hotel Palmera, col: 1, row: 0, center 58, -58),
 * facing South (+Z) directly onto Sunset Boulevard and right beside Hotel Hedera.
 */
export const VIDEO_MIN_X = 20.0;
export const VIDEO_MAX_X = 50.0;
export const VIDEO_MIN_Z = -40.0;
export const VIDEO_MAX_Z = -17.0; // Front facade facing +Z Sunset Boulevard

export const VIDEO_CENTER_X = (VIDEO_MIN_X + VIDEO_MAX_X) * 0.5; // 35.0
export const VIDEO_CENTER_Z = (VIDEO_MIN_Z + VIDEO_MAX_Z) * 0.5; // -28.5

export const VIDEO_BASE_Y = SIDEWALK_HEIGHT; // 0.18
export const VIDEO_FLOOR_Y = VIDEO_BASE_Y + 0.08; // 0.26 (>= 0.08m over sidewalk, <= 0.24m step-up)
export const VIDEO_CEIL_Y = VIDEO_FLOOR_Y + 4.4; // 4.66 (generous 3rd-person camera clearance)
export const VIDEO_SHOP_TOP_Y = VIDEO_BASE_Y + 5.2; // 5.38 (top of yellow/blue ground-floor storefront)
export const VIDEO_ROOF_Y = VIDEO_BASE_Y + 18.8; // 18.98 (4-story coastal residential apartment block)

export const VIDEO_INT_MIN_X = VIDEO_MIN_X + 0.6; // 20.6
export const VIDEO_INT_MAX_X = VIDEO_MAX_X - 0.6; // 49.4
export const VIDEO_INT_MIN_Z = VIDEO_MIN_Z + 0.6; // -39.4
export const VIDEO_INT_MAX_Z = VIDEO_MAX_Z - 0.6; // -17.6

export const VIDEO_DOOR_X_MIN = 32.0;
export const VIDEO_DOOR_X_MAX = 38.0;
export const VIDEO_DOOR_HEIGHT = 3.45;

export function isInsideVideoStore(pos: THREE.Vector3, pad = 1.5): boolean {
  return (
    pos.x >= VIDEO_INT_MIN_X - pad &&
    pos.x <= VIDEO_INT_MAX_X + pad &&
    pos.z >= VIDEO_INT_MIN_Z - pad &&
    pos.z <= VIDEO_MAX_Z + pad &&
    pos.y >= VIDEO_BASE_Y - 0.5 &&
    pos.y <= VIDEO_CEIL_Y + 0.8
  );
}
