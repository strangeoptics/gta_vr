import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import type { AABB, MinimapPoliceMarker, World } from '../types';
import {
  ROAD_CENTERS_X,
  ROAD_CENTERS_Z,
  VEHICLE_BOUNDS,
} from '../world/CityLayout';
import {
  movePlayerCylinder,
  resolveVehicleCollision,
  type CylinderBody,
  type VehicleObstacle,
} from '../engine/Physics';
import type { BuiltCar } from '../vehicles/CarBuilder';
import { buildPoliceCruiser } from '../vehicles/PoliceCarBuilder';
import { updatePoliceLightbar, updateWheelSpinAndSteer } from '../vehicles/VehicleKit';
import { buildCharacterRig, type CharacterRig } from '../world/kit/CharacterFactory';
import { getSolidMaterial } from '../world/kit/MaterialLibrary';
import type { WantedSystem } from './WantedSystem';

const MAX_CRUISERS = 4;
const MAX_OFFICERS = 6;
const POLICE_TRACER_POOL_SIZE = 10;
const LANE_OFFSET = 4.2;

const CRUISER_HALF_LENGTH = 2.35;
const CRUISER_COLLISION_RADIUS = 1.02;

interface CruiserAgent {
  id: number;
  built: BuiltCar;
  active: boolean;
  alerted: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  /** Current grid intersection target indices in ROAD_CENTERS_X / ROAD_CENTERS_Z */
  nodeIx: number;
  nodeIz: number;
  prevNodeIx: number;
  prevNodeIz: number;
  deployedOfficers: number;
  deployCooldown: number;
  stuckTimer: number;
  reverseTimer: number;
}

interface OfficerAgent {
  rig: CharacterRig;
  body: CylinderBody;
  active: boolean;
  downed: boolean;
  downedTimer: number;
  hp: number;
  yaw: number;
  fireCooldown: number;
  walkCycle: number;
  cruiserId: number;
}

interface PooledPoliceTracer {
  line: THREE.Line;
  positions: Float32Array;
  posAttr: THREE.BufferAttribute;
  mat: THREE.LineBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

export interface PoliceUpdateCallbacks {
  onPlayerHit: (damage: number) => void;
  onPoliceShot: () => void;
  onPoliceWarning: (message: string) => void;
  onOfficerRunOver: () => void;
  onCruiserRammed: () => void;
  onPlayerArrested: (wantedLevel: number) => void;
}

export interface PlayerVehicleState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface PlayerShotPoliceResult {
  hit: boolean;
  killed: boolean;
}

export interface StealablePoliceCruiser {
  id: string;
  unitNumber: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

function nearestRoadIndex(coord: number, centers: readonly number[]): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(coord - centers[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Manages PCPD patrol/pursuit cruisers, dismounted 80s police officers,
 * line-of-sight reporting to WantedSystem, and pooled gunfire combat.
 * Designed for zero per-frame allocations.
 */
export class PoliceSystem {
  private readonly cruisers: CruiserAgent[] = [];
  private readonly officers: OfficerAgent[] = [];
  private readonly roadblockCruisers: BuiltCar[] = [];
  private readonly roadblockCones: THREE.Mesh[] = [];
  private roadblockActive = false;
  private roadblockX = 0;
  private roadblockZ = 0;
  private readonly tracerPool: PooledPoliceTracer[] = [];
  private tracerCursor = 0;

  private readonly minimapMarkers: MinimapPoliceMarker[] = [];

  // Reusable scratch objects (zero hot-loop allocations)
  private readonly colliderScratch: AABB[] = [];
  private readonly meshScratch: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly rayOriginTmp = new THREE.Vector3();
  private readonly rayTargetTmp = new THREE.Vector3();
  private readonly rayDirTmp = new THREE.Vector3();
  private readonly muzzleTmp = new THREE.Vector3();
  private readonly shotTargetTmp = new THREE.Vector3();

  private losCheckTimer = 0;
  private cachedHasLos = false;
  private warningCooldown = 0;
  private arrestProgress = 0;
  private ramCooldown = 0;

  constructor(scene: THREE.Scene) {
    // Pre-allocate 4 PCPD Cruisers
    const initialSpawns: Array<[number, number, number, number, boolean]> = [
      // [nodeIx, nodeIz, nextIx, nextIz, startActive]
      [2, 1, 2, 0, true],  // Ocean Drive (x = +116, z = 0) heading North
      [1, 1, 0, 1, true],  // Sunset Blvd (x = 0, z = 0) heading West
      [0, 0, 1, 0, false], // NW intersection
      [1, 2, 2, 2, false], // South-center intersection
    ];

    for (let i = 0; i < MAX_CRUISERS; i++) {
      const built = buildPoliceCruiser(`86-0${i + 1}`);
      const [ix, iz, nextIx, nextIz, startActive] = initialSpawns[i];
      const sx = ROAD_CENTERS_X[ix];
      const sz = ROAD_CENTERS_Z[iz];
      const yaw = Math.atan2(
        ROAD_CENTERS_X[nextIx] - sx,
        ROAD_CENTERS_Z[nextIz] - sz
      );

      built.root.position.set(sx, 0, sz);
      built.root.rotation.y = yaw;
      built.root.visible = startActive;
      scene.add(built.root);

      this.cruisers.push({
        id: i,
        built,
        active: startActive,
        alerted: false,
        x: sx,
        y: 0,
        z: sz,
        yaw,
        speed: startActive ? 9 : 0,
        steerAngle: 0,
        nodeIx: nextIx,
        nodeIz: nextIz,
        prevNodeIx: ix,
        prevNodeIz: iz,
        deployedOfficers: 0,
        deployCooldown: 0,
        stuckTimer: 0,
        reverseTimer: 0,
      });
    }

    // Pre-allocate 6 PCPD Foot Officers using CharacterFactory
    const skinTones = [0xf0c29e, 0xd8a078, 0xa86f4c, 0xe8b892, 0xc98f68, 0xf2c8a8];
    const hairTones = [0x1c1714, 0x3b2618, 0x121216, 0x5c3e26, 0x221b17, 0x2c221b];
    const pistolMat = getSolidMaterial(0x1e222b, 0.35, 0.72);
    const pistolGeo = new THREE.BoxGeometry(0.05, 0.08, 0.22);

    for (let i = 0; i < MAX_OFFICERS; i++) {
      const rig = buildCharacterRig({
        shirtHex: 0x1b345c,   // 80s PCPD navy uniform shirt
        accentHex: 0xeab308,  // Gold badge & stripe accent
        pantsHex: 0x121f38,   // Dark navy trousers
        skinHex: skinTones[i % skinTones.length],
        hairHex: hairTones[i % hairTones.length],
        shoeHex: 0x141418,
        capHex: 0x162642,     // Police peaked cap
        hasGlasses: true,     // 80s aviator shades
      });

      // Attach procedural service pistol to right forearm/hand
      const pistol = new THREE.Mesh(pistolGeo, pistolMat);
      pistol.position.set(0, -0.24, 0.08);
      rig.rightForearm.add(pistol);

      rig.root.visible = false;
      scene.add(rig.root);

      this.officers.push({
        rig,
        body: {
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          radius: 0.38,
          height: 1.78,
          grounded: true,
        },
        active: false,
        downed: false,
        downedTimer: 0,
        hp: 100,
        yaw: 0,
        fireCooldown: 1.0,
        walkCycle: i * 1.1,
        cruiserId: -1,
      });
    }

    // Pre-allocate police gunfire tracer pool
    for (let i = 0; i < POLICE_TRACER_POOL_SIZE; i++) {
      const positions = new Float32Array(6);
      const posAttr = new THREE.BufferAttribute(positions, 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', posAttr);
      const mat = new THREE.LineBasicMaterial({
        color: 0xff9b4a,
        transparent: true,
        opacity: 0.9,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.tracerPool.push({
        line,
        positions,
        posAttr,
        mat,
        active: false,
        life: 0,
        maxLife: 0.09,
      });
    }

    // Pre-allocate 3-star+ Roadblock (2 crosswise PCPD cruisers + 6 traffic cones)
    for (let i = 0; i < 2; i++) {
      const rb = buildPoliceCruiser(`86-RB${i + 1}`);
      rb.root.visible = false;
      scene.add(rb.root);
      this.roadblockCruisers.push(rb);
    }
    const coneGeo = new THREE.CylinderGeometry(0.06, 0.24, 0.72, 8);
    const coneMat = getSolidMaterial(0xff5e1a, 0.55, 0.05);
    for (let i = 0; i < 6; i++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.visible = false;
      cone.castShadow = true;
      scene.add(cone);
      this.roadblockCones.push(cone);
    }
  }

  /** Resets police units back to calm street patrol (used on profile switch / respawn). */
  public reset(): void {
    this.cachedHasLos = false;
    this.losCheckTimer = 0;
    this.warningCooldown = 0;
    this.arrestProgress = 0;
    this.ramCooldown = 0;
    this.setRoadblockActive(false);

    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      c.alerted = false;
      c.deployedOfficers = 0;
      c.deployCooldown = 0;
      c.stuckTimer = 0;
      c.reverseTimer = 0;
      updatePoliceLightbar(c.built, false, 0);
      if (i >= 2) {
        c.active = false;
        c.built.root.visible = false;
      }
    }

    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      o.active = false;
      o.downed = false;
      o.downedTimer = 0;
      o.hp = 100;
      o.cruiserId = -1;
      o.rig.root.visible = false;
      o.rig.root.rotation.x = 0;
    }

    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      t.active = false;
      t.line.visible = false;
    }
  }

  /**
   * Switches all active police units back to calm street patrol after a Pay 'n' Spray respray.
   */
  public deescalateToPatrol(): void {
    this.reset();
  }

  /**
   * Checks whether any active PCPD officer or cruiser within `maxRadius` meters
   * currently has unobstructed line-of-sight to `targetPos` (used by Pay 'n' Spray).
   */
  public hasDirectLineOfSightWithinRadius(
    world: World,
    targetPos: THREE.Vector3,
    maxRadius: number
  ): boolean {
    const maxRadiusSq = maxRadius * maxRadius;
    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active || o.downed) continue;
      const dx = targetPos.x - o.body.x;
      const dz = targetPos.z - o.body.z;
      if (dx * dx + dz * dz > maxRadiusSq) continue;
      if (this.hasDirectLineOfSight(world, o.body.x, o.body.y + 1.5, o.body.z, targetPos)) {
        return true;
      }
    }
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active) continue;
      const dx = targetPos.x - c.x;
      const dz = targetPos.z - c.z;
      if (dx * dx + dz * dz > maxRadiusSq) continue;
      if (this.hasDirectLineOfSight(world, c.x, c.y + 1.35, c.z, targetPos)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Checks whether a player firearm ray hit any active standing PCPD officer.
   */
  public handlePlayerShot(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    maxDist: number,
    damage: number
  ): PlayerShotPoliceResult {
    let bestOfficer: OfficerAgent | null = null;
    let bestT = maxDist;

    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active || o.downed) continue;

      // Approximate officer torso sphere (center at y + 1.05, radius 0.58m)
      const cx = o.body.x - rayOrigin.x;
      const cy = o.body.y + 1.05 - rayOrigin.y;
      const cz = o.body.z - rayOrigin.z;
      const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
      if (proj < 0.3 || proj > bestT) continue;

      const dx = cx - rayDir.x * proj;
      const dy = cy - rayDir.y * proj;
      const dz = cz - rayDir.z * proj;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq <= 0.58 * 0.58) {
        bestT = proj;
        bestOfficer = o;
      }
    }

    if (!bestOfficer) {
      return { hit: false, killed: false };
    }

    bestOfficer.hp -= damage;
    if (bestOfficer.hp <= 0) {
      bestOfficer.hp = 0;
      bestOfficer.downed = true;
      bestOfficer.downedTimer = 10.0;
      bestOfficer.rig.root.rotation.x = -Math.PI * 0.48;
      bestOfficer.rig.root.position.y = bestOfficer.body.y + 0.14;
      return { hit: true, killed: true };
    }

    return { hit: true, killed: false };
  }

  /**
   * Checks whether a physical VR melee strike (fist punch, shove, or bat) hit any standing PCPD officer.
   */
  public handlePlayerMeleeHit(
    hitPos: THREE.Vector3,
    radius: number,
    damage: number
  ): PlayerShotPoliceResult {
    const reach = radius + 0.46;
    const reachSq = reach * reach;
    let bestOfficer: OfficerAgent | null = null;
    let bestDistSq = reachSq;

    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active || o.downed) continue;
      const dx = o.body.x - hitPos.x;
      const dy = o.body.y + 1.15 - hitPos.y;
      const dz = o.body.z - hitPos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestOfficer = o;
      }
    }

    if (!bestOfficer) {
      return { hit: false, killed: false };
    }

    bestOfficer.hp -= damage;
    if (bestOfficer.hp <= 0) {
      bestOfficer.hp = 0;
      bestOfficer.downed = true;
      bestOfficer.downedTimer = 10.0;
      bestOfficer.rig.root.rotation.x = -Math.PI * 0.48;
      bestOfficer.rig.root.position.y = bestOfficer.body.y + 0.14;
      return { hit: true, killed: true };
    }

    return { hit: true, killed: false };
  }

  public update(
    dt: number,
    elapsed: number,
    world: World,
    wanted: WantedSystem,
    playerPos: THREE.Vector3,
    playerSpeedKmh: number,
    playerVehicle: PlayerVehicleState | null,
    callbacks: PoliceUpdateCallbacks
  ): void {
    const wantedLevel = wanted.getLevel();
    const wantedPhase = wanted.getPhase();

    if (this.warningCooldown > 0) {
      this.warningCooldown = Math.max(0, this.warningCooldown - dt);
    }
    if (this.ramCooldown > 0) {
      this.ramCooldown = Math.max(0, this.ramCooldown - dt);
    }

    this.updateTracers(dt);
    this.syncUnitCounts(wantedLevel, playerPos);
    this.updateRoadblock(elapsed, wantedLevel, playerPos);

    const targetPos =
      wantedPhase === 'searching' ? wanted.lastKnownPos : playerPos;

    this.updateCruisers(dt, elapsed, world, wantedLevel, targetPos, playerPos, playerVehicle, callbacks);
    this.updateOfficers(
      dt,
      world,
      wantedLevel,
      wantedPhase === 'searching',
      targetPos,
      playerPos,
      playerSpeedKmh,
      playerVehicle,
      callbacks
    );

    // Throttled line-of-sight check (4 Hz) so WantedSystem knows when police see the player
    if (wantedLevel > 0) {
      this.losCheckTimer -= dt;
      if (this.losCheckTimer <= 0) {
        this.losCheckTimer = 0.25;
        this.cachedHasLos = this.computeAnyPoliceLineOfSight(world, playerPos);
      }
      wanted.setHasPoliceLineOfSight(this.cachedHasLos, playerPos);
    } else {
      this.cachedHasLos = false;
      wanted.setHasPoliceLineOfSight(false);
    }

    this.refreshMinimapMarkers();
  }

  /**
   * Returns 0..1 proximity scalar for the nearest siren-running PCPD cruiser.
   */
  public getNearestActiveSirenProximity(playerPos: THREE.Vector3): number {
    let minDistSq = Infinity;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active || !c.alerted) continue;
      const dx = c.x - playerPos.x;
      const dz = c.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    if (!Number.isFinite(minDistSq)) return 0;
    const dist = Math.sqrt(minDistSq);
    if (dist <= 16) return 1;
    if (dist >= 135) return 0;
    return 1 - (dist - 16) / (135 - 16);
  }

  /**
   * Copies the 3D world position of the nearest alerted PCPD cruiser's roof lightbar into `outPos`
   * for HRTF spatial siren panning (zero allocations). Returns `false` if no siren cruiser is active.
   */
  public getNearestActiveSirenSource(playerPos: THREE.Vector3, outPos: THREE.Vector3): boolean {
    let minDistSq = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active || !c.alerted) continue;
      const dx = c.x - playerPos.x;
      const dz = c.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return false;
    const best = this.cruisers[bestIdx];
    outPos.set(best.x, best.y + 1.62, best.z);
    return true;
  }

  public getMinimapMarkers(): readonly MinimapPoliceMarker[] {
    return this.minimapMarkers;
  }

  private syncUnitCounts(wantedLevel: number, playerPos: THREE.Vector3): void {
    const desiredCruisers =
      wantedLevel <= 0 ? 2 : wantedLevel === 1 ? 2 : wantedLevel === 2 ? 3 : MAX_CRUISERS;

    let activeCount = 0;
    for (let i = 0; i < this.cruisers.length; i++) {
      if (this.cruisers[i].active) activeCount++;
    }

    // Activate additional cruisers at nearby intersections (55–95m away) when wanted rises
    if (activeCount < desiredCruisers) {
      for (let i = 0; i < this.cruisers.length && activeCount < desiredCruisers; i++) {
        const c = this.cruisers[i];
        if (c.active) continue;
        this.spawnCruiserNearPlayer(c, playerPos);
        activeCount++;
      }
    }

    // When wanted drops back to 0, recall extra cruisers and officers smoothly
    if (wantedLevel <= 0) {
      for (let i = 0; i < this.cruisers.length; i++) {
        const c = this.cruisers[i];
        c.alerted = false;
        c.deployedOfficers = 0;
        if (i >= 2 && c.active) {
          const distSq =
            (c.x - playerPos.x) * (c.x - playerPos.x) +
            (c.z - playerPos.z) * (c.z - playerPos.z);
          if (distSq > 75 * 75) {
            c.active = false;
            c.built.root.visible = false;
          }
        }
      }
      for (let i = 0; i < this.officers.length; i++) {
        const o = this.officers[i];
        if (o.active && !o.downed) {
          o.active = false;
          o.rig.root.visible = false;
          o.cruiserId = -1;
        }
      }
    } else {
      for (let i = 0; i < this.cruisers.length; i++) {
        if (this.cruisers[i].active) {
          this.cruisers[i].alerted = true;
        }
      }
    }
  }

  private spawnCruiserNearPlayer(c: CruiserAgent, playerPos: THREE.Vector3): void {
    let bestIx = 1;
    let bestIz = 1;
    let bestScore = Infinity;

    for (let ix = 0; ix < ROAD_CENTERS_X.length; ix++) {
      for (let iz = 0; iz < ROAD_CENTERS_Z.length; iz++) {
        const rx = ROAD_CENTERS_X[ix];
        const rz = ROAD_CENTERS_Z[iz];
        const dist = Math.hypot(rx - playerPos.x, rz - playerPos.z);
        // Prefer an intersection ~60m away so the player sees lights approaching quickly
        if (dist < 38) continue;
        const score = Math.abs(dist - 62);
        if (score < bestScore) {
          bestScore = score;
          bestIx = ix;
          bestIz = iz;
        }
      }
    }

    const sx = ROAD_CENTERS_X[bestIx];
    const sz = ROAD_CENTERS_Z[bestIz];
    const next = this.pickNextIntersection(bestIx, bestIz, bestIx, bestIz, playerPos, true);

    c.active = true;
    c.alerted = true;
    c.x = sx;
    c.y = 0;
    c.z = sz;
    c.prevNodeIx = bestIx;
    c.prevNodeIz = bestIz;
    c.nodeIx = next.ix;
    c.nodeIz = next.iz;
    c.yaw = Math.atan2(
      ROAD_CENTERS_X[next.ix] - sx,
      ROAD_CENTERS_Z[next.iz] - sz
    );
    c.speed = 12;
    c.deployedOfficers = 0;
    c.deployCooldown = 0;
    c.stuckTimer = 0;
    c.reverseTimer = 0;
    c.built.root.position.set(sx, 0, sz);
    c.built.root.rotation.y = c.yaw;
    c.built.root.visible = true;
  }

  private pickNextIntersection(
    curIx: number,
    curIz: number,
    prevIx: number,
    prevIz: number,
    targetPos: THREE.Vector3,
    pursue: boolean
  ): { ix: number; iz: number } {
    let bestIx = curIx;
    let bestIz = curIz;
    let bestScore = Infinity;

    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (let i = 0; i < dirs.length; i++) {
      const nix = curIx + dirs[i][0];
      const niz = curIz + dirs[i][1];
      if (nix < 0 || nix >= ROAD_CENTERS_X.length || niz < 0 || niz >= ROAD_CENTERS_Z.length) {
        continue;
      }
      const isUTurn = nix === prevIx && niz === prevIz;
      let score: number;
      if (pursue) {
        const dx = ROAD_CENTERS_X[nix] - targetPos.x;
        const dz = ROAD_CENTERS_Z[niz] - targetPos.z;
        score = Math.hypot(dx, dz) + (isUTurn ? 35 : 0);
      } else {
        score = Math.random() * 40 + (isUTurn ? 90 : 0);
      }
      if (score < bestScore) {
        bestScore = score;
        bestIx = nix;
        bestIz = niz;
      }
    }

    return { ix: bestIx, iz: bestIz };
  }

  private setRoadblockActive(active: boolean): void {
    this.roadblockActive = active;
    for (let i = 0; i < this.roadblockCruisers.length; i++) {
      this.roadblockCruisers[i].root.visible = active;
    }
    for (let i = 0; i < this.roadblockCones.length; i++) {
      this.roadblockCones[i].visible = active;
    }
  }

  private updateRoadblock(elapsed: number, wantedLevel: number, playerPos: THREE.Vector3): void {
    if (wantedLevel < 3) {
      if (this.roadblockActive) this.setRoadblockActive(false);
      return;
    }

    const distToRb = this.roadblockActive
      ? Math.hypot(playerPos.x - this.roadblockX, playerPos.z - this.roadblockZ)
      : Infinity;

    // Place or relocate roadblock at a nearby road intersection (~50-85m away)
    if (!this.roadblockActive || distToRb > 130) {
      let bestIx = 1;
      let bestIz = 1;
      let bestScore = Infinity;
      for (let ix = 0; ix < ROAD_CENTERS_X.length; ix++) {
        for (let iz = 0; iz < ROAD_CENTERS_Z.length; iz++) {
          const rx = ROAD_CENTERS_X[ix];
          const rz = ROAD_CENTERS_Z[iz];
          const d = Math.hypot(rx - playerPos.x, rz - playerPos.z);
          if (d < 34) continue;
          const score = Math.abs(d - 58);
          if (score < bestScore) {
            bestScore = score;
            bestIx = ix;
            bestIz = iz;
          }
        }
      }
      this.roadblockX = ROAD_CENTERS_X[bestIx];
      this.roadblockZ = ROAD_CENTERS_Z[bestIz];
      const acrossX = Math.abs(playerPos.x - this.roadblockX) < Math.abs(playerPos.z - this.roadblockZ);

      for (let i = 0; i < 2; i++) {
        const offset = i === 0 ? -3.4 : 3.4;
        const rb = this.roadblockCruisers[i];
        if (acrossX) {
          rb.root.position.set(this.roadblockX + offset, 0, this.roadblockZ);
          rb.root.rotation.y = Math.PI * 0.5 + (i === 0 ? 0.14 : -0.14);
        } else {
          rb.root.position.set(this.roadblockX, 0, this.roadblockZ + offset);
          rb.root.rotation.y = i === 0 ? 0.14 : -0.14;
        }
      }
      for (let i = 0; i < this.roadblockCones.length; i++) {
        const t = -7.2 + i * 2.88;
        const cone = this.roadblockCones[i];
        if (acrossX) {
          cone.position.set(this.roadblockX + t, 0.36, this.roadblockZ + 2.6);
        } else {
          cone.position.set(this.roadblockX + 2.6, 0.36, this.roadblockZ + t);
        }
      }
      this.setRoadblockActive(true);
    }

    // Flash roadblock lightbars
    for (let i = 0; i < this.roadblockCruisers.length; i++) {
      updatePoliceLightbar(this.roadblockCruisers[i], true, elapsed);
    }
  }

  private updateCruisers(
    dt: number,
    elapsed: number,
    world: World,
    wantedLevel: number,
    targetPos: THREE.Vector3,
    playerPos: THREE.Vector3,
    playerVehicle: PlayerVehicleState | null,
    callbacks: PoliceUpdateCallbacks
  ): void {
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active) continue;

      if (c.deployCooldown > 0) c.deployCooldown = Math.max(0, c.deployCooldown - dt);

      // Update Bloom-only red/blue roof lightbar
      updatePoliceLightbar(c.built, c.alerted, elapsed);

      const distToPlayer = Math.hypot(playerPos.x - c.x, playerPos.z - c.z);
      const distToTarget = Math.hypot(targetPos.x - c.x, targetPos.z - c.z);

      // Stop and deploy foot officers when close to player (or when player is on boardwalk/beach nearby)
      const closeEnoughToDeploy =
        wantedLevel > 0 &&
        (distToPlayer < 20 || (playerPos.x > 124 && c.x > 108 && Math.abs(playerPos.z - c.z) < 22));

      if (closeEnoughToDeploy) {
        c.speed = Math.max(0, c.speed - 22 * dt);
        if (c.speed < 2.2 && c.deployedOfficers < 2 && c.deployCooldown <= 0) {
          this.deployOfficerFromCruiser(c, world, playerPos);
          c.deployCooldown = 2.5;
        }
      } else {
        // Navigate toward current intersection or directly toward target if on same corridor
        let goalX = ROAD_CENTERS_X[c.nodeIx];
        let goalZ = ROAD_CENTERS_Z[c.nodeIz];

        // Add subtle right-hand lane offset along travel direction
        const segDx = ROAD_CENTERS_X[c.nodeIx] - ROAD_CENTERS_X[c.prevNodeIx];
        const segDz = ROAD_CENTERS_Z[c.nodeIz] - ROAD_CENTERS_Z[c.prevNodeIz];
        if (Math.abs(segDx) > Math.abs(segDz)) {
          goalZ += segDx > 0 ? LANE_OFFSET : -LANE_OFFSET;
        } else if (Math.abs(segDz) > 0) {
          goalX += segDz > 0 ? -LANE_OFFSET : LANE_OFFSET;
        }

        // If pursuing and close to target inside city road bounds, steer directly to intercept
        if (
          wantedLevel > 0 &&
          distToTarget < 34 &&
          targetPos.x < VEHICLE_BOUNDS.maxX - 2 &&
          Math.abs(targetPos.x - c.x) < 12 ||
          (wantedLevel > 0 && distToTarget < 34 && Math.abs(targetPos.z - c.z) < 12 && targetPos.x < VEHICLE_BOUNDS.maxX - 2)
        ) {
          goalX = targetPos.x;
          goalZ = targetPos.z;
        }

        const toGoalX = goalX - c.x;
        const toGoalZ = goalZ - c.z;
        const distToGoal = Math.hypot(toGoalX, toGoalZ);

        // Advance to next road intersection when reaching node
        if (distToGoal < 10.5) {
          const next = this.pickNextIntersection(
            c.nodeIx,
            c.nodeIz,
            c.prevNodeIx,
            c.prevNodeIz,
            targetPos,
            wantedLevel > 0
          );
          c.prevNodeIx = c.nodeIx;
          c.prevNodeIz = c.nodeIz;
          c.nodeIx = next.ix;
          c.nodeIz = next.iz;
        }

        const desiredYaw = Math.atan2(toGoalX, toGoalZ);
        const angleDiff = wrapAngle(desiredYaw - c.yaw);
        const maxSpeed = wantedLevel > 0 ? Math.min(25, 16 + wantedLevel * 2.2) : 10.5;
        const cornerScale = Math.max(0.45, 1 - Math.abs(angleDiff) * 0.45);
        const targetSpeed = maxSpeed * cornerScale;

        if (c.reverseTimer > 0) {
          c.reverseTimer -= dt;
          c.speed = Math.max(-7, c.speed - 18 * dt);
          c.yaw += Math.sign(angleDiff || 1) * 1.6 * dt;
          c.steerAngle = -0.35;
        } else {
          const accel = c.speed < targetSpeed ? 14 : 18;
          c.speed += Math.sign(targetSpeed - c.speed) * Math.min(Math.abs(targetSpeed - c.speed), accel * dt);
          const turnRate = Math.min(2.8, Math.abs(c.speed) * 0.24 + 0.65);
          const yawDelta = Math.max(-turnRate * dt, Math.min(turnRate * dt, angleDiff));
          c.yaw = wrapAngle(c.yaw + yawDelta);
          c.steerAngle = Math.max(-0.42, Math.min(0.42, angleDiff * 0.8));
        }
      }

      // Integrate cruiser position with vehicle AABB collision
      const prevX = c.x;
      const prevZ = c.z;
      const nx = c.x + Math.sin(c.yaw) * c.speed * dt;
      const nz = c.z + Math.cos(c.yaw) * c.speed * dt;

      const nearby = world.queryVehicleColliders(
        nx - 4.0,
        nx + 4.0,
        nz - 4.0,
        nz + 4.0,
        this.colliderScratch
      );
      const col = resolveVehicleCollision(
        nx,
        nz,
        c.yaw,
        CRUISER_HALF_LENGTH,
        CRUISER_COLLISION_RADIUS,
        nearby,
        VEHICLE_BOUNDS
      );

      c.x = col.x;
      c.z = col.z;
      if (col.collided) {
        c.speed *= 0.45;
      }

      // Simple separation from other active cruisers
      for (let j = 0; j < this.cruisers.length; j++) {
        if (j === i || !this.cruisers[j].active) continue;
        const other = this.cruisers[j];
        const sdx = c.x - other.x;
        const sdz = c.z - other.z;
        const sDistSq = sdx * sdx + sdz * sdz;
        if (sDistSq > 0.01 && sDistSq < 4.4 * 4.4) {
          const sDist = Math.sqrt(sDistSq);
          const push = (4.4 - sDist) * 0.35;
          c.x += (sdx / sDist) * push;
          c.z += (sdz / sDist) * push;
        }
      }

      // Player vehicle ramming a PCPD cruiser
      if (playerVehicle) {
        const rdx = c.x - playerVehicle.x;
        const rdz = c.z - playerVehicle.z;
        const rDistSq = rdx * rdx + rdz * rdz;
        if (rDistSq > 0.01 && rDistSq < 3.6 * 3.6) {
          const rDist = Math.sqrt(rDistSq);
          const push = (3.6 - rDist) * 0.5;
          c.x += (rdx / rDist) * push;
          c.z += (rdz / rDist) * push;
          if (Math.abs(playerVehicle.speed) >= 5.2 && this.ramCooldown <= 0) {
            this.ramCooldown = 2.6;
            c.speed *= 0.25;
            callbacks.onCruiserRammed();
          }
        }
      }

      // Anti-stuck check while driving
      const moved = Math.hypot(c.x - prevX, c.z - prevZ);
      if (!closeEnoughToDeploy && moved < 0.8 * dt && c.reverseTimer <= 0) {
        c.stuckTimer += dt;
        if (c.stuckTimer > 1.4) {
          c.stuckTimer = 0;
          c.reverseTimer = 0.85;
          // Re-snap target to nearest intersection
          c.nodeIx = nearestRoadIndex(c.x, ROAD_CENTERS_X);
          c.nodeIz = nearestRoadIndex(c.z, ROAD_CENTERS_Z);
        }
      } else {
        c.stuckTimer = Math.max(0, c.stuckTimer - dt * 2);
      }

      // Update mesh & wheel animations
      c.built.root.position.set(c.x, c.y, c.z);
      c.built.root.rotation.y = c.yaw;
      updateWheelSpinAndSteer(c.built, c.speed, dt, 0.35, c.steerAngle);
    }
  }

  private deployOfficerFromCruiser(
    c: CruiserAgent,
    world: World,
    playerPos: THREE.Vector3
  ): void {
    let slot: OfficerAgent | null = null;
    for (let i = 0; i < this.officers.length; i++) {
      if (!this.officers[i].active) {
        slot = this.officers[i];
        break;
      }
    }
    if (!slot) return;

    const side = c.deployedOfficers % 2 === 0 ? 1 : -1;
    const rightX = Math.cos(c.yaw) * side * 2.05;
    const rightZ = -Math.sin(c.yaw) * side * 2.05;
    const ox = c.x + rightX;
    const oz = c.z + rightZ;
    const oy = world.getGroundHeight(ox, oz);

    slot.active = true;
    slot.downed = false;
    slot.downedTimer = 0;
    slot.hp = 100;
    slot.cruiserId = c.id;
    slot.fireCooldown = 0.9 + Math.random() * 0.6;
    slot.body.x = ox;
    slot.body.y = oy;
    slot.body.z = oz;
    slot.body.vx = 0;
    slot.body.vy = 0;
    slot.body.vz = 0;
    slot.body.grounded = true;
    slot.yaw = Math.atan2(playerPos.x - ox, playerPos.z - oz);

    slot.rig.root.rotation.set(0, slot.yaw, 0);
    slot.rig.root.position.set(ox, oy, oz);
    slot.rig.root.visible = true;
    c.deployedOfficers++;
  }

  private updateOfficers(
    dt: number,
    world: World,
    wantedLevel: number,
    isSearching: boolean,
    targetPos: THREE.Vector3,
    playerPos: THREE.Vector3,
    playerSpeedKmh: number,
    playerVehicle: PlayerVehicleState | null,
    callbacks: PoliceUpdateCallbacks
  ): void {
    let officerInArrestRange = false;

    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active) continue;

      if (o.downed) {
        o.downedTimer -= dt;
        if (o.downedTimer <= 0) {
          o.active = false;
          o.downed = false;
          o.rig.root.visible = false;
          o.rig.root.rotation.x = 0;
          if (o.cruiserId >= 0 && o.cruiserId < this.cruisers.length) {
            this.cruisers[o.cruiserId].deployedOfficers = Math.max(
              0,
              this.cruisers[o.cruiserId].deployedOfficers - 1
            );
          }
          o.cruiserId = -1;
        }
        continue;
      }

      const dx = targetPos.x - o.body.x;
      const dz = targetPos.z - o.body.z;
      const dist = Math.hypot(dx, dz);

      // Recycle officers left far behind (> 90m) so cruisers can deploy fresh units nearby
      if (dist > 90) {
        o.active = false;
        o.rig.root.visible = false;
        if (o.cruiserId >= 0 && o.cruiserId < this.cruisers.length) {
          this.cruisers[o.cruiserId].deployedOfficers = Math.max(
            0,
            this.cruisers[o.cruiserId].deployedOfficers - 1
          );
        }
        o.cruiserId = -1;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      o.yaw = wrapAngle(o.yaw + wrapAngle(desiredYaw - o.yaw) * Math.min(1, dt * 8));

      // Combat engagement distance: 1★ sprints close to arrest; 2★+ stops at ~14m to shoot
      const stopDist = wantedLevel >= 2 && !isSearching ? 13.5 : 2.1;
      const moveSpeed = dist > stopDist ? (wantedLevel >= 2 ? 4.8 : 4.4) : 0;

      if (moveSpeed > 0 && dist > 0.01) {
        o.body.vx = (dx / dist) * moveSpeed;
        o.body.vz = (dz / dist) * moveSpeed;
      } else {
        o.body.vx = 0;
        o.body.vz = 0;
      }

      const nearby = world.queryColliders(
        o.body.x - 1.5,
        o.body.x + 1.5,
        o.body.z - 1.5,
        o.body.z + 1.5,
        this.colliderScratch
      );
      movePlayerCylinder(o.body, dt, nearby, world.bounds, (x, z) => world.getGroundHeight(x, z));

      // Vehicle-vs-Officer impact: player can run over standing PCPD officers with their car!
      if (playerVehicle) {
        const vdx = o.body.x - playerVehicle.x;
        const vdz = o.body.z - playerVehicle.z;
        const vDistSq = vdx * vdx + vdz * vdz;
        if (vDistSq < 2.25 * 2.25) {
          const vDist = Math.max(0.05, Math.sqrt(vDistSq));
          const nx = vdx / vDist;
          const nz = vdz / vDist;
          if (Math.abs(playerVehicle.speed) >= 3.2) {
            o.hp = 0;
            o.downed = true;
            o.downedTimer = 10.0;
            o.body.x += nx * 1.45;
            o.body.z += nz * 1.45;
            o.body.y = world.getGroundHeight(o.body.x, o.body.z);
            o.rig.root.position.set(o.body.x, o.body.y + 0.14, o.body.z);
            o.rig.root.rotation.set(-Math.PI * 0.48, Math.atan2(nx, nz), 0);
            callbacks.onOfficerRunOver();
            continue;
          } else {
            // Slow nudge pushes officer cleanly outside the car's hull
            o.body.x = playerVehicle.x + nx * 2.3;
            o.body.z = playerVehicle.z + nz * 2.3;
          }
        }
      }

      // Animate rig limbs
      o.rig.root.position.set(o.body.x, o.body.y, o.body.z);
      o.rig.root.rotation.y = o.yaw;

      const isAiming = wantedLevel >= 2 && !isSearching && dist < 34;
      if (moveSpeed > 0.1) {
        o.walkCycle += dt * 9.5;
        const swing = Math.sin(o.walkCycle) * 0.55;
        o.rig.leftLeg.rotation.x = swing;
        o.rig.rightLeg.rotation.x = -swing;
        o.rig.leftArm.rotation.x = -swing * 0.6;
        o.rig.rightArm.rotation.x = isAiming ? -1.35 : swing * 0.6;
      } else {
        o.rig.leftLeg.rotation.x *= 0.82;
        o.rig.rightLeg.rotation.x *= 0.82;
        o.rig.leftArm.rotation.x *= 0.82;
        o.rig.rightArm.rotation.x = isAiming ? -1.35 : o.rig.rightArm.rotation.x * 0.82;
      }

      // Close-range arrest & warning check
      const playerDist = Math.hypot(playerPos.x - o.body.x, playerPos.z - o.body.z);
      if (wantedLevel >= 1 && !isSearching && playerDist < 2.5 && playerSpeedKmh < 10) {
        officerInArrestRange = true;
        if (this.warningCooldown <= 0) {
          this.warningCooldown = 4.5;
          callbacks.onPoliceWarning('👮 PCPD: „Stehen bleiben! Sofort die Hände hoch!“');
        }
      }

      // 2★–5★ ranged pistol combat with fair accuracy
      if (isAiming && dist < 32) {
        o.fireCooldown -= dt;
        if (o.fireCooldown <= 0) {
          const baseCd = Math.max(0.7, 1.55 - wantedLevel * 0.17);
          o.fireCooldown = baseCd + Math.random() * 0.45;
          if (this.hasDirectLineOfSight(world, o.body.x, o.body.y + 1.45, o.body.z, playerPos)) {
            this.fireOfficerPistol(o, playerPos, wantedLevel, callbacks);
          }
        }
      }
    }

    if (officerInArrestRange && wantedLevel >= 1) {
      this.arrestProgress += dt;
      if (this.arrestProgress >= 2.1) {
        this.arrestProgress = 0;
        callbacks.onPlayerArrested(wantedLevel);
      }
    } else {
      this.arrestProgress = Math.max(0, this.arrestProgress - dt * 1.4);
    }
  }

  private fireOfficerPistol(
    o: OfficerAgent,
    playerPos: THREE.Vector3,
    wantedLevel: number,
    callbacks: PoliceUpdateCallbacks
  ): void {
    this.muzzleTmp.set(
      o.body.x + Math.sin(o.yaw) * 0.45,
      o.body.y + 1.38,
      o.body.z + Math.cos(o.yaw) * 0.45
    );

    const hitChance = Math.min(0.55, 0.22 + wantedLevel * 0.07);
    const didHit = Math.random() < hitChance;

    this.shotTargetTmp.set(
      playerPos.x + (didHit ? 0 : (Math.random() - 0.5) * 2.2),
      playerPos.y + 1.2 + (didHit ? 0 : (Math.random() - 0.5) * 0.9),
      playerPos.z + (didHit ? 0 : (Math.random() - 0.5) * 2.2)
    );

    this.spawnTracer(this.muzzleTmp, this.shotTargetTmp);
    callbacks.onPoliceShot();
    if (didHit) {
      const dmg = 5 + Math.min(5, wantedLevel);
      callbacks.onPlayerHit(dmg);
    }
  }

  private computeAnyPoliceLineOfSight(world: World, playerPos: THREE.Vector3): boolean {
    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active || o.downed) continue;
      if (this.hasDirectLineOfSight(world, o.body.x, o.body.y + 1.5, o.body.z, playerPos)) {
        return true;
      }
    }
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active || !c.alerted) continue;
      if (this.hasDirectLineOfSight(world, c.x, c.y + 1.35, c.z, playerPos)) {
        return true;
      }
    }
    return false;
  }

  private hasDirectLineOfSight(
    world: World,
    fromX: number,
    fromY: number,
    fromZ: number,
    playerPos: THREE.Vector3
  ): boolean {
    const dx = playerPos.x - fromX;
    const dy = playerPos.y + 1.25 - fromY;
    const dz = playerPos.z - fromZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 56) return false;
    if (dist < 2.2) return true;

    this.rayOriginTmp.set(fromX, fromY, fromZ);
    this.rayTargetTmp.set(playerPos.x, playerPos.y + 1.25, playerPos.z);
    this.rayDirTmp.set(dx / dist, dy / dist, dz / dist);

    const candidates = world.queryCameraMeshes(this.rayOriginTmp, this.rayTargetTmp, this.meshScratch);
    if (candidates.length === 0) return true;

    this.raycaster.set(this.rayOriginTmp, this.rayDirTmp);
    this.raycaster.near = 0.5;
    this.raycaster.far = dist - 0.6;
    const hits = this.raycaster.intersectObjects(candidates as THREE.Object3D[], false);
    return hits.length === 0;
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3): void {
    const slot = this.tracerPool[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % POLICE_TRACER_POOL_SIZE;

    slot.positions[0] = from.x;
    slot.positions[1] = from.y;
    slot.positions[2] = from.z;
    slot.positions[3] = to.x;
    slot.positions[4] = to.y;
    slot.positions[5] = to.z;
    slot.posAttr.needsUpdate = true;

    slot.mat.opacity = 0.9;
    slot.life = slot.maxLife;
    slot.active = true;
    slot.line.visible = true;
  }

  private updateTracers(dt: number): void {
    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
      } else {
        t.mat.opacity = (t.life / t.maxLife) * 0.9;
      }
    }
  }

  private refreshMinimapMarkers(): void {
    let idx = 0;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active) continue;
      if (idx >= this.minimapMarkers.length) {
        this.minimapMarkers.push({ x: c.x, z: c.z, yaw: c.yaw, isVehicle: true, alerted: c.alerted });
      } else {
        const m = this.minimapMarkers[idx];
        m.x = c.x;
        m.z = c.z;
        m.yaw = c.yaw;
        m.isVehicle = true;
        m.alerted = c.alerted;
      }
      idx++;
    }
    if (this.roadblockActive) {
      for (let i = 0; i < this.roadblockCruisers.length; i++) {
        const rb = this.roadblockCruisers[i].root;
        if (!rb.visible) continue;
        if (idx >= this.minimapMarkers.length) {
          this.minimapMarkers.push({
            x: rb.position.x,
            z: rb.position.z,
            yaw: rb.rotation.y,
            isVehicle: true,
            alerted: true,
          });
        } else {
          const m = this.minimapMarkers[idx];
          m.x = rb.position.x;
          m.z = rb.position.z;
          m.yaw = rb.rotation.y;
          m.isVehicle = true;
          m.alerted = true;
        }
        idx++;
      }
    }
    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active || o.downed) continue;
      if (idx >= this.minimapMarkers.length) {
        this.minimapMarkers.push({
          x: o.body.x,
          z: o.body.z,
          yaw: o.yaw,
          isVehicle: false,
          alerted: true,
        });
      } else {
        const m = this.minimapMarkers[idx];
        m.x = o.body.x;
        m.z = o.body.z;
        m.yaw = o.yaw;
        m.isVehicle = false;
        m.alerted = true;
      }
      idx++;
    }
    this.minimapMarkers.length = idx;
  }

  /**
   * Appends solid oriented-box obstacles for all active PCPD patrol/pursuit cruisers
   * and roadblock cruisers into `out` using a pre-allocated pool (0 allocations/frame).
   */
  public appendPlayerObstacles(
    out: VehicleObstacle[],
    pool: VehicleObstacle[],
    poolIndex: number
  ): number {
    let idx = poolIndex;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active) continue;
      let slot = pool[idx];
      if (!slot) {
        slot = {
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          halfWidth: CRUISER_COLLISION_RADIUS,
          halfLength: CRUISER_HALF_LENGTH,
          height: 1.42,
        };
        pool.push(slot);
      }
      slot.x = c.x;
      slot.y = c.y;
      slot.z = c.z;
      slot.yaw = c.yaw;
      slot.halfWidth = CRUISER_COLLISION_RADIUS;
      slot.halfLength = CRUISER_HALF_LENGTH;
      slot.height = 1.42;
      out.push(slot);
      idx++;
    }
    if (this.roadblockActive) {
      for (let i = 0; i < this.roadblockCruisers.length; i++) {
        const rb = this.roadblockCruisers[i].root;
        if (!rb.visible) continue;
        let slot = pool[idx];
        if (!slot) {
          slot = {
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            halfWidth: CRUISER_COLLISION_RADIUS,
            halfLength: CRUISER_HALF_LENGTH,
            height: 1.42,
          };
          pool.push(slot);
        }
        slot.x = rb.position.x;
        slot.y = rb.position.y;
        slot.z = rb.position.z;
        slot.yaw = rb.rotation.y;
        slot.halfWidth = CRUISER_COLLISION_RADIUS;
        slot.halfLength = CRUISER_HALF_LENGTH;
        slot.height = 1.42;
        out.push(slot);
        idx++;
      }
    }
    return idx;
  }

  /**
   * Finds the nearest active PCPD patrol/pursuit or roadblock cruiser within hijack range.
   */
  public getNearestStealableCruiser(playerPos: THREE.Vector3): StealablePoliceCruiser | null {
    const maxDistSq = 3.9 * 3.9;
    let best: StealablePoliceCruiser | null = null;
    let bestDistSq = maxDistSq;

    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (!c.active || Math.abs(c.speed) > 10.5) continue;
      const dx = c.x - playerPos.x;
      const dz = c.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = {
          id: `cruiser-${c.id}`,
          unitNumber: `86-0${c.id + 1}`,
          x: c.x,
          y: c.y,
          z: c.z,
          yaw: c.yaw,
        };
      }
    }

    if (this.roadblockActive) {
      for (let i = 0; i < this.roadblockCruisers.length; i++) {
        const rb = this.roadblockCruisers[i].root;
        if (!rb.visible) continue;
        const dx = rb.position.x - playerPos.x;
        const dz = rb.position.z - playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = {
            id: `roadblock-${i}`,
            unitNumber: `RB-0${i + 1}`,
            x: rb.position.x,
            y: rb.position.y,
            z: rb.position.z,
            yaw: rb.rotation.y,
          };
        }
      }
    }

    return best;
  }

  /**
   * Removes an AI-controlled PCPD cruiser from `PoliceSystem` when the player hijacks it,
   * returning its exact world transform so `VehicleSystem` can hand over a drivable cruiser.
   */
  public hijackCruiser(id: string): StealablePoliceCruiser | null {
    if (id.startsWith('cruiser-')) {
      const cId = Number(id.slice('cruiser-'.length));
      const c = this.cruisers.find((item) => item.id === cId && item.active);
      if (!c) return null;
      const stolen: StealablePoliceCruiser = {
        id,
        unitNumber: `86-0${c.id + 1}`,
        x: c.x,
        y: c.y,
        z: c.z,
        yaw: c.yaw,
      };
      c.active = false;
      c.alerted = false;
      c.speed = 0;
      c.built.root.visible = false;
      return stolen;
    }

    if (id.startsWith('roadblock-')) {
      const rbIdx = Number(id.slice('roadblock-'.length));
      const rb = this.roadblockCruisers[rbIdx];
      if (!rb || !rb.root.visible) return null;
      const stolen: StealablePoliceCruiser = {
        id,
        unitNumber: `RB-0${rbIdx + 1}`,
        x: rb.root.position.x,
        y: rb.root.position.y,
        z: rb.root.position.z,
        yaw: rb.root.rotation.y,
      };
      rb.root.visible = false;
      return stolen;
    }

    return null;
  }
}
