import * as THREE from 'three';
import { CITY_MIN_X } from '../CityLayout';

/**
 * Single source of truth for the Space Elevator Ground Anchor Complex (1986)
 * and the Geostationary Counterweight Space Station (Era 'orbit').
 */

// ── 1986 Ground Anchor Complex (west of Sunset Boulevard, x ∈ [-214, -126]) ──
export const SPACE_BASE_PAD_MAX_X = CITY_MIN_X; // -126 (flush with western city road)
export const SPACE_BASE_PAD_MIN_X = -214;
export const SPACE_BASE_PAD_HALF_Z = 48; // z ∈ [-48, 48]

export const SPACE_BASE_CENTER_X = -172;
export const SPACE_BASE_CENTER_Z = 0;

export const SPACE_BASE_APRON_Y = 0.22;
export const SPACE_BASE_HALL_FLOOR_Y = 0.42;
export const SPACE_BASE_HALL_CEIL_Y = 7.42;
export const SPACE_BASE_HALF_W = 20; // x ∈ [-192, -152]
export const SPACE_BASE_HALF_D = 20; // z ∈ [-20, 20]

export const SPACE_TETHER_RADIUS = 2.2;
export const SPACE_TETHER_HEIGHT = 680;

export const SPACE_BASE_CLIMBER_X = SPACE_BASE_CENTER_X + 4.8; // -167.2
export const SPACE_BASE_CLIMBER_Z = SPACE_BASE_CENTER_Z;
export const SPACE_BASE_RETURN_POS = new THREE.Vector3(
  SPACE_BASE_CLIMBER_X + 3.4,
  SPACE_BASE_HALL_FLOOR_Y + 0.02,
  SPACE_BASE_CLIMBER_Z
);
export const SPACE_BASE_RETURN_YAW = -Math.PI * 0.5; // Facing east toward lobby exit

// ── Geostationary Counterweight Space Station (Era 'orbit') ──
export const STATION_FLOOR_Y = 0.0;
export const STATION_CEIL_Y = 4.8;

// Central Arrival Hub: x ∈ [-8, 8], z ∈ [-8, 8]
export const STATION_HUB_HALF = 8.0;

// Panorama Observation Deck (East Wing): x ∈ [8, 22], z ∈ [-9, 9]
export const STATION_OBS_MIN_X = 8.0;
export const STATION_OBS_MAX_X = 22.0;
export const STATION_OBS_HALF_Z = 9.0;

// Suit-Up Bay (West Corridor): x ∈ [-18, -8], z ∈ [-5, 5]
export const STATION_SUIT_MIN_X = -18.0;
export const STATION_SUIT_MAX_X = -8.0;
export const STATION_SUIT_HALF_Z = 5.0;

// Decompression Airlock Chamber: x ∈ [-24, -18], z ∈ [-3.2, 3.2]
export const STATION_AIRLOCK_MIN_X = -24.0;
export const STATION_AIRLOCK_MAX_X = -18.0;
export const STATION_AIRLOCK_HALF_Z = 3.2;

export const STATION_ARRIVAL_POS = new THREE.Vector3(-2.4, STATION_FLOOR_Y + 0.02, 0.0);
export const STATION_ARRIVAL_YAW = -Math.PI * 0.5; // Facing east toward Panorama Deck & Earth

export const STATION_EVA_MAX_RADIUS = 105;

export function isInsideSpaceBasePad(x: number, z: number): boolean {
  return (
    x >= SPACE_BASE_PAD_MIN_X &&
    x <= SPACE_BASE_PAD_MAX_X &&
    Math.abs(z) <= SPACE_BASE_PAD_HALF_Z
  );
}

export function isInsideStationInterior(x: number, y: number, z: number): boolean {
  if (y < STATION_FLOOR_Y - 0.5 || y > STATION_CEIL_Y + 0.3) return false;
  // Central hub
  if (x >= -STATION_HUB_HALF && x <= STATION_HUB_HALF && Math.abs(z) <= STATION_HUB_HALF) {
    return true;
  }
  // Panorama deck
  if (x >= STATION_OBS_MIN_X && x <= STATION_OBS_MAX_X && Math.abs(z) <= STATION_OBS_HALF_Z) {
    return true;
  }
  // Suit-up bay
  if (x >= STATION_SUIT_MIN_X && x <= STATION_SUIT_MAX_X && Math.abs(z) <= STATION_SUIT_HALF_Z) {
    return true;
  }
  // Airlock chamber
  if (x >= STATION_AIRLOCK_MIN_X && x <= STATION_AIRLOCK_MAX_X && Math.abs(z) <= STATION_AIRLOCK_HALF_Z) {
    return true;
  }
  return false;
}

export function isInsideStationAirlock(x: number, y: number, z: number): boolean {
  return (
    y >= STATION_FLOOR_Y - 0.5 &&
    y <= STATION_CEIL_Y + 0.3 &&
    x >= STATION_AIRLOCK_MIN_X + 0.15 &&
    x <= STATION_AIRLOCK_MAX_X - 0.15 &&
    Math.abs(z) <= STATION_AIRLOCK_HALF_Z - 0.15
  );
}
