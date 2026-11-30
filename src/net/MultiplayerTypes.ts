import type { CharacterAppearance, OutfitId, WeaponId } from '../player/PlayerLoadout';
import type { TimeEra } from '../types';
import type { TimeOfDayPreset, WeatherMode } from '../world/AtmosphereWeatherSystem';

export interface NetVesselState {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  rudderAngle: number;
  pitch: number;
  roll: number;
  height?: number;
}

export interface NetAtmosphereState {
  timeOfDay: number;
  timePreset: TimeOfDayPreset;
  weatherMode: WeatherMode;
  rainIntensity: number;
  stormIntensity: number;
}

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
  radioIdx?: number;
  paintPrimaryHex?: number;
  paintSecondaryHex?: number;
  health: number;
  destroyed: boolean;
}

export interface NetVrPose {
  headPitch: number;
  headYawOff: number;
  lx: number;
  ly: number;
  lz: number;
  rx: number;
  ry: number;
  rz: number;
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
  aimPitch?: number;
  aimYawOffset?: number;
  speed: number;
  grounded: boolean;
  seated: boolean;
  swimming: boolean;
  dancing?: boolean;
  inVehicle: boolean;
  vehicle?: NetVehicleState | null;
  vessel?: NetVesselState | null;
  vrPose?: NetVrPose | null;
  spacesuit: boolean;
  outfitId: OutfitId;
  appearance?: CharacterAppearance;
  weaponId: WeaponId;
  era: TimeEra;
}

/** Compact AI traffic car tuple broadcast by the room host: [id, x, z, yaw, speed, steerAngle]. */
export type NetTrafficCarTuple = [string, number, number, number, number, number];

export type NetEmoteKind = 'wave' | 'dance' | 'cheer';

export interface NetWorldState {
  villaFireLit?: boolean;
  villaSafeUnlocked?: boolean;
  spaceAirlockVacuum?: boolean;
  bazookaStaffDoorOpen?: boolean;
  bazookaStaffDoorBroken?: boolean;
  bazookaFreezerOpen?: boolean;
  bazookaVentRemoved?: boolean;
  bazookaCabNorthOpen?: boolean;
  bazookaCabSouthOpen?: boolean;
  pcpdCellDoorClosed?: boolean;
  clubDjStyleIndex?: number;
}

export type NetPlayerEventKind =
  | 'attack'
  | 'fire_burp'
  | 'bike_bell'
  | 'kitt_boost'
  | 'delorean_jump'
  | 'club_dj'
  | 'emote'
  | 'pay'
  | 'race_start'
  | 'race_finish'
  | 'knockback'
  | 'zombie_toggle'
  | 'zombie_phase'
  | 'zombie_defense_start'
  | 'zombie_defense_stop'
  | 'zombie_hit'
  | 'villa_firepit'
  | 'villa_safe'
  | 'space_elevator'
  | 'space_airlock'
  | 'bazooka_staff_door'
  | 'bazooka_freezer_door'
  | 'bazooka_vent_cover'
  | 'bazooka_cabinet'
  | 'pcpd_cell_door'
  | 'piano_note';

export interface NetPlayerEventData {
  weaponId?: WeaponId;
  ox?: number;
  oy?: number;
  oz?: number;
  ex?: number;
  ey?: number;
  ez?: number;
  targetEra?: TimeEra;
  djStyleIndex?: number;
  emoteKind?: NetEmoteKind;
  amount?: number;
  targetPeerId?: string;
  raceTimeSec?: number;
  zombieEnabled?: boolean;
  zombiePhase?: 'auto' | 1 | 2 | 3 | 4;
  defenseSiteId?: 'hedera' | 'bazooka' | 'parking';
  zombieIndex?: number;
  zombieDamage?: number;
  enabled?: boolean;
  open?: boolean;
  broken?: boolean;
  removed?: boolean;
  closed?: boolean;
  cabinetId?: 'bazooka-cab-north' | 'bazooka-cab-south';
  rideDirection?: 'up' | 'down';
  airlockVacuum?: boolean;
  pianoNote?: string;
  pianoDurationSec?: number;
}

export interface NetChatMessage {
  id: string;
  name: string;
  text: string;
}

export type ServerMessage =
  | {
      type: 'welcome';
      id: string;
      room: string;
      isHost?: boolean;
      count?: number;
      peers: NetPlayerState[];
      worldState?: NetWorldState;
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
      type: 'atmo';
      atmo: NetAtmosphereState;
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
      type: 'chat';
      id: string;
      name: string;
      text: string;
    }
  | {
      type: 'event';
      id: string;
      kind: NetPlayerEventKind;
      data?: NetPlayerEventData;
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
