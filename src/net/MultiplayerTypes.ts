import type { CharacterAppearance, OutfitId, WeaponId } from '../player/PlayerLoadout';
import type { TimeEra } from '../types';

export interface NetPlayerState {
  id: string;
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
  spacesuit: boolean;
  outfitId: OutfitId;
  appearance?: CharacterAppearance;
  weaponId: WeaponId;
  era: TimeEra;
}

export type NetPlayerEventKind = 'attack' | 'fire_burp';

export type ServerMessage =
  | {
      type: 'welcome';
      id: string;
      room: string;
      count?: number;
      peers: NetPlayerState[];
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
  remoteCount: number;
}
