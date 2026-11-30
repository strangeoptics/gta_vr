import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import { PlayerAvatar } from '../player/PlayerAvatar';
import {
  sanitizeAppearance,
  type CharacterAppearance,
  type OutfitId,
  type WeaponId,
} from '../player/PlayerLoadout';
import type { MinimapRemotePlayerMarker, TimeEra } from '../types';
import { createCanvas } from '../world/kit/MaterialLibrary';
import { MultiplayerClient } from './MultiplayerClient';
import type {
  MultiplayerConnectionStatus,
  MultiplayerStatusSnapshot,
  NetAtmosphereState,
  NetChatMessage,
  NetPlayerEventData,
  NetPlayerEventKind,
  NetPlayerState,
  NetTrafficCarTuple,
  NetVehicleState,
  NetVesselState,
  NetVrPose,
  NetWorldState,
} from './MultiplayerTypes';

const SEND_INTERVAL_SEC = 1 / 20; // 20 Hz (50 ms) sweet spot for ~80 ms snapshot interpolation
const TRAFFIC_SEND_INTERVAL_SEC = 1 / 6; // 6 Hz host AI traffic sync
const ATMO_SEND_INTERVAL_SEC = 2.0; // 0.5 Hz host weather & clock sync
const APPEARANCE_HEARTBEAT_SEC = 5.0;
const SNAPSHOT_BUFFER_CAP = 10;
const BASE_INTERP_DELAY_MS = 85;
const MAX_INTERP_DELAY_MS = 220;
const MAX_EXTRAPOLATION_MS = 120;
const TELEPORT_SNAP_DIST_SQ = 26 * 26;
const MAX_REMOTE_PLAYERS = 8;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

interface PeerSnapshot {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  aimPitch: number;
  aimYawOffset: number;
  speed: number;
  steerAngle: number;
  crankAngle: number;
  bikeLean: number;
}

interface RemotePeerEntry {
  readonly id: string;
  readonly avatar: PlayerAvatar;
  readonly nameTagSprite: THREE.Sprite;
  readonly nameTagTexture: THREE.CanvasTexture;
  readonly nameTagMat: THREE.SpriteMaterial;
  readonly snapshots: PeerSnapshot[];
  snapCount: number;
  clockOffsetMs: number;
  clockInitialized: boolean;
  name: string;
  outfitId: OutfitId;
  appearanceKey: string;
  weaponId: WeaponId;
  era: TimeEra;
  spacesuit: boolean;
  grounded: boolean;
  seated: boolean;
  swimming: boolean;
  dancing: boolean;
  inVehicle: boolean;
  hasVehicle: boolean;
  hasVessel: boolean;
  hasVrPose: boolean;
  readonly vehicleState: NetVehicleState;
  readonly predictedVehicle: NetVehicleState;
  readonly vesselState: NetVesselState;
  readonly predictedVessel: NetVesselState;
  readonly vrPoseTarget: NetVrPose;
  readonly vrPoseCurrent: NetVrPose;
  speed: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  currentAimPitch: number;
  currentAimYawOffset: number;
  currentSteer: number;
  currentCrank: number;
  currentLean: number;
}

export interface RemotePlayerManagerHooks {
  onToast?: (message: string) => void;
  onTrafficSnapshot?: (cars: readonly NetTrafficCarTuple[]) => void;
  onAtmosphereSync?: (atmo: NetAtmosphereState) => void;
  onWorldStateSync?: (worldState: NetWorldState) => void;
  onChatMessage?: (msg: NetChatMessage) => void;
  onPeerAction?: (peerName: string, kind: NetPlayerEventKind, data?: NetPlayerEventData) => void;
}

interface RemoteTracerSlot {
  line: THREE.Line;
  positions: Float32Array;
  material: THREE.LineBasicMaterial;
  life: number;
}

const REMOTE_TRACER_POOL_SIZE = 8;
const REMOTE_TRACER_DURATION = 0.14;

/**
 * Manages remote multiplayer avatars, smooth network interpolation, 80s neon nameplates,
 * era visibility filtering, and zero-allocation minimap markers.
 */
export class RemotePlayerManager {
  private readonly root: THREE.Group;
  private readonly client: MultiplayerClient;
  private readonly peers = new Map<string, RemotePeerEntry>();
  private readonly minimapMarkers: MinimapRemotePlayerMarker[] = [];
  private readonly remoteVehicleList: NetVehicleState[] = [];
  private readonly remoteVesselList: NetVesselState[] = [];
  private readonly tracerPool: RemoteTracerSlot[] = [];
  private readonly remoteMuzzleTmp = new THREE.Vector3();
  private tracerCursor = 0;
  private vehicleBumpCooldown = 0;

  private sendAccum = SEND_INTERVAL_SEC;
  private trafficSendAccum = 0;
  private atmoSendAccum = ATMO_SEND_INTERVAL_SEC;
  private lastSentAtmoKey = '';
  private appearanceSendTimer = APPEARANCE_HEARTBEAT_SEC;
  private lastSentAppearanceKey = '';
  private status: MultiplayerConnectionStatus = 'offline';
  private room = 'palm86';
  private isHost = false;
  private serverRoomCount = 1;
  private readonly outgoingVesselScratch: NetVesselState = {
    id: '',
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    rudderAngle: 0,
    pitch: 0,
    roll: 0,
    height: 3.0,
  };
  private readonly outgoingAtmoScratch: NetAtmosphereState = {
    timeOfDay: 0.34,
    timePreset: 'auto',
    weatherMode: 'auto',
    rainIntensity: 0,
    stormIntensity: 0,
  };
  private readonly outgoingVrPoseScratch: NetVrPose = {
    headPitch: 0,
    headYawOff: 0,
    lx: -0.26,
    ly: 1.05,
    lz: 0.25,
    rx: 0.26,
    ry: 1.05,
    rz: 0.25,
  };
  private readonly outgoingVehicleScratch: NetVehicleState = {
    id: '',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    sirenOn: false,
    airborne: false,
    crankAngle: 0,
    bikeLean: 0,
    isBicycle: false,
    height: 1.5,
    health: 100,
    destroyed: false,
  };
  private readonly outgoingStateScratch: Omit<NetPlayerState, 'id'> = {
    name: '',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    grounded: true,
    seated: false,
    swimming: false,
    inVehicle: false,
    vehicle: null,
    spacesuit: false,
    outfitId: 'ocean-classic',
    weaponId: 'none',
    era: '1986',
  };

  constructor(
    scene: THREE.Scene,
    private readonly hooks: RemotePlayerManagerHooks = {}
  ) {
    this.root = new THREE.Group();
    this.root.name = 'MultiplayerRemotePlayers';
    scene.add(this.root);

    for (let i = 0; i < REMOTE_TRACER_POOL_SIZE; i++) {
      const positions = new Float32Array(6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.LineBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.92,
      });
      const line = new THREE.Line(geo, material);
      line.visible = false;
      line.frustumCulled = false;
      this.root.add(line);
      this.tracerPool.push({ line, positions, material, life: 0 });
    }

    this.client = new MultiplayerClient({
      onStatusChange: (status, room) => {
        const wasConnected = this.status === 'connected';
        this.status = status;
        this.room = room;
        if (status === 'connected') {
          this.sendAccum = SEND_INTERVAL_SEC;
        } else if (wasConnected && status === 'offline') {
          this.isHost = false;
          this.serverRoomCount = 1;
          this.clearAllPeers();
        }
      },
      onWelcome: (_selfId, room, existingPeers, count, isHost, worldState) => {
        this.room = room;
        this.isHost = isHost;
        this.serverRoomCount = Math.max(1, count);
        this.sendAccum = SEND_INTERVAL_SEC;
        this.appearanceSendTimer = APPEARANCE_HEARTBEAT_SEC;
        this.clearAllPeers();
        for (let i = 0; i < existingPeers.length; i++) {
          this.upsertPeer(existingPeers[i], false);
        }
        if (worldState) {
          this.hooks.onWorldStateSync?.(worldState);
        }
      },
      onHostChange: (isHost) => {
        this.isHost = isHost;
        if (isHost) {
          this.hooks.onToast?.('🌐 Du bist jetzt Host — der KI-Verkehr läuft über dich.');
        }
      },
      onRoomCount: (count) => {
        this.serverRoomCount = Math.max(1, count);
        this.sendAccum = SEND_INTERVAL_SEC;
        this.appearanceSendTimer = APPEARANCE_HEARTBEAT_SEC;
        this.atmoSendAccum = ATMO_SEND_INTERVAL_SEC;
      },
      onPeerState: (state) => {
        this.upsertPeer(state, true);
      },
      onTrafficSnapshot: (cars) => {
        if (!this.isHost) {
          this.hooks.onTrafficSnapshot?.(cars);
        }
      },
      onAtmosphereSync: (atmo) => {
        if (!this.isHost) {
          this.hooks.onAtmosphereSync?.(atmo);
        }
      },
      onChatMessage: (msg) => {
        this.hooks.onChatMessage?.(msg);
      },
      onPeerLeave: (peerId, count) => {
        if (typeof count === 'number') {
          this.serverRoomCount = Math.max(1, count);
        }
        const removed = this.removePeer(peerId);
        if (removed) {
          this.hooks.onToast?.(`🌐 ${removed.name} hat Palm City verlassen.`);
        }
      },
      onPeerEvent: (peerId, kind, data) => {
        this.applyPeerEvent(peerId, kind, data);
      },
    });

    this.client.connect();
  }

  public getStatusSnapshot(): MultiplayerStatusSnapshot {
    const diag = this.client.getDiagnostics();
    return {
      status: this.status,
      room: this.room,
      isHost: this.isHost,
      remoteCount: Math.max(this.peers.size, this.serverRoomCount - 1),
      pingMs: diag.pingMs,
      jitterMs: diag.jitterMs,
      rxHz: diag.rxHz,
    };
  }

  public isRemoteTrafficGuest(): boolean {
    return this.status === 'connected' && !this.isHost;
  }

  /** Broadcasts the host's AI traffic snapshot at 12 Hz when at least one other player is in the room. */
  public sendTrafficIfHost(
    dt: number,
    getSnapshot: () => readonly NetTrafficCarTuple[]
  ): void {
    if (this.status !== 'connected' || !this.isHost || this.serverRoomCount <= 1) return;
    this.trafficSendAccum += dt;
    if (this.trafficSendAccum >= TRAFFIC_SEND_INTERVAL_SEC) {
      this.trafficSendAccum = Math.min(
        TRAFFIC_SEND_INTERVAL_SEC,
        this.trafficSendAccum - TRAFFIC_SEND_INTERVAL_SEC
      );
      const snap = getSnapshot();
      if (snap.length > 0) {
        this.client.sendTrafficSnapshot(snap);
      }
    }
  }

  /** Broadcasts host time-of-day & weather state periodically (or immediately on preset change). */
  public sendAtmosphereIfHost(
    dt: number,
    atmo: NetAtmosphereState | null
  ): void {
    if (!atmo || this.status !== 'connected' || !this.isHost || this.serverRoomCount <= 1) return;
    this.atmoSendAccum += dt;
    const key = `${atmo.timePreset}|${atmo.weatherMode}`;
    if (this.atmoSendAccum >= ATMO_SEND_INTERVAL_SEC || key !== this.lastSentAtmoKey) {
      this.atmoSendAccum = 0;
      this.lastSentAtmoKey = key;
      const dst = this.outgoingAtmoScratch;
      dst.timeOfDay = round3(atmo.timeOfDay);
      dst.timePreset = atmo.timePreset;
      dst.weatherMode = atmo.weatherMode;
      dst.rainIntensity = round3(atmo.rainIntensity);
      dst.stormIntensity = round3(atmo.stormIntensity);
      this.client.sendAtmosphere(dst);
    }
  }

  public getSelfId(): string | null {
    return this.client.getSelfId();
  }

  /** Finds a connected remote peer by optional partial name (or returns the first peer if omitted). */
  public findPeer(nameQuery?: string): {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    era: TimeEra;
  } | null {
    const query = nameQuery?.trim().toLowerCase() ?? '';
    let fallback: RemotePeerEntry | null = null;
    for (const peer of this.peers.values()) {
      if (!fallback) fallback = peer;
      if (query.length === 0 || peer.name.toLowerCase().includes(query)) {
        return {
          id: peer.id,
          name: peer.name,
          x: peer.currentX,
          y: peer.currentY,
          z: peer.currentZ,
          yaw: peer.currentYaw,
          era: peer.era,
        };
      }
    }
    if (!fallback || query.length > 0) return null;
    return {
      id: fallback.id,
      name: fallback.name,
      x: fallback.currentX,
      y: fallback.currentY,
      z: fallback.currentZ,
      yaw: fallback.currentYaw,
      era: fallback.era,
    };
  }

  public sendLocalEvent(kind: NetPlayerEventKind, data?: NetPlayerEventData): void {
    this.client.sendEvent(kind, data);
  }

  public sendChat(name: string, text: string): void {
    this.client.sendChat(name, text);
  }

  public update(
    dt: number,
    localEra: TimeEra,
    localState: Omit<NetPlayerState, 'id'>
  ): void {
    // 1. Broadcast compact local player state at 30 Hz (jitter-free accumulator)
    if (this.status === 'connected') {
      this.sendAccum += dt;
      this.appearanceSendTimer += dt;
      if (this.sendAccum >= SEND_INTERVAL_SEC) {
        this.sendAccum = Math.min(SEND_INTERVAL_SEC, this.sendAccum - SEND_INTERVAL_SEC);
        const out = this.outgoingStateScratch;
        out.t = Math.round(performance.now());
        out.name = localState.name;
        out.x = round3(localState.x);
        out.y = round3(localState.y);
        out.z = round3(localState.z);
        out.yaw = round3(localState.yaw);
        out.aimPitch = round3(localState.aimPitch ?? 0);
        out.aimYawOffset = round3(localState.aimYawOffset ?? 0);
        out.speed = round3(localState.speed);
        out.grounded = localState.grounded;
        out.seated = localState.seated;
        out.swimming = localState.swimming;
        out.dancing = Boolean(localState.dancing);
        out.inVehicle = localState.inVehicle;
        out.spacesuit = localState.spacesuit;
        out.outfitId = localState.outfitId;
        out.weaponId = localState.weaponId;
        out.era = localState.era;

        if (localState.vehicle) {
          const ov = this.outgoingVehicleScratch;
          const sv = localState.vehicle;
          ov.id = sv.id;
          ov.x = round3(sv.x);
          ov.y = round3(sv.y);
          ov.z = round3(sv.z);
          ov.yaw = round3(sv.yaw);
          ov.speed = round3(sv.speed);
          ov.steerAngle = round3(sv.steerAngle);
          ov.sirenOn = sv.sirenOn;
          ov.airborne = sv.airborne;
          ov.crankAngle = round3(sv.crankAngle);
          ov.bikeLean = round3(sv.bikeLean);
          ov.isBicycle = sv.isBicycle;
          ov.height = sv.height !== undefined ? round3(sv.height) : 1.5;
          ov.radioIdx = sv.radioIdx;
          ov.paintPrimaryHex = sv.paintPrimaryHex;
          ov.paintSecondaryHex = sv.paintSecondaryHex;
          ov.health = Math.round(sv.health);
          ov.destroyed = sv.destroyed;
          out.vehicle = ov;
        } else {
          out.vehicle = null;
        }

        if (localState.vessel) {
          const os = this.outgoingVesselScratch;
          const ss = localState.vessel;
          os.id = ss.id;
          os.x = round3(ss.x);
          os.z = round3(ss.z);
          os.yaw = round3(ss.yaw);
          os.speed = round3(ss.speed);
          os.rudderAngle = round3(ss.rudderAngle);
          os.pitch = round3(ss.pitch);
          os.roll = round3(ss.roll);
          os.height = ss.height !== undefined ? round3(ss.height) : 3.0;
          out.vessel = os;
        } else {
          out.vessel = null;
        }

        if (localState.vrPose) {
          const ovr = this.outgoingVrPoseScratch;
          const svr = localState.vrPose;
          ovr.headPitch = round3(svr.headPitch);
          ovr.headYawOff = round3(svr.headYawOff);
          ovr.lx = round3(svr.lx);
          ovr.ly = round3(svr.ly);
          ovr.lz = round3(svr.lz);
          ovr.rx = round3(svr.rx);
          ovr.ry = round3(svr.ry);
          ovr.rz = round3(svr.rz);
          out.vrPose = ovr;
        } else {
          out.vrPose = null;
        }

        const appKey = localState.appearance
          ? this.appearanceSignature(localState.appearance)
          : '';
        if (
          localState.appearance &&
          (appKey !== this.lastSentAppearanceKey ||
            this.appearanceSendTimer >= APPEARANCE_HEARTBEAT_SEC)
        ) {
          out.appearance = localState.appearance;
          this.lastSentAppearanceKey = appKey;
          this.appearanceSendTimer = 0;
        } else {
          out.appearance = undefined;
        }

        this.client.sendState(out);
      }
    }

    // 2. Sample timestamped snapshot interpolation buffer for every remote peer (zero allocations)
    const nowMs = performance.now();
    const diag = this.client.getDiagnostics();
    const interpDelayMs = THREE.MathUtils.clamp(
      BASE_INTERP_DELAY_MS + diag.jitterMs * 1.6,
      70,
      MAX_INTERP_DELAY_MS
    );
    let markerCount = 0;
    this.remoteVehicleList.length = 0;
    this.remoteVesselList.length = 0;

    for (const peer of this.peers.values()) {
      const sameEra = peer.era === localEra;
      const ridingBicycle = sameEra && peer.hasVehicle && peer.vehicleState.isBicycle;
      const drivingCar = sameEra && peer.hasVehicle && !peer.vehicleState.isBicycle;
      const pilotingVessel = sameEra && peer.hasVessel;
      const shouldShowAvatar = sameEra && (!peer.inVehicle || ridingBicycle);
      peer.avatar.setVisible(shouldShowAvatar);
      peer.nameTagSprite.visible = sameEra;

      const prevYaw = peer.currentYaw;
      this.samplePeerBuffer(peer, nowMs - peer.clockOffsetMs - interpDelayMs);

      if (sameEra && peer.hasVehicle) {
        const pv = peer.predictedVehicle;
        const sv = peer.vehicleState;
        pv.id = sv.id;
        pv.driverName = peer.name;
        pv.x = peer.currentX;
        pv.y = peer.currentY;
        pv.z = peer.currentZ;
        pv.yaw = peer.currentYaw;
        pv.speed = peer.speed;
        pv.steerAngle = peer.currentSteer;
        pv.sirenOn = sv.sirenOn;
        pv.airborne = sv.airborne;
        pv.crankAngle = peer.currentCrank;
        pv.bikeLean = peer.currentLean;
        pv.isBicycle = sv.isBicycle;
        pv.height = sv.height;
        pv.radioIdx = sv.radioIdx;
        pv.paintPrimaryHex = sv.paintPrimaryHex;
        pv.paintSecondaryHex = sv.paintSecondaryHex;
        pv.health = sv.health;
        pv.destroyed = sv.destroyed;
        this.remoteVehicleList.push(pv);
      } else if (pilotingVessel) {
        const ps = peer.predictedVessel;
        const ss = peer.vesselState;
        ps.id = ss.id;
        ps.x = peer.currentX;
        ps.z = peer.currentZ;
        ps.yaw = peer.currentYaw;
        ps.speed = peer.speed;
        ps.rudderAngle = peer.currentSteer;
        ps.pitch = ss.pitch;
        ps.roll = peer.currentLean;
        ps.height = ss.height;
        this.remoteVesselList.push(ps);
      }

      if (ridingBicycle) {
        peer.avatar.root.position.set(peer.currentX, peer.currentY, peer.currentZ);
        peer.avatar.root.rotation.set(0, peer.currentYaw, peer.currentLean);
        peer.avatar.updateCycling(
          dt,
          peer.currentCrank,
          peer.currentSteer,
          peer.speed,
          peer.vehicleState.airborne,
          Math.abs(peer.speed) > 10.5
        );
        peer.nameTagSprite.position.set(peer.currentX, peer.currentY + 2.05, peer.currentZ);
      } else if (shouldShowAvatar) {
        peer.avatar.root.position.set(peer.currentX, peer.currentY, peer.currentZ);
        peer.avatar.root.rotation.set(0, peer.currentYaw, 0);
        const turnRate = dt > 1e-4 ? wrapAngle(peer.currentYaw - prevYaw) / dt : 0;
        if (peer.hasVrPose) {
          const vrAlpha = 1 - Math.exp(-18 * dt);
          const c = peer.vrPoseCurrent;
          const tgt = peer.vrPoseTarget;
          c.headPitch += (tgt.headPitch - c.headPitch) * vrAlpha;
          c.headYawOff += (tgt.headYawOff - c.headYawOff) * vrAlpha;
          c.lx += (tgt.lx - c.lx) * vrAlpha;
          c.ly += (tgt.ly - c.ly) * vrAlpha;
          c.lz += (tgt.lz - c.lz) * vrAlpha;
          c.rx += (tgt.rx - c.rx) * vrAlpha;
          c.ry += (tgt.ry - c.ry) * vrAlpha;
          c.rz += (tgt.rz - c.rz) * vrAlpha;
          peer.avatar.setVrHandTargets(true, c.headPitch, c.headYawOff, c.lx, c.ly, c.lz, c.rx, c.ry, c.rz);
        } else {
          peer.avatar.setVrHandTargets(false);
        }
        peer.avatar.setAimAngles(peer.currentAimPitch, peer.currentAimYawOffset);
        peer.avatar.setDancing(peer.dancing, (nowMs * 0.0021) % 1, 0.72);
        peer.avatar.update(dt, peer.speed, peer.grounded, turnRate, peer.seated, peer.swimming);
        peer.nameTagSprite.position.set(peer.currentX, peer.currentY + 2.08, peer.currentZ);
      } else if (drivingCar) {
        // Float neon nameplate cleanly above the driven vehicle's roof (including tall RVs like Fleetwood Bounder)
        const roofHeight = peer.vehicleState.height ?? 1.5;
        peer.nameTagSprite.position.set(
          peer.currentX,
          peer.currentY + Math.max(1.3, roofHeight) + 0.65,
          peer.currentZ
        );
      } else if (pilotingVessel) {
        const helmHeight = peer.vesselState.height ?? 3.0;
        peer.nameTagSprite.position.set(peer.currentX, peer.currentY + helmHeight, peer.currentZ);
      } else if (peer.inVehicle) {
        // Remote peer riding as passenger: stack nameplate cleanly above the driver's nameplate
        peer.nameTagSprite.position.set(peer.currentX, peer.currentY + 2.65, peer.currentZ);
      }

      if (sameEra) {
        let marker = this.minimapMarkers[markerCount];
        if (!marker) {
          marker = { x: 0, z: 0, yaw: 0, name: peer.name };
          this.minimapMarkers[markerCount] = marker;
        }
        marker.x = peer.currentX;
        marker.z = peer.currentZ;
        marker.yaw = peer.currentYaw;
        marker.name = peer.name;
        markerCount++;
      }
    }

    this.minimapMarkers.length = markerCount;

    // 3. Fade active remote bullet tracers (zero allocations)
    for (let i = 0; i < this.tracerPool.length; i++) {
      const slot = this.tracerPool[i];
      if (slot.life <= 0) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.life = 0;
        slot.line.visible = false;
      } else {
        slot.material.opacity = (slot.life / REMOTE_TRACER_DURATION) * 0.92;
      }
    }
  }

  public getRemoteVehicles(): readonly NetVehicleState[] {
    return this.remoteVehicleList;
  }

  public getRemoteVessels(): readonly NetVesselState[] {
    return this.remoteVesselList;
  }

  /**
   * Resolves soft cylinder-vs-cylinder collision against on-foot remote peers
   * and applies comedic knockback/tumble when bumped by a fast remote vehicle.
   * Returns the bumping driver's name if a vehicle bump occurred this frame.
   */
  public resolveLocalPlayerCollisions(
    dt: number,
    localEra: TimeEra,
    body: { x: number; y: number; z: number; vx: number; vy: number; vz: number; grounded: boolean }
  ): string | null {
    if (this.vehicleBumpCooldown > 0) {
      this.vehicleBumpCooldown = Math.max(0, this.vehicleBumpCooldown - dt);
    }

    let bumpedByDriver: string | null = null;
    const minPlayerDist = 0.78;
    const minPlayerDistSq = minPlayerDist * minPlayerDist;

    for (const peer of this.peers.values()) {
      if (peer.era !== localEra) continue;

      if (!peer.inVehicle) {
        // Soft player-to-player cylinder push-out so players cannot walk through each other
        if (Math.abs(body.y - peer.currentY) > 1.65) continue;
        const dx = body.x - peer.currentX;
        const dz = body.z - peer.currentZ;
        const dSq = dx * dx + dz * dz;
        if (dSq > 1e-5 && dSq < minPlayerDistSq) {
          const dist = Math.sqrt(dSq);
          const push = (minPlayerDist - dist) * 0.65;
          body.x += (dx / dist) * push;
          body.z += (dz / dist) * push;
        }
      } else if (
        peer.hasVehicle &&
        this.vehicleBumpCooldown <= 0 &&
        Math.abs(peer.speed) > 3.2 &&
        Math.abs(body.y - peer.currentY) < 2.2
      ) {
        // Moving remote vehicle bump -> playful knockback impulse & stumble animation
        const hitRadius = peer.vehicleState.isBicycle ? 1.05 : 1.95;
        const dx = body.x - peer.currentX;
        const dz = body.z - peer.currentZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < hitRadius * hitRadius) {
          const speedAbs = Math.abs(peer.speed);
          const fwdX = Math.sin(peer.currentYaw) * Math.sign(peer.speed);
          const fwdZ = Math.cos(peer.currentYaw) * Math.sign(peer.speed);
          const dist = Math.max(0.1, Math.sqrt(dSq));
          const dirX = (dx / dist) * 0.55 + fwdX * 0.45;
          const dirZ = (dz / dist) * 0.55 + fwdZ * 0.45;
          const dLen = Math.hypot(dirX, dirZ) || 1;
          const impulse = THREE.MathUtils.clamp(speedAbs * 0.72, 5.0, 14.5);

          body.vx = (dirX / dLen) * impulse;
          body.vz = (dirZ / dLen) * impulse;
          body.vy = Math.max(body.vy, THREE.MathUtils.clamp(3.8 + speedAbs * 0.14, 4.0, 7.6));
          body.grounded = false;
          body.x += (dirX / dLen) * 0.45;
          body.z += (dirZ / dLen) * 0.45;

          this.vehicleBumpCooldown = 1.4;
          bumpedByDriver = peer.name;
        }
      }
    }

    return bumpedByDriver;
  }

  public getMinimapMarkers(): readonly MinimapRemotePlayerMarker[] {
    return this.minimapMarkers;
  }

  public dispose(): void {
    this.client.dispose();
    this.clearAllPeers();
    for (let i = 0; i < this.tracerPool.length; i++) {
      const slot = this.tracerPool[i];
      this.root.remove(slot.line);
      slot.line.geometry.dispose();
      slot.material.dispose();
    }
    this.tracerPool.length = 0;
    this.root.parent?.remove(this.root);
  }

  private appearanceSignature(a: CharacterAppearance): string {
    return `${a.bodyType}|${a.outfitStyle}|${a.fabricPattern}|${a.shirtHex}|${a.innerTeeHex}|${a.pantsHex}|${a.shoeHex}|${a.skinHex}|${a.hairHex}|${a.hairStyle}|${a.glassesStyle}|${a.beardStyle}|${a.hasCap ? 1 : 0}|${a.capHex}|${a.hasWatch ? 1 : 0}`;
  }

  private pushSnapshot(
    peer: RemotePeerEntry,
    nowMs: number,
    srcT: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    aimPitch: number,
    aimYawOffset: number,
    speed: number,
    steerAngle: number,
    crankAngle: number,
    bikeLean: number
  ): void {
    const sampleOffset = nowMs - srcT;
    if (!peer.clockInitialized || Math.abs(sampleOffset - peer.clockOffsetMs) > 1500) {
      peer.clockOffsetMs = sampleOffset;
      peer.clockInitialized = true;
      peer.snapCount = 0;
    } else {
      // Track lowest-latency baseline quickly and drift slowly upward to absorb jitter smoothly
      const rate = sampleOffset < peer.clockOffsetMs ? 0.25 : 0.025;
      peer.clockOffsetMs += (sampleOffset - peer.clockOffsetMs) * rate;
    }

    if (peer.snapCount > 0) {
      const latest = peer.snapshots[peer.snapCount - 1];
      if (srcT <= latest.t) return; // Ignore out-of-order / duplicate timestamp
      const dx = x - latest.x;
      const dy = y - latest.y;
      const dz = z - latest.z;
      if (dx * dx + dy * dy + dz * dz > TELEPORT_SNAP_DIST_SQ) {
        peer.snapCount = 0;
      }
    }

    let slot: PeerSnapshot;
    if (peer.snapCount < SNAPSHOT_BUFFER_CAP) {
      slot = peer.snapshots[peer.snapCount];
      peer.snapCount++;
    } else {
      // Shift oldest slot to back without allocating
      slot = peer.snapshots[0];
      for (let i = 0; i < SNAPSHOT_BUFFER_CAP - 1; i++) {
        peer.snapshots[i] = peer.snapshots[i + 1];
      }
      peer.snapshots[SNAPSHOT_BUFFER_CAP - 1] = slot;
    }

    slot.t = srcT;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.yaw = yaw;
    slot.aimPitch = aimPitch;
    slot.aimYawOffset = aimYawOffset;
    slot.speed = speed;
    slot.steerAngle = steerAngle;
    slot.crankAngle = crankAngle;
    slot.bikeLean = bikeLean;
  }

  private samplePeerBuffer(peer: RemotePeerEntry, renderT: number): void {
    const n = peer.snapCount;
    if (n === 0) return;

    const first = peer.snapshots[0];
    if (n === 1 || renderT <= first.t) {
      peer.currentX = first.x;
      peer.currentY = first.y;
      peer.currentZ = first.z;
      peer.currentYaw = first.yaw;
      peer.currentAimPitch = first.aimPitch;
      peer.currentAimYawOffset = first.aimYawOffset;
      peer.speed = first.speed;
      peer.currentSteer = first.steerAngle;
      peer.currentCrank = first.crankAngle;
      peer.currentLean = first.bikeLean;
      return;
    }

    const last = peer.snapshots[n - 1];
    if (renderT >= last.t) {
      // Gentle bounded extrapolation using the actual measured velocity between the last 2 real snapshots
      const prev = peer.snapshots[n - 2];
      const dtAB = last.t - prev.t;
      const extraMs = Math.min(MAX_EXTRAPOLATION_MS, renderT - last.t);
      if (dtAB >= 8 && dtAB <= 400 && extraMs > 0) {
        const k = extraMs / dtAB;
        peer.currentX = last.x + (last.x - prev.x) * k;
        peer.currentY = last.y + (last.y - prev.y) * k;
        peer.currentZ = last.z + (last.z - prev.z) * k;
        peer.currentYaw = wrapAngle(last.yaw + wrapAngle(last.yaw - prev.yaw) * k);
      } else {
        peer.currentX = last.x;
        peer.currentY = last.y;
        peer.currentZ = last.z;
        peer.currentYaw = last.yaw;
      }
      peer.speed = last.speed;
      peer.currentAimPitch = last.aimPitch;
      peer.currentAimYawOffset = last.aimYawOffset;
      peer.currentSteer = last.steerAngle;
      peer.currentCrank = last.crankAngle;
      peer.currentLean = last.bikeLean;
      return;
    }

    // Standard Valve-style interpolation between two real snapshots A <= renderT <= B
    for (let i = n - 2; i >= 0; i--) {
      const a = peer.snapshots[i];
      const b = peer.snapshots[i + 1];
      if (renderT >= a.t && renderT <= b.t) {
        const span = Math.max(1, b.t - a.t);
        const alpha = (renderT - a.t) / span;
        peer.currentX = a.x + (b.x - a.x) * alpha;
        peer.currentY = a.y + (b.y - a.y) * alpha;
        peer.currentZ = a.z + (b.z - a.z) * alpha;
        peer.currentYaw = wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * alpha);
        peer.currentAimPitch = a.aimPitch + (b.aimPitch - a.aimPitch) * alpha;
        peer.currentAimYawOffset = a.aimYawOffset + (b.aimYawOffset - a.aimYawOffset) * alpha;
        peer.speed = a.speed + (b.speed - a.speed) * alpha;
        peer.currentSteer = a.steerAngle + (b.steerAngle - a.steerAngle) * alpha;
        peer.currentCrank = a.crankAngle + (b.crankAngle - a.crankAngle) * alpha;
        peer.currentLean = a.bikeLean + (b.bikeLean - a.bikeLean) * alpha;
        return;
      }
    }
  }

  private upsertPeer(state: NetPlayerState, notifyJoin: boolean): void {
    const nowMs = performance.now();
    const srcT = typeof state.t === 'number' && Number.isFinite(state.t) ? state.t : nowMs;
    let peer = this.peers.get(state.id);
    const hasIncomingAppearance = Boolean(state.appearance);
    const resolvedAppearance = hasIncomingAppearance
      ? sanitizeAppearance(state.appearance, state.outfitId)
      : !peer
        ? sanitizeAppearance(undefined, state.outfitId)
        : null;
    const appearanceKey = resolvedAppearance ? this.appearanceSignature(resolvedAppearance) : null;
    if (!peer) {
      if (this.peers.size >= MAX_REMOTE_PLAYERS) return;
      try {
        const initAppearance = resolvedAppearance ?? sanitizeAppearance(undefined, state.outfitId);
        const initKey = appearanceKey ?? this.appearanceSignature(initAppearance);
        const avatar = new PlayerAvatar(state.outfitId, state.weaponId);
        avatar.setAppearance(initAppearance);
        avatar.setSpacesuit(state.spacesuit);
        avatar.root.position.set(state.x, state.y, state.z);
        avatar.root.rotation.y = state.yaw;

        const { sprite, texture, material } = this.createNameTagSprite(state.name);
        sprite.position.set(state.x, state.y + 2.08, state.z);
        this.root.add(sprite);
        this.root.add(avatar.root);

        const initialVehicle: NetVehicleState = state.vehicle
          ? { ...state.vehicle }
          : {
              id: '',
              x: 0,
              y: 0,
              z: 0,
              yaw: 0,
              speed: 0,
              steerAngle: 0,
              sirenOn: false,
              airborne: false,
              crankAngle: 0,
              bikeLean: 0,
              isBicycle: false,
              height: 1.5,
              health: 100,
              destroyed: false,
            };

        const initialVessel: NetVesselState = state.vessel
          ? { ...state.vessel }
          : {
              id: '',
              x: 0,
              z: 0,
              yaw: 0,
              speed: 0,
              rudderAngle: 0,
              pitch: 0,
              roll: 0,
              height: 3.0,
            };

        const initX = state.vehicle ? state.vehicle.x : state.vessel ? state.vessel.x : state.x;
        const initY = state.vehicle ? state.vehicle.y : state.y;
        const initZ = state.vehicle ? state.vehicle.z : state.vessel ? state.vessel.z : state.z;
        const initYaw = state.vehicle ? state.vehicle.yaw : state.vessel ? state.vessel.yaw : state.yaw;
        const snapshots: PeerSnapshot[] = [];
        for (let i = 0; i < SNAPSHOT_BUFFER_CAP; i++) {
          snapshots.push({
            t: 0,
            x: initX,
            y: initY,
            z: initZ,
            yaw: initYaw,
            aimPitch: 0,
            aimYawOffset: 0,
            speed: 0,
            steerAngle: 0,
            crankAngle: 0,
            bikeLean: 0,
          });
        }

        peer = {
          id: state.id,
          avatar,
          nameTagSprite: sprite,
          nameTagTexture: texture,
          nameTagMat: material,
          snapshots,
          snapCount: 0,
          clockOffsetMs: 0,
          clockInitialized: false,
          name: state.name,
          outfitId: state.outfitId,
          appearanceKey: initKey,
          weaponId: state.weaponId,
          era: state.era,
          spacesuit: state.spacesuit,
          grounded: state.grounded,
          seated: state.seated,
          swimming: state.swimming,
          dancing: Boolean(state.dancing),
          inVehicle: state.inVehicle,
          hasVehicle: Boolean(state.vehicle),
          hasVessel: Boolean(state.vessel),
          hasVrPose: Boolean(state.vrPose),
          vehicleState: initialVehicle,
          predictedVehicle: { ...initialVehicle },
          vesselState: initialVessel,
          predictedVessel: { ...initialVessel },
          vrPoseTarget: state.vrPose
            ? { ...state.vrPose }
            : { headPitch: 0, headYawOff: 0, lx: -0.26, ly: 1.05, lz: 0.25, rx: 0.26, ry: 1.05, rz: 0.25 },
          vrPoseCurrent: state.vrPose
            ? { ...state.vrPose }
            : { headPitch: 0, headYawOff: 0, lx: -0.26, ly: 1.05, lz: 0.25, rx: 0.26, ry: 1.05, rz: 0.25 },
          speed: state.vehicle ? state.vehicle.speed : state.speed,
          currentX: initX,
          currentY: initY,
          currentZ: initZ,
          currentYaw: initYaw,
          currentAimPitch: state.aimPitch ?? 0,
          currentAimYawOffset: state.aimYawOffset ?? 0,
          currentSteer: state.vehicle ? state.vehicle.steerAngle : 0,
          currentCrank: state.vehicle ? state.vehicle.crankAngle : 0,
          currentLean: state.vehicle ? state.vehicle.bikeLean : 0,
        };
        this.pushSnapshot(
          peer,
          nowMs,
          srcT,
          initX,
          initY,
          initZ,
          initYaw,
          peer.currentAimPitch,
          peer.currentAimYawOffset,
          peer.speed,
          peer.currentSteer,
          peer.currentCrank,
          peer.currentLean
        );
        this.peers.set(state.id, peer);
        if (notifyJoin) {
          this.hooks.onToast?.(`🌐 ${state.name} ist Palm City beigetreten!`);
        }
      } catch (err) {
        console.error('[MP] Fehler beim Erstellen des Remote-Avatars:', err);
      }
      return;
    }

    if (state.vehicle && typeof state.vehicle.id === 'string' && state.vehicle.id.length > 0) {
      const switchedVehicle = !peer.hasVehicle || peer.vehicleState.id !== state.vehicle.id;
      peer.hasVehicle = true;
      const dst = peer.vehicleState;
      const src = state.vehicle;
      dst.id = src.id;
      dst.x = src.x;
      dst.y = src.y;
      dst.z = src.z;
      dst.yaw = src.yaw;
      dst.speed = src.speed;
      dst.steerAngle = src.steerAngle;
      dst.sirenOn = src.sirenOn;
      dst.airborne = src.airborne;
      dst.crankAngle = src.crankAngle;
      dst.bikeLean = src.bikeLean;
      dst.isBicycle = src.isBicycle;
      dst.height = typeof src.height === 'number' && Number.isFinite(src.height) ? src.height : 1.5;
      dst.radioIdx = typeof src.radioIdx === 'number' ? src.radioIdx : undefined;
      dst.paintPrimaryHex =
        typeof src.paintPrimaryHex === 'number' ? src.paintPrimaryHex : undefined;
      dst.paintSecondaryHex =
        typeof src.paintSecondaryHex === 'number' ? src.paintSecondaryHex : undefined;
      dst.health = src.health;
      dst.destroyed = src.destroyed;
      if (switchedVehicle) peer.snapCount = 0;
      peer.hasVessel = false;
      this.pushSnapshot(
        peer,
        nowMs,
        srcT,
        src.x,
        src.y,
        src.z,
        src.yaw,
        0,
        0,
        src.speed,
        src.steerAngle,
        src.crankAngle,
        src.bikeLean
      );
    } else if (state.vessel && typeof state.vessel.id === 'string' && state.vessel.id.length > 0) {
      const switchedVessel = !peer.hasVessel || peer.vesselState.id !== state.vessel.id;
      peer.hasVehicle = false;
      peer.hasVessel = true;
      const dst = peer.vesselState;
      const src = state.vessel;
      dst.id = src.id;
      dst.x = src.x;
      dst.z = src.z;
      dst.yaw = src.yaw;
      dst.speed = src.speed;
      dst.rudderAngle = src.rudderAngle;
      dst.pitch = src.pitch;
      dst.roll = src.roll;
      dst.height = typeof src.height === 'number' && Number.isFinite(src.height) ? src.height : 3.0;
      if (switchedVessel) peer.snapCount = 0;
      this.pushSnapshot(
        peer,
        nowMs,
        srcT,
        src.x,
        state.y,
        src.z,
        src.yaw,
        0,
        0,
        src.speed,
        src.rudderAngle,
        0,
        src.roll
      );
    } else {
      if (peer.hasVehicle || peer.hasVessel) peer.snapCount = 0;
      peer.hasVehicle = false;
      peer.hasVessel = false;
      this.pushSnapshot(
        peer,
        nowMs,
        srcT,
        state.x,
        state.y,
        state.z,
        state.yaw,
        typeof state.aimPitch === 'number' ? state.aimPitch : 0,
        typeof state.aimYawOffset === 'number' ? state.aimYawOffset : 0,
        state.speed,
        0,
        0,
        0
      );
    }
    peer.grounded = state.grounded;
    peer.seated = state.seated;
    peer.swimming = state.swimming;
    peer.dancing = Boolean(state.dancing);
    peer.inVehicle = state.inVehicle;
    peer.era = state.era;
    if (state.vrPose) {
      peer.hasVrPose = true;
      const dst = peer.vrPoseTarget;
      dst.headPitch = state.vrPose.headPitch;
      dst.headYawOff = state.vrPose.headYawOff;
      dst.lx = state.vrPose.lx;
      dst.ly = state.vrPose.ly;
      dst.lz = state.vrPose.lz;
      dst.rx = state.vrPose.rx;
      dst.ry = state.vrPose.ry;
      dst.rz = state.vrPose.rz;
    } else {
      peer.hasVrPose = false;
    }

    if (resolvedAppearance && appearanceKey && peer.appearanceKey !== appearanceKey) {
      peer.outfitId = state.outfitId;
      peer.appearanceKey = appearanceKey;
      peer.avatar.setAppearance(resolvedAppearance);
    } else if (!hasIncomingAppearance && peer.outfitId !== state.outfitId) {
      peer.outfitId = state.outfitId;
      peer.avatar.setOutfit(state.outfitId);
    }
    if (peer.weaponId !== state.weaponId) {
      peer.weaponId = state.weaponId;
      peer.avatar.setWeapon(state.weaponId);
    }
    if (peer.spacesuit !== state.spacesuit) {
      peer.spacesuit = state.spacesuit;
      peer.avatar.setSpacesuit(state.spacesuit);
    }
    if (peer.name !== state.name) {
      peer.name = state.name;
      this.drawNameTagCanvas(peer.nameTagTexture.image as HTMLCanvasElement, state.name);
      peer.nameTagTexture.needsUpdate = true;
    }
  }

  private spawnRemoteTracer(
    ox: number,
    oy: number,
    oz: number,
    ex: number,
    ey: number,
    ez: number
  ): void {
    const slot = this.tracerPool[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.tracerPool.length;
    slot.positions[0] = ox;
    slot.positions[1] = oy;
    slot.positions[2] = oz;
    slot.positions[3] = ex;
    slot.positions[4] = ey;
    slot.positions[5] = ez;
    const attr = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slot.life = REMOTE_TRACER_DURATION;
    slot.material.opacity = 0.92;
    slot.line.visible = true;
  }

  private applyPeerEvent(
    peerId: string,
    kind: NetPlayerEventKind,
    data?: NetPlayerEventData
  ): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    if (kind === 'attack') {
      peer.avatar.triggerAttack();
      if (
        data &&
        typeof data.ex === 'number' &&
        typeof data.ey === 'number' &&
        typeof data.ez === 'number'
      ) {
        // Always start the tracer directly at the remote avatar's rendered weapon muzzle
        peer.avatar.getMuzzleWorldPosition(this.remoteMuzzleTmp);
        this.spawnRemoteTracer(
          this.remoteMuzzleTmp.x,
          this.remoteMuzzleTmp.y,
          this.remoteMuzzleTmp.z,
          data.ex,
          data.ey,
          data.ez
        );
      }
    } else if (kind === 'fire_burp') {
      peer.avatar.triggerFireBurp();
    } else if (kind === 'emote' && data?.emoteKind) {
      peer.avatar.triggerEmote(data.emoteKind);
    } else if (kind === 'knockback') {
      peer.avatar.triggerKnockback();
    }
    this.hooks.onPeerAction?.(peer.name, kind, data);
  }

  private removePeer(peerId: string): RemotePeerEntry | null {
    const peer = this.peers.get(peerId);
    if (!peer) return null;
    this.peers.delete(peerId);
    this.root.remove(peer.avatar.root);
    this.root.remove(peer.nameTagSprite);
    peer.nameTagTexture.dispose();
    peer.nameTagMat.dispose();
    return peer;
  }

  private clearAllPeers(): void {
    for (const peer of this.peers.values()) {
      this.root.remove(peer.avatar.root);
      this.root.remove(peer.nameTagSprite);
      peer.nameTagTexture.dispose();
      peer.nameTagMat.dispose();
    }
    this.peers.clear();
    this.minimapMarkers.length = 0;
    this.remoteVehicleList.length = 0;
    this.remoteVesselList.length = 0;
  }

  private createNameTagSprite(name: string): {
    sprite: THREE.Sprite;
    texture: THREE.CanvasTexture;
    material: THREE.SpriteMaterial;
  } {
    const [canvas] = createCanvas(256, 64);
    this.drawNameTagCanvas(canvas, name);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 2;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.25, 0.31, 1);
    return { sprite, texture, material };
  }

  private drawNameTagCanvas(canvas: HTMLCanvasElement, name: string): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 80s neon glass pill
    ctx.fillStyle = 'rgba(12, 16, 36, 0.78)';
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(10, 10, canvas.width - 20, canvas.height - 20, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = name.trim().slice(0, 16) || 'Spieler';
    ctx.fillText(label, canvas.width * 0.5, canvas.height * 0.52);
  }
}
