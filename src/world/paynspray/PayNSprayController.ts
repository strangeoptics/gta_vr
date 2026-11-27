import * as THREE from 'three';
import type { World } from '../../types';
import type { GameSession } from '../../game/GameSession';
import type { VehicleSystem } from '../../vehicles/VehicleSystem';
import type { WantedSystem } from '../../police/WantedSystem';
import type { PoliceSystem } from '../../police/PoliceSystem';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { WorldVoiceSystem } from '../../audio/WorldVoiceSystem';
import { formatMoney } from '../../player/ShopCatalog';
import type { PayNSprayConfig } from './PayNSprayConfig';
import { PayNSprayService } from './PayNSprayService';
import type { PayNSprayHandle, PayNSprayRect } from './PayNSprayGarage';

export interface PayNSprayControllerDeps {
  garage: PayNSprayHandle;
  vehicles: VehicleSystem;
  wanted: WantedSystem;
  police: PoliceSystem;
  session: GameSession;
  audio: AudioEngine;
  worldVoices?: WorldVoiceSystem;
  showToast: (msg: string) => void;
  persistPlayer: () => void;
  config?: Partial<PayNSprayConfig>;
}

function isInsideRect(x: number, z: number, rect: PayNSprayRect): boolean {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

/**
 * Coordinates the pure PayNSprayService state machine with the 3D garage visuals,
 * vehicle autopilot/repaint, police LOS & de-escalation, economy, and Web Audio SFX.
 */
export class PayNSprayController {
  public readonly service: PayNSprayService;
  private readonly garage: PayNSprayHandle;
  private readonly vehicles: VehicleSystem;
  private readonly wanted: WantedSystem;
  private readonly police: PoliceSystem;
  private readonly session: GameSession;
  private readonly audio: AudioEngine;
  private readonly worldVoices?: WorldVoiceSystem;
  private readonly showToast: (msg: string) => void;
  private readonly persistPlayer: () => void;

  private readonly vehiclePosScratch = new THREE.Vector3();
  private prevClearedStars = 0;

  constructor(deps: PayNSprayControllerDeps) {
    this.service = new PayNSprayService(deps.config);
    this.garage = deps.garage;
    this.vehicles = deps.vehicles;
    this.wanted = deps.wanted;
    this.police = deps.police;
    this.session = deps.session;
    this.audio = deps.audio;
    this.worldVoices = deps.worldVoices;
    this.showToast = deps.showToast;
    this.persistPlayer = deps.persistPlayer;
  }

  public isBusy(): boolean {
    return this.service.isBusy();
  }

  public isVehicleInTriggerZone(): boolean {
    const car = this.vehicles.getActiveVehicle();
    if (!car || car.isBicycle) return false;
    return isInsideRect(car.x, car.z, this.garage.triggerZone);
  }

  public getPromptText(): string | null {
    const car = this.vehicles.getActiveVehicle();
    if (car?.isBicycle) {
      return isInsideRect(car.x, car.z, this.garage.triggerZone)
        ? "🚲 Pay 'n' Spray lackiert nur Kraftfahrzeuge · [F] Absteigen"
        : null;
    }
    const inZone = car ? isInsideRect(car.x, car.z, this.garage.triggerZone) : false;
    return this.service.getPromptText(inZone, car !== null, this.wanted.getLevel());
  }

  public reset(): void {
    this.service.reset();
    this.garage.setDoorClosedProgress(0);
    this.garage.updateSprayMist(0, false, 0xffffff);
    this.vehicles.setControlLocked(false);
    this.vehicles.setCameraOverride(null, null);
  }

  public update(dt: number, world: World, interactPressed: boolean): void {
    const rawCar = this.vehicles.getActiveVehicle();
    const car = rawCar && !rawCar.isBicycle ? rawCar : null;
    const inTriggerZone = car ? isInsideRect(car.x, car.z, this.garage.triggerZone) : false;
    const inAutoBayZone = car ? isInsideRect(car.x, car.z, this.garage.autoBayZone) : false;

    // Only run the police line-of-sight raycast when actually needed (Idle + wanted + in trigger zone)
    let policeHasLos = false;
    if (
      car &&
      inTriggerZone &&
      this.service.getState() === 'Idle' &&
      this.service.config.requireOutOfPoliceSight &&
      this.wanted.getLevel() > 0
    ) {
      this.vehiclePosScratch.set(car.x, car.y, car.z);
      policeHasLos = this.police.hasDirectLineOfSightWithinRadius(
        world,
        this.vehiclePosScratch,
        this.service.config.policeSightRadius
      );
    }

    // Drive autopilot during Entering / Exiting sub-phases
    let entryDriveComplete = false;
    let exitDriveComplete = false;
    if (car && this.service.isVehicleDrivingIn()) {
      entryDriveComplete = this.vehicles.stepAutopilot(
        car,
        this.garage.bayCenter.x,
        this.garage.bayCenter.z,
        this.garage.entryYaw,
        6.5,
        dt,
        world
      );
    } else if (car && this.service.isVehicleDrivingOut()) {
      exitDriveComplete = this.vehicles.stepAutopilot(
        car,
        this.garage.exitPoint.x,
        this.garage.exitPoint.z,
        this.garage.exitYaw,
        7.5,
        dt,
        world
      );
    }

    const events = this.service.update({
      dt,
      hasVehicle: car !== null,
      vehicleDestroyed: car?.destroyed ?? false,
      isPoliceVehicle: car?.isPolice ?? false,
      currentPrimaryHex: car?.lastPaintPrimaryHex,
      inTriggerZone,
      inAutoBayZone,
      speedKmh: this.vehicles.getSpeedKmh(),
      interactPressed,
      playerMoney: this.session.money,
      wantedLevel: this.wanted.getLevel(),
      policeHasLineOfSight: policeHasLos,
      entryDriveComplete,
      exitDriveComplete,
    });

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'rejected') {
        this.audio.playEmptyClick();
        if (ev.reason === 'police_vehicle_denied') {
          this.worldVoices?.triggerPayNSprayVoice('reject_police_car');
        } else if (ev.reason === 'police_spotted') {
          this.worldVoices?.triggerPayNSprayVoice('reject_spotted');
        } else if (ev.reason === 'insufficient_funds') {
          this.worldVoices?.triggerPayNSprayVoice('reject_money');
        }
        this.showToast(ev.message);
      } else if (ev.type === 'sequence_started') {
        this.prevClearedStars = 0;
        this.vehicles.setControlLocked(true);
        this.vehicles.setCameraOverride(this.garage.cameraPos, this.garage.cameraLookAt);
        this.audio.playUiClick();
        this.worldVoices?.triggerPayNSprayVoice('start');
      } else if (ev.type === 'door_closing') {
        this.audio.playGarageDoor();
      } else if (ev.type === 'processing_started') {
        this.audio.playPayNSprayService(ev.durationSec);
      } else if (ev.type === 'apply_effects') {
        if (car) {
          this.vehicles.repairAndRepaint(car, ev.paint.primaryHex, ev.paint.secondaryHex);
          // Turn vehicle around cleanly inside the closed bay so it drives forward out onto Sunset Blvd
          car.yaw = this.garage.exitYaw;
          car.car.root.rotation.y = this.garage.exitYaw;
          car.speed = 0;
        }
        this.session.money = Math.max(0, this.session.money - ev.cost);
        this.prevClearedStars = this.wanted.clearByPayNSpray();
        this.police.deescalateToPatrol();
        this.persistPlayer();
        this.audio.playCashRegister();
      } else if (ev.type === 'door_opening') {
        this.audio.playGarageDoor();
      } else if (ev.type === 'sequence_completed') {
        this.vehicles.setControlLocked(false);
        this.vehicles.setCameraOverride(null, null);
        if (this.prevClearedStars > 0) {
          this.audio.playWantedCleared();
          this.worldVoices?.triggerPayNSprayVoice('done_wanted');
          this.showToast(
            `🎨 Pay 'n' Spray: ${ev.paint.name} · 100% repariert · Fahndung gelöscht (-${formatMoney(ev.cost)})`
          );
        } else {
          this.worldVoices?.triggerPayNSprayVoice('done_clean');
          this.showToast(
            `🎨 Pay 'n' Spray: ${ev.paint.name} · 100% repariert (-${formatMoney(ev.cost)})`
          );
        }
      }
    }

    // Update 3D visual presentation (rolling shutter + paint mist VFX)
    this.garage.setDoorClosedProgress(this.service.getDoorClosedProgress());
    const activePaint = this.service.getActivePaint();
    this.garage.updateSprayMist(
      dt,
      this.service.isSprayMistActive(),
      activePaint ? activePaint.primaryHex : 0xff4c7c
    );
  }
}
