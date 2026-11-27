import * as THREE from 'three';
import type { AABB, CameraZoneVolume, WorldInteractable, WorldZoneVolume } from '../../types';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_DECK_MAX_X,
  VILLA_DECK_MAX_Z,
  VILLA_DECK_MIN_X,
  VILLA_DECK_MIN_Z,
  VILLA_FORECOURT_MAX_X,
  VILLA_FORECOURT_MAX_Z,
  VILLA_FORECOURT_MIN_X,
  VILLA_FORECOURT_MIN_Z,
  VILLA_FORECOURT_Y,
  VILLA_FRONT_DOOR_Z,
  VILLA_GF_CEIL_Y,
  VILLA_GF_Y,
  VILLA_LANAI_MAX_X,
  VILLA_LANAI_MAX_Z,
  VILLA_LANAI_MIN_Z,
  VILLA_LANAI_Y,
  VILLA_MAX_X,
  VILLA_MAX_Z,
  VILLA_MIN_X,
  VILLA_MIN_Z,
  VILLA_PARKING_BAYS,
  VILLA_POOL_MAX_X,
  VILLA_POOL_MAX_Z,
  VILLA_POOL_MIN_X,
  VILLA_ROOF_TOP_Y,
  VILLA_SIDE_GATE_Z,
  VILLA_UF_CEIL_Y,
  VILLA_UF_Y,
  VILLA_WALL_T,
  createCliffVillaCameraZones,
  createCliffVillaZoneVolume,
} from './CliffCoastLayout';
import {
  getBoardFormedConcreteTexture,
  getSlateForecourtTexture,
  getTeakDeckTexture,
  getTravertineTileTexture,
  getVillaRealtySignTexture,
} from './CliffCoastTextures';

export interface CliffVillaArchContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  cameraZones: CameraZoneVolume[];
  zoneVolumes: WorldZoneVolume[];
  hasVillaKey: () => boolean;
  onRentVilla: () => void;
}

export interface CliffVillaArchHandle {
  setRentedState(rented: boolean, immediate?: boolean): void;
  update(dt: number): void;
}

export function buildCliffVillaArchitecture(ctx: CliffVillaArchContext): CliffVillaArchHandle {
  ctx.cameraZones.push(...createCliffVillaCameraZones());
  ctx.zoneVolumes.push(createCliffVillaZoneVolume());

  const wb = new WorldBuilder(ctx, 'CliffVillaExterior', ctx.parentGroup);
  const shared = getSharedMaterials();

  const concreteMat = createWallMaterial({
    map: getBoardFormedConcreteTexture(3, 2),
    roughness: 0.76,
    metalness: 0.05,
  });
  const warmPlasterMat = createWallMaterial({
    color: 0xece6dc,
    emissive: 0x3b2d1f,
    emissiveIntensity: 0.22,
    roughness: 0.72,
  });
  const cedarSoffitMat = createWallMaterial({
    map: getTeakDeckTexture(3, 4),
    emissive: 0x2b190f,
    emissiveIntensity: 0.18,
    roughness: 0.68,
  });
  const travertineMat = createWallMaterial({
    map: getTravertineTileTexture(4, 4),
    emissive: 0x33281d,
    emissiveIntensity: 0.2,
    roughness: 0.42,
    metalness: 0.06,
  });
  const slateMat = createWallMaterial({
    map: getSlateForecourtTexture(4, 10),
    roughness: 0.84,
    metalness: 0.06,
  });
  const charcoalMetalMat = getSolidMaterial(0x1f242d, 0.38, 0.74);
  const bronzeFrameMat = getSolidMaterial(0x3a3028, 0.42, 0.65);
  const clearPanoGlassMat = new THREE.MeshStandardMaterial({
    color: 0xa8dce8,
    roughness: 0.08,
    metalness: 0.24,
    transparent: true,
    opacity: 0.24,
  });
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: 0xc2e9f2,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.32,
  });
  const warmLedStripMat = createNeonMaterial(0xffcf86, 1.45);
  const bayLineMat = getSolidMaterial(0xd6c7a9, 0.55, 0.15);

  // ==========================================================================
  // 1. STEPPED BOARD-FORMED CONCRETE CLIFF FOUNDATIONS (gripping rock bluff)
  // ==========================================================================
  // Under main Villa & Lanai (y = 1.2 .. 8.20)
  wb.placeBoxOn(
    VILLA_LANAI_MAX_X - VILLA_MIN_X,
    7.0,
    VILLA_LANAI_MAX_Z - VILLA_MIN_Z,
    (VILLA_MIN_X + VILLA_LANAI_MAX_X) * 0.5,
    1.08,
    (VILLA_MIN_Z + VILLA_LANAI_MAX_Z) * 0.5,
    concreteMat,
    { cameraBlock: true, tag: 'villa-cliff-foundation-main' }
  );
  // Under West Teak Sun Deck (x = 127.1 .. 139.8, z = 527.6 .. 551.35, y = 1.4 .. 8.04 — >=0.10m below deck!)
  wb.placeBoxOn(
    VILLA_DECK_MAX_X - VILLA_DECK_MIN_X - 0.28,
    6.64,
    VILLA_DECK_MAX_Z - VILLA_DECK_MIN_Z - 0.24,
    (VILLA_DECK_MIN_X + VILLA_DECK_MAX_X - 0.08) * 0.5,
    1.4,
    (VILLA_DECK_MIN_Z + VILLA_DECK_MAX_Z - 0.12) * 0.5,
    concreteMat,
    { cameraBlock: true, tag: 'villa-cliff-foundation-deck' }
  );
  // Deep concrete pedestal strictly BELOW Infinity Pool floor (VILLA_POOL_FLOOR_Y = 6.72 -> maxY = 6.56!)
  wb.placeBoxOn(
    VILLA_POOL_MAX_X - VILLA_POOL_MIN_X + 0.6,
    6.76,
    VILLA_POOL_MAX_Z - VILLA_DECK_MIN_Z + 0.8,
    (VILLA_POOL_MIN_X + VILLA_POOL_MAX_X + 0.6) * 0.5,
    -0.2,
    (VILLA_DECK_MIN_Z + VILLA_POOL_MAX_Z + 0.8) * 0.5,
    concreteMat,
    { cameraBlock: true, tag: 'villa-cliff-foundation-pool-sub' }
  );
  // Stepped architectural lower cliff retaining ledge (kept cleanly below Cliffside Stair Flight 1!)
  wb.placeBoxOn(
    26.2,
    2.1,
    3.2,
    140.2,
    1.55,
    VILLA_DECK_MAX_Z + 1.65,
    concreteMat,
    { tag: 'villa-cliff-step-ledge-south' }
  );

  // ==========================================================================
  // 2. SLATE FORECOURT & 4 MARKED PRIVATE PARKING BAYS (West of Villa)
  // ==========================================================================
  const fcW = VILLA_FORECOURT_MAX_X - VILLA_FORECOURT_MIN_X - 0.16;
  const fcD = VILLA_FORECOURT_MAX_Z - VILLA_FORECOURT_MIN_Z;
  wb.placeBoxOn(
    fcW,
    0.42,
    fcD,
    (VILLA_FORECOURT_MIN_X + 0.12 + VILLA_FORECOURT_MAX_X - 0.04) * 0.5,
    VILLA_FORECOURT_Y - 0.42,
    (VILLA_FORECOURT_MIN_Z + VILLA_FORECOURT_MAX_Z) * 0.5,
    slateMat,
    { cameraBlock: true, tag: 'villa-slate-forecourt' }
  );

  // North & South low forecourt retaining curbs
  wb.placeBoxOn(fcW, 0.55, 0.48, 120.8, VILLA_FORECOURT_Y, VILLA_FORECOURT_MIN_Z + 0.24, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'forecourt-curb-n',
  });
  wb.placeBoxOn(fcW, 0.55, 0.48, 120.8, VILLA_FORECOURT_Y, VILLA_FORECOURT_MAX_Z - 0.24, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'forecourt-curb-s',
  });

  // 4 Parking Bay Stripe Dividers, Wheel Stops & Warm Architectural Bollards
  const baySpanZ = 5.3;
  for (let i = 0; i <= VILLA_PARKING_BAYS.length; i++) {
    const lineZ = VILLA_PARKING_BAYS[0].z - baySpanZ * 0.5 + i * baySpanZ;
    wb.addFloorDecal(5.4, 0.14, 122.3, VILLA_FORECOURT_Y, lineZ, bayLineMat);
  }
  for (const bay of VILLA_PARKING_BAYS) {
    // Concrete wheel stop
    wb.placeBoxOn(0.24, 0.14, 2.1, 125.6, VILLA_FORECOURT_Y, bay.z, concreteMat, {
      castShadow: false,
      tier: 'detail',
      tag: 'parking-wheel-stop',
    });
    // Sleek dark-metal driveway bollard light
    wb.placeBoxOn(0.18, 0.76, 0.18, 126.9, VILLA_FORECOURT_Y, bay.z - 2.35, charcoalMetalMat, {
      collidePlayer: true,
      tier: 'detail',
      tag: 'forecourt-bollard',
    });
    wb.addBox(0.2, 0.08, 0.2, 126.9, VILLA_FORECOURT_Y + 0.68, bay.z - 2.35, warmLedStripMat, {
      castShadow: false,
      tag: 'forecourt-bollard-glow',
    });
  }

  // Cantilevered West Entrance Canopy over the Front Door (z = 516.2)
  wb.addBox(3.4, 0.28, 5.2, VILLA_MIN_X - 1.72, VILLA_GF_Y + 3.55, VILLA_FRONT_DOOR_Z, charcoalMetalMat, {
    cameraBlock: true,
    tag: 'villa-entry-canopy',
  });
  wb.addBox(3.1, 0.06, 4.8, VILLA_MIN_X - 1.65, VILLA_GF_Y + 3.36, VILLA_FRONT_DOOR_Z, cedarSoffitMat, {
    castShadow: false,
    tag: 'villa-entry-soffit',
  });
  wb.addBox(0.08, 0.04, 4.2, VILLA_MIN_X - 2.9, VILLA_GF_Y + 3.31, VILLA_FRONT_DOOR_Z, warmLedStripMat, {
    castShadow: false,
    tag: 'villa-entry-led',
  });

  // Welcoming Travertine Entry Step at Front Door (+0.16m -> zero jump needed!)
  wb.placeBoxOn(1.8, VILLA_GF_Y - VILLA_FORECOURT_Y, 4.6, VILLA_MIN_X - 0.92, VILLA_FORECOURT_Y, VILLA_FRONT_DOOR_Z, travertineMat, {
    collidePlayer: true,
    tag: 'villa-entry-step',
  });

  // ==========================================================================
  // 3. GROUND FLOOR SLAB, PERIMETER WALLS & PANORAMIC OCEAN GLAZING
  // ==========================================================================
  const gfFloorThick = 0.22;
  wb.addInteriorSlab(
    VILLA_MAX_X - VILLA_MIN_X - 0.16,
    gfFloorThick,
    VILLA_MAX_Z - VILLA_MIN_Z - 0.16,
    (VILLA_MIN_X + VILLA_MAX_X) * 0.5,
    VILLA_GF_Y - gfFloorThick,
    (VILLA_MIN_Z + VILLA_MAX_Z) * 0.5,
    travertineMat,
    true,
    'villa-gf-slab'
  );

  const gfWallH = VILLA_GF_CEIL_Y - VILLA_GF_Y;
  const doorHalfW = 1.4; // 2.8m grand pivot door opening at z = 516.2
  const doorH = 3.25;

  // West Wall (-X, x = 128.75) split around Front Door (z = 514.8 .. 517.6)
  const wSegNorthLen = (VILLA_FRONT_DOOR_Z - doorHalfW) - VILLA_MIN_Z;
  wb.placeBoxOn(
    VILLA_WALL_T,
    gfWallH,
    wSegNorthLen,
    VILLA_MIN_X + VILLA_WALL_T * 0.5,
    VILLA_GF_Y,
    VILLA_MIN_Z + wSegNorthLen * 0.5,
    [warmPlasterMat, concreteMat, concreteMat, concreteMat, concreteMat, concreteMat],
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'villa-gf-wall-west-n' }
  );
  const wSegSouthStart = VILLA_FRONT_DOOR_Z + doorHalfW;
  const wSegSouthLen = VILLA_MAX_Z - wSegSouthStart;
  wb.placeBoxOn(
    VILLA_WALL_T,
    gfWallH,
    wSegSouthLen,
    VILLA_MIN_X + VILLA_WALL_T * 0.5,
    VILLA_GF_Y,
    wSegSouthStart + wSegSouthLen * 0.5,
    [warmPlasterMat, concreteMat, concreteMat, concreteMat, concreteMat, concreteMat],
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'villa-gf-wall-west-s' }
  );
  // Lintel above front door
  wb.placeBoxOn(
    VILLA_WALL_T,
    gfWallH - doorH,
    doorHalfW * 2,
    VILLA_MIN_X + VILLA_WALL_T * 0.5,
    VILLA_GF_Y + doorH,
    VILLA_FRONT_DOOR_Z,
    concreteMat,
    { collidePlayer: true, cameraBlock: true, tag: 'villa-gf-door-lintel' }
  );
  // Warm vertical cedar wood architectural accent ribs on West facade
  for (let rz = 494.5; rz <= 512.5; rz += 1.2) {
    wb.placeBoxOn(0.08, gfWallH - 0.5, 0.22, VILLA_MIN_X - 0.06, VILLA_GF_Y + 0.25, rz, cedarSoffitMat, {
      castShadow: false,
      tier: 'detail',
      tag: 'villa-west-slat',
    });
  }

  // North Wall (-Z, z = 492.25) strictly between West & East walls
  const nsWallSpanX = VILLA_MAX_X - VILLA_MIN_X - VILLA_WALL_T * 2 - 0.04;
  const nsWallCenterX = (VILLA_MIN_X + VILLA_MAX_X) * 0.5;
  wb.placeBoxOn(
    nsWallSpanX,
    gfWallH,
    VILLA_WALL_T,
    nsWallCenterX,
    VILLA_GF_Y,
    VILLA_MIN_Z + VILLA_WALL_T * 0.5,
    [concreteMat, concreteMat, concreteMat, concreteMat, warmPlasterMat, concreteMat],
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'villa-gf-wall-north' }
  );

  // East Ocean Wall (+X, x = 149.25): Slim steel mullions + floor-to-ceiling ocean glass!
  const eastX = VILLA_MAX_X - VILLA_WALL_T * 0.5;
  for (const colZ of [492.35, 500.0, 507.5, 514.5, 519.65]) {
    wb.placeBoxOn(0.38, gfWallH, 0.38, eastX, VILLA_GF_Y, colZ, charcoalMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-gf-east-col',
    });
  }
  wb.placeBoxOn(
    0.1,
    gfWallH - 0.24,
    VILLA_MAX_Z - VILLA_MIN_Z - 1.2,
    eastX,
    VILLA_GF_Y + 0.12,
    (VILLA_MIN_Z + VILLA_MAX_Z) * 0.5,
    clearPanoGlassMat,
    { collidePlayer: true, castShadow: false, receiveShadow: false, tag: 'villa-gf-east-glass' }
  );

  // South Lanai Wall (+Z, z = 519.75): West study wall + WIDE OPEN 8.6m glass portal (x = 137.8..146.4)!
  const southZ = VILLA_MAX_Z - VILLA_WALL_T * 0.5;
  const portalMinX = 137.8;
  const portalMaxX = 146.4;
  wb.placeBoxOn(
    portalMinX - (VILLA_MIN_X + VILLA_WALL_T + 0.02),
    gfWallH,
    VILLA_WALL_T,
    (VILLA_MIN_X + VILLA_WALL_T + 0.02 + portalMinX) * 0.5,
    VILLA_GF_Y,
    southZ,
    [concreteMat, concreteMat, concreteMat, concreteMat, concreteMat, warmPlasterMat],
    { collidePlayer: true, cameraBlock: true, tag: 'villa-gf-south-west-seg' }
  );
  wb.placeBoxOn(
    (VILLA_MAX_X - VILLA_WALL_T - 0.02) - portalMaxX,
    gfWallH,
    VILLA_WALL_T,
    (portalMaxX + VILLA_MAX_X - VILLA_WALL_T - 0.02) * 0.5,
    VILLA_GF_Y,
    southZ,
    charcoalMetalMat,
    { collidePlayer: true, cameraBlock: true, tag: 'villa-gf-south-east-seg' }
  );
  // Header beam above open 8.6m glass sliding wall (3.65m clear opening height)
  wb.placeBoxOn(
    portalMaxX - portalMinX,
    gfWallH - 3.65,
    0.42,
    (portalMinX + portalMaxX) * 0.5,
    VILLA_GF_Y + 3.65,
    southZ,
    charcoalMetalMat,
    { cameraBlock: true, tag: 'villa-gf-portal-header' }
  );
  // Stacked slid-open glass leaf beside the portal
  wb.placeBoxOn(2.2, 3.6, 0.08, portalMinX + 1.1, VILLA_GF_Y + 0.02, southZ + 0.18, clearPanoGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-gf-sliding-leaf',
  });

  // ==========================================================================
  // 4. COVERED TRAVERTINE LANAI & EXTERIOR COASTAL STAIRCASE TO 1ST FLOOR
  // ==========================================================================
  wb.placeBoxOn(
    VILLA_LANAI_MAX_X - VILLA_MIN_X - 0.1,
    0.26,
    VILLA_LANAI_MAX_Z - VILLA_LANAI_MIN_Z - 0.08,
    (VILLA_MIN_X + 0.1 + VILLA_LANAI_MAX_X) * 0.5,
    VILLA_LANAI_Y - 0.26,
    (VILLA_LANAI_MIN_Z + 0.04 + VILLA_LANAI_MAX_Z - 0.04) * 0.5,
    travertineMat,
    { collidePlayer: true, cameraBlock: true, tag: 'villa-lanai-slab' }
  );
  // East ground-level cliffside travertine terrace (x = 149.54 .. 152.20, z = 492.04 .. 520.00)
  wb.placeBoxOn(
    VILLA_LANAI_MAX_X - (VILLA_MAX_X + 0.04),
    0.26,
    VILLA_LANAI_MIN_Z - 0.04 - (VILLA_MIN_Z + 0.04),
    (VILLA_MAX_X + 0.04 + VILLA_LANAI_MAX_X) * 0.5,
    VILLA_LANAI_Y - 0.26,
    (VILLA_MIN_Z + 0.04 + VILLA_LANAI_MIN_Z - 0.04) * 0.5,
    travertineMat,
    { collidePlayer: true, cameraBlock: true, tag: 'villa-east-terrace-slab' }
  );

  // Slender charcoal steel columns positioned strictly under balcony slab corners (100% clear of stairs!)
  for (const [cx, cz] of [
    [138.2, 526.95],
    [149.56, 526.95],
    [151.92, 517.46],
    [151.92, 504.8],
  ] as const) {
    wb.placeBoxOn(0.32, VILLA_UF_Y - VILLA_LANAI_Y - 0.3, 0.32, cx, VILLA_LANAI_Y, cz, charcoalMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-lanai-column',
    });
  }

  // Forecourt-to-Lanai Privacy Wall along x = 128.75 (z = 520.04..527.45) with Side Gate (z = 522.4..524.8)
  wb.placeBoxOn(0.42, 2.35, 2.32, 128.75, VILLA_LANAI_Y, 521.2, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'villa-side-wall-n',
  });
  wb.placeBoxOn(0.42, 2.35, 2.6, 128.75, VILLA_LANAI_Y, 526.12, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'villa-side-wall-s',
  });

  // Exterior Coastal Staircase along East Cliff Terrace (climbs -Z from z = 525.20 to z = 517.80; 2.3m bottom landing!)
  const extStairCutMinX = 149.80;
  const extStairTopZ = 517.80;
  const extStairBotZ = 525.20;
  wb.addStairs({
    x: 150.90,
    z: (extStairTopZ + extStairBotZ) * 0.5,
    climbDir: '-Z',
    fromY: VILLA_LANAI_Y,
    toY: VILLA_UF_Y,
    width: 1.48,
    totalDepth: extStairBotZ - extStairTopZ,
    stepMat: travertineMat,
    lipMat: charcoalMetalMat,
    tag: 'villa-exterior-stairs',
  });

  // East cliff safety glass balustrade along lower stair landing & terrace edge
  wb.placeBoxOn(0.08, 1.08, VILLA_LANAI_MAX_Z - 0.12 - (extStairTopZ + 0.04), VILLA_LANAI_MAX_X - 0.08, VILLA_LANAI_Y, (extStairTopZ + 0.04 + VILLA_LANAI_MAX_Z - 0.12) * 0.5, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-lanai-stair-guard-east',
  });

  // ==========================================================================
  // 5. INTER-FLOOR SLAB, CEDAR SOFFITS & 1ST-FLOOR WRAPAROUND GLASS BALCONY
  // ==========================================================================
  // Ground-floor interior ceiling slabs (cutout for interior stairwell x = 128.6..132.5, z = 502.26..511.20)
  const stairHoleMaxX = 132.5;
  const stairHoleMaxZ = 511.2;

  wb.addInteriorSlab(
    149.18 - (stairHoleMaxX + 0.04),
    0.08,
    VILLA_MAX_Z - VILLA_MIN_Z - 0.3,
    (stairHoleMaxX + 0.04 + 149.18) * 0.5,
    VILLA_GF_CEIL_Y,
    (VILLA_MIN_Z + VILLA_MAX_Z) * 0.5,
    warmPlasterMat,
    false,
    'villa-gf-ceil-main'
  );
  wb.addInteriorSlab(
    stairHoleMaxX - 0.04 - 129.04,
    0.08,
    502.22 - 492.54,
    (129.04 + stairHoleMaxX - 0.04) * 0.5,
    VILLA_GF_CEIL_Y,
    (492.54 + 502.22) * 0.5,
    warmPlasterMat,
    false,
    'villa-gf-ceil-nw'
  );
  wb.addInteriorSlab(
    stairHoleMaxX - 0.04 - 129.04,
    0.08,
    519.46 - (stairHoleMaxZ + 0.04),
    (129.04 + stairHoleMaxX - 0.04) * 0.5,
    VILLA_GF_CEIL_Y,
    (stairHoleMaxZ + 0.04 + 519.46) * 0.5,
    warmPlasterMat,
    false,
    'villa-gf-ceil-sw'
  );

  // Dark cedar exterior overhang soffits — cleanly split around the open exterior stairwell (x >= 149.80, z >= 517.78)!
  wb.addBox(
    (extStairCutMinX - 0.02) - (VILLA_MIN_X + 0.05),
    0.07,
    (VILLA_LANAI_MAX_Z - 0.05) - (VILLA_MAX_Z + 0.06),
    (VILLA_MIN_X + 0.05 + extStairCutMinX - 0.02) * 0.5,
    VILLA_GF_CEIL_Y + 0.04,
    (VILLA_MAX_Z + 0.06 + VILLA_LANAI_MAX_Z - 0.05) * 0.5,
    cedarSoffitMat,
    { castShadow: false, receiveShadow: false, tag: 'villa-lanai-cedar-soffit' }
  );
  wb.addBox(
    (VILLA_LANAI_MAX_X - 0.05) - (VILLA_MAX_X + 0.05),
    0.07,
    (extStairTopZ - 0.05) - (VILLA_MIN_Z + 0.15),
    (VILLA_MAX_X + 0.05 + VILLA_LANAI_MAX_X - 0.05) * 0.5,
    VILLA_GF_CEIL_Y + 0.04,
    (VILLA_MIN_Z + 0.15 + extStairTopZ - 0.05) * 0.5,
    cedarSoffitMat,
    { castShadow: false, receiveShadow: false, tag: 'villa-east-balcony-cedar-soffit' }
  );

  // Upper Floor Walkable Slabs (y = 12.86 .. 13.00 -> >= 0.10m above GF ceiling & soffits!)
  // 5a. Main Master Suite + South Panoramic Balcony (x = 132.52 .. 149.80, z = 492.10 .. 527.40)
  wb.addInteriorSlab(
    extStairCutMinX - (stairHoleMaxX + 0.02),
    0.14,
    527.4 - 492.1,
    (stairHoleMaxX + 0.02 + extStairCutMinX) * 0.5,
    VILLA_UF_Y - 0.14,
    (492.1 + 527.4) * 0.5,
    travertineMat,
    true,
    'villa-uf-slab-main'
  );
  // 5b. East Ocean Balcony + Top Landing of Exterior Stairs (x = 149.84 .. 152.20, z = 492.10 .. 517.78)
  wb.addInteriorSlab(
    VILLA_LANAI_MAX_X - (extStairCutMinX + 0.04),
    0.14,
    (extStairTopZ - 0.02) - 492.1,
    (extStairCutMinX + 0.04 + VILLA_LANAI_MAX_X) * 0.5,
    VILLA_UF_Y - 0.14,
    (492.1 + extStairTopZ - 0.02) * 0.5,
    travertineMat,
    true,
    'villa-uf-slab-east-balcony'
  );
  // 5c. North-West Walk-in Closet Slab north of interior stairwell (x = 128.60 .. 132.48, z = 492.10 .. 502.26)
  wb.addInteriorSlab(
    stairHoleMaxX - 0.02 - 128.6,
    0.14,
    502.26 - 492.1,
    (128.6 + stairHoleMaxX - 0.02) * 0.5,
    VILLA_UF_Y - 0.14,
    (492.1 + 502.26) * 0.5,
    travertineMat,
    true,
    'villa-uf-slab-nw'
  );
  // 5d. South-West Upper Slab + West South Balcony (x = 128.60 .. 132.48, z = 511.22 .. 527.40)
  wb.addInteriorSlab(
    stairHoleMaxX - 0.02 - 128.6,
    0.14,
    527.4 - (stairHoleMaxZ + 0.02),
    (128.6 + stairHoleMaxX - 0.02) * 0.5,
    VILLA_UF_Y - 0.14,
    (stairHoleMaxZ + 0.02 + 527.4) * 0.5,
    travertineMat,
    true,
    'villa-uf-slab-sw'
  );

  // Architectural Charcoal Fascia Band framing 1st-Floor Balcony Perimeter & Stairwell Cutout
  wb.addBox(0.22, 0.3, (extStairTopZ - 0.02) - VILLA_MIN_Z, VILLA_LANAI_MAX_X + 0.12, VILLA_UF_Y - 0.14, (VILLA_MIN_Z + extStairTopZ - 0.02) * 0.5, charcoalMetalMat, {
    cameraBlock: true,
    tag: 'villa-uf-fascia-e',
  });
  wb.addBox((extStairCutMinX + 0.1) - VILLA_MIN_X, 0.3, 0.22, (VILLA_MIN_X + extStairCutMinX + 0.1) * 0.5, VILLA_UF_Y - 0.14, VILLA_LANAI_MAX_Z + 0.02, charcoalMetalMat, {
    cameraBlock: true,
    tag: 'villa-uf-fascia-s',
  });
  wb.addBox(0.18, 0.3, 527.38 - extStairTopZ, extStairCutMinX + 0.1, VILLA_UF_Y - 0.14, (extStairTopZ + 527.38) * 0.5, charcoalMetalMat, {
    cameraBlock: true,
    tag: 'villa-uf-fascia-stairwell-w',
  });

  // Frameless Glass Balcony Railings (1st Floor East, South, West & Stairwell Guardrail)
  const railH = 1.08;
  // East balcony glass railing north of exterior stair landing (z = 492.3 .. 517.7)
  wb.placeBoxOn(0.08, railH, (extStairTopZ - 0.1) - 492.3, VILLA_LANAI_MAX_X - 0.08, VILLA_UF_Y, (492.3 + extStairTopZ - 0.1) * 0.5, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-rail-east',
  });
  // South balcony glass railing west of stairwell opening (x = 128.8 .. 149.70)
  wb.placeBoxOn((extStairCutMinX - 0.1) - 128.8, railH, 0.08, (128.8 + extStairCutMinX - 0.1) * 0.5, VILLA_UF_Y, VILLA_LANAI_MAX_Z - 0.18, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-rail-south',
  });
  // Stairwell West glass guardrail on South Balcony (x = 149.74, z = 517.86 .. 527.24; leaves wide wraparound landing at z < 517.8!)
  wb.placeBoxOn(0.08, railH, 527.24 - (extStairTopZ + 0.06), extStairCutMinX - 0.06, VILLA_UF_Y, (extStairTopZ + 0.06 + 527.24) * 0.5, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-rail-stairwell-w',
  });
  // West balcony return railing (z = 520.05 .. 527.24)
  wb.placeBoxOn(0.08, railH, 527.24 - 520.05, VILLA_MIN_X + 0.08, VILLA_UF_Y, (520.05 + 527.24) * 0.5, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-rail-west',
  });

  // ==========================================================================
  // 6. UPPER FLOOR MASTER SUITE WALLS & PANORAMIC GLASS SLIDERS
  // ==========================================================================
  const ufWallH = VILLA_UF_CEIL_Y - VILLA_UF_Y;
  const ufEastWallX = 148.2;
  const ufSouthWallZ = 519.0;

  // West Wall (-X, x = 128.75) with warm cedar architectural cladding (as in photo!)
  wb.placeBoxOn(
    VILLA_WALL_T,
    ufWallH,
    ufSouthWallZ - VILLA_MIN_Z,
    VILLA_MIN_X + VILLA_WALL_T * 0.5,
    VILLA_UF_Y,
    (VILLA_MIN_Z + ufSouthWallZ) * 0.5,
    [warmPlasterMat, cedarSoffitMat, concreteMat, concreteMat, concreteMat, concreteMat],
    { collidePlayer: true, cameraBlock: true, tag: 'villa-uf-wall-west' }
  );
  // North Wall (-Z, z = 492.25)
  wb.placeBoxOn(
    ufEastWallX - VILLA_MIN_X - VILLA_WALL_T - 0.04,
    ufWallH,
    VILLA_WALL_T,
    (VILLA_MIN_X + VILLA_WALL_T + ufEastWallX) * 0.5,
    VILLA_UF_Y,
    VILLA_MIN_Z + VILLA_WALL_T * 0.5,
    [concreteMat, concreteMat, concreteMat, concreteMat, warmPlasterMat, concreteMat],
    { collidePlayer: true, cameraBlock: true, tag: 'villa-uf-wall-north' }
  );

  // East Panoramic Glass Wall (x = 148.2) with open balcony doorway at z = 513.0..516.2
  wb.placeBoxOn(0.1, ufWallH - 0.2, 513.0 - 492.6, ufEastWallX, VILLA_UF_Y + 0.1, (492.6 + 513.0) * 0.5, clearPanoGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-east-glass-n',
  });
  wb.placeBoxOn(0.1, ufWallH - 0.2, ufSouthWallZ - 516.2, ufEastWallX, VILLA_UF_Y + 0.1, (516.2 + ufSouthWallZ) * 0.5, clearPanoGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-east-glass-s',
  });
  for (const mz of [492.4, 502.0, 512.9, 516.3, ufSouthWallZ]) {
    wb.placeBoxOn(0.28, ufWallH, 0.28, ufEastWallX, VILLA_UF_Y, mz, charcoalMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-uf-mullion-e',
    });
  }

  // South Panoramic Glass Wall (z = 519.0) with wide open balcony doorway at x = 139.0..143.2
  wb.placeBoxOn(139.0 - 129.02, ufWallH - 0.2, 0.1, (129.02 + 139.0) * 0.5, VILLA_UF_Y + 0.1, ufSouthWallZ, clearPanoGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-south-glass-w',
  });
  wb.placeBoxOn(148.0 - 143.2, ufWallH - 0.2, 0.1, (143.2 + 148.0) * 0.5, VILLA_UF_Y + 0.1, ufSouthWallZ, clearPanoGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-uf-south-glass-e',
  });
  for (const mx of [134.0, 138.9, 143.3]) {
    wb.placeBoxOn(0.28, ufWallH, 0.28, mx, VILLA_UF_Y, ufSouthWallZ, charcoalMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-uf-mullion-s',
    });
  }

  // ==========================================================================
  // 7. CANTILEVERED FLAT ROOF + SIGNATURE SLATTED WOOD SKYLIGHT PERGOLA
  // ==========================================================================
  const skyMinX = 136.2;
  const skyMaxX = 145.4;
  const skyMinZ = 504.5;
  const skyMaxZ = 514.5;
  const roofMinX = VILLA_MIN_X - 0.8;
  const roofMaxX = VILLA_LANAI_MAX_X + 0.3;
  const roofMinZ = VILLA_MIN_Z - 0.8;
  const roofMaxZ = 522.4;
  const roofY = VILLA_UF_CEIL_Y + 0.08;
  const roofH = VILLA_ROOF_TOP_Y - roofY;

  // 4 non-overlapping roof perimeter slabs framing the central skylight pergola!
  wb.placeBoxOn(roofMaxX - roofMinX, roofH, skyMinZ - roofMinZ, (roofMinX + roofMaxX) * 0.5, roofY, (roofMinZ + skyMinZ) * 0.5, [concreteMat, concreteMat, shared.roof, cedarSoffitMat, concreteMat, concreteMat], {
    cameraBlock: true,
    tag: 'villa-roof-north',
  });
  wb.placeBoxOn(roofMaxX - roofMinX, roofH, roofMaxZ - skyMaxZ, (roofMinX + roofMaxX) * 0.5, roofY, (skyMaxZ + roofMaxZ) * 0.5, [concreteMat, concreteMat, shared.roof, cedarSoffitMat, concreteMat, concreteMat], {
    cameraBlock: true,
    tag: 'villa-roof-south',
  });
  wb.placeBoxOn(skyMinX - roofMinX, roofH, skyMaxZ - skyMinZ, (roofMinX + skyMinX) * 0.5, roofY, (skyMinZ + skyMaxZ) * 0.5, [concreteMat, concreteMat, shared.roof, cedarSoffitMat, concreteMat, concreteMat], {
    cameraBlock: true,
    tag: 'villa-roof-west',
  });
  wb.placeBoxOn(roofMaxX - skyMaxX, roofH, skyMaxZ - skyMinZ, (skyMaxX + roofMaxX) * 0.5, roofY, (skyMinZ + skyMaxZ) * 0.5, [concreteMat, concreteMat, shared.roof, cedarSoffitMat, concreteMat, concreteMat], {
    cameraBlock: true,
    tag: 'villa-roof-east',
  });

  // Dark wood-slatted skylight beams spanning the central roof opening (iconic feature in photo!)
  for (let bz = skyMinZ + 0.5; bz <= skyMaxZ - 0.4; bz += 0.72) {
    wb.placeBoxOn(skyMaxX - skyMinX - 0.08, 0.22, 0.24, (skyMinX + skyMaxX) * 0.5, roofY + 0.08, bz, cedarSoffitMat, {
      castShadow: true,
      tag: 'villa-roof-pergola-slat',
    });
  }
  // Tinted glass weather-shield resting cleanly above pergola slats
  wb.placeBoxOn(skyMaxX - skyMinX + 0.2, 0.04, skyMaxZ - skyMinZ + 0.2, (skyMinX + skyMaxX) * 0.5, VILLA_ROOF_TOP_Y + 0.02, (skyMinZ + skyMaxZ) * 0.5, clearPanoGlassMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-roof-skylight-glass',
  });

  // Full vehicle solid footprint box keeping cars cleanly on the forecourt
  ctx.solidVehicleColliders.push({
    minX: VILLA_MIN_X - 0.1,
    maxX: VILLA_LANAI_MAX_X + 1.0,
    minY: VILLA_FORECOURT_Y - 1.0,
    maxY: VILLA_ROOF_TOP_Y + 1.0,
    minZ: VILLA_MIN_Z - 0.2,
    maxZ: VILLA_DECK_MAX_Z + 0.5,
    tag: 'villa-vehicle-solid-envelope',
  });

  wb.flush();

  // ==========================================================================
  // 8. DYNAMIC PIVOT FRONT DOOR, SIDE POOL GATE & REALTY INTERCOM ($5.000)
  // ==========================================================================
  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'CliffVilla:DoorsAndIntercom';
  ctx.parentGroup.add(dynamicGroup);

  // Grand Walnut & Brushed-Bronze Pivot Front Door
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(VILLA_MIN_X + 0.22, VILLA_GF_Y, VILLA_FRONT_DOOR_Z - doorHalfW + 0.15);
  const doorSlab = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, doorH - 0.06, doorHalfW * 2 - 0.24),
    cedarSoffitMat
  );
  doorSlab.position.set(0, (doorH - 0.06) * 0.5, doorHalfW - 0.15);
  doorSlab.castShadow = true;
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.05), shared.chrome);
  doorHandle.position.set(0, 1.35, doorHalfW * 2 - 0.45);
  frontDoorPivot.add(doorSlab, doorHandle);
  dynamicGroup.add(frontDoorPivot);

  // Side Glass & Bronze Gate to Lanai / Pool Deck
  const sideGatePivot = new THREE.Group();
  sideGatePivot.position.set(128.75, VILLA_LANAI_Y, 522.42);
  const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.15, 2.32), bronzeFrameMat);
  gateFrame.position.set(0, 1.08, 1.18);
  const gateGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 1.98), glassRailMat);
  gateGlass.position.set(0, 1.08, 1.18);
  sideGatePivot.add(gateFrame, gateGlass);
  dynamicGroup.add(sideGatePivot);

  // Realty Pedestal & Intercom Plaque next to Front Entrance (x = 127.6, z = 513.5)
  const signMatForRent = new THREE.MeshStandardMaterial({
    map: getVillaRealtySignTexture(false),
    emissive: 0xffffff,
    emissiveMap: getVillaRealtySignTexture(false),
    emissiveIntensity: 0.48,
    roughness: 0.32,
  });
  const signMatOwned = new THREE.MeshStandardMaterial({
    map: getVillaRealtySignTexture(true),
    emissive: 0xffffff,
    emissiveMap: getVillaRealtySignTexture(true),
    emissiveIntensity: 0.42,
    roughness: 0.32,
  });

  const intercomPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.06, 0.22), charcoalMetalMat);
  intercomPost.position.set(127.65, VILLA_FORECOURT_Y + 0.53, 513.55);
  intercomPost.castShadow = true;
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 1.56), signMatForRent);
  signBoard.position.set(127.65, VILLA_FORECOURT_Y + 1.48, 513.55);
  dynamicGroup.add(intercomPost, signBoard);

  // Dynamic lock colliders toggled when Villa is rented
  const frontDoorLockCollider: AABB = {
    minX: VILLA_MIN_X - 0.1,
    maxX: VILLA_MIN_X + VILLA_WALL_T + 0.1,
    minY: VILLA_GF_Y,
    maxY: VILLA_GF_Y + doorH,
    minZ: VILLA_FRONT_DOOR_Z - doorHalfW,
    maxZ: VILLA_FRONT_DOOR_Z + doorHalfW,
    tag: 'villa-front-door-locked',
  };
  const sideGateLockCollider: AABB = {
    minX: 128.45,
    maxX: 129.05,
    minY: VILLA_LANAI_Y,
    maxY: VILLA_LANAI_Y + 2.35,
    minZ: 522.36,
    maxZ: 524.84,
    tag: 'villa-side-gate-locked',
  };
  ctx.colliders.push(frontDoorLockCollider, sideGateLockCollider);

  // Register Intercom / Rental Trigger at Both Front Door & Side Pool Gate
  ctx.interactables.push(
    {
      id: 'cliff-villa-intercom-rent',
      label: '[F] Gegensprechanlage — Cliffside Villa mieten ($5.000)',
      getLabel: () =>
        ctx.hasVillaKey()
          ? '[F] Gegensprechanlage — Cliffside Villa (✓ Dein Safehouse)'
          : '[F] Gegensprechanlage — Cliffside Villa mieten ($5.000) & freischalten',
      position: new THREE.Vector3(127.4, VILLA_FORECOURT_Y + 1.1, 514.4),
      radius: 3.4,
      onInteract: () => ctx.onRentVilla(),
    },
    {
      id: 'cliff-villa-poolgate-rent',
      label: '[F] Terrassentor — Cliffside Villa mieten ($5.000)',
      getLabel: () =>
        ctx.hasVillaKey()
          ? '[F] Terrassentor — Sonnendeck & Infinity-Pool offen'
          : '🔒 [F] Terrassentor — Cliffside Villa an der Gegensprechanlage mieten ($5.000)',
      position: new THREE.Vector3(127.8, VILLA_LANAI_Y + 1.0, VILLA_SIDE_GATE_Z),
      radius: 2.6,
      onInteract: () => ctx.onRentVilla(),
    }
  );

  let targetOpen = 0;
  let currentOpen = 0;

  const applyDoorState = (rented: boolean, immediate: boolean): void => {
    targetOpen = rented ? 1 : 0;
    signBoard.material = rented ? signMatOwned : signMatForRent;
    if (rented) {
      frontDoorLockCollider.minY = -200;
      frontDoorLockCollider.maxY = -199;
      sideGateLockCollider.minY = -200;
      sideGateLockCollider.maxY = -199;
    } else {
      frontDoorLockCollider.minY = VILLA_GF_Y;
      frontDoorLockCollider.maxY = VILLA_GF_Y + doorH;
      sideGateLockCollider.minY = VILLA_LANAI_Y;
      sideGateLockCollider.maxY = VILLA_LANAI_Y + 2.35;
    }
    if (immediate) {
      currentOpen = targetOpen;
      frontDoorPivot.rotation.y = -currentOpen * 1.28;
      sideGatePivot.rotation.y = currentOpen * 1.32;
    }
  };

  applyDoorState(ctx.hasVillaKey(), true);

  return {
    setRentedState(rented: boolean, immediate = false): void {
      applyDoorState(rented, immediate);
    },
    update(dt: number): void {
      const owned = ctx.hasVillaKey();
      if ((owned ? 1 : 0) !== targetOpen) {
        applyDoorState(owned, false);
      }
      if (Math.abs(targetOpen - currentOpen) > 0.002) {
        currentOpen = THREE.MathUtils.lerp(currentOpen, targetOpen, Math.min(1, dt * 4.8));
        if (Math.abs(targetOpen - currentOpen) <= 0.002) currentOpen = targetOpen;
        frontDoorPivot.rotation.y = -currentOpen * 1.28;
        sideGatePivot.rotation.y = currentOpen * 1.32;
      }
    },
  };
}
