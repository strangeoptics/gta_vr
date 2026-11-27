import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  ShopHooks,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { createCharacter } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  BOOTH_CENTER_X,
  BOOTH_CENTER_Z,
  DECK_YS,
  ENTRY_BARRIER_X,
  ENTRY_BARRIER_Z,
  ENTRY_GATE_Z_MAX,
  ENTRY_GATE_Z_MIN,
  FLOOR_STEP,
  PARAPET_HEIGHT,
  PARK_CENTER_X,
  PARK_CENTER_Z,
  PARK_DEPTH,
  PARK_MAX_X,
  PARK_MAX_Z,
  PARK_MIN_X,
  PARK_MIN_Z,
  PARK_WIDTH,
  PARKING_RAMPS,
  RAMP_NORTH_Z,
  RAMP_SOUTH_Z,
  SLAB_THICKNESS,
  STAIR_MAX_X,
  STAIR_MAX_Z,
  STAIR_MIN_X,
  STAIR_MIN_Z,
  VINNIE_POS,
  getUpperDeckSlabs,
  resolveParkingDeckName,
  type RampSpec,
} from './ParkingLayout';
import {
  ParkingMissionController,
  type ParkingMissionHudSnapshot,
  type ParkingMissionTargetBlip,
} from './ParkingMissionController';
import {
  getBarrierStripeTexture,
  getBrutalistConcreteTexture,
  getConcreteDeckTexture,
  getEntrySignTexture,
  getLevelBadgeAtlasTexture,
  getRooftopSignTexture,
} from './ParkingTextures';

export interface ParkingGarageContext extends BuildKitContext {
  interactables: WorldInteractable[];
  cameraZones: CameraZoneVolume[];
  zoneVolumes: WorldZoneVolume[];
  shopHooks?: ShopHooks;
}

export interface ParkingGarageHandle {
  readonly buildingGroup: THREE.Group;
  readonly interiorGroup: THREE.Group;
  readonly mission: ParkingMissionController;
  getMissionHud(): ParkingMissionHudSnapshot | null;
  getMissionMinimapTarget(): ParkingMissionTargetBlip | null;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

const RAMP_PLAYER_STEPS = 20;

function createAtlasRowPlaneGeometry(
  width: number,
  height: number,
  rowIndex: number,
  totalRows: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  const pad = 0.002;
  const vMax = 1 - rowIndex / totalRows - pad;
  const vMin = 1 - (rowIndex + 1) / totalRows + pad;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) > 0.5 ? vMax : vMin);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Adds a smooth visual inclined ramp slab plus stepped player colliders (`<= 0.21 m` rise)
 * so both vehicles (via analytical `getParkingGarageSurfaceHeight`) and on-foot players
 * can traverse between decks cleanly. Batched directly into `detailWb` (0 extra draw calls).
 */
function buildDrivingRamp(
  detailWb: WorldBuilder,
  colliders: AABB[],
  ramp: RampSpec,
  deckMat: THREE.Material,
  curbMat: THREE.Material
): void {
  const y0 = DECK_YS[ramp.fromDeck];
  const y1 = DECK_YS[ramp.toDeck];
  const dz = ramp.endZ - ramp.startZ;
  const runLen = Math.abs(dz);
  const rise = y1 - y0;
  const slopeLen = Math.hypot(runLen, rise);
  const rampW = ramp.maxX - ramp.minX;
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.startZ + ramp.endZ) * 0.5;
  const cy = (y0 + y1) * 0.5;

  // Pitch sign: climbing -Z tilts front (-Z) upward -> rotation.x = +angle
  const angle = Math.atan2(rise, runLen) * (dz < 0 ? 1 : -1);

  const rampGeo = new THREE.BoxGeometry(rampW, SLAB_THICKNESS, slopeLen);
  detailWb.addStaticGeometry(rampGeo, deckMat, cx, cy - SLAB_THICKNESS * 0.5, cz, {
    rotX: angle,
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
    tag: `parking-ramp-${ramp.fromDeck}-${ramp.toDeck}`,
  });

  // Inner low concrete wheel-guard rail along the open interior side of the ramp
  const isEastRamp = ramp.minX > PARK_CENTER_X;
  const guardX = isEastRamp ? ramp.minX + 0.14 : ramp.maxX - 0.14;
  const guardGeo = new THREE.BoxGeometry(0.24, 0.72, slopeLen);
  detailWb.addStaticGeometry(guardGeo, curbMat, guardX, cy + 0.32, cz, {
    rotX: angle,
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
    tag: `parking-ramp-guard-${ramp.fromDeck}-${ramp.toDeck}`,
  });

  // Stepped player-only AABB colliders along the ramp (rise = 4.2 / 20 = 0.21 m <= MAX_STEP_HEIGHT)
  const stepZ = dz / RAMP_PLAYER_STEPS;
  const stepRise = rise / RAMP_PLAYER_STEPS;
  for (let s = 0; s < RAMP_PLAYER_STEPS; s++) {
    const zA = ramp.startZ + stepZ * s;
    const zB = ramp.startZ + stepZ * (s + 1);
    const topY = y0 + stepRise * (s + 1);
    colliders.push({
      minX: ramp.minX,
      maxX: ramp.maxX,
      minY: topY - SLAB_THICKNESS,
      maxY: topY,
      minZ: Math.min(zA, zB),
      maxZ: Math.max(zA, zB),
      tag: `parking-ramp-${ramp.fromDeck}-${ramp.toDeck}`,
    });
  }
}

/**
 * Builds "SUNSET PARKHAUS '86" — a 4-level drivable & walkable 1980s Miami
 * concrete parking garage in the NW corner of Block NW (Sunset Plaza).
 */
export function buildParkingGarage(ctx: ParkingGarageContext): ParkingGarageHandle {
  const buildingGroup = new THREE.Group();
  buildingGroup.name = 'ParkingGarage:building';
  ctx.scene.add(buildingGroup);
  const shellWb = new WorldBuilder(ctx, 'ParkingGarage:shell', buildingGroup);

  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'ParkingGarage:interior';
  ctx.scene.add(interiorGroup);
  const detailWb = new WorldBuilder(ctx, 'ParkingGarage:detail', interiorGroup);

  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'ParkingGarage:dynamic';
  ctx.scene.add(dynamicGroup);

  // Materials (bloom-compliant: matte concrete <= 0 emissive; thin neon strips > 1.0)
  const concreteDeckMat = new THREE.MeshStandardMaterial({
    map: getConcreteDeckTexture(),
    roughness: 0.9,
    metalness: 0.04,
  });
  const facadeConcreteMat = new THREE.MeshStandardMaterial({
    map: getBrutalistConcreteTexture(),
    roughness: 0.84,
    metalness: 0.04,
  });
  const pillarMat = getSolidMaterial(0x9a948e, 0.85, 0.05);
  const darkMetalMat = getSolidMaterial(0x232732, 0.45, 0.65);
  const yellowPaintMat = getSolidMaterial(0xeab308, 0.62, 0.04);
  const boothWallMat = getSolidMaterial(0x2a3142, 0.55, 0.25);
  const boothGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8be9fd,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.45,
  });
  const neonTubeMat = createNeonMaterial(0xe6f8ff, 1.45);
  const cyanNeonMat = createNeonMaterial(0x2cf6ff, 1.55);
  const pinkNeonMat = createNeonMaterial(0xff3e9d, 1.55);
  const barrierArmMat = new THREE.MeshStandardMaterial({
    map: getBarrierStripeTexture(),
    roughness: 0.48,
    metalness: 0.1,
  });

  // 1. Ground-floor concrete slab (inset from parapets & +0.025 m above sidewalk to avoid Z-fighting)
  shellWb.addBox(
    PARK_WIDTH - 0.9,
    0.02,
    PARK_DEPTH - 0.9,
    PARK_CENTER_X,
    DECK_YS[0] + 0.03,
    PARK_CENTER_Z,
    concreteDeckMat,
    {
      castShadow: false,
      receiveShadow: true,
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
      tier: 'shell',
    }
  );

  // West driveway apron (cleanly offset from sidewalk slab & curb edge)
  shellWb.addBox(
    3.8,
    0.02,
    ENTRY_GATE_Z_MAX - ENTRY_GATE_Z_MIN - 0.2,
    -104.0,
    DECK_YS[0] + 0.03,
    (ENTRY_GATE_Z_MIN + ENTRY_GATE_Z_MAX) * 0.5,
    concreteDeckMat,
    {
      castShadow: false,
      receiveShadow: true,
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
      tier: 'shell',
    }
  );

  // 2. Upper concrete deck slabs (Ebene 1, Ebene 2 in interiorGroup; Dachdeck in shell)
  for (let d = 1 as 1 | 2 | 3; d <= 3; d = (d + 1) as 1 | 2 | 3) {
    const deckY = DECK_YS[d];
    const slabs = getUpperDeckSlabs(d);
    const targetWb = d === 3 ? shellWb : detailWb;
    for (let i = 0; i < slabs.length; i++) {
      const r = slabs[i];
      const w = r.maxX - r.minX;
      const depth = r.maxZ - r.minZ;
      targetWb.addBox(
        w,
        SLAB_THICKNESS,
        depth,
        (r.minX + r.maxX) * 0.5,
        deckY - SLAB_THICKNESS * 0.5,
        (r.minZ + r.maxZ) * 0.5,
        concreteDeckMat,
        {
          castShadow: d === 3,
          receiveShadow: d === 3, // No interior slab shadow acne
          collidePlayer: true,
          collideVehicle: false,
          cameraBlock: true,
          tag: `parking-deck-${d}`,
          tier: d === 3 ? 'shell' : 'detail',
        }
      );
    }
  }

  // 3. Exterior safety parapets on all 4 levels (with EG West drive-in opening & South stair entry)
  const wallT = 0.42;
  const addParapet = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    baseY: number,
    height = PARAPET_HEIGHT
  ): void => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w <= 0.1 || d <= 0.1) return;
    shellWb.addBox(
      w,
      height,
      d,
      (x0 + x1) * 0.5,
      baseY + height * 0.5,
      (z0 + z1) * 0.5,
      facadeConcreteMat,
      {
        castShadow: true,
        receiveShadow: true,
        collidePlayer: true,
        collideVehicle: true,
        cameraBlock: true,
        tag: 'parking-parapet',
        tier: 'shell',
      }
    );
  };

  for (let d = 0; d < 4; d++) {
    const y = DECK_YS[d];
    // North perimeter parapet (continuous)
    addParapet(PARK_MIN_X, PARK_MAX_X, PARK_MIN_Z, PARK_MIN_Z + wallT, y);
    // East perimeter parapet (continuous)
    addParapet(PARK_MAX_X - wallT, PARK_MAX_X, PARK_MIN_Z + wallT, PARK_MAX_Z - wallT, y);
    // South perimeter parapet (gap for stairwell tower x ∈ [-84, -76])
    addParapet(PARK_MIN_X, STAIR_MIN_X, PARK_MAX_Z - wallT, PARK_MAX_Z, y);
    addParapet(STAIR_MAX_X, PARK_MAX_X, PARK_MAX_Z - wallT, PARK_MAX_Z, y);
    // West perimeter parapet (on EG, leave wide drive-in opening z ∈ [ENTRY_GATE_Z_MIN, ENTRY_GATE_Z_MAX])
    if (d === 0) {
      addParapet(PARK_MIN_X, PARK_MIN_X + wallT, PARK_MIN_Z + wallT, ENTRY_GATE_Z_MIN, y);
      addParapet(PARK_MIN_X, PARK_MIN_X + wallT, ENTRY_GATE_Z_MAX, PARK_MAX_Z - wallT, y);
    } else {
      addParapet(PARK_MIN_X, PARK_MIN_X + wallT, PARK_MIN_Z + wallT, PARK_MAX_Z - wallT, y);
    }
  }

  // 4. Structural concrete columns supporting levels 0 -> 3 (inset clear of 0.42 m parapets)
  const perimeterColumnPositions: ReadonlyArray<[number, number]> = [
    [PARK_MIN_X + 0.82, PARK_MIN_Z + 0.82],
    [-84.0, PARK_MIN_Z + 0.82],
    [-66.0, PARK_MIN_Z + 0.82],
    [PARK_MAX_X - 0.82, PARK_MIN_Z + 0.82],
    [PARK_MIN_X + 0.82, PARK_CENTER_Z],
    [PARK_MAX_X - 0.82, PARK_CENTER_Z],
    [PARK_MIN_X + 0.82, PARK_MAX_Z - 0.82],
    [PARK_MAX_X - 0.82, PARK_MAX_Z - 0.82],
  ];
  const interiorColumnPositions: ReadonlyArray<[number, number]> = [
    [-86.0, -86.5],
    [-75.0, -86.5],
    [-64.0, -86.5],
    [-86.0, -73.0],
    [-75.0, -73.0],
    [-64.0, -73.0],
  ];

  const colHeight = FLOOR_STEP - SLAB_THICKNESS;
  for (let d = 0; d < 3; d++) {
    const y0 = DECK_YS[d];
    for (let i = 0; i < perimeterColumnPositions.length; i++) {
      const [cx, cz] = perimeterColumnPositions[i];
      shellWb.addBox(0.68, colHeight, 0.68, cx, y0 + colHeight * 0.5, cz, pillarMat, {
        castShadow: true,
        receiveShadow: true,
        collidePlayer: true,
        collideVehicle: true,
        cameraBlock: true,
        tag: 'parking-pillar',
        tier: 'shell',
      });
    }
    for (let i = 0; i < interiorColumnPositions.length; i++) {
      const [cx, cz] = interiorColumnPositions[i];
      detailWb.addBox(0.68, colHeight, 0.68, cx, y0 + colHeight * 0.5, cz, pillarMat, {
        castShadow: false,
        receiveShadow: true,
        collidePlayer: true,
        collideVehicle: true,
        cameraBlock: true,
        tag: 'parking-pillar',
        tier: 'detail',
      });
    }
  }

  // 5. Three sloped driving ramps (EG->1, 1->2, 2->3) batched into portal-culled detailWb
  for (let i = 0; i < PARKING_RAMPS.length; i++) {
    buildDrivingRamp(detailWb, ctx.colliders, PARKING_RAMPS[i], concreteDeckMat, pillarMat);
  }

  // 6. Pedestrian Stairwell Tower (South-Center: x ∈ [-84, -76], z ∈ [-65.4, -60.4])
  // Side enclosure walls of stairwell up to roof parapet
  const stairTowerH = DECK_YS[3] - DECK_YS[0] + 2.8;
  shellWb.addBox(
    0.3,
    stairTowerH,
    STAIR_MAX_Z - STAIR_MIN_Z,
    STAIR_MIN_X + 0.15,
    DECK_YS[0] + stairTowerH * 0.5,
    (STAIR_MIN_Z + STAIR_MAX_Z) * 0.5,
    facadeConcreteMat,
    {
      castShadow: true,
      receiveShadow: true,
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'parking-stair-wall',
      tier: 'shell',
    }
  );
  shellWb.addBox(
    0.3,
    stairTowerH,
    STAIR_MAX_Z - STAIR_MIN_Z,
    STAIR_MAX_X - 0.15,
    DECK_YS[0] + stairTowerH * 0.5,
    (STAIR_MIN_Z + STAIR_MAX_Z) * 0.5,
    facadeConcreteMat,
    {
      castShadow: true,
      receiveShadow: true,
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'parking-stair-wall',
      tier: 'shell',
    }
  );

  // Switchback pedestrian flights connecting EG -> 1 -> 2 -> Dachdeck (portal-culled inside interiorGroup)
  // Each level splits into 2 half-flights with a mid-landing so step rises stay <= 0.21 m
  for (let d = 0; d < 3; d++) {
    const y0 = DECK_YS[d];
    const yMid = y0 + FLOOR_STEP * 0.5;
    const y1 = DECK_YS[d + 1];

    // Lower half-flight: climbs East (+X) along South half of stairwell
    detailWb.addStairs({
      x: STAIR_MIN_X + 0.55,
      z: STAIR_MAX_Z - 1.25,
      climbDir: '+X',
      fromY: y0,
      toY: yMid,
      width: 2.0,
      totalDepth: 4.5,
      stepMat: pillarMat,
      lipMat: yellowPaintMat,
      tag: `parking-stair-a-${d}`,
    });

    // Mid-landing on East side of stairwell (clear of East stairwell wall)
    detailWb.addBox(
      2.0,
      0.24,
      STAIR_MAX_Z - STAIR_MIN_Z - 0.3,
      STAIR_MAX_X - 1.45,
      yMid - 0.12,
      (STAIR_MIN_Z + STAIR_MAX_Z) * 0.5,
      pillarMat,
      {
        castShadow: false,
        receiveShadow: false,
        collidePlayer: true,
        collideVehicle: false,
        cameraBlock: false,
        tag: `parking-stair-landing-${d}`,
        tier: 'detail',
      }
    );

    // Upper half-flight: climbs West (-X) along North half of stairwell onto upper deck
    detailWb.addStairs({
      x: STAIR_MAX_X - 2.75,
      z: STAIR_MIN_Z + 1.25,
      climbDir: '-X',
      fromY: yMid,
      toY: y1,
      width: 2.0,
      totalDepth: 4.3,
      stepMat: pillarMat,
      lipMat: yellowPaintMat,
      tag: `parking-stair-b-${d}`,
    });
  }

  // Stairwell rooftop canopy
  shellWb.addBox(
    STAIR_MAX_X - STAIR_MIN_X + 0.4,
    0.28,
    STAIR_MAX_Z - STAIR_MIN_Z + 0.6,
    (STAIR_MIN_X + STAIR_MAX_X) * 0.5,
    DECK_YS[3] + 2.85,
    (STAIR_MIN_Z + STAIR_MAX_Z) * 0.5,
    facadeConcreteMat,
    {
      castShadow: true,
      receiveShadow: true,
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
      tier: 'shell',
    }
  );

  // 7. Entry Gantry Sign (West entrance), Rooftop Neon Sign & Exterior Accent Strips
  const entrySignMat = new THREE.MeshStandardMaterial({
    map: getEntrySignTexture(),
    emissive: 0xffffff,
    emissiveMap: getEntrySignTexture(),
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  shellWb.addBox(
    0.24,
    1.15,
    7.8,
    PARK_MIN_X - 0.14,
    DECK_YS[0] + 3.45,
    (ENTRY_GATE_Z_MIN + ENTRY_GATE_Z_MAX) * 0.5,
    entrySignMat,
    {
      castShadow: false,
      receiveShadow: false,
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
      tier: 'shell',
    }
  );

  // Rooftop Hero Neon Sign ("SUNSET PARKHAUS '86") facing West & South skyline
  const roofSignTex = getRooftopSignTexture();
  const roofSignMat = new THREE.MeshStandardMaterial({
    map: roofSignTex,
    emissive: 0xffffff,
    emissiveMap: roofSignTex,
    emissiveIntensity: 1.45,
    roughness: 0.28,
  });
  // Support pylons
  shellWb.addBox(0.32, 4.4, 0.32, PARK_MIN_X + 0.8, DECK_YS[3] + 2.2, -88.0, darkMetalMat, {
    castShadow: true,
    collidePlayer: true,
    collideVehicle: true,
    tier: 'shell',
  });
  shellWb.addBox(0.32, 4.4, 0.32, PARK_MIN_X + 0.8, DECK_YS[3] + 2.2, -72.0, darkMetalMat, {
    castShadow: true,
    collidePlayer: true,
    collideVehicle: true,
    tier: 'shell',
  });
  shellWb.addBox(0.3, 3.4, 16.4, PARK_MIN_X + 0.6, DECK_YS[3] + 3.2, -80.0, roofSignMat, {
    castShadow: false,
    receiveShadow: false,
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
    tier: 'shell',
  });

  // Thin horizontal neon accent strips along West & North top parapet (80s Miami skyline flair)
  shellWb.addBox(
    0.1,
    0.1,
    PARK_DEPTH + 0.2,
    PARK_MIN_X - 0.06,
    DECK_YS[3] + PARAPET_HEIGHT - 0.12,
    PARK_CENTER_Z,
    cyanNeonMat,
    { castShadow: false, receiveShadow: false, tier: 'shell' }
  );
  shellWb.addBox(
    PARK_WIDTH + 0.2,
    0.1,
    0.1,
    PARK_CENTER_X,
    DECK_YS[3] + PARAPET_HEIGHT - 0.12,
    PARK_MIN_Z - 0.06,
    pinkNeonMat,
    { castShadow: false, receiveShadow: false, tier: 'shell' }
  );

  // 8. EG Ticket Booth (Kassenhäuschen) just North of the vehicle entry lane (portal-culled)
  const boothH = 2.65;
  detailWb.addBox(2.4, 1.05, 2.8, BOOTH_CENTER_X, DECK_YS[0] + 0.525, BOOTH_CENTER_Z, boothWallMat, {
    castShadow: false,
    receiveShadow: true,
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'parking-booth',
    tier: 'detail',
  });
  detailWb.addBox(2.34, 1.15, 2.74, BOOTH_CENTER_X, DECK_YS[0] + 1.62, BOOTH_CENTER_Z, boothGlassMat, {
    castShadow: false,
    receiveShadow: false,
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: false,
    tier: 'detail',
  });
  detailWb.addBox(2.7, 0.28, 3.1, BOOTH_CENTER_X, DECK_YS[0] + boothH - 0.14, BOOTH_CENTER_Z, darkMetalMat, {
    castShadow: false,
    receiveShadow: true,
    tier: 'detail',
  });

  // Animated Entry Barrier Gate (Schranke)
  detailWb.addBox(0.36, 1.05, 0.36, ENTRY_BARRIER_X, DECK_YS[0] + 0.525, ENTRY_GATE_Z_MIN + 0.25, yellowPaintMat, {
    castShadow: false,
    collidePlayer: true,
    collideVehicle: true,
    tier: 'detail',
  });
  const barrierPivot = new THREE.Group();
  barrierPivot.name = 'ParkingGarage:barrier-pivot';
  barrierPivot.position.set(ENTRY_BARRIER_X, DECK_YS[0] + 0.92, ENTRY_GATE_Z_MIN + 0.35);
  // Single striped mesh (1 draw call instead of 8 segment meshes; long axis on X so U maps across all 4 long faces)
  const barrierArm = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 0.1), barrierArmMat);
  barrierArm.rotation.y = Math.PI * 0.5;
  barrierArm.position.set(0, 0, 2.3);
  barrierPivot.add(barrierArm);
  interiorGroup.add(barrierPivot);

  // 9. Interior Detail Layer (PortalCulled): Painted Parking Bays, Level Signs, Neon Ceiling Strips, Wheel Stops
  const levelBadges: ReadonlyArray<readonly [string, string]> = [
    ['EG', '#22c55e'],
    ['EBENE 1', '#2cf6ff'],
    ['EBENE 2', '#facc15'],
    ['DACHDECK', '#ff3e9d'],
  ];
  const badgeAtlasMat = new THREE.MeshStandardMaterial({
    map: getLevelBadgeAtlasTexture(levelBadges),
    roughness: 0.45,
    metalness: 0.05,
  });

  for (let d = 0; d < 4; d++) {
    const deckY = DECK_YS[d];
    const lineY = d === 0 ? deckY + 0.068 : deckY + 0.028; // >= 0.02 m above deck slab to prevent Z-fighting

    // North row parking bay stripes (8 wide bays across the 54 m deck: x = -91 .. -59)
    for (let bx = -91.0; bx <= -59.0; bx += 4.0) {
      detailWb.addBox(0.14, 0.012, 5.0, bx, lineY, -98.5, yellowPaintMat, {
        castShadow: false,
        receiveShadow: false,
        tier: 'detail',
      });
    }
    // Wheel stops for North row
    for (let bx = -89.0; bx <= -61.0; bx += 4.0) {
      detailWb.addBox(2.2, 0.14, 0.22, bx, deckY + 0.07, -100.6, pillarMat, {
        castShadow: false,
        receiveShadow: false,
        tier: 'detail',
      });
    }

    // Center parking island stripes (7 bays: x = -89 .. -61, z = -83.0 .. -77.0)
    for (let bx = -89.0; bx <= -61.0; bx += 4.0) {
      detailWb.addBox(0.14, 0.012, 5.4, bx, lineY, -80.0, yellowPaintMat, {
        castShadow: false,
        receiveShadow: false,
        tier: 'detail',
      });
    }

    // Fluorescent ceiling strip tubes on covered decks (EG, Ebene 1, Ebene 2)
    if (d < 3) {
      const ceilTubeY = DECK_YS[d + 1] - SLAB_THICKNESS - 0.08;
      const stripZs = [-93.0, -80.0, -67.0];
      for (let i = 0; i < stripZs.length; i++) {
        detailWb.addBox(28.0, 0.08, 0.14, PARK_CENTER_X, ceilTubeY, stripZs[i], neonTubeMat, {
          castShadow: false,
          receiveShadow: false,
          tier: 'detail',
        });
      }
    }

    // Painted Level Badge mounted on stairwell wall facing interior (-Z), batched via 4-row atlas
    detailWb.addStaticGeometry(
      createAtlasRowPlaneGeometry(2.2, 0.95, d, levelBadges.length),
      badgeAtlasMat,
      PARK_CENTER_X,
      deckY + 2.35,
      STAIR_MIN_Z - 0.06,
      {
        rotY: Math.PI,
        castShadow: false,
        receiveShadow: false,
        tier: 'detail',
        tag: `parking-level-badge-${d}`,
      }
    );
  }

  // Pay Machine ("KASSENAUTOMAT") near EG stairwell
  detailWb.addBox(0.95, 1.75, 0.65, STAIR_MIN_X - 1.2, DECK_YS[0] + 0.875, -59.5, darkMetalMat, {
    castShadow: false,
    collidePlayer: true,
    collideVehicle: true,
    tier: 'detail',
  });
  detailWb.addBox(0.58, 0.36, 0.05, STAIR_MIN_X - 1.2, DECK_YS[0] + 1.32, -59.85, cyanNeonMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Flush both static builders (mandatory per AGENTS.md)
  shellWb.flush();
  detailWb.flush();

  // 10. Parkwächter Vinnie NPC standing beside the EG ticket booth
  const vinnie = createCharacter(dynamicGroup, {
    x: VINNIE_POS.x,
    y: VINNIE_POS.y,
    z: VINNIE_POS.z,
    yaw: Math.PI * 0.85, // Facing SW toward incoming drivers & pedestrians
    shirtHex: 0x1e3a5f,  // Security uniform navy shirt
    accentHex: 0xfacc15, // Gold badge accent
    pantsHex: 0x181c28,
    skinHex: 0xe3b18a,
    hairHex: 0x3b2c22,
    capHex: 0x172554,
    hasGlasses: true,
    behavior: 'idleStanding',
  });

  // 11. Mission Controller ("Nachtschicht-Kurier")
  const mission = new ParkingMissionController(ctx.scene, ctx.interactables, ctx.shopHooks);

  // 12. Zone Volume & Covered-Deck Camera Zones
  ctx.zoneVolumes.push({
    minX: PARK_MIN_X,
    maxX: PARK_MAX_X,
    minZ: PARK_MIN_Z,
    maxZ: PARK_MAX_Z,
    priority: 25,
    resolveName: (_x, y, _z) => resolveParkingDeckName(y),
  });

  for (let d = 0; d < 3; d++) {
    ctx.cameraZones.push({
      id: `parking-deck-${d}`,
      minX: PARK_MIN_X + 0.5,
      maxX: PARK_MAX_X - 0.5,
      minZ: PARK_MIN_Z + 0.5,
      maxZ: PARK_MAX_Z - 0.5,
      maxPlayerY: DECK_YS[d] + 3.2,
      distance: 4.8,
      height: 2.1,
      maxCamY: DECK_YS[d + 1] - SLAB_THICKNESS - 0.35,
      yLift: 0.15,
      blendSpeed: 8.5,
      minClipDist: 1.1,
      clipPad: 0.25,
    });
  }

  let barrierOpenProgress = 0;

  return {
    buildingGroup,
    interiorGroup,
    mission,
    getMissionHud(): ParkingMissionHudSnapshot | null {
      return mission.getHudSnapshot();
    },
    getMissionMinimapTarget(): ParkingMissionTargetBlip | null {
      return mission.getMinimapTarget();
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      vinnie.update(elapsed);
      mission.update(elapsed, dt, playerPos);

      // Smoothly lift entry barrier when player/vehicle approaches EG entrance
      const dx = playerPos.x - ENTRY_BARRIER_X;
      const dz = playerPos.z - ENTRY_BARRIER_Z;
      const nearGate =
        playerPos.y < DECK_YS[1] - 1.0 && dx * dx + dz * dz <= 12.5 * 12.5;
      const targetOpen = nearGate ? 1 : 0;
      barrierOpenProgress = THREE.MathUtils.lerp(
        barrierOpenProgress,
        targetOpen,
        Math.min(1, dt * 5.2)
      );
      barrierPivot.rotation.x = -barrierOpenProgress * (Math.PI * 0.44);
    },
  };
}

// Re-export RAMP_NORTH_Z / RAMP_SOUTH_Z check helper if needed
export { RAMP_NORTH_Z, RAMP_SOUTH_Z };
