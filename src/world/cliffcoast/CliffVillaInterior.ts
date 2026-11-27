import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, CliffVillaSafeHandle, WorldInteractable } from '../../types';
import type { NewsTvController } from '../NewsTvController';
import type { SafeSpaceCameraPreset } from '../SafeSpaceRoom';
import { WorldBuilder } from '../kit/BuildKit';
import { buildCliffVillaKitchen } from './CliffVillaKitchen';
import { buildCliffVillaLivingLounge } from './CliffVillaLivingLounge';
import { buildCliffVillaSpaBath } from './CliffVillaSpaBath';
import { buildCliffVillaStudyAndVault } from './CliffVillaStudyVault';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_GF_Y,
  VILLA_LANAI_MAX_X,
  VILLA_LANAI_MAX_Z,
  VILLA_MAX_X,
  VILLA_MAX_Z,
  VILLA_MIN_X,
  VILLA_MIN_Z,
  VILLA_UF_CEIL_Y,
  VILLA_UF_Y,
} from './CliffCoastLayout';
import {
  getBoardFormedConcreteTexture,
  getTeakDeckTexture,
  getVillaCanvasArtTexture,
} from './CliffCoastTextures';

export interface CliffVillaInteriorContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  onOpenWardrobe: () => void;
  onOpenWeapons: () => void;
  onWatchTv: () => void;
  onSaveGame: () => void;
  onHealAtVilla: (sourceLabel: string) => void;
  onCollectWallSafe: (pickupId: string, amount: number, label: string) => void;
  isWallSafeCollected: () => boolean;
}

export interface CliffVillaInteriorHandle {
  readonly groundInteriorGroup: THREE.Group;
  readonly upperInteriorGroup: THREE.Group;
  readonly tv: NewsTvController;
  readonly wardrobePreset: SafeSpaceCameraPreset;
  readonly wallSafe: CliffVillaSafeHandle;
  readonly weaponsPreset: SafeSpaceCameraPreset;
  readonly tvPreset: SafeSpaceCameraPreset;
  setMirrorRenderHooks(onBefore: () => void, onAfter: () => void): void;
  shouldShowGround(playerPos: THREE.Vector3): boolean;
  shouldShowUpper(playerPos: THREE.Vector3): boolean;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

export function buildCliffVillaInterior(ctx: CliffVillaInteriorContext): CliffVillaInteriorHandle {
  const groundInteriorGroup = new THREE.Group();
  groundInteriorGroup.name = 'CliffVillaGroundInterior';
  ctx.parentGroup.add(groundInteriorGroup);

  const upperInteriorGroup = new THREE.Group();
  upperInteriorGroup.name = 'CliffVillaUpperInterior';
  ctx.parentGroup.add(upperInteriorGroup);

  const wbGf = new WorldBuilder(ctx, 'VillaGroundFurnishings', groundInteriorGroup);
  const wbUf = new WorldBuilder(ctx, 'VillaUpperFurnishings', upperInteriorGroup);
  const shared = getSharedMaterials();

  const walnutMat = createWallMaterial({
    map: getTeakDeckTexture(2, 3),
    emissive: 0x24140b,
    emissiveIntensity: 0.16,
    roughness: 0.58,
  });
  const concreteDividerMat = createWallMaterial({
    map: getBoardFormedConcreteTexture(2, 2),
    emissive: 0x242220,
    emissiveIntensity: 0.16,
    roughness: 0.74,
  });
  const plasterPartitionMat = createWallMaterial({
    color: 0xece5da,
    emissive: 0x382b1e,
    emissiveIntensity: 0.22,
    roughness: 0.72,
  });
  const creamSofaMat = createWallMaterial({
    color: 0xf0ebe1,
    emissive: 0x332d24,
    emissiveIntensity: 0.18,
    roughness: 0.85,
  });
  const tealRugMat = createWallMaterial({
    color: 0x1b4d5c,
    emissive: 0x091c24,
    emissiveIntensity: 0.18,
    roughness: 0.92,
  });
  const goldTrimMat = getSolidMaterial(0xd4af37, 0.32, 0.82);
  const glassPartitionMat = new THREE.MeshStandardMaterial({
    color: 0xb8e4ef,
    roughness: 0.1,
    metalness: 0.22,
    transparent: true,
    opacity: 0.28,
  });
  const warmCoveMat = createNeonMaterial(0xffd28a, 1.42);

  // ==========================================================================
  // A. GROUND FLOOR: FLOATING STAIRS, FOYER, KITCHEN/BAR, LOUNGE & WEAPON VAULT
  // ==========================================================================

  // 1. Floating Walnut & Gold Staircase (x = 130.95, climbs -Z from z = 511.1 to 502.3)
  wbGf.addStairs({
    x: 130.95,
    z: 506.7,
    climbDir: '-Z',
    fromY: VILLA_GF_Y,
    toY: VILLA_UF_Y,
    width: 2.05,
    totalDepth: 8.8,
    stepMat: walnutMat,
    lipMat: goldTrimMat,
    tag: 'villa-floating-stairs',
  });

  // Foyer Sunset Painting & Architectural Planter (South-West Entry Wall)
  const artMat = createWallMaterial({
    map: getVillaCanvasArtTexture(),
    emissive: 0xffffff,
    emissiveMap: getVillaCanvasArtTexture(),
    emissiveIntensity: 0.28,
    roughness: 0.42,
  });
  wbGf.addBox(2.8, 1.45, 0.08, 133.4, VILLA_GF_Y + 2.05, 519.4, artMat, {
    castShadow: false,
    tag: 'villa-foyer-painting',
  });
  wbGf.placeBoxOn(0.85, 0.58, 0.85, 130.1, VILLA_GF_Y, 518.6, concreteDividerMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'foyer-planter',
  });
  wbGf.addStaticGeometry(
    new THREE.DodecahedronGeometry(0.55, 1),
    getSolidMaterial(0x3b6e4c, 0.82),
    130.1,
    VILLA_GF_Y + 0.92,
    518.6,
    { tier: 'detail', castShadow: false }
  );

  // 2. High-Detail Open Designer Kitchen, Wine Tower, Espresso Bar & Ocean Bistro Nook
  buildCliffVillaKitchen({
    wbGf,
    interactables: ctx.interactables,
    onHealAtVilla: ctx.onHealAtVilla,
  });

  // 3. High-Detail Panoramic Living Lounge, Bio-Fireplace & PCN-86 Home Theater
  const lounge = buildCliffVillaLivingLounge({
    wbGf,
    groundInteriorGroup,
    interactables: ctx.interactables,
    onWatchTv: ctx.onWatchTv,
    onHealAtVilla: ctx.onHealAtVilla,
  });

  // 4. High-Detail Executive Study, Wall Safe ($750) & Armored Walk-in Weapon Vault
  const studyVault = buildCliffVillaStudyAndVault({
    wbGf,
    groundInteriorGroup,
    interactables: ctx.interactables,
    onOpenWeapons: ctx.onOpenWeapons,
    onCollectWallSafe: ctx.onCollectWallSafe,
    isWallSafeCollected: ctx.isWallSafeCollected,
  });

  wbGf.flush();

  // ==========================================================================
  // B. UPPER FLOOR: MASTER SUITE, WALK-IN CLOSET + MIRROR, SPA BATH & BALCONY
  // ==========================================================================

  // 1. Frameless Glass Gallery Railing around Stairwell Opening (x = 132.6, z = 502.2..511.2)
  wbUf.placeBoxOn(0.08, 1.06, 9.0, 132.62, VILLA_UF_Y, 506.7, glassPartitionMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-stairwell-rail-e',
  });
  wbUf.placeBoxOn(3.6, 1.06, 0.08, 130.85, VILLA_UF_Y, 511.28, glassPartitionMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-stairwell-rail-s',
  });

  // 2. Master Bedroom & King-Size Panoramic Ocean Save Bed (x = 134.0..147.8, z = 502.6..518.4)
  wbUf.placeBoxOn(6.8, 0.018, 6.4, 141.2, VILLA_UF_Y + 0.004, 510.2, goldTrimMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-master-rug-border',
  });
  wbUf.placeBoxOn(6.3, 0.02, 5.9, 141.2, VILLA_UF_Y + 0.026, 510.2, tealRugMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-master-rug',
  });

  // Walnut Headboard Accent Feature Wall (x = 136.8, z = 510.2, facing East +X straight toward Ocean!)
  const bedX = 138.6;
  const bedZ = 510.2;
  wbUf.placeBoxOn(0.34, 2.85, 4.4, 136.9, VILLA_UF_Y, bedZ, walnutMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-master-headboard-wall',
  });
  wbUf.addBox(0.06, 0.05, 4.0, 137.1, VILLA_UF_Y + 2.72, bedZ, warmCoveMat, {
    castShadow: false,
    tag: 'villa-headboard-cove',
  });

  // King-Size Platform Bed + Mattress + Pillows + Throw Blanket (grounded flush on VILLA_UF_Y + 0.09 -> >= 90mm clearance!)
  wbUf.placeBoxOn(2.55, 0.32, 2.45, bedX, VILLA_UF_Y + 0.09, bedZ, walnutMat, {
    collidePlayer: true,
    receiveShadow: false,
    tag: 'villa-master-bed-frame',
  });
  wbUf.placeBoxOn(2.32, 0.28, 2.24, bedX + 0.05, VILLA_UF_Y + 0.43, bedZ, creamSofaMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-master-mattress',
  });
  wbUf.placeBoxOn(0.75, 0.07, 2.28, bedX + 0.78, VILLA_UF_Y + 0.73, bedZ, tealRugMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  for (const pz of [-0.56, 0.56]) {
    wbUf.placeBoxOn(0.44, 0.18, 0.82, bedX - 0.78, VILLA_UF_Y + 0.73, bedZ + pz, creamSofaMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'detail',
    });
  }
  // Twin Floating Nightstands & Warm Globe Lamps
  for (const nz of [-1.68, 1.68]) {
    wbUf.placeBoxOn(0.62, 0.48, 0.68, 137.45, VILLA_UF_Y + 0.12, bedZ + nz, walnutMat, {
      collidePlayer: true,
      tier: 'detail',
    });
    wbUf.addStaticGeometry(new THREE.SphereGeometry(0.15, 8, 8), warmCoveMat, 137.45, VILLA_UF_Y + 0.82, bedZ + nz, {
      castShadow: false,
    });
  }

  ctx.interactables.push({
    id: 'villa-master-save-bed',
    label: '[F] Ausruhen & Spielstand speichern — Cliffside Villa',
    position: new THREE.Vector3(bedX + 1.35, VILLA_UF_Y + 0.8, bedZ),
    radius: 2.7,
    onInteract: () => ctx.onSaveGame(),
  });

  // 3. Walk-in Designer Wardrobe & Real-Time WebGL Mirror (NW Upper Quadrant: x = 129.1..137.7, z = 492.6..501.8)
  // Partition wall between Closet & Spa Bath at x = 137.8 (z = 492.6..501.8)
  wbUf.placeBoxOn(0.28, VILLA_UF_CEIL_Y - VILLA_UF_Y, 9.2, 137.8, VILLA_UF_Y, 497.2, plasterPartitionMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-closet-bath-divider',
  });
  // South Closet Wall segment leaving open entrance from gallery (x = 134.8..137.8, z = 501.8)
  wbUf.placeBoxOn(3.0, VILLA_UF_CEIL_Y - VILLA_UF_Y, 0.28, 136.3, VILLA_UF_Y, 501.8, plasterPartitionMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-closet-south-wall',
  });

  // Open Backlit Walnut Closet Units along West (x = 129.45) & North (z = 493.0) walls
  wbUf.placeBoxOn(0.76, 2.65, 7.8, 129.45, VILLA_UF_Y, 497.0, walnutMat, {
    collidePlayer: true,
    tag: 'villa-walkin-closet-west',
  });
  wbUf.placeBoxOn(6.8, 2.65, 0.76, 133.8, VILLA_UF_Y, 492.95, walnutMat, {
    collidePlayer: true,
    tag: 'villa-walkin-closet-north',
  });
  wbUf.addBox(0.06, 0.05, 7.2, 129.85, VILLA_UF_Y + 2.48, 497.0, warmCoveMat, {
    castShadow: false,
  });

  // Hanging 1980s Designer Blazers, Shirts & Dresses on Brass Rod
  wbUf.addStaticGeometry(new THREE.CylinderGeometry(0.02, 0.02, 6.6, 8), goldTrimMat, 129.72, VILLA_UF_Y + 2.12, 497.0, {
    rotX: Math.PI * 0.5,
    castShadow: false,
    tier: 'detail',
  });
  const garmentColors = [0xf5efe6, 0xff4f9a, 0x28c4d8, 0xff7b4d, 0x1e2230, 0xfacc15, 0xa855f7, 0x34d399];
  garmentColors.forEach((hex, idx) => {
    wbUf.addBox(
      0.32,
      0.96,
      0.2,
      129.74,
      VILLA_UF_Y + 1.56,
      494.1 + idx * 0.82,
      getSolidMaterial(hex, 0.74),
      { castShadow: false, tier: 'detail' }
    );
  });

  // Central Tufted Velvet Dressing Ottoman Island
  wbUf.placeBoxOn(1.15, 0.46, 2.1, 133.2, VILLA_UF_Y, 496.9, creamSofaMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-closet-ottoman',
  });

  // FULL-LENGTH REAL-TIME WEBGL MIRROR on East Closet Wall (x = 137.62, z = 496.9, facing West -X!)
  const mirrorX = 137.58;
  const mirrorY = VILLA_UF_Y + 1.42;
  const mirrorZ = 496.9;
  const mirrorW = 2.2;
  const mirrorH = 2.62;

  const reflector = new Reflector(new THREE.PlaneGeometry(mirrorW, mirrorH), {
    clipBias: 0.004,
    textureWidth: 512,
    textureHeight: 512,
    color: 0xdbe2ec,
  });
  reflector.position.set(mirrorX - 0.04, mirrorY, mirrorZ);
  reflector.rotation.y = -Math.PI * 0.5; // Facing West (-X) toward the walk-in closet!
  reflector.visible = false;
  markAuditSkip(reflector);
  upperInteriorGroup.add(reflector);

  // Mirror metallic fallback plate + stepped gold frame + vertical vanity light strips
  wbUf.addBox(0.04, mirrorH, mirrorW, mirrorX, mirrorY, mirrorZ, shared.chrome, {
    castShadow: false,
    tag: 'villa-mirror-backing',
  });
  wbUf.addBox(0.06, mirrorH - 0.16, 0.06, mirrorX - 0.04, mirrorY, mirrorZ - mirrorW * 0.5 - 0.14, warmCoveMat, {
    castShadow: false,
  });
  wbUf.addBox(0.06, mirrorH - 0.16, 0.06, mirrorX - 0.04, mirrorY, mirrorZ + mirrorW * 0.5 + 0.14, warmCoveMat, {
    castShadow: false,
  });

  ctx.interactables.push({
    id: 'villa-walkin-wardrobe-mirror',
    label: '[F] Begehbarer Kleiderschrank & Spiegel öffnen',
    position: new THREE.Vector3(135.4, VILLA_UF_Y + 1.0, mirrorZ),
    radius: 3.0,
    onInteract: () => ctx.onOpenWardrobe(),
  });

    // 4. High-Detail En-Suite Carrara Marble Ocean-View Spa Bathroom
    buildCliffVillaSpaBath({
      wbUf,
      interactables: ctx.interactables,
    onHealAtVilla: ctx.onHealAtVilla,
  });

  // 5. 1st-Floor Panoramic Balcony Lounge Seats (East & South Ocean Overlook)
  wbUf.placeBoxOn(0.88, 0.42, 0.88, 150.3, VILLA_UF_Y, 506.5, creamSofaMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-balcony-chair-e',
  });
  wbUf.placeBoxOn(0.88, 0.42, 0.88, 144.2, VILLA_UF_Y, 524.6, creamSofaMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-balcony-chair-s',
  });
  ctx.interactables.push(
    {
      id: 'villa-balcony-seat-east',
      label: '[F] Hinsetzen — Panoramabalkon (Ozeanblick)',
      position: new THREE.Vector3(150.3, VILLA_UF_Y + 0.6, 506.5),
      radius: 1.9,
      seat: {
        seatPosition: new THREE.Vector3(150.3, VILLA_UF_Y, 506.5),
        facingYaw: Math.PI * 0.5,
        exitPosition: new THREE.Vector3(149.2, VILLA_UF_Y, 506.5),
      },
    },
    {
      id: 'villa-balcony-seat-south',
      label: '[F] Hinsetzen — Panoramabalkon (Klippen- & Poolblick)',
      position: new THREE.Vector3(144.2, VILLA_UF_Y + 0.6, 524.6),
      radius: 1.9,
      seat: {
        seatPosition: new THREE.Vector3(144.2, VILLA_UF_Y, 524.6),
        facingYaw: 0,
        exitPosition: new THREE.Vector3(144.2, VILLA_UF_Y, 523.4),
      },
    }
  );

  wbUf.flush();

  // ==========================================================================
  // C. SHOWCASE CAMERA PRESETS & PORTAL / MIRROR / TV RUNTIME GATING
  // ==========================================================================
  const wardrobePreset: SafeSpaceCameraPreset = {
    playerPos: new THREE.Vector3(135.55, VILLA_UF_Y, mirrorZ),
    playerYaw: Math.PI * 0.5, // Facing East (+X) straight into the full-length Villa mirror!
    cameraPos: new THREE.Vector3(133.65, VILLA_UF_Y + 1.54, mirrorZ + 1.25),
    cameraLookAt: new THREE.Vector3(mirrorX - 0.04, VILLA_UF_Y + 1.26, mirrorZ - 0.05),
  };

  const weaponsPreset = studyVault.weaponsPreset;

  const tvPreset = lounge.tvPreset;

  let onMirrorBeforeRender: (() => void) | null = null;
  let onMirrorAfterRender: (() => void) | null = null;
  const baseReflectorBefore = reflector.onBeforeRender;
  reflector.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    onMirrorBeforeRender?.();
    baseReflectorBefore.call(reflector, renderer, scene, camera, geometry, material, group);
    onMirrorAfterRender?.();
  };

  const villaCenterX = (VILLA_MIN_X + VILLA_LANAI_MAX_X) * 0.5;
  const villaCenterZ = (VILLA_MIN_Z + VILLA_LANAI_MAX_Z) * 0.5;

  const shouldShowGround = (p: THREE.Vector3): boolean => {
    const dx = p.x - villaCenterX;
    const dz = p.z - villaCenterZ;
    return dx * dx + dz * dz <= 64 * 64;
  };

  const shouldShowUpper = (p: THREE.Vector3): boolean => {
    const dx = p.x - villaCenterX;
    const dz = p.z - villaCenterZ;
    const d2 = dx * dx + dz * dz;
    return d2 <= 46 * 46 || (p.y >= VILLA_GF_Y + 2.0 && d2 <= 68 * 68);
  };

  return {
    groundInteriorGroup,
    upperInteriorGroup,
    tv: lounge.tv,
    wardrobePreset,
    weaponsPreset,
    tvPreset,
    wallSafe: studyVault.wallSafe,
    setMirrorRenderHooks(onBefore: () => void, onAfter: () => void): void {
      onMirrorBeforeRender = onBefore;
      onMirrorAfterRender = onAfter;
    },
    shouldShowGround,
    shouldShowUpper,
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      const insideVillaFootprint =
        playerPos.x >= VILLA_MIN_X - 1.5 &&
        playerPos.x <= VILLA_MAX_X + 2.5 &&
        playerPos.z >= VILLA_MIN_Z - 1.5 &&
        playerPos.z <= VILLA_MAX_Z + 3.5;

      const inUpperFloor =
        insideVillaFootprint &&
        playerPos.y >= VILLA_UF_Y - 1.2 &&
        playerPos.y <= VILLA_UF_CEIL_Y + 1.0;

      const inGroundLounge =
        insideVillaFootprint &&
        playerPos.y >= VILLA_GF_Y - 0.8 &&
        playerPos.y < VILLA_UF_Y - 0.4;

      reflector.visible = inUpperFloor;
      lounge.update(elapsed, dt, inGroundLounge);
    },
  };
}
