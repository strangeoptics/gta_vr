import * as THREE from 'three';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { WorldVoiceSystem } from '../../audio/WorldVoiceSystem';
import type { GameSession } from '../../game/GameSession';
import type { PlayerController } from '../../player/PlayerController';
import { formatMoney } from '../../player/ShopCatalog';
import type { PoliceSystem } from '../../police/PoliceSystem';
import type { WantedSystem } from '../../police/WantedSystem';
import type { VehicleInstance, VehicleSystem } from '../../vehicles/VehicleSystem';
import type { World } from '../../types';
import {
  CAR_EXPORT_PLAYER_EXIT,
  CAR_EXPORT_TRIGGER_ZONE,
  type HarborRect,
} from './HarborLayout';

export interface CarExportControllerDeps {
  readonly vehicles: VehicleSystem;
  readonly player: PlayerController;
  readonly wanted: WantedSystem;
  readonly police: PoliceSystem;
  readonly session: GameSession;
  readonly audio: AudioEngine;
  readonly worldVoices?: WorldVoiceSystem;
  readonly showToast: (msg: string) => void;
  readonly persistPlayer: () => void;
}

const MAX_EXPORT_SPEED_KMH = 18;
const POLICE_LOS_RADIUS = 58;

function isInsideRect(x: number, z: number, rect: HarborRect): boolean {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

/**
 * Computes the cash payout for an exported vehicle based on its model class and condition (HP %).
 * Unique hero vehicles (DeLorean DMC-12 & K.I.T.T.) return 0 (unsellable).
 */
export function appraiseExportVehicle(v: VehicleInstance): number {
  if (v.isBicycle || v.isDelorean || v.isKitt || v.destroyed) {
    return 0;
  }

  let baseValue = 750;
  if (v.isElectric) {
    baseValue = 2200; // Tesla Cybertruck
  } else if (v.halfLength > 3.2) {
    baseValue = 1500; // Fleetwood Bounder '86 RV
  } else if (v.isPolice) {
    baseValue = 1200; // Stolen PCPD Cruiser
  } else {
    const nameLower = v.name.toLowerCase();
    if (
      nameLower.includes('cheetah') ||
      nameLower.includes('infernus') ||
      nameLower.includes('gt') ||
      nameLower.includes('turbo')
    ) {
      baseValue = 1650; // 80s Exotic / Sports car
    } else if (nameLower.includes('starlight') || nameLower.includes('coupe')) {
      baseValue = 900;
    }
  }

  const healthFactor = 0.35 + 0.65 * (Math.max(1, Math.min(100, v.health)) / 100);
  return Math.max(150, Math.round((baseValue * healthFactor) / 10) * 10);
}

/**
 * Runtime controller for selling stolen/parked cars at the Cargo Port Export Bay.
 * Zero per-frame allocations.
 */
export class CarExportController {
  private readonly deps: CarExportControllerDeps;
  private readonly vehiclePosScratch = new THREE.Vector3();
  private rejectionCooldown = 0;

  constructor(deps: CarExportControllerDeps) {
    this.deps = deps;
  }

  public isVehicleInExportZone(): boolean {
    const car = this.deps.vehicles.getActiveVehicle();
    if (!car || car.destroyed) return false;
    return isInsideRect(car.x, car.z, CAR_EXPORT_TRIGGER_ZONE);
  }

  public getPromptText(): string | null {
    const { vehicles, wanted } = this.deps;
    const car = vehicles.getActiveVehicle();
    if (!car || car.destroyed) return null;
    if (!isInsideRect(car.x, car.z, CAR_EXPORT_TRIGGER_ZONE)) return null;

    if (vehicles.getSpeedKmh() > MAX_EXPORT_SPEED_KMH) {
      return '🚢 Auto-Export — Zum Verkaufen in der Markierung anhalten';
    }

    if (car.isBicycle) {
      return '🚫 Auto-Export kauft nur Autos an · [F] Absteigen';
    }

    if (car.isDelorean || car.isKitt) {
      return `🚫 Unikat! ${car.name} ist unverkäuflich · [F] Aussteigen`;
    }

    const payout = appraiseExportVehicle(car);
    if (wanted.getLevel() > 0) {
      return `[F] Hehler-Export — ${car.name} verkaufen (${formatMoney(payout)} · Zustand ${car.health}%)`;
    }
    return `[F] Auto exportieren — ${car.name} verkaufen (${formatMoney(payout)} · Zustand ${car.health}%)`;
  }

  public update(dt: number): void {
    if (this.rejectionCooldown > 0) {
      this.rejectionCooldown = Math.max(0, this.rejectionCooldown - Math.min(dt, 0.1));
    }
  }

  /**
   * Attempts to sell the currently driven vehicle when [F] is pressed inside the Export Bay.
   * Returns `true` if the interaction was consumed (sold or rejected with feedback),
   * or `false` if normal vehicle exit should proceed (e.g. for unsellable unique cars).
   */
  public tryExecuteExport(world: World): boolean {
    const { vehicles, player, wanted, police, session, audio, showToast, persistPlayer } =
      this.deps;
    const car = vehicles.getActiveVehicle();
    if (!car || car.destroyed) return false;
    if (!isInsideRect(car.x, car.z, CAR_EXPORT_TRIGGER_ZONE)) return false;
    if (vehicles.getSpeedKmh() > MAX_EXPORT_SPEED_KMH) return false;

    if (car.isBicycle || car.isDelorean || car.isKitt) {
      if (this.rejectionCooldown <= 0) {
        this.rejectionCooldown = 1.6;
        audio.playEmptyClick();
        this.deps.worldVoices?.triggerEnzoVoice(car.isBicycle ? 'reject_bike' : 'reject_unique');
        showToast(
          car.isBicycle
            ? '🚫 Enzo verschifft nur Kraftfahrzeuge, keine Strand-Cruiser!'
            : `🚫 ${car.name} ist ein unverkäufliches Einzelstück!`
        );
      }
      // Return false so pressing [F] still lets the player exit normally
      return false;
    }

    if (wanted.getLevel() > 0) {
      this.vehiclePosScratch.set(car.x, car.y, car.z);
      const spotted = police.hasDirectLineOfSightWithinRadius(
        world,
        this.vehiclePosScratch,
        POLICE_LOS_RADIUS
      );
      if (spotted) {
        if (this.rejectionCooldown <= 0) {
          this.rejectionCooldown = 1.6;
          audio.playEmptyClick();
          this.deps.worldVoices?.triggerEnzoVoice('reject_police');
          showToast('🚨 Zu heiß! Die Polizei sieht dich — schüttle die Verfolger erst ab.');
        }
        return true;
      }
    }

    const payout = appraiseExportVehicle(car);
    const soldName = car.name;
    const soldHealth = car.health;

    vehicles.sellActiveVehicle();
    const exitY = world.getGroundHeight(CAR_EXPORT_PLAYER_EXIT.x, CAR_EXPORT_PLAYER_EXIT.z);
    player.teleport(
      CAR_EXPORT_PLAYER_EXIT.x,
      exitY,
      CAR_EXPORT_PLAYER_EXIT.z,
      CAR_EXPORT_PLAYER_EXIT.yaw
    );
    player.setActive(true);

    const toast = session.sellExportedVehicle(soldName, payout);
    persistPlayer();
    audio.playCashRegister();
    this.deps.worldVoices?.triggerEnzoVoice(soldHealth >= 75 ? 'sold_good' : 'sold_damaged');
    showToast(toast);
    return true;
  }
}
