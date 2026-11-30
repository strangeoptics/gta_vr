import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  CliffVillaSafeHandle,
  DrivableVesselSpec,
  SafeSpaceHooks,
  ShopHooks,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import type { SafeSpaceHandle } from '../SafeSpaceRoom';
import { buildCliffCoveStairsAndPier } from './CliffCovePierBuilder';
import { buildCliffVillaArchitecture } from './CliffVillaArchitecture';
import { buildCliffVillaInterior } from './CliffVillaInterior';
import { buildCliffVillaPoolDeck } from './CliffVillaPoolDeck';
import { buildCliffVillaYacht } from './CliffVillaYachtBuilder';
import { buildRockyCoastAndHighway } from './RockyCoastBuilder';

export interface CliffCoastDistrictContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  cameraZones: CameraZoneVolume[];
  zoneVolumes: WorldZoneVolume[];
  safeSpaceHooks?: SafeSpaceHooks;
  shopHooks?: ShopHooks;
}

export interface CliffCoastDistrictHandle {
  readonly rootGroup: THREE.Group;
  readonly villaGroundInteriorGroup: THREE.Group;
  readonly villaUpperInteriorGroup: THREE.Group;
  readonly villaSafeSpace: SafeSpaceHandle;
  readonly wallSafe: CliffVillaSafeHandle;
  readonly vessels: readonly DrivableVesselSpec[];
  setFirePitLit(lit: boolean, immediate?: boolean): void;
  shouldShowVillaGround(playerPos: THREE.Vector3): boolean;
  shouldShowVillaUpper(playerPos: THREE.Vector3): boolean;
  setForceAllVisible(force: boolean): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

export function buildCliffCoastDistrict(
  ctx: CliffCoastDistrictContext
): CliffCoastDistrictHandle {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'CliffCoastDistrict';
  ctx.scene.add(rootGroup);

  const rockyCoast = buildRockyCoastAndHighway({
    scene: ctx.scene,
    parentGroup: rootGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
  });

  // Villa Exterior & Pool Deck live inside `rockyCoast.nearGroup` so when the player is >130m north
  // in Downtown/Harbor (`z < 115`), the entire cliff estate swaps cleanly to the lightweight silhouette!
  const arch = buildCliffVillaArchitecture({
    scene: ctx.scene,
    parentGroup: rockyCoast.nearGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
    cameraZones: ctx.cameraZones,
    zoneVolumes: ctx.zoneVolumes,
    hasVillaKey: () => ctx.safeSpaceHooks?.hasVillaKey?.() ?? false,
    onRentVilla: () => ctx.safeSpaceHooks?.onRentVilla?.(),
  });

  const poolDeck = buildCliffVillaPoolDeck({
    scene: ctx.scene,
    parentGroup: rockyCoast.nearGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
    onHealAtVilla: (sourceLabel) => ctx.safeSpaceHooks?.onHealAtVilla?.(sourceLabel),
    onToggleFirePit: (lit) => ctx.safeSpaceHooks?.onToggleVillaFirePit?.(lit),
  });

  // Switchback Cliffside Staircase down to Private Ocean Boat Pier & Moored 32m Luxury Yacht
  buildCliffCoveStairsAndPier({
    scene: ctx.scene,
    parentGroup: rockyCoast.nearGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
  });

  const villaYacht = buildCliffVillaYacht({
    scene: ctx.scene,
    parentGroup: rockyCoast.nearGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
  });

  const interior = buildCliffVillaInterior({
    scene: ctx.scene,
    parentGroup: rootGroup,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
    interactables: ctx.interactables,
    onOpenWardrobe: () =>
      ctx.safeSpaceHooks?.onOpenWardrobe({
        locationLabel: 'Cliffside Villa',
        preset: interior.wardrobePreset,
      }),
    onOpenWeapons: () =>
      ctx.safeSpaceHooks?.onOpenWeapons({
        locationLabel: 'Cliffside Villa',
        preset: interior.weaponsPreset,
      }),
    onWatchTv: () =>
      ctx.safeSpaceHooks?.onWatchTv({
        locationLabel: 'Cliffside Villa',
        preset: interior.tvPreset,
        tv: interior.tv,
      }),
    onSaveGame: () => ctx.safeSpaceHooks?.onSaveGame('Cliffside Villa'),
    onHealAtVilla: (sourceLabel) => ctx.safeSpaceHooks?.onHealAtVilla?.(sourceLabel),
    onCollectWallSafe: (pickupId, amount, label) =>
      ctx.shopHooks?.onCollectCash(pickupId, amount, label),
    isWallSafeCollected: () => ctx.safeSpaceHooks?.isPickupCollected?.('cliff-villa-wall-safe') ?? false,
  });

  const villaSafeSpace: SafeSpaceHandle = {
    tv: interior.tv,
    wardrobePreset: interior.wardrobePreset,
    weaponsPreset: interior.weaponsPreset,
    tvPreset: interior.tvPreset,
    setMirrorRenderHooks: (onBefore, onAfter) => interior.setMirrorRenderHooks(onBefore, onAfter),
    update: (elapsed, dt, playerPos) => interior.update(elapsed, dt, playerPos),
  };

  return {
    rootGroup,
    villaGroundInteriorGroup: interior.groundInteriorGroup,
    villaUpperInteriorGroup: interior.upperInteriorGroup,
    villaSafeSpace,
    wallSafe: interior.wallSafe,
    vessels: [villaYacht.vessel],
    setFirePitLit: poolDeck.setFirePitLit,
    shouldShowVillaGround: (p) => interior.shouldShowGround(p),
    shouldShowVillaUpper: (p) => interior.shouldShowUpper(p),
    setForceAllVisible(force: boolean): void {
      rockyCoast.setForceDetail(force);
      poolDeck.setForceCompileVisible(force);
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      rockyCoast.updateLod(playerPos);
      if (rockyCoast.nearGroup.visible) {
        arch.update(dt);
        poolDeck.update(elapsed, dt, playerPos);
        villaYacht.update(elapsed);
      }
      if (interior.groundInteriorGroup.visible || interior.upperInteriorGroup.visible) {
        interior.update(elapsed, dt, playerPos);
      }
    },
  };
}
