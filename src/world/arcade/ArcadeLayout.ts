import * as THREE from 'three';
import { SIDEWALK_HEIGHT } from '../CityLayout';

export type ArcadeGameId = 'turbo-coast' | 'palm-breaker' | 'galactic-invaders';

export interface ArcadeCabinetSpec {
  readonly id: ArcadeGameId;
  readonly title: string;
  readonly subtitle: string;
  readonly accentHex: number;
  readonly accentCss: string;
  readonly bodyHex: number;
  readonly x: number;
  readonly z: number;
  readonly cameraPos: THREE.Vector3;
  readonly cameraLookAt: THREE.Vector3;
  readonly interactPos: THREE.Vector3;
  readonly controlsHint: string;
}

/**
 * Single source of truth for Pixel Palace '86 Arcade Hall coordinates
 * in the SE quadrant of Block SW (Coral Suites, col: 0, row: 1, center -58, 58).
 */
export const ARCADE_MIN_X = -54.0;
export const ARCADE_MAX_X = -18.0; // Front facade facing +X Central Ave
export const ARCADE_MIN_Z = 62.0;
export const ARCADE_MAX_Z = 98.0;
export const ARCADE_CENTER_X = (ARCADE_MIN_X + ARCADE_MAX_X) * 0.5; // -36.0
export const ARCADE_CENTER_Z = (ARCADE_MIN_Z + ARCADE_MAX_Z) * 0.5; // 80.0

export const ARCADE_BASE_Y = SIDEWALK_HEIGHT; // 0.18
export const ARCADE_FLOOR_Y = ARCADE_BASE_Y + 0.08; // 0.26 (>= 0.08m gap over sidewalk, <= 0.24m step-up)
export const ARCADE_CEIL_Y = ARCADE_FLOOR_Y + 4.8; // 5.06 (generous 3rd-person camera clearance)
export const ARCADE_ROOF_Y = ARCADE_BASE_Y + 9.2; // 9.38

export const ARCADE_INT_MIN_X = -46.0;
export const ARCADE_INT_MAX_X = -18.6;
export const ARCADE_INT_MIN_Z = 65.0;
export const ARCADE_INT_MAX_Z = 95.0;

export const ARCADE_DOOR_Z_MIN = 77.0;
export const ARCADE_DOOR_Z_MAX = 83.0;
export const ARCADE_DOOR_HEIGHT = 3.55;

export const ARCADE_COIN_COST = 5;

const HERO_CAB_X = -35.8;
const CRT_CENTER_Y = ARCADE_FLOOR_Y + 1.38;
const CRT_SURFACE_X = HERO_CAB_X + 0.44;

function makeCabinetSpec(
  id: ArcadeGameId,
  title: string,
  subtitle: string,
  accentHex: number,
  accentCss: string,
  bodyHex: number,
  z: number,
  controlsHint: string
): ArcadeCabinetSpec {
  return {
    id,
    title,
    subtitle,
    accentHex,
    accentCss,
    bodyHex,
    x: HERO_CAB_X,
    z,
    cameraPos: new THREE.Vector3(CRT_SURFACE_X + 0.78, CRT_CENTER_Y + 0.05, z),
    cameraLookAt: new THREE.Vector3(CRT_SURFACE_X - 0.04, CRT_CENTER_Y - 0.01, z),
    interactPos: new THREE.Vector3(HERO_CAB_X + 1.25, ARCADE_FLOOR_Y + 1.0, z),
    controlsHint,
  };
}

export const HERO_CABINETS: readonly ArcadeCabinetSpec[] = [
  makeCabinetSpec(
    'turbo-coast',
    "TURBO COAST '86",
    '80er Synthwave-Racer',
    0xff3e9d,
    '#ff3e9d',
    0x1e1338,
    74.5,
    '[A/D] Lenken · [W] Gas · [Leertaste] Turbo · [Esc/F] Beenden'
  ),
  makeCabinetSpec(
    'palm-breaker',
    'PALM BREAKER',
    'Neon-Breakout & Power-Ups',
    0x2cf6ff,
    '#2cf6ff',
    0x12223a,
    80.0,
    '[A/D] Schläger · [Leertaste] Start/Pause · [Esc/F] Beenden'
  ),
  makeCabinetSpec(
    'galactic-invaders',
    "GALACTIC INVADERS '86",
    'Retro Space-Shooter',
    0x4ade80,
    '#4ade80',
    0x152620,
    85.5,
    '[A/D] Bewegen · [Leertaste] Feuern · [Esc/F] Beenden'
  ),
];

export function isInsideArcadeHall(pos: THREE.Vector3, pad = 1.5): boolean {
  return (
    pos.x >= ARCADE_INT_MIN_X - pad &&
    pos.x <= ARCADE_MAX_X + pad &&
    pos.z >= ARCADE_INT_MIN_Z - pad &&
    pos.z <= ARCADE_INT_MAX_Z + pad &&
    pos.y >= ARCADE_BASE_Y - 0.5 &&
    pos.y <= ARCADE_CEIL_Y + 0.8
  );
}
