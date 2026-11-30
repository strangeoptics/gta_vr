import * as THREE from 'three';
import type { PoliceBannerState, World } from '../types';
import { VILLA_SAFE_CASH_ID } from '../world/cliffcoast/CliffCoastLayout';
import type { AudioEngine } from '../audio/AudioEngine';
import type { WorldVoiceSystem } from '../audio/WorldVoiceSystem';
import type { PlayerController } from '../player/PlayerController';
import { DEFAULT_SPAWN, type PlayerSlotSave } from '../player/PlayerProfiles';
import type { PoliceSystem, PlayerVehicleState } from '../police/PoliceSystem';
import type { WantedSystem } from '../police/WantedSystem';
import type { KittAiSystem } from '../vehicles/KittAiSystem';
import type { VehicleSystem, VehicleUpdateCallbacks } from '../vehicles/VehicleSystem';
import type { VesselSystem } from '../vehicles/VesselSystem';
import type { VrGrabSystem } from '../vr/VrGrabSystem';
import {
  JAIL_BAIL_PRICE,
  POLICE_JAIL_CELL_SPAWN,
  POLICE_STATION_RESPAWN,
} from '../world/PoliceStation';
import type { GameSession, WorldHookRouter } from './GameSession';
import type { MenuCoordinator } from './MenuCoordinator';

export interface GameplayEventsDeps {
  readonly world: World;
  readonly session: GameSession;
  readonly menus: MenuCoordinator;
  readonly player: PlayerController;
  readonly vehicles: VehicleSystem;
  readonly vessels: VesselSystem;
  readonly kittAi: KittAiSystem;
  readonly worldVoices?: WorldVoiceSystem;
  readonly wanted: WantedSystem;
  readonly police: PoliceSystem;
  readonly vrGrab: VrGrabSystem;
  readonly audio: AudioEngine;
  readonly persistCurrentPlayer: (markSavedNow?: boolean) => PlayerSlotSave;
  readonly onRestInTent?: () => void;
  readonly onVehicleCrashHaptics?: (damage: number, justDestroyed: boolean) => void;
  readonly onKittTurboBoostHaptics?: () => void;
  readonly onDeloreanTimeJumpHaptics?: () => void;
  readonly onFishingHaptic?: (
    kind: 'cast' | 'bite' | 'tension' | 'catch',
    strength?: number
  ) => void;
  readonly onVillaFirePitToggled?: (lit: boolean) => void;
  readonly onVillaSafeUnlocked?: () => void;
  readonly onPoliceCellDoorToggled?: (closed: boolean) => void;
}

/**
 * Wires world interaction hooks (Safe Space, Shops, Jobs, Bazooka Kitchen, PCPD Station)
 * and handles runtime gameplay events (vehicle crashes/time-jumps/stunts, police combat,
 * arrests, defeat respawn, and siren audio parameters) with zero hot-loop allocations.
 */
export class GameplayEvents {
  private policeBanner: PoliceBannerState | null = null;
  private policeBannerTimer = 0;

  private readonly crimePosScratch = new THREE.Vector3();
  private readonly playerVehicleScratch: PlayerVehicleState = { x: 0, z: 0, yaw: 0, speed: 0 };
  private readonly sirenScratch = { intensity: 0, urgency: 0 };

  public readonly drivingCallbacks: VehicleUpdateCallbacks;

  constructor(private readonly deps: GameplayEventsDeps) {
    this.drivingCallbacks = {
      onTimeJump: (targetEra) => {
        deps.audio.playDeloreanTimeJump();
        deps.onDeloreanTimeJumpHaptics?.();
        deps.menus.triggerTimeJumpFlash();
        if (targetEra === 'cretaceous') {
          deps.wanted.reset();
          deps.police.reset();
        }
        const toast = deps.session.grantTimeJumpBonus(targetEra);
        deps.persistCurrentPlayer(false);
        deps.menus.showToast(toast);
      },
      onFluxReady: () => {
        deps.audio.playFluxReadyChime();
        deps.menus.showToast(
          '⚡ Fluxkompensator wieder einsatzbereit! Beschleunige auf 88 MPH + [Shift] für den Rücksprung!'
        );
      },
      onCrash: ({ vehicle, damage, justDestroyed }) => {
        deps.audio.playWeaponFire('shotgun');
        deps.onVehicleCrashHaptics?.(damage, justDestroyed);
        const paused = deps.menus.isPaused();
        if (justDestroyed) {
          if (vehicle.isKitt) {
            deps.kittAi.silence();
          }
          const exitSpot = deps.vehicles.exitVehicle(deps.world);
          if (exitSpot) {
            deps.player.teleport(exitSpot.x, exitSpot.y, exitSpot.z, exitSpot.yaw);
            deps.player.setActive(true);
          }
          deps.menus.showToast(
            vehicle.isElectric
              ? '🔥 BATTERIEBRAND! Der Tesla Cybertruck steht wegen Thermal Runaway in Flammen!'
              : `💥 Totalschaden! ${vehicle.name} ist komplett kaputt.`
          );
          if (deps.world.getEra() === '1986') {
            deps.wanted.reportCrime(
              'vehicle_destroyed',
              this.crimePosScratch.set(vehicle.x, vehicle.y, vehicle.z),
              deps.world.getZoneName(vehicle.x, vehicle.y, vehicle.z)
            );
          }
        } else {
          if (vehicle.isKitt) {
            deps.kittAi.trigger('crash', paused);
          }
          deps.menus.showToast(
            vehicle.isDelorean
              ? `💥 Crash! DeLorean (${vehicle.health}%) erreicht keine 88 MPH mehr — vorn an der Motorhaube [F] reparieren!`
              : `💥 Crash! ${vehicle.name}: -${damage}% Schaden (${vehicle.health}% Zustand)`
          );
          if (damage >= 48 && deps.world.getEra() === '1986') {
            deps.wanted.reportCrime(
              'heavy_crash',
              this.crimePosScratch.set(vehicle.x, vehicle.y, vehicle.z),
              deps.world.getZoneName(vehicle.x, vehicle.y, vehicle.z)
            );
          }
        }
      },
      onKittTurboBoost: () => {
        deps.audio.playKittTurboBoost();
        deps.onKittTurboBoostHaptics?.();
        deps.kittAi.trigger('boost', deps.menus.isPaused());
      },
      onKittStunt: () => {
        deps.kittAi.trigger('stunt', deps.menus.isPaused());
      },
      onKittWanted: () => {
        deps.kittAi.trigger('wanted', deps.menus.isPaused());
        const car = deps.vehicles.getActiveVehicle();
        if (car) {
          deps.wanted.reportCrime(
            'reckless_driving',
            this.crimePosScratch.set(car.x, car.y, car.z),
            deps.world.getZoneName(car.x, car.y, car.z)
          );
        }
      },
      onBikeBell: () => {
        deps.audio.playBikeBell();
      },
    };
  }

  public bindWorldHooks(hookRouter: WorldHookRouter): void {
    const { world, session, menus, player, vehicles, wanted, vrGrab, audio, persistCurrentPlayer } =
      this.deps;
    const showToast = (msg: string): void => menus.showToast(msg);

    world.bindPredatorHooks?.({
      onBreakoutRoar: () => {
        audio.playTrexRoar(20);
        showToast('🦖 ACHTUNG! Ein T-Rex bricht aus dem Urwald aus und greift dich an!');
      },
      onLoseInterest: () => {
        audio.playTrexRoar(55);
        showToast(
          '🦖 Der T-Rex verliert die Lust und trottet zum Wasserloch trinken (1 Min. Pause)!'
        );
      },
      onResumeHunt: () => {
        audio.playTrexRoar(32);
        showToast('🦖 Trinkpause vorbei — der T-Rex nimmt die Jagd wieder auf!');
      },
      onRoar: (distance) => {
        audio.playTrexRoar(distance);
      },
      onFootstep: (distance) => {
        audio.playTrexFootstep(distance);
      },
      onBitePlayer: (damage, dirX, dirZ) => {
        audio.playTrexBite();
        player.body.vx += dirX * 9.5;
        player.body.vz += dirZ * 9.5;
        player.body.vy = Math.max(player.body.vy, 4.2);
        player.body.grounded = false;

        const res = session.applyDamageAndCheckDefeat(damage);
        if (res.defeated) {
          vrGrab.releaseAll();
          const delorean = vehicles.getDelorean();
          const rx = delorean ? delorean.x - Math.cos(delorean.yaw) * 2.3 : -58.0;
          const rz = delorean ? delorean.z + Math.sin(delorean.yaw) * 2.3 : 96.0;
          const ry = world.getGroundHeight(rx, rz);
          player.teleport(rx, ry, rz, delorean ? delorean.yaw + Math.PI : Math.PI);
          world.pushBackPredator?.(player.position);
          persistCurrentPlayer(false);
          audio.playArrestedSting();
          this.policeBanner = {
            title: 'VOM T-REX ERWISCHT',
            subtitle: 'Im letzten Moment zurück zum DeLorean gerettet!',
            variant: 'wasted',
          };
          this.policeBannerTimer = 3.4;
        } else {
          showToast(`🦖 T-Rex-Angriff! -${damage} HP (♥ ${Math.round(session.health)})`);
        }
      },
      onBiteVehicle: (damage, dirX, dirZ) => {
        const delorean = vehicles.getDelorean();
        if (
          delorean &&
          vehicles.applyPredatorImpact(delorean, damage, dirX, dirZ, world.vehicleBounds)
        ) {
          audio.playTrexBite();
          audio.playWeaponFire('shotgun');
          showToast(
            `🦖 Der T-Rex rammt den DeLorean (${delorean.health}%)! Keine 88 MPH — an der Motorhaube reparieren!`
          );
        }
      },
      onVolcanoWarning: () => {
        audio.playVolcanoRumble(0.6);
        showToast('🌋 Der Vulkan im Nordosten bebt bedrohlich — Ausbruch in 10 Sekunden!');
      },
      onVolcanoErupt: () => {
        audio.playVolcanoEruption();
        showToast('🌋 VULKANAUSBRUCH! Glühende Lava & Asche verdunkeln den Kreidezeit-Himmel!');
      },
      onVolcanoRumble: (intensity) => {
        audio.playVolcanoRumble(intensity);
      },
    });

    hookRouter.bind(
      {
          onOpenWardrobe: (ctx) => menus.openWardrobe(ctx?.preset, ctx?.locationLabel ?? 'Zimmer 301'),
            onOpenWeapons: (ctx) => menus.openWeapons(ctx?.preset, ctx?.locationLabel ?? 'Zimmer 301'),
              onWatchTv: (ctx) => menus.openTv(ctx),
                onSaveGame: (locationLabel) => {
                  session.restAtSafeSpace();
                  const saved = persistCurrentPlayer(true);
                  menus.refreshProfiles();
                  audio.playSaveChime();
                  const place = locationLabel ? ` (${locationLabel})` : '';
                  const parkedNote =
                    locationLabel === 'Cliffside Villa' && saved.savedVillaVehicles.length > 0
                      ? ` · ${saved.savedVillaVehicles.length} Fahrzeug(e) auf dem Vorplatz gespeichert`
                      : '';
                  showToast(
                    `✓ Ausgeruht & gespeichert${place} — ${saved.name} (${saved.savedAt ?? 'jetzt'})${parkedNote}`
                  );
                },
                  onRestInTent: () => {
                    session.restAtSafeSpace();
                    const saved = persistCurrentPlayer(true);
                    menus.refreshProfiles();
                    audio.playSaveChime();
                    if (this.deps.onRestInTent) {
                      this.deps.onRestInTent();
                    } else {
                      showToast(`✓ Ausgeruht & gespeichert — ${saved.name} (${saved.savedAt ?? 'jetzt'})`);
                    }
                  },
                    hasHotelRoomKey: () => session.hasHotelRoomKey,
                      onRentHotelRoom: () => {
                        const res = session.rentHotelRoom();
                        if (res.status === 'already-owned') {
                          audio.playUiClick();
                          showToast(res.toast);
                        } else if (res.status === 'insufficient-funds') {
                          audio.playEmptyClick();
                          showToast(res.toast);
                        } else {
                          const saved = persistCurrentPlayer(true);
                          menus.refreshProfiles();
                          audio.playSaveChime();
                          showToast(`${res.toast} (${saved.name}).`);
                        }
                      },
                        hasVillaKey: () => session.hasVillaKey,
                          onRentVilla: () => {
                            const res = session.rentCliffVilla();
                            if (res.status === 'already-owned') {
                              audio.playUiClick();
                              showToast(res.toast);
                            } else if (res.status === 'missing-hotel' || res.status === 'insufficient-funds') {
                              audio.playEmptyClick();
                              showToast(res.toast);
                            } else {
                              const saved = persistCurrentPlayer(true);
                              menus.refreshProfiles();
                              audio.playSaveChime();
                              showToast(`${res.toast} (${saved.name}).`);
                            }
                          },
                            onHealAtVilla: (sourceLabel) => {
                              session.restAtSafeSpace();
                              persistCurrentPlayer(false);
                              audio.playDrinkSip();
                              showToast(`♥ ${sourceLabel}: Energie wieder voll aufgeladen (100 HP)!`);
                            },
                            onToggleVillaFirePit: (lit) => {
                              audio.playFirePitToggle(lit);
                              this.deps.onVillaFirePitToggled?.(lit);
                              showToast(
                                lit
                                  ? '🔥 Feuerstelle auf dem Sonnendeck angezündet!'
                                  : '💨 Feuerstelle gelöscht.'
                              );
                            },
                              isPickupCollected: (pickupId) => session.collectedPickups.includes(pickupId),
      },
      {
        onOpenShop: (shopId) => menus.openShop(shopId),
        onCollectCash: (pickupId, amount, label) => {
          const toast = session.collectCash(pickupId, amount, label);
          if (!toast) return;
          if (pickupId === VILLA_SAFE_CASH_ID) {
            this.deps.onVillaSafeUnlocked?.();
          }
          audio.playCashRegister();
          persistCurrentPlayer(false);
          showToast(toast);
        },
        onDonate: (recipientId, amount, recipientName) => {
          const res = session.donate(recipientId, amount, recipientName);
          if (!res.ok) audio.playEmptyClick();
          else {
            audio.playSaveChime();
            persistCurrentPlayer(false);
          }
          showToast(res.toast);
        },
        onBuyIceCream: (price, flavor) => {
          const res = session.buyIceCream(price, flavor);
          if (!res.ok) audio.playEmptyClick();
          else {
            audio.playCashRegister();
            persistCurrentPlayer(false);
          }
          showToast(res.toast);
        },
        onJobNotice: (message) => {
          audio.playUiClick();
          showToast(message);
        },
        onCompleteJob: (_jobId, reward, label) => {
          const toast = session.completeJob(reward, label);
          persistCurrentPlayer(false);
          menus.refreshProfiles();
          audio.playCashRegister();
          showToast(toast);
        },
        onBazookaAction: (res) => {
          if (res.sound === 'sizzle') audio.playGrillSizzle();
          else if (res.sound === 'place') audio.playIngredientPlace();
          else if (res.sound === 'bell') audio.playOrderBell();
          else if (res.sound === 'cash') audio.playCashRegister();
          else if (res.sound === 'empty') audio.playEmptyClick();
          else audio.playUiClick();

          if (session.applyBazookaReward(res.reward)) {
            persistCurrentPlayer(false);
            menus.refreshProfiles();
          }
          if (res.message) {
            showToast(res.message);
          }
        },
        onLockedBike: (bikeName) => {
          audio.playBikeLockRattle();
          showToast(
            `🔒 ${bikeName} ist mit einem massiven Bügelschloss angeschlossen — nimm das unverschlossene Fahrrad daneben!`
          );
        },
      },
      {
        onPayBail: () => {
          const res = session.payBail(
            JAIL_BAIL_PRICE,
            world.policeStation?.getRemainingJailSec() ?? 0
          );
          menus.playOutcomeSound(res.sound);
          if (res.ok) persistCurrentPlayer(false);
          showToast(res.toast);
          return res.ok;
        },
        onJailReleased: () => {
          audio.playWantedCleared();
          showToast(
            '🔓 Haftzeit abgelaufen — Zellentür geöffnet! Du kannst die Wache verlassen.'
          );
        },
        onStealEvidenceCash: () => {
          const toast = session.stealEvidenceCash();
          persistCurrentPlayer(false);
          audio.playCashRegister();
          wanted.reportCrime(
            'assault_police',
            player.position,
            world.getZoneName(player.position.x, player.position.y, player.position.z)
          );
          showToast(toast);
          return true;
        },
        onStealEvidenceAmmo: () => {
          const toast = session.stealEvidenceAmmo();
          persistCurrentPlayer(false);
          audio.playSaveChime();
          wanted.reportCrime(
            'assault_police',
            player.position,
            world.getZoneName(player.position.x, player.position.y, player.position.z)
          );
          showToast(toast);
          return true;
        },
        onCellDoorToggled: (closed) => {
          this.deps.onPoliceCellDoorToggled?.(closed);
        },
      },
      {
        onSpendMoney: (amount: number) => {
          if (session.money < amount) {
            audio.playEmptyClick();
            return false;
          }
          session.money -= amount;
          persistCurrentPlayer(false);
          menus.refreshProfiles();
          audio.playCashRegister();
          return true;
        },
        onEarnMoney: (amount: number, label: string) => {
          session.money += amount;
          persistCurrentPlayer(false);
          menus.refreshProfiles();
          audio.playCashRegister();
          showToast(`💵 +$${amount} aus ${label} erhalten!`);
        },
        onNotice: (message: string) => {
          audio.playUiClick();
          showToast(message);
        },
        onDrinkSip: () => {
          audio.playDrinkSip();
        },
        onChampagnePop: () => {
          audio.playChampagnePop();
        },
        onFullHeal: () => {
          session.health = 100;
          persistCurrentPlayer(false);
        },
        onGlassBreak: () => {
          audio.playGlassBreak();
        },
        onBouncerAttack: (damage: number, dirX: number, dirZ: number) => {
          audio.playWeaponFire('bat');
          player.body.vx += dirX * 7.2;
          player.body.vz += dirZ * 7.2;
          const res = session.applyDamageAndCheckDefeat(damage);
          if (res.defeated && res.banner) {
            vrGrab.releaseAll();
            const spawnY = world.getGroundHeight(DEFAULT_SPAWN.x, DEFAULT_SPAWN.z);
            player.teleport(DEFAULT_SPAWN.x, spawnY, DEFAULT_SPAWN.z, DEFAULT_SPAWN.yaw);
            persistCurrentPlayer(false);
            audio.playArrestedSting();
            this.policeBanner = res.banner;
            this.policeBannerTimer = 3.4;
          } else {
            showToast(`🥊 Club-Türsteher schlägt zu! -${damage} HP (♥ ${Math.round(session.health)})`);
          }
        },
        onOpenCloakroom: () => {
          menus.openWardrobe({
            cameraPos: new THREE.Vector3(87.5, 1.85, 174.3),
            cameraLookAt: new THREE.Vector3(87.5, 1.35, 171.6),
            playerPos: new THREE.Vector3(87.5, 0.24, 172.0),
            playerYaw: 0,
          });
        },
        hasHotelRoomKey: () => session.hasHotelRoomKey,
      },
      {
        onSpendCoin: (amount: number) => {
          if (session.money < amount) {
            return false;
          }
          session.money -= amount;
          persistCurrentPlayer(false);
          menus.refreshProfiles();
          return true;
        },
        onEarnPrize: (amount: number) => {
          session.money += amount;
          persistCurrentPlayer(false);
          menus.refreshProfiles();
          audio.playCashRegister();
        },
        onNotice: (message: string) => {
          showToast(message);
        },
        getPlayerName: () => session.profileStore.getActiveProfile().name,
      },
      {
        getFitnessStrength: () => session.fitnessStrength,
        getFitnessStamina: () => session.fitnessStamina,
        onGainStrength: (delta: number) => {
          const milestone = session.addFitnessStrength(delta);
          persistCurrentPlayer(false);
          if (milestone) {
            audio.playSaveChime();
            showToast(milestone);
          }
        },
        onGainStamina: (delta: number) => {
          const milestone = session.addFitnessStamina(delta);
          player.setFitnessStamina(session.fitnessStamina);
          persistCurrentPlayer(false);
          if (milestone) {
            audio.playSaveChime();
            showToast(milestone);
          }
        },
        onDrinkWater: () => {
          session.health = Math.min(100, session.health + 25);
          persistCurrentPlayer(false);
          audio.playDrinkSip();
          showToast(`💧 Kaltes Wasser getrunken (+25 HP · ♥ ${Math.round(session.health)})`);
        },
        onNotice: (message: string) => {
          showToast(message);
        },
      },
      {
        onAddCatch: (catchId: string) => {
          session.addFishingCatch(catchId);
          persistCurrentPlayer(false);
          world.fishing?.refreshScoreboard();
        },
        onSellAll: (venue) => {
          const res = session.sellAllFishingCatches(venue);
          if (res.soldCount > 0) {
            audio.playCashRegister();
            persistCurrentPlayer(false);
            world.fishing?.refreshScoreboard();
          } else {
            audio.playUiClick();
          }
          showToast(res.message);
          return res;
        },
        getBasketSummary: () => session.getFishingBasketSummary(),
        onNotice: (message: string) => {
          showToast(message);
        },
        onPlaySfx: (kind) => {
          if (kind === 'cast') audio.playFishingCast();
          else if (kind === 'splash') audio.playFishingSplash();
          else if (kind === 'bite') audio.playFishingBite();
          else if (kind === 'reel') audio.playFishingReelTick();
          else if (kind === 'catch') audio.playFishingCatch(false);
          else if (kind === 'catch_rare') audio.playFishingCatch(true);
          else if (kind === 'snap') audio.playFishingSnap();
        },
        onHaptic: (kind, strength) => {
          this.deps.onFishingHaptic?.(kind, strength);
        },
        getAtmosphereBonus: () => {
          const snap = world.getAtmosphereSnapshot?.();
          return {
            isNight: snap ? snap.isNight || snap.phaseId === 'golden' : false,
            isStorm: snap ? snap.stormIntensity > 0.25 : false,
          };
        },
        onTeleportToSpot: (x, y, z, yaw) => {
          player.teleport(x, y, z, yaw);
        },
      }
    );
  }

  public getPoliceBanner(): PoliceBannerState | null {
    return this.policeBanner;
  }

  public updatePoliceAndWanted(
    dt: number,
    elapsed: number,
    paused: boolean,
    focusPos: THREE.Vector3,
    zoneName: string
  ): void {
    if (this.policeBannerTimer > 0) {
      this.policeBannerTimer -= dt;
      if (this.policeBannerTimer <= 0) {
        this.policeBanner = null;
      }
    }
    if (paused) return;
    if (this.deps.world.getEra() !== '1986') return;

    const {
      world,
      session,
      menus,
      player,
      vehicles,
      vessels,
      kittAi,
      wanted,
      police,
      vrGrab,
      audio,
      persistCurrentPlayer,
    } = this.deps;

    const activeCar = vehicles.getActiveVehicle();
    let activeVehicleState: PlayerVehicleState | null = null;
    if (activeCar) {
      this.playerVehicleScratch.x = activeCar.x;
      this.playerVehicleScratch.z = activeCar.z;
      this.playerVehicleScratch.yaw = activeCar.yaw;
      this.playerVehicleScratch.speed = activeCar.speed;
      activeVehicleState = this.playerVehicleScratch;
    }

    police.update(
      dt,
      elapsed,
      world,
      wanted,
      focusPos,
      vehicles.isDriving() ? vehicles.getSpeedKmh() : vessels.getSpeedKmh(),
      activeVehicleState,
      {
        onPoliceShot: () => {
          audio.playWeaponFire('pistol');
        },
        onPoliceWarning: (msg) => {
          menus.showToast(msg);
        },
        onOfficerRunOver: () => {
          audio.playWeaponFire('shotgun');
          wanted.reportCrime('kill_police', focusPos, zoneName);
          menus.showToast('🚨 PCPD-Beamter angefahren — Verstärkung unterwegs!');
        },
        onCruiserRammed: () => {
          audio.playWeaponFire('shotgun');
          wanted.reportCrime('assault_police', focusPos, zoneName);
          menus.showToast('💥 PCPD-Streifenwagen gerammt!');
        },
        onPlayerArrested: (stars) => {
          vrGrab.releaseAll();
          if (vehicles.isDriving()) {
            vehicles.exitVehicle(world);
            player.setActive(true);
          }
          if (vessels.isPiloting()) {
            vessels.resetAll();
            player.setActive(true);
          }
          const arrest = session.applyArrestPenalty(stars, world.policeStation !== null);
          wanted.reset();
          police.reset();
          if (world.policeStation) {
            world.policeStation.startJailSentence(arrest.jailDurationSec);
            player.teleport(
              POLICE_JAIL_CELL_SPAWN.x,
              POLICE_JAIL_CELL_SPAWN.y,
              POLICE_JAIL_CELL_SPAWN.z,
              POLICE_JAIL_CELL_SPAWN.yaw
            );
          } else {
            const spawnY = world.getGroundHeight(
              POLICE_STATION_RESPAWN.x,
              POLICE_STATION_RESPAWN.z
            );
            player.teleport(
              POLICE_STATION_RESPAWN.x,
              spawnY,
              POLICE_STATION_RESPAWN.z,
              POLICE_STATION_RESPAWN.yaw
            );
          }
          this.policeBanner = arrest.banner;
          this.policeBannerTimer = 3.4;
          persistCurrentPlayer(false);
          audio.playArrestedSting();
          this.deps.worldVoices?.triggerPoliceDispatch('arrested', paused, 0.35);
        },
        onPlayerHit: (damage) => {
          const res = session.applyDamageAndCheckDefeat(damage);
          if (res.defeated && res.banner) {
            vrGrab.releaseAll();
            if (vehicles.isDriving()) {
              vehicles.exitVehicle(world);
              player.setActive(true);
            }
            if (vessels.isPiloting()) {
              vessels.resetAll();
              player.setActive(true);
            }
            wanted.reset();
            police.reset();
            const spawnY = world.getGroundHeight(DEFAULT_SPAWN.x, DEFAULT_SPAWN.z);
            player.teleport(DEFAULT_SPAWN.x, spawnY, DEFAULT_SPAWN.z, DEFAULT_SPAWN.yaw);
            persistCurrentPlayer(false);
            audio.playArrestedSting();
            this.policeBanner = res.banner;
            this.policeBannerTimer = 3.4;
          }
        },
      }
    );

    const wantedEvents = wanted.update(
      dt,
      focusPos,
      zoneName,
      vehicles.isDriving(),
      vehicles.getSpeedKmh()
    );
    for (let i = 0; i < wantedEvents.length; i++) {
      const ev = wantedEvents[i];
      if (ev.type === 'level_up') {
        audio.playPoliceRadioAlert(ev.level);
        const stars = '★'.repeat(ev.level);
        menus.showToast(`🚨 PCPD-FAHNDUNG (${stars}): ${ev.reason}`);
        if (activeCar?.isKitt) {
          kittAi.trigger('wanted', paused);
        } else {
          this.deps.worldVoices?.triggerWantedLevelDispatch(ev.level, paused);
        }
      } else if (ev.type === 'evaded') {
        audio.playWantedCleared();
        this.deps.worldVoices?.triggerPoliceDispatch('evaded', paused, 0.28);
        menus.showToast('✓ Fahndung beendet — Polizei abgehängt!');
      } else if (ev.type === 'cleared_safespace') {
        audio.playWantedCleared();
        this.deps.worldVoices?.triggerPoliceDispatch('evaded', paused, 0.28);
        menus.showToast(
          `✓ Sicher in ${ev.label ?? 'Safe Space (Zimmer 301)'} — Fahndung beendet.`
        );
      }
    }
  }

  public computeSirenAudioParams(focusPos: THREE.Vector3): {
    intensity: number;
    urgency: number;
  } {
    const baseSiren = this.deps.wanted.getSirenAudioParams();
    const cruiserProx = this.deps.police.getNearestActiveSirenProximity(focusPos);
    const activeCar = this.deps.vehicles.getActiveVehicle();
    const playerCruiserSiren = Boolean(activeCar?.isPolice && activeCar.sirenOn);

    if (baseSiren.intensity > 0) {
      this.sirenScratch.intensity = Math.max(
        baseSiren.intensity * 0.4,
        cruiserProx,
        playerCruiserSiren ? 0.85 : 0
      );
      this.sirenScratch.urgency = baseSiren.urgency;
      return this.sirenScratch;
    }
    if (playerCruiserSiren) {
      this.sirenScratch.intensity = 0.78;
      this.sirenScratch.urgency = 0.45;
      return this.sirenScratch;
    }
    return baseSiren;
  }

  /**
   * Copies the 3D world position of the active siren source (player police roof lightbar or
   * nearest alerted PCPD cruiser) into `outPos` for HRTF spatial audio (zero allocations).
   */
  public getNearestSirenWorldPos(focusPos: THREE.Vector3, outPos: THREE.Vector3): boolean {
    const activeCar = this.deps.vehicles.getActiveVehicle();
    if (activeCar?.isPolice && activeCar.sirenOn) {
      outPos.set(activeCar.x, activeCar.y + 1.65, activeCar.z);
      return true;
    }
    return this.deps.police.getNearestActiveSirenSource(focusPos, outPos);
  }
}
