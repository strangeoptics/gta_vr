import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import { ROAD_CENTERS_X, ROAD_CENTERS_Z } from '../world/CityLayout';
import type { CarStyle } from './CarBuilder';

/** Cardinal travel directions on the 3x3 Palm City road grid. */
export type CardinalDir = 0 | 1 | 2 | 3; // 0 = South (+Z), 1 = East (+X), 2 = North (-Z), 3 = West (-X)

export interface TrafficAgentState {
  /** Road grid index of the node we departed from. */
  fromIx: number;
  fromIz: number;
  /** Road grid index of the node we are heading toward. */
  toIx: number;
  toIz: number;
  dir: CardinalDir;
  cruiseSpeed: number;
  phase: 'straight' | 'turning';
  /** Active intersection key reserved by this agent ("ix,iz"), or null. */
  reservedIntersection: string | null;
  // Quadratic Bezier turn curve parameters (zero per-frame allocations)
  turnT: number;
  turnLength: number;
  p0x: number;
  p0z: number;
  p1x: number;
  p1z: number;
  p2x: number;
  p2z: number;
  nextToIx: number;
  nextToIz: number;
  nextDir: CardinalDir;
}

export interface TrafficVehicleProxy {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  halfLength: number;
  radius: number;
  destroyed: boolean;
  despawned: boolean;
  ai?: TrafficAgentState;
  car: {
    taillightMat: THREE.MeshStandardMaterial;
  };
  baseTaillightIntensity: number;
}

export interface TrafficSpawnSpec {
  id: string;
  style: CarStyle;
  fromIx: number;
  fromIz: number;
  toIx: number;
  toIz: number;
  /** Initial progress along segment (0.18..0.75) to space cars cleanly apart. */
  progress: number;
  cruiseSpeed: number;
}

export interface CurbParkingSpec {
  id: string;
  style: CarStyle;
  x: number;
  z: number;
  yaw: number;
}

/** Right-hand driving lane offset from road center (road width = 20 m, curb at ±10 m). */
export const TRAFFIC_LANE_OFFSET = 3.8;
/** Curbside parking offset from road center (cars sit snugly along the sidewalk at ±10 m). */
export const CURB_PARKING_OFFSET = 8.4;

const INTERSECTION_ENTRY_DIST = 11.2;
const STOP_LINE_DIST = 13.8;
const INTERSECTION_CLEAR_DIST = 11.8;
const LOOKAHEAD_DIST = 19.5;
const SAFE_STOP_GAP = 4.4;
const PEDESTRIAN_STOP_GAP = 4.8;
const AI_ACCEL = 7.2;
const AI_BRAKE = 18.5;

const DIR_DX: readonly number[] = [0, 1, 0, -1];
const DIR_DZ: readonly number[] = [1, 0, -1, 0];
const DIR_YAW: readonly number[] = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];

/**
 * Right-hand lane offset (ox, oz) from road center for a given travel direction.
 * In Three.js (+X East, -Z North, +Z South):
 * - South (+Z): right is West (-X)
 * - East  (+X): right is South (+Z)
 * - North (-Z): right is East (+X)
 * - West  (-X): right is North (-Z)
 */
export function getRightLaneOffset(dir: CardinalDir, offset = TRAFFIC_LANE_OFFSET): {
  ox: number;
  oz: number;
} {
  // Right vector = (-dz, dx)
  return {
    ox: -DIR_DZ[dir] * offset,
    oz: DIR_DX[dir] * offset,
  };
}

export function getDirectionBetween(
  fromIx: number,
  fromIz: number,
  toIx: number,
  toIz: number
): CardinalDir {
  const dx = toIx - fromIx;
  const dz = toIz - fromIz;
  if (dz > 0) return 0; // South (+Z)
  if (dx > 0) return 1; // East (+X)
  if (dz < 0) return 2; // North (-Z)
  return 3; // West (-X)
}

function intersectionKey(ix: number, iz: number): string {
  return `${ix},${iz}`;
}

function normalizeAngleDelta(target: number, current: number): number {
  return wrapAngle(target - current);
}

/** Curated 80s Miami Vice curb-parked vehicles along sidewalks across all 4 blocks. */
export function getCurbParkedSpawns(): readonly CurbParkingSpec[] {
  const [westX, midX, eastX] = ROAD_CENTERS_X;
  const [northZ, midZ, southZ] = ROAD_CENTERS_Z;

  return [
    // Sunset Boulevard (z = 0): north curb faces West, south curb faces East
    {
      id: 'parked-sunset-1',
      style: { name: "Vice Coupe '85", bodyColor: 0x2dd4bf, accentColor: 0xf8fafc, interiorColor: 0x1e1b29 },
      x: -56,
      z: midZ - CURB_PARKING_OFFSET,
      yaw: -Math.PI * 0.5,
    },
    {
      id: 'parked-sunset-2',
      style: { name: "Palm GT '86", bodyColor: 0xfde047, accentColor: 0x1e293b, interiorColor: 0x261d2b },
      x: 42,
      z: midZ + CURB_PARKING_OFFSET,
      yaw: Math.PI * 0.5,
    },
    {
      id: 'parked-sunset-3',
      style: { name: "Coral Turbo '84", bodyColor: 0xfb7185, accentColor: 0xfef3c7, interiorColor: 0x241c29 },
      x: -48,
      z: midZ + CURB_PARKING_OFFSET,
      yaw: Math.PI * 0.5,
    },
    // Central Avenue (x = 0): west curb faces South, east curb faces North
    {
      id: 'parked-central-1',
      style: { name: "Bayside '86", bodyColor: 0x60a5fa, accentColor: 0xe2e8f0, interiorColor: 0x1e2430 },
      x: midX - CURB_PARKING_OFFSET,
      z: -52,
      yaw: 0,
    },
    {
      id: 'parked-central-2',
      style: { name: "Flamingo S '85", bodyColor: 0xf472b6, accentColor: 0x2cf6ff, interiorColor: 0x1f1928 },
      x: midX + CURB_PARKING_OFFSET,
      z: 58,
      yaw: Math.PI,
    },
    // West Avenue (x = -116): east curb faces North
    {
      id: 'parked-west-1',
      style: { name: "Mirage '86", bodyColor: 0xc084fc, accentColor: 0xfef08a, interiorColor: 0x1e1a2a },
      x: westX + CURB_PARKING_OFFSET,
      z: 44,
      yaw: Math.PI,
    },
    // North Boulevard (z = -116): south curb faces East
    {
      id: 'parked-north-1',
      style: { name: "Biscayne '85", bodyColor: 0xfdba74, accentColor: 0x334155, interiorColor: 0x261e24 },
      x: 52,
      z: northZ + CURB_PARKING_OFFSET,
      yaw: Math.PI * 0.5,
    },
    // South Boulevard (z = 116): north curb faces West
    {
      id: 'parked-south-1',
      style: { name: "Key Largo '86", bodyColor: 0x34d399, accentColor: 0xfef9c3, interiorColor: 0x1b2422 },
      x: 46,
      z: southZ - CURB_PARKING_OFFSET,
      yaw: -Math.PI * 0.5,
    },
    // Club Eclipse Ocean Drive VIP Curb-Parked Sports Cars
    {
      id: 'parked-club-1',
      style: { name: "Eclipse V12 '86", bodyColor: 0xd946ef, accentColor: 0x2cf6ff, interiorColor: 0x161221 },
      x: eastX - CURB_PARKING_OFFSET,
      z: 158,
      yaw: 0,
    },
    {
      id: 'parked-club-2',
      style: { name: "Midnight GT '86", bodyColor: 0x1e293b, accentColor: 0xff3e9d, interiorColor: 0x261522 },
      x: eastX - CURB_PARKING_OFFSET,
      z: 192,
      yaw: 0,
    },
    // Extra Ocean Drive curb-parked car near Hotel Hedera (east curb, facing North)
    {
      id: 'parked-ocean-1',
      style: { name: "Starlight '86", bodyColor: 0xe2e8f0, accentColor: 0x38bdf8, interiorColor: 0x1e202b },
      x: eastX + CURB_PARKING_OFFSET,
      z: -74,
      yaw: Math.PI,
    },
  ];
}

/** Curated autonomous AI traffic vehicles distributed across the 3x3 road network. */
export function getInitialTrafficSpawns(): readonly TrafficSpawnSpec[] {
  return [
    {
      id: 'ai-traffic-1',
      style: { name: "Miami Cruiser '86", bodyColor: 0x38bdf8, accentColor: 0xf8fafc, interiorColor: 0x1b202b },
      fromIx: 2,
      fromIz: 2,
      toIx: 2,
      toIz: 1,
      progress: 0.32,
      cruiseSpeed: 12.6,
    },
    {
      id: 'ai-traffic-2',
      style: { name: "Sunset GT '85", bodyColor: 0xf97316, accentColor: 0xfef08a, interiorColor: 0x261c1a },
      fromIx: 2,
      fromIz: 0,
      toIx: 2,
      toIz: 1,
      progress: 0.36,
      cruiseSpeed: 13.4,
    },
    {
      id: 'ai-traffic-3',
      style: { name: "Pastel Breeze '86", bodyColor: 0x5eead4, accentColor: 0xff3e9d, interiorColor: 0x1a2626 },
      fromIx: 0,
      fromIz: 1,
      toIx: 1,
      toIz: 1,
      progress: 0.42,
      cruiseSpeed: 12.2,
    },
    {
      id: 'ai-traffic-4',
      style: { name: "Neon Coupe '86", bodyColor: 0xe879f9, accentColor: 0x2cf6ff, interiorColor: 0x22192e },
      fromIx: 2,
      fromIz: 1,
      toIx: 1,
      toIz: 1,
      progress: 0.46,
      cruiseSpeed: 13.0,
    },
    {
      id: 'ai-traffic-5',
      style: { name: "Gold Coast '85", bodyColor: 0xfacc15, accentColor: 0x1e293b, interiorColor: 0x242018 },
      fromIx: 1,
      fromIz: 0,
      toIx: 1,
      toIz: 1,
      progress: 0.34,
      cruiseSpeed: 12.8,
    },
    {
      id: 'ai-traffic-6',
      style: { name: "Art Deco S '86", bodyColor: 0xf43f5e, accentColor: 0xf8fafc, interiorColor: 0x26181e },
      fromIx: 1,
      fromIz: 2,
      toIx: 1,
      toIz: 1,
      progress: 0.52,
      cruiseSpeed: 11.8,
    },
    {
      id: 'ai-traffic-7',
      style: { name: "Atlantic '84", bodyColor: 0xf8fafc, accentColor: 0x3b82f6, interiorColor: 0x1e2430 },
      fromIx: 0,
      fromIz: 0,
      toIx: 1,
      toIz: 0,
      progress: 0.44,
      cruiseSpeed: 13.6,
    },
    {
      id: 'ai-traffic-8',
      style: { name: "Tropicana '86", bodyColor: 0x4ade80, accentColor: 0xfef3c7, interiorColor: 0x1a261e },
      fromIx: 2,
      fromIz: 2,
      toIx: 1,
      toIz: 2,
      progress: 0.40,
      cruiseSpeed: 12.4,
    },
    {
      id: 'ai-traffic-9',
      style: { name: "Midnight '85", bodyColor: 0x6366f1, accentColor: 0x38bdf8, interiorColor: 0x191a2e },
      fromIx: 0,
      fromIz: 2,
      toIx: 0,
      toIz: 1,
      progress: 0.45,
      cruiseSpeed: 13.2,
    },
    {
      id: 'ai-traffic-10',
      style: { name: "Flamingo GT '86", bodyColor: 0xfb923c, accentColor: 0x2cf6ff, interiorColor: 0x281e1c },
      fromIx: 1,
      fromIz: 0,
      toIx: 2,
      toIz: 0,
      progress: 0.56,
      cruiseSpeed: 12.5,
    },
  ];
}

export function createTrafficAgentTransform(spec: TrafficSpawnSpec): {
  x: number;
  z: number;
  yaw: number;
  ai: TrafficAgentState;
} {
  const dir = getDirectionBetween(spec.fromIx, spec.fromIz, spec.toIx, spec.toIz);
  const { ox, oz } = getRightLaneOffset(dir);
  const startX = ROAD_CENTERS_X[spec.fromIx] + ox;
  const startZ = ROAD_CENTERS_Z[spec.fromIz] + oz;
  const endX = ROAD_CENTERS_X[spec.toIx] + ox;
  const endZ = ROAD_CENTERS_Z[spec.toIz] + oz;

  const x = THREE.MathUtils.lerp(startX, endX, spec.progress);
  const z = THREE.MathUtils.lerp(startZ, endZ, spec.progress);

  return {
    x,
    z,
    yaw: DIR_YAW[dir],
    ai: {
      fromIx: spec.fromIx,
      fromIz: spec.fromIz,
      toIx: spec.toIx,
      toIz: spec.toIz,
      dir,
      cruiseSpeed: spec.cruiseSpeed,
      phase: 'straight',
      reservedIntersection: null,
      turnT: 0,
      turnLength: 1,
      p0x: 0,
      p0z: 0,
      p1x: 0,
      p1z: 0,
      p2x: 0,
      p2z: 0,
      nextToIx: spec.toIx,
      nextToIz: spec.toIz,
      nextDir: dir,
    },
  };
}

/**
 * Autonomous, collision-free right-hand traffic AI controller.
 * - Right-hand lane following on the 3x3 city road grid
 * - Intersection reservation locks (prevents cross-traffic T-bones & gridlock)
 * - Smooth quadratic-Bezier corner turning with wheel steering
 * - Forward radar braking for other AI cars, parked/player cars, and pedestrians
 */
export class TrafficController {
  private readonly intersectionLocks = new Map<string, string>();
  private readonly candidateBuffer: Array<{ ix: number; iz: number; dir: CardinalDir }> = [];

  public releaseLocksFor(vehicleId: string): void {
    for (const [key, owner] of this.intersectionLocks) {
      if (owner === vehicleId) {
        this.intersectionLocks.delete(key);
      }
    }
  }

  public updateAgent(
    v: TrafficVehicleProxy,
    allVehicles: readonly TrafficVehicleProxy[],
    stepDt: number,
    playerPos?: THREE.Vector3
  ): void {
    const ai = v.ai;
    if (!ai) return;

    // 1. Release any stale intersection reservation once safely clear of that intersection
    if (ai.reservedIntersection && ai.phase === 'straight') {
      const prevIx = ai.fromIx;
      const prevIz = ai.fromIz;
      const prevKey = intersectionKey(prevIx, prevIz);
      if (ai.reservedIntersection === prevKey) {
        const dxPrev = Math.abs(v.x - ROAD_CENTERS_X[prevIx]);
        const dzPrev = Math.abs(v.z - ROAD_CENTERS_Z[prevIz]);
        if (dxPrev > INTERSECTION_CLEAR_DIST || dzPrev > INTERSECTION_CLEAR_DIST) {
          if (this.intersectionLocks.get(prevKey) === v.id) {
            this.intersectionLocks.delete(prevKey);
          }
          ai.reservedIntersection = null;
        }
      }
    }

    // 2. Compute safe target speed (intersection right-of-way + forward radar)
    let targetSpeed = ai.cruiseSpeed;
    const interX = ROAD_CENTERS_X[ai.toIx];
    const interZ = ROAD_CENTERS_Z[ai.toIz];
    const targetKey = intersectionKey(ai.toIx, ai.toIz);

    if (ai.phase === 'straight') {
      const distToInter = Math.hypot(interX - v.x, interZ - v.z);

      // Approaching stop line: check if intersection is free (no other car inside & lock free)
      if (distToInter <= STOP_LINE_DIST + 8.5 && distToInter > INTERSECTION_ENTRY_DIST - 1.5) {
        const lockOwner = this.intersectionLocks.get(targetKey);
        const occupiedByNonAi = this.isIntersectionOccupiedByOther(interX, interZ, v.id, allVehicles);

        if ((lockOwner && lockOwner !== v.id) || occupiedByNonAi) {
          // Smoothly brake to stop at STOP_LINE_DIST
          const gap = Math.max(0, distToInter - STOP_LINE_DIST);
          targetSpeed = Math.min(targetSpeed, gap < 0.8 ? 0 : Math.min(ai.cruiseSpeed, gap * 1.45));
        } else if (distToInter <= STOP_LINE_DIST + 2.0 && !lockOwner) {
          this.intersectionLocks.set(targetKey, v.id);
          ai.reservedIntersection = targetKey;
        }
      }

      // Slightly slow down for upcoming turns
      if (distToInter <= STOP_LINE_DIST + 4.0) {
        targetSpeed = Math.min(targetSpeed, 8.8);
      }
    } else {
      // Moderate cornering speed while turning through an intersection
      targetSpeed = Math.min(targetSpeed, 7.6);
    }

    // 3. Forward radar against all other vehicles & the player on foot
    const radarCap = this.computeForwardRadarSpeed(v, allVehicles, playerPos);
    targetSpeed = Math.min(targetSpeed, radarCap);

    // 4. Smooth longitudinal acceleration / braking + brake light feedback
    const braking = targetSpeed < v.speed - 0.6 || targetSpeed < 0.25;
    if (v.speed < targetSpeed) {
      v.speed = Math.min(targetSpeed, v.speed + AI_ACCEL * stepDt);
    } else if (v.speed > targetSpeed) {
      v.speed = Math.max(targetSpeed, v.speed - AI_BRAKE * stepDt);
    }
    if (v.speed < 0.05 && targetSpeed < 0.05) {
      v.speed = 0;
    }

    v.car.taillightMat.emissiveIntensity = braking
      ? Math.max(v.baseTaillightIntensity * 1.55, 2.45)
      : v.baseTaillightIntensity;

    // 5. Advance along straight lane or Bezier intersection turn
    if (ai.phase === 'straight') {
      this.stepStraightPhase(v, ai, stepDt, allVehicles);
    } else {
      this.stepTurningPhase(v, ai, stepDt);
    }
  }

  private isIntersectionOccupiedByOther(
    interX: number,
    interZ: number,
    selfId: string,
    allVehicles: readonly TrafficVehicleProxy[]
  ): boolean {
    for (const other of allVehicles) {
      if (other.id === selfId || other.despawned) continue;
      if (Math.abs(other.x - interX) < 11.2 && Math.abs(other.z - interZ) < 11.2) {
        return true;
      }
    }
    return false;
  }

  private computeForwardRadarSpeed(
    v: TrafficVehicleProxy,
    allVehicles: readonly TrafficVehicleProxy[],
    playerPos?: THREE.Vector3
  ): number {
    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const rightX = Math.cos(v.yaw);
    const rightZ = -Math.sin(v.yaw);

    let maxAllowed = v.ai ? v.ai.cruiseSpeed : 12.0;

    for (const other of allVehicles) {
      if (other.id === v.id || other.despawned) continue;

      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const projFwd = dx * fwdX + dz * fwdZ;
      if (projFwd <= 0 || projFwd > LOOKAHEAD_DIST + other.halfLength) continue;

      const projRight = Math.abs(dx * rightX + dz * rightZ);
      const corridorHalfWidth = v.radius + other.radius + 0.55;
      if (projRight > corridorHalfWidth) continue;

      const bumperGap = projFwd - (v.halfLength + other.halfLength);
      if (bumperGap <= SAFE_STOP_GAP) {
        return 0;
      }
      const ratio = (bumperGap - SAFE_STOP_GAP) / (LOOKAHEAD_DIST - SAFE_STOP_GAP);
      const matched = Math.max(0, other.speed * 0.92 + ratio * 9.0);
      if (matched < maxAllowed) {
        maxAllowed = matched;
      }
    }

    // Pedestrian safety: stop politely if the player walks into the lane ahead
    if (playerPos) {
      const dx = playerPos.x - v.x;
      const dz = playerPos.z - v.z;
      const projFwd = dx * fwdX + dz * fwdZ;
      if (projFwd > 0 && projFwd < LOOKAHEAD_DIST * 0.85) {
        const projRight = Math.abs(dx * rightX + dz * rightZ);
        if (projRight < v.radius + 1.35) {
          const gap = projFwd - v.halfLength;
          if (gap <= PEDESTRIAN_STOP_GAP) {
            return 0;
          }
          const pedCap = ((gap - PEDESTRIAN_STOP_GAP) / (LOOKAHEAD_DIST * 0.85 - PEDESTRIAN_STOP_GAP)) * 9.0;
          if (pedCap < maxAllowed) {
            maxAllowed = pedCap;
          }
        }
      }
    }

    return maxAllowed;
  }

  private stepStraightPhase(
    v: TrafficVehicleProxy,
    ai: TrafficAgentState,
    stepDt: number,
    allVehicles: readonly TrafficVehicleProxy[]
  ): void {
    const dir = ai.dir;
    const { ox, oz } = getRightLaneOffset(dir);
    const laneTargetX = ROAD_CENTERS_X[ai.toIx] + ox;
    const laneTargetZ = ROAD_CENTERS_Z[ai.toIz] + oz;

    // Move along forward direction while gently snapping lateral drift back to lane center
    v.x += DIR_DX[dir] * v.speed * stepDt;
    v.z += DIR_DZ[dir] * v.speed * stepDt;

    if (DIR_DX[dir] === 0) {
      v.x = THREE.MathUtils.lerp(v.x, laneTargetX, Math.min(1, stepDt * 6));
    } else {
      v.z = THREE.MathUtils.lerp(v.z, laneTargetZ, Math.min(1, stepDt * 6));
    }

    const desiredYaw = DIR_YAW[dir];
    const yawDiff = normalizeAngleDelta(desiredYaw, v.yaw);
    v.yaw += yawDiff * Math.min(1, stepDt * 10);
    v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, 0, Math.min(1, stepDt * 8));

    // Check arrival at intersection entry point
    const distRemaining =
      (ROAD_CENTERS_X[ai.toIx] - v.x) * DIR_DX[dir] +
      (ROAD_CENTERS_Z[ai.toIz] - v.z) * DIR_DZ[dir];

    if (distRemaining <= INTERSECTION_ENTRY_DIST) {
      this.beginIntersectionTurn(v, ai, allVehicles);
    }
  }

  private beginIntersectionTurn(
    v: TrafficVehicleProxy,
    ai: TrafficAgentState,
    allVehicles: readonly TrafficVehicleProxy[]
  ): void {
    const ix = ai.toIx;
    const iz = ai.toIz;
    const key = intersectionKey(ix, iz);
    if (!this.intersectionLocks.has(key)) {
      this.intersectionLocks.set(key, v.id);
      ai.reservedIntersection = key;
    }

    // Gather valid outgoing neighbors (never U-turning back onto fromIx/fromIz)
    const candidates = this.candidateBuffer;
    candidates.length = 0;

    const neighbors: ReadonlyArray<readonly [number, number, CardinalDir]> = [
      [ix, iz + 1, 0],
      [ix + 1, iz, 1],
      [ix, iz - 1, 2],
      [ix - 1, iz, 3],
    ];

    for (const [nx, nz, ndir] of neighbors) {
      if (nx < 0 || nx >= ROAD_CENTERS_X.length || nz < 0 || nz >= ROAD_CENTERS_Z.length) continue;
      // Southern Nightclub extension (iz === 3) connects Central Ave (ix=1) and Ocean Drive (ix=2)
      if (nz === 3 && nx === 0) continue;
      if (nx === ai.fromIx && nz === ai.fromIz) continue;
      candidates.push({ ix: nx, iz: nz, dir: ndir });
    }

    // Prefer an exit lane that isn't immediately blocked by another car
    let chosen = candidates[Math.floor(Math.random() * candidates.length)];
    for (let attempt = 0; attempt < candidates.length; attempt++) {
      const c = candidates[(attempt + Math.floor(Math.random() * candidates.length)) % candidates.length];
      const exitLane = getRightLaneOffset(c.dir);
      const ex = ROAD_CENTERS_X[ix] + exitLane.ox + DIR_DX[c.dir] * INTERSECTION_ENTRY_DIST;
      const ez = ROAD_CENTERS_Z[iz] + exitLane.oz + DIR_DZ[c.dir] * INTERSECTION_ENTRY_DIST;
      let blocked = false;
      for (const other of allVehicles) {
        if (other.id === v.id || other.despawned) continue;
        if (Math.hypot(other.x - ex, other.z - ez) < 8.5) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        chosen = c;
        break;
      }
    }

    const interX = ROAD_CENTERS_X[ix];
    const interZ = ROAD_CENTERS_Z[iz];
    const inOff = getRightLaneOffset(ai.dir);
    const outOff = getRightLaneOffset(chosen.dir);

    // P0: current position on incoming lane
    const p0x = v.x;
    const p0z = v.z;
    // P2: exit point on outgoing right-hand lane
    const p2x = interX + outOff.ox + DIR_DX[chosen.dir] * INTERSECTION_ENTRY_DIST;
    const p2z = interZ + outOff.oz + DIR_DZ[chosen.dir] * INTERSECTION_ENTRY_DIST;

    // P1: control point at the intersection of incoming & outgoing lane lines
    let p1x: number;
    let p1z: number;
    if (chosen.dir === ai.dir) {
      // Straight through intersection
      p1x = (p0x + p2x) * 0.5;
      p1z = (p0z + p2z) * 0.5;
    } else if (DIR_DX[ai.dir] === 0) {
      // Incoming N/S (fixed X = interX + inOff.ox), outgoing E/W (fixed Z = interZ + outOff.oz)
      p1x = interX + inOff.ox;
      p1z = interZ + outOff.oz;
    } else {
      // Incoming E/W (fixed Z = interZ + inOff.oz), outgoing N/S (fixed X = interX + outOff.ox)
      p1x = interX + outOff.ox;
      p1z = interZ + inOff.oz;
    }

    const chord = Math.hypot(p2x - p0x, p2z - p0z);
    const poly = Math.hypot(p1x - p0x, p1z - p0z) + Math.hypot(p2x - p1x, p2z - p1z);

    ai.phase = 'turning';
    ai.turnT = 0;
    ai.turnLength = Math.max(4.0, (chord + poly) * 0.5);
    ai.p0x = p0x;
    ai.p0z = p0z;
    ai.p1x = p1x;
    ai.p1z = p1z;
    ai.p2x = p2x;
    ai.p2z = p2z;
    ai.nextToIx = chosen.ix;
    ai.nextToIz = chosen.iz;
    ai.nextDir = chosen.dir;
  }

  private stepTurningPhase(v: TrafficVehicleProxy, ai: TrafficAgentState, stepDt: number): void {
    ai.turnT += (v.speed * stepDt) / ai.turnLength;
    const t = Math.min(1, ai.turnT);
    const inv = 1 - t;

    // Quadratic Bezier position
    v.x = inv * inv * ai.p0x + 2 * inv * t * ai.p1x + t * t * ai.p2x;
    v.z = inv * inv * ai.p0z + 2 * inv * t * ai.p1z + t * t * ai.p2z;

    // Quadratic Bezier tangent for smooth heading & front wheel steering
    const tx = 2 * inv * (ai.p1x - ai.p0x) + 2 * t * (ai.p2x - ai.p1x);
    const tz = 2 * inv * (ai.p1z - ai.p0z) + 2 * t * (ai.p2z - ai.p1z);
    if (tx * tx + tz * tz > 1e-6) {
      const targetYaw = Math.atan2(tx, tz);
      const yawDelta = normalizeAngleDelta(targetYaw, v.yaw);
      v.yaw += yawDelta * Math.min(1, stepDt * 14);
      v.steerAngle = THREE.MathUtils.clamp(yawDelta * 2.2, -0.45, 0.45);
    }

    if (ai.turnT >= 1) {
      ai.fromIx = ai.toIx;
      ai.fromIz = ai.toIz;
      ai.toIx = ai.nextToIx;
      ai.toIz = ai.nextToIz;
      ai.dir = ai.nextDir;
      ai.phase = 'straight';
    }
  }
}
