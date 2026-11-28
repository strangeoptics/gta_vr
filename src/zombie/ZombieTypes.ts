import type { TimeOfDayPreset, WeatherMode } from '../world/AtmosphereWeatherSystem';
import { DECK_YS } from '../world/parking/ParkingLayout';

export type ZombiePhase = 0 | 1 | 2 | 3 | 4;
export type ZombiePhaseMode = 'auto' | 1 | 2 | 3 | 4;

export type ZombieArchetypeId = 'walker' | 'runner' | 'brute' | 'spitter' | 'screamer';

export type ZombieAiState = 'wander' | 'investigate' | 'chase' | 'attack' | 'stagger' | 'dead';

export type DefenseSiteId = 'hedera' | 'bazooka' | 'parking';

export interface ZombieArchetypeSpec {
  readonly id: ZombieArchetypeId;
  readonly name: string;
  readonly maxHp: number;
  readonly walkSpeed: number;
  readonly chaseSpeed: number;
  readonly attackDamage: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly visionRange: number;
  readonly hearingScale: number;
  readonly radius: number;
  readonly height: number;
  readonly scale: number;
  readonly rewardCash: number;
  readonly isRanged?: boolean;
  readonly isScreamer?: boolean;
}

export const ZOMBIE_ARCHETYPES: Readonly<Record<ZombieArchetypeId, ZombieArchetypeSpec>> = {
  walker: {
    id: 'walker',
    name: 'Schlurfer',
    maxHp: 80,
    walkSpeed: 1.05,
    chaseSpeed: 2.05,
    attackDamage: 12,
    attackRange: 1.45,
    attackCooldown: 1.25,
    visionRange: 24,
    hearingScale: 1.0,
    radius: 0.4,
    height: 1.78,
    scale: 1.0,
    rewardCash: 25,
  },
  runner: {
    id: 'runner',
    name: 'Sprinter',
    maxHp: 55,
    walkSpeed: 1.65,
    chaseSpeed: 4.85,
    attackDamage: 10,
    attackRange: 1.4,
    attackCooldown: 0.82,
    visionRange: 30,
    hearingScale: 1.25,
    radius: 0.36,
    height: 1.74,
    scale: 0.96,
    rewardCash: 35,
  },
  brute: {
    id: 'brute',
    name: 'Koloss',
    maxHp: 260,
    walkSpeed: 0.85,
    chaseSpeed: 1.75,
    attackDamage: 28,
    attackRange: 1.85,
    attackCooldown: 1.65,
    visionRange: 22,
    hearingScale: 0.85,
    radius: 0.56,
    height: 2.05,
    scale: 1.18,
    rewardCash: 80,
  },
  spitter: {
    id: 'spitter',
    name: 'Säure-Spucker',
    maxHp: 70,
    walkSpeed: 1.15,
    chaseSpeed: 2.45,
    attackDamage: 14,
    attackRange: 14.5,
    attackCooldown: 2.75,
    visionRange: 32,
    hearingScale: 1.05,
    radius: 0.38,
    height: 1.76,
    scale: 0.98,
    rewardCash: 55,
    isRanged: true,
  },
  screamer: {
    id: 'screamer',
    name: 'Kreischer',
    maxHp: 60,
    walkSpeed: 1.25,
    chaseSpeed: 2.7,
    attackDamage: 9,
    attackRange: 1.4,
    attackCooldown: 1.1,
    visionRange: 34,
    hearingScale: 1.35,
    radius: 0.36,
    height: 1.74,
    scale: 0.96,
    rewardCash: 65,
    isScreamer: true,
  },
};

export interface ZombiePhaseConfig {
  readonly phase: 1 | 2 | 3 | 4;
  readonly title: string;
  readonly shortLabel: string;
  readonly startElapsedSec: number;
  readonly maxActiveZombies: number;
  readonly spawnIntervalSec: number;
  readonly sirenIntervalMin: number;
  readonly sirenIntervalMax: number;
  readonly ambulanceCount: number;
  readonly parkedAmbulanceCount: number;
  readonly weights: ReadonlyArray<readonly [ZombieArchetypeId, number]>;
  readonly preferredWeather?: WeatherMode;
  readonly preferredTime?: TimeOfDayPreset;
  readonly toastMessage: string;
}

export const ZOMBIE_PHASES: readonly ZombiePhaseConfig[] = [
  {
    phase: 1,
    title: 'Phase 1: Erste Vorfälle',
    shortLabel: 'PHASE 1 · ERSTE VORFÄLLE',
    startElapsedSec: 0,
    maxActiveZombies: 6,
    spawnIntervalSec: 4.5,
    sirenIntervalMin: 26,
    sirenIntervalMax: 42,
    ambulanceCount: 1,
    parkedAmbulanceCount: 0,
    weights: [['walker', 1.0]],
    toastMessage: '☣️ Phase 1: Erste mysteriöse Vorfälle in Palm City — Radio & TV melden Einsätze!',
  },
  {
    phase: 2,
    title: 'Phase 2: Ausbruch',
    shortLabel: 'PHASE 2 · AUSBRUCH',
    startElapsedSec: 90,
    maxActiveZombies: 12,
    spawnIntervalSec: 3.0,
    sirenIntervalMin: 16,
    sirenIntervalMax: 28,
    ambulanceCount: 2,
    parkedAmbulanceCount: 0,
    weights: [
      ['walker', 0.68],
      ['runner', 0.32],
    ],
    toastMessage: '☣️ Phase 2: Ausbruch! Erste Sprinter gesichtet — Lärm lockt Infizierte an!',
  },
  {
    phase: 3,
    title: 'Phase 3: Quarantäne',
    shortLabel: 'PHASE 3 · QUARANTÄNE',
    startElapsedSec: 210,
    maxActiveZombies: 18,
    spawnIntervalSec: 2.2,
    sirenIntervalMin: 12,
    sirenIntervalMax: 22,
    ambulanceCount: 2,
    parkedAmbulanceCount: 1,
    weights: [
      ['walker', 0.44],
      ['runner', 0.28],
      ['brute', 0.14],
      ['spitter', 0.14],
    ],
    preferredWeather: 'rain',
    toastMessage: '☣️ Phase 3: Quarantäne ausgerufen! Kolosse & Säure-Spucker in der Stadt!',
  },
  {
    phase: 4,
    title: 'Phase 4: Ausnahmezustand',
    shortLabel: 'PHASE 4 · AUSNAHMEZUSTAND',
    startElapsedSec: 360,
    maxActiveZombies: 24,
    spawnIntervalSec: 1.6,
    sirenIntervalMin: 18,
    sirenIntervalMax: 34,
    ambulanceCount: 1,
    parkedAmbulanceCount: 1,
    weights: [
      ['walker', 0.34],
      ['runner', 0.26],
      ['brute', 0.16],
      ['spitter', 0.14],
      ['screamer', 0.1],
    ],
    preferredWeather: 'storm',
    preferredTime: 'night',
    toastMessage: '☣️ Phase 4: AUSNAHMEZUSTAND! Kreischer rufen Horden herbei — verteidige Palm City!',
  },
];

export interface BarricadeSlotSpec {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly width: number;
}

export interface DefenseSiteSpec {
  readonly id: DefenseSiteId;
  readonly name: string;
  readonly shortName: string;
  readonly coreX: number;
  readonly coreY: number;
  readonly coreZ: number;
  readonly supplyX: number;
  readonly supplyY: number;
  readonly supplyZ: number;
  readonly defenseRadius: number;
  readonly barricades: readonly BarricadeSlotSpec[];
  readonly spawnPoints: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number }>;
  readonly allyPositions: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }>;
}

export const DEFENSE_SITES: Readonly<Record<DefenseSiteId, DefenseSiteSpec>> = {
  hedera: {
    id: 'hedera',
    name: 'Hotel Hedera — Café-Terrasse',
    shortName: 'Hotel Hedera',
    coreX: 103.5,
    coreY: 0.18,
    coreZ: -31.5,
    supplyX: 101.2,
    supplyY: 0.18,
    supplyZ: -27.5,
    defenseRadius: 24,
    barricades: [
      { id: 'hedera-n', label: 'Nord-Barrikade', x: 105.5, y: 0.18, z: -42.5, yaw: 0, width: 4.2 },
      { id: 'hedera-e', label: 'Ocean-Drive-Barrikade', x: 111.5, y: 0.0, z: -31.5, yaw: Math.PI * 0.5, width: 4.4 },
      { id: 'hedera-s', label: 'Süd-Barrikade', x: 105.5, y: 0.18, z: -20.5, yaw: 0, width: 4.2 },
    ],
    spawnPoints: [
      { x: 118, y: 0, z: -62 },
      { x: 132, y: 0.22, z: -32 },
      { x: 118, y: 0, z: -4 },
      { x: 132, y: 0.22, z: -56 },
      { x: 132, y: 0.22, z: -8 },
    ],
    allyPositions: [
      { x: 106.2, y: 0.18, z: -36.0, yaw: Math.PI * 0.35 },
      { x: 106.2, y: 0.18, z: -26.5, yaw: Math.PI * 0.65 },
    ],
  },
  bazooka: {
    id: 'bazooka',
    name: 'Bazooka Imbiss — Innenraum & Hinterzimmer',
    shortName: 'Bazooka Imbiss',
    coreX: 96.4,
    coreY: 0.32,
    coreZ: 28.0,
    supplyX: 90.0,
    supplyY: 0.32,
    supplyZ: 24.0,
    defenseRadius: 24,
    barricades: [
      { id: 'bazooka-north', label: 'Personal-Tür-Barrikade', x: 94.2, y: 0.18, z: 15.2, yaw: 0, width: 2.0 },
      { id: 'bazooka-nwin', label: 'Nordfenster-Barrikade', x: 96.8, y: 0.18, z: 15.2, yaw: 0, width: 3.2 },
      { id: 'bazooka-east', label: 'Ausgabefenster-Barrikade', x: 101.2, y: 0.18, z: 23.2, yaw: Math.PI * 0.5, width: 4.4 },
    ],
    spawnPoints: [
      { x: 118, y: 0, z: -6 },
      { x: 132, y: 0.22, z: 22 },
      { x: 118, y: 0, z: 54 },
      { x: 86, y: 0, z: 2 },
      { x: 132, y: 0.22, z: 46 },
    ],
    allyPositions: [
      { x: 96.2, y: 0.32, z: 22.5, yaw: Math.PI * 0.5 },
      { x: 91.2, y: 0.32, z: 27.8, yaw: Math.PI * 0.5 },
    ],
  },
  parking: {
    id: 'parking',
    name: 'Sunset Parkhaus — Dachdeck',
    shortName: 'Parkhaus-Dach',
    coreX: -75.0,
    coreY: DECK_YS[3],
    coreZ: -80.0,
    supplyX: -78.5,
    supplyY: DECK_YS[3],
    supplyZ: -77.5,
    defenseRadius: 28,
    barricades: [
      { id: 'park-ramp', label: 'Rampen-Barrikade', x: -57.5, y: DECK_YS[3], z: -90.5, yaw: Math.PI * 0.5, width: 5.2 },
      { id: 'park-stair', label: 'Treppenhaus-Barrikade', x: -75.0, y: DECK_YS[3], z: -65.0, yaw: 0, width: 4.6 },
    ],
    spawnPoints: [
      { x: -52.0, y: DECK_YS[3], z: -96.0 },
      { x: -52.0, y: DECK_YS[3], z: -85.0 },
      { x: -75.0, y: DECK_YS[3], z: -61.5 },
      { x: -96.0, y: DECK_YS[3], z: -94.0 },
    ],
    allyPositions: [
      { x: -64.0, y: DECK_YS[3], z: -86.5, yaw: Math.PI * 0.45 },
      { x: -75.0, y: DECK_YS[3], z: -71.5, yaw: 0 },
    ],
  },
};

export interface MinimapZombieMarker {
  x: number;
  z: number;
  alerted: boolean;
  archetype: ZombieArchetypeId;
  isAmbulance?: boolean;
}

export interface MinimapDefenseMarker {
  x: number;
  z: number;
  radius: number;
  active: boolean;
  label: string;
}

export interface ZombieHudSnapshot {
  readonly enabled: boolean;
  readonly phase: ZombiePhase;
  readonly phaseTitle: string;
  readonly activeZombies: number;
  readonly kills: number;
  readonly noiseLevel: number; // 0..1
  readonly noiseLabel: 'LEISE' | 'HÖRBAR' | 'LAUT';
  readonly defenseActive: boolean;
  readonly defenseSiteName: string;
  readonly defenseWave: number;
  readonly defenseMaxWaves: number;
  readonly defenseRemaining: number;
  readonly defensePrepSec: number;
  readonly coreHpPct: number;
  readonly downedTimerSec: number;
}

export interface ZombieDevStatus {
  readonly enabled: boolean;
  readonly phase: ZombiePhase;
  readonly phaseMode: ZombiePhaseMode;
  readonly activeZombies: number;
  readonly kills: number;
  readonly noisePct: number;
  readonly defenseActive: boolean;
  readonly defenseSiteId: DefenseSiteId;
  readonly defenseWave: number;
}

export function getPhaseConfig(phase: ZombiePhase): ZombiePhaseConfig | null {
  if (phase <= 0) return null;
  return ZOMBIE_PHASES[phase - 1] ?? null;
}

export function pickWeightedArchetype(
  weights: ReadonlyArray<readonly [ZombieArchetypeId, number]>
): ZombieArchetypeId {
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    total += weights[i][1];
  }
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i][1];
    if (r <= 0) return weights[i][0];
  }
  return weights[0][0];
}
