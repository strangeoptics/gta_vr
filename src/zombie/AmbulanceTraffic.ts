import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import type { BuiltCar } from '../vehicles/CarBuilder';
import { updatePoliceLightbar, updateWheelSpinAndSteer } from '../vehicles/VehicleKit';
import { ROAD_CENTERS_X, ROAD_CENTERS_Z } from '../world/CityLayout';
import { buildAmbulance } from './AmbulanceBuilder';
import type { MinimapZombieMarker } from './ZombieTypes';

const MAX_PATROL_AMBULANCES = 2;
const LANE_OFFSET = 4.0;
const CRUISE_SPEED = 11.5;

interface AmbulanceAgent {
  built: BuiltCar;
  active: boolean;
  parked: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  nodeIx: number;
  nodeIz: number;
  prevIx: number;
  prevIz: number;
}

/**
 * Manages procedural PCFD Rescue '86 ambulances cruising the 3x3 city road grid
 * with flashing emergency lightbars + 1 abandoned roadside ambulance in later phases.
 * Zero per-frame allocations.
 */
export class AmbulanceTraffic {
  private readonly agents: AmbulanceAgent[] = [];
  private readonly parkedAmbulance: BuiltCar;
  private parkedActive = false;
  private readonly parkedPos = new THREE.Vector3(107.6, 0, -6.0);

  constructor(parent: THREE.Group) {
    const spawns: Array<[number, number, number, number]> = [
      [2, 0, 2, 1], // Ocean Drive heading South
      [0, 1, 1, 1], // Sunset Blvd heading East
    ];

    for (let i = 0; i < MAX_PATROL_AMBULANCES; i++) {
      const built = buildAmbulance(`EMS-0${i + 1}`);
      const [ix, iz, nextIx, nextIz] = spawns[i];
      const sx = ROAD_CENTERS_X[ix];
      const sz = ROAD_CENTERS_Z[iz];
      const yaw = Math.atan2(ROAD_CENTERS_X[nextIx] - sx, ROAD_CENTERS_Z[nextIz] - sz);

      built.root.position.set(sx, 0, sz);
      built.root.rotation.y = yaw;
      built.root.visible = false;
      parent.add(built.root);

      this.agents.push({
        built,
        active: false,
        parked: false,
        x: sx,
        z: sz,
        yaw,
        speed: CRUISE_SPEED,
        steerAngle: 0,
        nodeIx: nextIx,
        nodeIz: nextIz,
        prevIx: ix,
        prevIz: iz,
      });
    }

    // Abandoned roadside ambulance near Ocean Drive / Sunset Blvd (activated in Phase 3+)
    this.parkedAmbulance = buildAmbulance('EMS-09');
    this.parkedAmbulance.root.position.copy(this.parkedPos);
    this.parkedAmbulance.root.rotation.y = 0.24;
    this.parkedAmbulance.root.visible = false;
    parent.add(this.parkedAmbulance.root);
  }

  public setCounts(movingCount: number, parkedCount: number): void {
    const clampedMoving = Math.max(0, Math.min(MAX_PATROL_AMBULANCES, movingCount));
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const shouldBeActive = i < clampedMoving;
      a.active = shouldBeActive;
      a.built.root.visible = shouldBeActive;
    }
    this.parkedActive = parkedCount > 0;
    this.parkedAmbulance.root.visible = this.parkedActive;
  }

  public reset(): void {
    this.setCounts(0, 0);
  }

  public update(elapsed: number, dt: number): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.active) continue;

      const tx = ROAD_CENTERS_X[a.nodeIx];
      const tz = ROAD_CENTERS_Z[a.nodeIz];

      // Right-hand lane offset toward target
      const segDx = tx - ROAD_CENTERS_X[a.prevIx];
      const segDz = tz - ROAD_CENTERS_Z[a.prevIz];
      const segLen = Math.hypot(segDx, segDz) || 1;
      const laneOffX = (-segDz / segLen) * LANE_OFFSET;
      const laneOffZ = (segDx / segLen) * LANE_OFFSET;

      const aimX = tx + laneOffX;
      const aimZ = tz + laneOffZ;
      const dx = aimX - a.x;
      const dz = aimZ - a.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 6.5) {
        this.pickNextIntersection(a);
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        const deltaYaw = wrapAngle(desiredYaw - a.yaw);
        const maxTurn = 2.1 * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, deltaYaw));
        a.yaw = wrapAngle(a.yaw + turn);
        a.steerAngle = Math.max(-0.45, Math.min(0.45, deltaYaw * 0.7));
        a.x += Math.sin(a.yaw) * a.speed * dt;
        a.z += Math.cos(a.yaw) * a.speed * dt;
      }

      a.built.root.position.set(a.x, 0, a.z);
      a.built.root.rotation.y = a.yaw;
      updateWheelSpinAndSteer(a.built, a.speed, dt, 0.38, a.steerAngle);
      updatePoliceLightbar(a.built, true, elapsed + i * 0.35);
    }

    if (this.parkedActive) {
      updatePoliceLightbar(this.parkedAmbulance, true, elapsed * 0.7);
    }
  }

  private pickNextIntersection(a: AmbulanceAgent): void {
    const curIx = a.nodeIx;
    const curIz = a.nodeIz;
    const candidates: Array<[number, number]> = [];
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let i = 0; i < dirs.length; i++) {
      const nx = curIx + dirs[i][0];
      const nz = curIz + dirs[i][1];
      if (nx < 0 || nx >= ROAD_CENTERS_X.length) continue;
      // Stay within the main 3x3 city grid (iz 0..2)
      if (nz < 0 || nz > 2) continue;
      if (nx === a.prevIx && nz === a.prevIz) continue;
      candidates.push([nx, nz]);
    }
    const pick =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : [a.prevIx, a.prevIz];
    a.prevIx = curIx;
    a.prevIz = curIz;
    a.nodeIx = pick[0];
    a.nodeIz = pick[1];
  }

  /** Writes the closest active moving ambulance world position into `out`, or returns null. */
  public getNearestSirenSource(
    px: number,
    pz: number,
    out: THREE.Vector3
  ): { pos: THREE.Vector3; dist: number } | null {
    let bestDist = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.active) continue;
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    const best = this.agents[bestIdx];
    out.set(best.x, 2.3, best.z);
    return { pos: out, dist: bestDist };
  }

  public appendMinimapMarkers(out: MinimapZombieMarker[]): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.active) continue;
      out.push({
        x: a.x,
        z: a.z,
        alerted: true,
        archetype: 'walker',
        isAmbulance: true,
      });
    }
    if (this.parkedActive) {
      out.push({
        x: this.parkedPos.x,
        z: this.parkedPos.z,
        alerted: false,
        archetype: 'walker',
        isAmbulance: true,
      });
    }
  }
}
