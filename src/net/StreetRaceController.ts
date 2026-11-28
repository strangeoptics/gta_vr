import * as THREE from 'three';
import type { World } from '../types';
import { ROAD_CENTERS_X, ROAD_CENTERS_Z } from '../world/CityLayout';
import { getCoastalRoadCenterX } from '../world/cliffcoast/CliffCoastLayout';
import type { ParkingMissionTargetBlip } from '../world/parking/ParkingMissionController';

interface RaceCheckpointDef {
  readonly x: number;
  readonly z: number;
  readonly label: string;
}

const CHECKPOINT_TRIGGER_RADIUS = 11.5;

const OCEAN_DRIVE_RACE_ROUTE: readonly RaceCheckpointDef[] = [
  { x: ROAD_CENTERS_X[2], z: 68, label: 'Ocean Drive Süd' },
  { x: ROAD_CENTERS_X[2], z: -58, label: 'Hotel Hedera' },
  { x: ROAD_CENTERS_X[1], z: ROAD_CENTERS_Z[0], label: 'North Blvd' },
  { x: ROAD_CENTERS_X[0], z: ROAD_CENTERS_Z[1], label: 'West Ave / Sunset' },
  { x: ROAD_CENTERS_X[1], z: ROAD_CENTERS_Z[1], label: 'Sunset Blvd Mitte' },
  { x: ROAD_CENTERS_X[2], z: 168, label: 'Club Eclipse' },
  { x: getCoastalRoadCenterX(325), z: 325, label: 'Cliffside Coast' },
  { x: getCoastalRoadCenterX(440), z: 440, label: 'Cliffside Ziel' },
];

export interface StreetRaceHooks {
  onCountdownTick?: (step: number) => void;
  onRaceGo?: () => void;
  onCheckpointHit?: (index: number, total: number, elapsedSec: number, label: string) => void;
  onLocalFinish?: (elapsedSec: number, placement: number) => void;
}

type RacePhase = 'idle' | 'countdown' | 'racing' | 'finished';

/**
 * Self-contained Ocean Drive -> Sunset Blvd -> Cliffside Coast multiplayer street race
 * with 3D neon checkpoint rings, towering sky-beacon, minimap blip, 3-2-1-GO countdown,
 * and live placement tracking (zero runtime allocations, zero extra lights).
 */
export class StreetRaceController {
  private readonly root: THREE.Group;
  private readonly activeRing: THREE.Mesh;
  private readonly activeRingMat: THREE.MeshStandardMaterial;
  private readonly activeBeacon: THREE.Mesh;
  private readonly activeBeaconMat: THREE.MeshBasicMaterial;
  private readonly nextRing: THREE.Mesh;
  private readonly nextRingMat: THREE.MeshStandardMaterial;

  private phase: RacePhase = 'idle';
  private countdownTimer = 0;
  private lastCountdownStep = 4;
  private raceElapsed = 0;
  private checkpointIdx = 0;
  private finishedCount = 0;
  private readonly minimapBlip: {
    x: number;
    z: number;
    label: string;
    isDelivery: boolean;
  } = {
    x: 0,
    z: 0,
    label: 'R',
    isDelivery: false,
  };

  constructor(
    scene: THREE.Scene,
    private readonly hooks: StreetRaceHooks
  ) {
    this.root = new THREE.Group();
    this.root.name = 'MultiplayerStreetRace';
    this.root.visible = false;
    scene.add(this.root);

    // Active checkpoint torus ring (bloom-safe thin neon ring)
    const ringGeo = new THREE.TorusGeometry(4.4, 0.22, 10, 32);
    this.activeRingMat = new THREE.MeshStandardMaterial({
      color: 0x2cf6ff,
      emissive: 0x2cf6ff,
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.activeRing = new THREE.Mesh(ringGeo, this.activeRingMat);
    this.activeRing.rotation.x = Math.PI * 0.5;
    this.root.add(this.activeRing);

    // Tall translucent vertical sky beam so players spot the next checkpoint from 300m away
    const beaconGeo = new THREE.CylinderGeometry(0.45, 1.8, 42, 12, 1, true);
    this.activeBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x2cf6ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.activeBeacon = new THREE.Mesh(beaconGeo, this.activeBeaconMat);
    this.root.add(this.activeBeacon);

    // Preview ring for the upcoming checkpoint (subtle magenta)
    const nextGeo = new THREE.TorusGeometry(3.6, 0.16, 8, 24);
    this.nextRingMat = new THREE.MeshStandardMaterial({
      color: 0xff3e9d,
      emissive: 0xff3e9d,
      emissiveIntensity: 1.25,
      roughness: 0.3,
      metalness: 0.2,
    });
    this.nextRing = new THREE.Mesh(nextGeo, this.nextRingMat);
    this.nextRing.rotation.x = Math.PI * 0.5;
    this.root.add(this.nextRing);
  }

  public isActive(): boolean {
    return this.phase === 'countdown' || this.phase === 'racing';
  }

  public startRace(world: World): void {
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownStep = 4;
    this.raceElapsed = 0;
    this.checkpointIdx = 0;
    this.finishedCount = 0;
    this.root.visible = true;
    this.positionCheckpoints(world);
  }

  public stopRace(): void {
    this.phase = 'idle';
    this.root.visible = false;
  }

  public recordRemoteFinish(): number {
    this.finishedCount++;
    return this.finishedCount;
  }

  public getMinimapTarget(): ParkingMissionTargetBlip | null {
    if (!this.isActive()) return null;
    const cp = OCEAN_DRIVE_RACE_ROUTE[this.checkpointIdx];
    if (!cp) return null;
    this.minimapBlip.x = cp.x;
    this.minimapBlip.z = cp.z;
    this.minimapBlip.label = String(this.checkpointIdx + 1);
    this.minimapBlip.isDelivery = this.checkpointIdx === OCEAN_DRIVE_RACE_ROUTE.length - 1;
    return this.minimapBlip;
  }

  public update(dt: number, elapsed: number, focusPos: THREE.Vector3, world: World): void {
    if (!this.isActive()) return;

    if (world.getEra() !== '1986') {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    // Pulse active neon ring
    const pulse = 1 + Math.sin(elapsed * 5.2) * 0.06;
    this.activeRing.scale.setScalar(pulse);
    this.activeBeacon.rotation.y = elapsed * 0.8;

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer);
      if (step >= 1 && step <= 3 && step < this.lastCountdownStep) {
        this.lastCountdownStep = step;
        this.hooks.onCountdownTick?.(step);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.raceElapsed = 0;
        this.hooks.onRaceGo?.();
      }
      return;
    }

    this.raceElapsed += dt;
    const cp = OCEAN_DRIVE_RACE_ROUTE[this.checkpointIdx];
    if (!cp) return;

    const dx = focusPos.x - cp.x;
    const dz = focusPos.z - cp.z;
    if (dx * dx + dz * dz <= CHECKPOINT_TRIGGER_RADIUS * CHECKPOINT_TRIGGER_RADIUS) {
      this.checkpointIdx++;
      const total = OCEAN_DRIVE_RACE_ROUTE.length;
      if (this.checkpointIdx >= total) {
        this.phase = 'finished';
        this.root.visible = false;
        this.finishedCount++;
        this.hooks.onLocalFinish?.(this.raceElapsed, this.finishedCount);
      } else {
        this.hooks.onCheckpointHit?.(this.checkpointIdx, total, this.raceElapsed, cp.label);
        this.positionCheckpoints(world);
      }
    }
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    this.activeRing.geometry.dispose();
    this.activeRingMat.dispose();
    this.activeBeacon.geometry.dispose();
    this.activeBeaconMat.dispose();
    this.nextRing.geometry.dispose();
    this.nextRingMat.dispose();
  }

  private positionCheckpoints(world: World): void {
    const cur = OCEAN_DRIVE_RACE_ROUTE[this.checkpointIdx];
    if (!cur) return;
    const isFinish = this.checkpointIdx === OCEAN_DRIVE_RACE_ROUTE.length - 1;
    const curY = world.getGroundHeight(cur.x, cur.z);
    this.activeRing.position.set(cur.x, curY + 0.55, cur.z);
    this.activeBeacon.position.set(cur.x, curY + 21.0, cur.z);

    const activeHex = isFinish ? 0xfacc15 : 0x2cf6ff;
    this.activeRingMat.color.setHex(activeHex);
    this.activeRingMat.emissive.setHex(activeHex);
    this.activeBeaconMat.color.setHex(activeHex);

    const nxt = OCEAN_DRIVE_RACE_ROUTE[this.checkpointIdx + 1];
    if (nxt) {
      const nxtY = world.getGroundHeight(nxt.x, nxt.z);
      this.nextRing.position.set(nxt.x, nxtY + 0.5, nxt.z);
      this.nextRing.visible = true;
    } else {
      this.nextRing.visible = false;
    }
  }
}
