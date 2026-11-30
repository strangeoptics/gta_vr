import * as THREE from 'three';
import type { InputState, World } from '../../types';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { WorldVoiceSystem } from '../../audio/WorldVoiceSystem';
import type { PlayerController } from '../../player/PlayerController';
import type { VehicleSystem } from '../../vehicles/VehicleSystem';
import type { VesselSystem } from '../../vehicles/VesselSystem';
import {
  SPACE_BASE_CLIMBER_X,
  SPACE_BASE_CLIMBER_Z,
  SPACE_BASE_HALL_FLOOR_Y,
  SPACE_BASE_RETURN_POS,
  SPACE_BASE_RETURN_YAW,
  STATION_ARRIVAL_POS,
  STATION_ARRIVAL_YAW,
} from './SpaceElevatorLayout';
import { buildSpaceAscentVista, type SpaceAscentVistaHandle } from './SpaceAscentVista';

export type SpaceRideDirection = 'up' | 'down';

const RIDE_DURATION_SEC = 12.0;
const MAX_VISUAL_ASCENT_M = 480;
const CAPSULE_HALF_INNER = 1.82;
const CAPSULE_WALK_SPEED = 3.6;

export interface SpaceElevatorRideDeps {
  readonly scene: THREE.Scene;
  readonly world: World;
  readonly player: PlayerController;
  readonly vehicles: VehicleSystem;
  readonly vessels: VesselSystem;
  readonly audio: AudioEngine;
  readonly worldVoices?: WorldVoiceSystem;
  readonly showToast: (msg: string) => void;
  readonly onRideStarted?: (direction: SpaceRideDirection) => void;
}

/**
 * Orchestrates the animated Space Elevator ascent (1986 Ground Anchor → Geostationary Orbit)
 * and descent (Orbit → Palm City '86). The player stands inside the panoramic glass Lift Capsule
 * with full freedom to walk around, look down through the glass floor at Palm City, and look around!
 */
export class SpaceElevatorRideController {
  private active = false;
  private direction: SpaceRideDirection = 'up';
  private elapsed = 0;
  private lastMilestone = -1;
  private localX = 0.25;
  private localZ = 0.0;
  private remoteRideActive = false;
  private remoteRideDirection: SpaceRideDirection = 'up';
  private remoteRideElapsed = 0;
  private readonly lookDirScratch = new THREE.Vector3();
  private readonly ascentVista: SpaceAscentVistaHandle;
  private savedFogDensity: number | null = null;

  constructor(private readonly deps: SpaceElevatorRideDeps) {
    this.ascentVista = buildSpaceAscentVista(deps.scene);
  }

  public isRiding(): boolean {
    return this.active;
  }

  /**
   * Synchronizes a remote peer's Space Elevator launch:
   * - If the local player is right at/inside the launch pad or arrival hub, they board & ride together!
   * - Otherwise, spectators in Palm City '86 watch the panoramic glass capsule ascend/descend smoothly.
   */
  public handleRemoteRideStarted(direction: SpaceRideDirection, peerName: string): void {
    if (this.active) return;
    const { world, player, showToast } = this.deps;
    const era = world.getEra();

    if (direction === 'up' && era === '1986') {
      const dx = player.position.x - SPACE_BASE_CLIMBER_X;
      const dz = player.position.z - SPACE_BASE_CLIMBER_Z;
      if (dx * dx + dz * dz <= 7.5 * 7.5) {
        this.startRide('up', true);
        showToast(`🚀 Gemeinsamer Start im Weltraum-Lift mit ${peerName}!`);
        return;
      }
      this.remoteRideActive = true;
      this.remoteRideDirection = 'up';
      this.remoteRideElapsed = 0;
      return;
    }

    if (direction === 'down') {
      if (era === 'orbit') {
        const dx = player.position.x - -4.6;
        const dz = player.position.z - -3.2;
        const inHub = Math.abs(player.position.x) <= 8.0 && Math.abs(player.position.z) <= 8.0;
        if (dx * dx + dz * dz <= 7.5 * 7.5 || inHub) {
          this.startRide('down', true);
          showToast(`🌍 Gemeinsame Rückfahrt mit ${peerName} nach Palm City '86!`);
          return;
        }
      } else if (era === '1986') {
        this.remoteRideActive = true;
        this.remoteRideDirection = 'down';
        this.remoteRideElapsed = 0;
      }
    }
  }

  /** Animates the ground climber capsule for spectators when a remote peer rides the Space Elevator. */
  public updateRemoteClimber(dt: number): void {
    if (this.active || !this.remoteRideActive) return;
    const { world } = this.deps;
    this.remoteRideElapsed += Math.min(dt, 0.05);
    const t = THREE.MathUtils.clamp(this.remoteRideElapsed / RIDE_DURATION_SEC, 0, 1);
    const smooth = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const heightOffset =
      this.remoteRideDirection === 'up'
        ? smooth * MAX_VISUAL_ASCENT_M
        : (1 - smooth) * MAX_VISUAL_ASCENT_M;

    if (world.spaceBaseClimber) {
      world.spaceBaseClimber.position.y = SPACE_BASE_HALL_FLOOR_Y + 0.18 + heightOffset;
    }

    if (t >= 1.0) {
      this.remoteRideActive = false;
      if (world.spaceBaseClimber) {
        world.spaceBaseClimber.position.y = SPACE_BASE_HALL_FLOOR_Y + 0.18;
      }
    }
  }

  public startRide(direction: SpaceRideDirection, fromRemote = false): void {
    if (this.active) return;
    const { world, player, vehicles, vessels, audio, showToast } = this.deps;

    this.active = true;
    this.remoteRideActive = false;
    this.direction = direction;
    this.elapsed = 0;
    this.lastMilestone = -1;
    if (fromRemote) {
      this.localX = -0.65;
      this.localZ = 0.45;
    } else {
      this.localX = 0.25;
      this.localZ = 0.0;
      this.deps.onRideStarted?.(direction);
    }

    // Activate curved Earth horizon, hinterland, cloud deck & hide flat 1986 ocean during ride
    this.ascentVista.setActive(true);
    world.setOceanVisible?.(false);
    if (this.deps.scene.fog instanceof THREE.FogExp2 && this.savedFogDensity === null) {
      this.savedFogDensity = this.deps.scene.fog.density;
    }

    if (direction === 'up') {
      player.setZeroGravity(false);
      player.teleport(
        SPACE_BASE_CLIMBER_X + this.localX,
        SPACE_BASE_HALL_FLOOR_Y + 0.4,
        SPACE_BASE_CLIMBER_Z + this.localZ,
        -Math.PI * 0.5
      );
      audio.playSpaceElevatorHum(RIDE_DURATION_SEC);
      this.deps.worldVoices?.triggerSpaceAnnouncement('launch_up');
      showToast('🚀 Lift-Kapsel gestartet — Du kannst dich frei bewegen & durch den Glasboden nach unten schauen!');
    } else {
      player.setZeroGravity(false);
      player.setSpacesuit(false);
      world.setEra('1986');
      vehicles.setEra('1986');
      vessels.setEra('1986');
      player.teleport(
        SPACE_BASE_CLIMBER_X + this.localX,
        SPACE_BASE_HALL_FLOOR_Y + 0.4 + MAX_VISUAL_ASCENT_M,
        SPACE_BASE_CLIMBER_Z + this.localZ,
        -Math.PI * 0.5
      );
      audio.playSpaceElevatorHum(RIDE_DURATION_SEC);
      this.deps.worldVoices?.triggerSpaceAnnouncement('launch_down');
      showToast('🌍 Rückfahrt nach Palm City \'86 — Abstieg in der Panorama-Kapsel...');
    }
  }

  public skipToDestination(): void {
    if (!this.active) return;
    this.finishRide();
  }

  public update(
    dt: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    inVr: boolean,
    vrCameraRig?: THREE.Group,
    vrLocoYaw?: number,
    vrAnalogX = 0,
    vrAnalogY = 0
  ): void {
    if (!this.active) return;
    const { world, player, showToast } = this.deps;

    const stepDt = Math.min(dt, 0.05);
    this.elapsed += stepDt;
    const t = THREE.MathUtils.clamp(this.elapsed / RIDE_DURATION_SEC, 0, 1);
    const smooth = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const heightOffset =
      this.direction === 'up'
        ? smooth * MAX_VISUAL_ASCENT_M
        : (1 - smooth) * MAX_VISUAL_ASCENT_M;

    const cabinY = SPACE_BASE_HALL_FLOOR_Y + 0.18 + heightOffset;
    if (world.spaceBaseClimber) {
      world.spaceBaseClimber.position.y = cabinY;
    }

    const heightRatio = THREE.MathUtils.clamp(heightOffset / MAX_VISUAL_ASCENT_M, 0, 1);
    this.ascentVista.update(heightRatio, cabinY);
    if (this.deps.scene.fog instanceof THREE.FogExp2 && this.savedFogDensity !== null) {
      // Thin out coastal fog as we ascend so the entire glowing coastline & curved Earth stay crisp!
      this.deps.scene.fog.density = THREE.MathUtils.lerp(this.savedFogDensity, 0.00014, heightRatio);
    }

    // Allow free WASD / VR stick movement inside the 4.8m x 4.8m panoramic glass capsule!
    const moveYaw = inVr && vrLocoYaw !== undefined ? vrLocoYaw : player.yaw;
    const fwdX = -Math.sin(moveYaw);
    const fwdZ = -Math.cos(moveYaw);
    const rgtX = Math.cos(moveYaw);
    const rgtZ = -Math.sin(moveYaw);

    let mx = 0;
    let mz = 0;
    if (inVr && Math.hypot(vrAnalogX, vrAnalogY) > 0.08) {
      mx = fwdX * -vrAnalogY + rgtX * vrAnalogX;
      mz = fwdZ * -vrAnalogY + rgtZ * vrAnalogX;
    } else {
      if (input.forward) {
        mx += fwdX;
        mz += fwdZ;
      }
      if (input.backward) {
        mx -= fwdX;
        mz -= fwdZ;
      }
      if (input.right) {
        mx += rgtX;
        mz += rgtZ;
      }
      if (input.left) {
        mx -= rgtX;
        mz -= rgtZ;
      }
    }
    const mLen = Math.hypot(mx, mz);
    let walkSpeed = 0;
    if (mLen > 1e-4) {
      walkSpeed = CAPSULE_WALK_SPEED;
      this.localX = THREE.MathUtils.clamp(
        this.localX + (mx / mLen) * walkSpeed * stepDt,
        -CAPSULE_HALF_INNER,
        CAPSULE_HALF_INNER
      );
      this.localZ = THREE.MathUtils.clamp(
        this.localZ + (mz / mLen) * walkSpeed * stepDt,
        -CAPSULE_HALF_INNER,
        CAPSULE_HALF_INNER
      );
    }

    const floorY = cabinY + 0.22;
    player.body.x = SPACE_BASE_CLIMBER_X + this.localX;
    player.body.y = floorY;
    player.body.z = SPACE_BASE_CLIMBER_Z + this.localZ;
    player.body.vx = 0;
    player.body.vy = 0;
    player.body.vz = 0;
    player.body.grounded = true;
    player.position.set(player.body.x, player.body.y, player.body.z);
    player.avatar.root.position.copy(player.position);
    player.avatar.root.rotation.set(0, player.yaw, 0);

    if (inVr && vrCameraRig) {
      player.avatar.setVisible(false);
      vrCameraRig.position.set(player.body.x, floorY, player.body.z);
    } else {
      // Allow looking nearly straight down (-85°) through the panoramic glass floor!
      const pitch = THREE.MathUtils.clamp(player.pitch, -1.48, 1.2);
      const cosP = Math.cos(pitch);
      const lookX = -Math.sin(player.yaw) * cosP;
      const lookY = Math.sin(pitch);
      const lookZ = -Math.cos(player.yaw) * cosP;

      if (player.cameraMode === 'first') {
        player.avatar.setVisible(false);
        camera.position.set(player.body.x, floorY + 1.62, player.body.z);
      } else {
        player.avatar.setVisible(true);
        player.avatar.update(stepDt, walkSpeed, true, 0);
        // Compact 3rd-person orbit clamped cleanly inside the glass capsule
        const camX = THREE.MathUtils.clamp(
          player.body.x - lookX * 1.9,
          SPACE_BASE_CLIMBER_X - 2.05,
          SPACE_BASE_CLIMBER_X + 2.05
        );
        const camY = THREE.MathUtils.clamp(
          floorY + 1.65 - lookY * 1.4,
          floorY + 0.45,
          cabinY + 3.22
        );
        const camZ = THREE.MathUtils.clamp(
          player.body.z - lookZ * 1.9,
          SPACE_BASE_CLIMBER_Z - 2.05,
          SPACE_BASE_CLIMBER_Z + 2.05
        );
        camera.position.set(camX, camY, camZ);
      }
      this.lookDirScratch.set(
        camera.position.x + lookX * 10,
        camera.position.y + lookY * 10,
        camera.position.z + lookZ * 10
      );
      camera.lookAt(this.lookDirScratch);
    }

    // Altitude milestone toasts during ascent
    if (this.direction === 'up') {
      const milestone = t >= 0.72 ? 2 : t >= 0.38 ? 1 : 0;
      if (milestone > this.lastMilestone && milestone > 0) {
        this.lastMilestone = milestone;
        if (milestone === 1) {
          this.deps.worldVoices?.triggerSpaceAnnouncement('karman');
          showToast('🛰 Höhe: 100 km (Kármán-Linie) — Atmosphäre verlassen...');
        } else if (milestone === 2) {
          this.deps.worldVoices?.triggerSpaceAnnouncement('approach');
          showToast('🛰 Höhe: 28.000 km — Anflug auf Gegengewichts-Raumstation...');
        }
      }
    }

    if (t >= 1.0) {
      this.finishRide();
    }
  }

  private finishRide(): void {
    const { world, player, vehicles, vessels, audio, showToast } = this.deps;
    this.active = false;
    this.ascentVista.setActive(false);
    world.setOceanVisible?.(true);
    if (this.deps.scene.fog instanceof THREE.FogExp2 && this.savedFogDensity !== null) {
      this.deps.scene.fog.density = this.savedFogDensity;
      this.savedFogDensity = null;
    }

    if (world.spaceBaseClimber) {
      world.spaceBaseClimber.position.y = SPACE_BASE_HALL_FLOOR_Y + 0.18;
    }

    if (this.direction === 'up') {
      world.setEra('orbit');
      vehicles.setEra('orbit');
      vessels.setEra('orbit');
      player.setZeroGravity(false);
      player.teleport(
        STATION_ARRIVAL_POS.x,
        STATION_ARRIVAL_POS.y,
        STATION_ARRIVAL_POS.z,
        STATION_ARRIVAL_YAW
      );
      audio.playSaveChime();
      this.deps.worldVoices?.triggerSpaceAnnouncement('arrived_orbit');
      showToast('🌌 Ankunft im Geostationären Orbit (35.786 km) — Willkommen auf der Raumstation!');
    } else {
      player.setZeroGravity(false);
      player.teleport(
        SPACE_BASE_RETURN_POS.x,
        SPACE_BASE_RETURN_POS.y,
        SPACE_BASE_RETURN_POS.z,
        SPACE_BASE_RETURN_YAW
      );
      audio.playSaveChime();
      this.deps.worldVoices?.triggerSpaceAnnouncement('arrived_earth');
      showToast('🌴 Willkommen zurück in Palm City \'86 — Weltraum-Lift Anker-Terminal.');
    }
  }
}
