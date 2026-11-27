import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, DrivableVesselSpec } from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  CARGO_SHIP_BEAM_X,
  CARGO_SHIP_CENTER_X,
  CARGO_SHIP_CENTER_Z,
  CARGO_SHIP_DECK_Y,
  CARGO_SHIP_LENGTH_Z,
  MAIN_MARINA_PIER_DECK_Y,
  MAIN_MARINA_PIER_HALF_W,
  MAIN_MARINA_PIER_Z,
  PONTOON_ZS,
  SUPERYACHT_BEAM_Z,
  SUPERYACHT_BRIDGE_DECK_Y,
  SUPERYACHT_CENTER_X,
  SUPERYACHT_CENTER_Z,
  SUPERYACHT_LENGTH_X,
  SUPERYACHT_MAIN_DECK_Y,
  SUPERYACHT_SUN_DECK_Y,
  WATER_Y,
} from './HarborLayout';
import {
  getContainerBumpTexture,
  getContainerDoorTexture,
  getContainerSideTexture,
  getDetailedYachtTeakTextures,
  getHelipadDecalTexture,
  getSailclothTexture,
  getVesselNameplateTexture,
} from './HarborTextures';
import { createLoftedDeckGeometry, createLoftedHullGeometry } from './NavalHullGeometry';

export const SUPERYACHT_GANGWAY_X = 169.5;
export const SUPERYACHT_GANGWAY_HALF_W = 1.15;

export interface HarborVesselsHandle {
  readonly vessels: readonly DrivableVesselSpec[];
  update(elapsed: number): void;
}

function createTeakMaterial(repeatX = 5, repeatY = 2): THREE.MeshStandardMaterial {
  const t = getDetailedYachtTeakTextures(repeatX, repeatY);
  return createWallMaterial({
    map: t.map,
    roughnessMap: t.roughnessMap,
    bumpMap: t.bumpMap,
    bumpScale: 0.016,
    roughness: 0.62,
    metalness: 0.04,
  });
}

function createIsoContainerMaterials(
  baseHex: string,
  brand: string,
  accentHex = '#f8fafc'
): THREE.Material[] {
  const sideTex = getContainerSideTexture(baseHex, brand, accentHex);
  const bumpTex = getContainerBumpTexture();
  const doorTex = getContainerDoorTexture(baseHex);

  const sideMat = createWallMaterial({
    map: sideTex,
    bumpMap: bumpTex,
    bumpScale: 0.032,
    roughness: 0.64,
    metalness: 0.28,
  });
  const doorMat = createWallMaterial({
    map: doorTex,
    roughness: 0.62,
    metalness: 0.3,
  });
  const roofMat = createWallMaterial({
    color: baseHex,
    bumpMap: bumpTex,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.25,
  });

  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  return [sideMat, sideMat, roofMat, roofMat, sideMat, doorMat];
}

function addLifebuoy(
  wb: WorldBuilder,
  x: number,
  y: number,
  z: number,
  rotY: number
): void {
  const orangeMat = getSolidMaterial(0xf97316, 0.45, 0.05);
  const whiteMat = getSolidMaterial(0xf8fafc, 0.5, 0.05);
  const ring = new THREE.TorusGeometry(0.32, 0.075, 8, 18);
  wb.addStaticGeometry(ring, orangeMat, x, y, z, { rotY, castShadow: false });
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const band = new THREE.TorusGeometry(0.32, 0.08, 8, 6, 0.28);
    band.rotateZ(ang - 0.14);
    wb.addStaticGeometry(band, whiteMat, x, y, z, { rotY, castShadow: false });
  }
}

// ============================================================================
// 1. Walkable & Drivable 44m Luxury Superyacht ("MY PALM ROYALE")
// ============================================================================

interface BuiltSuperyacht {
  pivot: THREE.Group;
  radar: THREE.Group;
  setMooredAtHome: (moored: boolean) => void;
}

function buildSuperyacht(ctx: BuildKitContext): BuiltSuperyacht {
  const startColliderIdx = ctx.colliders.length;
  const wb = new WorldBuilder(ctx, 'SuperyachtPalmRoyale');
  const mooringWb = new WorldBuilder(ctx, 'SuperyachtMooringGangway');
  const shared = getSharedMaterials();

  const hullWhiteMat = createWallMaterial({ color: 0xf7f9fc, roughness: 0.22, metalness: 0.14 });
  const hullNavyMat = getSolidMaterial(0x10233f, 0.32, 0.2);
  const darkFashionMat = getSolidMaterial(0x18202c, 0.25, 0.38);
  const teakMat = createTeakMaterial(7, 2.5);
  const teakCapMat = getSolidMaterial(0x9a6b3e, 0.52, 0.05);
  const cushionMat = getSolidMaterial(0xf4efe6, 0.62, 0.02);
  const pillowAquaMat = getSolidMaterial(0x2dd4bf, 0.55, 0.04);
  const turquoiseTrimMat = getSolidMaterial(0x14b8a6, 0.32, 0.18);
  const marbleBarMat = createWallMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.12 });
  const jacuzziWaterMat = createWallMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.33,
    roughness: 0.12,
  });
  const helipadMat = createWallMaterial({ map: getHelipadDecalTexture(), roughness: 0.58 });
  const nameplateMat = createWallMaterial({
    map: getVesselNameplateTexture('MY PALM ROYALE', 'PALM CITY · YACHT CLUB', '#10233f', '#f8fafc'),
    roughness: 0.3,
  });
  const aquaNeonMat = createNeonMaterial(0x2cf6ff, 1.65);
  const warmSoffitMat = createNeonMaterial(0xffe4b5, 1.45);
  const portLightMat = createNeonMaterial(0xff2e4c, 1.95);
  const starboardLightMat = createNeonMaterial(0x22ff88, 1.95);

  const cx = SUPERYACHT_CENTER_X; // 184.0
  const cz = SUPERYACHT_CENTER_Z; // -176.15
  const halfBeam = SUPERYACHT_BEAM_Z * 0.5; // 4.8
  const sternX = cx - SUPERYACHT_LENGTH_X * 0.5; // 162.0

  // --- Smooth Lofted Naval Superyacht Hull (bow pointing +X = 206.0) ---
  const loftedUpperHull = createLoftedHullGeometry({
    length: 44.2,
    beam: SUPERYACHT_BEAM_Z,
    keelY: WATER_Y - 0.15,
    sheerY: SUPERYACHT_MAIN_DECK_Y + 0.16,
    bowSheerLift: 0.95,
    sternSheerLift: 0.08,
    transomWidthRatio: 0.84,
    style: 'yacht',
    closeDeck: false,
  });
  wb.addStaticGeometry(loftedUpperHull, hullWhiteMat, cx + 0.3, 0, cz, {
    rotY: Math.PI * 0.5,
    cameraBlock: true,
    tag: 'lofted-superyacht-hull',
  });

  // Underwater dark navy antifouling hull boot-top
  const loftedLowerHull = createLoftedHullGeometry({
    length: 42.6,
    beam: SUPERYACHT_BEAM_Z * 0.97,
    keelY: WATER_Y - 1.15,
    sheerY: WATER_Y + 0.42,
    bowSheerLift: 0.18,
    sternSheerLift: 0.04,
    transomWidthRatio: 0.82,
    style: 'yacht',
    closeDeck: false,
  });
  wb.addStaticGeometry(loftedLowerHull, hullNavyMat, cx - 0.1, 0, cz, {
    rotY: Math.PI * 0.5,
    castShadow: false,
    tag: 'lofted-superyacht-underbody',
  });

  // Solid invisible AABB hull core collider so players & swimmers collide cleanly
  wb.addCollider({
    minX: 163.8,
    maxX: 204.2,
    minY: WATER_Y - 1.0,
    maxY: SUPERYACHT_MAIN_DECK_Y - 0.05,
    minZ: cz - halfBeam + 0.25,
    maxZ: cz + halfBeam - 0.25,
    tag: 'superyacht-hull-core',
  });

  // Stainless steel rub-rail & recessed VIP guest cabin hull windows along port & starboard
  for (const side of [-1, 1]) {
    wb.addBox(
      31.0,
      0.09,
      0.14,
      179.5,
      SUPERYACHT_MAIN_DECK_Y + 0.12,
      cz + side * (halfBeam - 0.02),
      shared.chrome,
      { castShadow: false, tag: 'rub-rail' }
    );
    for (let px = 167.5; px <= 191.5; px += 3.0) {
      const taperZ = px > 188 ? (px - 188) * 0.09 : 0;
      const wz = cz + side * (halfBeam - 0.18 - taperZ);
      wb.addBox(1.45, 0.46, 0.12, px, 0.22, wz, darkFashionMat, { castShadow: false });
      wb.addBox(1.28, 0.34, 0.15, px, 0.22, wz, shared.darkWindowGlass, { castShadow: false });
    }
    // Polished stainless Admiralty bow anchors in recessed hawse pockets (x = 200.6)
    const az = cz + side * 2.15;
    wb.addBox(0.95, 0.65, 0.16, 200.6, 0.92, az, darkFashionMat, { castShadow: false });
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8),
      shared.chrome,
      200.6,
      0.85,
      az + side * 0.12,
      { rotZ: 0.45 }
    );
    wb.addBox(0.55, 0.14, 0.12, 200.4, 0.56, az + side * 0.14, shared.chrome, {
      castShadow: false,
    });
  }

  // --- Stern Teak Swim Platform, Twin Transom Stairs & Parked 80s Jet-Ski ---
  const swimY = WATER_Y + 0.62; // -0.83m
  wb.placeBoxOn(3.1, 0.48, SUPERYACHT_BEAM_Z - 1.1, 161.8, swimY - 0.48, cz, teakMat, {
    collidePlayer: true,
    tag: 'swim-platform',
  });
  wb.addBox(0.12, 0.1, SUPERYACHT_BEAM_Z - 1.6, sternX - 1.65, WATER_Y + 0.08, cz, aquaNeonMat, {
    castShadow: false,
    tag: 'stern-underwater-neon',
  });
  wb.addBox(0.08, 0.68, 3.8, 163.55, 0.42, cz, nameplateMat, {
    castShadow: false,
    tag: 'stern-nameplate',
  });

  // Twin transom staircases connecting Swim Platform (-0.83) up to Main Deck (1.08)
  for (const side of [-1, 1]) {
    wb.addStairs({
      x: 162.85,
      z: cz + side * 3.15,
      climbDir: '+X',
      fromY: swimY,
      toY: SUPERYACHT_MAIN_DECK_Y,
      width: 1.15,
      totalDepth: 1.9,
      stepMat: teakMat,
      lipMat: shared.chrome,
      tag: 'transom-stairs',
    });
  }

  // Parked 1986 "WaveRunner" Personal Watercraft / Jet-Ski on teak chocks at center of swim platform!
  wb.placeBoxOn(0.85, 0.36, 2.35, 161.55, swimY + 0.08, cz, hullWhiteMat, {
    collidePlayer: true,
    tag: 'jetski-hull',
  });
  wb.addBox(0.88, 0.12, 2.25, 161.55, swimY + 0.34, cz, pillowAquaMat, { castShadow: false });
  wb.placeBoxOn(0.46, 0.28, 0.95, 161.55, swimY + 0.45, cz - 0.2, getSolidMaterial(0xff3e9d, 0.4, 0.1));
  wb.placeBoxOn(0.55, 0.26, 0.14, 161.55, swimY + 0.62, cz + 0.42, shared.darkMetal);

  // --- Stationary Pier-to-Yacht Gangway & Mooring Hawsers (hidden when Superyacht sails out!) ---
  const pierSouthZ = MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W; // -181.8
  mooringWb.addStairs({
    x: SUPERYACHT_GANGWAY_X,
    z: pierSouthZ - 0.25,
    climbDir: '+Z',
    fromY: MAIN_MARINA_PIER_DECK_Y,
    toY: SUPERYACHT_MAIN_DECK_Y,
    width: SUPERYACHT_GANGWAY_HALF_W * 2,
    totalDepth: 1.55,
    stepMat: teakMat,
    lipMat: shared.chrome,
    tag: 'superyacht-gangway',
  });
  for (const sx of [-1, 1]) {
    const gx = SUPERYACHT_GANGWAY_X + sx * (SUPERYACHT_GANGWAY_HALF_W + 0.06);
    mooringWb.addBox(0.06, 0.96, 1.75, gx, MAIN_MARINA_PIER_DECK_Y + 0.78, pierSouthZ + 0.52, shared.chrome, {
      collidePlayer: true,
      tag: 'gangway-rail',
    });
    for (const postOff of [-0.65, 0, 0.65]) {
      mooringWb.placeBoxOn(
        0.045,
        0.95,
        0.045,
        gx,
        MAIN_MARINA_PIER_DECK_Y + 0.25,
        pierSouthZ + 0.52 + postOff,
        shared.chrome,
        { castShadow: false }
      );
    }
  }

  // Heavy mooring hawsers tying Superyacht port cleats to Main Marina Pier bollards
  const ropeMat = getSolidMaterial(0x1e2430, 0.88, 0.05);
  for (const mx of [165.5, 176.0, 189.0, 198.5]) {
    mooringWb.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6),
      ropeMat,
      mx,
      0.86,
      pierSouthZ + 0.65,
      { rotX: 0.28, castShadow: false }
    );
  }
  mooringWb.flush();

  // --- DECK 1: Walkable Burmese Teak Main Deck (y = 1.08, x = 163.8 .. 202.2) ---
  const mainDeckSlabBottom = SUPERYACHT_MAIN_DECK_Y - 0.24;
  wb.placeBoxOn(
    36.8,
    0.24,
    SUPERYACHT_BEAM_Z - 0.4,
    182.2,
    mainDeckSlabBottom,
    cz,
    teakMat,
    { collidePlayer: true, cameraBlock: true, tag: 'main-deck' }
  );
  // Tapered foredeck walk slab inside bow flare (x = 200.6 .. 203.2)
  wb.placeBoxOn(2.6, 0.24, 4.6, 201.9, mainDeckSlabBottom, cz, teakMat, {
    collidePlayer: true,
    tag: 'main-deck-bow',
  });

  // Main Salon Superstructure with 80s swept fashion plates & structural mullions (x = 174.4 .. 191.4)
  const salonW = 17.0;
  const salonD = SUPERYACHT_BEAM_Z - 3.4; // 6.2m -> leaves 1.7m wide port & starboard walkways!
  const salonH = SUPERYACHT_BRIDGE_DECK_Y - 0.26 - SUPERYACHT_MAIN_DECK_Y; // 2.62m
  wb.placeBoxOn(salonW - 1.2, salonH, salonD, 182.3, SUPERYACHT_MAIN_DECK_Y, cz, hullWhiteMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'main-salon',
  });
  // Raked forward salon front bulkhead
  wb.addStaticGeometry(
    new THREE.BoxGeometry(1.6, salonH + 0.1, salonD - 0.1),
    hullWhiteMat,
    190.6,
    SUPERYACHT_MAIN_DECK_Y + salonH * 0.48,
    cz,
    { rotZ: 0.32, cameraBlock: true, tag: 'salon-raked-front' }
  );

  for (const side of [-1, 1]) {
    const winZ = cz + side * (salonD * 0.5 + 0.04);
    wb.addBox(14.2, 1.32, 0.08, 182.3, SUPERYACHT_MAIN_DECK_Y + 1.46, winZ, shared.darkWindowGlass, {
      castShadow: false,
    });
    // Vertical white mullions & black 80s accent stripe
    for (let mx = 176.0; mx <= 188.5; mx += 2.5) {
      wb.addBox(0.18, 1.38, 0.12, mx, SUPERYACHT_MAIN_DECK_Y + 1.46, winZ, hullWhiteMat, {
        castShadow: false,
      });
    }
    // Angled 80s Benetti aft fashion plate strut
    wb.addStaticGeometry(
      new THREE.BoxGeometry(1.4, salonH + 0.25, 0.16),
      hullWhiteMat,
      174.6,
      SUPERYACHT_MAIN_DECK_Y + salonH * 0.5,
      cz + side * (salonD * 0.5 + 0.08),
      { rotZ: -0.35 }
    );
    addLifebuoy(wb, 175.8, SUPERYACHT_MAIN_DECK_Y + 1.4, cz + side * (salonD * 0.5 + 0.14), 0);
  }

  // Sliding stainless-and-glass aft salon double doors + warm overhang ceiling soffit glow
  wb.addBox(0.1, 2.1, 3.6, 174.35, SUPERYACHT_MAIN_DECK_Y + 1.08, cz, shared.darkWindowGlass, {
    castShadow: false,
  });
  wb.addBox(0.14, 2.14, 0.08, 174.33, SUPERYACHT_MAIN_DECK_Y + 1.08, cz, shared.chrome, {
    castShadow: false,
  });
  wb.addBox(3.8, 0.05, 4.4, 170.5, SUPERYACHT_BRIDGE_DECK_Y - 0.28, cz - 0.8, warmSoffitMat, {
    castShadow: false,
  });

  // Aft Cockpit Wet-Bar + 3 Chrome Barstools + U-Shaped Lounge & Teak Dining Table
  wb.placeBoxOn(1.05, 1.06, 2.7, 173.4, SUPERYACHT_MAIN_DECK_Y, cz - 1.2, hullWhiteMat, {
    collidePlayer: true,
    tag: 'aft-wetbar',
  });
  wb.placeBoxOn(1.18, 0.08, 2.84, 173.4, SUPERYACHT_MAIN_DECK_Y + 1.07, cz - 1.2, marbleBarMat);
  for (const bz of [-2.0, -1.2, -0.4]) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.05, 0.72, 8),
      shared.chrome,
      172.35,
      SUPERYACHT_MAIN_DECK_Y + 0.36,
      cz + bz
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12),
      cushionMat,
      172.35,
      SUPERYACHT_MAIN_DECK_Y + 0.76,
      cz + bz
    );
  }

  // U-Sofa & Teak Table at stern cockpit (x = 165.4, clear of gangway at x = 169.5)
  wb.placeBoxOn(1.1, 0.48, 4.2, 165.1, SUPERYACHT_MAIN_DECK_Y, cz - 0.5, cushionMat, {
    collidePlayer: true,
    tag: 'aft-sofa',
  });
  wb.placeBoxOn(0.28, 0.88, 4.2, 164.45, SUPERYACHT_MAIN_DECK_Y, cz - 0.5, hullWhiteMat);
  wb.placeBoxOn(0.85, 0.14, 3.8, 165.15, SUPERYACHT_MAIN_DECK_Y + 0.5, cz - 0.5, pillowAquaMat);
  wb.placeBoxOn(1.15, 0.72, 2.3, 166.85, SUPERYACHT_MAIN_DECK_Y, cz - 0.5, teakMat, {
    collidePlayer: true,
    tag: 'aft-table',
  });

  // Foredeck Spa Jacuzzi with Teak Steps, Headrests, Sun-Loungers & Twin Anchor Windlasses
  wb.placeBoxOn(3.3, 0.24, 3.6, 195.4, SUPERYACHT_MAIN_DECK_Y, cz, teakMat);
  wb.placeBoxOn(2.8, 0.48, 3.1, 195.4, SUPERYACHT_MAIN_DECK_Y + 0.25, cz, hullWhiteMat, {
    collidePlayer: true,
    tag: 'jacuzzi-tub',
  });
  wb.placeBoxOn(2.2, 0.06, 2.5, 195.4, SUPERYACHT_MAIN_DECK_Y + 0.68, cz, jacuzziWaterMat, {
    castShadow: false,
  });
  for (const side of [-1, 1]) {
    wb.placeBoxOn(0.32, 0.14, 0.75, 194.2, SUPERYACHT_MAIN_DECK_Y + 0.74, cz + side * 0.68, cushionMat);
    // Reclined foredeck sun-loungers flanking Jacuzzi
    wb.placeBoxOn(1.85, 0.26, 0.78, 198.6, SUPERYACHT_MAIN_DECK_Y, cz + side * 1.15, cushionMat, {
      collidePlayer: true,
      tag: 'foredeck-lounger',
    });
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.65, 0.12, 0.74),
      pillowAquaMat,
      197.8,
      SUPERYACHT_MAIN_DECK_Y + 0.36,
      cz + side * 1.15,
      { rotZ: -0.38 }
    );
    // Electric anchor windlasses near bow (x = 201.4)
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.22, 0.26, 0.38, 10),
      shared.chrome,
      201.3,
      SUPERYACHT_MAIN_DECK_Y + 0.19,
      cz + side * 0.85
    );
  }

  // Staircase 1: Main Deck (1.08) -> Bridge Deck (3.96) on starboard aft (z = cz + 3.05, open sky above!)
  const stair1Z = cz + 3.05;
  wb.addStairs({
    x: 169.9,
    z: stair1Z,
    climbDir: '+X',
    fromY: SUPERYACHT_MAIN_DECK_Y,
    toY: SUPERYACHT_BRIDGE_DECK_Y,
    width: 1.45,
    totalDepth: 5.4,
    stepMat: teakMat,
    lipMat: shared.chrome,
    tag: 'stairs-main-to-bridge',
  });

  // Teak-capped Stainless Stanchion Railings helper
  const railH = 0.98;
  const addYachtRailX = (x0: number, x1: number, zPos: number, baseY: number, tag: string): void => {
    const len = x1 - x0;
    if (len <= 0.25) return;
    const mx = (x0 + x1) * 0.5;
    // Varnished teak top cap-rail + 2 intermediate stainless tension wires
    wb.addBox(len, 0.055, 0.09, mx, baseY + railH, zPos, teakCapMat, { castShadow: false });
    wb.addBox(len, 0.025, 0.025, mx, baseY + railH * 0.66, zPos, shared.chrome, { castShadow: false });
    wb.addBox(len, 0.025, 0.025, mx, baseY + railH * 0.34, zPos, shared.chrome, { castShadow: false });
    const posts = Math.max(2, Math.floor(len / 1.9));
    for (let i = 0; i <= posts; i++) {
      const px = x0 + (len * i) / posts;
      wb.placeBoxOn(0.04, railH, 0.04, px, baseY, zPos, shared.chrome, { castShadow: false });
    }
    wb.addCollider({
      minX: x0,
      maxX: x1,
      minY: baseY,
      maxY: baseY + railH + 0.1,
      minZ: zPos - 0.12,
      maxZ: zPos + 0.12,
      tag,
    });
  };
  const addYachtRailZ = (z0: number, z1: number, xPos: number, baseY: number, tag: string): void => {
    const len = z1 - z0;
    if (len <= 0.25) return;
    const mz = (z0 + z1) * 0.5;
    wb.addBox(0.09, 0.055, len, xPos, baseY + railH, mz, teakCapMat, { castShadow: false });
    wb.addBox(0.025, 0.025, len, xPos, baseY + railH * 0.66, mz, shared.chrome, { castShadow: false });
    wb.addBox(0.025, 0.025, len, xPos, baseY + railH * 0.34, mz, shared.chrome, { castShadow: false });
    wb.addCollider({
      minX: xPos - 0.12,
      maxX: xPos + 0.12,
      minY: baseY,
      maxY: baseY + railH + 0.1,
      minZ: z0,
      maxZ: z1,
      tag,
    });
  };

  const mdPortZ = cz - halfBeam + 0.28;
  const mdStbdZ = cz + halfBeam - 0.28;
  addYachtRailX(164.1, SUPERYACHT_GANGWAY_X - SUPERYACHT_GANGWAY_HALF_W - 0.12, mdPortZ, SUPERYACHT_MAIN_DECK_Y, 'md-rail-port-aft');
  addYachtRailX(SUPERYACHT_GANGWAY_X + SUPERYACHT_GANGWAY_HALF_W + 0.12, 199.8, mdPortZ, SUPERYACHT_MAIN_DECK_Y, 'md-rail-port-fwd');
  addYachtRailX(164.1, 199.8, mdStbdZ, SUPERYACHT_MAIN_DECK_Y, 'md-rail-stbd');
  // Stern railing leaving openings at port & starboard transom stairs!
  addYachtRailZ(cz - 2.3, cz + 2.3, 164.1, SUPERYACHT_MAIN_DECK_Y, 'md-rail-stern-mid');
  addYachtRailZ(cz - 2.3, cz + 2.3, 202.9, SUPERYACHT_MAIN_DECK_Y, 'md-rail-bow');

  // --- DECK 2: Walkable Bridge Deck (y = 3.96) ---
  const bdBottom = SUPERYACHT_BRIDGE_DECK_Y - 0.24;
  wb.placeBoxOn(25.1, 0.24, 6.2, 180.05, bdBottom, cz - 0.9, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bridge-deck-main',
  });
  wb.placeBoxOn(20.0, 0.24, 1.78, 182.6, bdBottom, cz + 3.11, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bridge-deck-stbd',
  });
  wb.addBox(25.2, 0.24, 0.08, 180.05, bdBottom + 0.12, cz - 4.05, turquoiseTrimMat, { castShadow: false });
  wb.addBox(20.1, 0.24, 0.08, 182.6, bdBottom + 0.12, cz + 4.05, turquoiseTrimMat, { castShadow: false });

  // Aft Bridge Sky-Lounge Dining Table & Chairs
  wb.placeBoxOn(1.5, 0.74, 2.4, 175.0, SUPERYACHT_BRIDGE_DECK_Y, cz - 0.05, teakMat, {
    collidePlayer: true,
    tag: 'bridge-dining-table',
  });
  for (const sideZ of [-1.55, 1.55]) {
    wb.placeBoxOn(0.55, 0.46, 0.55, 175.0, SUPERYACHT_BRIDGE_DECK_Y, cz - 0.05 + sideZ, cushionMat);
  }

  // Sculpted Raked Wheelhouse / Bridge Cabin (x = 178.4 .. 190.2, z = -178.55 .. -173.75)
  const bridgeH = SUPERYACHT_SUN_DECK_Y - 0.26 - SUPERYACHT_BRIDGE_DECK_Y;
  wb.placeBoxOn(10.6, bridgeH, 4.8, 183.7, SUPERYACHT_BRIDGE_DECK_Y, cz, hullWhiteMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'wheelhouse',
  });
  // Raked panoramic forward bridge windshield + 5 mullions + 3 wipers
  wb.addStaticGeometry(
    new THREE.BoxGeometry(1.5, bridgeH + 0.06, 4.72),
    hullWhiteMat,
    189.4,
    SUPERYACHT_BRIDGE_DECK_Y + bridgeH * 0.48,
    cz,
    { rotZ: 0.38, cameraBlock: true, tag: 'wheelhouse-raked-prow' }
  );
  wb.addStaticGeometry(
    new THREE.BoxGeometry(0.1, 1.22, 4.42),
    shared.darkWindowGlass,
    189.95,
    SUPERYACHT_BRIDGE_DECK_Y + 1.56,
    cz,
    { rotZ: 0.38, castShadow: false }
  );
  for (const wzOff of [-1.45, 0, 1.45]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.04, 0.75, 0.03),
      shared.darkMetal,
      190.04,
      SUPERYACHT_BRIDGE_DECK_Y + 1.62,
      cz + wzOff,
      { rotZ: 0.38, castShadow: false }
    );
  }

  for (const side of [-1, 1]) {
    wb.addBox(
      8.8,
      1.14,
      0.08,
      183.7,
      SUPERYACHT_BRIDGE_DECK_Y + 1.48,
      cz + side * 2.44,
      shared.darkWindowGlass,
      { castShadow: false }
    );
    // Wing docking control console + cylindrical SOLAS liferaft canister
    wb.placeBoxOn(
      0.65,
      1.05,
      0.65,
      189.2,
      SUPERYACHT_BRIDGE_DECK_Y,
      cz + side * 3.15,
      hullWhiteMat,
      { collidePlayer: true, tag: 'wing-station' }
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.32, 0.32, 1.25, 10),
      hullWhiteMat,
      181.5,
      SUPERYACHT_BRIDGE_DECK_Y + 0.42,
      cz + side * 3.45,
      { rotZ: Math.PI * 0.5 }
    );
  }
  wb.addBox(0.45, 0.22, 0.22, 189.2, SUPERYACHT_BRIDGE_DECK_Y + 1.18, cz - 3.75, portLightMat, { castShadow: false });
  wb.addBox(0.45, 0.22, 0.22, 189.2, SUPERYACHT_BRIDGE_DECK_Y + 1.18, cz + 3.75, starboardLightMat, { castShadow: false });

  // Staircase 2: Bridge Deck (3.96) -> Sun Deck (6.68) on port aft
  wb.addStairs({
    x: 171.1,
    z: cz - 3.1,
    climbDir: '+X',
    fromY: SUPERYACHT_BRIDGE_DECK_Y,
    toY: SUPERYACHT_SUN_DECK_Y,
    width: 1.35,
    totalDepth: 5.0,
    stepMat: teakMat,
    lipMat: shared.chrome,
    tag: 'stairs-bridge-to-sun',
  });

  addYachtRailX(167.6, 192.5, cz - 3.95, SUPERYACHT_BRIDGE_DECK_Y, 'bd-rail-port');
  addYachtRailX(172.7, 192.5, cz + 3.95, SUPERYACHT_BRIDGE_DECK_Y, 'bd-rail-stbd');
  addYachtRailZ(cz - 3.85, cz + 2.15, 167.6, SUPERYACHT_BRIDGE_DECK_Y, 'bd-rail-aft');
  addYachtRailZ(cz - 3.85, cz + 3.85, 192.5, SUPERYACHT_BRIDGE_DECK_Y, 'bd-rail-fwd');

  // --- DECK 3: Walkable Sun Deck, Helipad & Swept Aerodynamic Radar Mast (y = 6.68) ---
  const sdBottom = SUPERYACHT_SUN_DECK_Y - 0.22;
  wb.placeBoxOn(18.0, 0.22, 5.7, 179.2, sdBottom, cz + 0.55, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sundeck-main',
  });
  wb.placeBoxOn(14.6, 0.22, 1.18, 180.9, sdBottom, cz - 2.91, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sundeck-port',
  });

  wb.addFloorDecal(4.9, 4.9, 176.5, SUPERYACHT_SUN_DECK_Y, cz, helipadMat);

  // Forward Sun-Deck Cocktail Lounge & Windscreen (x = 186.2)
  wb.placeBoxOn(1.2, 0.52, 3.8, 186.6, SUPERYACHT_SUN_DECK_Y, cz, cushionMat, {
    collidePlayer: true,
    tag: 'sundeck-settee',
  });
  wb.addStaticGeometry(
    new THREE.BoxGeometry(0.1, 0.65, 5.2),
    shared.darkWindowGlass,
    187.95,
    SUPERYACHT_SUN_DECK_Y + 0.55,
    cz,
    { rotZ: 0.42, castShadow: false }
  );

  // Swept Aerodynamic Radar Arch, Twin Satcom Domes, Chrome Horns & Whip Antennas (x = 184.4)
  for (const side of [-1, 1]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(1.15, 2.85, 0.38),
      hullWhiteMat,
      184.4,
      SUPERYACHT_SUN_DECK_Y + 1.38,
      cz + side * 2.48,
      { rotZ: -0.24 }
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.28, 0.35, 0.45, 10),
      hullWhiteMat,
      184.1,
      SUPERYACHT_SUN_DECK_Y + 3.15,
      cz + side * 1.55
    );
    wb.addStaticGeometry(
      new THREE.SphereGeometry(0.62, 14, 12),
      hullWhiteMat,
      184.1,
      SUPERYACHT_SUN_DECK_Y + 3.82,
      cz + side * 1.55
    );
    // Tall white fiberglass VHF / SSB whip antennas
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.015, 0.035, 3.8, 6),
      hullWhiteMat,
      183.9,
      SUPERYACHT_SUN_DECK_Y + 4.6,
      cz + side * 2.35,
      { rotZ: -0.14 }
    );
    // Chrome trumpet air-horns
    wb.addStaticGeometry(
      new THREE.ConeGeometry(0.09, 0.58, 8),
      shared.chrome,
      184.7,
      SUPERYACHT_SUN_DECK_Y + 2.95,
      cz + side * 0.65,
      { rotZ: -Math.PI * 0.5 }
    );
  }
  wb.placeBoxOn(1.35, 0.28, 5.6, 184.1, SUPERYACHT_SUN_DECK_Y + 2.68, cz, hullWhiteMat);
  wb.addBox(0.12, 0.08, 4.8, 183.45, SUPERYACHT_SUN_DECK_Y + 2.62, cz, aquaNeonMat, {
    castShadow: false,
  });

  addYachtRailX(173.7, 188.1, cz - 3.45, SUPERYACHT_SUN_DECK_Y, 'sd-rail-port');
  addYachtRailX(170.3, 188.1, cz + 3.35, SUPERYACHT_SUN_DECK_Y, 'sd-rail-stbd');
  addYachtRailZ(cz - 2.25, cz + 3.25, 170.3, SUPERYACHT_SUN_DECK_Y, 'sd-rail-aft');

  wb.flush();

  // Capture all moored walkable colliders added for the Superyacht & its gangway
  // so we can cleanly disable them while sailing and restore them when docked at home!
  const mooredColliders: Array<{ box: AABB; minY: number; maxY: number }> = [];
  for (let i = startColliderIdx; i < ctx.colliders.length; i++) {
    const b = ctx.colliders[i];
    mooredColliders.push({ box: b, minY: b.minY, maxY: b.maxY });
  }

  // Safety rail collider closing the Main Pier gangway opening while the Superyacht is out at sea
  const pierGapGuard: AABB = {
    minX: SUPERYACHT_GANGWAY_X - SUPERYACHT_GANGWAY_HALF_W - 0.3,
    maxX: SUPERYACHT_GANGWAY_X + SUPERYACHT_GANGWAY_HALF_W + 0.3,
    minY: -999,
    maxY: -998,
    minZ: pierSouthZ - 0.25,
    maxZ: pierSouthZ + 0.05,
    tag: 'pier-gangway-closed-guard',
  };
  ctx.colliders.push(pierGapGuard);

  // Animated Spinning Open-Array Radar Scanner atop Superyacht Arch
  const radarGroup = new THREE.Group();
  radarGroup.position.set(184.1, SUPERYACHT_SUN_DECK_Y + 3.15, cz);
  markAuditSkip(radarGroup);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 10), hullWhiteMat);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 2.15), hullWhiteMat);
  bar.position.y = 0.26;
  radarGroup.add(ped, bar);
  wb.group.add(radarGroup);

  // Wrap Superyacht world-built geometry inside a movable naval pivot at (cx, WATER_Y, cz)
  // with yaw = +PI/2 so local +Z points toward the bow (+X = 206) just like all other vessels!
  const pivot = new THREE.Group();
  pivot.name = 'SuperyachtPivot';
  pivot.position.set(cx, WATER_Y, cz);
  pivot.rotation.y = Math.PI * 0.5;

  const innerAlign = new THREE.Group();
  innerAlign.rotation.y = -Math.PI * 0.5;
  ctx.scene.remove(wb.group);
  wb.group.position.set(-cx, -WATER_Y, -cz);
  innerAlign.add(wb.group);
  pivot.add(innerAlign);
  ctx.scene.add(pivot);

  return {
    pivot,
    radar: radarGroup,
    setMooredAtHome(moored: boolean): void {
      mooringWb.group.visible = moored;
      for (let i = 0; i < mooredColliders.length; i++) {
        const entry = mooredColliders[i];
        entry.box.minY = moored ? entry.minY : -999;
        entry.box.maxY = moored ? entry.maxY : -998;
      }
      pierGapGuard.minY = moored ? -999 : MAIN_MARINA_PIER_DECK_Y;
      pierGapGuard.maxY = moored ? -998 : MAIN_MARINA_PIER_DECK_Y + 1.05;
    },
  };
}

// ============================================================================
// 2. Drivable 78m Container Cargo Ship ("MV ATLANTIC STAR") at the Cargo Quay
// ============================================================================

interface BuiltCargoShip {
  pivot: THREE.Group;
  radar: THREE.Group;
  setMooredAtHome: (moored: boolean) => void;
}

function buildCargoShip(ctx: BuildKitContext): BuiltCargoShip {
  const wb = new WorldBuilder(ctx, 'CargoShipAtlanticStar');
  const mooringWb = new WorldBuilder(ctx, 'CargoShipMooringLines');
  const shared = getSharedMaterials();

  const hullDarkMat = createWallMaterial({ color: 0x192230, roughness: 0.68, metalness: 0.28 });
  const hullOxideRedMat = createWallMaterial({ color: 0x8e2b22, roughness: 0.74, metalness: 0.16 });
  const bootWhiteMat = getSolidMaterial(0xe2e8f0, 0.6, 0.1);
  const deckGreyMat = createWallMaterial({ color: 0x36404e, roughness: 0.82, metalness: 0.2 });
  const hatchCoamingMat = getSolidMaterial(0x475569, 0.7, 0.3);
  const bridgeWhiteMat = createWallMaterial({ color: 0xf1f5f9, roughness: 0.54, metalness: 0.08 });
  const funnelRedMat = getSolidMaterial(0xc83228, 0.5, 0.18);
  const lifeboatOrangeMat = getSolidMaterial(0xf97316, 0.38, 0.1);
  const craneBlueMat = getSolidMaterial(0x1d4ed8, 0.48, 0.32);
  const firePipeMat = getSolidMaterial(0xdc2626, 0.45, 0.35);
  const nameplateMat = createWallMaterial({
    map: getVesselNameplateTexture('MV ATLANTIC STAR', 'PANAMA · IMO 8619420', '#192230', '#f8fafc'),
    roughness: 0.5,
  });

  const containerPalettes = [
    createIsoContainerMaterials('#b43b2a', 'VICE LINES'),
    createIsoContainerMaterials('#1d568a', 'ATLANTIC'),
    createIsoContainerMaterials('#c68b24', 'PALM CARGO', '#18181b'),
    createIsoContainerMaterials('#17796e', 'OCEANIC'),
    createIsoContainerMaterials('#35693d', 'TROPICANA'),
  ];

  const cx = CARGO_SHIP_CENTER_X; // 151.2
  const cz = CARGO_SHIP_CENTER_Z; // -392.0 (bow at +Z = -353.0, stern at -Z = -431.0)
  const beam = CARGO_SHIP_BEAM_X; // 14.8

  // --- Seamless Two-Tone Lofted Merchant Ship Hull + Curved Boot-Stripe + Bulbous Forefoot ---
  // All 4 surfaces share the exact same continuous naval hull profile (zero side-wall gap or bow overhang!)
  const merchantHullBase = {
    length: CARGO_SHIP_LENGTH_Z,
    beam,
    keelY: WATER_Y - 1.45,
    sheerY: CARGO_SHIP_DECK_Y + 0.14,
    bowSheerLift: 2.05,
    sternSheerLift: 0.35,
    transomWidthRatio: 0.78,
    style: 'cargo' as const,
    bulbousBow: true,
    closeDeck: false,
  };

  const upperMerchantHull = createLoftedHullGeometry({
    ...merchantHullBase,
    yMin: 0.46,
  });
  wb.addStaticGeometry(upperMerchantHull, hullDarkMat, cx, 0, cz, {
    cameraBlock: true,
    tag: 'lofted-cargo-topsides',
  });

  const lowerMerchantHull = createLoftedHullGeometry({
    ...merchantHullBase,
    yMax: 0.46,
  });
  wb.addStaticGeometry(lowerMerchantHull, hullOxideRedMat, cx, 0, cz, {
    tag: 'lofted-cargo-underbody',
  });

  // Crisp white waterline boot-stripe following the exact curved hull contour from stern to bow
  const bootStripeGeo = createLoftedHullGeometry({
    ...merchantHullBase,
    yMin: 0.38,
    yMax: 0.56,
    sideOffset: 0.035,
  });
  wb.addStaticGeometry(bootStripeGeo, bootWhiteMat, cx, 0, cz, {
    castShadow: false,
    tag: 'cargo-waterline-bootstripe',
  });

  // Watertight lofted steel weather deck + rising forecastle deck following the exact sheerline
  const cargoDeckGeo = createLoftedDeckGeometry({
    ...merchantHullBase,
    deckRecessY: 0.12,
  });
  wb.addStaticGeometry(cargoDeckGeo, deckGreyMat, cx, 0, cz, {
    tag: 'weather-deck',
  });

  for (const side of [-1, 1]) {
    // Heavy black stockless bower anchors seated flush on the flared bow quarters (z = cz + 32.5)
    const ax = cx + side * 3.05;
    wb.addBox(0.24, 1.35, 1.1, ax, 3.6, cz + 32.5, shared.darkMetal);
    wb.addBox(0.32, 0.45, 0.95, ax + side * 0.14, 3.05, cz + 32.5, shared.darkMetal);
    // Hull Nameplates seated flush on the vertical parallel midbody (z = cz + 10.0)
    wb.addBox(0.08, 1.15, 6.6, cx + side * (beam * 0.5 + 0.04), 2.55, cz + 10.0, nameplateMat, {
      castShadow: false,
    });
  }

  // Forecastle wave-breaker shield, anchor windlasses & foremast (all seated cleanly inside bow sheer)
  wb.addStaticGeometry(
    new THREE.BoxGeometry(7.2, 1.1, 0.25),
    bridgeWhiteMat,
    cx,
    5.9,
    cz + 28.8,
    { rotX: -0.25 }
  );
  for (const side of [-1, 1]) {
    wb.placeBoxOn(1.2, 0.95, 1.5, cx + side * 1.65, 5.5, cz + 32.8, shared.darkMetal);
    // Red fire-hydrant main pipe along port & starboard parallel midbody catwalks
    wb.addBox(0.12, 0.12, 38.0, cx + side * (beam * 0.5 - 0.75), CARGO_SHIP_DECK_Y + 0.18, cz - 4.0, firePipeMat, {
      castShadow: false,
    });
  }
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.18, 0.28, 8.8, 8), bridgeWhiteMat, cx, 9.9, cz + 34.8);
  wb.addBox(2.8, 0.14, 0.14, cx, 12.6, cz + 34.8, bridgeWhiteMat);
  wb.addBox(0.28, 0.28, 0.28, cx, 14.45, cz + 34.8, createNeonMaterial(0xfff4d2, 2.0), {
    castShadow: false,
  });

  // Heavy Mooring Hawsers + Yellow Rat-Guards stretching from Quay Bollards (x=141.5, y=0.34) UP to Ship Gunwale (x=143.8, y=4.0)
  const ropeMat = getSolidMaterial(0x1e232b, 0.9, 0.05);
  const ratGuardMat = getSolidMaterial(0xeab308, 0.5, 0.2);
  for (const hz of [cz - 28.0, cz - 10.0, cz + 8.0, cz + 20.0]) {
    mooringWb.addStaticGeometry(
      new THREE.CylinderGeometry(0.055, 0.055, 4.5, 6),
      ropeMat,
      142.65,
      2.2,
      hz,
      { rotZ: -0.55, castShadow: false }
    );
    mooringWb.addStaticGeometry(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 10),
      ratGuardMat,
      143.1,
      2.75,
      hz,
      { rotZ: -0.55, castShadow: false }
    );
  }
  mooringWb.flush();

  // --- 4 Cargo Bays with Hatch Coamings, Steel Lashing Bridges & 6-Face ISO Containers ---
  // Spaced cleanly between superstructure (cz - 23.5) and forecastle wave-breaker (cz + 28.8),
  // with Bay 3 tapered to 3 inner columns so containers never overhang the bow flare!
  const bayZs = [cz - 16.2, cz - 3.6, cz + 9.0, cz + 21.4];
  const colXs = [cx - 4.9, cx - 2.45, cx, cx + 2.45, cx + 4.9];
  const cWidth = 2.36;
  const cHeight = 2.56;
  const cLength = 11.4;

  for (let bIdx = 0; bIdx < bayZs.length; bIdx++) {
    const bz = bayZs[bIdx];
    const isBowBay = bIdx === 3;
    const coamingW = isBowBay ? 7.8 : 12.6;
    // Raised steel hatch coaming beneath container stack
    wb.placeBoxOn(coamingW, 0.48, 11.7, cx, CARGO_SHIP_DECK_Y, bz, hatchCoamingMat);

    // Steel lashing bridge walkway between bays
    if (bIdx < bayZs.length - 1) {
      const midZ = (bz + bayZs[bIdx + 1]) * 0.5;
      const bridgeW = bIdx === 2 ? 10.2 : 12.8;
      wb.placeBoxOn(bridgeW, 2.8, 0.65, cx, CARGO_SHIP_DECK_Y, midZ, bridgeWhiteMat);
      wb.addBox(bridgeW, 0.08, 0.08, cx, CARGO_SHIP_DECK_Y + 3.72, midZ - 0.28, shared.chrome, {
        castShadow: false,
      });
    }

    const startCol = isBowBay ? 1 : 0;
    const endCol = isBowBay ? colXs.length - 2 : colXs.length - 1;
    for (let cIdx = startCol; cIdx <= endCol; cIdx++) {
      // Leave slot under Crane #1 partially open because Crane #1 holds a container mid-hoist!
      const tiers = bIdx === 2 && cIdx <= 1 ? 2 : isBowBay ? 3 : (bIdx + cIdx) % 2 === 0 ? 4 : 3;
      for (let t = 0; t < tiers; t++) {
        const mats = containerPalettes[(bIdx * 3 + cIdx * 2 + t) % containerPalettes.length];
        const baseY = CARGO_SHIP_DECK_Y + 0.5 + t * (cHeight + 0.03);
        wb.placeBoxOn(cWidth, cHeight, cLength, colXs[cIdx], baseY, bz, mats, {
          tag: 'ship-container',
        });
      }
    }
  }

  // --- Detailed 5-Story White Aft Superstructure, Companionway Stairs, Davit Lifeboats & Funnel ---
  const bridgeZ = cz - 29.2;
  const tierSpecs = [
    { w: 13.0, d: 11.4, h: 2.5 },
    { w: 12.4, d: 10.4, h: 2.4 },
    { w: 11.8, d: 9.4, h: 2.4 },
    { w: 11.0, d: 8.2, h: 2.4 },
  ];
  let curY = CARGO_SHIP_DECK_Y;
  for (let t = 0; t < tierSpecs.length; t++) {
    const ts = tierSpecs[t];
    wb.placeBoxOn(ts.w, ts.h, ts.d, cx, curY, bridgeZ, bridgeWhiteMat, {
      cameraBlock: true,
      tag: `superstructure-t${t}`,
    });
    // Forward & side cabin window rows
    wb.addBox(ts.w - 1.8, 0.62, 0.08, cx, curY + 1.38, bridgeZ + ts.d * 0.5 + 0.04, shared.darkWindowGlass, {
      castShadow: false,
    });
    for (const side of [-1, 1]) {
      wb.addBox(0.08, 0.58, ts.d - 2.2, cx + side * (ts.w * 0.5 + 0.04), curY + 1.38, bridgeZ, shared.darkWindowGlass, {
        castShadow: false,
      });
      // Exterior steel companionway flight on aft bulkhead
      wb.addStaticGeometry(
        new THREE.BoxGeometry(0.65, 0.12, 2.8),
        shared.darkMetal,
        cx + side * 3.8,
        curY + ts.h * 0.5,
        bridgeZ - ts.d * 0.5 - 0.45,
        { rotX: 0.72 }
      );
    }
    curY += ts.h + 0.02;
  }

  // Tier 5 Cantilevered Navigation Bridge + Port/Starboard Bridge Wings
  const navY = curY;
  wb.placeBoxOn(beam + 2.2, 2.85, 6.2, cx, navY, bridgeZ + 1.6, bridgeWhiteMat, {
    tag: 'navigation-bridge',
  });
  // Angled glare-free forward bridge windows with mullions
  wb.addStaticGeometry(
    new THREE.BoxGeometry(beam + 1.6, 1.12, 0.1),
    shared.darkWindowGlass,
    cx,
    navY + 1.55,
    bridgeZ + 4.74,
    { rotX: -0.18, castShadow: false }
  );
  for (let mx = cx - 6.5; mx <= cx + 6.5; mx += 1.85) {
    wb.addBox(0.14, 1.15, 0.14, mx, navY + 1.55, bridgeZ + 4.76, bridgeWhiteMat, {
      castShadow: false,
    });
  }
  wb.addBox(0.36, 0.28, 0.48, cx - (beam * 0.5 + 1.05), navY + 1.2, bridgeZ + 3.1, createNeonMaterial(0xff2e4c, 2.1), {
    castShadow: false,
  });
  wb.addBox(0.36, 0.28, 0.48, cx + (beam * 0.5 + 1.05), navY + 1.2, bridgeZ + 3.1, createNeonMaterial(0x22ff88, 2.1), {
    castShadow: false,
  });

  // Twin Orange Enclosed Lifeboats on Gravity Davits (Port & Starboard)
  for (const side of [-1, 1]) {
    const lx = cx + side * 6.95;
    const lz = bridgeZ - 1.0;
    const ly = CARGO_SHIP_DECK_Y + 4.6;
    for (const dz of [-2.2, 2.2]) {
      wb.placeBoxOn(0.35, 2.8, 0.35, lx - side * 0.4, ly - 1.2, lz + dz, bridgeWhiteMat);
    }
    const lbHull = createLoftedHullGeometry({
      length: 6.4,
      beam: 2.3,
      keelY: -0.65,
      sheerY: 0.35,
      bowSheerLift: 0.12,
      sternSheerLift: 0.12,
      transomWidthRatio: 0.55,
      style: 'sailboat',
      closeDeck: true,
    });
    wb.addStaticGeometry(lbHull, lifeboatOrangeMat, lx, ly, lz);
    wb.placeBoxOn(1.9, 0.65, 4.6, lx, ly + 0.32, lz, lifeboatOrangeMat);
    wb.addBox(1.94, 0.24, 1.8, lx, ly + 0.62, lz + 0.8, shared.darkWindowGlass, {
      castShadow: false,
    });
  }

  // Aft Blue Provision Crane on Port Quarter + Funnel with Twin Exhaust Pipes
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.35, 0.42, 3.8, 8),
    craneBlueMat,
    cx - 5.2,
    CARGO_SHIP_DECK_Y + 1.9,
    cz - 36.2
  );
  wb.addStaticGeometry(
    new THREE.BoxGeometry(0.32, 0.36, 6.2),
    craneBlueMat,
    cx - 5.2,
    CARGO_SHIP_DECK_Y + 4.2,
    cz - 33.8,
    { rotX: -0.26 }
  );

  // Funnel / Smokestack (seated squarely on Tier 3 roof right behind the Navigation Bridge)
  const funnelZ = bridgeZ - 2.8;
  wb.placeBoxOn(3.6, 4.6, 2.6, cx, navY, funnelZ, funnelRedMat, { tag: 'funnel' });
  wb.addBox(3.68, 0.55, 2.68, cx, navY + 3.2, funnelZ, bridgeWhiteMat, { castShadow: false });
  wb.placeBoxOn(3.68, 1.1, 2.68, cx, navY + 4.62, funnelZ, shared.darkMetal);
  for (const ez of [funnelZ - 0.65, funnelZ + 0.65]) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10),
      shared.darkMetal,
      cx,
      navY + 6.1,
      ez
    );
  }

  wb.flush();

  // Animated Rotating S-Band Ship Radar atop the Navigation Bridge
  const radarGroup = new THREE.Group();
  radarGroup.position.set(cx, navY + 3.55, bridgeZ + 2.0);
  markAuditSkip(radarGroup);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.4, 8), bridgeWhiteMat);
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.22, 0.32), bridgeWhiteMat);
  scanner.position.y = 0.78;
  radarGroup.add(mast, scanner);
  wb.group.add(radarGroup);

  // Wrap Cargo Ship inside movable pivot at (cx, WATER_Y, cz) with yaw = 0 (bow already at +Z!)
  const pivot = new THREE.Group();
  pivot.name = 'CargoShipPivot';
  pivot.position.set(cx, WATER_Y, cz);
  ctx.scene.remove(wb.group);
  wb.group.position.set(-cx, -WATER_Y, -cz);
  pivot.add(wb.group);
  ctx.scene.add(pivot);

  return {
    pivot,
    radar: radarGroup,
    setMooredAtHome(moored: boolean): void {
      mooringWb.group.visible = moored;
    },
  };
}

// ============================================================================
// 3. Detailed Lofted Sailboats (2x) & Private 80s Motor Yachts (6x)
// ============================================================================

function createCurvedSailGeometry(width: number, height: number, camber: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 12, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Clamp [0, 1] strictly so IEEE-754 (-height*0.5)/height + 0.5 = -5.55e-17 never causes Math.pow(neg, 1.12) => NaN!
    const u = Math.max(0, Math.min(1, pos.getX(i) / width + 0.5));  // 0..1 (luff -> leech)
    const v = Math.max(0, Math.min(1, pos.getY(i) / height + 0.5)); // 0..1 (foot -> head)
    const roach = Math.sin(v * Math.PI) * 0.08;
    const maxChord = Math.max(0.03, 1.0 - Math.pow(v, 1.12) * 0.92 + roach);
    const taperedX = (u * maxChord - 0.5) * width;
    const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.92) * camber * (1.0 - v * 0.35);
    pos.setX(i, taperedX);
    pos.setZ(i, belly);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildDetailedSailboat(opts: {
  length: number;
  beam: number;
  hullHex: number;
  coveStripeHex: number;
  sailsUp: boolean;
  furledCoverHex?: number;
}): THREE.Group {
  const group = new THREE.Group();
  markAuditSkip(group);

  const hullMat = getSolidMaterial(opts.hullHex, 0.26, 0.14);
  const underMat = getSolidMaterial(0x7c2d12, 0.65, 0.1);
  const stripeMat = getSolidMaterial(opts.coveStripeHex, 0.32, 0.2);
  const teakMat = createTeakMaterial(3.5, 1.2);
  const mahoganyMat = getSolidMaterial(0x6b341c, 0.42, 0.06);
  const cabinMat = getSolidMaterial(0xf8fafc, 0.38, 0.08);
  const mastMat = getSolidMaterial(0xdbe2ea, 0.28, 0.82);
  const wireMat = getSolidMaterial(0x94a3b8, 0.35, 0.85);
  const shared = getSharedMaterials();

  const L = opts.length;
  const B = opts.beam;

  // Smooth lofted displacement wineglass sailboat hull + recessed Burmese teak deck!
  const hullGeo = createLoftedHullGeometry({
    length: L,
    beam: B,
    keelY: -0.75,
    sheerY: 1.04,
    bowSheerLift: 0.42,
    sternSheerLift: 0.18,
    transomWidthRatio: 0.62,
    style: 'sailboat',
    closeDeck: false,
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  const deckGeo = createLoftedHullGeometry({
    length: L * 0.97,
    beam: B * 0.94,
    keelY: 0.7,
    sheerY: 1.0,
    bowSheerLift: 0.38,
    sternSheerLift: 0.16,
    transomWidthRatio: 0.6,
    style: 'sailboat',
    closeDeck: true,
    deckRecessY: 0.02,
  });
  const deckMesh = new THREE.Mesh(deckGeo, teakMat);
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Underwater fin keel
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.4, L * 0.18), underMat);
  keel.position.set(0, -1.2, 0);
  group.add(keel);

  // Gold/Crimson cove stripe along topsides
  const stripeGeo = createLoftedHullGeometry({
    length: L * 0.99,
    beam: B * 1.008,
    keelY: 0.72,
    sheerY: 0.86,
    bowSheerLift: 0.38,
    sternSheerLift: 0.16,
    transomWidthRatio: 0.62,
    style: 'sailboat',
    closeDeck: false,
  });
  group.add(new THREE.Mesh(stripeGeo, stripeMat));

  // Sculpted Coachroof Cabin with Mahogany Coaming, Skylight Hatches & Framed Portholes
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(B * 0.56, 0.52, L * 0.36), cabinMat);
  cabin.position.set(0, 1.24, L * 0.05);
  cabin.castShadow = true;
  group.add(cabin);

  const mahoganyTrim = new THREE.Mesh(new THREE.BoxGeometry(B * 0.58, 0.1, L * 0.38), mahoganyMat);
  mahoganyTrim.position.set(0, 1.06, L * 0.05);
  group.add(mahoganyTrim);

  // Forward deck skylight hatch & cabin side windows
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.68), shared.darkWindowGlass);
  hatch.position.set(0, 1.52, L * 0.14);
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(B * 0.58, 0.2, L * 0.26), shared.darkWindowGlass);
  sideWin.position.set(0, 1.32, L * 0.05);
  group.add(hatch, sideWin);

  // Aft Cockpit Coamings, Spoked Destroyer Steering Wheel on Binnacle & Twin Sheet Winches
  const binnacle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.78, 8), cabinMat);
  binnacle.position.set(0, 1.32, -L * 0.29);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.026, 8, 18), shared.chrome);
  wheelRim.position.set(0, 1.62, -L * 0.27);
  group.add(binnacle, wheelRim);
  for (let sp = 0; sp < 3; sp++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.94, 6), shared.chrome);
    spoke.position.set(0, 1.62, -L * 0.27);
    spoke.rotation.z = (sp * Math.PI) / 3;
    group.add(spoke);
  }
  for (const side of [-1, 1]) {
    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 10), shared.chrome);
    winch.position.set(side * (B * 0.36), 1.18, -L * 0.22);
    group.add(winch);
  }

  // Stainless Bow Pulpit, Stern Pushpit & Perimeter Lifeline Stanchions
  for (const side of [-1, 1]) {
    for (const sz of [-0.36, -0.18, 0.0, 0.18, 0.34]) {
      const wScale = 1.0 - Math.pow(Math.abs(sz) * 1.85, 1.8) * 0.55;
      const sx = side * (B * 0.44 * Math.max(0.25, wScale));
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), shared.chrome);
      stanchion.position.set(sx, 1.35, L * sz);
      group.add(stanchion);
    }
  }

  // Tapered Anodized Mast, Double Spreaders, Boom, Vang & Full Standing Rigging
  const mastH = L * 1.14;
  const mastZ = L * 0.12;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.13, mastH, 10), mastMat);
  mast.position.set(0, 1.05 + mastH * 0.5, mastZ);
  mast.castShadow = true;
  group.add(mast);

  const anchorLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    createNeonMaterial(0xfff5d6, 1.95)
  );
  anchorLight.position.set(0, 1.1 + mastH, mastZ);
  group.add(anchorLight);

  for (const [sy, spanFrac] of [
    [mastH * 0.38, 0.74],
    [mastH * 0.7, 0.54],
  ] as const) {
    const spr = new THREE.Mesh(new THREE.BoxGeometry(B * spanFrac, 0.045, 0.09), mastMat);
    spr.position.set(0, 1.05 + sy, mastZ);
    group.add(spr);
  }

  const boomLen = L * 0.45;
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, boomLen), mastMat);
  boom.position.set(0, 2.28, mastZ - boomLen * 0.5);
  boom.castShadow = true;
  group.add(boom);

  // Boom vang strut
  const vang = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.8, 6), shared.chrome);
  vang.position.set(0, 1.75, mastZ - 0.85);
  vang.rotation.x = 0.82;
  group.add(vang);

  // Forestay (with roller-furler drum), Backstay & Port/Starboard Shrouds
  const foreDz = L * 0.37;
  const foreLen = Math.hypot(foreDz, mastH * 0.94);
  const forestay = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, foreLen, 5), wireMat);
  forestay.position.set(0, 1.15 + mastH * 0.47, mastZ + foreDz * 0.5);
  forestay.rotation.x = Math.atan2(foreDz, mastH * 0.94);
  group.add(forestay);

  const furler = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 8), shared.chrome);
  furler.position.set(0, 1.42, mastZ + foreDz - 0.05);
  group.add(furler);

  const backDz = L * 0.6;
  const backLen = Math.hypot(backDz, mastH * 0.98);
  const backstay = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, backLen, 5), wireMat);
  backstay.position.set(0, 1.1 + mastH * 0.49, mastZ - backDz * 0.5);
  backstay.rotation.x = -Math.atan2(backDz, mastH * 0.98);
  group.add(backstay);

  for (const side of [-1, 1]) {
    const shDx = side * B * 0.42;
    const shLen = Math.hypot(shDx, mastH * 0.88);
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, shLen, 5), wireMat);
    shroud.position.set(shDx * 0.5, 1.1 + mastH * 0.44, mastZ);
    shroud.rotation.z = side * Math.atan2(Math.abs(shDx), mastH * 0.88);
    group.add(shroud);
  }

  if (opts.sailsUp) {
    const sailMat = createWallMaterial({
      map: getSailclothTexture(),
      roughness: 0.58,
      side: THREE.DoubleSide,
    });
    const mainW = boomLen * 0.96;
    const mainH = mastH * 0.83;
    const mainGeo = createCurvedSailGeometry(mainW, mainH, 0.62);
    mainGeo.rotateY(Math.PI * 0.5);
    const mainsail = new THREE.Mesh(mainGeo, sailMat);
    mainsail.position.set(0.06, 2.38 + mainH * 0.5, mastZ - mainW * 0.5);
    mainsail.castShadow = true;
    group.add(mainsail);

    const jibW = L * 0.35;
    const jibH = mastH * 0.75;
    const jibGeo = createCurvedSailGeometry(jibW, jibH, 0.48);
    jibGeo.rotateY(-Math.PI * 0.5);
    const jib = new THREE.Mesh(jibGeo, sailMat);
    jib.position.set(0.1, 1.85 + jibH * 0.5, mastZ + jibW * 0.52);
    jib.castShadow = true;
    group.add(jib);
  } else {
    const coverMat = getSolidMaterial(opts.furledCoverHex ?? 0x1d4ed8, 0.74, 0.05);
    const furled = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, boomLen * 0.88, 6, 10),
      coverMat
    );
    furled.rotation.x = Math.PI * 0.5;
    furled.position.set(0, 2.52, mastZ - boomLen * 0.5);
    furled.castShadow = true;
    group.add(furled);
  }

  return group;
}

type MotorYachtVariant = 'offshore' | 'express' | 'flybridge';

function buildDetailedMotorYacht(opts: {
  variant: MotorYachtVariant;
  length: number;
  beam: number;
  accentHex: number;
  stripe2Hex: number;
}): THREE.Group {
  const group = new THREE.Group();
  markAuditSkip(group);

  const whiteMat = getSolidMaterial(0xf7f9fc, 0.24, 0.14);
  const accentMat = getSolidMaterial(opts.accentHex, 0.3, 0.2);
  const stripe2Mat = getSolidMaterial(opts.stripe2Hex, 0.3, 0.2);
  const teakMat = createTeakMaterial(3, 1.2);
  const cushionMat = getSolidMaterial(0xf3ede2, 0.62, 0.02);
  const shared = getSharedMaterials();

  const L = opts.length;
  const B = opts.beam;
  const isOffshore = opts.variant === 'offshore';
  const isFly = opts.variant === 'flybridge';

  // 1. Smooth Lofted Deep-V Fiberglass Hull (zero boxy edges!)
  const sheerY = isOffshore ? 0.98 : isFly ? 1.42 : 1.18;
  const hullGeo = createLoftedHullGeometry({
    length: L,
    beam: B,
    keelY: -0.62,
    sheerY,
    bowSheerLift: isOffshore ? 0.24 : 0.44,
    sternSheerLift: 0.06,
    transomWidthRatio: 0.82,
    style: 'yacht',
    closeDeck: false,
  });
  const hullMesh = new THREE.Mesh(hullGeo, whiteMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Recessed Teak / Fiberglass Deck Cap
  const deckGeo = createLoftedHullGeometry({
    length: L * 0.96,
    beam: B * 0.92,
    keelY: sheerY - 0.25,
    sheerY,
    bowSheerLift: isOffshore ? 0.22 : 0.4,
    sternSheerLift: 0.05,
    transomWidthRatio: 0.8,
    style: 'yacht',
    closeDeck: true,
    deckRecessY: 0.03,
  });
  group.add(new THREE.Mesh(deckGeo, isOffshore ? whiteMat : teakMat));

  // Lofted 80s Dual Racing Stripes following the exact curved topside flare!
  const stripe1Geo = createLoftedHullGeometry({
    length: L * 0.98,
    beam: B * 1.008,
    keelY: sheerY - 0.36,
    sheerY: sheerY - 0.16,
    bowSheerLift: isOffshore ? 0.22 : 0.42,
    sternSheerLift: 0.05,
    transomWidthRatio: 0.82,
    style: 'yacht',
    closeDeck: false,
  });
  group.add(new THREE.Mesh(stripe1Geo, accentMat));

  const stripe2Geo = createLoftedHullGeometry({
    length: L * 0.95,
    beam: B * 1.01,
    keelY: sheerY - 0.52,
    sheerY: sheerY - 0.41,
    bowSheerLift: isOffshore ? 0.2 : 0.38,
    sternSheerLift: 0.04,
    transomWidthRatio: 0.82,
    style: 'yacht',
    closeDeck: false,
  });
  group.add(new THREE.Mesh(stripe2Geo, stripe2Mat));

  // Stern Teak Swim Platform, Boarding Ladder & Quad Chrome Exhaust Tips
  const swim = new THREE.Mesh(new THREE.BoxGeometry(B * 0.82, 0.14, 1.05), teakMat);
  swim.position.set(0, 0.2, -L * 0.52);
  swim.receiveShadow = true;
  group.add(swim);

  for (const ex of [-B * 0.26, -B * 0.16, B * 0.16, B * 0.26]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 8), shared.chrome);
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(ex, 0.12, -L * 0.5);
    group.add(pipe);
  }

  // Stainless Bow Pulpit Rail & Foredeck Sun-Pad / Skylight Hatches
  for (const side of [-1, 1]) {
    for (const sz of [0.1, 0.24, 0.38]) {
      const wFrac = Math.max(0.18, 1.0 - Math.pow((sz - 0.05) * 1.9, 1.5));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), shared.chrome);
      post.position.set(side * B * 0.42 * wFrac, sheerY + 0.32, L * sz);
      group.add(post);
    }
  }

  if (isOffshore) {
    // Miami Vice "Scarab 38" Cigarette Powerboat: long needle nose, racing stripe, bolster seats & twin V8 scoops
    const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, L * 0.44), accentMat);
    centerStripe.position.set(0, sheerY + 0.14, L * 0.2);
    group.add(centerStripe);

    for (const hz of [L * 0.14, L * 0.28]) {
      const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.48), shared.darkWindowGlass);
      hatch.position.set(0, sheerY + 0.16, hz);
      group.add(hatch);
    }

    // Low raked wrap-around smoked windscreen
    const ws = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.38, 1.25), shared.darkWindowGlass);
    ws.position.set(0, sheerY + 0.18, -L * 0.02);
    ws.rotation.x = -0.35;
    group.add(ws);

    // Twin offshore bolster seats + rear bench + quilted engine sun-pad with twin chrome air scoops
    for (const sx of [-B * 0.2, B * 0.2]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.55, 0.48), cushionMat);
      seat.position.set(sx, sheerY + 0.15, -L * 0.11);
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.68), shared.chrome);
      scoop.position.set(sx, sheerY + 0.34, -L * 0.33);
      group.add(seat, scoop);
    }
    const sunpad = new THREE.Mesh(new THREE.BoxGeometry(B * 0.78, 0.24, L * 0.24), cushionMat);
    sunpad.position.set(0, sheerY + 0.14, -L * 0.34);
    group.add(sunpad);
  } else if (isFly) {
    // 56ft Mediterranean Flybridge Yacht: panoramic salon, upper flybridge helm, Satcom dome & foredeck sunpad
    const forePad = new THREE.Mesh(new THREE.BoxGeometry(B * 0.52, 0.18, L * 0.2), cushionMat);
    forePad.position.set(0, sheerY + 0.16, L * 0.22);
    group.add(forePad);

    // Sleek sculpted deckhouse with raked front windshield & side windows
    const salon = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 1.12, L * 0.42), whiteMat);
    salon.position.set(0, sheerY + 0.52, -L * 0.03);
    salon.castShadow = true;
    const salonFront = new THREE.Mesh(new THREE.BoxGeometry(B * 0.74, 1.1, 1.2), whiteMat);
    salonFront.position.set(0, sheerY + 0.48, L * 0.19);
    salonFront.rotation.x = 0.45;
    const winRibbon = new THREE.Mesh(new THREE.BoxGeometry(B * 0.78, 0.52, L * 0.38), shared.darkWindowGlass);
    winRibbon.position.set(0, sheerY + 0.62, -L * 0.02);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(B * 0.7, 0.58, 0.12), shared.darkWindowGlass);
    frontGlass.position.set(0, sheerY + 0.68, L * 0.22);
    frontGlass.rotation.x = -0.45;
    group.add(salon, salonFront, winRibbon, frontGlass);

    // Upper Flybridge Lounge, Windscreen, Swept Radar Arch & Satcom Dome
    const flyDeck = new THREE.Mesh(new THREE.BoxGeometry(B * 0.66, 0.42, L * 0.3), whiteMat);
    flyDeck.position.set(0, sheerY + 1.26, -L * 0.05);
    const flyScreen = new THREE.Mesh(new THREE.BoxGeometry(B * 0.62, 0.34, 0.12), shared.darkWindowGlass);
    flyScreen.position.set(0, sheerY + 1.58, L * 0.09);
    flyScreen.rotation.x = -0.42;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(B * 0.7, 1.15, 0.48), whiteMat);
    arch.position.set(0, sheerY + 1.88, -L * 0.14);
    arch.rotation.x = -0.26;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), whiteMat);
    dome.position.set(0, sheerY + 2.62, -L * 0.16);
    group.add(flyDeck, flyScreen, arch, dome);

    // Aft cockpit lounge sofa
    const aftBench = new THREE.Mesh(new THREE.BoxGeometry(B * 0.72, 0.42, 0.85), cushionMat);
    aftBench.position.set(0, sheerY + 0.18, -L * 0.4);
    group.add(aftBench);
  } else {
    // 46ft Express Sport Cruiser: raked windshield, open cockpit lounge, swept Targa arch & bimini top
    const forePad = new THREE.Mesh(new THREE.BoxGeometry(B * 0.48, 0.16, L * 0.22), cushionMat);
    forePad.position.set(0, sheerY + 0.16, L * 0.22);
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(B * 0.78, 0.56, L * 0.24), shared.darkWindowGlass);
    wsFrame.position.set(0, sheerY + 0.3, L * 0.02);
    wsFrame.rotation.x = -0.28;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(B * 0.8, 1.28, 0.46), whiteMat);
    arch.position.set(0, sheerY + 0.72, -L * 0.14);
    arch.rotation.x = -0.28;
    const bimini = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.08, L * 0.22), accentMat);
    bimini.position.set(0, sheerY + 1.32, -L * 0.06);
    const sunpad = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.28, L * 0.24), cushionMat);
    sunpad.position.set(0, sheerY + 0.16, -L * 0.34);
    group.add(forePad, wsFrame, arch, bimini, sunpad);
  }

  // Twin VHF whip antennas on every motor yacht
  for (const side of [-1, 1]) {
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 2.4, 5), whiteMat);
    whip.position.set(side * B * 0.36, sheerY + 1.45, -L * 0.16);
    whip.rotation.x = -0.22;
    group.add(whip);
  }

  return group;
}

export function buildHarborVessels(ctx: BuildKitContext): HarborVesselsHandle {
  const superyacht = buildSuperyacht(ctx);
  const cargoShip = buildCargoShip(ctx);

  const fleetRoot = new THREE.Group();
  fleetRoot.name = 'HarborBobbingFleet';
  markAuditSkip(fleetRoot);
  ctx.scene.add(fleetRoot);

  const vessels: DrivableVesselSpec[] = [
    {
      id: 'vessel-superyacht',
      name: 'MY Palm Royale (Superyacht)',
      kind: 'superyacht',
      root: superyacht.pivot,
      homeX: SUPERYACHT_CENTER_X,
      homeZ: SUPERYACHT_CENTER_Z,
      homeYaw: Math.PI * 0.5,
      length: SUPERYACHT_LENGTH_X,
      beam: SUPERYACHT_BEAM_Z,
      draftRadius: 4.5,
      maxForwardSpeed: 18.5,
      maxReverseSpeed: -6.5,
      accel: 7.2,
      turnRate: 0.58,
      chaseDist: 38.0,
      chaseHeight: 13.5,
      lookAhead: 12.0,
      helmOffset: { x: 0, y: 5.55, z: 5.2 },
      boardOffsets: [
        { x: 0, y: 5.4, z: 4.8, radius: 5.6 },      // Wheelhouse Bridge Deck
        { x: -4.8, y: 2.2, z: -14.5, radius: 5.8 }, // Gangway / Main Marina Pier side
      ],
      homeDockExit: {
        x: SUPERYACHT_GANGWAY_X,
        y: MAIN_MARINA_PIER_DECK_Y,
        z: MAIN_MARINA_PIER_Z,
        yaw: 0,
      },
      setMooredAtHome: superyacht.setMooredAtHome,
    },
    {
      id: 'vessel-cargo-ship',
      name: 'MV Atlantic Star (Frachtschiff)',
      kind: 'cargo',
      root: cargoShip.pivot,
      homeX: CARGO_SHIP_CENTER_X,
      homeZ: CARGO_SHIP_CENTER_Z,
      homeYaw: 0,
      length: CARGO_SHIP_LENGTH_Z,
      beam: CARGO_SHIP_BEAM_X,
      draftRadius: 6.8,
      maxForwardSpeed: 14.0,
      maxReverseSpeed: -5.0,
      accel: 4.4,
      turnRate: 0.36,
      chaseDist: 62.0,
      chaseHeight: 24.5,
      lookAhead: 18.0,
      helmOffset: { x: 0, y: 16.6, z: -27.2 },
      boardOffsets: [
        { x: -7.6, y: 1.5, z: -26.0, radius: 6.5 }, // Aft bridge quay side
        { x: -7.6, y: 1.5, z: 0.0, radius: 6.5 },   // Midship quay side
        { x: -7.6, y: 1.5, z: 22.0, radius: 6.5 },  // Forward quay side
      ],
      homeDockExit: {
        x: 138.8,
        y: 0,
        z: CARGO_SHIP_CENTER_Z - 24.0,
        yaw: -Math.PI * 0.5,
      },
      setMooredAtHome: cargoShip.setMooredAtHome,
    },
  ];

  // 1. Sailboat 1 ("SY Mistral '86", 20m under full Dacron regatta sails moored at Pontoon 1 outer end!)
  const mistralGroup = buildDetailedSailboat({
    length: 20.0,
    beam: 5.0,
    hullHex: 0x13294b,
    coveStripeHex: 0xfacc15,
    sailsUp: true,
  });
  mistralGroup.position.set(193.0, WATER_Y, PONTOON_ZS[0]);
  mistralGroup.rotation.y = Math.PI - 0.06;
  fleetRoot.add(mistralGroup);
  vessels.push({
    id: 'vessel-sailboat-mistral',
    name: "SY Mistral '86 (Segelschiff)",
    kind: 'sailboat',
    root: mistralGroup,
    homeX: 193.0,
    homeZ: PONTOON_ZS[0],
    homeYaw: Math.PI - 0.06,
    length: 20.0,
    beam: 5.0,
    draftRadius: 2.3,
    maxForwardSpeed: 15.5,
    maxReverseSpeed: -4.8,
    accel: 6.8,
    turnRate: 0.95,
    chaseDist: 23.0,
    chaseHeight: 8.5,
    lookAhead: 6.0,
    helmOffset: { x: 0, y: 1.45, z: -5.8 },
    boardOffsets: [{ x: 2.2, y: 1.2, z: 2.0, radius: 6.6 }],
    homeDockExit: { x: 186.2, y: WATER_Y + 0.48, z: PONTOON_ZS[0], yaw: -Math.PI * 0.5 },
  });

  // 2. Sailboat 2 ("SY Paradiso", 17.8m moored at Pontoon 2 outer T-head)
  const paradisoGroup = buildDetailedSailboat({
    length: 17.8,
    beam: 4.6,
    hullHex: 0xf8fafc,
    coveStripeHex: 0x9f1239,
    sailsUp: false,
    furledCoverHex: 0x1d4ed8,
  });
  paradisoGroup.position.set(189.0, WATER_Y, PONTOON_ZS[1]);
  paradisoGroup.rotation.y = 0.04;
  fleetRoot.add(paradisoGroup);
  vessels.push({
    id: 'vessel-sailboat-paradiso',
    name: 'SY Paradiso (Segelyacht)',
    kind: 'sailboat',
    root: paradisoGroup,
    homeX: 189.0,
    homeZ: PONTOON_ZS[1],
    homeYaw: 0.04,
    length: 17.8,
    beam: 4.6,
    draftRadius: 2.1,
    maxForwardSpeed: 14.5,
    maxReverseSpeed: -4.8,
    accel: 6.5,
    turnRate: 1.02,
    chaseDist: 19.5,
    chaseHeight: 6.8,
    lookAhead: 5.5,
    helmOffset: { x: 0, y: 1.45, z: -5.1 },
    boardOffsets: [{ x: -2.0, y: 1.2, z: -1.5, radius: 6.4 }],
    homeDockExit: { x: 182.2, y: WATER_Y + 0.48, z: PONTOON_ZS[1], yaw: -Math.PI * 0.5 },
  });

  // 3. 6 Private 80s Motor Yachts moored stern-to-pontoon (Mediterranean style!) across Pontoons 1, 2 & 3
  const yachtBerths: ReadonlyArray<{
    id: string;
    name: string;
    variant: MotorYachtVariant;
    x: number;
    z: number;
    pontoonZ: number;
    yaw: number;
    length: number;
    beam: number;
    accentHex: number;
    stripe2Hex: number;
  }> = [
    // Pontoon 1 North side (stern tucked right up to pontoon, bow pointing -Z into 39m+ open fairway!)
    { id: 'vessel-yacht-1', name: "Miami Scarab 38 '86", variant: 'offshore', x: 155.5, z: PONTOON_ZS[0] - 8.4, pontoonZ: PONTOON_ZS[0], yaw: Math.PI, length: 12.6, beam: 3.3, accentHex: 0x2dd4bf, stripe2Hex: 0xff3e9d },
    { id: 'vessel-yacht-2', name: 'Coral Express 46', variant: 'express', x: 164.0, z: PONTOON_ZS[0] - 9.3, pontoonZ: PONTOON_ZS[0], yaw: Math.PI, length: 14.4, beam: 3.9, accentHex: 0xf43f5e, stripe2Hex: 0x38bdf8 },
    { id: 'vessel-yacht-3', name: 'Sunseeker 56 Flybridge', variant: 'flybridge', x: 173.5, z: PONTOON_ZS[0] - 10.5, pontoonZ: PONTOON_ZS[0], yaw: Math.PI, length: 16.8, beam: 4.6, accentHex: 0x1e3a8a, stripe2Hex: 0xfbbf24 },
    // Pontoon 2 South side (stern to pontoon, bow pointing +Z into 37m+ open fairway!)
    { id: 'vessel-yacht-4', name: 'Vice Cigarette 38', variant: 'offshore', x: 156.5, z: PONTOON_ZS[1] + 8.2, pontoonZ: PONTOON_ZS[1], yaw: 0, length: 12.2, beam: 3.2, accentHex: 0xff4fb8, stripe2Hex: 0x2cf6ff },
    { id: 'vessel-yacht-5', name: 'Biscayne 56 Yacht', variant: 'flybridge', x: 166.5, z: PONTOON_ZS[1] + 10.7, pontoonZ: PONTOON_ZS[1], yaw: 0, length: 17.2, beam: 4.7, accentHex: 0x0d9488, stripe2Hex: 0xfef08a },
    // Pontoon 3 South side (stern to pontoon, bow pointing +Z into 32m+ open fairway!)
    { id: 'vessel-yacht-6', name: "Azimut '85 Cruiser", variant: 'express', x: 161.5, z: PONTOON_ZS[2] + 9.6, pontoonZ: PONTOON_ZS[2], yaw: 0, length: 15.0, beam: 4.1, accentHex: 0x2563eb, stripe2Hex: 0xf97316 },
  ];

  for (let i = 0; i < yachtBerths.length; i++) {
    const b = yachtBerths[i];
    const group = buildDetailedMotorYacht({
      variant: b.variant,
      length: b.length,
      beam: b.beam,
      accentHex: b.accentHex,
      stripe2Hex: b.stripe2Hex,
    });
    group.position.set(b.x, WATER_Y, b.z);
    group.rotation.y = b.yaw;
    fleetRoot.add(group);

    const isOffshore = b.variant === 'offshore';
    const isFly = b.variant === 'flybridge';
    vessels.push({
      id: b.id,
      name: b.name,
      kind: 'yacht',
      root: group,
      homeX: b.x,
      homeZ: b.z,
      homeYaw: b.yaw,
      length: b.length,
      beam: b.beam,
      draftRadius: b.beam * 0.46,
      maxForwardSpeed: isOffshore ? 31.0 : isFly ? 22.5 : 26.5,
      maxReverseSpeed: -7.5,
      accel: isOffshore ? 16.5 : 11.5,
      turnRate: isOffshore ? 1.55 : 1.18,
      chaseDist: isFly ? 17.5 : 13.5,
      chaseHeight: isFly ? 5.6 : 4.2,
      lookAhead: 4.8,
      helmOffset: { x: 0, y: isFly ? 2.65 : 1.35, z: -0.6 },
      boardOffsets: [
        { x: 0, y: 1.0, z: -b.length * 0.44, radius: 5.8 }, // Stern swim platform next to pontoon!
        { x: 0, y: 1.2, z: 0, radius: 5.5 },
      ],
      homeDockExit: {
        x: b.x,
        y: WATER_Y + 0.48,
        z: b.pontoonZ,
        yaw: -Math.PI * 0.5,
      },
    });
  }

  return {
    vessels,
    update(elapsed: number): void {
      superyacht.radar.rotation.y = elapsed * 1.85;
      cargoShip.radar.rotation.y = -elapsed * 1.35;
    },
  };
}
