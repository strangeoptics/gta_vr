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
  NetPlayerEventKind,
  NetPlayerState,
} from './MultiplayerTypes';

const SEND_INTERVAL_SEC = 1 / 20; // 20 Hz state sync
const TELEPORT_SNAP_DIST_SQ = 18 * 18;
const MAX_REMOTE_PLAYERS = 8;

interface RemotePeerEntry {
  readonly id: string;
  readonly avatar: PlayerAvatar;
  readonly nameTagSprite: THREE.Sprite;
  readonly nameTagTexture: THREE.CanvasTexture;
  readonly nameTagMat: THREE.SpriteMaterial;
  name: string;
  outfitId: OutfitId;
  appearanceKey: string;
  weaponId: WeaponId;
  era: TimeEra;
  spacesuit: boolean;
  grounded: boolean;
  seated: boolean;
  swimming: boolean;
  inVehicle: boolean;
  speed: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
}

export interface RemotePlayerManagerHooks {
  onToast?: (message: string) => void;
}

/**
 * Manages remote multiplayer avatars, smooth network interpolation, 80s neon nameplates,
 * era visibility filtering, and zero-allocation minimap markers.
 */
export class RemotePlayerManager {
  private readonly root: THREE.Group;
  private readonly client: MultiplayerClient;
  private readonly peers = new Map<string, RemotePeerEntry>();
  private readonly minimapMarkers: MinimapRemotePlayerMarker[] = [];

  private sendAccum = SEND_INTERVAL_SEC;
  private status: MultiplayerConnectionStatus = 'offline';
  private room = 'palm86';
  private serverRoomCount = 1;

  constructor(
    scene: THREE.Scene,
    private readonly hooks: RemotePlayerManagerHooks = {}
  ) {
    this.root = new THREE.Group();
    this.root.name = 'MultiplayerRemotePlayers';
    scene.add(this.root);

    this.client = new MultiplayerClient({
      onStatusChange: (status, room) => {
        const wasConnected = this.status === 'connected';
        this.status = status;
        this.room = room;
        if (status === 'connected') {
          this.sendAccum = SEND_INTERVAL_SEC;
        } else if (wasConnected && status === 'offline') {
          this.serverRoomCount = 1;
          this.clearAllPeers();
        }
      },
      onWelcome: (_selfId, room, existingPeers, count) => {
        this.room = room;
        this.serverRoomCount = Math.max(1, count);
        this.sendAccum = SEND_INTERVAL_SEC;
        this.clearAllPeers();
        for (let i = 0; i < existingPeers.length; i++) {
          this.upsertPeer(existingPeers[i], false);
        }
      },
      onRoomCount: (count) => {
        this.serverRoomCount = Math.max(1, count);
        this.sendAccum = SEND_INTERVAL_SEC;
      },
      onPeerState: (state) => {
        this.upsertPeer(state, true);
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
      onPeerEvent: (peerId, kind) => {
        this.applyPeerEvent(peerId, kind);
      },
    });

    this.client.connect();
  }

  public getStatusSnapshot(): MultiplayerStatusSnapshot {
    return {
      status: this.status,
      room: this.room,
      remoteCount: Math.max(this.peers.size, this.serverRoomCount - 1),
    };
  }

  public sendLocalEvent(kind: NetPlayerEventKind): void {
    this.client.sendEvent(kind);
  }

  public update(
    dt: number,
    localEra: TimeEra,
    localState: Omit<NetPlayerState, 'id'>
  ): void {
    // 1. Broadcast local player state at 20 Hz when connected
    if (this.status === 'connected') {
      this.sendAccum += dt;
      if (this.sendAccum >= SEND_INTERVAL_SEC) {
        this.sendAccum = 0;
        this.client.sendState(localState);
      }
    }

    // 2. Smoothly interpolate & animate all remote avatars (zero allocations)
    const posLerp = Math.min(1, dt * 14);
    const yawLerp = Math.min(1, dt * 16);
    let markerCount = 0;

    for (const peer of this.peers.values()) {
      const sameEra = peer.era === localEra;
      const shouldShow = sameEra && !peer.inVehicle;
      peer.avatar.setVisible(shouldShow);

      const dx = peer.targetX - peer.currentX;
      const dy = peer.targetY - peer.currentY;
      const dz = peer.targetZ - peer.currentZ;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > TELEPORT_SNAP_DIST_SQ) {
        peer.currentX = peer.targetX;
        peer.currentY = peer.targetY;
        peer.currentZ = peer.targetZ;
        peer.currentYaw = peer.targetYaw;
      } else {
        peer.currentX += dx * posLerp;
        peer.currentY += dy * posLerp;
        peer.currentZ += dz * posLerp;
        const deltaYaw = wrapAngle(peer.targetYaw - peer.currentYaw);
        peer.currentYaw = wrapAngle(peer.currentYaw + deltaYaw * yawLerp);
      }

      if (shouldShow) {
        peer.avatar.root.position.set(peer.currentX, peer.currentY, peer.currentZ);
        peer.avatar.root.rotation.y = peer.currentYaw;
        const turnRate = wrapAngle(peer.targetYaw - peer.currentYaw) * 4;
        peer.avatar.update(dt, peer.speed, peer.grounded, turnRate, peer.seated, peer.swimming);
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
  }

  public getMinimapMarkers(): readonly MinimapRemotePlayerMarker[] {
    return this.minimapMarkers;
  }

  public dispose(): void {
    this.client.dispose();
    this.clearAllPeers();
    this.root.parent?.remove(this.root);
  }

  private appearanceSignature(a: CharacterAppearance): string {
    return `${a.bodyType}|${a.outfitStyle}|${a.fabricPattern}|${a.shirtHex}|${a.innerTeeHex}|${a.pantsHex}|${a.shoeHex}|${a.skinHex}|${a.hairHex}|${a.hairStyle}|${a.glassesStyle}|${a.beardStyle}|${a.hasCap ? 1 : 0}|${a.capHex}|${a.hasWatch ? 1 : 0}`;
  }

  private upsertPeer(state: NetPlayerState, notifyJoin: boolean): void {
    const resolvedAppearance = sanitizeAppearance(state.appearance, state.outfitId);
    const appearanceKey = this.appearanceSignature(resolvedAppearance);
    let peer = this.peers.get(state.id);
    if (!peer) {
      if (this.peers.size >= MAX_REMOTE_PLAYERS) return;
      try {
        const avatar = new PlayerAvatar(state.outfitId, state.weaponId);
        avatar.setAppearance(resolvedAppearance);
        avatar.setSpacesuit(state.spacesuit);
        avatar.root.position.set(state.x, state.y, state.z);
        avatar.root.rotation.y = state.yaw;

        const { sprite, texture, material } = this.createNameTagSprite(state.name);
        sprite.position.set(0, 2.08, 0);
        avatar.root.add(sprite);
        this.root.add(avatar.root);

        peer = {
          id: state.id,
          avatar,
          nameTagSprite: sprite,
          nameTagTexture: texture,
          nameTagMat: material,
          name: state.name,
          outfitId: state.outfitId,
          appearanceKey,
          weaponId: state.weaponId,
          era: state.era,
          spacesuit: state.spacesuit,
          grounded: state.grounded,
          seated: state.seated,
          swimming: state.swimming,
          inVehicle: state.inVehicle,
          speed: state.speed,
          currentX: state.x,
          currentY: state.y,
          currentZ: state.z,
          currentYaw: state.yaw,
          targetX: state.x,
          targetY: state.y,
          targetZ: state.z,
          targetYaw: state.yaw,
        };
        this.peers.set(state.id, peer);
        if (notifyJoin) {
          this.hooks.onToast?.(`🌐 ${state.name} ist Palm City beigetreten!`);
        }
      } catch (err) {
        console.error('[MP] Fehler beim Erstellen des Remote-Avatars:', err);
      }
      return;
    }

    peer.targetX = state.x;
    peer.targetY = state.y;
    peer.targetZ = state.z;
    peer.targetYaw = state.yaw;
    peer.speed = state.speed;
    peer.grounded = state.grounded;
    peer.seated = state.seated;
    peer.swimming = state.swimming;
    peer.inVehicle = state.inVehicle;
    peer.era = state.era;

    if (peer.appearanceKey !== appearanceKey) {
      peer.outfitId = state.outfitId;
      peer.appearanceKey = appearanceKey;
      peer.avatar.setAppearance(resolvedAppearance);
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

  private applyPeerEvent(peerId: string, kind: NetPlayerEventKind): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    if (kind === 'attack') {
      peer.avatar.triggerAttack();
    } else if (kind === 'fire_burp') {
      peer.avatar.triggerFireBurp();
    }
  }

  private removePeer(peerId: string): RemotePeerEntry | null {
    const peer = this.peers.get(peerId);
    if (!peer) return null;
    this.peers.delete(peerId);
    this.root.remove(peer.avatar.root);
    peer.nameTagTexture.dispose();
    peer.nameTagMat.dispose();
    return peer;
  }

  private clearAllPeers(): void {
    for (const peer of this.peers.values()) {
      this.root.remove(peer.avatar.root);
      peer.nameTagTexture.dispose();
      peer.nameTagMat.dispose();
    }
    this.peers.clear();
    this.minimapMarkers.length = 0;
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
