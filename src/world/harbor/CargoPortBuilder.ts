import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import { createRagdollNpc } from '../../engine/RagdollSystem';
import type { AABB, RagdollNpc, WorldInteractable } from '../../types';
import { createSeededRandom } from '../CityLayout';
import { getAsphaltTextures, getNeonSignTexture } from '../Textures';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { buildCharacterRig, type CharacterRig } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  CARGO_SHIP_CENTER_Z,
  CARGO_YARD_MIN_X,
  CAR_EXPORT_BAY_CENTER_X,
  CAR_EXPORT_BAY_CENTER_Z,
  FINGER_PIER_DECK_Y,
  FINGER_PIER_END_X,
  FINGER_PIER_HALF_W,
  FINGER_PIER_START_X,
  FINGER_PIER_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  HARBOR_ROAD_WEST_X,
  MARINA_MIN_Z,
  OUTER_MOLE_DECK_Y,
  OUTER_MOLE_LIGHTHOUSE,
  OUTER_MOLE_SEGMENTS,
  WATER_Y,
} from './HarborLayout';
import {
  getContainerBumpTexture,
  getContainerDoorTexture,
  getContainerSideTexture,
  getExportBayFloorTexture,
  getHarborConcreteTexture,
  getLighthouseMasonryTextures,
} from './HarborTextures';

export interface CargoPortContext extends BuildKitContext {
  interactables: WorldInteractable[];
  ragdollNpcs?: RagdollNpc[];
  onEnzoGreet?: () => void;
}

export interface CargoPortHandle {
  update(elapsed: number): void;
}

function makeIsoContainerMats(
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

  // +X, -X, +Y, -Y, +Z, -Z
  return [sideMat, sideMat, roofMat, roofMat, sideMat, doorMat];
}

function buildDetailedGantryCrane(
  wb: WorldBuilder,
  zPos: number,
  hoistedContainerMats?: THREE.Material[]
): void {
  const shared = getSharedMaterials();
  const craneRedMat = getSolidMaterial(0xc9352b, 0.5, 0.38);
  const craneWhiteMat = getSolidMaterial(0xf1f5f9, 0.52, 0.28);
  const craneYellowMat = getSolidMaterial(0xeab308, 0.48, 0.32);
  const cableMat = getSolidMaterial(0x1f242d, 0.65, 0.65);

  const legXWest = 128.5;
  const legXEast = 139.5;
  const legSpanZ = 9.4;
  const portalH = 23.0;

  // 4 Heavy Multi-Wheel Bogie Trucks + Steel Portal Legs + Cable Reel Drum
  for (const lx of [legXWest, legXEast]) {
    for (const sz of [-1, 1]) {
      const lz = zPos + sz * (legSpanZ * 0.5);
      wb.placeBoxOn(1.45, 1.05, 3.2, lx, 0, lz, craneYellowMat, {
        collidePlayer: true,
        collideVehicle: true,
        tag: 'crane-bogie',
      });
      for (const wzOff of [-1.05, 0, 1.05]) {
        wb.addStaticGeometry(
          new THREE.CylinderGeometry(0.36, 0.36, 0.45, 10),
          shared.darkMetal,
          lx,
          0.38,
          lz + wzOff,
          { rotZ: Math.PI * 0.5 }
        );
      }
      wb.placeBoxOn(0.98, portalH, 0.98, lx, 1.08, lz, craneRedMat, {
        collidePlayer: true,
        collideVehicle: true,
        cameraBlock: true,
        tag: 'crane-leg',
      });
    }
    // Mid-height tie girder + X-cross truss struts above truck clearance (y = 11.2 .. 22.8)
    wb.placeBoxOn(0.82, 0.9, legSpanZ - 1.0, lx, 11.2, zPos, craneWhiteMat);
    for (const diag of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(0.28, 12.6, 0.28),
        craneWhiteMat,
        lx,
        17.6,
        zPos,
        { rotX: diag * 0.62 }
      );
    }
  }

  // Transverse portal cross-beams + diagonal knee braces + access stair flight
  for (const sz of [-1, 1]) {
    const lz = zPos + sz * (legSpanZ * 0.5);
    wb.placeBoxOn(13.6, 1.35, 0.98, 134.0, portalH + 1.1, lz, craneRedMat);
    wb.placeBoxOn(10.2, 0.65, 0.65, 134.0, 11.3, lz, craneRedMat);
    for (const sideX of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(4.8, 0.32, 0.32),
        craneWhiteMat,
        134.0 + sideX * 3.8,
        portalH - 0.6,
        lz,
        { rotZ: sideX * 0.65 }
      );
    }
  }
  // Cable reel drum on east sill beam
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(1.15, 1.15, 0.55, 14),
    craneYellowMat,
    legXEast + 0.65,
    3.2,
    zPos,
    { rotZ: Math.PI * 0.5 }
  );

  // Twin Box-Girder Horizontal Boom with Warren Truss Webbing & Walkway Handrails (x = 115 .. 164)
  const boomMinX = 115.0;
  const boomMaxX = 164.0;
  const boomLen = boomMaxX - boomMinX;
  const boomCenterX = (boomMinX + boomMaxX) * 0.5;
  const boomY = portalH + 2.48;

  for (const sz of [-1, 1]) {
    const bz = zPos + sz * 2.45;
    wb.placeBoxOn(boomLen, 1.18, 0.74, boomCenterX, boomY, bz, craneRedMat);
    // Upper catwalk handrail along boom
    wb.addBox(boomLen - 1.0, 0.06, 0.06, boomCenterX, boomY + 2.05, bz + sz * 0.35, craneYellowMat, {
      castShadow: false,
    });
  }
  // Transverse boom cross-ties every 5.5m
  for (let bx = boomMinX + 2.0; bx <= boomMaxX - 1.5; bx += 5.5) {
    wb.placeBoxOn(0.36, 0.42, 4.2, bx, boomY + 0.35, zPos, craneWhiteMat);
  }

  // Machinery House, High A-Frame Forestay/Backstay Pylon & Aviation Beacon
  wb.placeBoxOn(7.8, 3.4, 5.8, 125.8, boomY + 1.2, zPos, craneWhiteMat);
  const apexY = boomY + 10.6;
  for (const sz of [-1, 1]) {
    wb.placeBoxOn(0.78, 10.4, 0.78, 134.0, boomY + 1.2, zPos + sz * 2.45, craneWhiteMat);
    //Waterside & landside steel forestay/backstay tension rods
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.065, 0.065, 27.6, 6),
      cableMat,
      147.8,
      boomY + 5.8,
      zPos + sz * 2.45,
      { rotZ: 1.22, castShadow: false }
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.065, 0.065, 20.5, 6),
      cableMat,
      125.0,
      boomY + 5.8,
      zPos + sz * 2.45,
      { rotZ: -1.12, castShadow: false }
    );
  }
  wb.placeBoxOn(0.95, 0.85, 5.8, 134.0, apexY, zPos, craneRedMat);
  wb.addBox(0.34, 0.34, 0.34, 134.0, apexY + 1.05, zPos, createNeonMaterial(0xff2e4c, 2.2), {
    castShadow: false,
  });

  // Traversing Trolley, Glass-Bottomed Operator Cab & Twin-Lift Container Spreader
  // Parked at x = 134.0 over the quay truck lane when hoisting so MV Atlantic Star has 25m sky clearance to sail!
  const trolleyX = hoistedContainerMats ? 134.0 : 151.2;
  wb.placeBoxOn(3.6, 0.75, 5.4, trolleyX, boomY - 0.78, zPos, craneYellowMat);
  wb.placeBoxOn(2.8, 2.05, 2.6, trolleyX - 2.1, boomY - 2.85, zPos, craneWhiteMat);
  wb.addBox(0.1, 1.05, 2.2, trolleyX - 0.68, boomY - 1.9, zPos, shared.darkWindowGlass, {
    castShadow: false,
  });

  const spreaderY = hoistedContainerMats ? 16.5 : 21.8;
  const cableLen = boomY - spreaderY;
  for (const cxOff of [-1.05, 1.05]) {
    for (const czOff of [-3.4, 3.4]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.036, 0.036, cableLen, 5),
        cableMat,
        trolleyX + cxOff,
        spreaderY + cableLen * 0.5,
        zPos + czOff,
        { castShadow: false }
      );
    }
  }
  wb.placeBoxOn(2.5, 0.72, 11.9, trolleyX, spreaderY - 0.72, zPos, craneYellowMat);

  // Active mid-air 40ft container suspended from Crane #1's twist-lock spreader!
  if (hoistedContainerMats) {
    wb.placeBoxOn(2.4, 2.58, 11.9, trolleyX, spreaderY - 3.34, zPos, hoistedContainerMats, {
      tag: 'hoisted-container',
    });
  }
}

function buildSemiContainerTrailer(
  wb: WorldBuilder,
  x: number,
  z: number,
  containerMats: THREE.Material[],
  withTractor: boolean
): void {
  const shared = getSharedMaterials();
  const chassisMat = getSolidMaterial(0x1e293b, 0.6, 0.5);
  const tireMat = getSolidMaterial(0x141619, 0.88, 0.04);
  const cabMat = getSolidMaterial(0xfacc15, 0.42, 0.2);

  // Skeletal 40ft container trailer chassis + rear dual tandem axles + front landing gear
  wb.placeBoxOn(2.35, 0.34, 12.4, x, 0.92, z, chassisMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'semi-trailer-chassis',
  });
  wb.placeBoxOn(0.22, 0.92, 0.22, x - 0.9, 0, z + 3.8, shared.darkMetal);
  wb.placeBoxOn(0.22, 0.92, 0.22, x + 0.9, 0, z + 3.8, shared.darkMetal);

  for (const az of [z - 4.8, z - 3.5]) {
    for (const side of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.52, 0.52, 0.48, 12),
        tireMat,
        x + side * 1.08,
        0.52,
        az,
        { rotZ: Math.PI * 0.5 }
      );
    }
  }

  // Loaded 40ft ISO container locked onto trailer chassis
  wb.placeBoxOn(2.44, 2.6, 12.0, x, 1.28, z, containerMats, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'trailer-container',
  });

  if (withTractor) {
    // Terminal Yard Tractor ("Kalmar / Ottawa Shunter") hitched to front (+Z) of trailer!
    const tz = z + 7.6;
    wb.placeBoxOn(2.38, 0.72, 4.6, x, 0.38, tz, shared.darkMetal, {
      collidePlayer: true,
      collideVehicle: true,
      tag: 'yard-tractor-frame',
    });
    wb.placeBoxOn(1.55, 1.85, 2.1, x - 0.35, 1.12, tz + 0.85, cabMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'yard-tractor-cab',
    });
    wb.addBox(1.42, 0.82, 0.1, x - 0.35, 2.15, tz + 1.92, shared.darkWindowGlass, {
      castShadow: false,
    });
    for (const wz of [tz - 1.35, tz + 1.35]) {
      for (const side of [-1, 1]) {
        wb.addStaticGeometry(
          new THREE.CylinderGeometry(0.52, 0.52, 0.44, 12),
          tireMat,
          x + side * 1.1,
          0.52,
          wz,
          { rotZ: Math.PI * 0.5 }
        );
      }
    }
  }
}

function buildPortForkliftAndPallets(wb: WorldBuilder, x: number, z: number): void {
  const shared = getSharedMaterials();
  const forkYellowMat = getSolidMaterial(0xeab308, 0.45, 0.25);
  const tireMat = getSolidMaterial(0x141619, 0.88, 0.04);
  const crateWoodMat = getSolidMaterial(0xb48a5a, 0.82, 0.02);

  // Heavy industrial forklift facing -Z
  wb.placeBoxOn(1.42, 0.95, 2.35, x, 0.28, z, forkYellowMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'port-forklift',
  });
  // Overhead safety cage
  for (const cxOff of [-0.58, 0.58]) {
    for (const czOff of [-0.75, 0.65]) {
      wb.placeBoxOn(0.08, 1.15, 0.08, x + cxOff, 1.24, z + czOff, shared.darkMetal);
    }
  }
  wb.placeBoxOn(1.26, 0.08, 1.5, x, 2.4, z - 0.05, shared.darkMetal);
  // Hydraulic mast & steel forks
  for (const mxOff of [-0.36, 0.36]) {
    wb.placeBoxOn(0.12, 2.65, 0.14, x + mxOff, 0.2, z - 1.28, shared.darkMetal);
    wb.placeBoxOn(0.14, 0.07, 1.15, x + mxOff, 0.14, z - 1.9, shared.darkMetal);
  }
  for (const wz of [z - 0.8, z + 0.8]) {
    for (const side of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10),
        tireMat,
        x + side * 0.72,
        0.32,
        wz,
        { rotZ: Math.PI * 0.5 }
      );
    }
  }

  // Wooden shipping crates & pallets next to forklift
  wb.placeBoxOn(1.3, 1.25, 1.3, x, 0.22, z - 2.0, crateWoodMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'forklift-crate',
  });
  wb.placeBoxOn(1.4, 0.2, 1.4, x, 0, z - 2.0, crateWoodMat);
  wb.placeBoxOn(1.5, 1.45, 1.5, x - 2.4, 0, z - 1.4, crateWoodMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'yard-crate',
  });
}

export function buildCargoPort(ctx: CargoPortContext): CargoPortHandle {
  const wb = new WorldBuilder(ctx, 'ViceCargoPort');
  const shared = getSharedMaterials();
  const rand = createSeededRandom(862026);

  const concreteMat = createWallMaterial({ map: getHarborConcreteTexture(10, 10), roughness: 0.86 });
  const quayWallMat = createWallMaterial({ color: 0x6f6d69, roughness: 0.9 });
  const railSteelMat = getSolidMaterial(0x4b5563, 0.48, 0.72);
  const hazardYellowMat = getSolidMaterial(0xeab308, 0.52, 0.15);
  const safetyRedMat = getSolidMaterial(0xdc2626, 0.5, 0.15);
  const fenderMat = getSolidMaterial(0x16181d, 0.92, 0.04);
  const warehouseWallMat = createWallMaterial({ color: 0x64748b, roughness: 0.72, metalness: 0.3 });
  const warehouseTrimMat = getSolidMaterial(0x1e3a8a, 0.58, 0.22);

  const containerPalettes = [
    makeIsoContainerMats('#b43b2a', 'VICE LINES'),
    makeIsoContainerMats('#1d568a', 'ATLANTIC'),
    makeIsoContainerMats('#c68b24', 'PALM CARGO', '#18181b'),
    makeIsoContainerMats('#17796e', 'OCEANIC'),
    makeIsoContainerMats('#35693d', 'TROPICANA'),
  ];

  // ==========================================================================
  // 1. Cargo Terminal Asphalt Yard, Bay Markings & Deep Concrete Quay Wall
  // ==========================================================================
  const asphalt = getAsphaltTextures();
  const yardMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  const yardW = HARBOR_QUAY_X - CARGO_YARD_MIN_X;
  const yardLenZ = (MARINA_MIN_Z - 0.03) - HARBOR_MIN_Z;
  const yardCenterX = (CARGO_YARD_MIN_X + HARBOR_QUAY_X) * 0.5;
  const yardCenterZ = (MARINA_MIN_Z - 0.03 + HARBOR_MIN_Z) * 0.5;

  const yardMesh = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardLenZ), yardMat);
  yardMesh.name = 'ViceCargoPort:terminal-asphalt';
  yardMesh.rotation.x = -Math.PI * 0.5;
  yardMesh.position.set(yardCenterX, 0, yardCenterZ);
  yardMesh.receiveShadow = true;
  wb.group.add(yardMesh);
  ctx.worldMeshes.push(yardMesh);

  //Concrete Quay Apron strip along crane zone (x = 126..142)
  wb.addFloorDecal(15.6, yardLenZ - 0.6, 134.0, 0, yardCenterZ, concreteMat);

  // Vertical concrete seawall face along x = 142 dropping from y = 0 into harbor seabed
  wb.placeBoxOn(
    1.2,
    0 - (WATER_Y - 0.9),
    yardLenZ,
    HARBOR_QUAY_X - 0.6,
    WATER_Y - 0.9,
    yardCenterZ,
    quayWallMat,
    { cameraBlock: true, tag: 'cargo-quay-seawall' }
  );

  // Heavy concrete bull-rail along Cargo Quay edge + Gantry Crane Rails
  wb.placeBoxOn(0.75, 0.52, yardLenZ - 9.0, HARBOR_QUAY_X - 0.45, 0, yardCenterZ + 3.5, concreteMat, {
    collideVehicle: true,
    tag: 'cargo-quay-bullrail',
  });
  for (const rx of [128.5, 139.5]) {
    wb.placeBoxOn(0.28, 0.08, yardLenZ - 18.0, rx, 0.02, yardCenterZ + 2.0, railSteelMat);
    // Steel rail buffer stops at north & south ends of crane track
    wb.placeBoxOn(0.7, 0.85, 0.9, rx, 0, MARINA_MIN_Z - 6.0, hazardYellowMat, {
      collidePlayer: true,
      collideVehicle: true,
    });
    wb.placeBoxOn(0.7, 0.85, 0.9, rx, 0, HARBOR_MIN_Z + 10.0, hazardYellowMat, {
      collidePlayer: true,
      collideVehicle: true,
    });
  }

  // Heavy rubber dock fenders, steel ladders & cast-iron mooring bollards along Cargo Quay
  for (let fz = HARBOR_MIN_Z + 22.0; fz <= MARINA_MIN_Z - 18.0; fz += 8.0) {
    wb.addBox(0.48, 1.2, 2.3, HARBOR_QUAY_X + 0.24, -0.55, fz, fenderMat);
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.22, 0.28, 0.68, 8),
      shared.darkMetal,
      HARBOR_QUAY_X - 0.52,
      0.34,
      fz
    );
  }

  // Perimeter Security Fencing + Port Gatehouse & Raised Barrier Arm at z = -248
  const southFenceW = HARBOR_ROAD_WEST_X - CARGO_YARD_MIN_X;
  wb.placeBoxOn(
    southFenceW,
    2.5,
    0.55,
    (CARGO_YARD_MIN_X + HARBOR_ROAD_WEST_X) * 0.5,
    0,
    MARINA_MIN_Z - 0.4,
    concreteMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'cargo-fence-south' }
  );
  wb.placeBoxOn(
    0.55,
    2.5,
    yardLenZ - 0.8,
    CARGO_YARD_MIN_X + 0.3,
    0,
    yardCenterZ,
    concreteMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'cargo-fence-west' }
  );
  wb.placeBoxOn(
    yardW - 8.5,
    2.4,
    0.55,
    CARGO_YARD_MIN_X + (yardW - 8.5) * 0.5,
    0,
    HARBOR_MIN_Z + 0.4,
    concreteMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'cargo-fence-north' }
  );

  // Port Security Gatehouse at x = 99.5, z = MARINA_MIN_Z - 3.5 (flanking the wide main vehicle road x = 104..125!)
  const gateZ = MARINA_MIN_Z - 3.5;
  const barrierZ = MARINA_MIN_Z - 2.0;
  wb.placeBoxOn(3.6, 2.9, 4.4, 99.2, 0, gateZ, shared.whiteTrim, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'port-gatehouse',
  });
  wb.placeBoxOn(4.1, 0.24, 4.9, 99.2, 2.92, gateZ, warehouseTrimMat);
  wb.addBox(0.1, 1.1, 3.2, 101.04, 1.65, gateZ, shared.darkWindowGlass, { castShadow: false });
  // Angled open red-white security boom barrier arm welcoming cars into the Cargo Port
  wb.placeBoxOn(0.45, 1.15, 0.45, 102.2, 0, barrierZ, hazardYellowMat, {
    collidePlayer: true,
    collideVehicle: true,
  });
  wb.addStaticGeometry(
    new THREE.BoxGeometry(5.6, 0.14, 0.1),
    safetyRedMat,
    104.2,
    3.25,
    barrierZ,
    { rotZ: 0.92 }
  );

  // ==========================================================================
  // 2. Separating Industrial Finger Pier (z = -248.0, x = 142 .. 188, y = 0.36)
  // ==========================================================================
  const fpLen = FINGER_PIER_END_X - FINGER_PIER_START_X;
  const fpW = FINGER_PIER_HALF_W * 2;
  wb.addStairs({
    x: FINGER_PIER_START_X + 0.45,
    z: FINGER_PIER_Z,
    climbDir: '+X',
    fromY: 0,
    toY: FINGER_PIER_DECK_Y,
    width: fpW - 0.4,
    totalDepth: 0.9,
    stepMat: concreteMat,
    tag: 'finger-pier-stairs',
  });
  wb.placeBoxOn(
    fpLen - 0.92,
    FINGER_PIER_DECK_Y - (WATER_Y - 0.8),
    fpW,
    FINGER_PIER_START_X + 0.92 + (fpLen - 0.92) * 0.5,
    WATER_Y - 0.8,
    FINGER_PIER_Z,
    concreteMat,
    { collidePlayer: true, cameraBlock: true, tag: 'finger-pier-deck' }
  );
  for (const side of [-1, 1]) {
    const rz = FINGER_PIER_Z + side * (FINGER_PIER_HALF_W - 0.14);
    wb.placeBoxOn(fpLen - 1.2, 0.28, 0.28, FINGER_PIER_START_X + 0.6 + (fpLen - 1.2) * 0.5, FINGER_PIER_DECK_Y, rz, hazardYellowMat);
    wb.addCollider({
      minX: FINGER_PIER_START_X + 0.9,
      maxX: FINGER_PIER_END_X,
      minY: FINGER_PIER_DECK_Y,
      maxY: FINGER_PIER_DECK_Y + 1.05,
      minZ: rz - 0.16,
      maxZ: rz + 0.16,
      tag: 'finger-pier-guard',
    });
  }
  for (let bx = FINGER_PIER_START_X + 6.0; bx <= FINGER_PIER_END_X - 3.0; bx += 9.0) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.18, 0.22, 0.55, 8),
      shared.darkMetal,
      bx,
      FINGER_PIER_DECK_Y + 0.28,
      FINGER_PIER_Z - FINGER_PIER_HALF_W + 0.55
    );
  }
  wb.addCollider({
    minX: FINGER_PIER_END_X - 0.2,
    maxX: FINGER_PIER_END_X + 0.15,
    minY: FINGER_PIER_DECK_Y,
    maxY: FINGER_PIER_DECK_Y + 1.05,
    minZ: FINGER_PIER_Z - FINGER_PIER_HALF_W,
    maxZ: FINGER_PIER_Z + FINGER_PIER_HALF_W,
    tag: 'finger-pier-end-guard',
  });

  // ==========================================================================
  // 3. Long Angled Outer Breakwater Mole (>215m) & Striped Lighthouse
  // ==========================================================================
  wb.addStairs({
    x: HARBOR_QUAY_X - 0.8,
    z: HARBOR_MIN_Z + 4.0,
    climbDir: '+X',
    fromY: 0,
    toY: OUTER_MOLE_DECK_Y,
    width: 5.4,
    totalDepth: 1.8,
    stepMat: concreteMat,
    tag: 'outer-mole-stairs',
  });

  const moleBoulders: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let sIdx = 0; sIdx < OUTER_MOLE_SEGMENTS.length; sIdx++) {
    const seg = OUTER_MOLE_SEGMENTS[sIdx];
    const dx = seg.x1 - seg.x0;
    const dz = seg.z1 - seg.z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (seg.x0 + seg.x1) * 0.5;
    const mz = (seg.z0 + seg.z1) * 0.5;
    const topY = OUTER_MOLE_DECK_Y - sIdx * 0.016;
    const slabH = topY - (WATER_Y - 1.1);

    wb.addStaticGeometry(
      new THREE.BoxGeometry(seg.width, slabH, len),
      concreteMat,
      mx,
      topY - slabH * 0.5,
      mz,
      { rotY: yaw, cameraBlock: true, tag: `outer-mole-seg-${sIdx}` }
    );

    // Stepped Atlantic wave-deflector parapet wall with overhanging wave-return lip!
    const nx = dz / len;
    const nz = -dx / len;
    const wallX = mx - nx * (seg.width * 0.5 - 0.48);
    const wallZ = mz - nz * (seg.width * 0.5 - 0.48);
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.88, 1.22, len - 0.2),
      quayWallMat,
      wallX,
      topY + 0.61,
      wallZ,
      { rotY: yaw, tag: `outer-mole-parapet-${sIdx}` }
    );
    wb.addStaticGeometry(
      new THREE.BoxGeometry(1.18, 0.24, len - 0.22),
      concreteMat,
      wallX - nx * 0.12,
      topY + 1.35,
      wallZ - nz * 0.12,
      { rotY: yaw }
    );

    const steps = Math.max(6, Math.ceil(len / 4.2));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const px = seg.x0 + dx * t;
      const pz = seg.z0 + dz * t;
      const padHalf = Math.max(2.6, (len / steps) * 0.62);
      wb.addCollider({
        minX: px - padHalf,
        maxX: px + padHalf,
        minY: WATER_Y - 1.2,
        maxY: topY,
        minZ: pz - padHalf,
        maxZ: pz + padHalf,
        tag: 'outer-mole-walk',
      });

      for (const side of [-1, 1]) {
        const gx = px + nx * side * (seg.width * 0.5 + 0.4);
        const gz = pz + nz * side * (seg.width * 0.5 + 0.4);
        wb.addCollider({
          minX: gx - 0.5,
          maxX: gx + 0.5,
          minY: topY,
          maxY: topY + 1.4,
          minZ: gz - 0.5,
          maxZ: gz + 0.5,
          tag: 'outer-mole-guard',
        });
      }

      // Inner mole mooring bollards every ~12m
      if (k % 3 === 1) {
        wb.addStaticGeometry(
          new THREE.CylinderGeometry(0.16, 0.2, 0.52, 8),
          shared.darkMetal,
          px + nx * (seg.width * 0.5 - 0.5),
          topY + 0.26,
          pz + nz * (seg.width * 0.5 - 0.5)
        );
      }

      // Multi-row Atlantic armor boulders along seaward breakwater slope
      for (let row = 0; row < 2; row++) {
        const dist = seg.width * 0.5 + 1.0 + row * 1.35 + rand() * 1.4;
        dummy.position.set(
          px - nx * dist,
          WATER_Y + 0.55 - row * 0.2 + rand() * 0.5,
          pz - nz * dist
        );
        dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
        const sc = 1.15 + rand() * 0.95;
        dummy.scale.set(sc * 1.25, sc * 0.9, sc);
        dummy.updateMatrix();
        moleBoulders.push(dummy.matrix.clone());
      }
    }
  }

  // ==========================================================================
  // 3B. Monumental 30m Coastal Harbor Lighthouse ("Faro di Palm Harbor") at (267, -194)
  // ==========================================================================
  const lhX = OUTER_MOLE_LIGHTHOUSE.x;
  const lhZ = OUTER_MOLE_LIGHTHOUSE.z;
  const moleTipY = OUTER_MOLE_DECK_Y - 3 * 0.016; // 0.672m
  const bastionY = 1.16;

  const stoneBaseSet = getLighthouseMasonryTextures('#7d7a74', 5, 2);
  const lhStoneMat = createWallMaterial({
    map: stoneBaseSet.map,
    roughnessMap: stoneBaseSet.roughnessMap,
    bumpMap: stoneBaseSet.bumpMap,
    bumpScale: 0.028,
    roughness: 0.86,
  });

  const redBandSet = getLighthouseMasonryTextures('#c42b2b', 4, 1.4);
  const lhRedMasonryMat = createWallMaterial({
    map: redBandSet.map,
    roughnessMap: redBandSet.roughnessMap,
    bumpMap: redBandSet.bumpMap,
    bumpScale: 0.022,
    roughness: 0.68,
  });

  const whiteBandSet = getLighthouseMasonryTextures('#f1efe9', 4, 1.4);
  const lhWhiteMasonryMat = createWallMaterial({
    map: whiteBandSet.map,
    roughnessMap: whiteBandSet.roughnessMap,
    bumpMap: whiteBandSet.bumpMap,
    bumpScale: 0.022,
    roughness: 0.68,
  });

  const copperDomeMat = getSolidMaterial(0x2b6b58, 0.46, 0.42); // Weathered verdigris sea-copper
  const bronzeFrameMat = getSolidMaterial(0x282420, 0.38, 0.72);
  const brassMat = getSolidMaterial(0xd99b26, 0.26, 0.86);
  const redBeaconMat = createNeonMaterial(0xff2e4c, 2.6, undefined, true);
  const warmLensCoreMat = createNeonMaterial(0xfff4d6, 3.0);

  // 1. Massive Circular Sea-Bastion Molehead (14.4m base diameter rising from seabed to y = 1.16)
  const bastionRadius = 6.6;
  const bastionH = bastionY - (WATER_Y - 1.35);
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(bastionRadius, bastionRadius + 0.9, bastionH, 16),
    lhStoneMat,
    lhX,
    bastionY - bastionH * 0.5,
    lhZ,
    { cameraBlock: true, tag: 'lighthouse-sea-bastion' }
  );
  // Projecting granite coping ring & 12 mooring bollards/parapet posts around the bastion terrace
  wb.addStaticGeometry(
    new THREE.TorusGeometry(bastionRadius - 0.15, 0.24, 8, 24),
    concreteMat,
    lhX,
    bastionY + 0.08,
    lhZ,
    { rotX: Math.PI * 0.5 }
  );
  for (let p = 0; p < 14; p++) {
    const ang = (p / 14) * Math.PI * 2;
    // Leave clean entrance opening toward the approaching Outer Mole (north-west, ang ≈ 2.65..3.55 rad)
    const bx = lhX + Math.sin(ang) * (bastionRadius - 0.42);
    const bz = lhZ + Math.cos(ang) * (bastionRadius - 0.42);
    if (bx < lhX - 1.5 && bz < lhZ - 2.6) continue;

    wb.placeBoxOn(0.46, 0.78, 0.46, bx, bastionY, bz, lhStoneMat);
    wb.placeBoxOn(0.54, 0.12, 0.54, bx, bastionY + 0.79, bz, concreteMat);
    wb.addCollider({
      minX: bx - 0.55,
      maxX: bx + 0.55,
      minY: bastionY,
      maxY: bastionY + 1.25,
      minZ: bz - 0.55,
      maxZ: bz + 0.55,
      tag: 'bastion-parapet',
    });
  }

  // Ring of heavy Atlantic riprap boulders hugging the seaward toe of the Lighthouse Bastion
  for (let b = 0; b < 28; b++) {
    const ang = (b / 28) * Math.PI * 2;
    const bx = lhX + Math.sin(ang) * (bastionRadius + 1.4 + (b % 3) * 0.65);
    const bz = lhZ + Math.cos(ang) * (bastionRadius + 1.4 + (b % 3) * 0.65);
    if (bx < lhX - 1.2 && bz < lhZ - 3.2) continue; // Keep clear of mole neck
    dummy.position.set(bx, WATER_Y + 0.48 + (b % 4) * 0.16, bz);
    dummy.rotation.set(b * 0.7, b * 1.3, b * 0.5);
    const sc = 1.25 + (b % 3) * 0.42;
    dummy.scale.set(sc * 1.25, sc * 0.88, sc);
    dummy.updateMatrix();
    moleBoulders.push(dummy.matrix.clone());
  }

  // Walkable terrace collider across the Bastion + granite steps from Outer Mole (0.67 -> 1.16)
  wb.addCollider({
    minX: lhX - (bastionRadius - 0.5),
    maxX: lhX + (bastionRadius - 0.5),
    minY: WATER_Y - 1.2,
    maxY: bastionY,
    minZ: lhZ - (bastionRadius - 0.5),
    maxZ: lhZ + (bastionRadius - 0.5),
    tag: 'lighthouse-bastion-terrace',
  });
  // Approach direction from Outer Mole Segment 3 ((243.4, -247) -> (267, -194), heading +Z/+X)
  wb.addStairs({
    x: lhX - 2.3,
    z: lhZ - 5.6,
    climbDir: '+Z',
    fromY: moleTipY,
    toY: bastionY,
    width: 3.6,
    totalDepth: 1.5,
    stepMat: concreteMat,
    tag: 'lighthouse-bastion-stairs',
  });

  // 2. Octagonal Rusticated Stone Keeper's Base House (y = 1.16 .. 5.56, ~7.0m wide)
  const baseH = 4.4;
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(3.15, 3.55, baseH, 8),
    lhStoneMat,
    lhX,
    bastionY + baseH * 0.5,
    lhZ,
    { rotY: Math.PI / 8, cameraBlock: true, tag: 'lighthouse-keepers-base' }
  );
  // Projecting stone cornice & water-table molding atop the octagonal base
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(3.48, 3.22, 0.42, 8),
    concreteMat,
    lhX,
    bastionY + baseH + 0.21,
    lhZ,
    { rotY: Math.PI / 8 }
  );
  wb.addCollider({
    minX: lhX - 3.35,
    maxX: lhX + 3.35,
    minY: bastionY,
    maxY: bastionY + 26.0,
    minZ: lhZ - 3.35,
    maxZ: lhZ + 3.35,
    tag: 'lighthouse-tower-core',
  });

  // Heavy Stone Entrance Portal facing the Outer Mole walkway (-Z, z = lhZ - 3.35)
  wb.placeBoxOn(2.15, 3.1, 0.72, lhX, bastionY, lhZ - 3.32, concreteMat);
  wb.placeBoxOn(2.45, 0.34, 0.92, lhX, bastionY + 3.12, lhZ - 3.36, lhStoneMat);
  // Recessed riveted iron keeper's door + brass doorknob + warm brass lantern sconce
  wb.addBox(1.28, 2.42, 0.14, lhX, bastionY + 1.24, lhZ - 3.66, bronzeFrameMat);
  wb.addBox(0.95, 0.28, 0.06, lhX, bastionY + 2.75, lhZ - 3.7, brassMat, { castShadow: false });
  wb.addStaticGeometry(
    new THREE.SphereGeometry(0.14, 8, 8),
    warmLensCoreMat,
    lhX,
    bastionY + 3.65,
    lhZ - 3.82,
    { castShadow: false }
  );

  // Recessed keeper's casement windows on East, South & West base facets
  for (const [wx, wz, ry] of [
    [lhX + 3.25, lhZ, Math.PI * 0.5],
    [lhX - 3.25, lhZ, -Math.PI * 0.5],
    [lhX, lhZ + 3.25, 0],
  ] as const) {
    wb.addStaticGeometry(new THREE.BoxGeometry(1.18, 1.52, 0.26), concreteMat, wx, bastionY + 2.35, wz, { rotY: ry });
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.88, 1.22, 0.3),
      shared.darkWindowGlass,
      wx,
      bastionY + 2.35,
      wz,
      { rotY: ry, castShadow: false }
    );
  }

  // 3. Monumental 6-Band Tapered Striped Lighthouse Shaft (y = 5.98 .. 23.38, 17.4m shaft!)
  const shaftStartY = bastionY + baseH + 0.42; // 5.98m
  const bandSpecs: ReadonlyArray<{ rBot: number; rTop: number; h: number; isRed: boolean }> = [
    { rBot: 3.05, rTop: 2.84, h: 3.1, isRed: true },
    { rBot: 2.84, rTop: 2.64, h: 3.0, isRed: false },
    { rBot: 2.64, rTop: 2.45, h: 2.9, isRed: true },
    { rBot: 2.45, rTop: 2.27, h: 2.85, isRed: false },
    { rBot: 2.27, rTop: 2.11, h: 2.8, isRed: true },
    { rBot: 2.11, rTop: 1.98, h: 2.75, isRed: false },
  ];

  let bandCursorY = shaftStartY;
  for (let bIdx = 0; bIdx < bandSpecs.length; bIdx++) {
    const b = bandSpecs[bIdx];
    const mat = b.isRed ? lhRedMasonryMat : lhWhiteMasonryMat;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(b.rTop, b.rBot, b.h - 0.02, 20),
      mat,
      lhX,
      bandCursorY + b.h * 0.5,
      lhZ,
      { cameraBlock: true, tag: `lighthouse-band-${bIdx}` }
    );
    // Subtle stone stringcourse ring between bands
    wb.addStaticGeometry(
      new THREE.TorusGeometry(b.rTop + 0.03, 0.055, 6, 20),
      concreteMat,
      lhX,
      bandCursorY + b.h,
      lhZ,
      { rotX: Math.PI * 0.5 }
    );

    // Spiral-staircase slit window on each band rotating 65° per level!
    const winAng = bIdx * 1.14 - 0.6;
    const midR = (b.rBot + b.rTop) * 0.5;
    const wx = lhX + Math.sin(winAng) * (midR + 0.04);
    const wz = lhZ + Math.cos(winAng) * (midR + 0.04);
    const wy = bandCursorY + b.h * 0.52;
    wb.addStaticGeometry(new THREE.BoxGeometry(0.68, 1.24, 0.24), concreteMat, wx, wy, wz, {
      rotY: winAng,
    });
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.44, 0.96, 0.28),
      shared.darkWindowGlass,
      wx,
      wy,
      wz,
      { rotY: winAng, castShadow: false }
    );
    // Projecting stone window sill
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.82, 0.12, 0.34),
      lhStoneMat,
      lhX + Math.sin(winAng) * (midR + 0.08),
      wy - 0.64,
      lhZ + Math.cos(winAng) * (midR + 0.08),
      { rotY: winAng }
    );

    bandCursorY += b.h;
  }

  // 4. Corbelled Stone Brackets, Lower Main Gallery, Watchroom & Upper Lantern Catwalk (y = 23.38 .. 26.2)
  const galleryY = bandCursorY; // 23.38m
  // 16 classical radial corbel brackets supporting the cantilevered gallery deck
  for (let c = 0; c < 16; c++) {
    const ang = (c / 16) * Math.PI * 2;
    const cxB = lhX + Math.sin(ang) * 2.28;
    const czB = lhZ + Math.cos(ang) * 2.28;
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.28, 0.95, 0.88),
      concreteMat,
      cxB,
      galleryY - 0.35,
      czB,
      { rotY: ang, rotX: 0.38 }
    );
  }
  // Flared stone gallery cornice & circular deck (5.8m diameter!)
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(2.92, 2.08, 0.46, 20),
    concreteMat,
    lhX,
    galleryY + 0.23,
    lhZ
  );
  const mainGalTopY = galleryY + 0.46; // 23.84m
  // 20 vertical iron balusters + top & mid circular gallery handrails
  for (const rOff of [0.52, 1.04]) {
    wb.addStaticGeometry(
      new THREE.TorusGeometry(2.82, 0.04, 6, 24),
      bronzeFrameMat,
      lhX,
      mainGalTopY + rOff,
      lhZ,
      { rotX: Math.PI * 0.5 }
    );
  }
  for (let st = 0; st < 20; st++) {
    const ang = (st / 20) * Math.PI * 2;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.032, 0.032, 1.06, 6),
      bronzeFrameMat,
      lhX + Math.sin(ang) * 2.82,
      mainGalTopY + 0.53,
      lhZ + Math.cos(ang) * 2.82
    );
  }

  // Crimson Iron Watchroom Cylinder + Service Door + Brass Portholes (y = 23.84 .. 25.94)
  const watchH = 2.1;
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(1.92, 1.96, watchH, 16),
    safetyRedMat,
    lhX,
    mainGalTopY + watchH * 0.5,
    lhZ
  );
  wb.addBox(0.76, 1.55, 0.16, lhX, mainGalTopY + 0.8, lhZ - 1.94, bronzeFrameMat);
  for (let p = 0; p < 6; p++) {
    const ang = (p / 6) * Math.PI * 2 + 0.5;
    if (Math.cos(ang) < -0.75) continue;
    wb.addStaticGeometry(
      new THREE.TorusGeometry(0.24, 0.045, 6, 12),
      brassMat,
      lhX + Math.sin(ang) * 1.95,
      mainGalTopY + 1.25,
      lhZ + Math.cos(ang) * 1.95,
      { rotY: ang }
    );
  }

  // Upper Lantern Service Catwalk Ring + Railing + Foghorn Trumpets (y = 25.94)
  const upperGalY = mainGalTopY + watchH; // 25.94m
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(2.42, 2.1, 0.24, 18),
    bronzeFrameMat,
    lhX,
    upperGalY + 0.12,
    lhZ
  );
  wb.addStaticGeometry(
    new THREE.TorusGeometry(2.34, 0.035, 6, 22),
    shared.chrome,
    lhX,
    upperGalY + 1.08,
    lhZ,
    { rotX: Math.PI * 0.5 }
  );
  for (let st = 0; st < 16; st++) {
    const ang = (st / 16) * Math.PI * 2;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.026, 0.026, 0.88, 6),
      shared.chrome,
      lhX + Math.sin(ang) * 2.34,
      upperGalY + 0.66,
      lhZ + Math.cos(ang) * 2.34
    );
  }
  // Dual brass diaphone foghorns pointing East (+X) out toward the Atlantic shipping lane
  for (const hzOff of [-0.32, 0.32]) {
    wb.addStaticGeometry(
      new THREE.ConeGeometry(0.18, 0.88, 10),
      brassMat,
      lhX + 2.45,
      upperGalY + 0.52,
      lhZ + hzOff,
      { rotZ: -Math.PI * 0.5 }
    );
  }

  // 5. Glazed Helical-Astragal Lantern Room, Verdigris Copper Cupola & Finial (y = 26.18 .. 32.2)
  const lanternBaseY = upperGalY + 0.24; // 26.18m
  const lanternH = 2.85;
  // Transparent glass cylinder so the rotating Fresnel lens is clearly visible inside!
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(1.74, 1.74, lanternH, 16, 1, true),
    shared.glass,
    lhX,
    lanternBaseY + lanternH * 0.5,
    lhZ,
    { castShadow: false }
  );
  // 12 helical/angled bronze window astragal mullions framing the lantern glass
  for (let m = 0; m < 12; m++) {
    const ang = (m / 12) * Math.PI * 2;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.036, 0.036, lanternH + 0.12, 6),
      bronzeFrameMat,
      lhX + Math.sin(ang) * 1.77,
      lanternBaseY + lanternH * 0.5,
      lhZ + Math.cos(ang) * 1.77,
      { rotZ: Math.cos(ang) * 0.18, rotX: -Math.sin(ang) * 0.18 }
    );
  }
  // Brass clockwork lens pedestal inside center of Lantern Room
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.62, 0.82, 0.85, 12),
    brassMat,
    lhX,
    lanternBaseY + 0.42,
    lhZ
  );

  // Overhanging eaves ring + Ribbed Verdigris Copper Dome + Ventilator Ball + Weathervane + Lightning Rod
  const domeBaseY = lanternBaseY + lanternH; // 29.03m
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(2.02, 1.82, 0.24, 18),
    bronzeFrameMat,
    lhX,
    domeBaseY + 0.12,
    lhZ
  );
  wb.addStaticGeometry(
    new THREE.SphereGeometry(1.86, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    copperDomeMat,
    lhX,
    domeBaseY + 0.2,
    lhZ
  );
  wb.addStaticGeometry(
    new THREE.SphereGeometry(0.42, 12, 10),
    brassMat,
    lhX,
    domeBaseY + 2.18,
    lhZ
  );
  // Tall copper lightning finial + N/S compass crossbars (reaches y ≈ 32.4m!)
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.03, 0.06, 2.2, 8),
    brassMat,
    lhX,
    domeBaseY + 3.4,
    lhZ
  );
  wb.addBox(1.35, 0.05, 0.05, lhX, domeBaseY + 3.1, lhZ, brassMat, { castShadow: false });
  wb.addBox(0.05, 0.05, 1.35, lhX, domeBaseY + 3.1, lhZ, brassMat, { castShadow: false });

  // ==========================================================================
  // 4. Two Trussed Ship-to-Shore Container Gantry Cranes (Crane #1 hoisting a 40ft container!)
  // ==========================================================================
  buildDetailedGantryCrane(wb, CARGO_SHIP_CENTER_Z + 18.0, containerPalettes[0]);
  buildDetailedGantryCrane(wb, CARGO_SHIP_CENTER_Z - 16.0);

  // ==========================================================================
  // 5. 6-Face ISO Container Stacks, Semi-Trailers, Forklift & Warehouse
  // ==========================================================================
  const cW = 2.44;
  const cH = 2.6;
  const cL40 = 12.0;

  const addContainerStack = (x: number, z: number, tiers: number, seed = 0): void => {
    for (let t = 0; t < tiers; t++) {
      const mats = containerPalettes[(seed + t * 2) % containerPalettes.length];
      const yBottom = t * (cH + 0.03);
      wb.placeBoxOn(cW, cH, cL40, x, yBottom, z, mats, {
        collidePlayer: t === 0,
        collideVehicle: t === 0,
        cameraBlock: true,
        tag: 'yard-container',
      });
    }
    if (tiers > 1) {
      wb.addCollider({
        minX: x - cW * 0.5,
        maxX: x + cW * 0.5,
        minY: 0,
        maxY: tiers * (cH + 0.03),
        minZ: z - cL40 * 0.5,
        maxZ: z + cL40 * 0.5,
        tag: 'yard-container-stack',
      });
    }
  };

  const westRowZs = [-322.0, -338.0, -356.0, -398.0, -416.0, -432.0];
  westRowZs.forEach((rz, idx) => {
    addContainerStack(68.2, rz, 3 - (idx % 2), idx);
    addContainerStack(71.1, rz, 2 + (idx % 2), idx + 2);
  });

  addContainerStack(105.0, -326.0, 3, 1);
  addContainerStack(107.9, -326.0, 2, 4);
  addContainerStack(105.0, -342.0, 2, 3);
  addContainerStack(105.0, -408.0, 3, 0);
  addContainerStack(107.9, -408.0, 2, 2);
  addContainerStack(105.0, -424.0, 2, 4);
  addContainerStack(105.0, -440.0, 2, 1);

  // Terminal Vehicles: 1 Yard Tractor + Container Trailer on quay lane + 1 parked Trailer + 1 Forklift
  buildSemiContainerTrailer(wb, 121.5, -362.0, containerPalettes[3], true);
  buildSemiContainerTrailer(wb, 76.5, -332.0, containerPalettes[2], false);
  buildPortForkliftAndPallets(wb, 98.0, -422.0);

  // Freight Warehouse ("TERMINAL 4 — VICE CARGO") with canopy overhang, loading dock bumpers & sign
  const whZ = HARBOR_MIN_Z + 12.0;
  wb.placeBoxOn(28.0, 8.6, 16.0, 82.0, 0, whZ, warehouseWallMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'cargo-warehouse',
  });
  wb.placeBoxOn(29.0, 0.45, 17.0, 82.0, 8.62, whZ, warehouseTrimMat);
  wb.placeBoxOn(26.5, 0.28, 2.4, 82.0, 5.4, whZ + 9.2, warehouseTrimMat);
  for (const doorX of [73.5, 82.0, 90.5]) {
    wb.addBox(5.0, 4.8, 0.14, doorX, 2.4, whZ + 8.1, shared.darkMetal, { castShadow: false });
    wb.placeBoxOn(5.4, 0.25, 0.25, doorX, 4.85, whZ + 8.2, hazardYellowMat);
  }

  // 3 Tall Lattice Yard Floodlight Towers
  const floodBulbMat = createNeonMaterial(0xfff3d1, 2.0);
  for (const [tx, tz] of [
    [124.2, MARINA_MIN_Z - 10.0],
    [124.2, (MARINA_MIN_Z + HARBOR_MIN_Z) * 0.5],
    [124.2, HARBOR_MIN_Z + 14.0],
  ] as const) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.18, 0.36, 18.5, 6),
      shared.darkMetal,
      tx,
      9.25,
      tz
    );
    wb.placeBoxOn(0.75, 0.45, 3.4, tx, 18.52, tz, shared.darkMetal);
    wb.addBox(0.2, 0.3, 3.1, tx - 0.38, 18.7, tz, floodBulbMat, { castShadow: false });
    const towerCol: AABB = {
      minX: tx - 0.45,
      maxX: tx + 0.45,
      minY: 0,
      maxY: 6.0,
      minZ: tz - 0.45,
      maxZ: tz + 0.45,
      tag: 'floodlight-tower',
    };
    wb.addCollider(towerCol);
    wb.addVehicleCollider(towerCol);
  }

  // ==========================================================================
  // 6. Detailed Stolen Car Export Chop-Shop Bay ("VICE AUTO-EXPORT" at x = 88, z = -302)
  // ==========================================================================
  const expX = CAR_EXPORT_BAY_CENTER_X; // 88.0
  const expZ = CAR_EXPORT_BAY_CENTER_Z; // -302.0

  const exportFloorMat = createWallMaterial({ map: getExportBayFloorTexture(), roughness: 0.76 });
  wb.addFloorDecal(10.6, 13.8, expX, 0, expZ, exportFloorMat);

  // Open-Ended Smuggling Shipping Container right behind the Export Bay (-Z = -315.5) with steel drive-in ramps!
  wb.placeBoxOn(3.1, 2.95, 12.0, expX, 0, expZ - 13.4, containerPalettes[0], {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'export-smuggle-container',
  });
  for (const rxOff of [-0.85, 0.85]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.58, 0.08, 1.8),
      railSteelMat,
      expX + rxOff,
      0.12,
      expZ - 6.6,
      { rotX: 0.14 }
    );
  }

  // Chop-Shop Props flanking the Export Bay: Red Tool Cabinet, Stacked Tires & Oil Drums
  addContainerStack(expX - 7.5, expZ, 2, 2);
  wb.placeBoxOn(0.75, 1.35, 1.65, expX - 5.8, 0, expZ - 2.2, safetyRedMat, {
    collidePlayer: true,
    collideVehicle: true,
  });
  const tireMat = getSolidMaterial(0x16181c, 0.88, 0.04);
  const drumBlueMat = getSolidMaterial(0x1d4ed8, 0.5, 0.35);
  for (let t = 0; t < 4; t++) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.38, 0.38, 0.24, 12),
      tireMat,
      expX - 5.8,
      0.12 + t * 0.25,
      expZ + 1.2
    );
  }
  for (const [dxOff, dzOff] of [
    [6.1, -4.6],
    [6.8, -5.2],
  ] as const) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.3, 0.3, 0.92, 10),
      drumBlueMat,
      expX + dxOff,
      0.46,
      expZ + dzOff
    );
  }

  // Enzo's Converted Portacabin Export Office (x = 97.6, z = -302.0) with AC unit & halogen floodstand
  wb.placeBoxOn(3.4, 2.95, 11.4, expX + 9.6, 0, expZ, containerPalettes[1], {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'export-office-container',
  });
  wb.placeBoxOn(0.65, 0.55, 0.85, expX + 7.6, 2.1, expZ + 3.2, shared.whiteTrim);
  wb.addRecessedWindow({
    x: expX + 7.9,
    y: 1.58,
    z: expZ - 1.5,
    width: 3.6,
    height: 1.28,
    facing: '-X',
    frameMat: hazardYellowMat,
    glassMat: shared.darkWindowGlass,
    hasMullion: true,
  });

  // Overhead Trussed Steel Gantry Sign above the Export Bay ("AUTO EXPORT · BARGELD SOFORT")
  for (const sx of [-6.0, 6.0]) {
    wb.placeBoxOn(0.4, 5.5, 0.4, expX + sx, 0, expZ + 7.2, hazardYellowMat, {
      collidePlayer: true,
      collideVehicle: true,
      tag: 'export-gantry-post',
    });
  }
  wb.placeBoxOn(12.8, 0.45, 0.48, expX, 5.52, expZ + 7.2, shared.darkMetal);

  const exportSignTex = getNeonSignTexture(
    'AUTO EXPORT',
    'GEKLAUTE AUTOS · BARGELD SOFORT',
    '#facc15',
    '#2cf6ff'
  );
  const exportSignMat = createNeonMaterial(0xffffff, 1.58, exportSignTex);
  wb.addBox(10.2, 2.4, 0.28, expX, 6.95, expZ + 7.2, exportSignMat, {
    castShadow: false,
    tag: 'export-neon-sign',
  });

  wb.flush();

  // Animated 1st-Order Rotating Fresnel Lens Drum & Sweeping Dual Dusk Light Cones inside Lighthouse Lantern Room!
  const fresnelRotor = new THREE.Group();
  fresnelRotor.position.set(lhX, lanternBaseY + 1.52, lhZ);
  markAuditSkip(fresnelRotor);

  const drumCage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.86, 1.32, 8),
    redBeaconMat
  );
  fresnelRotor.add(drumCage);

  // Brass upper/lower lens rings + 2 opposing bullseye focal lenses
  for (const ryOff of [-0.68, 0, 0.68]) {
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.045, 6, 16), brassMat);
    brassRing.rotation.x = Math.PI * 0.5;
    brassRing.position.y = ryOff;
    fresnelRotor.add(brassRing);
  }
  const beamConeMat = new THREE.MeshBasicMaterial({
    color: 0xff4d5e,
    transparent: true,
    opacity: 0.085,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamLen = 36.0;
  const beamGeo = new THREE.ConeGeometry(4.4, beamLen, 14, 1, true);
  // Tip of ConeGeometry is at +Y; shift so tip sits at Fresnel bullseye and cone flares outward!
  beamGeo.translate(0, -beamLen * 0.5, 0);
  beamGeo.rotateZ(Math.PI * 0.5); // Flares outward along +X

  for (const dirSign of [-1, 1]) {
    const bullseye = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.18, 12),
      warmLensCoreMat
    );
    bullseye.rotation.z = Math.PI * 0.5;
    bullseye.position.set(dirSign * 0.9, 0, 0);
    fresnelRotor.add(bullseye);

    const beam = new THREE.Mesh(beamGeo, beamConeMat);
    beam.rotation.y = dirSign === 1 ? 0 : Math.PI;
    beam.rotation.z = -0.05; // Slight downward maritime sweep over the ocean
    beam.position.set(dirSign * 0.95, 0, 0);
    beam.frustumCulled = false;
    fresnelRotor.add(beam);
  }
  wb.group.add(fresnelRotor);

  // Instanced Breakwater Boulders along the 215m Outer Mole
  if (moleBoulders.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(1.18, 0);
    const bMat = getSolidMaterial(0x5b5955, 0.92, 0.03);
    const inst = new THREE.InstancedMesh(bGeo, bMat, moleBoulders.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < moleBoulders.length; i++) {
      inst.setMatrixAt(i, moleBoulders[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    wb.group.add(inst);
  }

  // Fence NPC "Enzo" standing outside the Export Office Container
  const enzoRig: CharacterRig = buildCharacterRig({
    shirtHex: 0xeab308,
    innerTeeHex: 0x1e293b,
    pantsHex: 0xd4c3a3,
    skinHex: 0xc88d64,
    hairHex: 0x18181b,
    hasGlasses: true,
    hasBeard: true,
  });
  const enzoX = expX + 7.0;
  const enzoZ = expZ - 1.5;
  enzoRig.root.position.set(enzoX, 0, enzoZ);
  enzoRig.root.rotation.y = -Math.PI * 0.5;
  wb.group.add(enzoRig.root);
  const enzoRagdoll = createRagdollNpc(enzoRig);
  ctx.ragdollNpcs?.push(enzoRagdoll);

  ctx.interactables.push({
    id: 'cargo-export-enzo',
    label: '[F] Mit Hehler Enzo sprechen — Auto-Export',
    position: new THREE.Vector3(enzoX, 1.0, enzoZ),
    radius: 2.8,
    onInteract: () => {
      ctx.onEnzoGreet?.();
    },
  });

  return {
    update(elapsed: number): void {
      fresnelRotor.rotation.y = elapsed * 0.78;
      redBeaconMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 3.1) * 0.55;

        if (!enzoRagdoll.ragdollActive && enzoRig.shouldAnimateJoints) {
          const t = elapsed + 0.9;
          enzoRig.head.rotation.y = Math.sin(t * 0.9) * 0.3;
          enzoRig.head.rotation.x = Math.sin(t * 1.4) * 0.05;
          enzoRig.leftArm.rotation.x = Math.sin(t * 1.5) * 0.09;
          enzoRig.rightArm.rotation.x = -Math.sin(t * 1.5 + 0.7) * 0.12;
        }
      },
    };
  }
