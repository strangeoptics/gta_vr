import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { ShopHooks, WorldInteractable } from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { createCharacter, type AnimatedCharacter } from '../kit/CharacterFactory';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
  getStuccoTexture,
} from '../kit/MaterialLibrary';
import {
  isInsideVideoStore,
  VIDEO_BASE_Y,
  VIDEO_CEIL_Y,
  VIDEO_CENTER_X,
  VIDEO_CENTER_Z,
  VIDEO_DOOR_HEIGHT,
  VIDEO_DOOR_X_MAX,
  VIDEO_DOOR_X_MIN,
  VIDEO_FLOOR_Y,
  VIDEO_INT_MAX_X,
  VIDEO_INT_MAX_Z,
  VIDEO_INT_MIN_X,
  VIDEO_INT_MIN_Z,
  VIDEO_MAX_X,
  VIDEO_MAX_Z,
  VIDEO_MIN_X,
  VIDEO_MIN_Z,
  VIDEO_ROOF_Y,
  VIDEO_SHOP_TOP_Y,
} from './VideoStoreLayout';
import {
  getApartmentBlockFacadeTextures,
  getReturnDropBoxTexture,
  getSidewalkAFrameTexture,
  getTicketStubSignTexture,
  getVhsCoverAtlasTexture,
  getVideoStoreAisleSignTexture,
  getVideoStoreCarpetTexture,
  getVideoStoreFacadeSignTexture,
  VHS_ATLAS_COLS,
  VHS_ATLAS_COUNT,
  VHS_ATLAS_ROWS,
} from './VideoStoreTextures';
import { drawVideoStorePromoScreen } from './VhsTvRenderer';

export interface VideoStoreBuildContext extends BuildKitContext {
  interactables: WorldInteractable[];
  shopHooks?: ShopHooks;
}

export interface VideoStoreHandle {
  readonly buildingGroup: THREE.Group;
  readonly interiorGroup: THREE.Group;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

function createAtlasCellPlaneGeometry(
  width: number,
  height: number,
  cellIndex: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  const idx = ((cellIndex % VHS_ATLAS_COUNT) + VHS_ATLAS_COUNT) % VHS_ATLAS_COUNT;
  const col = idx % VHS_ATLAS_COLS;
  const row = Math.floor(idx / VHS_ATLAS_COLS);
  const padU = 0.008;
  const padV = 0.008;
  const uMin = col / VHS_ATLAS_COLS + padU;
  const uMax = (col + 1) / VHS_ATLAS_COLS - padU;
  const vMax = 1 - row / VHS_ATLAS_ROWS - padV;
  const vMin = 1 - (row + 1) / VHS_ATLAS_ROWS + padV;

  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) > 0.5 ? uMax : uMin, uv.getY(i) > 0.5 ? vMax : vMin);
  }
  uv.needsUpdate = true;
  return geo;
}

function placeVhsGondola(
  intKit: WorldBuilder,
  cx: number,
  cz: number,
  lengthZ: number,
  shelfMat: THREE.Material,
  caseMat: THREE.Material,
  coverAtlasMat: THREE.Material,
  neonTrimMat: THREE.Material,
  coverSeed: number,
  tag: string
): void {
  const baseY = VIDEO_FLOOR_Y;
  const gondolaW = 0.84;
  const gondolaH = 1.62;

  // Solid center divider + wooden shelf core
  intKit.placeBoxOn(gondolaW, gondolaH, lengthZ, cx, baseY, cz, shelfMat, {
    collidePlayer: true,
    cameraBlock: false,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag,
  });

  // Top neon accent strip along gondola spine
  intKit.addBox(0.06, 0.04, lengthZ - 0.08, cx, baseY + gondolaH + 0.02, cz, neonTrimMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });

  // 3 tiers of 80s VHS cassette boxes on both West (-X) and East (+X) sides!
  const tierYs = [baseY + 0.42, baseY + 0.86, baseY + 1.3];
  const slots = Math.max(4, Math.floor((lengthZ - 0.4) / 0.46));
  const stepZ = (lengthZ - 0.5) / slots;

  for (const side of [-1, 1] as const) {
    const faceX = cx + side * (gondolaW * 0.5 + 0.045);
    const coverX = cx + side * (gondolaW * 0.5 + 0.072);
    const rotY = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    for (let t = 0; t < tierYs.length; t++) {
      const sy = tierYs[t];
      // Shelf lip
      intKit.addBox(0.08, 0.03, lengthZ - 0.06, cx + side * (gondolaW * 0.5 + 0.03), sy - 0.14, cz, shelfMat, {
        castShadow: false,
        receiveShadow: false,
        tier: 'detail',
      });

      for (let s = 0; s < slots; s++) {
        const sz = cz - (lengthZ - 0.5) * 0.5 + (s + 0.5) * stepZ;
        const cellIdx = (coverSeed + t * 5 + s * 3 + (side > 0 ? 2 : 0)) % VHS_ATLAS_COUNT;

        // Black plastic VHS slipcase body
        intKit.addBox(0.04, 0.24, 0.17, faceX, sy, sz, caseMat, {
          castShadow: false,
          receiveShadow: false,
          tier: 'detail',
        });
        // Procedural 80s movie parody cover artwork
        intKit.addStaticGeometry(
          createAtlasCellPlaneGeometry(0.16, 0.23, cellIdx),
          coverAtlasMat,
          coverX,
          sy,
          sz,
          {
            rotY,
            castShadow: false,
            receiveShadow: false,
            tier: 'detail',
          }
        );
      }
    }
  }
}

/**
 * Builds the walkable 1980s VHS Video Rental Store ("SUNSET VIDEO") on Sunset Boulevard
 * in the SW quadrant of Block NE (right beside Hotel Hedera).
 */
export function buildVideoStore(ctx: VideoStoreBuildContext): VideoStoreHandle {
  const kit = new WorldBuilder(ctx, 'SunsetVideo');
  const intKit = new WorldBuilder(ctx, 'SunsetVideo:Interior', kit.group);
  const mats = getSharedMaterials();
  const npcs: AnimatedCharacter[] = [];

  // Smooth indoor 3rd-person camera framing & zone name
  ctx.cameraZones?.push({
    id: 'sunset-video-store',
    minX: VIDEO_INT_MIN_X - 0.2,
    maxX: VIDEO_INT_MAX_X + 0.2,
    minZ: VIDEO_INT_MIN_Z - 0.2,
    maxZ: VIDEO_MAX_Z + 0.2,
    maxPlayerY: VIDEO_CEIL_Y - 0.2,
    distance: 2.75,
    height: 1.68,
    maxCamY: VIDEO_CEIL_Y - 0.58,
    yLift: 0.15,
    blendSpeed: 7.5,
    minClipDist: 0.65,
    clipPad: 0.26,
  });

  ctx.zoneVolumes?.push({
    minX: VIDEO_INT_MIN_X - 0.3,
    maxX: VIDEO_INT_MAX_X + 0.3,
    minZ: VIDEO_INT_MIN_Z - 0.3,
    maxZ: VIDEO_MAX_Z + 0.4,
    priority: 26,
    resolveName: () => 'Sunset Video — 80er VHS-Videothek',
  });

  // Materials (bright sunny-yellow & royal-blue ground floor + slate-blue coastal residential block above!)
  const yellowFacadeMat = createWallMaterial({
    map: getStuccoTexture('#f6d448', 8641, 3, 2),
    roughness: 0.72,
  });
  const royalBlueFasciaMat = getSolidMaterial(0x1144b8, 0.56, 0.08);
  const darkCharcoalMat = getSolidMaterial(0x1e222a, 0.68, 0.16);
  const roofMat = getSolidMaterial(0x3a3644, 0.88, 0.04);
  const coastalSlateMat = createWallMaterial({
    map: getStuccoTexture('#476f87', 8642, 4, 2),
    roughness: 0.78,
  });
  const aptTex = getApartmentBlockFacadeTextures();
  const aptWallMat = new THREE.MeshStandardMaterial({
    map: aptTex.map,
    emissive: 0xffffff,
    emissiveMap: aptTex.emissiveMap,
    emissiveIntensity: 0.32, // Strictly <= 0.35 bloom safety for large surfaces
    roughness: 0.76,
    metalness: 0.04,
  });

  const interiorWallMat = getSolidMaterial(0xe8eef6, 0.84, 0.04);
  const ceilingMat = getSolidMaterial(0xdce6f2, 0.88, 0.04);
  const shelfMat = getSolidMaterial(0x153a8a, 0.58, 0.1);
  const counterMat = getSolidMaterial(0x10337a, 0.54, 0.12);
  const vhsCaseMat = getSolidMaterial(0x141620, 0.72, 0.08);
  const frameMat = getSolidMaterial(0x1b202a, 0.52, 0.22);

  const neonPinkMat = createNeonMaterial(0xff3e9d, 1.42);
  const neonCyanMat = createNeonMaterial(0x2cf6ff, 1.42);
  const neonGoldMat = createNeonMaterial(0xfacc15, 1.38);
  const warmCeilingTubeMat = createNeonMaterial(0xfff1d6, 1.26);

  const carpetMat = new THREE.MeshStandardMaterial({
    map: getVideoStoreCarpetTexture(),
    roughness: 0.92,
    metalness: 0.02,
    emissive: new THREE.Color(0x101c3a),
    emissiveIntensity: 0.14,
  });

  const coverAtlasTex = getVhsCoverAtlasTexture();
  const coverAtlasMat = new THREE.MeshStandardMaterial({
    map: coverAtlasTex,
    emissive: 0xffffff,
    emissiveMap: coverAtlasTex,
    emissiveIntensity: 0.34,
    roughness: 0.38,
    metalness: 0.05,
  });

  const fasciaSignTex = getVideoStoreFacadeSignTexture();
  const fasciaSignMat = new THREE.MeshStandardMaterial({
    map: fasciaSignTex,
    emissive: 0xffffff,
    emissiveMap: fasciaSignTex,
    emissiveIntensity: 0.88,
    roughness: 0.34,
  });

  const ticketStubTex = getTicketStubSignTexture();
  const ticketStubMat = new THREE.MeshStandardMaterial({
    map: ticketStubTex,
    emissive: 0xffffff,
    emissiveMap: ticketStubTex,
    emissiveIntensity: 1.24,
    roughness: 0.28,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9ec5e8,
    roughness: 0.08,
    metalness: 0.18,
    transparent: true,
    opacity: 0.24,
  });

  const widthX = VIDEO_MAX_X - VIDEO_MIN_X; // 30 m
  const depthZ = VIDEO_MAX_Z - VIDEO_MIN_Z; // 23 m
  const shopWallH = VIDEO_SHOP_TOP_Y - VIDEO_BASE_Y; // 5.2 m ground-floor video store
  const wallT = 0.6;

  // =========================================================================
  // 1. GROUND-FLOOR STOREFRONT BASE (Bright Yellow Pillars + Royal Blue Fascia!)
  // =========================================================================
  // North back wall (ground floor)
  kit.placeBoxOn(widthX, shopWallH, wallT, VIDEO_CENTER_X, VIDEO_BASE_Y, VIDEO_MIN_Z + wallT * 0.5, yellowFacadeMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-north-wall',
  });
  // West street-facing corner wall & East wall (bright yellow base, 1 clean shell box each)
  kit.placeBoxOn(wallT, shopWallH, depthZ - wallT, VIDEO_MIN_X + wallT * 0.5, VIDEO_BASE_Y, VIDEO_CENTER_Z + wallT * 0.5, yellowFacadeMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-west-wall',
  });
  kit.placeBoxOn(wallT, shopWallH, depthZ - wallT, VIDEO_MAX_X - wallT * 0.5, VIDEO_BASE_Y, VIDEO_CENTER_Z + wallT * 0.5, yellowFacadeMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-east-wall',
  });

  // South front wall on Sunset Blvd (bright yellow pillars, clear mullioned windows, unified royal-blue fascia!)
  const leftFrontW = VIDEO_DOOR_X_MIN - VIDEO_MIN_X; // 12 m
  const rightFrontW = VIDEO_MAX_X - VIDEO_DOOR_X_MAX; // 12 m
  const doorW = VIDEO_DOOR_X_MAX - VIDEO_DOOR_X_MIN; // 6 m
  const frontZ = VIDEO_MAX_Z - wallT * 0.5;

  // Single unified royal-blue fascia band spanning the entire Sunset Blvd front (y = 3.7 .. 5.2)
  kit.placeBoxOn(widthX + 0.12, shopWallH - 3.7, wallT + 0.08, VIDEO_CENTER_X, VIDEO_BASE_Y + 3.7, frontZ, royalBlueFasciaMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-front-fascia',
  });

  for (const [cx, segW, sideTag] of [
    [VIDEO_MIN_X + leftFrontW * 0.5, leftFrontW, 'left'],
    [VIDEO_DOOR_X_MAX + rightFrontW * 0.5, rightFrontW, 'right'],
  ] as const) {
    // Low sunny-yellow bulkhead under wide display window
    kit.placeBoxOn(segW, 0.72, wallT, cx, VIDEO_BASE_Y, frontZ, yellowFacadeMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: `sunset-video-front-base-${sideTag}`,
    });
    // Clear display window glass pane (lets you see the VHS shelves inside from the street!)
    kit.addStaticGeometry(
      new THREE.PlaneGeometry(segW - 1.4, 2.98),
      glassMat,
      cx,
      VIDEO_BASE_Y + 0.72 + 1.49,
      frontZ + 0.04,
      { castShadow: false, receiveShadow: false, tag: `sunset-video-window-${sideTag}` }
    );
    kit.addCollider({
      minX: cx - (segW - 1.4) * 0.5,
      maxX: cx + (segW - 1.4) * 0.5,
      minY: VIDEO_BASE_Y + 0.72,
      maxY: VIDEO_BASE_Y + 3.7,
      minZ: frontZ - 0.15,
      maxZ: frontZ + 0.15,
      tag: `sunset-video-window-col-${sideTag}`,
    });
    // Dark window mullion bars (vertical dividers matching the photo)
    for (const mOff of [-2.4, 2.4]) {
      kit.placeBoxOn(0.09, 2.98, 0.14, cx + mOff, VIDEO_BASE_Y + 0.72, frontZ, darkCharcoalMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
    // Bright sunny-yellow outer & inner structural pillars
    const pillarX = sideTag === 'left' ? VIDEO_MIN_X + 0.45 : VIDEO_MAX_X - 0.45;
    kit.placeBoxOn(0.9, 3.7, wallT + 0.08, pillarX, VIDEO_BASE_Y, frontZ, yellowFacadeMat, {
      collidePlayer: true,
      collideVehicle: true,
      tier: 'detail',
    });
    const innerPillarX = sideTag === 'left' ? VIDEO_DOOR_X_MIN - 0.4 : VIDEO_DOOR_X_MAX + 0.4;
    kit.placeBoxOn(0.8, 3.7, wallT + 0.08, innerPillarX, VIDEO_BASE_Y, frontZ, yellowFacadeMat, {
      collidePlayer: true,
      collideVehicle: true,
      tier: 'detail',
    });
  }

  // Thin transom fill between door top (3.45) and blue fascia bottom (3.7)
  kit.addBox(doorW, 0.28, wallT, VIDEO_CENTER_X, VIDEO_BASE_Y + VIDEO_DOOR_HEIGHT + 0.14, frontZ, yellowFacadeMat, {
    collidePlayer: true,
    collideVehicle: true,
    tier: 'detail',
  });
  kit.addBox(widthX + 0.24, 0.16, 0.14, VIDEO_CENTER_X, VIDEO_BASE_Y + 3.68, VIDEO_MAX_Z + 0.06, yellowFacadeMat, {
    castShadow: false,
    tier: 'detail',
  });
  kit.addBox(widthX + 0.24, 0.16, 0.14, VIDEO_CENTER_X, VIDEO_SHOP_TOP_Y - 0.06, VIDEO_MAX_Z + 0.06, yellowFacadeMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Glowing Royal-Blue & Yellow Fascia Banners on right & left South frieze + West corner frieze
  kit.addStaticGeometry(
    new THREE.PlaneGeometry(9.6, 1.24),
    fasciaSignMat,
    VIDEO_DOOR_X_MAX + rightFrontW * 0.5,
    VIDEO_BASE_Y + 4.46,
    VIDEO_MAX_Z + 0.1,
    { castShadow: false, receiveShadow: false, tag: 'sunset-video-fascia-right' }
  );
  kit.addStaticGeometry(
    new THREE.PlaneGeometry(9.6, 1.24),
    fasciaSignMat,
    VIDEO_MIN_X + leftFrontW * 0.5,
    VIDEO_BASE_Y + 4.46,
    VIDEO_MAX_Z + 0.1,
    { castShadow: false, receiveShadow: false, tag: 'sunset-video-fascia-left' }
  );
  kit.addStaticGeometry(
    new THREE.PlaneGeometry(10.8, 1.24),
    fasciaSignMat,
    VIDEO_MIN_X - 0.1,
    VIDEO_BASE_Y + 4.46,
    VIDEO_CENTER_Z + 2.5,
    { rotY: -Math.PI * 0.5, castShadow: false, receiveShadow: false, tag: 'sunset-video-fascia-west' }
  );

  // Iconic TILTED Blue-and-Yellow Ticket-Stub Hero Sign right above the main entrance (like the photo!)
  kit.addStaticGeometry(
    new THREE.PlaneGeometry(6.8, 2.55),
    ticketStubMat,
    VIDEO_CENTER_X,
    VIDEO_BASE_Y + 4.35,
    VIDEO_MAX_Z + 0.34,
    { rotZ: 0.09, castShadow: false, receiveShadow: false, tag: 'sunset-video-ticket-hero' }
  );
  // Projecting corner blade ticket-stub sign on the SW corner facing Sunset Blvd / Central Ave!
  kit.addStaticGeometry(
    new THREE.PlaneGeometry(2.6, 1.05),
    ticketStubMat,
    VIDEO_MIN_X - 1.35,
    VIDEO_BASE_Y + 4.35,
    VIDEO_MAX_Z - 1.2,
    { rotZ: 0.06, castShadow: false, receiveShadow: false, tag: 'sunset-video-ticket-blade' }
  );

  // =========================================================================
  // 1b. UPPER 4-STORY COASTAL RESIDENTIAL APARTMENT BLOCK (WOHNBLOCK!)
  // =========================================================================
  // Dark charcoal parapet transition band separating ground-floor shop from apartments
  kit.placeBoxOn(widthX + 0.35, 0.72, depthZ + 0.35, VIDEO_CENTER_X, VIDEO_SHOP_TOP_Y, VIDEO_CENTER_Z, darkCharcoalMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-parapet-band',
  });

  // 4-story Coastal Slate-Blue Apartment Block sitting squarely on top of the Video Store!
  const aptBaseY = VIDEO_SHOP_TOP_Y + 0.72; // 6.10 m
  const aptHeight = VIDEO_ROOF_Y - aptBaseY; // 12.88 m (~4 residential stories!)
  const aptW = widthX - 0.8; // Slight architectural setback (29.2 m)
  const aptD = depthZ - 0.8; // (22.2 m)

  kit.placeBoxOn(aptW, aptHeight, aptD, VIDEO_CENTER_X, aptBaseY, VIDEO_CENTER_Z, [
    aptWallMat,
    aptWallMat,
    roofMat,
    roofMat,
    aptWallMat,
    aptWallMat,
  ], {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sunset-video-apartment-tower',
  });

  // Slanted dark charcoal 2nd-floor window awnings along Sunset Blvd facade (just like the photo!)
  for (const ax of [VIDEO_MIN_X + 6.0, VIDEO_CENTER_X, VIDEO_MAX_X - 6.0]) {
    kit.addStaticGeometry(
      new THREE.BoxGeometry(5.8, 0.14, 1.05),
      darkCharcoalMat,
      ax,
      aptBaseY + 3.15,
      VIDEO_MAX_Z - 0.1,
      { rotX: 0.38, castShadow: false, tier: 'detail' }
    );
  }
  // Dark charcoal roof cornice capping the apartment block
  kit.placeBoxOn(aptW + 0.5, 0.55, aptD + 0.5, VIDEO_CENTER_X, VIDEO_ROOF_Y, VIDEO_CENTER_Z, darkCharcoalMat, {
    tag: 'sunset-video-tower-cornice',
  });

  // Signature Arched Barrel-Vault Rooftop Dormer crowning the Sunset Blvd center (like the photo!)
  const dormerY = VIDEO_ROOF_Y + 0.55;
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(2.35, 2.35, 3.4, 6, 1, true, 0, Math.PI),
    darkCharcoalMat,
    VIDEO_CENTER_X,
    dormerY,
    VIDEO_MAX_Z - 2.3,
    { rotX: Math.PI * 0.5, rotZ: Math.PI * 0.5, castShadow: false, tier: 'shell' }
  );
  kit.addStaticGeometry(
    new THREE.CircleGeometry(2.1, 6, 0, Math.PI),
    coastalSlateMat,
    VIDEO_CENTER_X,
    dormerY,
    VIDEO_MAX_Z - 0.58,
    { castShadow: false, tier: 'shell' }
  );

  // Exterior 24H VHS Return Drop-Box & Sidewalk Promo A-Frame Sign + Corner Planter
  const dropTex = getReturnDropBoxTexture();
  const dropMat = new THREE.MeshStandardMaterial({
    map: dropTex,
    emissive: 0xffffff,
    emissiveMap: dropTex,
    emissiveIntensity: 0.32,
    roughness: 0.45,
  });
  kit.placeBoxOn(0.72, 1.24, 0.58, VIDEO_DOOR_X_MAX + 1.35, VIDEO_BASE_Y, VIDEO_MAX_Z + 0.34, royalBlueFasciaMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'sunset-video-drop-box',
  });
  kit.addStaticGeometry(new THREE.PlaneGeometry(0.64, 0.82), dropMat, VIDEO_DOOR_X_MAX + 1.35, VIDEO_BASE_Y + 0.74, VIDEO_MAX_Z + 0.65, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  const aframeTex = getSidewalkAFrameTexture();
  const aframeMat = new THREE.MeshStandardMaterial({
    map: aframeTex,
    emissive: 0xffffff,
    emissiveMap: aframeTex,
    emissiveIntensity: 0.38,
    roughness: 0.4,
  });
  kit.placeBoxOn(0.86, 1.28, 0.16, VIDEO_DOOR_X_MIN - 1.6, VIDEO_BASE_Y, VIDEO_MAX_Z + 1.45, frameMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'sunset-video-aframe',
  });
  kit.addStaticGeometry(new THREE.PlaneGeometry(0.78, 1.18), aframeMat, VIDEO_DOOR_X_MIN - 1.6, VIDEO_BASE_Y + 0.66, VIDEO_MAX_Z + 1.54, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // =========================================================================
  // 2. WALKABLE INTERIOR (Built inside Portal-Culled `intKit`!)
  // =========================================================================
  const intW = VIDEO_INT_MAX_X - VIDEO_INT_MIN_X; // 28.8
  const intD = VIDEO_INT_MAX_Z - VIDEO_INT_MIN_Z; // 21.8

  // Interior floor slab (VIDEO_FLOOR_Y = 0.26, >= 0.08m over sidewalk, receiveShadow=false)
  intKit.addBox(intW + 0.2, 0.08, intD + 0.2, VIDEO_CENTER_X, VIDEO_FLOOR_Y - 0.04, VIDEO_CENTER_Z, carpetMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag: 'sunset-video-floor',
  });
  // Smooth step-up threshold mat at entrance
  intKit.addBox(doorW - 0.1, 0.075, 0.9, VIDEO_CENTER_X, VIDEO_BASE_Y + 0.038, VIDEO_MAX_Z - 0.15, darkCharcoalMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });

  // Interior ceiling & warm fluorescent tube strips
  intKit.addBox(intW + 0.1, 0.16, intD + 0.1, VIDEO_CENTER_X, VIDEO_CEIL_Y + 0.08, VIDEO_CENTER_Z, ceilingMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
    tier: 'shell',
  });
  for (const lz of [-35.5, -28.5, -21.5]) {
    intKit.addBox(22.0, 0.05, 0.12, VIDEO_CENTER_X, VIDEO_CEIL_Y - 0.04, lz, warmCeilingTubeMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
  }

  // Interior matte accent walls (offset >= 0.04m inside exterior walls to avoid Z-fighting)
  intKit.addBox(intW - 0.1, VIDEO_CEIL_Y - VIDEO_FLOOR_Y, 0.08, VIDEO_CENTER_X, (VIDEO_FLOOR_Y + VIDEO_CEIL_Y) * 0.5, VIDEO_INT_MIN_Z + 0.06, interiorWallMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });
  intKit.addBox(0.08, VIDEO_CEIL_Y - VIDEO_FLOOR_Y, intD - 0.1, VIDEO_INT_MIN_X + 0.06, (VIDEO_FLOOR_Y + VIDEO_CEIL_Y) * 0.5, VIDEO_CENTER_Z, interiorWallMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });
  intKit.addBox(0.08, VIDEO_CEIL_Y - VIDEO_FLOOR_Y, intD - 0.1, VIDEO_INT_MAX_X - 0.06, (VIDEO_FLOOR_Y + VIDEO_CEIL_Y) * 0.5, VIDEO_CENTER_Z, interiorWallMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });

  // Interior neon perimeter cornice tubes
  intKit.addBox(intW - 0.4, 0.06, 0.06, VIDEO_CENTER_X, VIDEO_CEIL_Y - 0.18, VIDEO_INT_MIN_Z + 0.14, neonPinkMat, {
    castShadow: false,
    tier: 'shell',
  });
  intKit.addBox(0.06, 0.06, intD - 0.4, VIDEO_INT_MIN_X + 0.14, VIDEO_CEIL_Y - 0.18, VIDEO_CENTER_Z, neonCyanMat, {
    castShadow: false,
    tier: 'shell',
  });
  intKit.addBox(0.06, 0.06, intD - 0.4, VIDEO_INT_MAX_X - 0.14, VIDEO_CEIL_Y - 0.18, VIDEO_CENTER_Z, neonCyanMat, {
    castShadow: false,
    tier: 'shell',
  });

  // =========================================================================
  // 3. 4 DOUBLE-SIDED VHS GONDOLA AISLES + OVERHEAD GENRE SIGNS
  // =========================================================================
  const aisleConfigs: ReadonlyArray<{
    x: number;
    z: number;
    len: number;
    title: string;
    sub: string;
    accentHex: string;
    neonMat: THREE.Material;
    seed: number;
  }> = [
    { x: 24.4, z: -27.5, len: 11.2, title: 'ACTION & COPS', sub: "COBRA COPS '86 · TOP SURF", accentHex: '#ff3e9d', neonMat: neonPinkMat, seed: 0 },
    { x: 29.4, z: -27.5, len: 11.2, title: 'SCI-FI & CYBER', sub: 'ZURÜCK ZUM STRAND · CYBORG', accentHex: '#2cf6ff', neonMat: neonCyanMat, seed: 1 },
    { x: 40.6, z: -27.5, len: 11.2, title: 'HORROR & THRILLER', sub: 'NEON-HAI IV · PALM PIER', accentHex: '#4ade80', neonMat: neonGoldMat, seed: 2 },
    { x: 45.6, z: -27.5, len: 11.2, title: 'KULT & KUNG FU', sub: "LASER-KARATE '86 · KLASSIKER", accentHex: '#facc15', neonMat: neonPinkMat, seed: 3 },
  ];

  for (let i = 0; i < aisleConfigs.length; i++) {
    const a = aisleConfigs[i];
    placeVhsGondola(
      intKit,
      a.x,
      a.z,
      a.len,
      shelfMat,
      vhsCaseMat,
      coverAtlasMat,
      a.neonMat,
      a.seed,
      `sunset-video-gondola-${i}`
    );

    // Overhead genre sign hanging cleanly above aisle
    const signTex = getVideoStoreAisleSignTexture(a.title, a.sub, a.accentHex);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffffff,
      emissiveMap: signTex,
      emissiveIntensity: 0.92,
      roughness: 0.3,
    });
    intKit.addBox(2.5, 0.62, 0.1, a.x, VIDEO_CEIL_Y - 0.85, a.z + 2.8, signMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
  }

  // Front-center "NEUHEITEN '86" Island Display right inside the entrance (x = 35.0, z = -23.5)
  const islandX = VIDEO_CENTER_X;
  const islandZ = -23.5;
  intKit.placeBoxOn(2.4, 1.18, 1.4, islandX, VIDEO_FLOOR_Y, islandZ, counterMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag: 'sunset-video-new-releases-stand',
  });
  // Softly glowing golden-yellow neon tabletop (clearly glowing, toned down from original 1.38)
  const tableTopGoldMat = createNeonMaterial(0xfacc15, 1.12);
  intKit.addBox(2.46, 0.05, 1.46, islandX, VIDEO_FLOOR_Y + 1.2, islandZ, tableTopGoldMat, {
    castShadow: false,
    tier: 'shell',
  });
  // Featured 6 rentable VHS covers displayed standing upright on top of the New Releases island!
  for (let i = 0; i < 6; i++) {
    const fx = islandX - 0.9 + i * 0.36;
    intKit.addBox(0.24, 0.34, 0.06, fx, VIDEO_FLOOR_Y + 1.4, islandZ, vhsCaseMat, {
      castShadow: false,
      tier: 'detail',
    });
    intKit.addStaticGeometry(
      createAtlasCellPlaneGeometry(0.22, 0.32, i),
      coverAtlasMat,
      fx,
      VIDEO_FLOOR_Y + 1.4,
      islandZ + 0.04,
      { castShadow: false, receiveShadow: false, tier: 'detail' }
    );
  }

  // =========================================================================
  // 4. FRAMED 80s MOVIE PARODY POSTERS ON WALLS
  // =========================================================================
  const posterW = 1.45;
  const posterH = 2.05;
  const posterY = VIDEO_FLOOR_Y + 2.25;

  // 6 large framed parody posters along North back wall
  for (let i = 0; i < 6; i++) {
    const px = 23.0 + i * 4.8;
    intKit.addBox(posterW + 0.16, posterH + 0.16, 0.08, px, posterY, VIDEO_INT_MIN_Z + 0.14, frameMat, {
      castShadow: false,
      tier: 'detail',
    });
    intKit.addStaticGeometry(
      createAtlasCellPlaneGeometry(posterW, posterH, i),
      coverAtlasMat,
      px,
      posterY,
      VIDEO_INT_MIN_Z + 0.2,
      { castShadow: false, receiveShadow: false, tier: 'detail' }
    );
  }
  // 3 posters along West wall & 3 along East wall
  for (let i = 0; i < 3; i++) {
    const pz = -35.5 + i * 6.5;
    intKit.addBox(0.08, posterH + 0.16, posterW + 0.16, VIDEO_INT_MIN_X + 0.14, posterY, pz, frameMat, {
      castShadow: false,
      tier: 'detail',
    });
    intKit.addStaticGeometry(
      createAtlasCellPlaneGeometry(posterW, posterH, 6 + i),
      coverAtlasMat,
      VIDEO_INT_MIN_X + 0.2,
      posterY,
      pz,
      { rotY: Math.PI * 0.5, castShadow: false, receiveShadow: false, tier: 'detail' }
    );

    intKit.addBox(0.08, posterH + 0.16, posterW + 0.16, VIDEO_INT_MAX_X - 0.14, posterY, pz, frameMat, {
      castShadow: false,
      tier: 'detail',
    });
    intKit.addStaticGeometry(
      createAtlasCellPlaneGeometry(posterW, posterH, 9 + i),
      coverAtlasMat,
      VIDEO_INT_MAX_X - 0.2,
      posterY,
      pz,
      { rotY: -Math.PI * 0.5, castShadow: false, receiveShadow: false, tier: 'detail' }
    );
  }

  // =========================================================================
  // 5. MAIN RENTAL COUNTER (VERLEIH-THEKE) + LIVE DEMO CRT + REWIND STATION
  // =========================================================================
  const counterX = VIDEO_CENTER_X;
  const counterZ = -35.2;
  intKit.placeBoxOn(6.2, 1.06, 1.05, counterX, VIDEO_FLOOR_Y, counterZ, counterMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag: 'sunset-video-counter',
  });
  const counterTopMat = createNeonMaterial(0x2cf6ff, 1.1);
  intKit.addBox(6.28, 0.06, 1.12, counterX, VIDEO_FLOOR_Y + 1.08, counterZ, counterTopMat, {
    castShadow: false,
    tier: 'shell',
  });

  // Overhead "VERLEIH-THEKE · BE KIND, REWIND!" banner
  const counterBannerTex = getVideoStoreAisleSignTexture(
    'VERLEIH-THEKE',
    'BE KIND, REWIND! · AUSLEIHE AB $10',
    '#ff3e9d'
  );
  const counterBannerMat = new THREE.MeshStandardMaterial({
    map: counterBannerTex,
    emissive: 0xffffff,
    emissiveMap: counterBannerTex,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  intKit.addBox(4.8, 0.95, 0.12, counterX, VIDEO_CEIL_Y - 0.85, counterZ - 0.2, counterBannerMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });

  // Retro checkout register & VHS rewinder box on counter
  intKit.placeBoxOn(0.55, 0.34, 0.44, counterX - 1.6, VIDEO_FLOOR_Y + 1.11, counterZ, mats.darkMetal, {
    castShadow: false,
    tier: 'detail',
  });
  intKit.placeBoxOn(0.42, 0.16, 0.34, counterX + 1.85, VIDEO_FLOOR_Y + 1.11, counterZ + 0.1, vhsCaseMat, {
    castShadow: false,
    tier: 'detail',
  });
  intKit.addBox(0.32, 0.04, 0.04, counterX + 1.85, VIDEO_FLOOR_Y + 1.24, counterZ + 0.28, neonGoldMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Live animated in-store Demo CRT TV on counter (throttled ~8 FPS when player is inside)
  const [promoCanvas, promoCtx] = createCanvas(384, 256);
  const promoTex = new THREE.CanvasTexture(promoCanvas);
  promoTex.colorSpace = THREE.SRGBColorSpace;
  promoTex.minFilter = THREE.LinearFilter;
  promoTex.magFilter = THREE.LinearFilter;
  drawVideoStorePromoScreen(promoCtx, 384, 256, 0);
  promoTex.needsUpdate = true;

  const tvX = counterX + 1.95;
  const tvY = VIDEO_FLOOR_Y + 1.56;
  const tvZ = counterZ - 0.08;
  intKit.placeBoxOn(0.92, 0.72, 0.56, tvX, VIDEO_FLOOR_Y + 1.11, tvZ, mats.darkMetal, {
    castShadow: false,
    tier: 'detail',
  });
  const promoScreenMat = new THREE.MeshStandardMaterial({
    map: promoTex,
    emissive: 0xffffff,
    emissiveMap: promoTex,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const promoScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.52), promoScreenMat);
  promoScreenMesh.position.set(tvX, tvY, tvZ + 0.29);
  markAuditSkip(promoScreenMesh);
  intKit.group.add(promoScreenMesh);

  // =========================================================================
  // 6. 80s VIDEO STORE CLERK & BROWSING CUSTOMERS (CharacterFactory)
  // =========================================================================
  npcs.push(
    createCharacter(intKit.group, {
      x: counterX - 0.35,
      y: VIDEO_FLOOR_Y,
      z: counterZ - 1.15,
      yaw: 0, // Facing +Z toward customers
      shirtHex: 0xff3e9d,
      innerTeeHex: 0x2cf6ff,
      pantsHex: 0x1e293b,
      skinHex: 0xdca583,
      hairHex: 0x2b1b12,
      hasGlasses: true,
      behavior: 'idleCounter',
      phase: 0.4,
    }),
    createCharacter(intKit.group, {
      x: 26.9,
      y: VIDEO_FLOOR_Y,
      z: -25.8,
      yaw: -Math.PI * 0.5,
      shirtHex: 0x2cf6ff,
      innerTeeHex: 0xf8fafc,
      pantsHex: 0xf1f5f9,
      skinHex: 0xc98f6b,
      hairHex: 0x3b2618,
      behavior: 'idleStanding',
      phase: 1.7,
    }),
    createCharacter(intKit.group, {
      x: 43.1,
      y: VIDEO_FLOOR_Y,
      z: -29.2,
      yaw: Math.PI * 0.5,
      shirtHex: 0xfacc15,
      innerTeeHex: 0xff3e9d,
      pantsHex: 0x1e1b4b,
      skinHex: 0xe6b697,
      hairHex: 0x6b3e26,
      behavior: 'idleStanding',
      phase: 3.1,
    })
  );

  // =========================================================================
  // 7. INTERACTABLES
  // =========================================================================
  ctx.interactables.push(
    {
      id: 'sunset-video-counter',
      label: '[F] VHS-Kassetten ausleihen — Sunset Video Theke',
      position: new THREE.Vector3(counterX, VIDEO_FLOOR_Y + 1.05, counterZ + 1.15),
      radius: 3.0,
      onInteract: () => ctx.shopHooks?.onOpenShop('videostore'),
    },
    {
      id: 'sunset-video-new-releases',
      label: '[F] 80er-Film-Neuheiten durchstöbern — Sunset Video',
      position: new THREE.Vector3(islandX, VIDEO_FLOOR_Y + 1.05, islandZ + 1.2),
      radius: 2.6,
      onInteract: () => ctx.shopHooks?.onOpenShop('videostore'),
    },
    {
      id: 'sunset-video-rewind-box',
      label: '[F] 24h VHS-Rückgabe — „Be Kind, Rewind!“',
      position: new THREE.Vector3(VIDEO_DOOR_X_MAX + 1.35, VIDEO_BASE_Y + 1.0, VIDEO_MAX_Z + 1.1),
      radius: 2.1,
      onInteract: () =>
        ctx.shopHooks?.onJobNotice?.(
          '📼 Sunset Video Tipp: Ausgeliehene VHS-Kassetten laufen automatisch als Extra-Kanäle auf dem Retro-TV in Zimmer 301 & der Cliffside Villa!'
        ),
    }
  );

  // Flush both WorldBuilders for optimal static batching & LOD!
  intKit.flush();
  kit.flush();

  let lastPromoDraw = -1;

  return {
    buildingGroup: kit.group,
    interiorGroup: intKit.group,
    update(elapsed: number, _dt: number, playerPos: THREE.Vector3): void {
      if (!isInsideVideoStore(playerPos, 6.0)) return;

      // Throttle in-store promo CRT canvas redraw to ~8 FPS
      if (lastPromoDraw < 0 || elapsed - lastPromoDraw >= 0.125) {
        lastPromoDraw = elapsed;
        drawVideoStorePromoScreen(promoCtx, 384, 256, elapsed);
        promoTex.needsUpdate = true;
      }

      // Gentle idle animation for video store clerk & movie browsers
      for (let i = 0; i < npcs.length; i++) {
        npcs[i].update(elapsed);
      }
    },
  };
}
