import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  GrabbableProp,
  SupermarketCheckoutHandle,
  WorldZoneVolume,
} from '../../types';
import { addRusticatedPilaster, addSlopedCanopyAwning } from '../kit/ArchitectureKit';
import { WorldBuilder } from '../kit/BuildKit';
import { createCharacter, type AnimatedCharacter } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getFloorTileTexture,
  getSharedMaterials,
  getSolidMaterial,
  getStuccoTexture,
} from '../kit/MaterialLibrary';
import {
  buildSupermarketCeilingAndBranding,
  buildSupermarketCheckout,
  buildSupermarketExteriorProps,
  buildSupermarketGondolas,
  buildSupermarketSouthWall,
  buildSupermarketWestWall,
  type SupermarketLayoutBounds,
} from './SupermarketFurnishings';
import { buildSupermarketCheckoutInteractive } from './SupermarketCheckout';
import {
  create247AwningTexture,
  create247PromoPosterTexture,
  create247WindowBadgeTexture,
  createEntranceMatTexture,
  createOpen24NeonTexture,
  createStarInlayTexture,
} from './SupermarketTextures';

export interface Supermarket247Context {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  grabbables?: GrabbableProp[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
}

export interface Supermarket247Options {
  minX: number;
  frontX: number;
  z0: number;
  z1: number;
  baseY: number;
}

export interface Supermarket247Handle {
  readonly interiorGroup: THREE.Group;
  readonly checkout: SupermarketCheckoutHandle;
  update(elapsed: number, dt?: number): void;
}

/**
 * Builds the detailed walkable 24/7 Supermarket (exterior facade, sidewalk props,
 * suspended ceiling, beverage cooler wall, stocked grocery gondolas, coffee/donut/hot-dog bar,
 * checkout counter with slushie machine & ammo/medkit cabinet, and animated staff/shoppers).
 */
export function buildSupermarket247(
  ctx: Supermarket247Context,
  opts: Supermarket247Options
): Supermarket247Handle {
  const { minX, frontX, z0, z1, baseY } = opts;
  const zMid = (z0 + z1) * 0.5;
  const wZ = z1 - z0;
  const interiorMinX = frontX - 13.5;
  const rearDepthX = interiorMinX - minX;
  const rearMidX = (minX + interiorMinX) * 0.5;
  const floorY = baseY + 0.06;
  const ceilY = baseY + 4.34;
  const wallH = ceilY - floorY;
  const shopDepth = frontX - interiorMinX;
  const shopMidX = (interiorMinX + frontX) * 0.5;

  const kit = new WorldBuilder(ctx, 'Supermarket-247');
  const intKit = new WorldBuilder(ctx, 'Supermarket-247:Interior', kit.group);
  const mats = getSharedMaterials();
  const npcs: AnimatedCharacter[] = [];

  // Smooth 3rd-person indoor camera framing
  ctx.cameraZones?.push({
    id: 'supermarket-247',
    minX: interiorMinX - 0.2,
    maxX: frontX + 0.1,
    minZ: z0 - 0.2,
    maxZ: z1 + 0.2,
    maxPlayerY: ceilY - 0.25,
    distance: 2.35,
    height: 1.66,
    maxCamY: ceilY - 0.72,
    yLift: 0.14,
    blendSpeed: 8.0,
    minClipDist: 0.65,
    clipPad: 0.28,
  });

  // Solid rear building core
  kit.placeBoxOn(rearDepthX, 8.92, wZ, rearMidX, baseY, zMid, [
    mats.creamStucco, mats.creamStucco, mats.roof, mats.roof, mats.creamStucco, mats.creamStucco,
  ], { collidePlayer: true, cameraBlock: true, tag: 'kiosk-rear-core' });

  // Upper 2nd-story limestone shell, cornice & recessed windows
  const upperH = 8.92 - (ceilY - baseY) - 0.08;
  const limestoneMat = createWallMaterial({ map: getStuccoTexture('#dfd8c8', 5124, 3, 2), roughness: 0.72 });
  const plinthMat = getSolidMaterial(0x8d887e, 0.8, 0.04);
  kit.placeBoxOn(shopDepth, upperH, wZ, shopMidX, ceilY + 0.08, zMid, [
    limestoneMat, limestoneMat, mats.roof, mats.roof, limestoneMat, limestoneMat,
  ], { collidePlayer: true, cameraBlock: true, tag: 'kiosk-upper-roof' });
  kit.placeBoxOn(shopDepth + 0.28, 0.28, wZ + 0.28, shopMidX, baseY + 8.92, zMid, limestoneMat, {
    collidePlayer: true,
    castShadow: false,
    tag: 'kiosk-roof-cap',
  });

  for (let i = 0; i < 4; i++) {
    kit.addRecessedWindow({
      x: frontX,
      y: ceilY + 0.08 + upperH * 0.5 + 0.35,
      z: z0 + 2.4 + i * 3.7,
      width: 2.34,
      height: 1.8,
      facing: '+X',
      frameMat: mats.whiteTrim,
      glassMat: mats.darkWindowGlass,
    });
  }

  // Interior walls, floor slab & ceiling slab
  const storeWallMat = createWallMaterial({
    color: 0xeae8e1,
    emissive: 0xfff5e0,
    emissiveIntensity: 0.26,
    roughness: 0.72,
  });
  kit.placeBoxOn(shopDepth, wallH, 0.5, shopMidX, floorY, z0 + 0.25, storeWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'kiosk-wall-n',
  });
  kit.placeBoxOn(shopDepth, wallH, 0.5, shopMidX, floorY, z1 - 0.25, storeWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'kiosk-wall-s',
  });
  kit.placeBoxOn(0.4, wallH, wZ - 0.8, interiorMinX + 0.2, floorY, zMid, storeWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'kiosk-wall-back',
  });

  const kioskFloorMat = createWallMaterial({
    map: getFloorTileTexture('#e4e6e8', '#cfd5db', 10, 12),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.55,
  });
  kit.addInteriorSlab(shopDepth - 0.2, 0.06, wZ - 0.6, shopMidX, baseY, zMid, kioskFloorMat, true, 'kiosk-floor');
  const kioskCeilMat = createWallMaterial({
    color: 0xf4f5f7,
    emissive: 0xfffaf0,
    emissiveIntensity: 0.28,
    roughness: 0.8,
  });
  kit.placeBoxOn(shopDepth - 0.2, 0.14, wZ - 0.6, shopMidX, ceilY - 0.14, zMid, kioskCeilMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
    tag: 'kiosk-ceil',
  });

  // Stepped Rusticated Limestone Pilasters + Conduit Box
  for (const pz of [z0 + 0.75, z1 - 0.75]) {
    addRusticatedPilaster(kit, {
      x: frontX - 0.35,
      baseY,
      floorY,
      height: wallH,
      z: pz,
      stoneMat: limestoneMat,
      plinthMat,
    });
  }
  kit.addBox(0.14, 0.24, 0.18, frontX + 0.18, baseY + 0.95, z1 - 0.75, mats.chrome, { castShadow: false });
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.025, 0.025, 3.2, 6),
    mats.darkMetal,
    frontX + 0.16,
    baseY + 2.55,
    z1 - 0.75,
    { castShadow: false }
  );

  // Storefront Display Windows + 4 Custom 24/7 Promo Posters + Glowing "OPEN 24 HOURS" Neon Sign
  const badgeTex = create247WindowBadgeTexture();
  const badgeMat = new THREE.MeshStandardMaterial({
    map: badgeTex,
    emissive: 0xffffff,
    emissiveMap: badgeTex,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const greenStripMat = getSolidMaterial(0x15803d, 0.45, 0.04);
  const open24Mat = createNeonMaterial(0xffffff, 1.45, createOpen24NeonTexture(), true);

  const bayCenters = [z0 + 3.85, z1 - 3.85];
  bayCenters.forEach((bayZ, bayIdx) => {
    kit.placeBoxOn(0.28, 0.82, 4.7, frontX - 0.08, floorY, bayZ, mats.darkMetal, {
      collidePlayer: true,
      cameraBlock: true,
    });
    kit.placeBoxOn(0.08, 2.75, 4.5, frontX - 0.08, floorY + 0.82, bayZ, mats.glass, {
      castShadow: false,
      receiveShadow: false,
      collidePlayer: true,
      tag: 'kiosk-window',
    });
    kit.placeBoxOn(0.22, wallH, 0.22, frontX - 0.08, floorY, bayZ - 2.3, mats.darkMetal, { castShadow: false });
    kit.placeBoxOn(0.22, wallH, 0.22, frontX - 0.08, floorY, bayZ + 2.3, mats.darkMetal, { castShadow: false });
    kit.addBox(0.12, 0.16, 4.45, frontX - 0.03, floorY + 1.25, bayZ, greenStripMat, { castShadow: false });
    kit.addBox(0.1, 0.65, 1.35, frontX - 0.02, floorY + 3.12, bayZ, badgeMat, { castShadow: false });

    // Custom 24/7 supermarket promotional posters inside each window bay
    const offsets = [-1.15, 1.15];
    offsets.forEach((po, pIdx) => {
      const pMat = new THREE.MeshStandardMaterial({
        map: create247PromoPosterTexture(bayIdx * 2 + pIdx),
        roughness: 0.48,
      });
      kit.addBox(0.08, 1.22, 0.96, frontX - 0.24, floorY + 2.02, bayZ + po, mats.whiteTrim, { castShadow: false });
      kit.addBox(0.04, 1.12, 0.86, frontX - 0.19, floorY + 2.02, bayZ + po, pMat, { castShadow: false });
    });
  });

  // Glowing "OPEN 24 HOURS" Neon Sign hanging in the North display window
  const openSignMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 1.12), open24Mat);
  openSignMesh.position.set(frontX - 0.22, floorY + 2.18, bayCenters[0]);
  kit.group.add(openSignMesh);

  // Center Entrance Header + Automatic Sliding Glass Doors + Motion Sensor + Entrance Floor Mat
  kit.addBox(0.28, 0.96, 3.8, frontX - 0.08, floorY + 3.66, zMid, mats.darkMetal, { castShadow: false });
  kit.addBox(0.1, 0.72, 1.55, frontX + 0.06, floorY + 3.66, zMid, badgeMat, { castShadow: false });
  // Motion sensor pod with green status LED
  kit.addBox(0.14, 0.12, 0.42, frontX + 0.08, floorY + 3.24, zMid, mats.darkMetal, { castShadow: false });
  kit.addBox(0.04, 0.03, 0.04, frontX + 0.15, floorY + 3.22, zMid, createNeonMaterial(0x22c55e, 1.6), {
    castShadow: false,
  });

  for (const side of [-1, 1]) {
    const dz = zMid + side * 1.52;
    kit.placeBoxOn(0.08, 3.1, 0.68, frontX - 0.22, floorY, dz, mats.glass, { castShadow: false });
    kit.placeBoxOn(0.1, 3.1, 0.08, frontX - 0.22, floorY, dz - side * 0.34, mats.chrome, { castShadow: false });
    kit.addBox(0.14, 0.55, 0.05, frontX - 0.14, floorY + 1.25, dz - side * 0.24, greenStripMat, { castShadow: false });
  }
  kit.placeBoxOn(0.85, 0.06, 3.6, frontX + 0.3, baseY, zMid, mats.whiteTrim, {
    collidePlayer: true,
    tag: 'kiosk-threshold',
  });

  // Ribbed Welcome 24/7 entrance floor mat (inside doorway, +0.02m anti-Z-fighting offset)
  const matTex = createEntranceMatTexture();
  const matMaterial = new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.92 });
  kit.addFloorDecal(1.6, 2.2, frontX - 1.15, floorY, zMid, matMaterial);

  // Wide Green 24/7 Sloped Awning via ArchitectureKit
  const awning247Tex = create247AwningTexture();
  const awning247Mat = createWallMaterial({
    map: awning247Tex,
    emissive: 0xd9ffe8,
    emissiveMap: awning247Tex,
    emissiveIntensity: 0.34,
    roughness: 0.65,
  });
  const awningTopGreen = getSolidMaterial(0x198249, 0.76, 0.04);
  addSlopedCanopyAwning(kit, {
    wallX: frontX,
    ceilY,
    centerZ: zMid,
    widthZ: wZ - 0.4,
    topMat: awningTopGreen,
    fasciaMat: awning247Mat,
  });

  // Interior & Exterior 3D Furnishings
  const bounds: SupermarketLayoutBounds = {
    interiorMinX,
    frontX,
    z0,
    z1,
    zMid,
    baseY,
    floorY,
    ceilY,
  };
  const cctvLedMat = buildSupermarketCeilingAndBranding(intKit, bounds);
  buildSupermarketWestWall(intKit, bounds);
  buildSupermarketGondolas(intKit, bounds);
  buildSupermarketSouthWall(intKit, bounds);
  const { slushRedMat, slushBlueMat } = buildSupermarketCheckout(intKit, bounds);
  const checkout = buildSupermarketCheckoutInteractive({
    parent: intKit.group,
    grabbables: ctx.grabbables,
    bounds,
  });
  buildSupermarketExteriorProps(kit, bounds);

  // Staff Cashier + 2 Browsing Shopper NPCs
  const chkX = frontX - 3.6;
  const chkZ = z0 + 2.25;
  npcs.push(
    createCharacter(intKit.group, {
      x: chkX + 0.15,
      y: floorY,
      z: chkZ - 0.95,
      yaw: 0,
      shirtHex: 0xf1f5f9,
      pantsHex: 0x1e293b,
      skinHex: 0xc98c68,
      hairHex: 0x1e1612,
      hasApron: true,
      apronHex: 0x15803d,
      phase: 3.7,
    }),
    // Shopper browsing the cold drinks cooler on the West wall
    createCharacter(intKit.group, {
      x: interiorMinX + 2.25,
      y: floorY,
      z: zMid + 1.05,
      yaw: -Math.PI * 0.5,
      shirtHex: 0xf472b6,
      pantsHex: 0x1e3a8a,
      skinHex: 0xdca583,
      hairHex: 0x4a3220,
      hasGlasses: true,
      behavior: 'idleStanding',
      phase: 1.4,
    }),
    // Shopper checking out the Coffee & Donut bar on the South wall
    createCharacter(intKit.group, {
      x: interiorMinX + 6.55,
      y: floorY,
      z: z1 - 2.05,
      yaw: 0,
      shirtHex: 0x38bdf8,
      pantsHex: 0x334155,
      skinHex: 0x8d5a3b,
      hairHex: 0x141210,
      capHex: 0xeab308,
      behavior: 'idleStanding',
      phase: 5.1,
    })
  );

  // Walk-of-Fame Star Inlays on Ocean Drive sidewalk
  const starMat = new THREE.MeshStandardMaterial({
    map: createStarInlayTexture(),
    transparent: true,
    roughness: 0.65,
  });
  for (const sz of [zMid - 2.6, zMid + 2.6]) {
    kit.addFloorDecal(1.7, 1.7, frontX + 3.2, baseY, sz, starMat);
  }

  kit.flush();
  intKit.flush();

  return {
    interiorGroup: intKit.group,
    checkout,
    update(elapsed: number, dt = 0.016): void {
      open24Mat.emissiveIntensity = 1.45 + Math.sin(elapsed * 2.8 + 0.9) * 0.14;
      if (!intKit.group.visible) return;
      // Slow CCTV recording LED blink
      cctvLedMat.emissiveIntensity = Math.sin(elapsed * 3.4) > 0.15 ? 1.85 : 0.18;
      // Gentle neon slushie swirl shimmer
      slushRedMat.emissiveIntensity = 0.68 + Math.sin(elapsed * 2.1) * 0.08;
      slushBlueMat.emissiveIntensity = 0.68 + Math.cos(elapsed * 2.3) * 0.08;
      checkout.update(elapsed, dt);
      for (const npc of npcs) {
        npc.update(elapsed);
      }
    },
  };
}
