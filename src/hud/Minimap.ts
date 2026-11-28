import type {
  BlockConfig,
  MinimapDinoMarker,
  MinimapPoliceMarker,
  MinimapRemotePlayerMarker,
  MinimapVehicleMarker,
  MinimapVesselMarker,
  TimeEra,
} from '../types';
import type { MinimapDefenseMarker, MinimapZombieMarker } from '../zombie/ZombieTypes';
import {
  BEACH_START_X,
  BLOCK_SIZE,
  BOARDWALK_MAX_X,
  BOARDWALK_MIN_X,
  CITY_MAX_X,
  CITY_MAX_Z,
  CITY_MIN_X,
  CITY_MIN_Z,
  DEFAULT_BLOCKS,
  LIFEGUARD_X,
  LIFEGUARD_Z,
  PIER_END_X,
  PIER_HALF_WIDTH,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_PLATFORM_LENGTH,
  PIER_START_X,
  PIER_Z,
  SOUTH_EXT_MAX_Z,
  SOUTH_EXT_MIN_X,
  WATERLINE_X,
} from '../world/CityLayout';
import {
  CARGO_YARD_MIN_X,
  CAR_EXPORT_BAY_CENTER_X,
  CAR_EXPORT_BAY_CENTER_Z,
  FINGER_PIER_END_X,
  FINGER_PIER_HALF_W,
  FINGER_PIER_START_X,
  FINGER_PIER_Z,
  HARBOR_MAX_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  HARBOR_ROAD_WEST_X,
  HOOK_MOLE_SEGMENTS,
  MAIN_MARINA_PIER_END_X,
  MAIN_MARINA_PIER_HALF_W,
  MAIN_MARINA_PIER_START_X,
  MAIN_MARINA_PIER_Z,
  MARINA_MIN_Z,
  OUTER_MOLE_LIGHTHOUSE,
  OUTER_MOLE_SEGMENTS,
  PONTOON_END_XS,
  PONTOON_HALF_W,
  PONTOON_ZS,
} from '../world/harbor/HarborLayout';
import { PAY_N_SPRAY_BAY_X, PAY_N_SPRAY_FRONT_Z } from '../world/paynspray/PayNSprayGarage';
import { VIDEO_CENTER_X, VIDEO_CENTER_Z } from '../world/videostore/VideoStoreLayout';
import {
  PARK_CENTER_X,
  PARK_CENTER_Z,
  PARK_DEPTH,
  PARK_MIN_X,
  PARK_MIN_Z,
  PARK_WIDTH,
} from '../world/parking/ParkingLayout';
import type { ParkingMissionTargetBlip } from '../world/parking/ParkingMissionController';
import {
  CAPE_OVERLOOK_CENTER_X,
  CAPE_OVERLOOK_CENTER_Z,
  CAPE_OVERLOOK_TIP_Z,
  COAST_BEACH_END_Z,
  COAST_START_Z,
  VILLA_DECK_MAX_Z,
  VILLA_DECK_MIN_X,
  VILLA_FORECOURT_MAX_X,
  VILLA_FORECOURT_MAX_Z,
  VILLA_FORECOURT_MIN_X,
  VILLA_FORECOURT_MIN_Z,
  VILLA_MAX_X,
  VILLA_MAX_Z,
  VILLA_MIN_X,
  VILLA_MIN_Z,
  VILLA_POOL_MAX_X,
  VILLA_POOL_MAX_Z,
  VILLA_POOL_MIN_X,
  VILLA_POOL_MIN_Z,
  getCoastalRoadCenterX,
  getCoastalRoadHalfWidth,
  getSouthernCoastWaterlineX,
} from '../world/cliffcoast/CliffCoastLayout';
import {
  WATERHOLE_RADIUS_X,
  WATERHOLE_RADIUS_Z,
  WATERHOLE_X,
  WATERHOLE_Z,
} from '../world/prehistoric/PrehistoricLayout';

/**
 * Circular rotating 2D-Canvas Minimap showing the 4 city blocks,
 * roads, boardwalk, beach, ocean, pier, vehicles, and player heading.
 */
export class Minimap {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly size: number;
  private readonly radius: number;
  private readonly scale = 0.48; // pixels per world meter (GTA 6 Vice City radar zoom)
  private readonly blocks: readonly BlockConfig[];

  constructor(canvas: HTMLCanvasElement, blocks: readonly BlockConfig[] = DEFAULT_BLOCKS) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Minimap 2D Context konnte nicht erstellt werden.');
    }
    this.ctx = ctx;
    this.size = canvas.width;
    this.radius = this.size * 0.5;
    this.blocks = blocks;
  }

  public render(
    playerX: number,
    playerZ: number,
    forwardX: number,
    forwardZ: number,
    vehicles: readonly MinimapVehicleMarker[],
    police: readonly MinimapPoliceMarker[] = [],
    elapsedSec = 0,
    showPoliceCones = false,
    era: TimeEra = '1986',
    dinos: readonly MinimapDinoMarker[] = [],
    vessels: readonly MinimapVesselMarker[] = [],
    missionTarget: ParkingMissionTargetBlip | null = null,
    remotePlayers: readonly MinimapRemotePlayerMarker[] = [],
    zombies: readonly MinimapZombieMarker[] = [],
    defenseMarker: MinimapDefenseMarker | null = null
  ): void {
    const ctx = this.ctx;
    const r = this.radius;
    const s = this.scale;

    ctx.clearRect(0, 0, this.size, this.size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.clip();

    if (era === 'orbit') {
      ctx.fillStyle = '#050b18';
      ctx.fillRect(0, 0, this.size, this.size);
      const rot = -Math.atan2(forwardX, -forwardZ);
      ctx.translate(r, r);
      ctx.rotate(rot);
      const orbScale = 1.6;
      ctx.scale(orbScale, orbScale);
      ctx.translate(-playerX, -playerZ);

      // Station modules blueprint (Hub, Panorama Deck, Suit-Up Bay, Airlock, Solar Wings)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-8, -8, 16, 16);
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.fillRect(8, -9, 14, 18);
      ctx.strokeRect(8, -9, 14, 18);
      ctx.fillRect(-18, -5, 10, 10);
      ctx.strokeRect(-18, -5, 10, 10);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.fillRect(-24, -3.2, 6, 6.4);
      ctx.strokeRect(-24, -3.2, 6, 6.4);
      // Solar wings
      ctx.fillStyle = 'rgba(29, 78, 216, 0.35)';
      ctx.fillRect(-11, -44, 22, 34);
      ctx.fillRect(-11, 10, 22, 34);

      ctx.restore();
      // Player marker centered
      ctx.save();
      ctx.translate(r, r);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    // Backdrop
    if (era === 'backrooms') {
      ctx.fillStyle = '#363018';
      ctx.fillRect(0, 0, this.size, this.size);
      // Eerie static interference lines ("KEIN SIGNAL")
      ctx.fillStyle = 'rgba(228, 212, 114, 0.16)';
      for (let i = 0; i < 18; i++) {
        const y = ((i * 19 + Math.floor(elapsedSec * 42)) % this.size);
        ctx.fillRect(0, y, this.size, 2);
      }
      ctx.fillStyle = '#e8d878';
      ctx.font = '700 11px "Segoe UI", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEIN SIGNAL', r, r - 6);
      ctx.fillStyle = 'rgba(232, 216, 120, 0.72)';
      ctx.font = '600 9px "Segoe UI", monospace';
      ctx.fillText('LEVEL 0', r, r + 10);
      ctx.restore();
      return;
    }

    ctx.fillStyle = era === 'cretaceous' ? '#162e1a' : '#0e1730';
    ctx.fillRect(0, 0, this.size, this.size);

    // Rotate map so current look/driving forward direction always points UP
    const rot = -Math.atan2(forwardX, -forwardZ);
    ctx.translate(r, r);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.translate(-playerX, -playerZ);

    if (era === 'cretaceous') {
      this.renderPrehistoricLayer(ctx, dinos, elapsedSec);
    } else {
      this.renderCityLayer(ctx);
    }

    // Dynamic Drivable Vessels (Yachts, Sailboats, Superyacht & Cargo Ship with pointed bows!)
    for (let i = 0; i < vessels.length; i++) {
      const s = vessels[i];
      const hw = Math.max(1.5, s.beam * 0.5);
      const hl = Math.max(3.6, s.length * 0.5);
      ctx.save();
      ctx.translate(s.x, s.z);
      ctx.rotate(-s.yaw);
      ctx.fillStyle = s.active
        ? '#2cf6ff'
        : s.kind === 'cargo'
          ? '#64748b'
          : s.kind === 'superyacht'
            ? '#f8fafc'
            : '#bae6fd';
      ctx.strokeStyle = s.active ? '#ffffff' : s.kind === 'cargo' ? '#ef4444' : '#0f172a';
      ctx.lineWidth = s.kind === 'cargo' || s.kind === 'superyacht' ? 1.1 : 0.7;
      ctx.beginPath();
      ctx.moveTo(0, hl); // Pointed bow at local +Z!
      ctx.lineTo(hw, hl * 0.45);
      ctx.lineTo(hw * 0.9, -hl);
      ctx.lineTo(-hw * 0.9, -hl);
      ctx.lineTo(-hw, hl * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Vehicles & Boulevard Bicycles
    for (const v of vehicles) {
      ctx.save();
      ctx.translate(v.x, v.z);
      ctx.rotate(-v.yaw);
      if (v.isBicycle) {
        ctx.fillStyle = v.active ? '#2cf6ff' : '#2dd4bf';
        ctx.fillRect(-0.75, -1.65, 1.5, 3.3);
        if (v.active) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(-0.75, -1.65, 1.5, 3.3);
        }
      } else {
        ctx.fillStyle = v.active ? '#2cf6ff' : '#ffae42';
        ctx.fillRect(-1.3, -2.4, 2.6, 4.8);
      }
      ctx.restore();
    }

    // PCPD Cruisers & Officers (flashing red/blue when alerted + vision cones while searching)
    const policeFlashRed = Math.floor(elapsedSec * 5.5) % 2 === 0;
    for (let i = 0; i < police.length; i++) {
      const p = police[i];
      if (showPoliceCones && p.alerted) {
        const coneRange = p.isVehicle ? 44 : 32;
        const headingAngle = Math.atan2(Math.cos(p.yaw), Math.sin(p.yaw));
        ctx.save();
        ctx.translate(p.x, p.z);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, coneRange, headingAngle - 0.48, headingAngle + 0.48);
        ctx.closePath();
        ctx.fillStyle = policeFlashRed
          ? 'rgba(255, 42, 85, 0.22)'
          : 'rgba(38, 168, 255, 0.22)';
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      const dotR = p.isVehicle ? 3.4 : 2.3;
      ctx.arc(p.x, p.z, dotR, 0, Math.PI * 2);
      ctx.fillStyle = p.alerted ? (policeFlashRed ? '#ff2a55' : '#26a8ff') : '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Active Parking Garage mission objective beacon
    if (era === '1986' && missionTarget) {
      const pulse = 5.4 + Math.sin(elapsedSec * 6.5) * 1.6;
      ctx.save();
      ctx.translate(missionTarget.x, missionTarget.z);
      ctx.strokeStyle = missionTarget.isDelivery ? '#facc15' : '#2cf6ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = missionTarget.isDelivery ? '#eab308' : '#0ea5e9';
      ctx.beginPath();
      ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 5.5px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(missionTarget.label, 0, 0.4);
      ctx.restore();
    }

    // Remote multiplayer players (bright cyan/magenta beacon dots)
    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      ctx.save();
      ctx.translate(rp.x, rp.z);
      ctx.beginPath();
      ctx.arc(0, 0, 4.1, 0, Math.PI * 2);
      ctx.fillStyle = '#2cf6ff';
      ctx.fill();
      ctx.strokeStyle = '#ff3e9d';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Active Zombie Co-op Defense perimeter ring
    if (era === '1986' && defenseMarker && defenseMarker.active) {
      const pulseR = defenseMarker.radius + Math.sin(elapsedSec * 4.5) * 1.6;
      ctx.save();
      ctx.translate(defenseMarker.x, defenseMarker.z);
      ctx.strokeStyle = 'rgba(255, 58, 72, 0.85)';
      ctx.fillStyle = 'rgba(255, 42, 75, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffea80';
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Zombies & Rescue Ambulances on radar
    if (era === '1986' && zombies.length > 0) {
      const ambFlash = Math.floor(elapsedSec * 6) % 2 === 0;
      for (let i = 0; i < zombies.length; i++) {
        const zm = zombies[i];
        if (zm.isAmbulance) {
          ctx.beginPath();
          ctx.arc(zm.x, zm.z, 3.3, 0, Math.PI * 2);
          ctx.fillStyle = ambFlash ? '#ffffff' : '#ff2a4b';
          ctx.fill();
          ctx.strokeStyle = '#d62839';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else {
          const isSpecial = zm.archetype === 'brute' || zm.archetype === 'screamer';
          ctx.beginPath();
          ctx.arc(zm.x, zm.z, isSpecial ? 3.0 : 2.1, 0, Math.PI * 2);
          ctx.fillStyle =
            zm.archetype === 'spitter'
              ? '#65ff33'
              : zm.archetype === 'screamer'
                ? '#ff3e9d'
                : zm.alerted
                  ? '#ff3b30'
                  : '#9ae66e';
          ctx.fill();
        }
      }
    }

    ctx.restore();

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(r, r, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    // Player directional arrow at center (always pointing up)
    ctx.save();
    ctx.translate(r, r);
    ctx.fillStyle = '#ff3e9d';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.2, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderCityLayer(ctx: CanvasRenderingContext2D): void {
    // Ocean band east of waterline + Northern Harbor water basin + Southern Rocky Cliff Sea
    ctx.fillStyle = '#133857';
    ctx.fillRect(WATERLINE_X, -660, 420, 1460);
    ctx.fillRect(HARBOR_QUAY_X, HARBOR_MIN_Z - 60, WATERLINE_X - HARBOR_QUAY_X + 2, 60 + (HARBOR_MAX_Z - HARBOR_MIN_Z));
    ctx.fillRect(154, COAST_START_Z, WATERLINE_X - 154 + 2, 540);

    // Southern Rocky Cliff Headland & Bluff (z = 242..620)
    ctx.fillStyle = '#6f553b';
    ctx.beginPath();
    ctx.moveTo(52, COAST_START_Z);
    for (let z = COAST_START_Z; z <= 618; z += 18) {
      ctx.lineTo(getSouthernCoastWaterlineX(z), z);
    }
    ctx.lineTo(52, 618);
    ctx.closePath();
    ctx.fill();

    // Sandy beach (south of Hook Breakwater z >= -128 through Southern Nightclub Beach + tapering cove)
    ctx.fillStyle = '#c8a577';
    ctx.fillRect(BEACH_START_X, HARBOR_MAX_Z - 2, WATERLINE_X - BEACH_START_X + 2, SOUTH_EXT_MAX_Z - HARBOR_MAX_Z + 2);
    ctx.beginPath();
    ctx.moveTo(BEACH_START_X, COAST_START_Z);
    ctx.lineTo(WATERLINE_X, COAST_START_Z);
    ctx.lineTo(getSouthernCoastWaterlineX(COAST_BEACH_END_Z), COAST_BEACH_END_Z);
    ctx.lineTo(132, COAST_BEACH_END_Z);
    ctx.closePath();
    ctx.fill();

    // City asphalt road grid + Southern Nightclub extension + Northern Harbor Drive & Cargo Terminal asphalt
    ctx.fillStyle = '#252136';
    ctx.fillRect(CITY_MIN_X, CITY_MIN_Z, CITY_MAX_X - CITY_MIN_X, CITY_MAX_Z - CITY_MIN_Z);
    ctx.fillRect(
      SOUTH_EXT_MIN_X,
      CITY_MAX_Z,
      CITY_MAX_X - SOUTH_EXT_MIN_X,
      SOUTH_EXT_MAX_Z - CITY_MAX_Z
    );
    ctx.fillRect(
      HARBOR_ROAD_WEST_X,
      MARINA_MIN_Z,
      BOARDWALK_MIN_X - HARBOR_ROAD_WEST_X,
      HARBOR_MAX_Z - MARINA_MIN_Z
    );
    ctx.fillRect(
      CARGO_YARD_MIN_X,
      HARBOR_MIN_Z,
      HARBOR_QUAY_X - CARGO_YARD_MIN_X,
      MARINA_MIN_Z - HARBOR_MIN_Z
    );

    // Southern Coastal Highway ("Cliff Drive", z = 242..588) + Continuous Teardrop Turnaround
    ctx.fillStyle = '#252136';
    ctx.beginPath();
    for (let z = COAST_START_Z; z <= CAPE_OVERLOOK_TIP_Z; z += 6) {
      const cx = getCoastalRoadCenterX(z);
      const hw = getCoastalRoadHalfWidth(z);
      if (z === COAST_START_Z) ctx.moveTo(cx - hw, z);
      else ctx.lineTo(cx - hw, z);
    }
    for (let z = CAPE_OVERLOOK_TIP_Z; z >= COAST_START_Z; z -= 6) {
      const cx = getCoastalRoadCenterX(z);
      const hw = getCoastalRoadHalfWidth(z);
      ctx.lineTo(cx + hw, z);
    }
    ctx.closePath();
    ctx.fill();
    // Planted Roundabout Island dot inside the turnaround loop
    ctx.fillStyle = '#4f6d46';
    ctx.beginPath();
    ctx.arc(CAPE_OVERLOOK_CENTER_X, CAPE_OVERLOOK_CENTER_Z - 1.0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Cliffside Villa Forecourt, Main House, Sun Deck & Infinity Pool
    ctx.fillStyle = '#474c54';
    ctx.fillRect(
      VILLA_FORECOURT_MIN_X,
      VILLA_FORECOURT_MIN_Z,
      VILLA_FORECOURT_MAX_X - VILLA_FORECOURT_MIN_X,
      VILLA_FORECOURT_MAX_Z - VILLA_FORECOURT_MIN_Z
    );
    ctx.fillStyle = '#6b4730';
    ctx.fillRect(
      VILLA_DECK_MIN_X,
      VILLA_MAX_Z,
      VILLA_POOL_MAX_X - VILLA_DECK_MIN_X,
      VILLA_DECK_MAX_Z - VILLA_MAX_Z
    );
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(
      VILLA_POOL_MIN_X,
      VILLA_POOL_MIN_Z,
      VILLA_POOL_MAX_X - VILLA_POOL_MIN_X,
      VILLA_POOL_MAX_Z - VILLA_POOL_MIN_Z
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 0.9;
    ctx.fillRect(VILLA_MIN_X, VILLA_MIN_Z, VILLA_MAX_X - VILLA_MIN_X, VILLA_MAX_Z - VILLA_MIN_Z);
    ctx.strokeRect(VILLA_MIN_X, VILLA_MIN_Z, VILLA_MAX_X - VILLA_MIN_X, VILLA_MAX_Z - VILLA_MIN_Z);

    // Ocean Drive Boardwalk + Marina Waterfront Promenade (extended south along Nightclub District)
    ctx.fillStyle = '#b48d7e';
    ctx.fillRect(
      BOARDWALK_MIN_X,
      MARINA_MIN_Z,
      BOARDWALK_MAX_X - BOARDWALK_MIN_X,
      SOUTH_EXT_MAX_Z - MARINA_MIN_Z
    );

    // Breakwaters (Hook Mole & 215m Outer Mole)
    ctx.strokeStyle = '#9ca3af';
    ctx.lineCap = 'round';
    for (const seg of HOOK_MOLE_SEGMENTS) {
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(seg.x0, seg.z0);
      ctx.lineTo(seg.x1, seg.z1);
      ctx.stroke();
    }
    for (const seg of OUTER_MOLE_SEGMENTS) {
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(seg.x0, seg.z0);
      ctx.lineTo(seg.x1, seg.z1);
      ctx.stroke();
    }

    // Marina Main Pier, Separating Finger Pier & 3 Floating Pontoons
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(
      MAIN_MARINA_PIER_START_X,
      MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W,
      MAIN_MARINA_PIER_END_X - MAIN_MARINA_PIER_START_X,
      MAIN_MARINA_PIER_HALF_W * 2
    );
    ctx.fillRect(
      FINGER_PIER_START_X,
      FINGER_PIER_Z - FINGER_PIER_HALF_W,
      FINGER_PIER_END_X - FINGER_PIER_START_X,
      FINGER_PIER_HALF_W * 2
    );
    ctx.fillStyle = '#8b5e40';
    for (let i = 0; i < PONTOON_ZS.length; i++) {
      ctx.fillRect(
        HARBOR_QUAY_X,
        PONTOON_ZS[i] - PONTOON_HALF_W,
        PONTOON_END_XS[i] - HARBOR_QUAY_X,
        PONTOON_HALF_W * 2
      );
    }

    // 4 City Blocks (2x2)
    const halfBlock = BLOCK_SIZE * 0.5;
    for (const b of this.blocks) {
      ctx.fillStyle = b.reserved ? '#3c3452' : '#4a3560';
      ctx.fillRect(b.centerX - halfBlock, b.centerZ - halfBlock, BLOCK_SIZE, BLOCK_SIZE);

      ctx.strokeStyle = 'rgba(255, 62, 157, 0.55)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(
        b.centerX - halfBlock + 0.5,
        b.centerZ - halfBlock + 0.5,
        BLOCK_SIZE - 1,
        BLOCK_SIZE - 1
      );
    }

    // Wooden Pier & ocean-end platform
    ctx.fillStyle = '#8b5e40';
    ctx.fillRect(
      PIER_START_X,
      PIER_Z - PIER_HALF_WIDTH,
      PIER_END_X - PIER_PLATFORM_LENGTH - PIER_START_X,
      PIER_HALF_WIDTH * 2
    );
    ctx.fillRect(
      PIER_END_X - PIER_PLATFORM_LENGTH,
      PIER_Z - PIER_PLATFORM_HALF_WIDTH,
      PIER_PLATFORM_LENGTH,
      PIER_PLATFORM_HALF_WIDTH * 2
    );

    // Lifeguard Tower dot
    ctx.fillStyle = '#7be0d6';
    ctx.fillRect(LIFEGUARD_X - 1.8, LIFEGUARD_Z - 1.8, 3.6, 3.6);

    // Pay 'n' Spray workshop marker (neon spray-can badge on Sunset Blvd)
    ctx.save();
    ctx.translate(PAY_N_SPRAY_BAY_X, PAY_N_SPRAY_FRONT_Z - 3.0);
    ctx.fillStyle = '#ff3e9d';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2cf6ff';
    ctx.fillRect(-1.8, -1.6, 3.6, 3.8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.0, -3.0, 2.0, 1.4);
    ctx.restore();

    // Vice Auto-Export marker in the Cargo Port (gold-cyan '$' export badge)
    ctx.save();
    ctx.translate(CAR_EXPORT_BAY_CENTER_X, CAR_EXPORT_BAY_CENTER_Z);
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 7.5px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 0.5);
    ctx.restore();

    // Harbor Entrance Lighthouse marker at Outer Mole tip
    ctx.save();
    ctx.translate(OUTER_MOLE_LIGHTHOUSE.x, OUTER_MOLE_LIGHTHOUSE.z);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Club Eclipse Nightclub marker on Block (1, 2)
    ctx.save();
    ctx.translate(92, 175);
    ctx.fillStyle = '#d946ef';
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 7.5px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♫', 0, 0.5);
    ctx.restore();

    // Sunset Parkhaus '86 footprint & 'P' badge in Block NW (NW corner)
    ctx.save();
    ctx.fillStyle = '#3f4252';
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 0.85;
    ctx.fillRect(PARK_MIN_X, PARK_MIN_Z, PARK_WIDTH, PARK_DEPTH);
    ctx.strokeRect(PARK_MIN_X, PARK_MIN_Z, PARK_WIDTH, PARK_DEPTH);
    ctx.translate(PARK_CENTER_X, PARK_CENTER_Z);
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 7.5px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 0, 0.5);
    ctx.restore();

    // Sunset Video (80s VHS Rental Store) marker on Sunset Blvd (Block NE SW corner)
    ctx.save();
    ctx.translate(VIDEO_CENTER_X, VIDEO_CENTER_Z);
    ctx.fillStyle = '#ff3e9d';
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 4.6px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VHS', 0, 0.4);
    ctx.restore();

    // Cliffside Luxury Villa (3rd Safehouse) marker at ~300m south of Club Eclipse
    ctx.save();
    ctx.translate(139, 506);
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 8px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⌂', 0, 0.4);
    ctx.restore();
  }

  private renderPrehistoricLayer(
    ctx: CanvasRenderingContext2D,
    dinos: readonly MinimapDinoMarker[],
    elapsedSec: number
  ): void {
    // Open golden-olive prehistoric steppe (southwest -> center) transitioning into dark jungle
    ctx.fillStyle = '#6c6336';
    ctx.beginPath();
    ctx.ellipse(-42, 34, 132, 136, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Subtle transition belt
    ctx.strokeStyle = 'rgba(72, 128, 62, 0.55)';
    ctx.lineWidth = 6.0;
    ctx.stroke();

    // Steppe landing & 88-MPH acceleration track hint
    ctx.strokeStyle = 'rgba(232, 206, 142, 0.38)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-64, 118);
    ctx.lineTo(-36, -96);
    ctx.stroke();

    // Central Oasis Watering Hole
    ctx.fillStyle = '#6c5a3e';
    ctx.beginPath();
    ctx.ellipse(
      WATERHOLE_X,
      WATERHOLE_Z,
      WATERHOLE_RADIUS_X * 1.24,
      WATERHOLE_RADIUS_Z * 1.24,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = '#248f88';
    ctx.strokeStyle = '#7ef9ff';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(WATERHOLE_X, WATERHOLE_Z, WATERHOLE_RADIUS_X, WATERHOLE_RADIUS_Z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dinosaur markers (greenish-gold for giants, amber for runners, pulsing crimson for T-Rex!)
    const rexFlash = Math.floor(elapsedSec * 4.5) % 2 === 0;
    for (let i = 0; i < dinos.length; i++) {
      const d = dinos[i];
      if (d.predator) {
        ctx.beginPath();
        ctx.arc(d.x, d.z, d.hunting ? 4.4 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = d.hunting ? (rexFlash ? '#ff2442' : '#ff7b1c') : '#ff9f1c';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        continue;
      }
      ctx.beginPath();
      ctx.arc(d.x, d.z, d.large ? 3.1 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = d.large ? '#8ee874' : '#ffd166';
      ctx.fill();
    }
  }
}
