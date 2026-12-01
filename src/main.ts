import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';


import { buildWorld } from './world/CityBuilder';
import { extractRentedVhsIds } from './world/videostore/VhsCatalog';
import { SpaceElevatorRideController } from './world/space/SpaceElevatorRide';
import { PlayerController } from './player/PlayerController';
import { VehicleSystem } from './vehicles/VehicleSystem';
import { VesselSystem } from './vehicles/VesselSystem';
import { KittAiSystem } from './vehicles/KittAiSystem';
import { AudioEngine } from './audio/AudioEngine';
import { CarRadioSystem } from './audio/CarRadioSystem';
import { WorldVoiceSystem } from './audio/WorldVoiceSystem';
import type { VehicleObstacle } from './engine/Physics';
import { PerfMonitor } from './engine/PerfMonitor';
import { RagdollSystem, type MovingVehicleHitbox } from './engine/RagdollSystem';
import { Minimap } from './hud/Minimap';
import { getWeaponById } from './player/PlayerLoadout';
import { WeaponCombatSystem } from './player/WeaponCombat';
import { FireBurpEffect } from './player/FireBurpEffect';
import type { VrSeatPose } from './types';
import { VrSystem } from './vr/VrSystem';
import { VrGrabSystem } from './vr/VrGrabSystem';
import { VrCockpitSystem, type VrCockpitVariant } from './vr/VrCockpitSystem';
import { VrHaptics } from './vr/VrHaptics';
import { VrWeaponSystem, type VrWeaponFrameResult } from './vr/VrWeaponSystem';
import { VrBazookaGrillSystem } from './vr/VrBazookaGrillSystem';
import { VrConsumablesSystem } from './vr/VrConsumablesSystem';
import { VrElevatorButtonSystem } from './vr/VrElevatorButtonSystem';
import { VrSafeDialSystem } from './vr/VrSafeDialSystem';
import { VrPetInteractionSystem } from './vr/VrPetInteractionSystem';
import { VrSupermarketCheckoutSystem } from './vr/VrSupermarketCheckoutSystem';
import { VrBinocularsSystem } from './vr/VrBinocularsSystem';
import { VrSwimSystem } from './vr/VrSwimSystem';
import { VrZeroGPushOff } from './vr/VrZeroGPushOff';
import { VrMuscleBeachSystem } from './vr/VrMuscleBeachSystem';
import { VrFishingSystem } from './vr/VrFishingSystem';
import { PUNCHBAG_X, PUNCHBAG_Z } from './world/gym/MuscleBeachLayout';
import { DEFAULT_SPAWN, type PlayerSlotSave } from './player/PlayerProfiles';
import { GameSession, WorldHookRouter } from './game/GameSession';
import { GameplayEvents } from './game/GameplayEvents';
import { InputController } from './game/InputController';
import { InteractionResolver } from './game/InteractionResolver';
import { MenuCoordinator } from './game/MenuCoordinator';
import { TentWakeController } from './game/TentWakeController';
import { WantedSystem } from './police/WantedSystem';
import { PoliceSystem } from './police/PoliceSystem';
import { CarExportController } from './world/harbor/CarExportController';
import { PayNSprayController } from './world/paynspray/PayNSprayController';
import { RemotePlayerManager } from './net/RemotePlayerManager';
import { MultiplayerChat } from './net/MultiplayerChat';
import { StreetRaceController } from './net/StreetRaceController';
import type { NetPlayerState, NetVehicleState, NetVesselState, NetVrPose } from './net/MultiplayerTypes';
import { ZombieModeSystem } from './zombie/ZombieModeSystem';
import { DEFENSE_SITES, type DefenseSiteId, type ZombiePhaseMode } from './zombie/ZombieTypes';

function setupRendererAndPostFx(
  canvas: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true, // Enables native hardware 4x MSAA on WebXR XRWebGLLayer (Desktop uses EffectComposer RT)
    powerPreference: 'high-performance',
  });
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(width * pixelRatio)),
    Math.max(1, Math.floor(height * pixelRatio)),
    {
      type: THREE.HalfFloatType,
      samples: 4,
    }
  );

  const composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.58, // tasteful 80s neon glow strength
    0.42, // radius
    0.86  // threshold: only thin neon tubes, signs & headlights (> 1.0) bloom
  );
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);
  composer.setSize(width, height);

  return { renderer, composer, bloomPass };
}

function bootstrap(): () => void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
  if (!canvas || !minimapCanvas) {
    throw new Error('Canvas-Elemente wurden nicht gefunden.');
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.15, 1280);
  const { renderer, composer, bloomPass } = setupRendererAndPostFx(canvas, scene, camera);
  const perfMonitor = new PerfMonitor(renderer);

  // Build World via clean hook router (avoids loose mutable callback stubs)
  const hookRouter = new WorldHookRouter();
  let spaceRideRef: SpaceElevatorRideController | null = null;
  let playerRef: PlayerController | null = null;
  let audioRef: AudioEngine | null = null;
  let carRadioRef: CarRadioSystem | null = null;
  let worldVoicesRef: WorldVoiceSystem | null = null;
  let toastRef: ((msg: string) => void) | null = null;
  let remotePlayersRef: RemotePlayerManager | null = null;

  const world = buildWorld(scene, renderer, {
    safeSpaceHooks: hookRouter.safeSpaceHooks,
    shopHooks: hookRouter.shopHooks,
    policeStationHooks: hookRouter.policeStationHooks,
    nightclubHooks: hookRouter.nightclubHooks,
    arcadeHooks: hookRouter.arcadeHooks,
    gymHooks: hookRouter.gymHooks,
    fishingHooks: hookRouter.fishingHooks,
    spaceElevatorHooks: {
      onLaunchToOrbit: () => {
        carRadioRef?.recordDeed({ kind: 'space_flight' });
        spaceRideRef?.startRide('up');
      },
      onReturnToEarth: () => spaceRideRef?.startRide('down'),
      onToggleSpacesuit: () => {
        if (!playerRef) return;
        const next = !playerRef.hasSpacesuit();
        playerRef.setSpacesuit(next);
        audioRef?.playUiClick();
        toastRef?.(
          next
            ? '👩‍🚀 Raumanzug (EMU-86) angelegt — Dekompressionsschleuse freigeschaltet!'
            : '👕 Raumanzug abgelegt — Normales Outfit wieder aktiv.'
        );
      },
      hasSpacesuit: () => playerRef?.hasSpacesuit() ?? false,
      onAirlockNotice: (msg) => toastRef?.(msg),
      onAirlockHiss: () => audioRef?.playAirlockHiss(),
      onAirlockWarning: () => {
        audioRef?.playAirlockWarning();
        worldVoicesRef?.triggerSpaceAnnouncement('airlock_warn');
      },
      onAirlockCycleTriggered: (targetVacuum) => {
        remotePlayersRef?.sendLocalEvent('space_airlock', { airlockVacuum: targetVacuum });
      },
    },
    backroomsHooks: {
      onAmbientSound: (kind, x, y, z, gainScale) => {
        audioRef?.playBackroomsAmbientCue(kind, x, y, z, gainScale);
      },
    },
    weatherHooks: {
      onThunder: (distanceNorm) => {
        audioRef?.playThunder(distanceNorm);
      },
      onWeatherShift: (_label, isStorm) => {
        if (isStorm) {
          carRadioRef?.recordDeed({ kind: 'weather_storm' });
        }
      },
    },
  });

  const defaultGroundY = world.getGroundHeight(DEFAULT_SPAWN.x, DEFAULT_SPAWN.z);
  const session = new GameSession(defaultGroundY);
  const urlParams = new URLSearchParams(window.location.search);
  const devParam = urlParams.get('dev') ?? urlParams.get('vrtest');
  const devTestMode =
    (urlParams.has('dev') || urlParams.has('vrtest')) &&
    devParam !== '0' &&
    devParam !== 'false';
  if (devTestMode) {
    session.grantDevArsenal(50_000);
  }
  const initialProfile = session.getActiveProfile();
  world.cashPickups.setCollectedIds(session.collectedPickups);
  const syncRentedVhsToTvs = (): void => {
    const rented = extractRentedVhsIds(session.inventory);
    world.safeSpace?.tv.setRentedVhsIds(rented);
    world.cliffVilla?.tv.setRentedVhsIds(rented);
  };
  syncRentedVhsToTvs();

  const player = new PlayerController(
    scene,
    initialProfile.position.x,
    initialProfile.position.y,
    initialProfile.position.z
  );
  playerRef = player;
  player.yaw = initialProfile.yaw;
  player.pitch = initialProfile.pitch;
  player.avatar.setAppearance(initialProfile.appearance);
  player.avatar.setWeapon(initialProfile.weaponId);

  const weaponCombat = new WeaponCombatSystem(scene);
  const fireBurp = new FireBurpEffect(scene);
  const vehicles = new VehicleSystem(scene);
  vehicles.applyVillaSavedVehicles(session.savedVillaVehicles, world);
  const vessels = new VesselSystem(scene, world.harborVessels ?? []);
  const audio = new AudioEngine();
  audioRef = audio;
  const carRadio = new CarRadioSystem(audio);
  carRadioRef = carRadio;
  const kittAi = new KittAiSystem(audio);
  const worldVoices = new WorldVoiceSystem(audio);
  worldVoicesRef = worldVoices;
  const wanted = new WantedSystem();
  const police = new PoliceSystem(scene);
  const minimap = new Minimap(minimapCanvas);
  const zombieMode = new ZombieModeSystem(scene, {
    onPhaseChanged: (phase, _title, toast) => {
      world.safeSpace?.tv.setZombiePhase(phase);
      world.cliffVilla?.tv.setZombiePhase(phase);
      if (phase === 1 || phase === 2 || phase === 3 || phase === 4) {
        wanted.reset();
        police.reset();
        const deedMap = {
          1: 'zombie_phase_1',
          2: 'zombie_phase_2',
          3: 'zombie_phase_3',
          4: 'zombie_phase_4',
        } as const;
        const voiceMap = {
          1: 'phase1',
          2: 'phase2',
          3: 'phase3',
          4: 'phase4',
        } as const;
        carRadio.recordDeed({ kind: deedMap[phase] });
        worldVoices.triggerZombieNews(voiceMap[phase]);
        if (phase === 3) {
          world.setWeatherMode?.('rain');
        } else if (phase === 4) {
          world.setWeatherMode?.('storm');
          world.setTimeOfDayPreset?.('night');
        }
      } else {
        world.setWeatherMode?.('auto');
        world.setTimeOfDayPreset?.('auto');
      }
      if (toast) showToast(toast);
    },
    onPlayerDamaged: (damage, sourceLabel) => {
      if (session.health <= 0) return;
      session.health = Math.max(0, session.health - damage);
      if (vrRef?.isPresenting()) {
        vrHaptics.playVehicleCrash(damage, session.health <= 0);
      }
      if (session.health <= 0) {
        session.health = 100;
        zombieMode.setDowned(0);
        if (zombieMode.isDefenseActive()) {
          zombieMode.stopDefense();
        }
        player.teleport(DEFAULT_SPAWN.x, defaultGroundY, DEFAULT_SPAWN.z, 0);
        showToast(`💀 Von ${sourceLabel} überwältigt — am Ocean Drive neu gesammelt!`);
      }
    },
    onZombieKilled: (rewardCash, archetypeName, headshot) => {
      session.money += rewardCash;
      if (headshot) {
        showToast(`🎯 Kopfschuss! ${archetypeName} erledigt (+$${rewardCash})`);
      }
    },
    onDistantSiren: (kind, distNorm) => audio.playDistantEmergencySiren(kind, distNorm),
    onZombieGroan: (distance, heavy) => audio.playZombieGroan(distance, heavy),
    onZombieScream: (distance) => audio.playZombieScream(distance),
    onNpcPanicScream: (distance, highVoice) => audio.playNpcPanicScream(distance, highVoice),
    onZombieAcidSpit: (distance) => audio.playZombieAcidSpit(distance),
    onZombieHitSound: (headshot) => audio.playZombieHit(headshot),
    onDefenseHorn: (victory) => audio.playDefenseHorn(victory),
    onAllyShotSound: () => audio.playWeaponFire('pistol'),
    onSupplyClaimed: () => {
      session.ammo.pistol = Math.min(240, (session.ammo.pistol ?? 0) + 36);
      session.ammo.smg = Math.min(360, (session.ammo.smg ?? 0) + 60);
      session.ammo.rifle = Math.min(300, (session.ammo.rifle ?? 0) + 45);
      session.ammo.shotgun = Math.min(96, (session.ammo.shotgun ?? 0) + 16);
      session.health = Math.min(100, session.health + 50);
      audio.playCashRegister();
      showToast('📦 Nachschub erhalten: +Munition & +50 HP!');
      persistCurrentPlayer(false);
    },
    onDefenseReward: (cash, message) => {
      session.money += cash;
      audio.playCashRegister();
      showToast(message);
      if (message.includes('SIEG')) {
        carRadio.recordDeed({ kind: 'zombie_defense_clear', detail: 'Palm City' });
        worldVoices.triggerZombieNews('defense_clear');
      }
      persistCurrentPlayer(false);
    },
    onToast: (msg) => showToast(msg),
  });
  let zombieMoveNoiseTimer = 0;

  let lastRadioWantedLevel = 0;
  const carRadioCtxScratch = {
    paused: false,
    in1986Era: true,
    inRadioVehicle: false,
    inClub: false,
    inSafeSpaceTv: false,
    kittSpeaking: false,
    wantedLevel: 0,
    zoneName: 'Ocean Drive',
    isNight: false,
    isStorm: false,
  };

  const worldVoiceCtxScratch = {
    paused: false,
    in1986Era: true,
    inVehicle: false,
    musicEnabled: true,
    inClub: false,
    inSafeSpaceTv: false,
    wantedActive: false,
    kittSpeaking: false,
  };

  // Reusable scratch vectors & pools for hot loop (0 per-frame allocations)
  const muzzlePosTmp = new THREE.Vector3();
  const shotOriginTmp = new THREE.Vector3();
  const shotDirTmp = new THREE.Vector3();
  const vrAimOriginTmp = new THREE.Vector3();
  const vrAimDirTmp = new THREE.Vector3();
  const burpOriginTmp = new THREE.Vector3();
  const burpDirTmp = new THREE.Vector3();
  const focusPos = new THREE.Vector3();
  const listenerPosTmp = new THREE.Vector3();
  const listenerQuatTmp = new THREE.Quaternion();
  const listenerFwdTmp = new THREE.Vector3(0, 0, -1);
  const listenerUpTmp = new THREE.Vector3(0, 1, 0);
  const sirenSourceTmp = new THREE.Vector3();
  const kittDashPosTmp = new THREE.Vector3();
  const engineSourceTmp = new THREE.Vector3();
  const propImpactPosTmp = new THREE.Vector3();
  const spatialAudioScratch = {
    listener: {
      position: listenerPosTmp,
      forward: listenerFwdTmp,
      up: listenerUpTmp,
    },
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    sirenSource: null as THREE.Vector3 | null,
    kittDashPos: null as THREE.Vector3 | null,
    engineSource: null as THREE.Vector3 | null,
    clubAudio: undefined as ReturnType<NonNullable<typeof world.nightclub>['getAudioHint']> | undefined,
  };
  const engineHapticsScratch = {
    active: false,
    speedKmh: 0,
    isElectric: false,
    isBicycle: false,
    isVessel: false,
    throttle: 0,
    leftOnWheel: false,
    rightOnWheel: false,
  };
  const vehicleObstaclePool: VehicleObstacle[] = [];
  const activeVehicleObstacles: VehicleObstacle[] = [];
  const movingHitboxPool: MovingVehicleHitbox[] = [];
  const activeMovingHitboxes: MovingVehicleHitbox[] = [];

  const ragdollSystem = new RagdollSystem({
    onPedestrianHit: (_npc, _impactSpeed, byPlayer) => {
      audio.playWeaponFire('bat');
      if (byPlayer) {
        const activeCar = vehicles.getActiveVehicle();
        if (activeCar) {
          activeCar.speed *= 0.94;
          wanted.reportCrime(
            'hit_pedestrian',
            focusPos.set(activeCar.x, activeCar.y, activeCar.z),
            world.getZoneName(activeCar.x, activeCar.y, activeCar.z)
          );
        }
      }
    },
  });

  const persistCurrentPlayer = (markSavedNow = false): PlayerSlotSave =>
    session.persist(player, vehicles, world, markSavedNow);

  let pendingFreshTentWake = initialProfile.isFresh;
  let tentWake: TentWakeController | null = null;
  let vrRef: VrSystem | null = null;
  const vrHaptics = new VrHaptics((hand, intensity, ms) => {
    vrRef?.pulseHaptics(hand, intensity, ms);
  });

  const menus = new MenuCoordinator({
    canvas,
    scene,
    camera,
    world,
    session,
    player,
    audio,
    worldVoices,
    fireBurp,
    persistCurrentPlayer,
    applyProfileToScene: (profile: PlayerSlotSave) => {
      vrGrab.releaseAll();
      if (vehicles.isDriving()) {
        vehicles.exitVehicle(world);
        player.avatar.root.rotation.set(0, player.yaw, 0);
        player.setActive(true);
      }
      if (vessels.isPiloting()) {
        vessels.resetAll();
        player.setActive(true);
      } else {
        vessels.resetAll();
      }
      world.setEra('1986');
      vehicles.setEra('1986');
      vessels.setEra('1986');
      player.setZeroGravity(false);
      player.setSpacesuit(false);
      session.loadFromProfile(profile);
      vehicles.applyVillaSavedVehicles(session.savedVillaVehicles, world);
      wanted.reset();
      police.reset();
      zombieMode.resetAll();
      payNSpray?.reset();
      world.bazookaCooking?.reset();
      world.policeStation?.releaseFromJail();
      world.cashPickups.setCollectedIds(session.collectedPickups);
      syncRentedVhsToTvs();
      player.avatar.setAppearance(profile.appearance);
      player.avatar.setWeapon(profile.weaponId);
      player.teleport(profile.position.x, profile.position.y, profile.position.z, profile.yaw);
      player.pitch = profile.pitch;
      player.setFitnessStamina(session.fitnessStamina);
      world.gym?.controller.refreshFitnessBoard();
      world.fishing?.controller.stopFishing();
      world.fishing?.refreshScoreboard();
      tentWake?.cancel(vrRef ?? undefined);
      pendingFreshTentWake = profile.isFresh;
      player.update(0.016, inputController.state, world, camera);
      menus.refreshProfiles();
    },
    clearHeldInputs: () => inputController.clearHeldInputs(),
    getZombieStatus: () => zombieMode.getDevStatus(),
    onToggleZombieMode: (enabled: boolean) => {
      zombieMode.setEnabled(enabled);
      remotePlayers.sendLocalEvent('zombie_toggle', { zombieEnabled: enabled });
    },
    onSetZombiePhaseMode: (mode: ZombiePhaseMode) => {
      zombieMode.setPhaseMode(mode);
      remotePlayers.sendLocalEvent('zombie_phase', { zombiePhase: mode });
    },
    onStartZombieDefense: (siteId: DefenseSiteId) => {
      const hasPeers = remotePlayers.getStatusSnapshot().remoteCount > 0;
      zombieMode.startDefense(siteId, hasPeers);
      carRadio.recordDeed({ kind: 'zombie_defense_start', detail: DEFENSE_SITES[siteId].name });
      worldVoices.triggerZombieNews('defense_start');
      remotePlayers.sendLocalEvent('zombie_defense_start', { defenseSiteId: siteId });
    },
    onStopZombieDefense: () => {
      zombieMode.stopDefense();
      remotePlayers.sendLocalEvent('zombie_defense_stop');
    },
  });

  const showToast = (msg: string): void => menus.showToast(msg);
  toastRef = showToast;
  const spaceRide = new SpaceElevatorRideController({
    scene,
    world,
    player,
    vehicles,
    vessels,
    audio,
    worldVoices,
    showToast,
    onRideStarted: (direction) => {
      remotePlayersRef?.sendLocalEvent('space_elevator', { rideDirection: direction });
    },
  });
  spaceRideRef = spaceRide;

  tentWake = new TentWakeController({
    world,
    player,
    audio,
    setDesktopBlackout: (alpha) => menus.hud.setWakeBlackout(alpha),
    showToast,
  });

  // Physical grabbing & throwing system (VR two-handed + unarmed desktop mode)
  const vrGrab = new VrGrabSystem(scene, {
    onGrab: (prop, mode, hand) => {
      audio.playUiClick();
      if (mode === 'vr' && hand) {
        vrHaptics.playPropGrab(hand);
      }
      showToast(
        mode === 'vr'
          ? `✋ ${prop.label} gegriffen — Grip loslassen zum Werfen`
          : `✋ ${prop.label} aufgehoben — [LMB] Werfen · [RMB]/[F] Ablegen`
      );
    },
    onRelease: (_prop, mode, thrown, hand, throwSpeed) => {
      if (mode === 'vr' && thrown && hand) {
        vrHaptics.playPropThrow(hand, throwSpeed ?? 0);
      }
    },
    onImpact: (prop, impactSpeed, surface, hand) => {
      const heavy = prop.grabRadius > 0.42;
      audio.playPropImpact(impactSpeed, heavy);
      prop.mesh.getWorldPosition(propImpactPosTmp);
      if (zombieMode.isEnabled() && impactSpeed > 1.8) {
        zombieMode.emitNoise(
          propImpactPosTmp.x,
          propImpactPosTmp.y,
          propImpactPosTmp.z,
          heavy ? 28 : 20,
          6,
          true
        );
      }
      if (vrRef?.isPresenting()) {
        const dist = propImpactPosTmp.distanceTo(focusPos);
        const preferredHand = hand === 'left' || hand === 'right' ? hand : 'both';
        vrHaptics.playPropImpact(preferredHand, impactSpeed, heavy, surface, dist);
      }
    },
  });

  const payNSpray = world.payNSpray
    ? new PayNSprayController({
      garage: world.payNSpray,
      vehicles,
      wanted,
      police,
      session,
      audio,
      worldVoices,
      showToast,
      persistPlayer: () => {
        persistCurrentPlayer(false);
      },
    })
    : null;

  const carExport = new CarExportController({
    vehicles,
    player,
    wanted,
    police,
    session,
    audio,
    worldVoices,
    showToast,
    persistPlayer: () => {
      persistCurrentPlayer(false);
    },
  });

  const gameplayEvents = new GameplayEvents({
    world,
    session,
    menus,
    player,
    vehicles,
    vessels,
    kittAi,
    worldVoices,
    wanted,
    police,
    vrGrab,
    audio,
    persistCurrentPlayer,
    onRestInTent: () => {
      pendingFreshTentWake = false;
      vrGrab.releaseAll();
      tentWake?.start(true, true);
    },
    onVehicleCrashHaptics: (damage, justDestroyed) => {
      if (vrRef?.isPresenting()) {
        vrHaptics.playVehicleCrash(damage, justDestroyed);
      }
    },
    onKittTurboBoostHaptics: () => {
      remotePlayers.sendLocalEvent('kitt_boost');
      if (vrRef?.isPresenting()) {
        vrHaptics.playKittTurboBoost();
      }
    },
    onDeloreanTimeJumpHaptics: () => {
      remotePlayers.sendLocalEvent('delorean_jump', { targetEra: world.getEra() });
      if (vrRef?.isPresenting()) {
        vrHaptics.playDeloreanTimeJump();
      }
    },
    onFishingHaptic: (kind, strength) => {
      if (!vrRef?.isPresenting()) return;
      if (kind === 'cast') vrHaptics.playFishingCast(strength);
      else if (kind === 'bite') vrHaptics.playFishingBite(strength);
      else if (kind === 'tension') vrHaptics.playFishingTension(strength);
      else if (kind === 'catch') vrHaptics.playFishingCatch((strength ?? 0.7) > 0.85);
    },
    onVillaFirePitToggled: (lit) => {
      remotePlayersRef?.sendLocalEvent('villa_firepit', { enabled: lit });
    },
    onVillaSafeUnlocked: () => {
      remotePlayersRef?.sendLocalEvent('villa_safe', { enabled: true });
    },
    onPoliceCellDoorToggled: (closed) => {
      remotePlayersRef?.sendLocalEvent('pcpd_cell_door', { closed });
    },
  });
  gameplayEvents.bindWorldHooks(hookRouter);

  let suppressNextPointerUnlockPause = false;
  const mpChat = new MultiplayerChat({
    onSend: (text) => {
      const senderName = session.getActiveProfile().name;
      const trimmed = text.trim();
      if (trimmed.startsWith('/')) {
        const parts = trimmed.slice(1).split(/\s+/);
        const cmd = (parts[0] ?? '').toLowerCase();
        if (cmd === 'winken' || cmd === 'wave') {
          player.avatar.triggerEmote('wave');
          remotePlayers.sendLocalEvent('emote', { emoteKind: 'wave' });
          mpChat.appendMessage('✨ Emote', `${senderName} winkt!`, true);
          audio.playUiClick();
          return;
        }
        if (cmd === 'tanzen' || cmd === 'dance') {
          player.avatar.triggerEmote('dance');
          remotePlayers.sendLocalEvent('emote', { emoteKind: 'dance' });
          mpChat.appendMessage('🕺 Emote', `${senderName} tanzt!`, true);
          audio.playUiClick();
          return;
        }
        if (cmd === 'jubeln' || cmd === 'cheer') {
          player.avatar.triggerEmote('cheer');
          remotePlayers.sendLocalEvent('emote', { emoteKind: 'cheer' });
          mpChat.appendMessage('🙌 Emote', `${senderName} jubelt!`, true);
          audio.playUiClick();
          return;
        }
        if (cmd === 'tp') {
          const targetQuery = parts.slice(1).join(' ');
          const target = remotePlayers.findPeer(targetQuery);
          if (!target) {
            mpChat.appendMessage('🌐 System', 'Kein passender Mitspieler gefunden.', false);
            audio.playEmptyClick();
            return;
          }
          if (vehicles.isDriving()) {
            vehicles.exitVehicle(world);
            player.setActive(true);
          } else if (vehicles.isPassenger()) {
            vehicles.exitPassenger(world);
            player.setActive(true);
          } else if (vessels.isPiloting()) {
            vessels.exitVessel();
            player.setActive(true);
          }
          if (world.getEra() !== target.era) {
            world.setEra(target.era);
            vehicles.setEra(target.era);
            vessels.setEra(target.era);
          }
          const tpX = target.x + Math.cos(target.yaw) * 2.0;
          const tpZ = target.z - Math.sin(target.yaw) * 2.0;
          const tpY =
            target.era === 'orbit' ? target.y : world.getGroundHeight(tpX, tpZ, target.y);
          player.teleport(tpX, tpY, tpZ, target.yaw + Math.PI);
          audio.playUiClick();
          showToast(`✨ Zu ${target.name} teleportiert!`);
          mpChat.appendMessage('🌐 System', `Zu ${target.name} teleportiert.`, true);
          return;
        }
        if (cmd === 'pay' || cmd === 'geld') {
          const amount = Math.floor(Number(parts[1]));
          const targetQuery = parts.slice(2).join(' ');
          if (!Number.isFinite(amount) || amount <= 0) {
            mpChat.appendMessage('🌐 System', 'Verwendung: /pay <Betrag> [Name]', false);
            audio.playEmptyClick();
            return;
          }
          if (session.money < amount) {
            mpChat.appendMessage('🌐 System', `Nicht genug Geld ($${session.money} verfügbar).`, false);
            audio.playEmptyClick();
            return;
          }
          const target = remotePlayers.findPeer(targetQuery);
          if (!target) {
            mpChat.appendMessage('🌐 System', 'Kein Mitspieler zum Überweisen verbunden.', false);
            audio.playEmptyClick();
            return;
          }
          session.money -= amount;
          persistCurrentPlayer(false);
          remotePlayers.sendLocalEvent('pay', { amount, targetPeerId: target.id });
          audio.playCashRegister();
          showToast(`💵 Du hast ${target.name} $${amount} geschenkt!`);
          mpChat.appendMessage('💵 Transfer', `Du hast ${target.name} $${amount} geschenkt.`, true);
          return;
        }
        if (cmd === 'race' || cmd === 'rennen') {
          if ((parts[1] ?? '').toLowerCase() === 'stop') {
            streetRace.stopRace();
            mpChat.appendMessage('🏁 Rennen', 'Straßenrennen abgebrochen.', true);
            audio.playUiClick();
            return;
          }
          streetRace.startRace(world);
          remotePlayers.sendLocalEvent('race_start');
          mpChat.appendMessage(
            '🏁 Rennen',
            `${senderName} startet das Ocean-Drive-Straßenrennen (8 Checkpoints → Cliffside Coast)!`,
            true
          );
          showToast('🏁 Ocean-Drive-Straßenrennen startet — mach dich bereit!');
          audio.playUiClick();
          return;
        }
        if (cmd === 'zombie') {
          const arg = (parts[1] ?? '').toLowerCase();
          const hasPeers = remotePlayers.getStatusSnapshot().remoteCount > 0;
          if (arg === 'off' || arg === 'aus') {
            zombieMode.setEnabled(false);
            remotePlayers.sendLocalEvent('zombie_toggle', { zombieEnabled: false });
            mpChat.appendMessage('☣️ Zombie', `${senderName} hat den Zombie-Modus deaktiviert.`, true);
          } else if (arg === 'stop') {
            zombieMode.stopDefense();
            remotePlayers.sendLocalEvent('zombie_defense_stop');
            mpChat.appendMessage('🛡️ Koop', `${senderName} hat die Verteidigung beendet.`, true);
          } else if (arg === 'hedera' || arg === 'bazooka' || arg === 'parking') {
            zombieMode.startDefense(arg, hasPeers);
            carRadio.recordDeed({ kind: 'zombie_defense_start', detail: DEFENSE_SITES[arg].name });
            remotePlayers.sendLocalEvent('zombie_defense_start', { defenseSiteId: arg });
            mpChat.appendMessage('🛡️ Koop', `${senderName} startet Verteidigung: ${DEFENSE_SITES[arg].name}!`, true);
          } else if (arg === '1' || arg === '2' || arg === '3' || arg === '4') {
            const p = Number(arg) as 1 | 2 | 3 | 4;
            if (!zombieMode.isEnabled()) zombieMode.setEnabled(true);
            zombieMode.setPhaseMode(p);
            remotePlayers.sendLocalEvent('zombie_phase', { zombiePhase: p });
            mpChat.appendMessage('☣️ Zombie', `${senderName} setzt Ausbruch auf Phase ${p}.`, true);
          } else {
            zombieMode.setEnabled(true);
            remotePlayers.sendLocalEvent('zombie_toggle', { zombieEnabled: true });
            mpChat.appendMessage('☣️ Zombie', `${senderName} hat den Zombie-Ausbruch gestartet!`, true);
          }
          audio.playUiClick();
          return;
        }
        if (cmd === 'help' || cmd === 'hilfe') {
          mpChat.appendMessage(
            '🌐 Befehle',
            '/zombie [on|off|1-4|hedera|bazooka|parking|stop] · /race · /winken · /tanzen · /jubeln · /tp [Name] · /pay <Betrag>',
            false
          );
          return;
        }
      }
      mpChat.appendMessage(senderName, trimmed, true);
      remotePlayers.sendChat(senderName, trimmed);
      audio.playUiClick();
    },
    onOpenChange: (open) => {
      if (open) {
        inputController.clearHeldInputs();
        if (document.pointerLockElement === canvas) {
          suppressNextPointerUnlockPause = true;
          document.exitPointerLock();
        }
      } else if (!menus.isPaused() && !vrRef?.isPresenting() && document.pointerLockElement !== canvas) {
        canvas.requestPointerLock();
      }
    },
  });

  let lastSyncedClubStyleIdx = world.nightclub?.getStyleIndex() ?? 0;

  const streetRace = new StreetRaceController(scene, {
    onCountdownTick: (step) => {
      audio.playUiClick();
      showToast(`🏁 RENNEN IN ${step}…`);
    },
    onRaceGo: () => {
      audio.playCashRegister();
      showToast('🚦 GO! Folge den Neon-Checkpoints: Ocean Drive → Sunset Blvd → Cliffside Coast!');
    },
    onCheckpointHit: (index, total, elapsedSec, label) => {
      audio.playUiClick();
      showToast(`🏁 Checkpoint ${index}/${total} (${label}) · ${elapsedSec.toFixed(1)}s`);
    },
    onLocalFinish: (elapsedSec, placement) => {
      const myName = session.getActiveProfile().name;
      const prize = placement === 1 ? 250 : 100;
      session.money += prize;
      persistCurrentPlayer(false);
      audio.playCashRegister();
      remotePlayers.sendLocalEvent('race_finish', {
        raceTimeSec: Math.round(elapsedSec * 100) / 100,
      });
      const medal = placement === 1 ? '🏆 1. Platz' : `🥈 ${placement}. Platz`;
      showToast(`${medal}! Ziel erreicht in ${elapsedSec.toFixed(2)}s (+$${prize})!`);
      mpChat.appendMessage(
        '🏁 Ziel',
        `${medal}: ${myName} schafft das Ocean-Drive-Rennen in ${elapsedSec.toFixed(2)}s (+$${prize})!`,
        true
      );
    },
  });

  const remotePlayers = new RemotePlayerManager(scene, {
    onToast: showToast,
    onTrafficSnapshot: (cars) => vehicles.applyRemoteTrafficSnapshot(cars),
    onAtmosphereSync: (atmo) => {
      world.syncAtmosphere?.(
        atmo.timeOfDay,
        atmo.timePreset,
        atmo.weatherMode,
        atmo.rainIntensity,
        atmo.stormIntensity
      );
    },
    onWorldStateSync: (ws) => {
      if (typeof ws.villaFireLit === 'boolean') {
        world.setVillaFirePitLit?.(ws.villaFireLit, true);
      }
      if (typeof ws.villaSafeUnlocked === 'boolean') {
        world.cliffVillaSafe?.setUnlocked(ws.villaSafeUnlocked);
      }
      if (typeof ws.spaceAirlockVacuum === 'boolean') {
        world.applyRemoteSpaceAirlock?.(ws.spaceAirlockVacuum, true);
      }
      if (
        typeof ws.bazookaStaffDoorOpen === 'boolean' ||
        typeof ws.bazookaStaffDoorBroken === 'boolean'
      ) {
        world.bazookaStaffDoor?.setDoorState(
          Boolean(ws.bazookaStaffDoorOpen),
          Boolean(ws.bazookaStaffDoorBroken),
          true
        );
      }
      if (typeof ws.bazookaFreezerOpen === 'boolean') {
        world.bazookaBackroom?.setFreezerDoorOpen(ws.bazookaFreezerOpen, true);
      }
      if (ws.bazookaVentRemoved) {
        world.bazookaBackroom?.setVentCoverRemoved(true);
      }
      if (typeof ws.bazookaCabNorthOpen === 'boolean') {
        world.bazookaBackroom?.setCabinetOpen('bazooka-cab-north', ws.bazookaCabNorthOpen, true);
      }
      if (typeof ws.bazookaCabSouthOpen === 'boolean') {
        world.bazookaBackroom?.setCabinetOpen('bazooka-cab-south', ws.bazookaCabSouthOpen, true);
      }
      if (typeof ws.pcpdCellDoorClosed === 'boolean') {
        world.policeStation?.setCellDoorClosed(ws.pcpdCellDoorClosed, true);
      }
      if (typeof ws.clubDjStyleIndex === 'number') {
        lastSyncedClubStyleIdx = ws.clubDjStyleIndex;
        world.nightclub?.setStyleIndex(ws.clubDjStyleIndex);
      }
    },
    onChatMessage: (msg) => {
      mpChat.appendMessage(msg.name, msg.text, false);
      audio.playUiClick();
    },
    onPeerAction: (peerName, kind, data) => {
      if (kind === 'attack' && data?.weaponId) {
        audio.playWeaponFire(data.weaponId);
      } else if (kind === 'bike_bell') {
        audio.playBikeBell();
      } else if (kind === 'kitt_boost') {
        audio.playKittTurboBoost();
      } else if (kind === 'fire_burp') {
        audio.playFireBurp();
      } else if (kind === 'club_dj' && typeof data?.djStyleIndex === 'number') {
        lastSyncedClubStyleIdx = data.djStyleIndex;
        world.nightclub?.setStyleIndex(data.djStyleIndex);
      } else if (kind === 'emote' && data?.emoteKind) {
        const label =
          data.emoteKind === 'wave'
            ? 'winkt!'
            : data.emoteKind === 'dance'
              ? 'tanzt!'
              : 'jubelt!';
        mpChat.appendMessage('✨ Emote', `${peerName} ${label}`, false);
      } else if (
        kind === 'pay' &&
        typeof data?.amount === 'number' &&
        data.amount > 0 &&
        data.targetPeerId === remotePlayers.getSelfId()
      ) {
        const gift = Math.floor(data.amount);
        session.money += gift;
        persistCurrentPlayer(false);
        audio.playCashRegister();
        showToast(`💵 ${peerName} hat dir $${gift} geschenkt!`);
        mpChat.appendMessage('💵 Transfer', `${peerName} hat dir $${gift} geschenkt!`, false);
      } else if (kind === 'race_start') {
        streetRace.startRace(world);
        mpChat.appendMessage(
          '🏁 Rennen',
          `${peerName} hat das Ocean-Drive-Straßenrennen gestartet!`,
          false
        );
        showToast(`🏁 ${peerName} startet das Ocean-Drive-Straßenrennen!`);
      } else if (kind === 'race_finish' && typeof data?.raceTimeSec === 'number') {
        const place = streetRace.recordRemoteFinish();
        const medal = place === 1 ? '🏆 Sieger' : `🥈 ${place}. Platz`;
        mpChat.appendMessage(
          '🏁 Ziel',
          `${medal}: ${peerName} im Ziel nach ${data.raceTimeSec.toFixed(2)}s!`,
          false
        );
        showToast(`🏁 ${peerName} ist im Ziel (${place}. Platz · ${data.raceTimeSec.toFixed(2)}s)!`);
      } else if (kind === 'zombie_toggle' && typeof data?.zombieEnabled === 'boolean') {
        zombieMode.setEnabled(data.zombieEnabled);
        mpChat.appendMessage(
          '☣️ Zombie',
          `${peerName} hat den Zombie-Modus ${data.zombieEnabled ? 'aktiviert' : 'deaktiviert'}.`,
          false
        );
      } else if (kind === 'zombie_phase' && data?.zombiePhase) {
        if (!zombieMode.isEnabled()) zombieMode.setEnabled(true);
        zombieMode.setPhaseMode(data.zombiePhase);
      } else if (kind === 'zombie_defense_start' && data?.defenseSiteId) {
        const hasPeers = remotePlayers.getStatusSnapshot().remoteCount > 0;
        zombieMode.startDefense(data.defenseSiteId, hasPeers);
        carRadio.recordDeed({
          kind: 'zombie_defense_start',
          detail: DEFENSE_SITES[data.defenseSiteId].name,
        });
        mpChat.appendMessage(
          '🛡️ Koop',
          `${peerName} startet Koop-Verteidigung bei ${DEFENSE_SITES[data.defenseSiteId].name}!`,
          false
        );
      } else if (kind === 'zombie_defense_stop') {
        zombieMode.stopDefense();
      } else if (
        kind === 'zombie_hit' &&
        typeof data?.zombieIndex === 'number' &&
        typeof data?.zombieDamage === 'number'
      ) {
        zombieMode.applyRemoteZombieHit(data.zombieIndex, data.zombieDamage);
      } else if (kind === 'delorean_jump' && data?.targetEra) {
        const pCar = vehicles.getPassengerVehicle();
        if (pCar && pCar.isDelorean && world.getEra() !== data.targetEra) {
          world.setEra(data.targetEra);
          vehicles.setEra(data.targetEra);
          vessels.setEra(data.targetEra);
          audio.playDeloreanTimeJump();
          menus.triggerTimeJumpFlash();
          showToast(
            data.targetEra === 'cretaceous'
              ? `⚡ Gemeinsamer Zeitsprung mit ${peerName}! Willkommen in der Kreidezeit!`
              : `⚡ Gemeinsamer Rücksprung mit ${peerName} nach Palm City '86!`
          );
        }
      } else if (kind === 'villa_firepit' && typeof data?.enabled === 'boolean') {
        world.setVillaFirePitLit?.(data.enabled);
        const dx = player.position.x - 136.4;
        const dz = player.position.z - 544.4;
        if (world.getEra() === '1986' && dx * dx + dz * dz <= 45 * 45) {
          audio.playFirePitToggle(data.enabled);
        }
      } else if (kind === 'villa_safe' && typeof data?.enabled === 'boolean') {
        world.cliffVillaSafe?.setUnlocked(data.enabled);
      } else if (kind === 'space_elevator' && data?.rideDirection) {
        spaceRide.handleRemoteRideStarted(data.rideDirection, peerName);
      } else if (kind === 'space_airlock' && typeof data?.airlockVacuum === 'boolean') {
        world.applyRemoteSpaceAirlock?.(data.airlockVacuum, false, peerName);
      } else if (kind === 'bazooka_staff_door') {
        world.bazookaStaffDoor?.setDoorState(Boolean(data?.open), Boolean(data?.broken));
      } else if (kind === 'bazooka_freezer_door' && typeof data?.open === 'boolean') {
        world.bazookaBackroom?.setFreezerDoorOpen(data.open);
      } else if (kind === 'bazooka_vent_cover' && data?.removed) {
        world.bazookaBackroom?.setVentCoverRemoved(true);
      } else if (
        kind === 'bazooka_cabinet' &&
        data?.cabinetId &&
        typeof data.open === 'boolean'
      ) {
        world.bazookaBackroom?.setCabinetOpen(data.cabinetId, data.open);
      } else if (kind === 'pcpd_cell_door' && typeof data?.closed === 'boolean') {
        world.policeStation?.setCellDoorClosed(data.closed);
      } else if (kind === 'piano_note' && data?.pianoNote) {
        if (world.getEra() === '1986') {
          world.georgianPiano?.playRemoteNote(
            data.pianoNote,
            data.pianoDurationSec ?? 1.45,
            player.position
          );
        }
      }
    },
  });
  remotePlayersRef = remotePlayers;
  world.bazookaStaffDoor?.setOnDoorChanged((open, broken) => {
    remotePlayers.sendLocalEvent('bazooka_staff_door', { open, broken });
  });
  world.bazookaBackroom?.setSyncHooks({
    onFreezerDoorToggled: (open) => {
      remotePlayers.sendLocalEvent('bazooka_freezer_door', { open });
    },
    onVentCoverRemoved: () => {
      remotePlayers.sendLocalEvent('bazooka_vent_cover', { removed: true });
    },
    onCabinetToggled: (cabinetId, open) => {
      remotePlayers.sendLocalEvent('bazooka_cabinet', { cabinetId, open });
    },
  });
  world.georgianPiano?.setOnNotePlayed((pianoNote, pianoDurationSec) => {
    remotePlayers.sendLocalEvent('piano_note', { pianoNote, pianoDurationSec });
  });
  const localNetVehicleScratch: NetVehicleState = {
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
  const localNetVesselScratch: NetVesselState = {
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
  const localNetVrPoseScratch: NetVrPose = {
    headPitch: 0,
    headYawOff: 0,
    lx: -0.26,
    ly: 1.05,
    lz: 0.25,
    rx: 0.26,
    ry: 1.05,
    rz: 0.25,
  };
  const vrNetForwardTmp = new THREE.Vector3();
  const localNetStateScratch: Omit<NetPlayerState, 'id'> = {
    name: session.getActiveProfile().name,
    x: player.position.x,
    y: player.position.y,
    z: player.position.z,
    yaw: player.avatar.root.rotation.y,
    speed: 0,
    grounded: true,
    seated: false,
    swimming: false,
    inVehicle: false,
    vehicle: null,
    spacesuit: false,
    outfitId: player.avatar.getOutfitId(),
    weaponId: player.avatar.getWeaponId(),
    era: '1986',
  };

  const interactions = new InteractionResolver({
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
    onElevatorArrival: () => {
      if (vrRef?.isPresenting()) {
        vrHaptics.playElevatorArrival();
      }
    },
    onCarTheft: (carName, theftZone) => {
      carRadio.recordDeed({ kind: 'car_theft', detail: carName, zoneName: theftZone });
    },
  });

  const cycleCarRadio = (delta: 1 | -1 = 1): void => {
    const activeCar = vehicles.getActiveVehicle();
    const inRadioVeh = (vehicles.isDriving() && !activeCar?.isBicycle) || vessels.isPiloting();
    if (!inRadioVeh) return;
    const station = carRadio.cycleStation(delta, true);
    showToast(`📻 ${station.name} (${station.frequency}) — ${station.tagline}`);
  };

  const cycleOwnedWeapon = (delta: number): void => {
    const next = session.cycleOwnedWeapon(player.avatar.getWeaponId(), delta);
    if (!next) return;
    player.avatar.setWeapon(next);
    audio.playUiClick();
  };

  let vrCockpitRef: VrCockpitSystem | null = null;
  let vrWeaponsRef: VrWeaponSystem | null = null;

  const triggerWeaponFire = (): void => {
    const inVr = vr.isPresenting();
    const isPassengerDriveBy = vehicles.isPassenger();
    const inVehicleOrVessel = vehicles.isDriving() || vessels.isPiloting();
    const isVrDriveBy =
      inVr &&
      (inVehicleOrVessel || isPassengerDriveBy) &&
      !vehicles.getActiveVehicle()?.isBicycle &&
      !(vrCockpitRef?.isRightHandGrabbingWheel() ?? false);
    if (
      menus.isPaused() ||
      (inVehicleOrVessel && !isVrDriveBy) ||
      player.isSeated() ||
      (world.fishing?.controller.isFishing() ?? false) ||
      (!inVr && document.pointerLockElement !== canvas)
    ) {
      return;
    }
    const wId = player.avatar.getWeaponId();
    if (wId === 'none') {
      if (!inVr && !isPassengerDriveBy) {
        if (vrGrab.isDesktopHolding()) {
          vrGrab.throwDesktop(camera, player.body.vx, player.body.vz);
          player.avatar.triggerAttack();
          audio.playUiClick();
        } else {
          vrGrab.grabDesktopTarget();
        }
      }
      return;
    }
    const wDef = getWeaponById(wId);
    if ((isVrDriveBy || isPassengerDriveBy) && wDef.isMelee) {
      return;
    }

    if (inVr && !wDef.isMelee && vrWeaponsRef) {
      if (!weaponCombat.canFire()) return;
      const vrChamber = vrWeaponsRef.tryConsumeVrShot(wId, session.ammo[wId] ?? 0);
      if (vrChamber === 'need_pump') {
        audio.playEmptyClick();
        vr.pulseHaptics('left', 0.36, 22);
        showToast('🔁 Pumpgun: Vorderschaft mit linker Hand pumpen!');
        return;
      }
      if (vrChamber === 'need_reload') {
        audio.playEmptyClick();
        vr.pulseHaptics('left', 0.36, 22);
        showToast('🔄 Magazin leer — neues Magazin vom Gürtel [L-Grip] in die Waffe stecken!');
        return;
      }
      if (vrChamber === 'no_ammo') {
        audio.playEmptyClick();
        showToast('Keine Munition! Nachschub im 24/7 Supermarkt oder Zimmer 301.');
        return;
      }
    }

    let result: 'fired' | 'empty' | 'cooldown';
    if (inVr && vrWeaponsRef?.getWeaponAimRay(vrAimOriginTmp, vrAimDirTmp, muzzlePosTmp)) {
      result = weaponCombat.tryFire(wId, session.ammo, muzzlePosTmp, camera, world, {
        origin: vrAimOriginTmp,
        dir: vrAimDirTmp,
      });
    } else if (inVr && vr.getRightAimRay(vrAimOriginTmp, vrAimDirTmp)) {
      result = weaponCombat.tryFire(wId, session.ammo, vrAimOriginTmp, camera, world, {
        origin: vrAimOriginTmp,
        dir: vrAimDirTmp,
      });
    } else if (isPassengerDriveBy) {
      const pCar = vehicles.getPassengerVehicle();
      if (pCar) {
        muzzlePosTmp.set(
          pCar.x + Math.cos(pCar.yaw) * 0.95,
          pCar.y + 1.18,
          pCar.z - Math.sin(pCar.yaw) * 0.95
        );
      } else {
        camera.getWorldPosition(muzzlePosTmp);
      }
      result = weaponCombat.tryFire(wId, session.ammo, muzzlePosTmp, camera, world);
    } else {
      player.avatar.getMuzzleWorldPosition(muzzlePosTmp);
      result = weaponCombat.tryFire(wId, session.ammo, muzzlePosTmp, camera, world);
    }

    if (result === 'fired') {
      player.avatar.triggerAttack();
      audio.playWeaponFire(wId);
      if (wDef.isMelee) {
        remotePlayers.sendLocalEvent('attack', { weaponId: wId });
      } else {
        const netShotDist = weaponCombat.getLastShotRay(shotOriginTmp, shotDirTmp);
        remotePlayers.sendLocalEvent('attack', {
          weaponId: wId,
          ox: Math.round(shotOriginTmp.x * 100) / 100,
          oy: Math.round(shotOriginTmp.y * 100) / 100,
          oz: Math.round(shotOriginTmp.z * 100) / 100,
          ex: Math.round((shotOriginTmp.x + shotDirTmp.x * netShotDist) * 100) / 100,
          ey: Math.round((shotOriginTmp.y + shotDirTmp.y * netShotDist) * 100) / 100,
          ez: Math.round((shotOriginTmp.z + shotDirTmp.z * netShotDist) * 100) / 100,
        });
      }
      if (inVr) {
        vrHaptics.playWeaponRecoil(wId, Boolean(vrWeaponsRef?.isTwoHanded()));
      }
      if (!wDef.isMelee && world.getEra() === '1986') {
        const actorPos = isVrDriveBy ? focusPos : player.position;
        const fireZone = world.getZoneName(actorPos.x, actorPos.y, actorPos.z);
        const shotDist = weaponCombat.getLastShotRay(shotOriginTmp, shotDirTmp);
        world.nightclub?.onWeaponFired(shotOriginTmp, shotDirTmp, shotDist, actorPos);
        let shotHit = false;
        let shotHeadshot = false;
        if (zombieMode.isEnabled()) {
          const gunNoiseRadius = wId === 'shotgun' ? 72 : wId === 'rifle' ? 62 : wId === 'smg' ? 55 : 48;
          zombieMode.emitNoise(actorPos.x, actorPos.y, actorPos.z, gunNoiseRadius, 9, true);
          const zRes = zombieMode.handlePlayerShot(shotOriginTmp, shotDirTmp, shotDist, wDef.damage);
          if (zRes.hit) {
            shotHit = true;
            shotHeadshot = Boolean(zRes.headshot);
            remotePlayers.sendLocalEvent('zombie_hit', {
              zombieIndex: zRes.zombieIndex,
              zombieDamage: zRes.headshot ? wDef.damage * 2.2 : wDef.damage,
            });
          }
        } else {
          const hitRes = police.handlePlayerShot(shotOriginTmp, shotDirTmp, shotDist, wDef.damage);
          if (hitRes.killed) {
            shotHit = true;
            wanted.reportCrime('kill_police', actorPos, fireZone);
            showToast('🚨 PCPD-Beamter außer Gefecht — Verstärkung unterwegs!');
          } else if (hitRes.hit) {
            shotHit = true;
            wanted.reportCrime('assault_police', player.position, fireZone);
          } else {
            wanted.reportCrime('gunfire', player.position, fireZone);
          }
        }
        if (!inVr) {
          menus.hud.triggerCrosshairShot(shotHit, shotHeadshot);
        }
      } else if (!wDef.isMelee && !inVr) {
        menus.hud.triggerCrosshairShot(false, false);
      } else if (wDef.isMelee && world.getEra() === '1986') {
        const meleeMul = session.getMeleeDamageMultiplier();
        const meleeDmg = Math.round(wDef.damage * meleeMul);
        const bagDist = Math.hypot(player.position.x - PUNCHBAG_X, player.position.z - PUNCHBAG_Z);
        if (bagDist <= 2.35 && world.gym) {
          const dx = (PUNCHBAG_X - player.position.x) / Math.max(0.1, bagDist);
          const dz = (PUNCHBAG_Z - player.position.z) / Math.max(0.1, bagDist);
          world.gym.controller.applyPunchBagHit(dx, dz, 0.9 * meleeMul);
        }
        const shotDist = Math.min(2.6, weaponCombat.getLastShotRay(shotOriginTmp, shotDirTmp));
        if (zombieMode.isEnabled()) {
          zombieMode.emitNoise(player.position.x, player.position.y, player.position.z, 10, 4, true);
          const zRes = zombieMode.handlePlayerShot(shotOriginTmp, shotDirTmp, shotDist, meleeDmg);
          if (zRes.hit) {
            remotePlayers.sendLocalEvent('zombie_hit', {
              zombieIndex: zRes.zombieIndex,
              zombieDamage: meleeDmg,
            });
          }
        } else {
          const hitRes = police.handlePlayerShot(shotOriginTmp, shotDirTmp, shotDist, meleeDmg);
          if (hitRes.killed) {
            wanted.reportCrime(
              'kill_police',
              player.position,
              world.getZoneName(player.position.x, player.position.y, player.position.z)
            );
            showToast('🚨 PCPD-Beamter im Nahkampf ausgeschaltet!');
          } else if (hitRes.hit) {
            wanted.reportCrime(
              'assault_police',
              player.position,
              world.getZoneName(player.position.x, player.position.y, player.position.z)
            );
          }
        }
      }
    } else if (result === 'empty') {
      audio.playEmptyClick();
      showToast('Keine Munition! Nachschub im 24/7 Supermarkt oder Zimmer 301.');
    }
  };

  const inputController = new InputController(canvas, {
    isPaused: () => menus.isPaused(),
    isDriving: () => vehicles.isDriving() || vessels.isPiloting(),
    isSeated: () => player.isSeated(),
    isDevPanelOpen: () => menus.isDevPanelOpen(),
    isArcadePlaying: () =>
      (world.arcade?.controller.isPlaying() ?? false) ||
      (world.gym?.controller.isWorkingOut() ?? false) ||
      (world.fishing?.controller.isFishing() ?? false),
    onExitArcade: () => {
      if (world.arcade?.controller.isPlaying()) {
        world.arcade.controller.stopPlaying();
        player.avatar.setVisible(true);
      }
      if (world.gym?.controller.isWorkingOut()) {
        world.gym.controller.stopWorkout();
      }
      if (world.fishing?.controller.isFishing()) {
        world.fishing.controller.stopFishing();
      }
      audio.playUiClick();
    },
    getSafeSpaceMode: () => menus.getSafeSpaceMode(),
    onPointerLockChange: (locked) => {
      if (!locked && (suppressNextPointerUnlockPause || mpChat.isOpen())) {
        suppressNextPointerUnlockPause = false;
        return;
      }
      menus.handlePointerLockChange(locked);
    },
    onBeforeUnload: () => {
      if (menus.hasStarted()) persistCurrentPlayer(false);
    },
    onToggleDevPanel: () => menus.toggleDevPanel(),
    onCloseDevPanel: () => menus.closeDevPanel(false),
    onExitSafeSpace: () => menus.exitSafeSpaceMode(true),
    onWardrobeRotate: (deltaYaw) => {
      player.rotateShowcaseAvatar(deltaYaw);
      audio.playUiClick();
    },
    onTvStep: (delta) => menus.handleTvStep(delta),
    onMouseMove: (dx, dy) => player.onMouseMove(dx, dy),
    onFirePress: triggerWeaponFire,
    onAltFirePress: () => {
      if (!vr.isPresenting() && vrGrab.releaseDesktop(false)) {
        audio.playUiClick();
      }
    },
    onCycleWeapon: cycleOwnedWeapon,
    onCycleRadio: (delta) => cycleCarRadio(delta),
    onSelectWeaponSlot: (slotIndex) => {
      const targetWeapon = session.getWeaponForDigitSlot(slotIndex);
      if (targetWeapon) {
        player.avatar.setWeapon(targetWeapon);
        audio.playUiClick();
      }
    },
    onOpenChat: () => {
      if (!vr.isPresenting() && remotePlayers.getStatusSnapshot().status === 'connected') {
        mpChat.open();
      }
    },
    isChatOpen: () => mpChat.isOpen(),
  });

  const syncDesktopViewport = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio, 2);
    camera.fov = 64;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  };

  const applyVrRenderQualityMode = (vrActive: boolean): void => {
    const nextShadowType = vrActive ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    if (renderer.shadowMap.type !== nextShadowType) {
      renderer.shadowMap.type = nextShadowType;
      const visitedMaterials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            for (let i = 0; i < obj.material.length; i++) {
              const mat = obj.material[i];
              if (mat && !visitedMaterials.has(mat)) {
                visitedMaterials.add(mat);
                mat.needsUpdate = true;
              }
            }
          } else if (obj.material && !visitedMaterials.has(obj.material)) {
            visitedMaterials.add(obj.material);
            obj.material.needsUpdate = true;
          }
        }
      });
      world.setForceAllVisible?.(true);
      renderer.compile(scene, camera);
      world.setForceAllVisible?.(false);
    }
    const car = vehicles.getActiveVehicle();
    if (car) focusPos.set(car.x, car.y, car.z);
    else focusPos.copy(player.position);
    world.setVrMode?.(vrActive, focusPos);
  };

  // WebXR / Meta Quest 3 VR subsystem
  const vr = new VrSystem(renderer, scene, camera, minimapCanvas, {
    onSessionStart: () => {
      menus.onVrSessionStart();
      vrGrab.releaseAll();
      vr.setHandSkinColor(player.avatar.getAppearance().skinHex);
      vr.markMinimapDirty();
      world.georgianPiano?.setVrActive(true);
      applyVrRenderQualityMode(true);
      if (devTestMode) {
        showToast('🛠️ Dev-Modus: Alle Waffen im Holster + $50.000 bereit!');
      }
    },
    onSessionEnd: () => {
      vrGrab.releaseAll();
      vrCockpitRef?.reset();
      vrWeaponsRef?.reset();
      vrBazookaGrill.reset();
      vrConsumables.reset();
      vrElevatorButtons.reset();
      vrSafeDial.reset();
      vrPetInteraction.reset();
      vrSupermarketCheckout.reset();
      vrBinoculars.reset();
      vrSwim.reset();
      vrZeroGPushOff.reset();
      vrHaptics.reset();
      world.georgianPiano?.setVrActive(false);
      applyVrRenderQualityMode(false);
      syncDesktopViewport();
      menus.onVrSessionEnd();
      player.avatar.setVisible(
        (!vehicles.isDriving() && player.cameraMode === 'third') ||
        Boolean(vehicles.getActiveVehicle()?.isBicycle)
      );
    },
  });
  vrRef = vr;
  menus.attachVr(vr);
  vr.setHandSkinColor(player.avatar.getAppearance().skinHex);
  vr.bindButton(document.getElementById('vr-btn') as HTMLButtonElement | null);

  const vrSeatPose: VrSeatPose = {
    anchorX: 0,
    anchorZ: 0,
    anchorYaw: 0,
    liveHeadY: 1.5,
  };
  const vrLocalHeadPosTmp = new THREE.Vector3();
  let wasPilotingInVr = false;

  const captureVrSeatAnchor = (): void => {
    vrSeatPose.anchorYaw = vr.getLocalHeadPose(vrLocalHeadPosTmp);
    vrSeatPose.anchorX = vrLocalHeadPosTmp.x;
    vrSeatPose.anchorZ = vrLocalHeadPosTmp.z;
    vrSeatPose.liveHeadY = vrLocalHeadPosTmp.y;
  };

  const vrCockpitPosTmp = new THREE.Vector3();

  // Physical WebXR Cockpit Rig (bolted directly into the active vehicle/vessel interior)
  const vrCockpit = new VrCockpitSystem(scene, {
    onButtonPress: (button) => {
      audio.playUiClick();
      if (button === 'radio') {
        const station = carRadio.cycleStation(1, true);
        showToast(`📻 ${station.name} (${station.frequency}) — ${station.tagline}`);
      } else if (button === 'seat') {
        captureVrSeatAnchor();
        vehicles.setVrSeatYOffset(0);
        vessels.setVrSeatYOffset(0);
        showToast('🎯 VR-Sitzposition & Blickrichtung zentriert!');
      } else if (button === 'turbo') {
        if (!vehicles.triggerActiveKittTurboBoost(gameplayEvents.drivingCallbacks)) {
          showToast('🚀 K.I.T.T. Turbo-Boost lädt noch auf…');
        }
      } else if (button === 'kitt_ai') {
        const car = vehicles.getActiveVehicle();
        const cat = car && Math.abs(car.speed) > 22 ? 'wanted' : 'enter';
        kittAi.trigger(cat, menus.isPaused());
      } else if (button === 'time_circuits') {
        if (
          !vehicles.triggerActiveDeloreanTimeJump(
            world,
            gameplayEvents.drivingCallbacks.onTimeJump
          )
        ) {
          showToast('⚡ Zeitkreise aktiv — beschleunige auf 88 MPH für den Zeitsprung!');
        }
      } else if (button === 'siren') {
        const on = vehicles.toggleActiveSiren();
        showToast(on ? '🚨 PCPD-Sirene: AKTIV' : '🚨 PCPD-Sirene: AUS');
      } else if (button === 'horn') {
        const ship = vessels.getActiveVessel();
        if (ship) audio.playShipHorn(ship.kind);
      }
    },
  });
  vrCockpitRef = vrCockpit;

  // Physical WebXR Body Holsters, Two-Hand Aiming, Physical Reload & Hand-Velocity Melee
  const vrWeapons = new VrWeaponSystem(scene, vr.cameraRig, {
    onEquipWeapon: (weaponId, fromHolster) => {
      player.avatar.setWeapon(weaponId);
      if (fromHolster) {
        const label = weaponId === 'none' ? 'Waffe geholstert' : `${getWeaponById(weaponId).name} gezogen`;
        showToast(`🎯 ${label}`);
      }
    },
    onHolsterAudio: (draw) => audio.playHolsterSnap(draw),
    onMagAudio: (stage) => audio.playMagReload(stage),
    onPumpAudio: (forward) => audio.playShotgunPump(forward),
    onReloadComplete: (weaponId, loadedRounds) => {
      showToast(`🔄 ${getWeaponById(weaponId).name} nachgeladen (${loadedRounds} Schuss)`);
    },
    onMeleeHitNpc: (npc, dirX, dirZ, strength, isBat, isShove) => {
      if (ragdollSystem.applyMeleeImpulse(npc, dirX, dirZ, strength, isShove)) {
        audio.playMeleeHit(isBat, isShove, Math.min(1, strength / 6));
        if (world.getEra() === '1986') {
          wanted.reportCrime(
            'hit_pedestrian',
            player.position,
            world.getZoneName(player.position.x, player.position.y, player.position.z)
          );
        }
      }
    },
    onMeleeHitPolice: (hitPos, radius, damage, isBat, isShove) => {
      if (world.getEra() !== '1986') return false;
      if (zombieMode.isEnabled()) {
        const zRes = zombieMode.handlePlayerMeleeHit(hitPos, radius, damage);
        if (!zRes.hit) return false;
        audio.playMeleeHit(isBat, isShove, 0.95);
        zombieMode.emitNoise(hitPos.x, hitPos.y, hitPos.z, 12, 4, true);
        remotePlayers.sendLocalEvent('zombie_hit', {
          zombieIndex: zRes.zombieIndex,
          zombieDamage: damage,
        });
        return true;
      }
      const res = police.handlePlayerMeleeHit(hitPos, radius, damage);
      if (!res.hit) return false;
      audio.playMeleeHit(isBat, isShove, 0.95);
      const zone = world.getZoneName(player.position.x, player.position.y, player.position.z);
      if (res.killed) {
        wanted.reportCrime('kill_police', player.position, zone);
        showToast('🥊 PCPD-Beamter K.O. — Verstärkung unterwegs!');
      } else {
        wanted.reportCrime('assault_police', player.position, zone);
      }
      return true;
    },
    onMeleeHitProp: (isBat, isShove, intensity) => {
      audio.playMeleeHit(isBat, isShove, intensity);
    },
  });
  vrWeaponsRef = vrWeapons;
  let lastVrWeaponFrame: VrWeaponFrameResult | null = null;

  // Hands-On VR Systems: Bazooka Grill, Mouth Consumables, HEDERA Buttons, Villa Safe Dial, Binoculars, Swim
  const vrBazookaGrill = new VrBazookaGrillSystem(scene, {
    onAction: (res) => hookRouter.shopHooks.onBazookaAction?.(res),
    onGrillSizzle: (hand, flipBoost) => {
      audio.playGrillSizzle();
      vrHaptics.playGrillSizzle(hand, flipBoost);
    },
    onGrabIngredient: (hand) => {
      audio.playUiClick();
      vrHaptics.playPropGrab(hand);
    },
    onPlaceIngredient: (hand) => {
      vrHaptics.playButtonPress(hand);
    },
    onBellTap: (hand) => {
      vrHaptics.playButtonPress(hand);
    },
    onNotice: (msg) => showToast(msg),
  });

  const vrConsumables = new VrConsumablesSystem({
    onConsume: (prop, hand) => {
      const spec = prop.consumable;
      if (!spec) return;
      vrHaptics.playConsume(hand, spec.kind);
      if (spec.kind === 'food') audio.playFoodBite();
      else audio.playDrinkSip();
      session.health = Math.min(100, session.health + spec.healAmount);
      if (spec.effect === 'fire-burp') {
        fireBurp.trigger();
        audio.playFireBurp();
        showToast(`🔥 ${prop.label} gegessen (+${spec.healAmount} HP) — FEUER-RÜLPSER!`);
      } else if (spec.effect === 'chill') {
        showToast(`🌿 ${prop.label} genossen (+${spec.healAmount} HP · ♥ ${Math.round(session.health)})`);
      } else if (spec.effect === 'tipsy') {
        showToast(`🍸 ${prop.label} getrunken (+${spec.healAmount} HP · ♥ ${Math.round(session.health)})`);
      } else {
        showToast(`♥ ${prop.label} (+${spec.healAmount} HP · ♥ ${Math.round(session.health)})`);
      }
      persistCurrentPlayer(false);
    },
  });

  const vrElevatorButtons = new VrElevatorButtonSystem({
    hasHotelRoomKey: () => session.hasHotelRoomKey,
    onActivate: (btn, hand) => {
      vrHaptics.playButtonPress(hand);
      audio.playUiClick();
      player.teleport(btn.targetPosition.x, btn.targetPosition.y, btn.targetPosition.z, btn.targetYaw);
      audio.playElevatorChime();
      vrHaptics.playElevatorArrival();
      showToast(
        btn.id === 'hedera-lobby'
          ? '🛎️ Aufzug: 3. Stock — Safe Space 301 & Suiten'
          : '🛎️ Aufzug: Erdgeschoss — HEDERA Lobby'
      );
    },
    onRejected: (_btn, hand) => {
      vrHaptics.playButtonPress(hand, true);
      audio.playEmptyClick();
      showToast('🔒 Zimmerschlüssel nötig! Miete zuerst Zimmer 301 an der Hotel-Rezeption ($500).');
    },
  });

  const vrSafeDial = new VrSafeDialSystem({
    onDialGrab: (hand, combo, stage) => {
      vrHaptics.playPropGrab(hand);
      const targetStr = String(combo[stage]).padStart(2, '0');
      showToast(`🔐 Zahlenschloss: Ziel ${stage + 1}/3 → ${targetStr} (Code: 19-86-07)`);
    },
    onDialTick: (hand, isTarget) => {
      audio.playSafeDialClick(isTarget);
      vrHaptics.playSafeDialTick(hand, isTarget);
    },
    onStageLocked: (hand, stageIndex, digit, nextDigit) => {
      audio.playUiClick();
      vrHaptics.playSafeDialTick(hand, true);
      const dStr = String(digit).padStart(2, '0');
      showToast(
        nextDigit !== null
          ? `🔓 Zahl ${stageIndex + 1}/3 eingerastet (${dStr}) — weiter zu ${String(nextDigit).padStart(2, '0')}!`
          : `🔓 Alle 3 Zahlen eingerastet (${dStr}) — Wandtresor öffnet sich!`
      );
    },
    onUnlocked: () => {
      audio.playSafeUnlock();
      vrHaptics.playSafeUnlock();
    },
  });

  const vrPetInteraction = new VrPetInteractionSystem({
    onPetStroke: (hand, pet, intensity) => {
      if (pet.species === 'cat') {
        vrHaptics.playPetPurr(hand, intensity);
      } else {
        vrHaptics.playPetWag(hand, intensity);
      }
    },
    onPetAudio: (pet) => {
      if (pet.species === 'cat') {
        audio.playCatPurr();
      } else {
        audio.playDogHappy();
      }
    },
    onPetDelight: (pet) => {
      if (pet.species === 'cat') {
        showToast(`🐱 ${pet.name} schnurrt zufrieden und schmiegt sich an deine Hand!`);
      } else {
        showToast(`🐶 ${pet.name} wedelt begeistert mit dem Schwanz!`);
      }
    },
  });

  world.petShopInteractive?.bindFetchEvents({
    onDogBark: (happy) => {
      audio.playDogBark(happy);
    },
    onDogFetchReturn: (dogName) => {
      audio.playDogBark(true);
      if (vr.isPresenting()) {
        vrHaptics.playFetchReturn();
      }
      showToast(`🎾 ${dogName} hat dir den Tennisball zurückgebracht — braver Hund!`);
    },
  });

  const vrSupermarketCheckout = new VrSupermarketCheckoutSystem(scene, {
    onScanProduct: (hand, record, totalDue) => {
      audio.playScannerBeep();
      vrHaptics.playScannerBeep(hand);
      worldVoices.triggerCheckoutVoice('scan');
      showToast(`📟 Gescannt: ${record.prop.label} · Summe: $${totalDue} (Geldschein aus der Hüfte reichen)`);
    },
    onGrabCashBill: (hand, totalDue) => {
      audio.playCashRustle();
      vrHaptics.playPropGrab(hand);
      showToast(`💵 Geldschein gegriffen — reiche ihn über den Kassen-Tresen ($${totalDue})`);
    },
    onCashHandover: (hand, totalDue) => {
      const checkout = world.supermarketCheckout;
      if (!checkout || totalDue <= 0) return false;
      if (session.money < totalDue) {
        audio.playEmptyClick();
        vrHaptics.playButtonPress(hand, true);
        checkout.triggerScannerFlash(0xef4444);
        worldVoices.triggerCheckoutVoice('no_money');
        showToast(`❌ Nicht genug Bargeld! Benötigt: $${totalDue} (Vorhanden: $${session.money})`);
        return false;
      }
      session.money -= totalDue;
      const { paidTotal, itemCount } = checkout.completePayment();
      audio.playCashRegister();
      vrHaptics.playCashRegister();
      worldVoices.triggerCheckoutVoice('paid');
      persistCurrentPlayer(false);
      showToast(
        `💵 $${paidTotal} bar bezahlt (${itemCount} Artikel) — guten Appetit! Zum Mund führen zum Essen/Trinken.`
      );
      return true;
    },
  });

  const vrBinoculars = new VrBinocularsSystem(scene, {
    onZoomToggle: (active, hand) => {
      audio.playUiClick();
      vrHaptics.playButtonPress(hand);
      if (active) {
        showToast('🔭 Fernglas: 4× optischer Zoom aktiv');
      }
    },
  });

  const vrSwim = new VrSwimSystem({
    onStrokeHaptics: (hand, strength) => vrHaptics.playSwimStroke(hand, strength),
    onWaterStrokeAudio: (strength) => audio.playWaterStroke(strength),
  });

  const vrZeroGPushOff = new VrZeroGPushOff({
    onPushOff: (hand, ix, iy, iz, strength) => {
      player.applyZeroGPushOff(ix, iy, iz);
      audio.playEvaPushOff(strength);
      vrHaptics.playEvaPushOff(hand, strength);
    },
  });

  player.setZeroGCallbacks({
    onThrusterPulse: (strength) => {
      audio.playEvaThrusterPuff(strength);
      if (vr.isPresenting()) {
        vrHaptics.playEvaThrusterPulse(strength);
      }
    },
    onPushOff: (strength) => {
      audio.playEvaPushOff(strength);
      if (vr.isPresenting()) {
        vrHaptics.playEvaPushOff('both', strength);
      }
    },
  });

  const vrHeadWorldPosTmp = new THREE.Vector3();
  const vrHeadWorldQuatTmp = new THREE.Quaternion();
  let lastGrillLeftBusy = false;
  let lastGrillRightBusy = false;
  let lastSafeLeftBusy = false;
  let lastSafeRightBusy = false;
  let lastCheckoutLeftBusy = false;
  let lastCheckoutRightBusy = false;

  // Make the full player avatar visible inside Safe Space & Cliffside Villa mirrors during VR sessions!
  let avatarVisibleBeforeMirror = false;
  const onMirrorBefore = (): void => {
    if (vr.isPresenting() && !vehicles.isDriving()) {
      avatarVisibleBeforeMirror = player.avatar.root.visible;
      player.avatar.setVisible(true);
    }
  };
  const onMirrorAfter = (): void => {
    if (vr.isPresenting() && !vehicles.isDriving()) {
      player.avatar.setVisible(avatarVisibleBeforeMirror);
    }
  };
  world.safeSpace?.setMirrorRenderHooks(onMirrorBefore, onMirrorAfter);
  world.cliffVilla?.setMirrorRenderHooks(onMirrorBefore, onMirrorAfter);

  // Pre-compile all shaders and materials across both 1986 & Cretaceous eras to avoid first-jump hitching
  world.setBothErasVisibleForCompile?.(true);
  renderer.compile(scene, camera);
  world.setBothErasVisibleForCompile?.(false);

  const onWindowResize = (): void => {
    if (vr.isPresenting()) return;
    syncDesktopViewport();
  };
  window.addEventListener('resize', onWindowResize);

  // Position camera for nice initial vista behind the start overlay
  player.setFitnessStamina(session.fitnessStamina);
  world.gym?.controller.refreshFitnessBoard();
  world.fishing?.refreshScoreboard();
  const vrGym = new VrMuscleBeachSystem();
  const vrFishing = new VrFishingSystem();
  const input = inputController.state;
  player.update(0.016, input, world, camera);

  let lastFrameTimeMs: number | null = null;
  let wasPresentingVr = false;
  let elapsed = 0;
  let vrMinimapTimer = 0;
  let wasWristInView = false;
  let lastSyncedEra = world.getEra();
  const VR_MINIMAP_INTERVAL = 1 / 12;
  const vrLeftHandPosTmp = new THREE.Vector3();
  const vrRightHandPosTmp = new THREE.Vector3();
  const vrRightHandQuatTmp = new THREE.Quaternion();

  const animate = (timeMs: number, xrFrame?: XRFrame): void => {
    perfMonitor.beginFrame();
    const inVr = vr.isPresenting();
    let dt = 1 / 72;
    if (lastFrameTimeMs !== null && inVr === wasPresentingVr) {
      const rawDt = (timeMs - lastFrameTimeMs) * 0.001;
      dt = rawDt > 0 && rawDt < 0.25 ? Math.min(rawDt, 0.05) : 1 / 72;
    }
    lastFrameTimeMs = timeMs;
    wasPresentingVr = inVr;
    elapsed += dt;

    if (inVr) {
      vr.beginFrame(xrFrame);
    }
    const vrMenuOpen = menus.isVrMenuOpen(inVr);
    const isPilotingAtStart = vehicles.isDriving() || vessels.isPiloting();
    if (inVr && isPilotingAtStart) {
      if (!wasPilotingInVr) {
        captureVrSeatAnchor();
      } else {
        vrSeatPose.liveHeadY = vr.getHeadLocalY();
      }
      wasPilotingInVr = true;
    } else {
      wasPilotingInVr = false;
    }
    const activeCarAtStart = vehicles.getActiveVehicle();
    const activeShipAtStart = vessels.getActiveVessel();

    let cockpitVariant: VrCockpitVariant = 'none';
    if (inVr && !vrMenuOpen && isPilotingAtStart && !activeCarAtStart?.isBicycle) {
      if (activeShipAtStart) cockpitVariant = 'vessel';
      else if (activeCarAtStart?.isKitt) cockpitVariant = 'kitt';
      else if (activeCarAtStart?.isDelorean) cockpitVariant = 'delorean';
      else if (activeCarAtStart?.isPolice) cockpitVariant = 'police';
      else cockpitVariant = 'standard';
    }

    const equippedWeaponAtStart = player.avatar.getWeaponId();
    const hasRangedWeapon =
      equippedWeaponAtStart !== 'none' && !getWeaponById(equippedWeaponAtStart).isMelee;
    const vrDriveByActive =
      cockpitVariant !== 'none' && hasRangedWeapon && !vrCockpit.isRightHandGrabbingWheel();

    const vrInput = inVr
      ? vr.pollInput(
        input,
        isPilotingAtStart,
        vrMenuOpen,
        vrDriveByActive,
        vrCockpit.isRightHandGrabbingWheel()
      )
      : null;
    let vrCockpitLeftHandOnWheel = false;
    let vrCockpitRightHandOnWheel = false;
    if (vrInput) {
      if (vrMenuOpen) {
        if (vrInput.menuClosePressed) {
          menus.closeVrMenu();
        } else if (vr.getRightAimRay(vrAimOriginTmp, vrAimDirTmp)) {
          menus.vrMenu.updatePointer(vrAimOriginTmp, vrAimDirTmp, vrInput.menuSelectPressed);
        }
        inputController.isFireHeld = false;
        vrCockpit.reset();
        vrWeapons.reset();
        lastVrWeaponFrame = null;
      } else {
        if (vrInput.snapTurnDelta !== 0) {
          player.yaw += vrInput.snapTurnDelta;
          vr.cameraRig.rotation.y = player.yaw;
          player.notifySnapTurn(vrInput.snapTurnDelta);
        }
        if (vrInput.locomotionModeToggled) {
          audio.playUiClick();
          if (isPilotingAtStart) {
            captureVrSeatAnchor();
            vehicles.setVrSeatYOffset(0);
            vessels.setVrSeatYOffset(0);
            showToast('🎯 VR-Sitz & Lenkrad zentriert ([L3])');
          } else {
            showToast(
              vr.getLocomotionMode() === 'controller'
                ? '🧭 VR-Laufrichtung: Linke Hand — frei umsehen beim Gehen ([L3] Wechsel)'
                : '🧭 VR-Laufrichtung: Blickrichtung / Kopf ([L3] Wechsel)'
            );
          }
        }
        if (vrInput.qualityModeCycled) {
          audio.playUiClick();
          showToast(`🎛️ VR-Grafik: ${vr.getQualitySummaryLabel()} ([R3] Wechsel)`);
        }
        if (vrInput.cycleWeaponPressed && !activeCarAtStart?.isBicycle) {
          cycleOwnedWeapon(1);
        }

        if (cockpitVariant !== 'none') {
          const cockpitTx = activeShipAtStart
            ? vessels.getActiveVrCockpitTransform(vrCockpitPosTmp)
            : vehicles.getActiveVrCockpitTransform(vrCockpitPosTmp);
          if (cockpitTx) {
            vr.getHandTipWorldPosition('left', vrLeftHandPosTmp);
            vr.getHandTipWorldPosition('right', vrRightHandPosTmp);
            const steerNorm = activeShipAtStart
              ? THREE.MathUtils.clamp(vessels.getActiveRudderAngle(), -1, 1)
              : activeCarAtStart
                ? THREE.MathUtils.clamp(activeCarAtStart.steerAngle / 0.52, -1, 1)
                : 0;
            const cockpitRes = vrCockpit.update({
              dt,
              elapsed,
              variant: cockpitVariant,
              speedKmh: activeShipAtStart ? vessels.getSpeedKmh() : vehicles.getSpeedKmh(),
              health: activeCarAtStart ? activeCarAtStart.health : 100,
              vehicleSteerNorm: steerNorm,
              musicEnabled: audio.isMusicEnabled(),
              sirenOn: Boolean(activeCarAtStart?.sirenOn),
              kittSpeaking: kittAi.update(0) !== null,
              kittBoostReady: vehicles.isKittTurboBoostReady(),
              deloreanTimeJumpReady: vehicles.isTimeJumpReady(),
              deloreanEra: world.getEra(),
              leftGripSpace: vr.getLeftGripSpace(),
              rightGripSpace: vr.getRightGripSpace(),
              leftGripDown: vrInput.leftGripDown,
              rightGripDown: vrInput.rightGripDown,
              leftTipWorld: vrLeftHandPosTmp,
              rightTipWorld: vrRightHandPosTmp,
              cockpitWorldPos: vrCockpitPosTmp,
              vehicleYaw: cockpitTx.yaw,
              vehiclePitch: cockpitTx.pitch,
              pulseHaptics: (hand, intensity, ms) => vr.pulseHaptics(hand, intensity, ms),
            });
            vrCockpitLeftHandOnWheel = cockpitRes.leftHandOnWheel;
            vrCockpitRightHandOnWheel = cockpitRes.rightHandOnWheel;
            if (cockpitRes.steerAnalog !== undefined) {
              input.steerAnalog = cockpitRes.steerAnalog;
            }
          }
        } else {
          vrCockpit.reset();
        }

        let pointingAtPiano = false;
        let nearPiano = false;
        if (
          world.getEra() === '1986' &&
          world.georgianPiano &&
          !vehicles.isDriving() &&
          !vessels.isPiloting()
        ) {
          vr.getHandTipWorldPosition('left', vrLeftHandPosTmp);
          vr.getHandTipWorldPosition('right', vrRightHandPosTmp);
          const hasAim = vr.getRightAimRay(vrAimOriginTmp, vrAimDirTmp);
          const pianoVr = world.georgianPiano.updateVr(
            vrLeftHandPosTmp,
            vrRightHandPosTmp,
            hasAim ? vrAimOriginTmp : null,
            hasAim ? vrAimDirTmp : null,
            vrInput.fireJustPressed,
            (hand, intensity, ms) => vr.pulseHaptics(hand, intensity, ms)
          );
          nearPiano = pianoVr.nearPiano;
          pointingAtPiano = pianoVr.pointingAtPiano;
        }
        vr.setAimRayVisible(nearPiano);
        const localHeadYaw = vr.getLocalHeadPose(vrLocalHeadPosTmp);
        lastVrWeaponFrame = vrWeapons.update({
          dt,
          elapsed,
          active: !vrMenuOpen && !tentWake.isActive(),
          allowHolsterAndMelee: !isPilotingAtStart && !player.isSeated(),
          allowTwoHandAndReload: !isPilotingAtStart || (vrDriveByActive && !vrCockpitRightHandOnWheel),
          equippedWeapon: player.avatar.getWeaponId(),
          ownedWeapons: session.ownedWeapons,
          ammo: session.ammo,
          cameraRig: vr.cameraRig,
          localHeadPos: vrLocalHeadPosTmp,
          localHeadYaw,
          leftGripSpace: vr.getLeftGripSpace(),
          rightGripSpace: vr.getRightGripSpace(),
          rightRaySpace: vr.getRightRaySpace(),
          leftGripDown: vrInput.leftGripDown,
          rightGripDown: vrInput.rightGripDown,
          leftHoldingProp: vrGrab.isLeftHandHolding(),
          rightHoldingProp: vrGrab.isRightHandHolding(),
          world,
          pulseHaptics: (hand, intensity, ms) => vr.pulseHaptics(hand, intensity, ms),
        });
        if (vrInput.fireJustPressed && !pointingAtPiano) triggerWeaponFire();
        inputController.isFireHeld = !pointingAtPiano && vrInput.fireHeld;
      }
    } else {
      vrCockpit.reset();
      vrWeapons.reset();
      lastVrWeaponFrame = null;
    }

    if (input.toggleMusicPressed) {
      const enabled = audio.toggleMusic();
      if (!enabled) {
        carRadio.stopTalkSpeech();
      }
      input.toggleMusicPressed = false;
    }
    if (input.cycleRadioPressed) {
      cycleCarRadio(1);
      input.cycleRadioPressed = false;
    }

    const paused = menus.isPaused();

    if (!paused) {
      session.playTimeSec += dt;
      if (pendingFreshTentWake && world.getEra() === '1986' && world.playerTent) {
        pendingFreshTentWake = false;
        tentWake.start(false, false);
      }

      spaceRide.updateRemoteClimber(dt);

      if (spaceRide.isRiding()) {
        if (input.toggleCameraPressed) {
          player.toggleCameraMode();
        }
        if (input.interactPressed) {
          spaceRide.skipToDestination();
          input.interactPressed = false;
        } else {
          spaceRide.update(
            dt,
            input,
            camera,
            inVr,
            inVr ? vr.cameraRig : undefined,
            inVr ? vr.getLocomotionYaw() : undefined,
            vrInput?.moveAxisX ?? 0,
            vrInput?.moveAxisY ?? 0
          );
        }
        focusPos.copy(player.position);
        camera.getWorldDirection(burpDirTmp);
        world.update(elapsed, dt, focusPos, burpDirTmp);
      } else if (tentWake.isActive()) {
        tentWake.update(
          dt,
          input,
          camera,
          inVr,
          vr,
          vrInput?.leftGripDown ?? false,
          vrInput?.rightGripDown ?? false
        );
        focusPos.copy(player.position);
        vehicles.update(dt, elapsed, input, world, camera, {
          playerPos: player.position,
          onFluxReady: gameplayEvents.drivingCallbacks.onFluxReady,
        });
        vessels.update(dt, elapsed, input, camera);
      } else {
        if (input.toggleCameraPressed && !vehicles.isDriving() && !vessels.isPiloting()) {
          player.toggleCameraMode();
        }

        if (player.isSeated() && (input.interactPressed || input.jump)) {
          player.standUp();
          audio.playUiClick();
          input.interactPressed = false;
          input.jump = false;
        }

        const payNSprayInteract = input.interactPressed && vehicles.isDriving();
        if (input.interactPressed) {
          const consumedByZombie =
            !vehicles.isDriving() &&
            !vessels.isPiloting() &&
            zombieMode.tryInteract(
              player.position.x,
              player.position.y,
              player.position.z,
              remotePlayers.getStatusSnapshot().remoteCount > 0
            );
          if (!consumedByZombie) {
            interactions.executePrimaryInteraction(paused, inVr);
          }
        }
        interactions.update(dt, paused);

        // Auto-sync Zero-G EVA locomotion when crossing the Space Station outer airlock hatch
        player.setZeroGravity(Boolean(world.isPlayerInZeroG?.(player.position)));

        if (world.getEra() === '1986') {
          if (payNSpray) {
            payNSpray.update(dt, world, payNSprayInteract);
          }
          carExport.update(dt);
        }

        // Sync remote multiplayer vehicles, vessels & host AI traffic mode BEFORE update()
        vehicles.setRemoteTrafficMode(remotePlayers.isRemoteTrafficGuest());
        vehicles.syncRemoteVehicles(remotePlayers.getRemoteVehicles());
        vessels.syncRemoteVessels(remotePlayers.getRemoteVessels());

        if (vessels.isPiloting()) {
          if (inVr && !wasPilotingInVr) {
            captureVrSeatAnchor();
            wasPilotingInVr = true;
          }
          vessels.update(
            dt,
            elapsed,
            input,
            camera,
            { onHorn: (kind) => audio.playShipHorn(kind) },
            inVr ? vr.cameraRig : undefined,
            inVr ? vrSeatPose : undefined
          );
          if (inVr && cockpitVariant !== 'none') {
            const tx = vessels.getActiveVrCockpitTransform(vrCockpitPosTmp);
            if (tx) vrCockpit.syncWorldTransform(vrCockpitPosTmp, tx.yaw, tx.pitch);
          }
          vehicles.update(dt, elapsed, input, world, camera, {
            onFluxReady: gameplayEvents.drivingCallbacks.onFluxReady,
          });
          const activeShip = vessels.getActiveVessel();
          if (activeShip) {
            focusPos.copy(activeShip.root.position);
          } else {
            focusPos.copy(player.position);
          }
          if (vrDriveByActive && inputController.isFireHeld && weaponCombat.canFire()) {
            triggerWeaponFire();
          }
        } else if (vehicles.isDriving()) {
          if (inVr && !wasPilotingInVr) {
            captureVrSeatAnchor();
            wasPilotingInVr = true;
          }
          vehicles.update(
            dt,
            elapsed,
            input,
            world,
            camera,
            gameplayEvents.drivingCallbacks,
            inVr ? vr.cameraRig : undefined,
            inVr ? vrSeatPose : undefined
          );
          if (inVr && cockpitVariant !== 'none') {
            const tx = vehicles.getActiveVrCockpitTransform(vrCockpitPosTmp);
            if (tx) vrCockpit.syncWorldTransform(vrCockpitPosTmp, tx.yaw, tx.pitch);
          }
          vessels.setEra(world.getEra());
          vessels.update(dt, elapsed, input, camera);
          const car = vehicles.getActiveVehicle();
          if (car) {
            focusPos.set(car.x, car.y, car.z);
            if (car.isBicycle) {
              player.avatar.setVisible(!inVr);
              if (!inVr) {
                player.avatar.root.position.set(car.x, car.y, car.z);
                player.avatar.root.rotation.order = 'YXZ';
                player.avatar.root.rotation.y = car.yaw;
                player.avatar.root.rotation.x = car.car.root.rotation.x;
                player.avatar.root.rotation.z = car.car.root.rotation.z;
                player.avatar.updateCycling(
                  dt,
                  car.crankAngle,
                  car.steerAngle,
                  car.speed,
                  car.airborne,
                  input.sprint
                );
              }
            }
          } else {
            focusPos.copy(player.position);
          }
          if (vrDriveByActive && inputController.isFireHeld && weaponCombat.canFire()) {
            triggerWeaponFire();
          }
        } else if (vehicles.isPassenger()) {
          if (inVr && !wasPilotingInVr) {
            captureVrSeatAnchor();
            wasPilotingInVr = true;
          }
          vehicles.update(
            dt,
            elapsed,
            input,
            world,
            camera,
            { onFluxReady: gameplayEvents.drivingCallbacks.onFluxReady },
            inVr ? vr.cameraRig : undefined,
            inVr ? vrSeatPose : undefined
          );
          vessels.setEra(world.getEra());
          vessels.update(dt, elapsed, input, camera);
          const pCar = vehicles.getPassengerVehicle();
          if (pCar) {
            focusPos.set(pCar.x, pCar.y, pCar.z);
            const driverRadio = vehicles.getRemoteRadioIndex(pCar.id);
            if (driverRadio !== null) {
              carRadio.setStationIndex(driverRadio);
            }
          } else {
            focusPos.copy(player.position);
          }
          if (inputController.isFireHeld && weaponCombat.canFire()) {
            triggerWeaponFire();
          }
        } else {
          activeVehicleObstacles.length = 0;
          const obsIdx = vehicles.appendPlayerObstacles(
            activeVehicleObstacles,
            vehicleObstaclePool,
            0
          );
          police.appendPlayerObstacles(activeVehicleObstacles, vehicleObstaclePool, obsIdx);

          const arcadeCtrl = world.arcade?.controller ?? null;
          if (arcadeCtrl?.isPlaying()) {
            const arcLeft = inVr ? (vrInput?.moveAxisX ?? 0) < -0.25 : input.left;
            const arcRight = inVr ? (vrInput?.moveAxisX ?? 0) > 0.25 : input.right;
            const arcUp = inVr ? (vrInput?.moveAxisY ?? 0) < -0.25 : input.forward;
            const arcDown = inVr ? (vrInput?.moveAxisY ?? 0) > 0.25 : input.backward;
            const arcAction = inVr
              ? Boolean(vrInput?.fireHeld || vrInput?.menuSelectPressed)
              : input.jump;
            arcadeCtrl.updateActiveInput(
              dt,
              arcLeft,
              arcRight,
              arcUp,
              arcDown,
              arcAction,
              player.position
            );
            if (!inVr) {
              const camTarget = arcadeCtrl.getActiveCameraTarget();
              if (camTarget) {
                player.avatar.setVisible(false);
                camera.position.lerp(camTarget.cameraPos, Math.min(1, dt * 10));
                camera.lookAt(camTarget.cameraLookAt);
              }
            }
            if (inVr && vrInput?.menuClosePressed) {
              arcadeCtrl.stopPlaying();
              audio.playUiClick();
            }
          } else if (inVr) {
            if (!vrMenuOpen) {
              const swimRes = vrSwim.update(
                dt,
                player.isSwimming(),
                vr.cameraRig,
                vr.getHeadWorldYaw(),
                vr.getLeftGripSpace(),
                vr.getRightGripSpace()
              );
              vrZeroGPushOff.update(
                dt,
                player.isZeroGravity(),
                world,
                vr.cameraRig,
                vr.getLeftGripSpace(),
                vr.getRightGripSpace()
              );
              player.updateVr(
                dt,
                input,
                world,
                vr.cameraRig,
                vr.getLocomotionYaw(),
                vr.getHeadWorldYaw(),
                vrInput?.moveAxisX ?? 0,
                vrInput?.moveAxisY ?? 0,
                activeVehicleObstacles,
                swimRes.velX,
                swimRes.velZ
              );
            }
          } else {
            if (!player.avatar.root.visible && player.cameraMode === 'third') {
              player.avatar.setVisible(true);
            }
            player.avatar.setCarrying(vrGrab.isDesktopHolding());
            const prevJump = input.jump;
            const prevFwd = input.forward;
            const prevBack = input.backward;
            const prevLeft = input.left;
            const prevRight = input.right;
            const isFishingNow = world.fishing?.controller.isFishing() ?? false;
            if (world.nightclub?.isDancing() || world.gym?.controller.isWorkingOut() || isFishingNow) {
              input.jump = false;
            }
            if (isFishingNow) {
              input.forward = false;
              input.backward = false;
              input.left = false;
              input.right = false;
            }
            player.update(dt, input, world, camera, activeVehicleObstacles);
            input.jump = prevJump;
            input.forward = prevFwd;
            input.backward = prevBack;
            input.left = prevLeft;
            input.right = prevRight;
          }
          if (!player.isSeated()) {
            const bumpedBy = remotePlayers.resolveLocalPlayerCollisions(dt, world.getEra(), player.body);
            if (bumpedBy) {
              player.avatar.triggerKnockback();
              remotePlayers.sendLocalEvent('knockback');
              audio.playWeaponFire('bat');
              showToast(`💥 ${bumpedBy} hat dich angestubst!`);
            }
          }
          if (world.getEra() === '1986' && world.gym) {
            world.gym.update(elapsed, dt, player.position, input.jump);
            if (inVr) {
              vr.getHandTipWorldPosition('left', vrLeftHandPosTmp);
              vr.getHandTipWorldPosition('right', vrRightHandPosTmp);
              vrGym.update(dt, player.position, vrLeftHandPosTmp, vrRightHandPosTmp, world.gym, {
                onPunchHaptic: (hand, strength) => vr.pulseHaptics(hand, strength, 45),
                onRepHaptic: (strength) => {
                  vr.pulseHaptics('left', strength, 36);
                  vr.pulseHaptics('right', strength, 36);
                },
              });
            }
          }
          if (world.fishing) {
            if (world.getEra() !== '1986' && world.fishing.controller.isFishing()) {
              world.fishing.controller.stopFishing();
            } else if (world.getEra() === '1986') {
              let fishingAction = input.jump || inputController.isFireHeld;
              if (inVr && world.fishing.controller.isFishing()) {
                const rightGrip = vr.getRightGripSpace();
                rightGrip.getWorldPosition(vrRightHandPosTmp);
                rightGrip.getWorldQuaternion(vrRightHandQuatTmp);
                const vrAction = vrFishing.update(dt, world.fishing, {
                  rightHandWorldPos: vrRightHandPosTmp,
                  rightHandWorldQuat: vrRightHandQuatTmp,
                  rightTriggerDown: inputController.isFireHeld,
                });
                fishingAction = fishingAction || vrAction;
              }
              world.fishing.update(elapsed, dt, fishingAction);
            }
          }
          if (
            inputController.isFireHeld &&
            player.avatar.getWeaponId() !== 'none' &&
            weaponCombat.canFire()
          ) {
            triggerWeaponFire();
          }
          if (world.getEra() !== 'backrooms') {
            vehicles.update(dt, elapsed, input, world, camera, {
              playerPos: player.position,
              onFluxReady: gameplayEvents.drivingCallbacks.onFluxReady,
            });
            vessels.update(dt, elapsed, input, camera);
          }
          focusPos.copy(player.position);
        }
      }

      if (!inVr) {
        const onFootDesktop = !vehicles.isDriving() && !vessels.isPiloting() && !player.isSeated();
        if (vrGrab.isDesktopHolding() && player.avatar.getWeaponId() !== 'none') {
          vrGrab.releaseDesktop(false);
        }
        vrGrab.updateDesktop(
          dt,
          elapsed,
          world,
          camera,
          player.position,
          player.avatar.root.rotation.y,
          player.cameraMode,
          onFootDesktop
        );
        player.avatar.setCarrying(vrGrab.isDesktopHolding());
      }
    } else {
      const activeShip = vessels.getActiveVessel();
      const car = vehicles.getActiveVehicle();
      if (activeShip) focusPos.copy(activeShip.root.position);
      else if (car) focusPos.set(car.x, car.y, car.z);
      else focusPos.copy(player.position);
      menus.updatePausedShowcaseCamera(dt, camera);
    }

    weaponCombat.update(dt);
    if (fireBurp.isActive()) {
      if (player.cameraMode === 'first' && !vehicles.isDriving()) {
        camera.getWorldPosition(burpOriginTmp);
        camera.getWorldDirection(burpDirTmp);
        burpOriginTmp.addScaledVector(burpDirTmp, 0.32);
        burpOriginTmp.y -= 0.16;
      } else {
        player.avatar.getMouthWorldPosition(burpOriginTmp, burpDirTmp);
      }
      fireBurp.update(dt, burpOriginTmp, burpDirTmp);
    }

    inputController.clearOneShotFlags();
    const delorean = vehicles.getDelorean();
    world.setPredatorTargetContext?.(
      vehicles.isDriving(),
      delorean?.x ?? 0,
      delorean?.z ?? 0
    );
    camera.getWorldDirection(burpDirTmp);
    world.update(elapsed, dt, focusPos, burpDirTmp);
    player.setDrunkness(world.nightclub?.getDrunkness() ?? 0);
    if (world.nightclub) {
      world.nightclub.setDanceSpaceInput(!paused && input.jump);
      const dance = world.nightclub.getDanceState();
      player.avatar.setDancing(dance.active, dance.beatPhase, dance.hype);
    }
    const syncedEra = world.getEra();
    if (syncedEra !== lastSyncedEra) {
      lastSyncedEra = syncedEra;
      vehicles.setEra(syncedEra);
      vessels.setEra(syncedEra);
      if (syncedEra === 'backrooms') {
        wanted.reset();
        police.reset();
        vrGrab.releaseAll();
      } else if (syncedEra === 'cretaceous') {
        carRadio.recordDeed({ kind: 'time_jump' });
      }
    }

    if (!paused) {
      activeMovingHitboxes.length = 0;
      vehicles.appendMovingHitboxes(activeMovingHitboxes, movingHitboxPool, 0);
      ragdollSystem.update(dt, world, activeMovingHitboxes);
      if (vrGrab.applyVehicleImpacts(world, activeMovingHitboxes) > 0) {
        audio.playUiClick();
      }
      if (zombieMode.isEnabled()) {
        if (wanted.isWanted()) wanted.reset();
        const mpSnap = remotePlayers.getStatusSnapshot();
        const hasPeers = mpSnap.remoteCount > 0;
        const isHostOrOffline = mpSnap.status !== 'connected' || mpSnap.isHost;
        zombieMoveNoiseTimer -= dt;
        if (zombieMoveNoiseTimer <= 0) {
          zombieMoveNoiseTimer = 0.45;
          const curCar = vehicles.getActiveVehicle();
          if (curCar && !curCar.isBicycle) {
            const speedAbs = Math.abs(curCar.speed);
            const carNoise = curCar.sirenOn ? 70 : speedAbs > 3 ? 22 + Math.min(34, speedAbs * 1.4) : 0;
            if (carNoise > 0) {
              zombieMode.emitNoise(curCar.x, curCar.y, curCar.z, carNoise, curCar.sirenOn ? 8 : 5, true);
            }
          } else if (!vehicles.isDriving() && !vessels.isPiloting()) {
            const walkSpeed = Math.hypot(player.body.vx, player.body.vz);
            if (walkSpeed > 4.2) {
              zombieMode.emitNoise(player.position.x, player.position.y, player.position.z, 18, 4, true);
            } else if (walkSpeed > 1.0) {
              zombieMode.emitNoise(player.position.x, player.position.y, player.position.z, 6, 2, true);
            }
          }
        }
        zombieMode.update(
          elapsed,
          dt,
          world,
          focusPos,
          vehicles.isDriving() || vessels.isPiloting(),
          world.getAtmosphereSnapshot?.().isNight ?? false,
          isHostOrOffline,
          hasPeers
        );
        zombieMode.handleVehicleCollisions(activeMovingHitboxes);
      }
    }

    const activeCar = vehicles.getActiveVehicle();
    const activeVessel = vessels.getActiveVessel();
    const isPilotingAny = vehicles.isDriving() || vessels.isPiloting();
    const activeSpeedKmh = vessels.isPiloting() ? vessels.getSpeedKmh() : vehicles.getSpeedKmh();
    const currentEra = world.getEra();
    const zoneName = world.getZoneName(focusPos.x, focusPos.y, focusPos.z);
    gameplayEvents.updatePoliceAndWanted(dt, elapsed, paused, focusPos, zoneName);

    const engineLoad = vessels.isPiloting() ? vessels.getEngineLoad() : vehicles.getEngineLoad();
    const clubAudioHint = world.nightclub?.getAudioHint(focusPos);
    const inClubInterior = Boolean(clubAudioHint && clubAudioHint.zone !== 'outside');
    const atmoSnapshot = world.getAtmosphereSnapshot?.();
    audio.update(
      focusPos.x,
      engineLoad,
      paused && !menus.isSafeSpaceOpen(),
      gameplayEvents.computeSirenAudioParams(focusPos),
      focusPos.z,
      currentEra,
      clubAudioHint
    );
    audio.updateRainAudio(
      atmoSnapshot?.rainIntensity ?? 0,
      isPilotingAny && !activeCar?.isBicycle,
      paused || currentEra !== '1986' || inClubInterior
    );

    // Sync Web Audio HRTF 3D AudioListener & spatial sources (sirens, K.I.T.T. dash, Club Eclipse, ocean, engine)
    if (inVr) {
      vr.getHeadWorldPosition(listenerPosTmp);
      vr.getHeadWorldQuaternion(listenerQuatTmp);
    } else {
      camera.getWorldPosition(listenerPosTmp);
      camera.getWorldQuaternion(listenerQuatTmp);
    }
    listenerFwdTmp.set(0, 0, -1).applyQuaternion(listenerQuatTmp);
    listenerUpTmp.set(0, 1, 0).applyQuaternion(listenerQuatTmp);

    spatialAudioScratch.playerX = focusPos.x;
    spatialAudioScratch.playerY = focusPos.y;
    spatialAudioScratch.playerZ = focusPos.z;
    spatialAudioScratch.sirenSource = gameplayEvents.getNearestSirenWorldPos(focusPos, sirenSourceTmp)
      ? sirenSourceTmp
      : null;
    if (activeCar?.isKitt) {
      const fwdX = Math.sin(activeCar.yaw);
      const fwdZ = Math.cos(activeCar.yaw);
      const leftX = Math.cos(activeCar.yaw);
      const leftZ = -Math.sin(activeCar.yaw);
      kittDashPosTmp.set(
        activeCar.x + fwdX * 0.72 + leftX * 0.06,
        activeCar.y + 0.86,
        activeCar.z + fwdZ * 0.72 + leftZ * 0.06
      );
      spatialAudioScratch.kittDashPos = kittDashPosTmp;
    } else {
      spatialAudioScratch.kittDashPos = null;
    }
    if (activeCar && !activeCar.isBicycle) {
      const fwdX = Math.sin(activeCar.yaw);
      const fwdZ = Math.cos(activeCar.yaw);
      const bayOffset = activeCar.isDelorean ? -1.35 : 1.45;
      engineSourceTmp.set(
        activeCar.x + fwdX * bayOffset,
        activeCar.y + 0.65,
        activeCar.z + fwdZ * bayOffset
      );
      spatialAudioScratch.engineSource = engineSourceTmp;
    } else if (activeVessel) {
      const yaw = activeVessel.root.rotation.y;
      engineSourceTmp.set(
        activeVessel.root.position.x - Math.sin(yaw) * 2.0,
        activeVessel.root.position.y + 0.5,
        activeVessel.root.position.z - Math.cos(yaw) * 2.0
      );
      spatialAudioScratch.engineSource = engineSourceTmp;
    } else {
      spatialAudioScratch.engineSource = null;
    }
    spatialAudioScratch.clubAudio = clubAudioHint;
    audio.updateSpatial(spatialAudioScratch);

    if (inVr) {
      vrHaptics.update(dt, !paused);
      engineHapticsScratch.active = !paused && !vrMenuOpen && isPilotingAny;
      engineHapticsScratch.speedKmh = activeSpeedKmh;
      engineHapticsScratch.isElectric = Boolean(activeCar?.isElectric);
      engineHapticsScratch.isBicycle = Boolean(activeCar?.isBicycle);
      engineHapticsScratch.isVessel = Boolean(activeVessel);
      engineHapticsScratch.throttle = engineLoad.throttle;
      engineHapticsScratch.leftOnWheel = vrCockpitLeftHandOnWheel;
      engineHapticsScratch.rightOnWheel = vrCockpitRightHandOnWheel;
      vrHaptics.updateVehicleEngine(dt, engineHapticsScratch);
    }

    const currentWantedLevel = wanted.getLevel();
    if (currentWantedLevel > lastRadioWantedLevel) {
      carRadio.recordDeed({
        kind: 'wanted_level',
        level: currentWantedLevel,
        zoneName,
      });
    }
    lastRadioWantedLevel = currentWantedLevel;

    const inRadioVehicle =
      ((vehicles.isDriving() || vehicles.isPassenger()) && !activeCar?.isBicycle) ||
      vessels.isPiloting();
    const kittSubtitle = paused ? null : kittAi.update(dt);
    carRadioCtxScratch.paused = paused;
    carRadioCtxScratch.in1986Era = currentEra === '1986';
    carRadioCtxScratch.inRadioVehicle = inRadioVehicle;
    carRadioCtxScratch.inClub = inClubInterior;
    carRadioCtxScratch.inSafeSpaceTv = menus.isSafeSpaceOpen();
    carRadioCtxScratch.kittSpeaking = kittSubtitle !== null;
    carRadioCtxScratch.wantedLevel = currentWantedLevel;
    carRadioCtxScratch.zoneName = zoneName;
    carRadioCtxScratch.isNight = atmoSnapshot?.isNight ?? false;
    carRadioCtxScratch.isStorm = (atmoSnapshot?.stormIntensity ?? 0) > 0.35;
    const carRadioSubtitle = carRadio.update(dt, carRadioCtxScratch);

    worldVoiceCtxScratch.paused = paused;
    worldVoiceCtxScratch.in1986Era = currentEra === '1986';
    worldVoiceCtxScratch.inVehicle = inRadioVehicle;
    worldVoiceCtxScratch.musicEnabled =
      audio.isMusicEnabled() && !(inRadioVehicle && carRadio.isTalkRadioActive());
    worldVoiceCtxScratch.inClub = inClubInterior;
    worldVoiceCtxScratch.inSafeSpaceTv = menus.isSafeSpaceOpen();
    worldVoiceCtxScratch.wantedActive = wanted.isWanted();
    worldVoiceCtxScratch.kittSpeaking = kittSubtitle !== null || carRadioSubtitle !== null;
    const worldVoiceSubtitle = worldVoices.update(dt, worldVoiceCtxScratch);
    const activeVoiceSubtitle = kittSubtitle ?? carRadioSubtitle ?? worldVoiceSubtitle;
    const zombiePrompt =
      !paused && !isPilotingAny
        ? zombieMode.getNearbyInteractPrompt(player.position.x, player.position.y, player.position.z)
        : null;
    const promptText = spaceRide.isRiding()
      ? '[F] Weltraum-Lift-Fahrt überspringen'
      : tentWake.isActive()
        ? tentWake.getPromptText(inVr)
        : (zombiePrompt ?? interactions.getPromptText(paused, inVr));
    const equippedWeaponId = player.avatar.getWeaponId();
    const equippedWeaponDef = equippedWeaponId === 'none' ? null : getWeaponById(equippedWeaponId);
    const weaponAmmo =
      equippedWeaponDef && !equippedWeaponDef.isMelee
        ? (session.ammo[equippedWeaponId] ?? 0)
        : null;

    // Update Multiplayer Prototype (20 Hz state broadcast + smooth remote avatar interpolation)
    localNetStateScratch.name = session.getActiveProfile().name;
    localNetStateScratch.x = focusPos.x;
    localNetStateScratch.y = focusPos.y;
    localNetStateScratch.z = focusPos.z;
    localNetStateScratch.yaw = inVr ? vr.getHeadWorldYaw() + Math.PI : player.avatar.root.rotation.y;
    localNetStateScratch.aimPitch = player.avatar.getAimPitch();
    localNetStateScratch.aimYawOffset = player.avatar.getAimYawOffset();
    localNetStateScratch.speed = isPilotingAny ? 0 : Math.hypot(player.body.vx, player.body.vz);
    localNetStateScratch.grounded = player.body.grounded;
    localNetStateScratch.seated = player.isSeated();
    localNetStateScratch.swimming = player.isSwimming();
    localNetStateScratch.dancing = Boolean(world.nightclub?.isDancing());
    localNetStateScratch.inVehicle = isPilotingAny || vehicles.isPassenger();
    if (world.nightclub) {
      const clubStyleNow = world.nightclub.getStyleIndex();
      if (clubStyleNow !== lastSyncedClubStyleIdx) {
        lastSyncedClubStyleIdx = clubStyleNow;
        remotePlayers.sendLocalEvent('club_dj', { djStyleIndex: clubStyleNow });
      }
    }
    if (activeCar) {
      localNetVehicleScratch.id = activeCar.id;
      localNetVehicleScratch.x = activeCar.x;
      localNetVehicleScratch.y = activeCar.y;
      localNetVehicleScratch.z = activeCar.z;
      localNetVehicleScratch.yaw = activeCar.yaw;
      localNetVehicleScratch.speed = activeCar.speed;
      localNetVehicleScratch.steerAngle = activeCar.steerAngle;
      localNetVehicleScratch.sirenOn = activeCar.sirenOn;
      localNetVehicleScratch.airborne = activeCar.airborne;
      localNetVehicleScratch.crankAngle = activeCar.crankAngle;
      localNetVehicleScratch.bikeLean = activeCar.bikeLean;
      localNetVehicleScratch.isBicycle = activeCar.isBicycle;
      localNetVehicleScratch.height = activeCar.height;
      localNetVehicleScratch.radioIdx = activeCar.isBicycle ? undefined : carRadio.getStationIndex();
      localNetVehicleScratch.paintPrimaryHex = activeCar.lastPaintPrimaryHex;
      localNetVehicleScratch.paintSecondaryHex = activeCar.lastPaintSecondaryHex;
      localNetVehicleScratch.health = activeCar.health;
      localNetVehicleScratch.destroyed = activeCar.destroyed;
      localNetStateScratch.vehicle = localNetVehicleScratch;
    } else {
      localNetStateScratch.vehicle = null;
    }
    localNetStateScratch.vessel = vessels.getActiveVesselNetState(localNetVesselScratch)
      ? localNetVesselScratch
      : null;
    if (inVr && !isPilotingAny && !vehicles.isPassenger()) {
      vr.getHandTipWorldPosition('left', vrLeftHandPosTmp);
      vr.getHandTipWorldPosition('right', vrRightHandPosTmp);
      vr.getHeadWorldQuaternion(vrHeadWorldQuatTmp);
      vrNetForwardTmp.set(0, 0, -1).applyQuaternion(vrHeadWorldQuatTmp);
      const bodyYaw = localNetStateScratch.yaw;
      const cosY = Math.cos(bodyYaw);
      const sinY = Math.sin(bodyYaw);
      const ldx = vrLeftHandPosTmp.x - focusPos.x;
      const ldz = vrLeftHandPosTmp.z - focusPos.z;
      const rdx = vrRightHandPosTmp.x - focusPos.x;
      const rdz = vrRightHandPosTmp.z - focusPos.z;
      localNetVrPoseScratch.headPitch = Math.asin(THREE.MathUtils.clamp(vrNetForwardTmp.y, -0.95, 0.95));
      localNetVrPoseScratch.headYawOff = 0;
      localNetVrPoseScratch.lx = ldx * cosY - ldz * sinY;
      localNetVrPoseScratch.ly = vrLeftHandPosTmp.y - focusPos.y;
      localNetVrPoseScratch.lz = ldx * sinY + ldz * cosY;
      localNetVrPoseScratch.rx = rdx * cosY - rdz * sinY;
      localNetVrPoseScratch.ry = vrRightHandPosTmp.y - focusPos.y;
      localNetVrPoseScratch.rz = rdx * sinY + rdz * cosY;
      localNetStateScratch.vrPose = localNetVrPoseScratch;
    } else {
      localNetStateScratch.vrPose = null;
    }
    localNetStateScratch.spacesuit = player.hasSpacesuit();
    localNetStateScratch.outfitId = player.avatar.getOutfitId();
    localNetStateScratch.appearance = player.avatar.getAppearance();
    localNetStateScratch.weaponId = equippedWeaponId;
    localNetStateScratch.era = currentEra;
    remotePlayers.update(dt, currentEra, localNetStateScratch);
    streetRace.update(dt, elapsed, focusPos, world);
    remotePlayers.sendTrafficIfHost(dt, () => vehicles.getTrafficSnapshot());
    remotePlayers.sendAtmosphereIfHost(dt, atmoSnapshot ?? null);
    const mpStatus = remotePlayers.getStatusSnapshot();
    const mpDiagText =
      mpStatus.remoteCount > 0
        ? ` · ${mpStatus.pingMs}ms (±${mpStatus.jitterMs}ms · ${mpStatus.rxHz}Hz)`
        : ` · ${mpStatus.pingMs}ms`;
    const multiplayerLabel =
      mpStatus.status === 'connected'
        ? `🌐 Online · ${mpStatus.remoteCount + 1} Spieler${mpStatus.isHost && mpStatus.remoteCount > 0 ? ' · Host' : ''}${mpDiagText}`
        : null;

    if (!inVr) {
      const radioStationLabel = inRadioVehicle ? carRadio.getCurrentStation().shortName : null;
      const weatherClockLabel =
        currentEra === '1986' && atmoSnapshot
          ? `${atmoSnapshot.weatherIcon} ${atmoSnapshot.clockText} · ${atmoSnapshot.weatherLabel}`
          : null;
      menus.updateDesktopHud(
        {
          cameraMode: player.cameraMode,
          musicEnabled: audio.isMusicEnabled(),
          radioStationLabel,
          weatherClockLabel,
          multiplayerLabel,
          money: session.money,
          health: session.health,
          weaponName: equippedWeaponDef ? equippedWeaponDef.name : null,
          weaponAmmo,
          showCrosshair:
            Boolean(equippedWeaponDef && !equippedWeaponDef.isMelee) &&
            (!isPilotingAny || vehicles.isPassenger()) &&
            !player.isSeated() &&
            !(world.fishing?.controller.isFishing() ?? false) &&
            !spaceRide.isRiding(),
          crosshairShotgun: equippedWeaponId === 'shotgun',
          zoneName,
          promptText,
          inVehicle: isPilotingAny || vehicles.isPassenger(),
          isBicycle: activeCar?.isBicycle ?? false,
          isDelorean: activeCar?.isDelorean ?? false,
          isKitt: activeCar?.isKitt ?? false,
          speedKmh: activeSpeedKmh,
          timeEra: currentEra,
          isZeroG: player.isZeroGravity(),
          fluxCooldownSec: vehicles.getFluxCooldownSec(),
          fluxReady: vehicles.isFluxReady(),
          kittSubtitle: activeVoiceSubtitle,
          wantedLevel: wanted.getLevel(),
          wantedPhase: wanted.getPhase(),
          policeBanner: gameplayEvents.getPoliceBanner(),
          bazookaOrder: world.bazookaCooking?.getHudSnapshot() ?? null,
          parkingMission: world.parkingGarage?.getMissionHud() ?? null,
          fishing: world.fishing?.controller.getHudSnapshot() ?? null,
          zombie: zombieMode.getHudSnapshot(),
        },
        focusPos,
        camera,
        perfMonitor.getSnapshot()
      );
    }

    let wristInView = false;
    if (menus.hasStarted()) {
      let shouldRenderMinimap = true;
      if (inVr) {
        wristInView = vr.isWristHudInView();
        vrMinimapTimer += dt;
        if (!wristInView) {
          shouldRenderMinimap = false;
        } else if (!wasWristInView || vrMinimapTimer >= VR_MINIMAP_INTERVAL) {
          vrMinimapTimer = 0;
          shouldRenderMinimap = true;
        } else {
          shouldRenderMinimap = false;
        }
        wasWristInView = wristInView;
      }

      if (shouldRenderMinimap) {
        const activeHeadYaw = inVr ? vr.getHeadWorldYaw() : player.yaw;
        let fwdX = -Math.sin(activeHeadYaw);
        let fwdZ = -Math.cos(activeHeadYaw);
        if (activeCar) {
          fwdX = Math.sin(activeCar.yaw);
          fwdZ = Math.cos(activeCar.yaw);
        } else if (activeVessel) {
          fwdX = Math.sin(activeVessel.root.rotation.y);
          fwdZ = Math.cos(activeVessel.root.rotation.y);
        }
        minimap.render(
          focusPos.x,
          focusPos.z,
          fwdX,
          fwdZ,
          vehicles.getMinimapMarkers(),
          currentEra === '1986' ? police.getMinimapMarkers() : [],
          elapsed,
          currentEra === '1986' && wanted.getPhase() === 'searching',
          currentEra,
          currentEra === 'cretaceous' ? (world.getDinoMinimapMarkers?.() ?? []) : [],
          vessels.getMinimapMarkers(),
          currentEra === '1986'
            ? (streetRace.getMinimapTarget() ?? world.parkingGarage?.getMissionMinimapTarget() ?? null)
            : null,
          remotePlayers.getMinimapMarkers(),
          currentEra === '1986' ? zombieMode.getMinimapMarkers() : [],
          currentEra === '1986' ? zombieMode.getDefenseMinimapMarker() : null
        );
        if (inVr) {
          vr.markMinimapDirty();
        }
      }
    } else if (inVr) {
      wristInView = vr.isWristHudInView();
    }

    if (inVr) {
      if (vrMenuOpen) {
        menus.updateVrMenuFrame(dt);
      }
      const handsOnActive =
        !paused && !isPilotingAny && !vrMenuOpen && !tentWake.isActive() && currentEra === '1986';
      vr.getHandTipWorldPosition('left', vrLeftHandPosTmp);
      vr.getHandTipWorldPosition('right', vrRightHandPosTmp);

      const grillRes = vrBazookaGrill.update({
        dt,
        elapsed,
        active: handsOnActive,
        playerPos: player.position,
        service: world.bazookaCooking,
        leftGripSpace: vr.getLeftGripSpace(),
        rightGripSpace: vr.getRightGripSpace(),
        leftGripDown: vrInput?.leftGripDown ?? false,
        rightGripDown: vrInput?.rightGripDown ?? false,
        leftTipWorld: vrLeftHandPosTmp,
        rightTipWorld: vrRightHandPosTmp,
      });
      lastGrillLeftBusy = grillRes.leftGripBusy;
      lastGrillRightBusy = grillRes.rightGripBusy;

      vrElevatorButtons.update(
        dt,
        handsOnActive,
        world.hederaElevatorButtons,
        vrLeftHandPosTmp,
        vrRightHandPosTmp
      );

      const safeRes = vrSafeDial.update(
        dt,
        handsOnActive,
        world.cliffVillaSafe,
        vr.getLeftGripSpace(),
        vr.getRightGripSpace(),
        vrInput?.leftGripDown ?? false,
        vrInput?.rightGripDown ?? false
      );
      lastSafeLeftBusy = safeRes.leftGripBusy;
      lastSafeRightBusy = safeRes.rightGripBusy;

      const checkoutHeadYaw = vr.getLocalHeadPose(vrLocalHeadPosTmp);
      const checkoutRes = vrSupermarketCheckout.update({
        dt,
        elapsed,
        active: handsOnActive,
        checkout: world.supermarketCheckout,
        vrGrab,
        cameraRig: vr.cameraRig,
        localHeadPos: vrLocalHeadPosTmp,
        localHeadYaw: checkoutHeadYaw,
        leftGripSpace: vr.getLeftGripSpace(),
        rightGripSpace: vr.getRightGripSpace(),
        leftGripDown: vrInput?.leftGripDown ?? false,
        rightGripDown: vrInput?.rightGripDown ?? false,
      });
      lastCheckoutLeftBusy = checkoutRes.leftGripBusy;
      lastCheckoutRightBusy = checkoutRes.rightGripBusy;

      vrGrab.update(
        dt,
        elapsed,
        world,
        vr.getLeftGripSpace(),
        vr.getRightGripSpace(),
        vrInput?.leftGripDown ?? false,
        vrInput?.rightGripDown ?? false,
        !isPilotingAny && !vrMenuOpen,
        !(lastVrWeaponFrame?.leftGripBusy || lastGrillLeftBusy || lastSafeLeftBusy || lastCheckoutLeftBusy),
        !(lastVrWeaponFrame?.rightGripBusy || lastGrillRightBusy || lastSafeRightBusy || lastCheckoutRightBusy)
      );

      vrPetInteraction.update(
        dt,
        handsOnActive,
        world.petShopInteractive,
        vrLeftHandPosTmp,
        vrRightHandPosTmp,
        vrGrab.isLeftHandHolding(),
        vrGrab.isRightHandHolding()
      );

      vr.getHeadWorldPosition(vrHeadWorldPosTmp);
      vr.getHeadWorldQuaternion(vrHeadWorldQuatTmp);
      vrConsumables.update(dt, !paused && !vrMenuOpen, vrGrab, vrHeadWorldPosTmp, vrHeadWorldQuatTmp);
      vrBinoculars.updateAndRender(
        renderer,
        scene,
        !paused && !vrMenuOpen && !isPilotingAny,
        vrGrab,
        vrHeadWorldPosTmp,
        vrHeadWorldQuatTmp
      );

      vr.updateOverlays(dt, activeSpeedKmh, isPilotingAny, vrMenuOpen);
      vr.updateWristHud(
        {
          money: session.money,
          health: session.health,
          zoneName,
          weaponName: equippedWeaponDef ? equippedWeaponDef.name : null,
          weaponAmmo,
          weaponMagAmmo: lastVrWeaponFrame?.magAmmo ?? null,
          weaponMagCapacity: lastVrWeaponFrame?.magCapacity ?? null,
          weaponStatusHint: lastVrWeaponFrame?.statusHint ?? null,
          promptText: vrMenuOpen ? null : promptText,
          inVehicle: isPilotingAny,
          speedKmh: activeSpeedKmh,
          bazookaOrder: world.bazookaCooking?.getHudSnapshot() ?? null,
          perf: perfMonitor.getSnapshot(),
        },
        vrMenuOpen,
        wristInView
      );
      renderer.render(scene, camera);
    } else {
      // Still animate the Villa safe door smoothly & tick consumable respawns on Desktop
      vrSafeDial.update(
        dt,
        false,
        world.cliffVillaSafe,
        vr.getLeftGripSpace(),
        vr.getRightGripSpace(),
        false,
        false
      );
      vrConsumables.update(dt, false, vrGrab, vrHeadWorldPosTmp, vrHeadWorldQuatTmp);
      composer.render();
    }

    const portalStats = world.getPortalCullingStats?.();
    perfMonitor.endFrame(dt, portalStats?.culled ?? 0, portalStats?.total ?? 0);
  };

  renderer.setAnimationLoop(animate);

  return (): void => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onWindowResize);
    inputController.dispose();
    menus.dispose();
    world.arcade?.dispose();
    world.gym?.dispose();
    world.fishing?.dispose();
    vrBinoculars.dispose();
    vr.dispose();
    carRadio.dispose();
    kittAi.dispose();
    worldVoices.dispose();
    remotePlayers.dispose();
    streetRace.dispose();
    mpChat.dispose();
  };
}

bootstrap();
