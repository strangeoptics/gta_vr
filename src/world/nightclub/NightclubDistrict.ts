import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  RagdollNpc,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { buildNightclubArchitecture } from './NightclubArchitecture';
import {
  createClubDanceGame,
  DANCEFLOOR_ANCHOR_X,
  DANCEFLOOR_ANCHOR_Y,
  DANCEFLOOR_ANCHOR_Z,
} from './NightclubDanceGame';
import { buildNightclubFurnishings } from './NightclubFurnishings';
import { buildNightclubJobs } from './NightclubJobs';
import { buildNightclubVfx } from './NightclubVfx';
import {
  BACK_DOOR_X,
  BACK_DOOR_Z,
  CLUB_CEIL_Y,
  CLUB_CENTER_Z,
  CLUB_FLOOR_Y,
  CLUB_MAX_X,
  CLUB_MAX_Z,
  CLUB_MEZZ_Y,
  CLUB_MIN_X,
  CLUB_MIN_Z,
  CLUB_STAGE_Y,
  CLUB_STYLES,
  CLUB_STYLE_ORDER,
  VESTIBULE_MAX_Z,
  VESTIBULE_MIN_X,
  VESTIBULE_MIN_Z,
  evaluateClubAudioHint,
  type ClubAudioHint,
  type ClubStyleDef,
} from './NightclubLayout';
import { buildNightclubLighting, type ClubDynamicLightHint } from './NightclubLighting';
import { buildNightclubMechanics, type NightclubHooks } from './NightclubMechanics';
import { buildNightclubNpcs } from './NightclubNpcs';

export interface NightclubDistrictContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  ragdollNpcs?: RagdollNpc[];
  cameraZones: CameraZoneVolume[];
  zoneVolumes: WorldZoneVolume[];
  nightclubHooks?: NightclubHooks;
}

export interface NightclubDanceState {
  active: boolean;
  beatPhase: number;
  hype: number;
}

export interface NightclubHandle {
  readonly exteriorGroup: THREE.Group;
  readonly interiorGroup: THREE.Group;
  readonly culledPortalGroup: THREE.Group;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
  getAudioHint(playerPos: THREE.Vector3): ClubAudioHint;
  getDynamicLightHint(elapsed: number, playerPos: THREE.Vector3): ClubDynamicLightHint;
  getDrunkness(): number;
  isDancing(): boolean;
  getDanceState(): NightclubDanceState;
  setDanceSpaceInput(spaceDown: boolean): void;
  getStyleIndex(): number;
  setStyleIndex(index: number): void;
  onWeaponFired(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, playerPos: THREE.Vector3): void;
  isInsideClub(pos: THREE.Vector3): boolean;
  shouldShowInterior(pos: THREE.Vector3): boolean;
  occludesCityExterior(pos: THREE.Vector3): boolean;
}

export function buildNightclubDistrict(ctx: NightclubDistrictContext): NightclubHandle {
  const arch = buildNightclubArchitecture({
    scene: ctx.scene,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    cameraZones: ctx.cameraZones,
    zoneVolumes: ctx.zoneVolumes,
  });

  buildNightclubFurnishings(
    {
      scene: ctx.scene,
      colliders: ctx.colliders,
      solidVehicleColliders: ctx.solidVehicleColliders,
      worldMeshes: ctx.worldMeshes,
    },
    arch.interiorGroup,
    ctx.interactables
  );

  const vfx = buildNightclubVfx(arch.interiorGroup);

  const lighting = buildNightclubLighting(
    arch.interiorGroup,
    arch.alleyLampMat,
    arch.restroomTubeMat,
    arch.marqueeMat
  );

  const npcs = buildNightclubNpcs(
    arch.exteriorGroup,
    arch.interiorGroup,
    ctx.ragdollNpcs,
    (damage, dirX, dirZ) => ctx.nightclubHooks?.onBouncerAttack(damage, dirX, dirZ)
  );

  let vipHypeTimer = 0;
  let bouncerRejectCooldown = 0;
  let lastEntranceOpen: boolean | null = null;
  let styleIndex = 0;
  const getActiveStyle = (): ClubStyleDef => CLUB_STYLES[CLUB_STYLE_ORDER[styleIndex]];

  const mechanics = buildNightclubMechanics(
    arch.interiorGroup,
    arch,
    ctx.interactables,
    ctx.nightclubHooks,
    () => {
      vipHypeTimer = 18.0;
      vfx.triggerVipChampagneShow(getActiveStyle());
    }
  );

  const jobs = buildNightclubJobs(ctx.scene, arch.exteriorGroup, ctx.interactables, {
    onEarnReward: (amount, label) => ctx.nightclubHooks?.onEarnMoney(amount, label),
    onBoostSafeIncome: (bonus) => mechanics.boostSafeIncome(bonus),
    onNotice: (msg) => ctx.nightclubHooks?.onNotice(msg),
  });

  // Active DJ Track & Lighting Style (cycles between Miami Synthwave, Acid Techno & 80s Disco)
  const cycleClubStyle = (sourceLabel: string): void => {
    styleIndex = (styleIndex + 1) % CLUB_STYLE_ORDER.length;
    const next = getActiveStyle();
    ctx.nightclubHooks?.onNotice(
      `🎛️ ${sourceLabel}: Stil gewechselt → ${next.label} (${next.bpm} BPM)`
    );
  };

  // DJ Booth & Mezzanine Lighting Console [F] Style Switchers
  ctx.interactables.push({
    id: 'club-dj-style-switch',
    label: '[F] DJ-Pult — Club-Stil wechseln',
    getLabel: () => `[F] DJ-Pult — Stil wechseln (aktuell: ${getActiveStyle().label})`,
    position: new THREE.Vector3(50.8, CLUB_STAGE_Y + 0.9, CLUB_CENTER_Z),
    radius: 3.0,
    onInteract: () => cycleClubStyle('DJ-Pult'),
  });
  ctx.interactables.push({
    id: 'club-light-console-switch',
    label: '[F] Lichtpult — Club-Stil wechseln',
    getLabel: () => `[F] Lichtpult — Stil wechseln (aktuell: ${getActiveStyle().label})`,
    position: new THREE.Vector3(69.0, CLUB_MEZZ_Y + 1.0, 156.2),
    radius: 2.8,
    onInteract: () => cycleClubStyle('Licht- & Tonpult'),
  });

  // Main Floor Rhythm & Dance Mini-Game
  let lastPlayerPos = new THREE.Vector3(DANCEFLOOR_ANCHOR_X, DANCEFLOOR_ANCHOR_Y, DANCEFLOOR_ANCHOR_Z);
  let danceSpaceDown = false;
  const danceGame = createClubDanceGame({
    onTipEarned: (amount, combo) => {
      ctx.nightclubHooks?.onEarnMoney(amount, `Tanzfläche (${combo}x Kombo)`);
    },
    onBeatFeedback: (quality) => {
      if (quality === 'perfect') ctx.nightclubHooks?.onDrinkSip();
    },
    onNotice: (msg) => ctx.nightclubHooks?.onNotice(msg),
  });

  ctx.interactables.push({
    id: 'club-mainfloor-dance',
    label: '[F] Mittanzen — Rhythmus-Minispiel starten',
    getLabel: () =>
      danceGame.isDancing()
        ? '[F] Tanzen beenden'
        : '[F] Mittanzen — Rhythmus-Minispiel starten',
    position: new THREE.Vector3(DANCEFLOOR_ANCHOR_X, DANCEFLOOR_ANCHOR_Y + 1.0, DANCEFLOOR_ANCHOR_Z),
    radius: 5.5,
    onInteract: () => danceGame.toggle(lastPlayerPos),
  });

  const audioHintScratch: ClubAudioHint = {
    zone: 'outside',
    exteriorWeight: 0,
    subBoost: 0,
    style: 'synthwave',
  };
  const danceStateScratch: NightclubDanceState = {
    active: false,
    beatPhase: 0,
    hype: 0,
  };

  const isInsideClub = (pos: THREE.Vector3): boolean =>
    pos.x >= CLUB_MIN_X &&
    pos.x <= CLUB_MAX_X &&
    pos.z >= CLUB_MIN_Z &&
    pos.z <= CLUB_MAX_Z &&
    pos.y >= CLUB_FLOOR_Y - 0.5 &&
    pos.y <= CLUB_CEIL_Y + 0.5;

  const shouldShowInterior = (pos: THREE.Vector3): boolean => {
    if (isInsideClub(pos)) return true;
    const dxEnt = pos.x - CLUB_MAX_X;
    const dzEnt = pos.z - CLUB_CENTER_Z;
    if (dxEnt * dxEnt + dzEnt * dzEnt <= 48 * 48) return true;
    if (arch.isBackDoorOpen()) {
      const dxBack = pos.x - BACK_DOOR_X;
      const dzBack = pos.z - BACK_DOOR_Z;
      if (dxBack * dxBack + dzBack * dzBack <= 34 * 34) return true;
    }
    return false;
  };

  /**
   * True when the player is deep inside windowless Club Eclipse past the East soundlock
   * vestibule (and away from an open North back door), where 0 pixels of the outside world
   * can ever be seen.
   */
  const occludesCityExterior = (pos: THREE.Vector3): boolean => {
    if (!isInsideClub(pos)) return false;
    const inEastVestibuleSightline =
      pos.x >= VESTIBULE_MIN_X - 1.6 &&
      pos.z >= VESTIBULE_MIN_Z - 1.6 &&
      pos.z <= VESTIBULE_MAX_Z + 1.6 &&
      pos.y < CLUB_MEZZ_Y;
    if (inEastVestibuleSightline) return false;

    if (
      arch.isBackDoorOpen() &&
      pos.x <= 51.0 &&
      pos.z <= 154.5 &&
      pos.y < CLUB_MEZZ_Y
    ) {
      return false;
    }
    return true;
  };

  return {
    exteriorGroup: arch.exteriorGroup,
    interiorGroup: arch.interiorGroup,
    culledPortalGroup: arch.culledPortalGroup,
    isInsideClub,
    shouldShowInterior,
    occludesCityExterior,

    isDancing(): boolean {
      return danceGame.isDancing();
    },

    getDanceState(): NightclubDanceState {
      danceStateScratch.active = danceGame.isDancing();
      danceStateScratch.beatPhase = danceGame.getBeatPhase();
      danceStateScratch.hype = danceGame.getHype();
      return danceStateScratch;
    },

    setDanceSpaceInput(spaceDown: boolean): void {
      danceSpaceDown = spaceDown;
    },

    getStyleIndex(): number {
      return styleIndex;
    },

    setStyleIndex(index: number): void {
      const normalized =
        ((Math.floor(index) % CLUB_STYLE_ORDER.length) + CLUB_STYLE_ORDER.length) %
        CLUB_STYLE_ORDER.length;
      styleIndex = normalized;
    },

    getAudioHint(playerPos: THREE.Vector3): ClubAudioHint {
      evaluateClubAudioHint(playerPos.x, playerPos.y, playerPos.z, audioHintScratch);
      audioHintScratch.style = getActiveStyle().id;
      return audioHintScratch;
    },

    getDynamicLightHint(elapsed: number, playerPos: THREE.Vector3): ClubDynamicLightHint {
      return lighting.getDynamicLightHint(elapsed, isInsideClub(playerPos), getActiveStyle());
    },

    getDrunkness(): number {
      return mechanics.getDrunkness();
    },

    onWeaponFired(
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      maxDist: number,
      playerPos: THREE.Vector3
    ): void {
      const inside = isInsideClub(playerPos);
      const nearEntrance =
        Math.abs(playerPos.x - (CLUB_MAX_X + 4)) < 16 && Math.abs(playerPos.z - 175) < 16;

      if (inside) {
        danceGame.stop();
        mechanics.handleShotRay(origin, dir, maxDist);
      }
      if (inside || nearEntrance) {
        const wasPanicking = npcs.isPanicActive();
        npcs.triggerPanic(playerPos, true);
        if (!wasPanicking) {
          ctx.nightclubHooks?.onNotice(
            '🚨 Panik im Club Eclipse! Gäste fliehen — die Türsteher greifen an!'
          );
        }
      }
    },

    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      lastPlayerPos.copy(playerPos);
      if (vipHypeTimer > 0) vipHypeTimer = Math.max(0, vipHypeTimer - dt);
      if (bouncerRejectCooldown > 0) bouncerRejectCooldown = Math.max(0, bouncerRejectCooldown - dt);

      // Gate Club Eclipse entry until the player has moved out of the Skid Row tent into Hotel Hedera
      const canEnterClub = ctx.nightclubHooks?.hasHotelRoomKey?.() ?? true;
      if (canEnterClub !== lastEntranceOpen) {
        lastEntranceOpen = canEnterClub;
        arch.setMainEntranceOpen(canEnterClub);
      }
      if (
        !canEnterClub &&
        bouncerRejectCooldown <= 0 &&
        playerPos.x >= CLUB_MAX_X + 0.3 &&
        playerPos.x <= CLUB_MAX_X + 3.6 &&
        Math.abs(playerPos.z - CLUB_CENTER_Z) <= 2.8 &&
        playerPos.y < CLUB_MEZZ_Y
      ) {
        bouncerRejectCooldown = 4.5;
        ctx.nightclubHooks?.onNotice(
          '🚫 Türsteher: „Kein Zutritt! Wer noch im Zelt auf der Skid Row wohnt, kommt hier nicht rein — miete dir erst Zimmer 301 im Hotel Hedera!“'
        );
      }

      const inside = isInsideClub(playerPos);
      const interiorVis = arch.interiorGroup.visible;
      const style = getActiveStyle();
      danceGame.update(elapsed, dt, playerPos, style, danceSpaceDown);
      if (interiorVis || Math.abs(playerPos.x - CLUB_MAX_X) < 68) {
        lighting.update(elapsed, dt, playerPos, inside, style);
      }
      vfx.update(elapsed, dt, interiorVis, style);
      const crowdHype = Math.max(danceGame.getHype(), vipHypeTimer > 0 ? 1.0 : 0);
      npcs.update(elapsed, dt, playerPos, inside, style.bpm, crowdHype, interiorVis);
      mechanics.update(dt, playerPos);
      jobs.update(elapsed, dt);
    },
  };
}
