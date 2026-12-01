import * as THREE from 'three';
import type { GrabbableProp, World, WorldInteractable } from '../types';
import type { AudioEngine } from '../audio/AudioEngine';
import type { PlayerController } from '../player/PlayerController';
import { HOTEL_ROOM_PRICE, VILLA_RENT_PRICE } from '../player/PlayerProfiles';
import { formatMoney } from '../player/ShopCatalog';
import type { PoliceSystem } from '../police/PoliceSystem';
import type { WantedSystem } from '../police/WantedSystem';
import type { KittAiSystem } from '../vehicles/KittAiSystem';
import type { VesselSystem } from '../vehicles/VesselSystem';
import type { VehicleInstance, VehicleSystem } from '../vehicles/VehicleSystem';
import type { VrGrabSystem } from '../vr/VrGrabSystem';
import type { CarExportController } from '../world/harbor/CarExportController';
import type { PayNSprayController } from '../world/paynspray/PayNSprayController';
import { findNearestInteractable, type GameSession } from './GameSession';

export interface InteractionResolverDeps {
  readonly world: World;
  readonly player: PlayerController;
  readonly vehicles: VehicleSystem;
  readonly vessels: VesselSystem;
  readonly kittAi: KittAiSystem;
  readonly police: PoliceSystem;
  readonly wanted: WantedSystem;
  readonly session: GameSession;
  readonly audio: AudioEngine;
  readonly vrGrab: VrGrabSystem;
  readonly payNSpray: PayNSprayController | null;
  readonly carExport: CarExportController | null;
  readonly camera: THREE.PerspectiveCamera;
  readonly showToast: (msg: string) => void;
  readonly onElevatorArrival?: () => void;
  readonly onCarTheft?: (carName: string, zoneName: string) => void;
}

/**
 * Single source of truth for contextual [F] interactions and HUD prompt prioritization
 * across driving, seated benches, desktop prop grabbing, vehicle entry, police cruiser
 * hijacking, and `WorldInteractable` triggers. Zero per-frame allocations.
 */
const HOOD_REPAIR_DURATION_SEC = 2.4;

export class InteractionResolver {
  private readonly crimePosScratch = new THREE.Vector3();
  private readonly propPosScratch = new THREE.Vector3();
  private repairTarget: VehicleInstance | null = null;
  private repairElapsed = 0;
  private nextWrenchTick = 0;

  constructor(private readonly deps: InteractionResolverDeps) { }

  private shouldPreferDesktopProp(
    playerPos: THREE.Vector3,
    bestItem: WorldInteractable | null,
    targetProp: GrabbableProp | null
  ): boolean {
    if (!targetProp) return false;
    if (!bestItem) return true;
    targetProp.mesh.getWorldPosition(this.propPosScratch);
    const propDx = playerPos.x - this.propPosScratch.x;
    const propDz = playerPos.z - this.propPosScratch.z;
    const propDistSq = propDx * propDx + propDz * propDz;
    const itemDx = playerPos.x - bestItem.position.x;
    const itemDz = playerPos.z - bestItem.position.z;
    const itemDistSq = itemDx * itemDx + itemDz * itemDz;
    return propDistSq <= itemDistSq + 0.35;
  }

  public cancelRepair(): void {
    this.repairTarget = null;
    this.repairElapsed = 0;
    this.nextWrenchTick = 0;
  }

  public update(dt: number, isPaused: boolean): void {
    const target = this.repairTarget;
    if (!target) return;

    const { player, vehicles, audio, showToast } = this.deps;
    if (
      isPaused ||
      vehicles.isDriving() ||
      player.isSeated() ||
      target.destroyed ||
      target.health >= 100
    ) {
      this.cancelRepair();
      return;
    }

    if (vehicles.getNearestRepairableHood(player.position) !== target) {
      this.cancelRepair();
      showToast('⚠ Reparatur abgebrochen — an der Motorhaube stehen bleiben!');
      return;
    }

    this.repairElapsed += Math.min(dt, 0.05);
    if (this.repairElapsed >= this.nextWrenchTick) {
      this.nextWrenchTick += 0.55;
      player.avatar.triggerAttack();
      audio.playHoodWrench();
      vehicles.spawnHoodRepairSparks(target);
    }

    if (this.repairElapsed >= HOOD_REPAIR_DURATION_SEC) {
      this.cancelRepair();
      vehicles.repairAtHood(target);
      audio.playSaveChime();
      showToast(
        `🔧 ${target.name} an der Motorhaube repariert (100%) — Volle Höchstgeschwindigkeit wieder verfügbar!`
      );
    }
  }

  public executePrimaryInteraction(isPaused: boolean, inVr: boolean): void {
    const {
      world,
      player,
      vehicles,
      vessels,
      kittAi,
      police,
      wanted,
      session,
      audio,
      vrGrab,
      payNSpray,
      carExport,
      camera,
      showToast,
    } = this.deps;

    if (payNSpray?.isBusy()) {
      return;
    }

    if (!inVr && vrGrab.isDesktopHolding()) {
      vrGrab.releaseDesktop(false);
      audio.playUiClick();
      return;
    }

    if (vessels.isPiloting()) {
      const exitRes = vessels.exitVessel();
      if (exitRes) {
        player.teleport(exitRes.x, exitRes.y, exitRes.z, exitRes.yaw);
        player.setActive(true);
        audio.playUiClick();
        if (exitRes.returnedToBerth) {
          showToast(`⚓ ${exitRes.vesselName} wieder am Hafen-Liegeplatz vertäut.`);
        }
      } else {
        showToast('⚓ Bitte erst abbremsen (< 20 km/h), um anzulegen!');
      }
      return;
    }

    if (vehicles.isPassenger()) {
      const exitSpot = vehicles.exitPassenger(world);
      if (exitSpot) {
        player.teleport(exitSpot.x, exitSpot.y, exitSpot.z, exitSpot.yaw);
        player.setActive(true);
        audio.playUiClick();
      }
      return;
    }

    if (vehicles.isDriving()) {
      if (payNSpray?.isVehicleInTriggerZone()) {
        return;
      }
      if (world.getEra() === '1986' && carExport?.tryExecuteExport(world)) {
        return;
      }
      const exitingKitt = vehicles.getActiveVehicle()?.isKitt ?? false;
      const exitSpot = vehicles.exitVehicle(world);
      if (exitSpot) {
        if (exitingKitt) {
          kittAi.silence();
        }
        player.teleport(exitSpot.x, exitSpot.y, exitSpot.z, exitSpot.yaw);
        player.setActive(true);
      }
      return;
    }

    if (this.repairTarget) {
      return;
    }

    const hoodCar = vehicles.getNearestRepairableHood(player.position);
    if (hoodCar) {
      this.repairTarget = hoodCar;
      this.repairElapsed = 0;
      this.nextWrenchTick = 0.55;
      player.avatar.triggerAttack();
      audio.playHoodWrench();
      vehicles.spawnHoodRepairSparks(hoodCar);
      return;
    }

    const passengerCandidate = vehicles.getNearestPassengerVehicle(player.position);
    if (passengerCandidate) {
      player.setActive(false);
      vehicles.enterAsPassenger(passengerCandidate.vehicle, camera.position);
      audio.playUiClick();
      showToast(
        `🚗 Beifahrer bei ${passengerCandidate.driverName} (${passengerCandidate.vehicle.name}) · [F] Aussteigen`
      );
      return;
    }

    const nearestCar = vehicles.getNearestEnterable(player.position);
    const nearbyInteractable = findNearestInteractable(world.interactables, player.position);
    const preferLockedBike =
      nearestCar !== null &&
      nearestCar.isBicycle &&
      nearbyInteractable !== null &&
      nearbyInteractable.id.startsWith('locked-bike-') &&
      (player.position.x - nearbyInteractable.position.x) ** 2 +
      (player.position.z - nearbyInteractable.position.z) ** 2 <
      (player.position.x - nearestCar.x) ** 2 + (player.position.z - nearestCar.z) ** 2;

    if (nearestCar && !preferLockedBike) {
      if (nearestCar.requiresVillaKey && !session.hasVillaKey) {
        audio.playEmptyClick();
        showToast(
          `🔒 ${nearestCar.name} ist elektronisch gesichert — miete erst die Cliffside Villa (${formatMoney(VILLA_RENT_PRICE)}) an der Gegensprechanlage!`
        );
        return;
      }
      player.setActive(false);
      vehicles.enterVehicle(nearestCar, camera.position);
      if (nearestCar.isKitt) {
        kittAi.trigger('enter', isPaused);
      } else if (nearestCar.isBicycle) {
        audio.playUiClick();
        showToast(
          `🚲 ${nearestCar.name} — [WASD] Radfahren · [Shift] Sprint & Klingel · [Leertaste] Bunny-Hop`
        );
      }
      return;
    }

    const nearestVessel = vessels.getNearestBoardable(player.position);
    if (nearestVessel) {
      player.setActive(false);
      vessels.boardVessel(nearestVessel, camera.position);
      audio.playUiClick();
      showToast(`⚓ Am Steuerstand: ${nearestVessel.name} · [W/A/S/D] Steuern · [Shift] Schiffshorn`);
      return;
    }

    const stealableCruiser = police.getNearestStealableCruiser(player.position);
    if (stealableCruiser) {
      const stolen = police.hijackCruiser(stealableCruiser.id);
      if (stolen) {
        player.setActive(false);
        vehicles.spawnAndEnterHijackedPoliceCruiser(
          stolen.x,
          stolen.y,
          stolen.z,
          stolen.yaw,
          stolen.unitNumber,
          camera.position
        );
        const theftZone = world.getZoneName(stolen.x, stolen.y, stolen.z);
        wanted.reportCrime(
          'assault_police',
          this.crimePosScratch.set(stolen.x, stolen.y, stolen.z),
          theftZone
        );
        this.deps.onCarTheft?.(`PCPD Streifenwagen ${stolen.unitNumber}`, theftZone);
        audio.playPoliceRadioAlert(wanted.getLevel());
        showToast(`🚨 PCPD Cruiser ${stolen.unitNumber} geklaut! [Shift] Sirene`);
        return;
      }
    }

    const bestItem = findNearestInteractable(world.interactables, player.position);
    const desktopProp = !inVr ? vrGrab.getDesktopTarget() : null;
    if (desktopProp && this.shouldPreferDesktopProp(player.position, bestItem, desktopProp)) {
      if (player.avatar.getWeaponId() !== 'none') {
        player.avatar.setWeapon('none');
      }
      if (vrGrab.grabDesktopTarget()) {
        audio.playUiClick();
      }
      return;
    }
    if (!bestItem) {
      return;
    }

    if (bestItem.requiresHotelKey && !session.hasHotelRoomKey) {
      audio.playEmptyClick();
      showToast(
        `🔒 Zimmerschlüssel nötig! Miete zuerst Zimmer 301 an der Hotel-Rezeption (${formatMoney(HOTEL_ROOM_PRICE)}).`
      );
    } else if (bestItem.seat) {
      player.sitOn(bestItem.seat);
      audio.playUiClick();
    } else if (bestItem.onInteract) {
      bestItem.onInteract();
      if (bestItem.targetPosition) {
        player.teleport(
          bestItem.targetPosition.x,
          bestItem.targetPosition.y,
          bestItem.targetPosition.z,
          bestItem.targetYaw
        );
        audio.playUiClick();
      }
    } else if (bestItem.targetPosition) {
      player.teleport(
        bestItem.targetPosition.x,
        bestItem.targetPosition.y,
        bestItem.targetPosition.z,
        bestItem.targetYaw
      );
      audio.playElevatorChime();
      this.deps.onElevatorArrival?.();
    }
  }

  public getPromptText(isPaused: boolean, inVr: boolean): string | null {
    if (isPaused) return null;

    const { world, player, vehicles, vessels, police, vrGrab, payNSpray, carExport } = this.deps;
    const activeCar = vehicles.getActiveVehicle();

    if (vessels.isPiloting()) {
      const activeVessel = vessels.getActiveVessel();
      if (!activeVessel) return null;
      if (vessels.getSpeedKmh() >= 20) {
        return `[Shift] Schiffshorn · [Leertaste] Abbremsen zum Anlegen (${activeVessel.name})`;
      }
      return vessels.hasNearbyShoreExit()
        ? `[F] Anlegen & Aussteigen — ${activeVessel.name} · [Shift] Schiffshorn`
        : `[F] Zum Hafen-Liegeplatz & Aussteigen — ${activeVessel.name} · [Shift] Schiffshorn`;
    }

    if (vehicles.isPassenger()) {
      const pv = vehicles.getPassengerVehicle();
      if (pv) {
        const driver = vehicles.getRemoteDriverName(pv.id);
        return driver
          ? `[F] Aussteigen · [LMB] Drive-By — Beifahrer bei ${driver} (${pv.name})`
          : `[F] Aussteigen · [LMB] Drive-By — Beifahrer (${pv.name})`;
      }
      return '[F] Aussteigen';
    }

    if (vehicles.isDriving()) {
      const inDinoEra = world.getEra() === 'cretaceous';
      if (!inDinoEra) {
        const payNSprayPrompt = payNSpray?.getPromptText();
        if (payNSprayPrompt) {
          return payNSprayPrompt;
        }
        const exportPrompt = carExport?.getPromptText();
        if (exportPrompt) {
          return exportPrompt;
        }
      }
      if (vehicles.isTimeJumpReady()) {
        return inDinoEra
          ? '[Shift] 88 MPH — Zurück ins Jahr 1986 springen!'
          : '[Shift] 88 MPH — Zeitsprung in die Zeit der Dinosaurier!';
      }
      if (activeCar && activeCar.isDelorean && activeCar.health < 100 && Math.abs(activeCar.speed) >= 26) {
        return `⚠ Motor beschädigt (${activeCar.health}%) — keine 88 MPH möglich! [F] Aussteigen & an der Motorhaube reparieren`;
      }
      if (activeCar && Math.abs(activeCar.speed) < 3.5) {
        if (activeCar.isBicycle) {
          return `[F] Absteigen — ${activeCar.name} · [Shift] Klingel & Sprint · [Leertaste] Bunny-Hop`;
        }
        if (activeCar.health < 100) {
          return `[F] Aussteigen — An der Motorhaube reparieren (${activeCar.name}: ${activeCar.health}%)`;
        }
        if (activeCar.isDelorean && inDinoEra) {
          const fluxCd = vehicles.getFluxCooldownSec();
          return fluxCd > 0
            ? `[F] Aussteigen & erkunden · Fluxkompensator lädt (${fluxCd}s)`
            : '[F] Aussteigen · ⚡ Flux bereit — 88 MPH + [Shift] für Rücksprung';
        }
        if (activeCar.isPolice) {
          return `[F] Aussteigen — ${activeCar.name} · [Shift] Sirene ${activeCar.sirenOn ? 'Aus' : 'An'}`;
        }
        return vehicles.isKittTurboBoostReady()
          ? `[F] Aussteigen — ${activeCar.name} · [Shift] Turbo-Boost`
          : `[F] Aussteigen — ${activeCar.name}`;
      }
      if (vehicles.isKittTurboBoostReady()) {
        return '[Shift] Turbo-Boost bereit!';
      }
      return null;
    }

    if (player.isSeated()) return '[F] Aufstehen';

    if (!inVr) {
      const heldProp = vrGrab.getDesktopHeldProp();
      if (heldProp) {
        return `✋ ${heldProp.label} — [LMB] Werfen · [RMB]/[F] Ablegen`;
      }
    }

    if (this.repairTarget) {
      const pct = Math.min(95, Math.floor((this.repairElapsed / HOOD_REPAIR_DURATION_SEC) * 10) * 10);
      return `🔧 Motorhaube wird repariert (${this.repairTarget.name})… ${pct}% — stehen bleiben!`;
    }

    const hoodCar = vehicles.getNearestRepairableHood(player.position);
    if (hoodCar) {
      return `🔧 [F] An der Motorhaube reparieren — ${hoodCar.name} (${hoodCar.health}%)`;
    }

    const passengerCandidate = vehicles.getNearestPassengerVehicle(player.position);
    if (passengerCandidate) {
      return `🚗 [F] Mitfahren bei ${passengerCandidate.driverName} — ${passengerCandidate.vehicle.name}`;
    }

    const nearestCar = vehicles.getNearestEnterable(player.position);
    const bestItem = findNearestInteractable(world.interactables, player.position);
    const preferLockedBike =
      nearestCar !== null &&
      nearestCar.isBicycle &&
      bestItem !== null &&
      bestItem.id.startsWith('locked-bike-') &&
      (player.position.x - bestItem.position.x) ** 2 +
      (player.position.z - bestItem.position.z) ** 2 <
      (player.position.x - nearestCar.x) ** 2 + (player.position.z - nearestCar.z) ** 2;

    if (nearestCar && !preferLockedBike) {
      if (nearestCar.requiresVillaKey && !this.deps.session.hasVillaKey) {
        return `🔒 [F] ${nearestCar.name} — Privatwagen der Cliffside Villa (${formatMoney(VILLA_RENT_PRICE)})`;
      }
      if (nearestCar.isBicycle) {
        return `🚲 [F] Aufsteigen — ${nearestCar.name}`;
      }
      return nearestCar.health < 100
        ? `[F] Einsteigen — ${nearestCar.name} (${nearestCar.health}% · Reparatur vorn an der Motorhaube)`
        : `[F] Einsteigen — ${nearestCar.name} (${nearestCar.health}%)`;
    }

    const nearestVessel = vessels.getNearestBoardable(player.position);
    if (nearestVessel) {
      return nearestVessel.kind === 'cargo' || nearestVessel.kind === 'superyacht'
        ? `[F] Steuerstand übernehmen — ${nearestVessel.name}`
        : `[F] An Bord gehen & Steuern — ${nearestVessel.name}`;
    }

    if (world.getEra() === '1986') {
      const stealableCruiser = police.getNearestStealableCruiser(player.position);
      if (stealableCruiser) {
        return `[F] Streifenwagen klauen — PCPD Cruiser ${stealableCruiser.unitNumber}`;
      }
    }

    const wrecked = vehicles.getNearestDestroyed(player.position);
    if (wrecked) {
      return wrecked.burnedOut
        ? `💨 ${wrecked.name} — Ausgebranntes Wrack`
        : wrecked.isElectric
          ? `🔥 ${wrecked.name} — Batteriebrand (Totalschaden)`
          : `🔥 ${wrecked.name} — Brennt (Totalschaden)`;
    }

    const targetProp = !inVr ? vrGrab.getDesktopTarget() : null;
    if (targetProp && this.shouldPreferDesktopProp(player.position, bestItem, targetProp)) {
      return player.avatar.getWeaponId() === 'none'
        ? `[LMB] / [F] Aufheben — ${targetProp.label}`
        : `[F] Aufheben — ${targetProp.label}`;
    }

    if (bestItem) {
      return bestItem.getLabel ? bestItem.getLabel() : bestItem.label;
    }

    return null;
  }
}
