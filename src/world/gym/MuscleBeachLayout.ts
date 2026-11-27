import * as THREE from 'three';

export type GymStationId = 'punchbag' | 'bench' | 'pullup';

/**
 * Single source of truth for Muscle Beach '86 Open-Air Gym
 * located along Palm Beach just east of the Strandpromenade (x = 142),
 * between seawall openings z = -84 and z = -42, facing Hotel Hedera / Georgian.
 */
export const GYM_MIN_X = 143.5;
export const GYM_MAX_X = 155.5; // 12m wide
export const GYM_MIN_Z = -74.0;
export const GYM_MAX_Z = -52.0; // 22m long
export const GYM_CENTER_X = (GYM_MIN_X + GYM_MAX_X) * 0.5; // 149.5
export const GYM_CENTER_Z = (GYM_MIN_Z + GYM_MAX_Z) * 0.5; // -63.0

/** Clear zone exported to BeachProps.ts so no umbrellas/dune grass spawn inside Muscle Beach. */
export const GYM_CLEAR_MIN_X = 142.0;
export const GYM_CLEAR_MAX_X = 158.0;
export const GYM_CLEAR_MIN_Z = -76.5;
export const GYM_CLEAR_MAX_Z = -49.5;

/** Flat rubberized training deck height (flush with boardwalk height 0.22 + 0.02m). */
export const GYM_DECK_Y = 0.24;

/** Station world positions */
export const PUNCHBAG_X = 151.6;
export const PUNCHBAG_Z = -57.2;
export const PUNCHBAG_ANCHOR_Y = GYM_DECK_Y + 2.38;
export const PUNCHBAG_CENTER_Y = GYM_DECK_Y + 1.38;
export const PUNCHBAG_RADIUS = 0.24;
export const PUNCHBAG_HALF_HEIGHT = 0.56;

export const BENCH_X = 151.2;
export const BENCH_Z = -63.5;
export const BENCH_BAR_REST_Y = GYM_DECK_Y + 1.12;

export const PULLUP_X = 151.2;
export const PULLUP_Z = -69.5;
export const PULLUP_BAR_Y = GYM_DECK_Y + 2.28;

export const WATER_COOLER_X = 145.6;
export const WATER_COOLER_Z = -54.8;

export const FITNESS_BOARD_X = 145.4;
export const FITNESS_BOARD_Z = -71.2;

export function isNearMuscleBeach(pos: THREE.Vector3, pad = 4.0): boolean {
  return (
    pos.x >= GYM_MIN_X - pad &&
    pos.x <= GYM_MAX_X + pad &&
    pos.z >= GYM_MIN_Z - pad &&
    pos.z <= GYM_MAX_Z + pad
  );
}
