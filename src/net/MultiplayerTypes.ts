import type { CharacterAppearance, OutfitId, WeaponId } from '../player/PlayerLoadout';
import type { TimeEra } from '../types';

export interface NetVehicleState {
  id: string;
  driverName?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  sirenOn: boolean;
  airborne: boolean;
  crankAngle: number;
  bikeLean: number;
  isBicycle: boolean;
  height?: number;
  health: number;
  destroyed: boolean;
}

export interface NetPlayerState {
  id: string;
  /** Monotonic sender timestamp in milliseconds (performance.now()) for snapshot interpolation. */
  t?: number;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  seated: boolean;
  swimming: boolean;
  inVehicle: boolean;
  vehicle?: NetVehicleState | null;
  spacesuit: boolean;
  outfitId: OutfitId;
  appearance?: CharacterAppearance;
  weaponId: WeaponId;
  era: TimeEra;
}

/** Compact AI traffic car tuple broadcast by the room host: [id, x, z, yaw, speed, steerAngle]. */
export type NetTrafficCarTuple = [string, number, number, number, number, number];

export type NetPlayerEventKind = 'attack' | 'fire_burp';

export type ServerMessage =
  | {
      type: 'welcome';
      id: string;
      room: string;
      isHost?: boolean;
      count?: number;
      peers: NetPlayerState[];
    }
  | {
      type: 'host';
      isHost: boolean;
    }
  | {
      type: 'room_info';
      count: number;
    }
  | {
      type: 'state';
      state: NetPlayerState;
    }
  | {
      type: 'traffic';
      cars: NetTrafficCarTuple[];
    }
  | {
      type: 'pong';
      t: number;
    }
  | {
      type: 'leave';
      id: string;
      count?: number;
    }
  | {
      type: 'event';
      id: string;
      kind: NetPlayerEventKind;
    };

export type MultiplayerConnectionStatus = 'offline' | 'connecting' | 'connected';

export interface MultiplayerStatusSnapshot {
  status: MultiplayerConnectionStatus;
  room: string;
  isHost: boolean;
  remoteCount: number;
  pingMs: number;
  jitterMs: number;
  rxHz: number;
}
