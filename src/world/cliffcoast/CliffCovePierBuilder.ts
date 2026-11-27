import * as THREE from 'three';
import type { AABB, WorldInteractable } from '../../types';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_DECK_Y,
  VILLA_PIER_DECK_Y,
  VILLA_PIER_FINGER_MAX_X,
  VILLA_PIER_FINGER_MAX_Z,
  VILLA_PIER_FINGER_MIN_X,
  VILLA_PIER_FINGER_MIN_Z,
  VILLA_PIER_HEAD_MAX_X,
  VILLA_PIER_HEAD_MAX_Z,
  VILLA_PIER_HEAD_MIN_X,
  VILLA_PIER_HEAD_MIN_Z,
} from './CliffCoastLayout';
import {
  getBoardFormedConcreteTexture,
  getTeakDeckTexture,
  getTravertineTileTexture,
} from './CliffCoastTextures';

export interface CliffCovePierContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
}

export function buildCliffCoveStairsAndPier(ctx: CliffCovePierContext): void {
  const wb = new WorldBuilder(ctx, 'CliffVillaCoveStairsAndPier', ctx.parentGroup);
  const shared = getSharedMaterials();

  const concreteMat = createWallMaterial({
    map: getBoardFormedConcreteTexture(3, 2),
    roughness: 0.78,
    metalness: 0.05,
  });
  const travertineMat = createWallMaterial({
    map: getTravertineTileTexture(3, 3),
    emissive: 0x2a2218,
    emissiveIntensity: 0.16,
    roughness: 0.44,
    metalness: 0.05,
  });
  const pierTeakMat = createWallMaterial({
    map: getTeakDeckTexture(4, 10),
    roughness: 0.74,
    metalness: 0.04,
  });
  const pilingMat = getSolidMaterial(0x3a352f, 0.9, 0.04);
  const charcoalMat = getSolidMaterial(0x1f242d, 0.4, 0.72);
  const bollardIronMat = getSolidMaterial(0x232933, 0.46, 0.78);
  const fenderRubberMat = getSolidMaterial(0x181c24, 0.86, 0.08);
  const ropeMat = getSolidMaterial(0xc8b28c, 0.92, 0.02);
  const lifebuoyOrangeMat = getSolidMaterial(0xf97316, 0.45, 0.05);
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: 0xc2e9f2,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.32,
  });
  const warmLedMat = createNeonMaterial(0xffcf86, 1.48);
  const dockCyanLedMat = createNeonMaterial(0x2cf6ff, 1.45);

  const midLandingY = 3.9;
  const pierY = VILLA_PIER_DECK_Y; // -0.93m

  // ==========================================================================
  // 1. UPPER SUN-DECK THRESHOLD BALCONY & FLIGHT 1 (y = 8.38 -> 3.90)
  // ==========================================================================
  // Upper threshold landing outside the South Sun Deck railing opening (x = 136.82..139.38, z = 551.54..554.20)
  wb.placeBoxOn(2.56, 0.26, 2.66, 138.1, VILLA_DECK_Y - 0.26, 552.87, travertineMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'cliff-stair-upper-landing',
  });
  // Concrete cliff pier anchoring upper landing into bluff
  wb.placeBoxOn(2.3, 6.1, 2.3, 138.1, 2.0, 552.87, concreteMat, {
    cameraBlock: true,
    tag: 'cliff-stair-upper-pier',
  });
  // Guardrails framing upper threshold landing (West & South edges; East opens onto Flight 1!)
  wb.placeBoxOn(0.08, 1.06, 2.58, 136.86, VILLA_DECK_Y, 552.87, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-stair-upper-rail-w',
  });
  wb.placeBoxOn(2.56, 1.06, 0.08, 138.1, VILLA_DECK_Y, 554.16, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-stair-upper-rail-s',
  });

  // Flight 1: Descending East (+X) along dramatic cliff face below Infinity Pool (x = 139.40..151.60)
  wb.addStairs({
    x: 145.5,
    z: 553.05,
    climbDir: '-X',
    fromY: midLandingY,
    toY: VILLA_DECK_Y,
    width: 2.1,
    totalDepth: 12.2,
    stepMat: travertineMat,
    lipMat: charcoalMat,
    tag: 'cliff-stair-flight-1',
  });
  // Stepped architectural concrete piers under Flight 1
  for (const [px, topY] of [
    [141.6, 7.2],
    [145.5, 5.8],
    [149.4, 4.4],
  ] as const) {
    wb.placeBoxOn(1.5, topY + 2.5, 1.85, px, -2.5, 553.05, concreteMat, {
      cameraBlock: true,
      tag: 'cliff-stair-f1-pier',
    });
  }
  // Sloped stainless handrail & warm LED marker bollards along South cliff drop of Flight 1
  const f1Len = Math.hypot(12.2, VILLA_DECK_Y - midLandingY);
  const f1Pitch = Math.atan2(VILLA_DECK_Y - midLandingY, 12.2);
  wb.addStaticGeometry(
    new THREE.BoxGeometry(f1Len, 0.06, 0.06),
    shared.chrome,
    145.5,
    (VILLA_DECK_Y + midLandingY) * 0.5 + 1.02,
    554.12,
    { rotZ: -f1Pitch, castShadow: false, tag: 'cliff-stair-f1-rail-s' }
  );
  wb.addStaticGeometry(
    new THREE.BoxGeometry(f1Len, 0.03, 0.03),
    shared.chrome,
    145.5,
    (VILLA_DECK_Y + midLandingY) * 0.5 + 0.56,
    554.12,
    { rotZ: -f1Pitch, castShadow: false }
  );
  // Invisible stepped safety rail collider along South edge of Flight 1
  wb.addCollider({
    minX: 139.4,
    maxX: 151.6,
    minY: midLandingY,
    maxY: VILLA_DECK_Y + 1.15,
    minZ: 554.05,
    maxZ: 554.22,
    tag: 'cliff-stair-f1-guard-s',
  });
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const px = 139.6 + t * 11.8;
    const py = VILLA_DECK_Y + (midLandingY - VILLA_DECK_Y) * t;
    wb.placeBoxOn(0.06, 1.04, 0.06, px, py, 554.12, charcoalMat, {
      castShadow: false,
      tier: 'detail',
    });
    if (i % 2 === 1) {
      wb.addBox(0.08, 0.08, 0.08, px, py + 0.82, 554.04, warmLedMat, { castShadow: false });
    }
  }

  // ==========================================================================
  // 2. MID-CLIFF PANORAMIC OVERLOOK TERRACE & FLIGHT 2 (y = 3.90 -> -0.93)
  // ==========================================================================
  wb.placeBoxOn(4.56, 0.28, 5.1, 153.9, midLandingY - 0.28, 554.25, travertineMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'cliff-mid-terrace-slab',
  });
  wb.placeBoxOn(4.2, midLandingY + 3.2, 4.7, 153.9, -3.5, 554.25, concreteMat, {
    cameraBlock: true,
    tag: 'cliff-mid-terrace-foundation',
  });
  // Glass railings around Mid-Cliff Terrace (North, East-North & South edges; leaves Flight 1 & Flight 2 open!)
  wb.placeBoxOn(4.48, 1.06, 0.08, 153.9, midLandingY, 551.74, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-mid-rail-n',
  });
  wb.placeBoxOn(0.08, 1.06, 2.55, 156.14, midLandingY, 553.02, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-mid-rail-e-n',
  });
  wb.placeBoxOn(4.48, 1.06, 0.08, 153.9, midLandingY, 556.76, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-mid-rail-s',
  });
  wb.placeBoxOn(0.08, 1.06, 2.5, 151.66, midLandingY, 555.5, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'cliff-mid-rail-w-s',
  });

  // Teak Overlook Bench + Warm Bollard Light on Mid-Cliff Terrace
  wb.placeBoxOn(0.64, 0.46, 2.1, 155.35, midLandingY, 553.05, pierTeakMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'cliff-mid-bench',
  });
  wb.placeBoxOn(0.18, 0.78, 0.18, 152.2, midLandingY, 552.2, charcoalMat, {
    collidePlayer: true,
    tier: 'detail',
  });
  wb.addBox(0.2, 0.08, 0.2, 152.2, midLandingY + 0.72, 552.2, warmLedMat, { castShadow: false });
  ctx.interactables.push({
    id: 'cliff-stairs-mid-bench',
    label: '[F] Hinsetzen — Steilküsten-Aussichtsterrasse',
    position: new THREE.Vector3(155.1, midLandingY + 0.6, 553.05),
    radius: 2.0,
    seat: {
      seatPosition: new THREE.Vector3(155.35, midLandingY, 553.05),
      facingYaw: Math.PI * 0.5,
      exitPosition: new THREE.Vector3(154.35, midLandingY, 553.05),
    },
  });

  // Flight 2: Descending East (+X) from Mid-Cliff Terrace down to the Ocean Boat Pier (x = 156.22..168.38)
  wb.addStairs({
    x: 162.3,
    z: 555.45,
    climbDir: '-X',
    fromY: pierY,
    toY: midLandingY,
    width: 2.1,
    totalDepth: 12.16,
    stepMat: travertineMat,
    lipMat: charcoalMat,
    tag: 'cliff-stair-flight-2',
  });
  for (const [px, topY] of [
    [158.8, 2.6],
    [162.5, 1.1],
    [166.2, -0.3],
  ] as const) {
    wb.placeBoxOn(1.4, topY + 5.2, 1.85, px, -5.2, 555.45, concreteMat, {
      cameraBlock: true,
      tag: 'cliff-stair-f2-pier',
    });
  }
  const f2Len = Math.hypot(12.16, midLandingY - pierY);
  const f2Pitch = Math.atan2(midLandingY - pierY, 12.16);
  for (const railZ of [554.38, 556.52]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(f2Len, 0.06, 0.06),
      shared.chrome,
      162.3,
      (midLandingY + pierY) * 0.5 + 1.02,
      railZ,
      { rotZ: -f2Pitch, castShadow: false, tag: 'cliff-stair-f2-rail' }
    );
    wb.addStaticGeometry(
      new THREE.BoxGeometry(f2Len, 0.03, 0.03),
      shared.chrome,
      162.3,
      (midLandingY + pierY) * 0.5 + 0.56,
      railZ,
      { rotZ: -f2Pitch, castShadow: false }
    );
    wb.addCollider({
      minX: 156.22,
      maxX: 168.38,
      minY: pierY,
      maxY: midLandingY + 1.15,
      minZ: railZ - 0.08,
      maxZ: railZ + 0.08,
      tag: 'cliff-stair-f2-guard',
    });
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const px = 156.45 + t * 11.7;
      const py = midLandingY + (pierY - midLandingY) * t;
      wb.placeBoxOn(0.06, 1.04, 0.06, px, py, railZ, charcoalMat, {
        castShadow: false,
        tier: 'detail',
      });
      if (railZ === 556.52 && i % 2 === 1) {
        wb.addBox(0.08, 0.08, 0.08, px, py + 0.82, railZ - 0.08, warmLedMat, { castShadow: false });
      }
    }
  }

  // ==========================================================================
  // 3. PRIVATE TIMBER & CONCRETE OCEAN BOAT PIER (Anlegesteg für Boote)
  // ==========================================================================
  // 3a. Pier Head Plaza (x = 168.40 .. 176.00, z = 552.02 .. 558.40)
  const headW = VILLA_PIER_HEAD_MAX_X - VILLA_PIER_HEAD_MIN_X;
  const headD = VILLA_PIER_HEAD_MAX_Z - (VILLA_PIER_HEAD_MIN_Z + 0.02);
  const headCx = (VILLA_PIER_HEAD_MIN_X + VILLA_PIER_HEAD_MAX_X) * 0.5;
  const headCz = (VILLA_PIER_HEAD_MIN_Z + 0.02 + VILLA_PIER_HEAD_MAX_Z) * 0.5;
  wb.placeBoxOn(headW, 0.28, headD, headCx, pierY - 0.28, headCz, pierTeakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-pier-head-deck',
  });
  wb.placeBoxOn(headW - 0.2, 0.42, headD - 0.2, headCx, pierY - 0.72, headCz, concreteMat, {
    cameraBlock: true,
    tag: 'villa-pier-head-beam',
  });

  // 3b. Main 28m North-South Yacht Mooring Finger Pier (x = 171.80 .. 176.00, z = 524.00 .. 551.98)
  const fingerW = VILLA_PIER_FINGER_MAX_X - VILLA_PIER_FINGER_MIN_X;
  const fingerD = (VILLA_PIER_FINGER_MAX_Z - 0.02) - VILLA_PIER_FINGER_MIN_Z;
  const fingerCx = (VILLA_PIER_FINGER_MIN_X + VILLA_PIER_FINGER_MAX_X) * 0.5;
  const fingerCz = (VILLA_PIER_FINGER_MIN_Z + VILLA_PIER_FINGER_MAX_Z - 0.02) * 0.5;
  wb.placeBoxOn(fingerW, 0.28, fingerD, fingerCx, pierY - 0.28, fingerCz, pierTeakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-pier-finger-deck',
  });
  wb.placeBoxOn(fingerW - 0.2, 0.42, fingerD - 0.2, fingerCx, pierY - 0.72, fingerCz, concreteMat, {
    cameraBlock: true,
    tag: 'villa-pier-finger-beam',
  });

  // Heavy Driven Marine Timber Pilings anchored deep into seabed (y = -8.5 .. pierY + 0.95)
  const pilingPositions: Array<[number, number]> = [
    [168.75, 552.35],
    [168.75, 558.05],
    [172.0, 558.05],
    [175.65, 558.05],
    [175.65, 552.35],
    [172.1, 548.0],
    [175.7, 548.0],
    [172.1, 541.0],
    [175.7, 541.0],
    [172.1, 534.0],
    [175.7, 534.0],
    [172.1, 524.35],
    [175.7, 524.35],
  ];
  for (const [px, pz] of pilingPositions) {
    const pileH = pierY + 0.78 - -8.5;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.22, 0.25, pileH, 8),
      pilingMat,
      px,
      -8.5 + pileH * 0.5,
      pz,
      { tier: 'shell', tag: 'villa-pier-piling' }
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8),
      shared.whiteTrim,
      px,
      pierY + 0.82,
      pz,
      { castShadow: false, tier: 'detail' }
    );
    wb.addCollider({
      minX: px - 0.24,
      maxX: px + 0.24,
      minY: pierY,
      maxY: pierY + 0.9,
      minZ: pz - 0.24,
      maxZ: pz + 0.24,
      tag: 'villa-pier-piling-col',
    });
  }

  // Rubber Boat Dock Bumper Fenders along Yacht Berth (East edge x = 176.04) & Guest Slip (South edge z = 558.44)
  for (const fz of [526.5, 531.5, 536.5, 541.5, 546.5, 551.0, 555.0]) {
    wb.addBox(0.14, 0.34, 1.35, VILLA_PIER_FINGER_MAX_X + 0.08, pierY - 0.14, fz, fenderRubberMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  for (const fx of [170.2, 173.4]) {
    wb.addBox(1.35, 0.34, 0.14, fx, pierY - 0.14, VILLA_PIER_HEAD_MAX_Z + 0.08, fenderRubberMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // Cast-Iron Mooring Bollards (Poller), Coiled Dock Rope, Shore-Power Pedestals & Warm Marina Lamps
  for (const bz of [526.2, 532.8, 539.5, 546.2, 553.6]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 8), bollardIronMat, 175.42, pierY + 0.18, bz, {
      tier: 'detail',
      castShadow: false,
    });
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.16, 0.14, 0.08, 8), bollardIronMat, 175.42, pierY + 0.38, bz, {
      tier: 'detail',
      castShadow: false,
    });
  }
  // Coiled dock hawser & Shore-Power / Fresh-Water Service Pedestal
  wb.addStaticGeometry(new THREE.TorusGeometry(0.32, 0.055, 6, 14), ropeMat, 174.6, pierY + 0.06, 553.2, {
    rotX: Math.PI * 0.5,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.36, 1.08, 0.32, 172.5, pierY, 536.5, shared.whiteTrim, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-pier-power-pedestal',
  });
  wb.addBox(0.24, 0.08, 0.06, 172.5, pierY + 0.96, 536.68, dockCyanLedMat, { castShadow: false });

  // Warm Architectural Dock Bollard Lights along West edge of Finger Pier
  for (const lz of [528.5, 536.5, 544.5, 552.5]) {
    wb.placeBoxOn(0.18, 0.84, 0.18, 172.18, pierY, lz, charcoalMat, {
      collidePlayer: true,
      tier: 'detail',
    });
    wb.addBox(0.2, 0.09, 0.2, 172.18, pierY + 0.76, lz, warmLedMat, { castShadow: false });
  }

  // Lifebuoy Ring mounted on post at Pier Head + Walk-Out Submerged Swim Steps & Chrome Handrails!
  wb.placeBoxOn(0.1, 1.25, 0.1, 169.1, pierY, 557.8, charcoalMat, { tier: 'detail' });
  wb.addStaticGeometry(new THREE.TorusGeometry(0.32, 0.075, 8, 16), lifebuoyOrangeMat, 169.1, pierY + 0.92, 557.68, {
    castShadow: false,
    tier: 'detail',
  });
  // Submerged teak walk-out steps climbing -Z from ocean (WATER_Y - 1.15) directly onto the Pier Head (-0.93)
  wb.addStairs({
    x: 171.15,
    z: VILLA_PIER_HEAD_MAX_Z + 1.55,
    climbDir: '-Z',
    fromY: pierY - 1.65,
    toY: pierY,
    width: 2.25,
    totalDepth: 3.05,
    stepMat: pierTeakMat,
    lipMat: shared.chrome,
    tag: 'villa-pier-swim-exit-stairs',
  });
  // Twin polished chrome entry grab-rails flanking the swim-out steps
  for (const lx of [169.98, 172.32]) {
    wb.placeBoxOn(0.05, 1.05, 0.05, lx, pierY, VILLA_PIER_HEAD_MAX_Z - 0.18, shared.chrome, {
      castShadow: false,
      tier: 'detail',
    });
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.05, 0.05, 1.85),
      shared.chrome,
      lx,
      pierY + 0.62,
      VILLA_PIER_HEAD_MAX_Z + 0.65,
      { rotX: 0.48, castShadow: false, tier: 'detail' }
    );
  }

  wb.flush();
}
