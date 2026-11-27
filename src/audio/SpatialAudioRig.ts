import * as THREE from 'three';
import { WATERLINE_X } from '../world/CityLayout';
import {
  CLUB_CENTER_X,
  CLUB_CENTER_Z,
  CLUB_ENTRANCE_X,
  CLUB_ENTRANCE_Z,
  CLUB_FLOOR_Y,
  CLUB_STAGE_Y,
  type ClubAudioHint,
} from '../world/nightclub/NightclubLayout';

export interface SpatialListenerPose {
  readonly position: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly up: THREE.Vector3;
}

export interface SpatialAudioFrameInput {
  readonly listener: SpatialListenerPose;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerZ: number;
  readonly sirenSource?: THREE.Vector3 | null;
  readonly kittDashPos?: THREE.Vector3 | null;
  readonly engineSource?: THREE.Vector3 | null;
  readonly clubAudio?: ClubAudioHint;
}

// NY Pet Shop interior center (x ∈ [71.0, 86.2], z ∈ [16.0, 20.6])
const PET_SHOP_X = 78.6;
const PET_SHOP_Y = 1.55;
const PET_SHOP_Z = 18.3;

// Club Eclipse DJ stage & main subwoofer wall + dancefloor crowd center
const CLUB_DJ_X = 50.0;
const CLUB_DJ_Y = CLUB_STAGE_Y + 1.4;
const CLUB_DJ_Z = CLUB_CENTER_Z;
const CLUB_CROWD_X = CLUB_CENTER_X;
const CLUB_CROWD_Y = CLUB_FLOOR_Y + 1.5;
const CLUB_CROWD_Z = CLUB_CENTER_Z;

/**
 * Web Audio HRTF 3D Spatialization Rig (`panningModel = 'HRTF'`).
 *
 * Manages the `AudioListener` 3D head/camera pose and dedicated HRTF `PannerNode` buses
 * for Police Sirens, K.I.T.T.'s dashboard voice speaker, Club Eclipse bass/crowd,
 * Ocean surf, NY Pet Shop ambiance, and vehicle engine positioning.
 *
 * Uses `rolloffFactor = 0` so each bus delivers full binaural HRTF azimuth/elevation
 * cues when turning your head while preserving AudioEngine's calibrated distance &
 * occlusion gain curves without double-attenuation. Zero hot-loop allocations.
 */
export class SpatialAudioRig {
  public readonly oceanPanner: PannerNode;
  public readonly sirenPanner: PannerNode;
  public readonly voicePanner: PannerNode;
  public readonly clubMusicPanner: PannerNode;
  public readonly clubCrowdPanner: PannerNode;
  public readonly petShopPanner: PannerNode;
  public readonly enginePanner: PannerNode;
  public readonly backroomsPanner: PannerNode;

  private readonly ctx: AudioContext;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    this.oceanPanner = this.createHrtfPanner(destination);
    this.sirenPanner = this.createHrtfPanner(destination);
    this.voicePanner = this.createHrtfPanner(destination);
    this.clubMusicPanner = this.createHrtfPanner(destination);
    this.clubCrowdPanner = this.createHrtfPanner(destination);
    this.petShopPanner = this.createHrtfPanner(destination);
    this.enginePanner = this.createHrtfPanner(destination);
    this.backroomsPanner = this.createHrtfPanner(destination);

    // Initialize fixed world landmarks
    const now = ctx.currentTime;
    this.setPannerPosition(this.petShopPanner, PET_SHOP_X, PET_SHOP_Y, PET_SHOP_Z, now);
    this.setPannerPosition(this.clubMusicPanner, CLUB_DJ_X, CLUB_DJ_Y, CLUB_DJ_Z, now);
    this.setPannerPosition(this.clubCrowdPanner, CLUB_CROWD_X, CLUB_CROWD_Y, CLUB_CROWD_Z, now);
  }

  private createHrtfPanner(destination: AudioNode): PannerNode {
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = 1;
    panner.maxDistance = 1000;
    panner.rolloffFactor = 0;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.coneOuterGain = 1;
    panner.connect(destination);
    return panner;
  }

  public update(input: SpatialAudioFrameInput): void {
    const now = this.ctx.currentTime;
    const { listener, playerX, playerY, playerZ } = input;

    // 1. Update Web Audio 3D AudioListener pose (matches VR HMD or Desktop camera)
    this.updateListener(listener.position, listener.forward, listener.up, now);

    // 2. Ocean surf: emanates from the eastern shoreline (+X) parallel to the player's Z
    const oceanX =
      playerX < WATERLINE_X
        ? WATERLINE_X + 10
        : playerX + 12;
    this.setPannerPosition(this.oceanPanner, oceanX, 0.2, playerZ, now);

    // 3. Police siren: tracks nearest alerted cruiser or active player police roof lightbar
    if (input.sirenSource) {
      this.setPannerPosition(
        this.sirenPanner,
        input.sirenSource.x,
        input.sirenSource.y,
        input.sirenSource.z,
        now
      );
    } else {
      // Fallback: place slightly ahead of listener so ambient wanted sirens stay centered
      this.setPannerPosition(
        this.sirenPanner,
        listener.position.x + listener.forward.x * 8,
        listener.position.y + 1.5,
        listener.position.z + listener.forward.z * 8,
        now
      );
    }

    // 4. K.I.T.T. cockpit voicebox speaker: anchored directly on K.I.T.T.'s center dashboard
    if (input.kittDashPos) {
      this.setPannerPosition(
        this.voicePanner,
        input.kittDashPos.x,
        input.kittDashPos.y,
        input.kittDashPos.z,
        now
      );
    } else {
      this.setPannerPosition(
        this.voicePanner,
        listener.position.x + listener.forward.x * 0.75,
        listener.position.y - 0.12,
        listener.position.z + listener.forward.z * 0.75,
        now
      );
    }

    // 5. Vehicle engine: positioned at the active vehicle's engine bay (hood or rear)
    if (input.engineSource) {
      this.setPannerPosition(
        this.enginePanner,
        input.engineSource.x,
        input.engineSource.y,
        input.engineSource.z,
        now
      );
    } else {
      this.setPannerPosition(
        this.enginePanner,
        playerX,
        playerY + 0.6,
        playerZ,
        now
      );
    }

    // 6. Club Eclipse bass/music: from DJ subwoofer wall inside, or front entrance outside
    if (input.clubAudio) {
      if (input.clubAudio.zone === 'outside') {
        this.setPannerPosition(
          this.clubMusicPanner,
          CLUB_ENTRANCE_X,
          CLUB_FLOOR_Y + 2.0,
          CLUB_ENTRANCE_Z,
          now
        );
      } else {
        this.setPannerPosition(this.clubMusicPanner, CLUB_DJ_X, CLUB_DJ_Y, CLUB_DJ_Z, now);
      }
    }
  }

  public setBackroomsCuePosition(x: number, y: number, z: number): void {
    this.setPannerPosition(this.backroomsPanner, x, y, z, this.ctx.currentTime);
  }

  private updateListener(
    pos: THREE.Vector3,
    fwd: THREE.Vector3,
    up: THREE.Vector3,
    now: number
  ): void {
    if (
      !Number.isFinite(pos.x) ||
      !Number.isFinite(pos.y) ||
      !Number.isFinite(pos.z) ||
      !Number.isFinite(fwd.x) ||
      !Number.isFinite(fwd.y) ||
      !Number.isFinite(fwd.z) ||
      !Number.isFinite(up.x) ||
      !Number.isFinite(up.y) ||
      !Number.isFinite(up.z)
    ) {
      return;
    }

    const listener = this.ctx.listener;
    if (listener.positionX) {
      const tc = 0.014;
      listener.positionX.setTargetAtTime(pos.x, now, tc);
      listener.positionY.setTargetAtTime(pos.y, now, tc);
      listener.positionZ.setTargetAtTime(pos.z, now, tc);
      listener.forwardX.setTargetAtTime(fwd.x, now, tc);
      listener.forwardY.setTargetAtTime(fwd.y, now, tc);
      listener.forwardZ.setTargetAtTime(fwd.z, now, tc);
      listener.upX.setTargetAtTime(up.x, now, tc);
      listener.upY.setTargetAtTime(up.y, now, tc);
      listener.upZ.setTargetAtTime(up.z, now, tc);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(pos.x, pos.y, pos.z);
      listener.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  private setPannerPosition(
    panner: PannerNode,
    x: number,
    y: number,
    z: number,
    now: number
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (panner.positionX) {
      const tc = 0.02;
      panner.positionX.setTargetAtTime(x, now, tc);
      panner.positionY.setTargetAtTime(y, now, tc);
      panner.positionZ.setTargetAtTime(z, now, tc);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(x, y, z);
    }
  }
}
