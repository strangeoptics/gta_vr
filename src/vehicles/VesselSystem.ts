import * as THREE from 'three';
import { markAuditSkip } from '../engine/GeometryProvenance';
import type {
  DrivableVesselSpec,
  InputState,
  MinimapVesselMarker,
  TimeEra,
  VesselKind,
  VrSeatPose,
} from '../types';
import type { NetVesselState } from '../net/MultiplayerTypes';
import {
  VR_EYE_ABOVE_COCKPIT,
  VR_EYE_BEHIND_COCKPIT,
} from '../vr/VrCockpitSystem';
import {
  HARBOR_MAX_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  MARINA_MIN_Z,
  OCEAN_MAX_X,
  PIER_DECK_Y,
  PIER_END_X,
  PIER_HALF_WIDTH,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_PLATFORM_LENGTH,
  PIER_START_X,
  PIER_Z,
  WATERLINE_X,
  WATER_Y,
  getBeachSandHeight,
} from '../world/CityLayout';
import {
  COAST_START_Z,
  VILLA_PIER_DECK_Y,
  VILLA_PIER_FINGER_MAX_X,
  VILLA_PIER_FINGER_MAX_Z,
  VILLA_PIER_FINGER_MIN_X,
  VILLA_PIER_FINGER_MIN_Z,
  VILLA_PIER_HEAD_MAX_X,
  VILLA_PIER_HEAD_MAX_Z,
  VILLA_PIER_HEAD_MIN_X,
  VILLA_PIER_HEAD_MIN_Z,
  getSouthernCoastWaterlineX,
} from '../world/cliffcoast/CliffCoastLayout';
import {
  FINGER_PIER_DECK_Y,
  FINGER_PIER_END_X,
  FINGER_PIER_HALF_W,
  FINGER_PIER_START_X,
  FINGER_PIER_Z,
  HOOK_MOLE_DECK_Y,
  HOOK_MOLE_SEGMENTS,
  MAIN_MARINA_PIER_DECK_Y,
  MAIN_MARINA_PIER_END_X,
  MAIN_MARINA_PIER_HALF_W,
  MAIN_MARINA_PIER_START_X,
  MAIN_MARINA_PIER_Z,
  OUTER_MOLE_DECK_Y,
  OUTER_MOLE_LIGHTHOUSE,
  OUTER_MOLE_SEGMENTS,
  PONTOON_DECK_Y,
  PONTOON_END_XS,
  PONTOON_HALF_W,
  PONTOON_ZS,
} from '../world/harbor/HarborLayout';

interface ManagedVessel {
  readonly spec: DrivableVesselSpec;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  rudderAngle: number;
  pitch: number;
  roll: number;
  phase: number;
  mooredAtHome: boolean;
  wakeTimer: number;
}

interface WakeRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface DockLandingSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface MarineRectObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const WAKE_POOL_SIZE = 56;
const WATER_DRAG = 1.65;
const WATER_BRAKE_DECEL = 14.5;

const STATIC_PIER_OBSTACLES: readonly MarineRectObstacle[] = [
  // Main Marina Pier
  {
    minX: MAIN_MARINA_PIER_START_X,
    maxX: MAIN_MARINA_PIER_END_X + 0.3,
    minZ: MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W - 0.25,
    maxZ: MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W + 0.25,
  },
  // 3 Floating Pontoons
  {
    minX: HARBOR_QUAY_X,
    maxX: PONTOON_END_XS[0] + 0.2,
    minZ: PONTOON_ZS[0] - PONTOON_HALF_W - 0.15,
    maxZ: PONTOON_ZS[0] + PONTOON_HALF_W + 0.15,
  },
  {
    minX: HARBOR_QUAY_X,
    maxX: PONTOON_END_XS[1] + 0.2,
    minZ: PONTOON_ZS[1] - PONTOON_HALF_W - 0.15,
    maxZ: PONTOON_ZS[1] + PONTOON_HALF_W + 0.15,
  },
  {
    minX: HARBOR_QUAY_X,
    maxX: PONTOON_END_XS[2] + 0.2,
    minZ: PONTOON_ZS[2] - PONTOON_HALF_W - 0.15,
    maxZ: PONTOON_ZS[2] + PONTOON_HALF_W + 0.15,
  },
  // Separating Industrial Finger Pier
  {
    minX: FINGER_PIER_START_X,
    maxX: FINGER_PIER_END_X + 0.3,
    minZ: FINGER_PIER_Z - FINGER_PIER_HALF_W - 0.2,
    maxZ: FINGER_PIER_Z + FINGER_PIER_HALF_W + 0.2,
  },
  // Palm Beach Wooden Pier walkway & wide ocean-end platform
  {
    minX: PIER_START_X - 2.0,
    maxX: PIER_END_X - PIER_PLATFORM_LENGTH + 0.4,
    minZ: PIER_Z - PIER_HALF_WIDTH - 0.3,
    maxZ: PIER_Z + PIER_HALF_WIDTH + 0.3,
  },
  {
    minX: PIER_END_X - PIER_PLATFORM_LENGTH - 0.3,
    maxX: PIER_END_X + 0.4,
    minZ: PIER_Z - PIER_PLATFORM_HALF_WIDTH - 0.3,
    maxZ: PIER_Z + PIER_PLATFORM_HALF_WIDTH + 0.3,
  },
  // Cliffside Villa Private Ocean Boat Pier (Head & 28m Mooring Finger)
  {
    minX: VILLA_PIER_HEAD_MIN_X - 0.3,
    maxX: VILLA_PIER_HEAD_MAX_X + 0.25,
    minZ: VILLA_PIER_HEAD_MIN_Z - 0.25,
    maxZ: VILLA_PIER_HEAD_MAX_Z + 0.25,
  },
  {
    minX: VILLA_PIER_FINGER_MIN_X - 0.25,
    maxX: VILLA_PIER_FINGER_MAX_X + 0.25,
    minZ: VILLA_PIER_FINGER_MIN_Z - 0.25,
    maxZ: VILLA_PIER_FINGER_MAX_Z + 0.25,
  },
];

function buildSafeDockLandingSpots(): DockLandingSpot[] {
  const spots: DockLandingSpot[] = [];

  // 1. Floating Pontoons 1, 2 & 3
  for (let i = 0; i < PONTOON_ZS.length; i++) {
    const pz = PONTOON_ZS[i];
    for (let x = HARBOR_QUAY_X + 8; x <= PONTOON_END_XS[i] - 2; x += 8) {
      spots.push({ x, y: PONTOON_DECK_Y, z: pz, yaw: -Math.PI * 0.5 });
    }
  }
  // 2. Main Marina Pier
  for (let x = MAIN_MARINA_PIER_START_X + 8; x <= MAIN_MARINA_PIER_END_X - 3; x += 9) {
    spots.push({ x, y: MAIN_MARINA_PIER_DECK_Y, z: MAIN_MARINA_PIER_Z, yaw: -Math.PI * 0.5 });
  }
  // 3. Separating Finger Pier
  for (let x = FINGER_PIER_START_X + 6; x <= FINGER_PIER_END_X - 3; x += 9) {
    spots.push({ x, y: FINGER_PIER_DECK_Y, z: FINGER_PIER_Z, yaw: -Math.PI * 0.5 });
  }
  // 4. Cargo Port Quay & Marina Promenade
  for (let z = HARBOR_MIN_Z + 14; z <= MARINA_MIN_Z - 10; z += 14) {
    spots.push({ x: HARBOR_QUAY_X - 2.6, y: 0, z, yaw: -Math.PI * 0.5 });
  }
  for (let z = MARINA_MIN_Z + 6; z <= HARBOR_MAX_Z - 8; z += 14) {
    spots.push({ x: HARBOR_QUAY_X - 2.6, y: 0.22, z, yaw: -Math.PI * 0.5 });
  }
  // 5. Outer Breakwater Mole & Lighthouse Bastion
  for (let sIdx = 0; sIdx < OUTER_MOLE_SEGMENTS.length; sIdx++) {
    const seg = OUTER_MOLE_SEGMENTS[sIdx];
    const topY = OUTER_MOLE_DECK_Y - sIdx * 0.016;
    spots.push({
      x: (seg.x0 + seg.x1) * 0.5,
      y: topY,
      z: (seg.z0 + seg.z1) * 0.5,
      yaw: 0,
    });
  }
  spots.push({
    x: OUTER_MOLE_LIGHTHOUSE.x - 3.2,
    y: 1.16,
    z: OUTER_MOLE_LIGHTHOUSE.z - 3.2,
    yaw: Math.PI,
  });
  // 6. Hook Breakwater
  spots.push({ x: 184.0, y: HOOK_MOLE_DECK_Y, z: -130.5, yaw: -Math.PI * 0.5 });
  spots.push({ x: 225.0, y: HOOK_MOLE_DECK_Y - 0.02, z: -137.0, yaw: -Math.PI * 0.5 });

  // 7. Palm Pier & Palm Beach Shoreline
  for (let x = Math.max(PIER_START_X + 6, WATERLINE_X - 4); x <= PIER_END_X - 3; x += 10) {
    spots.push({ x, y: PIER_DECK_Y, z: PIER_Z, yaw: -Math.PI * 0.5 });
  }
  for (let z = -118; z <= 118; z += 16) {
    if (Math.abs(z - PIER_Z) < 8) continue;
    const bx = WATERLINE_X - 5.0;
    spots.push({ x: bx, y: getBeachSandHeight(bx, z), z, yaw: -Math.PI * 0.5 });
  }
  // 8. Cliffside Villa Private Ocean Boat Pier
  for (let z = VILLA_PIER_FINGER_MIN_Z + 2; z <= VILLA_PIER_HEAD_MAX_Z - 2; z += 7) {
    spots.push({
      x: VILLA_PIER_FINGER_MAX_X - 1.6,
      y: VILLA_PIER_DECK_Y,
      z,
      yaw: -Math.PI * 0.5,
    });
  }

  return spots;
}

export interface VesselUpdateCallbacks {
  onHorn?: (kind: VesselKind) => void;
}

/**
 * Arcade & simulation naval piloting system for all 10 Harbor vessels
 * (6 Motor Yachts, 2 Sailboats, 44m Superyacht, and 78m Container Cargo Ship):
 * - Smooth water acceleration, coasting drag, bow-thruster low-speed turning & rudder banking
 * - Multi-circle hull collision against piers, pontoons, angled breakwaters, coastline & other ships
 * - Pooled zero-allocation whitewater wake foam rings
 * - Safe dock/shore disembarking (or automatic return-to-berth from open ocean)
 */
export class VesselSystem {
  private readonly vessels: ManagedVessel[] = [];
  private readonly landingSpots: readonly DockLandingSpot[];
  private activeVessel: ManagedVessel | null = null;
  private currentEra: TimeEra = '1986';
  private vrSeatYOffset = 0;
  private prevHornKeyDown = false;

  // Pooled whitewater wake VFX (zero runtime allocations)
  private readonly wakeGroup = new THREE.Group();
  private readonly wakePool: WakeRing[] = [];
  private wakeCursor = 0;

  // Camera state (zero runtime allocations)
  private readonly camTargetPos = new THREE.Vector3();
  private readonly camPosSmoothed = new THREE.Vector3();
  private readonly camLookAt = new THREE.Vector3();
  private camInitialized = false;

  // Minimap marker pool
  private readonly minimapPool: MinimapVesselMarker[] = [];
  private readonly activeMinimapMarkers: MinimapVesselMarker[] = [];

  // Reusable collision scratch
  private readonly pushScratch = { hit: false, px: 0, pz: 0 };
  private readonly remoteControlledIds = new Set<string>();
  private readonly vesselById = new Map<string, ManagedVessel>();

  constructor(scene: THREE.Scene, specs: readonly DrivableVesselSpec[] = []) {
    this.landingSpots = buildSafeDockLandingSpots();

    this.wakeGroup.name = 'VesselWakeFoamPool';
    markAuditSkip(this.wakeGroup);
    scene.add(this.wakeGroup);

    const ringGeo = new THREE.RingGeometry(0.35, 1.0, 14);
    ringGeo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < WAKE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6f4f8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.wakeGroup.add(mesh);
      this.wakePool.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 1.8,
        startScale: 1,
        endScale: 3,
      });
    }

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      this.vessels.push({
        spec,
        x: spec.homeX,
        z: spec.homeZ,
        yaw: spec.homeYaw,
        speed: 0,
        rudderAngle: 0,
        pitch: 0,
        roll: 0,
        phase: i * 0.85,
        mooredAtHome: true,
        wakeTimer: 0,
      });
    }
  }

  public isPiloting(): boolean {
    return this.activeVessel !== null;
  }

  public getActiveVessel(): DrivableVesselSpec | null {
    return this.activeVessel ? this.activeVessel.spec : null;
  }

  public getSpeedKmh(): number {
    if (!this.activeVessel) return 0;
    return Math.round(Math.abs(this.activeVessel.speed) * 3.6);
  }

  public getActiveRudderAngle(): number {
    return this.activeVessel ? this.activeVessel.rudderAngle : 0;
  }

  public getEngineLoad(): { active: boolean; speedRatio: number; throttle: number } {
    if (!this.activeVessel) {
      return { active: false, speedRatio: 0, throttle: 0 };
    }
    const v = this.activeVessel;
    const ratio = Math.min(1, Math.abs(v.speed) / Math.max(8, v.spec.maxForwardSpeed));
    const pitchScale = v.spec.kind === 'cargo' ? 0.42 : v.spec.kind === 'superyacht' ? 0.62 : 0.85;
    return {
      active: true,
      speedRatio: ratio * pitchScale,
      throttle: Math.abs(v.speed) > 0.25 ? 1 : 0.2,
    };
  }

  public setEra(era: TimeEra): void {
    this.currentEra = era;
    const show = era === '1986';
    this.wakeGroup.visible = show;
    for (let i = 0; i < this.vessels.length; i++) {
      this.vessels[i].spec.root.visible = show;
    }
  }

  public resetAll(): void {
    this.activeVessel = null;
    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      v.x = v.spec.homeX;
      v.z = v.spec.homeZ;
      v.yaw = v.spec.homeYaw;
      v.speed = 0;
      v.rudderAngle = 0;
      v.pitch = 0;
      v.roll = 0;
      v.mooredAtHome = true;
      v.spec.setMooredAtHome?.(true);
      v.spec.root.position.set(v.x, WATER_Y, v.z);
      v.spec.root.rotation.set(0, v.yaw, 0);
    }
    for (let i = 0; i < this.wakePool.length; i++) {
      this.wakePool[i].active = false;
      this.wakePool[i].mesh.visible = false;
    }
  }

  /**
   * Finds the closest boardable ship/boat when the player is on foot near one of its boarding points.
   */
  public getNearestBoardable(playerPos: THREE.Vector3): DrivableVesselSpec | null {
    if (this.activeVessel || this.currentEra !== '1986') return null;

    let best: ManagedVessel | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      if (this.remoteControlledIds.has(v.spec.id)) continue;
      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);

      for (let b = 0; b < v.spec.boardOffsets.length; b++) {
        const off = v.spec.boardOffsets[b];
        // Transform local offset (x = right/stbd, z = fwd/bow) to world
        const wx = v.x + off.x * cosY + off.z * sinY;
        const wy = WATER_Y + off.y;
        const wz = v.z - off.x * sinY + off.z * cosY;

        const dx = playerPos.x - wx;
        const dz = playerPos.z - wz;
        const dy = Math.abs(playerPos.y - wy);
        const dSq = dx * dx + dz * dz;
        if (dy <= 3.6 && dSq <= off.radius * off.radius && dSq < bestDistSq) {
          bestDistSq = dSq;
          best = v;
        }
      }
    }
    return best ? best.spec : null;
  }

  public boardVessel(spec: DrivableVesselSpec, currentCameraPos: THREE.Vector3): boolean {
    const target = this.vessels.find((v) => v.spec.id === spec.id);
    if (!target) return false;

    if (target.mooredAtHome) {
      target.mooredAtHome = false;
      target.spec.setMooredAtHome?.(false);
    }
    this.activeVessel = target;
    this.camPosSmoothed.copy(currentCameraPos);
    this.camInitialized = true;
    return true;
  }

  /**
   * Returns whether the currently piloted vessel is close enough to a dock/pier/mole/beach
   * to step directly ashore, or whether [F] will moor it back at its home harbor berth.
   */
  public hasNearbyShoreExit(): boolean {
    const v = this.activeVessel;
    if (!v) return false;
    return this.findNearestShoreSpot(v) !== null;
  }

  private findNearestShoreSpot(v: ManagedVessel): DockLandingSpot | null {
    const maxReach = v.spec.draftRadius + 10.5;
    const maxReachSq = maxReach * maxReach;
    let best: DockLandingSpot | null = null;
    let bestDSq = Infinity;

    // Check 3 hull stations (bow, mid, stern) so even a 78m ship can disembark from bow or stern!
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const span = v.spec.length * 0.34;

    for (let i = 0; i < this.landingSpots.length; i++) {
      const s = this.landingSpots[i];
      for (let st = -1; st <= 1; st++) {
        const hx = v.x + sinY * (st * span);
        const hz = v.z + cosY * (st * span);
        const dSq = (s.x - hx) ** 2 + (s.z - hz) ** 2;
        if (dSq <= maxReachSq && dSq < bestDSq) {
          bestDSq = dSq;
          best = s;
        }
      }
    }
    return best;
  }

  public exitVessel(): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    returnedToBerth: boolean;
    vesselName: string;
  } | null {
    const v = this.activeVessel;
    if (!v) return null;
    if (Math.abs(v.speed) >= 6.5) return null;

    this.activeVessel = null;
    v.speed = 0;
    v.rudderAngle = 0;

    // If Superyacht or Cargo Ship is within 34m of its home berth, snap cleanly back to home moorings!
    const homeDist = Math.hypot(v.x - v.spec.homeX, v.z - v.spec.homeZ);
    const snapHome =
      ((v.spec.kind === 'superyacht' || v.spec.kind === 'cargo') && homeDist <= 34.0) ||
      this.findNearestShoreSpot(v) === null;

    if (snapHome) {
      v.x = v.spec.homeX;
      v.z = v.spec.homeZ;
      v.yaw = v.spec.homeYaw;
      v.pitch = 0;
      v.roll = 0;
      v.mooredAtHome = true;
      v.spec.setMooredAtHome?.(true);
      v.spec.root.position.set(v.x, WATER_Y, v.z);
      v.spec.root.rotation.set(0, v.yaw, 0);

      const exit = v.spec.homeDockExit;
      return {
        x: exit.x,
        y: exit.y,
        z: exit.z,
        yaw: exit.yaw,
        returnedToBerth: homeDist > 12.0,
        vesselName: v.spec.name,
      };
    }

    const shore = this.findNearestShoreSpot(v)!;
    return {
      x: shore.x,
      y: shore.y,
      z: shore.z,
      yaw: shore.yaw,
      returnedToBerth: false,
      vesselName: v.spec.name,
    };
  }

  public getActiveVesselNetState(out: NetVesselState): boolean {
    const v = this.activeVessel;
    if (!v) return false;
    out.id = v.spec.id;
    out.x = v.x;
    out.z = v.z;
    out.yaw = v.yaw;
    out.speed = v.speed;
    out.rudderAngle = v.rudderAngle;
    out.pitch = v.pitch;
    out.roll = v.roll;
    out.height = v.spec.helmOffset.y + 1.8;
    return true;
  }

  public syncRemoteVessels(remoteVessels: readonly NetVesselState[]): void {
    this.remoteControlledIds.clear();
    if (remoteVessels.length === 0) return;

    if (this.vesselById.size !== this.vessels.length) {
      this.vesselById.clear();
      for (let i = 0; i < this.vessels.length; i++) {
        this.vesselById.set(this.vessels[i].spec.id, this.vessels[i]);
      }
    }

    for (let i = 0; i < remoteVessels.length; i++) {
      const rv = remoteVessels[i];
      const v = this.vesselById.get(rv.id);
      if (!v || v === this.activeVessel) continue;

      this.remoteControlledIds.add(v.spec.id);
      if (v.mooredAtHome) {
        v.mooredAtHome = false;
        v.spec.setMooredAtHome?.(false);
      }
      v.x = rv.x;
      v.z = rv.z;
      v.yaw = rv.yaw;
      v.speed = rv.speed;
      v.rudderAngle = rv.rudderAngle;
      v.pitch = rv.pitch;
      v.roll = rv.roll;
    }
  }

  public getMinimapMarkers(): readonly MinimapVesselMarker[] {
    this.activeMinimapMarkers.length = 0;
    if (this.currentEra !== '1986') return this.activeMinimapMarkers;

    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      let m = this.minimapPool[i];
      if (!m) {
        m = { x: 0, z: 0, yaw: 0, length: 12, beam: 4, active: false, kind: 'yacht' };
        this.minimapPool.push(m);
      }
      m.x = v.x;
      m.z = v.z;
      m.yaw = v.yaw;
      m.length = v.spec.length;
      m.beam = v.spec.beam;
      m.active = v === this.activeVessel;
      m.kind = v.spec.kind;
      this.activeMinimapMarkers.push(m);
    }
    return this.activeMinimapMarkers;
  }

  private spawnWakeRing(x: number, z: number, startScale: number, endScale: number, maxAge: number): void {
    const slot = this.wakePool[this.wakeCursor];
    this.wakeCursor = (this.wakeCursor + 1) % WAKE_POOL_SIZE;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.mesh.position.set(x, WATER_Y + 0.06, z);
    slot.mesh.scale.setScalar(startScale);
    slot.mat.opacity = 0.52;
    slot.mesh.visible = true;
  }

  private updateWakePool(dt: number): void {
    for (let i = 0; i < WAKE_POOL_SIZE; i++) {
      const w = this.wakePool[i];
      if (!w.active) continue;
      w.age += dt;
      if (w.age >= w.maxAge) {
        w.active = false;
        w.mesh.visible = false;
        continue;
      }
      const u = w.age / w.maxAge;
      w.mesh.scale.setScalar(w.startScale + (w.endScale - w.startScale) * u);
      w.mat.opacity = 0.48 * (1 - u) * (1 - u);
    }
  }

  private circleVsRect2D(cx: number, cz: number, r: number, rect: MarineRectObstacle): boolean {
    const closestX = Math.max(rect.minX, Math.min(rect.maxX, cx));
    const closestZ = Math.max(rect.minZ, Math.min(rect.maxZ, cz));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq >= r * r) return false;

    if (dSq > 1e-6) {
      const dist = Math.sqrt(dSq);
      const overlap = r - dist;
      this.pushScratch.px = (dx / dist) * overlap;
      this.pushScratch.pz = (dz / dist) * overlap;
    } else {
      this.pushScratch.px = r;
      this.pushScratch.pz = 0;
    }
    this.pushScratch.hit = true;
    return true;
  }

  private circleVsSegment2D(
    cx: number,
    cz: number,
    r: number,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    segHalfWidth: number
  ): boolean {
    const sx = x1 - x0;
    const sz = z1 - z0;
    const lenSq = sx * sx + sz * sz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((cx - x0) * sx + (cz - z0) * sz) / lenSq)) : 0;
    const closestX = x0 + sx * t;
    const closestZ = z0 + sz * t;
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const minDist = r + segHalfWidth;
    const dSq = dx * dx + dz * dz;
    if (dSq >= minDist * minDist) return false;

    const dist = Math.max(0.001, Math.sqrt(dSq));
    const overlap = minDist - dist;
    this.pushScratch.px = (dx / dist) * overlap;
    this.pushScratch.pz = (dz / dist) * overlap;
    this.pushScratch.hit = true;
    return true;
  }

  private resolveMarineCollisions(v: ManagedVessel): void {
    const r = v.spec.draftRadius;
    const stationSpan = Math.max(1.0, v.spec.length * 0.34);

    for (let iter = 0; iter < 3; iter++) {
      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);
      let collided = false;

      // Test Bow (+1), Midship (0), and Stern (-1) hull circles
      for (let st = -1; st <= 1; st++) {
        const cx = v.x + sinY * (st * stationSpan);
        const cz = v.z + cosY * (st * stationSpan);

        // 1. Western Coastline (Harbor Quay vs. Palm Beach Shoreline)
        const minWaterX =
          cz < HARBOR_MAX_Z - 1.2
            ? HARBOR_QUAY_X + 0.5
            : cz > COAST_START_Z
              ? getSouthernCoastWaterlineX(cz) + 3.0
              : WATERLINE_X - 1.0;
        if (cx - r < minWaterX) {
          v.x += minWaterX - (cx - r);
          collided = true;
        }
        if (cx + r > OCEAN_MAX_X - 28) {
          v.x -= cx + r - (OCEAN_MAX_X - 28);
          collided = true;
        }
        if (cz - r < HARBOR_MIN_Z + 2.5 && cx < 205) {
          v.z += HARBOR_MIN_Z + 2.5 - (cz - r);
          collided = true;
        }
        if (cz - r < -620) v.z += -620 - (cz - r);
        if (cz + r > 620) v.z -= cz + r - 620;

        // 2. Piers & Pontoons
        for (let p = 0; p < STATIC_PIER_OBSTACLES.length; p++) {
          if (this.circleVsRect2D(cx, cz, r, STATIC_PIER_OBSTACLES[p])) {
            v.x += this.pushScratch.px;
            v.z += this.pushScratch.pz;
            collided = true;
          }
        }

        // 3. Curved Hook Breakwater & 215m Outer Breakwater Mole + Lighthouse Bastion
        for (let m = 0; m < HOOK_MOLE_SEGMENTS.length; m++) {
          const seg = HOOK_MOLE_SEGMENTS[m];
          if (this.circleVsSegment2D(cx, cz, r, seg.x0, seg.z0, seg.x1, seg.z1, seg.width * 0.5 + 1.0)) {
            v.x += this.pushScratch.px;
            v.z += this.pushScratch.pz;
            collided = true;
          }
        }
        for (let m = 0; m < OUTER_MOLE_SEGMENTS.length; m++) {
          const seg = OUTER_MOLE_SEGMENTS[m];
          if (this.circleVsSegment2D(cx, cz, r, seg.x0, seg.z0, seg.x1, seg.z1, seg.width * 0.5 + 1.2)) {
            v.x += this.pushScratch.px;
            v.z += this.pushScratch.pz;
            collided = true;
          }
        }
        // Lighthouse Circular Sea-Bastion
        const dlx = cx - OUTER_MOLE_LIGHTHOUSE.x;
        const dlz = cz - OUTER_MOLE_LIGHTHOUSE.z;
        const lhMinR = r + 7.6;
        const dlSq = dlx * dlx + dlz * dlz;
        if (dlSq < lhMinR * lhMinR && dlSq > 1e-6) {
          const dist = Math.sqrt(dlSq);
          v.x += (dlx / dist) * (lhMinR - dist);
          v.z += (dlz / dist) * (lhMinR - dist);
          collided = true;
        }

        // 4. Other Moored / Floating Vessels
        for (let o = 0; o < this.vessels.length; o++) {
          const other = this.vessels[o];
          if (other === v) continue;
          const oSin = Math.sin(other.yaw);
          const oCos = Math.cos(other.yaw);
          const oSpan = other.spec.length * 0.34;
          const minSep = r + other.spec.draftRadius + 0.35;
          const minSepSq = minSep * minSep;

          for (let ost = -1; ost <= 1; ost++) {
            const ox = other.x + oSin * (ost * oSpan);
            const oz = other.z + oCos * (ost * oSpan);
            const dx = cx - ox;
            const dz = cz - oz;
            const dSq = dx * dx + dz * dz;
            if (dSq < minSepSq && dSq > 1e-6) {
              const dist = Math.sqrt(dSq);
              v.x += (dx / dist) * (minSep - dist);
              v.z += (dz / dist) * (minSep - dist);
              collided = true;
            }
          }
        }
      }

      if (collided) {
        v.speed *= 0.86;
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    callbacks?: VesselUpdateCallbacks,
    vrRig?: THREE.Group,
    vrSeatPose?: VrSeatPose
  ): void {
    if (this.currentEra !== '1986') return;
    const stepDt = Math.min(dt, 0.05);

    this.updateWakePool(stepDt);

    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      const isActive = v === this.activeVessel;
      const isRemoteControlled = !isActive && this.remoteControlledIds.has(v.spec.id);

      if (isActive) {
        // Maritime Horn on [Shift]
        if (input.sprint && !this.prevHornKeyDown) {
          callbacks?.onHorn?.(v.spec.kind);
        }
        this.prevHornKeyDown = input.sprint;

        const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        const steerInput =
          input.steerAnalog !== undefined
            ? THREE.MathUtils.clamp(input.steerAnalog, -1, 1)
            : (input.left ? 1 : 0) - (input.right ? 1 : 0);

        if (throttle > 0) {
          v.speed += (v.speed < 0 ? WATER_BRAKE_DECEL : v.spec.accel) * stepDt;
        } else if (throttle < 0) {
          v.speed -= (v.speed > 0.4 ? WATER_BRAKE_DECEL : v.spec.accel * 0.65) * stepDt;
        } else {
          const drag = WATER_DRAG * stepDt * (1 + Math.abs(v.speed) * 0.08);
          v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
        }

        if (input.handbrake) {
          const brake = WATER_BRAKE_DECEL * stepDt;
          v.speed = Math.abs(v.speed) <= brake ? 0 : v.speed - Math.sign(v.speed) * brake;
        }

        v.speed = THREE.MathUtils.clamp(v.speed, v.spec.maxReverseSpeed, v.spec.maxForwardSpeed);

        v.rudderAngle = THREE.MathUtils.lerp(v.rudderAngle, steerInput, Math.min(1, stepDt * 5.5));
        // Realistic rudder authority + gentle bow-thruster turn capability in tight marina slips!
        const speedTurn = Math.min(1, Math.abs(v.speed) / 4.2);
        const bowThruster = 0.28;
        const revSign = v.speed < -0.35 ? -1 : 1;
        v.yaw += v.rudderAngle * v.spec.turnRate * Math.max(bowThruster, speedTurn) * revSign * stepDt;

        if (Math.abs(v.speed) > 0.01) {
          v.x += Math.sin(v.yaw) * v.speed * stepDt;
          v.z += Math.cos(v.yaw) * v.speed * stepDt;
          this.resolveMarineCollisions(v);
        }

        // Dynamic planing bow-up pitch & turn banking / sailboat heel
        const speedFrac = Math.max(0, v.speed) / v.spec.maxForwardSpeed;
        const maxNoseUp =
          v.spec.kind === 'yacht' ? -0.095 : v.spec.kind === 'sailboat' ? -0.025 : -0.018;
        const maxBank =
          v.spec.kind === 'yacht' ? 0.14 : v.spec.kind === 'sailboat' ? -0.16 : 0.035;
        const targetPitch = speedFrac * maxNoseUp;
        const targetRoll = -v.rudderAngle * speedFrac * maxBank;
        v.pitch = THREE.MathUtils.lerp(v.pitch, targetPitch, Math.min(1, stepDt * 4.0));
        v.roll = THREE.MathUtils.lerp(v.roll, targetRoll, Math.min(1, stepDt * 4.0));

        // Spawn whitewater stern & bow wake foam while underway
        if (Math.abs(v.speed) > 1.8) {
          v.wakeTimer -= stepDt;
          if (v.wakeTimer <= 0) {
            v.wakeTimer = v.spec.kind === 'cargo' ? 0.16 : 0.085;
            const sinY = Math.sin(v.yaw);
            const cosY = Math.cos(v.yaw);
            const sternDist = v.spec.length * 0.46;
            const baseScale = Math.max(0.9, v.spec.beam * 0.34);
            this.spawnWakeRing(
              v.x - sinY * sternDist,
              v.z - cosY * sternDist,
              baseScale,
              baseScale * 3.4,
              v.spec.kind === 'cargo' ? 2.6 : 1.75
            );
          }
        }
      } else if (isRemoteControlled) {
        // Remote player piloting this vessel: spawn wake foam while underway
        if (Math.abs(v.speed) > 1.8) {
          v.wakeTimer -= stepDt;
          if (v.wakeTimer <= 0) {
            v.wakeTimer = v.spec.kind === 'cargo' ? 0.16 : 0.085;
            const sinY = Math.sin(v.yaw);
            const cosY = Math.cos(v.yaw);
            const sternDist = v.spec.length * 0.46;
            const baseScale = Math.max(0.9, v.spec.beam * 0.34);
            this.spawnWakeRing(
              v.x - sinY * sternDist,
              v.z - cosY * sternDist,
              baseScale,
              baseScale * 3.4,
              v.spec.kind === 'cargo' ? 2.6 : 1.75
            );
          }
        }
      } else {
        // Coasting / moored idle damping
        if (Math.abs(v.speed) > 0.01) {
          const drag = WATER_DRAG * 1.5 * stepDt;
          v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
          v.x += Math.sin(v.yaw) * v.speed * stepDt;
          v.z += Math.cos(v.yaw) * v.speed * stepDt;
          this.resolveMarineCollisions(v);
        }
        v.pitch = THREE.MathUtils.lerp(v.pitch, 0, Math.min(1, stepDt * 3.0));
        v.roll = THREE.MathUtils.lerp(v.roll, 0, Math.min(1, stepDt * 3.0));
      }

      // Gentle ambient wave bobbing (stays completely still for moored walkable Superyacht!)
      const isMooredWalkable = v.mooredAtHome && (v.spec.kind === 'superyacht' || v.spec.kind === 'cargo');
      const bobAmp = isMooredWalkable ? 0 : v.spec.kind === 'cargo' ? 0.025 : 0.05;
      const rollWaveAmp = isMooredWalkable ? 0 : v.spec.kind === 'cargo' ? 0.006 : 0.022;
      const t = elapsed * 1.12 + v.phase;
      const waveY = Math.sin(t) * bobAmp;
      const waveRoll = Math.sin(t * 0.85 + 0.7) * rollWaveAmp;
      const wavePitch = isMooredWalkable ? 0 : Math.cos(t * 0.72) * (bobAmp * 0.3);

      v.spec.root.position.set(v.x, WATER_Y + waveY, v.z);
      v.spec.root.rotation.order = 'YXZ';
      v.spec.root.rotation.set(v.pitch + wavePitch, v.yaw, v.roll + waveRoll);
    }

    if (this.activeVessel) {
      if (vrRig) {
        this.updateVrHelmRig(this.activeVessel, vrRig, vrSeatPose);
      } else {
        this.updateChaseCamera(stepDt, this.activeVessel, camera);
      }
    }
  }

  public setVrSeatYOffset(offset: number): void {
    this.vrSeatYOffset = THREE.MathUtils.clamp(offset, -0.45, 0.45);
  }

  /**
   * Writes the world-space helm-wheel center of the active vessel into `posOut`
   * and returns its yaw & pitch (zero allocations).
   */
  public getActiveVrCockpitTransform(
    posOut: THREE.Vector3
  ): { yaw: number; pitch: number } | null {
    const v = this.activeVessel;
    if (!v) return null;
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const off = v.spec.helmOffset;
    const cockpitZ = off.z + VR_EYE_BEHIND_COCKPIT;
    posOut.set(
      v.x + off.x * cosY + cockpitZ * sinY,
      WATER_Y + off.y + 1.52 - VR_EYE_ABOVE_COCKPIT,
      v.z - off.x * sinY + cockpitZ * cosY
    );
    return { yaw: v.yaw, pitch: 0 };
  }

  private updateVrHelmRig(
    v: ManagedVessel,
    vrRig: THREE.Group,
    vrSeatPose?: VrSeatPose
  ): void {
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const off = v.spec.helmOffset;

    const anchorX = vrSeatPose?.anchorX ?? 0;
    const anchorZ = vrSeatPose?.anchorZ ?? 0;
    const anchorYaw = vrSeatPose?.anchorYaw ?? 0;
    const liveHeadY = vrSeatPose?.liveHeadY ?? 1.5;

    const rigYaw = v.yaw + Math.PI - anchorYaw;
    const cosR = Math.cos(rigYaw);
    const sinR = Math.sin(rigYaw);
    const offX = anchorX * cosR + anchorZ * sinR;
    const offZ = -anchorX * sinR + anchorZ * cosR;

    const cockpitY = WATER_Y + off.y + 1.52 - VR_EYE_ABOVE_COCKPIT;
    const targetEyeX = v.x + off.x * cosY + off.z * sinY;
    const targetEyeZ = v.z - off.x * sinY + off.z * cosY;
    const targetEyeY = cockpitY + VR_EYE_ABOVE_COCKPIT;

    vrRig.position.set(
      targetEyeX - offX,
      targetEyeY - liveHeadY + this.vrSeatYOffset,
      targetEyeZ - offZ
    );
    vrRig.rotation.y = rigYaw;
  }

  private updateChaseCamera(dt: number, v: ManagedVessel, camera: THREE.PerspectiveCamera): void {
    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const speedBoost = Math.min(3.5, Math.abs(v.speed) * 0.12);
    const dist = v.spec.chaseDist + speedBoost;
    const height = v.spec.chaseHeight + speedBoost * 0.25;

    this.camTargetPos.set(v.x - fwdX * dist, WATER_Y + height, v.z - fwdZ * dist);
    if (!this.camInitialized) {
      this.camPosSmoothed.copy(this.camTargetPos);
      this.camInitialized = true;
    } else {
      const rate = 1 - Math.exp(-dt * 5.2);
      this.camPosSmoothed.lerp(this.camTargetPos, rate);
    }

    camera.position.copy(this.camPosSmoothed);
    this.camLookAt.set(
      v.x + fwdX * v.spec.lookAhead,
      WATER_Y + v.spec.chaseHeight * 0.34,
      v.z + fwdZ * v.spec.lookAhead
    );
    camera.lookAt(this.camLookAt);
  }
}
