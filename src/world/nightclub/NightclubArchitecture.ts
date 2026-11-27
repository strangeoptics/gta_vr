import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, CameraZoneVolume, WorldZoneVolume } from '../../types';
import { WorldBuilder, type BoxPlaceOptions, type BuildKitContext } from '../kit/BuildKit';
import { createNeonMaterial, createWallMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import {
  BACK_DOOR_X,
  BACK_DOOR_Z,
  CLUB_CEIL_Y,
  CLUB_CENTER_X,
  CLUB_CENTER_Z,
  CLUB_FLOOR_Y,
  CLUB_IN_MAX_X,
  CLUB_IN_MAX_Z,
  CLUB_IN_MIN_X,
  CLUB_IN_MIN_Z,
  CLUB_MAX_X,
  CLUB_MAX_Z,
  CLUB_MEZZ_SLAB_T,
  CLUB_MEZZ_Y,
  CLUB_MIN_X,
  CLUB_MIN_Z,
  CLUB_PARAPET_Y,
  CLUB_ROOF_Y,
  CLUB_SIDEWALK_Y,
  CLUB_STAGE_Y,
  CLUB_WALL_T,
  MEZZ_EAST_MIN_X,
  MEZZ_NORTH_MAX_Z,
  MEZZ_SOUTH_MIN_Z,
  MEZZ_STAIR_BOT_X,
  MEZZ_STAIR_TOP_X,
  OFFICE_MAX_X,
  OFFICE_MAX_Z,
  OFFICE_MIN_X,
  RESTROOM_MAX_Z,
  RESTROOM_MIN_X,
  VESTIBULE_MAX_Z,
  VESTIBULE_MIN_X,
  VESTIBULE_MIN_Z,
  VIP_MAX_X,
  VIP_MAX_Z,
  VIP_MIN_Z,
  createClubCameraZones,
  createClubZoneVolume,
} from './NightclubLayout';
import {
  getAcousticPanelTexture,
  getAlleyGraffitiTexture,
  getBottleShelfTexture,
  getClubConcreteTexture,
  getClubMarqueeTexture,
  getDancefloorTexture,
  getRestroomTileTexture,
  getVipSignTexture,
} from './NightclubTextures';

export interface NightclubArchitectureContext extends BuildKitContext {
  cameraZones: CameraZoneVolume[];
  zoneVolumes: WorldZoneVolume[];
}

export interface NightclubArchitectureHandle {
  readonly exteriorGroup: THREE.Group;
  readonly interiorGroup: THREE.Group;
  readonly culledPortalGroup: THREE.Group;
  readonly vipBarrierCollider: AABB;
  readonly vipRopeGroup: THREE.Group;
  readonly entranceBarrierCollider: AABB;
  readonly entranceRopeGroup: THREE.Group;
  readonly backDoorCollider: AABB;
  readonly backDoorMesh: THREE.Mesh;
  readonly safeDoorPivot: THREE.Group;
  readonly alleyLampMat: THREE.MeshStandardMaterial;
  readonly restroomTubeMat: THREE.MeshStandardMaterial;
  readonly marqueeMat: THREE.MeshStandardMaterial;
  isBackDoorOpen(): boolean;
  setMainEntranceOpen(open: boolean): void;
  setVipUnlocked(unlocked: boolean): void;
  setBackDoorOpen(open: boolean): void;
}

interface ClubMaterials {
  concrete: THREE.MeshStandardMaterial;
  blackMetal: THREE.MeshStandardMaterial;
  acousticWall: THREE.MeshStandardMaterial;
  dancefloor: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  mezzFloor: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  redCarpet: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  velvetRed: THREE.MeshStandardMaterial;
  leatherDark: THREE.MeshStandardMaterial;
  leatherVip: THREE.MeshStandardMaterial;
  glassTinted: THREE.MeshStandardMaterial;
  restroomTile: THREE.MeshStandardMaterial;
  officeWall: THREE.MeshStandardMaterial;
  neonCyan: THREE.MeshStandardMaterial;
  neonMagenta: THREE.MeshStandardMaterial;
  neonAmber: THREE.MeshStandardMaterial;
  alleyLampMat: THREE.MeshStandardMaterial;
  restroomTubeMat: THREE.MeshStandardMaterial;
  marqueeMat: THREE.MeshStandardMaterial;
}

function createClubMaterials(): ClubMaterials {
  const marqueeTex = getClubMarqueeTexture();
  return {
    concrete: createWallMaterial({ map: getClubConcreteTexture(), roughness: 0.88, metalness: 0.06 }),
    blackMetal: getSolidMaterial(0x14161e, 0.36, 0.78),
    acousticWall: createWallMaterial({ map: getAcousticPanelTexture(), roughness: 0.84, metalness: 0.08 }),
    dancefloor: createWallMaterial({ map: getDancefloorTexture(), roughness: 0.24, metalness: 0.22 }),
    darkWood: getSolidMaterial(0x221720, 0.52, 0.08),
    mezzFloor: getSolidMaterial(0x181722, 0.42, 0.14),
    ceiling: getSolidMaterial(0x0b0c12, 0.92, 0.04),
    redCarpet: getSolidMaterial(0x8c1228, 0.88, 0.02),
    gold: getSolidMaterial(0xd9a74a, 0.28, 0.85),
    velvetRed: getSolidMaterial(0x9e1129, 0.84, 0.04),
    leatherDark: getSolidMaterial(0x1d1626, 0.48, 0.08),
    leatherVip: getSolidMaterial(0x4a1232, 0.44, 0.1),
    glassTinted: new THREE.MeshStandardMaterial({
      color: 0x22384a,
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
    restroomTile: createWallMaterial({ map: getRestroomTileTexture(), roughness: 0.48, metalness: 0.05 }),
    officeWall: getSolidMaterial(0x2e313a, 0.82, 0.05),
    neonCyan: createNeonMaterial(0x2cf6ff, 1.85),
    neonMagenta: createNeonMaterial(0xff2ea6, 1.85),
    neonAmber: createNeonMaterial(0xffa947, 1.55),
    alleyLampMat: new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffb347,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
    restroomTubeMat: new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      emissive: 0x9ceeff,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    }),
    marqueeMat: new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissive: 0xffffff,
      emissiveMap: marqueeTex,
      emissiveIntensity: 1.55,
      roughness: 0.28,
    }),
  };
}

interface ClubBuilder {
  readonly group: THREE.Group;
  placeBoxOn(
    x: number,
    surfaceY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts?: BoxPlaceOptions
  ): void;
  addInteriorSlab(
    x: number,
    topY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts?: { collidePlayer?: boolean; cameraBlock?: boolean; tag?: string }
  ): void;
  addStairs: WorldBuilder['addStairs'];
  addCollider: WorldBuilder['addCollider'];
}

function wrapBuilder(wb: WorldBuilder): ClubBuilder {
  return {
    group: wb.group,
    placeBoxOn(x, surfaceY, z, w, h, d, mat, opts) {
      wb.placeBoxOn(w, h, d, x, surfaceY, z, mat, opts);
    },
    addInteriorSlab(x, topY, z, w, h, d, mat, opts) {
      wb.addInteriorSlab(w, h, d, x, topY - h, z, mat, opts?.collidePlayer ?? false, opts?.tag);
    },
    addStairs: (opts) => wb.addStairs(opts),
    addCollider: (box) => wb.addCollider(box),
  };
}

function buildExteriorShellAndAlley(
  wb: ClubBuilder,
  mats: ClubMaterials
): {
  backDoorCollider: AABB;
  backDoorMesh: THREE.Mesh;
  entranceBarrierCollider: AABB;
  entranceRopeGroup: THREE.Group;
} {
  const wallH = CLUB_ROOF_Y - CLUB_SIDEWALK_Y;
  const fullW = CLUB_MAX_X - CLUB_MIN_X;
  const fullD = CLUB_MAX_Z - CLUB_MIN_Z;

  // West solid back wall (x = 40..40.7)
  wb.placeBoxOn(
    CLUB_MIN_X + CLUB_WALL_T * 0.5,
    CLUB_SIDEWALK_Y,
    CLUB_CENTER_Z,
    CLUB_WALL_T,
    wallH,
    fullD,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-west' }
  );

  // South solid wall (z = 203.3..204)
  wb.placeBoxOn(
    CLUB_CENTER_X,
    CLUB_SIDEWALK_Y,
    CLUB_MAX_Z - CLUB_WALL_T * 0.5,
    fullW,
    wallH,
    CLUB_WALL_T,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-south' }
  );

  // North wall (z = 146..146.7) with Steel Back Door opening at x ∈ [43.8, 46.2], y ∈ [0.18, 2.88]
  const backDoorMinX = BACK_DOOR_X - 1.2;
  const backDoorMaxX = BACK_DOOR_X + 1.2;
  const doorH = 2.7;
  // North wall west of back door
  wb.placeBoxOn(
    (CLUB_MIN_X + backDoorMinX) * 0.5,
    CLUB_SIDEWALK_Y,
    CLUB_MIN_Z + CLUB_WALL_T * 0.5,
    backDoorMinX - CLUB_MIN_X,
    wallH,
    CLUB_WALL_T,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-north-w' }
  );
  // North wall east of back door
  wb.placeBoxOn(
    (backDoorMaxX + CLUB_MAX_X) * 0.5,
    CLUB_SIDEWALK_Y,
    CLUB_MIN_Z + CLUB_WALL_T * 0.5,
    CLUB_MAX_X - backDoorMaxX,
    wallH,
    CLUB_WALL_T,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-north-e' }
  );
  // North wall lintel above back door
  wb.placeBoxOn(
    BACK_DOOR_X,
    CLUB_SIDEWALK_Y + doorH,
    CLUB_MIN_Z + CLUB_WALL_T * 0.5,
    backDoorMaxX - backDoorMinX,
    wallH - doorH,
    CLUB_WALL_T,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-north-lintel' }
  );

  // Heavy Steel Back Door (movable when player sneaks in from the Side Alley)
  const backDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.34, doorH - 0.04, 0.16),
    getSolidMaterial(0x2c323b, 0.5, 0.72)
  );
  backDoorMesh.position.set(BACK_DOOR_X, CLUB_SIDEWALK_Y + doorH * 0.5, BACK_DOOR_Z + 0.2);
  backDoorMesh.castShadow = true;
  backDoorMesh.receiveShadow = true;
  wb.group.add(backDoorMesh);
  const backDoorCollider: AABB = {
    minX: backDoorMinX,
    maxX: backDoorMaxX,
    minY: CLUB_SIDEWALK_Y,
    maxY: CLUB_SIDEWALK_Y + doorH,
    minZ: CLUB_MIN_Z - 0.1,
    maxZ: CLUB_MIN_Z + CLUB_WALL_T + 0.1,
    tag: 'club-back-door',
  };
  wb.addCollider(backDoorCollider);

  // East Front Boulevard Wall (x = 91.3..92.0) with Grand Entrance opening z ∈ [172.5, 177.5], h = 3.6
  const entMinZ = CLUB_CENTER_Z - 2.5;
  const entMaxZ = CLUB_CENTER_Z + 2.5;
  const entH = 3.6;
  wb.placeBoxOn(
    CLUB_MAX_X - CLUB_WALL_T * 0.5,
    CLUB_SIDEWALK_Y,
    (CLUB_MIN_Z + entMinZ) * 0.5,
    CLUB_WALL_T,
    wallH,
    entMinZ - CLUB_MIN_Z,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-east-n' }
  );
  wb.placeBoxOn(
    CLUB_MAX_X - CLUB_WALL_T * 0.5,
    CLUB_SIDEWALK_Y,
    (entMaxZ + CLUB_MAX_Z) * 0.5,
    CLUB_WALL_T,
    wallH,
    CLUB_MAX_Z - entMaxZ,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-east-s' }
  );
  wb.placeBoxOn(
    CLUB_MAX_X - CLUB_WALL_T * 0.5,
    CLUB_SIDEWALK_Y + entH,
    CLUB_CENTER_Z,
    CLUB_WALL_T,
    wallH - entH,
    entMaxZ - entMinZ,
    mats.concrete,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'club-wall-east-lintel' }
  );

  // Exterior Roof Slab (above interior ceiling with 0.36m gap to prevent Z-fighting)
  wb.placeBoxOn(
    CLUB_CENTER_X,
    CLUB_CEIL_Y + 0.36,
    CLUB_CENTER_Z,
    fullW + 0.2,
    CLUB_ROOF_Y - (CLUB_CEIL_Y + 0.36),
    fullD + 0.2,
    mats.blackMetal,
    { collidePlayer: true, collideVehicle: false, cameraBlock: true, tag: 'club-roof' }
  );
  // Stepped dark metal parapet & neon roof trim on Boulevard facade
  wb.placeBoxOn(
    CLUB_MAX_X - 0.35,
    CLUB_ROOF_Y,
    CLUB_CENTER_Z,
    0.7,
    CLUB_PARAPET_Y - CLUB_ROOF_Y,
    fullD,
    mats.blackMetal,
    { collidePlayer: false, collideVehicle: false, cameraBlock: false }
  );
  // Black metal architectural vertical fins on East facade
  for (let z = CLUB_MIN_Z + 4; z <= CLUB_MAX_Z - 4; z += 6) {
    if (z > entMinZ - 3 && z < entMaxZ + 3) continue;
    wb.placeBoxOn(
      CLUB_MAX_X + 0.18,
      CLUB_SIDEWALK_Y,
      z,
      0.36,
      wallH,
      0.48,
      mats.blackMetal,
      { collidePlayer: false, collideVehicle: false, cameraBlock: false }
    );
  }
  // Thin neon accent tubes on front facade
  wb.placeBoxOn(CLUB_MAX_X + 0.12, CLUB_ROOF_Y + 0.2, CLUB_CENTER_Z, 0.12, 0.14, fullD - 2, mats.neonCyan, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(CLUB_MAX_X + 0.12, CLUB_ROOF_Y - 0.3, CLUB_CENTER_Z, 0.12, 0.12, fullD - 2, mats.neonMagenta, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Cantilevered Entrance Canopy + Glowing "CLUB ECLIPSE" Neon Marquee
  wb.placeBoxOn(CLUB_MAX_X + 3.1, CLUB_SIDEWALK_Y + 4.3, CLUB_CENTER_Z, 6.2, 0.38, 12.4, mats.blackMetal, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: true,
  });
  wb.placeBoxOn(CLUB_MAX_X + 6.22, CLUB_SIDEWALK_Y + 4.45, CLUB_CENTER_Z, 0.1, 0.1, 12.5, mats.neonMagenta, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  const marqueeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 14.2), mats.marqueeMat);
  marqueeMesh.position.set(CLUB_MAX_X + 0.25, CLUB_SIDEWALK_Y + 7.2, CLUB_CENTER_Z);
  wb.group.add(marqueeMesh);

  // Red Carpet + Velvet Rope Queue Stanchions along East Entrance Plaza
  wb.placeBoxOn(CLUB_MAX_X + 6.0, CLUB_SIDEWALK_Y + 0.02, CLUB_CENTER_Z, 12.0, 0.03, 4.2, mats.redCarpet, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
    receiveShadow: false,
  });
  for (const side of [-1, 1]) {
    const rz = CLUB_CENTER_Z + side * 2.4;
    for (let x = CLUB_MAX_X + 2.0; x <= CLUB_MAX_X + 11.0; x += 2.25) {
      wb.placeBoxOn(x, CLUB_SIDEWALK_Y, rz, 0.12, 0.96, 0.12, mats.gold, {
        collidePlayer: false,
        collideVehicle: false,
        cameraBlock: false,
      });
      if (x < CLUB_MAX_X + 10.5) {
        wb.placeBoxOn(x + 1.12, CLUB_SIDEWALK_Y + 0.78, rz, 2.2, 0.06, 0.06, mats.velvetRed, {
          collidePlayer: false,
          collideVehicle: false,
          cameraBlock: false,
        });
      }
    }
  }

  // Open heavy double entrance doors angled cleanly inward
  for (const side of [-1, 1]) {
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.4, 2.2), mats.blackMetal);
    doorLeaf.position.set(CLUB_MAX_X - 1.1, CLUB_FLOOR_Y + 1.7, CLUB_CENTER_Z + side * 2.55);
    doorLeaf.rotation.y = side * 0.35;
    wb.group.add(doorLeaf);
  }

  // Toggleable Entrance Bouncer Velvet Rope & Barrier Collider (active while player still lives in the Skid Row tent!)
  const entranceRopeGroup = new THREE.Group();
  const entRope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.8, 8), mats.velvetRed);
  entRope.rotation.x = Math.PI * 0.5;
  entRope.position.set(CLUB_MAX_X + 0.65, CLUB_SIDEWALK_Y + 0.88, CLUB_CENTER_Z);
  entranceRopeGroup.add(entRope);
  wb.group.add(entranceRopeGroup);

  const entranceBarrierCollider: AABB = {
    minX: CLUB_MAX_X - 0.1,
    maxX: CLUB_MAX_X + 0.85,
    minY: CLUB_SIDEWALK_Y,
    maxY: CLUB_SIDEWALK_Y + entH,
    minZ: entMinZ - 0.2,
    maxZ: entMaxZ + 0.2,
    tag: 'club-entrance-bouncer-barrier',
  };
  wb.addCollider(entranceBarrierCollider);

  // Skidrow → Club Eclipse Transition Alley (North side z = 126..146)
  // Graffiti panel on North wall near Skidrow, dumpsters, HVAC exhaust ducts, flickering wall lamp
  const graffitiMat = createWallMaterial({ map: getAlleyGraffitiTexture(), roughness: 0.85 });
  const graffitiPlane = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.6, 0.08), graffitiMat);
  graffitiPlane.position.set(62.0, CLUB_SIDEWALK_Y + 2.1, CLUB_MIN_Z - 0.05);
  wb.group.add(graffitiPlane);

  // Two metal dumpsters + trash bags in the dim Skidrow-bordering side alley
  const dumpsterMat = getSolidMaterial(0x284038, 0.78, 0.35);
  for (const dx of [53.5, 57.2]) {
    wb.placeBoxOn(dx, CLUB_SIDEWALK_Y, CLUB_MIN_Z - 1.4, 2.3, 1.35, 1.5, dumpsterMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'club-alley-dumpster',
    });
  }
  // Industrial HVAC exhaust pipes along North alley wall
  const ductMat = getSolidMaterial(0x525864, 0.45, 0.72);
  wb.placeBoxOn(49.5, CLUB_SIDEWALK_Y + 3.2, CLUB_MIN_Z - 0.55, 0.55, 5.2, 0.55, ductMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(58.0, CLUB_SIDEWALK_Y + 5.6, CLUB_MIN_Z - 0.55, 17.5, 0.55, 0.55, ductMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  // Flickering alley wall lamp above the Steel Back Door
  wb.placeBoxOn(BACK_DOOR_X, CLUB_SIDEWALK_Y + 3.15, CLUB_MIN_Z - 0.2, 0.5, 0.16, 0.28, mats.alleyLampMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  // Scattered Skidrow transition crates near the North-East alley corner (z = 132)
  const crateMat = getSolidMaterial(0x5a4636, 0.88, 0.04);
  wb.placeBoxOn(84.0, CLUB_SIDEWALK_Y, 134.0, 1.1, 0.9, 1.1, crateMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: false,
    tag: 'alley-crate',
  });
  wb.placeBoxOn(85.3, CLUB_SIDEWALK_Y, 134.3, 0.9, 0.65, 0.9, crateMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: false,
    tag: 'alley-crate',
  });

  return { backDoorCollider, backDoorMesh, entranceBarrierCollider, entranceRopeGroup };
}

function buildGroundFloorInterior(wb: ClubBuilder, mats: ClubMaterials): void {
  const inW = CLUB_IN_MAX_X - CLUB_IN_MIN_X;
  const inD = CLUB_IN_MAX_Z - CLUB_IN_MIN_Z;

  // Ground floor slab (receiveShadow=false to prevent shadow acne)
  wb.addInteriorSlab(CLUB_CENTER_X, CLUB_FLOOR_Y, CLUB_CENTER_Z, inW, 0.12, inD, mats.dancefloor, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-ground-floor',
  });

  // Interior acoustic wall liners (offset slightly inward so zero Z-fighting with exterior concrete)
  const inH = CLUB_CEIL_Y - CLUB_FLOOR_Y;
  wb.placeBoxOn(CLUB_IN_MIN_X + 0.08, CLUB_FLOOR_Y, CLUB_CENTER_Z, 0.16, inH, inD - 0.2, mats.acousticWall, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(CLUB_CENTER_X, CLUB_FLOOR_Y, CLUB_IN_MAX_Z - 0.08, inW - 0.2, inH, 0.16, mats.acousticWall, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  // Main interior ceiling slab (y = 9.44..9.60)
  wb.addInteriorSlab(CLUB_CENTER_X, CLUB_CEIL_Y + 0.16, CLUB_CENTER_Z, inW, 0.16, inD, mats.ceiling, {
    collidePlayer: false,
    cameraBlock: true,
  });

  // Glowing dancefloor perimeter LED strips (offset 0.025m above floor)
  wb.placeBoxOn(66.0, CLUB_FLOOR_Y + 0.025, 162.5, 22.0, 0.02, 0.14, mats.neonCyan, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(66.0, CLUB_FLOOR_Y + 0.025, 187.5, 22.0, 0.02, 0.14, mats.neonMagenta, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // 1. Entrance Vestibule / Soundlock (x = 84..91.3, z = 169..181)
  const vestH = CLUB_MEZZ_Y - CLUB_MEZZ_SLAB_T - CLUB_FLOOR_Y;
  // North vestibule wall
  wb.placeBoxOn(87.6, CLUB_FLOOR_Y, VESTIBULE_MIN_Z, 7.2, vestH, 0.32, mats.acousticWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-vestibule-n',
  });
  // South vestibule wall
  wb.placeBoxOn(87.6, CLUB_FLOOR_Y, VESTIBULE_MAX_Z, 7.2, vestH, 0.32, mats.acousticWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-vestibule-s',
  });
  // West soundlock baffle wall (leaves 4.2m wide offset doorway at z ∈ [176.5, 180.7])
  wb.placeBoxOn(VESTIBULE_MIN_X, CLUB_FLOOR_Y, 172.75, 0.36, vestH, 7.5, mats.acousticWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-vestibule-baffle',
  });
  // Cloakroom / Ticket counter inside Vestibule (North side)
  wb.placeBoxOn(87.5, CLUB_FLOOR_Y, 170.3, 4.4, 1.08, 1.0, mats.darkWood, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-cloakroom',
  });
  wb.placeBoxOn(87.5, CLUB_FLOOR_Y + 0.04, 170.85, 4.4, 0.08, 0.06, mats.neonMagenta, {
    collidePlayer: false,
    cameraBlock: false,
  });

  // 2. Raised DJ Booth & Stage (x = 42..51.5, z = 167..183, stage top = 1.24m)
  wb.placeBoxOn(46.8, CLUB_FLOOR_Y, CLUB_CENTER_Z, 9.6, CLUB_STAGE_Y - CLUB_FLOOR_Y, 16.0, mats.blackMetal, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-dj-stage',
  });
  wb.placeBoxOn(51.65, CLUB_STAGE_Y - 0.06, CLUB_CENTER_Z, 0.08, 0.08, 16.0, mats.neonCyan, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Stage access steps on North & South front flanks (x = 49.8, clear of Subwoofer Stacks at x = 45.2)
  wb.addStairs({
    x: 49.8,
    z: 166.0,
    climbDir: '+Z',
    fromY: CLUB_FLOOR_Y,
    toY: CLUB_STAGE_Y,
    width: 2.2,
    totalDepth: 2.0,
    stepMat: mats.blackMetal,
    lipMat: mats.neonCyan,
    tag: 'club-stage-stairs-n',
  });
  wb.addStairs({
    x: 49.8,
    z: 184.0,
    climbDir: '-Z',
    fromY: CLUB_FLOOR_Y,
    toY: CLUB_STAGE_Y,
    width: 2.2,
    totalDepth: 2.0,
    stepMat: mats.blackMetal,
    lipMat: mats.neonMagenta,
    tag: 'club-stage-stairs-s',
  });

  // DJ Console Desk + Turntables + Mixer + Laptop + Monitor Speakers
  wb.placeBoxOn(49.8, CLUB_STAGE_Y, CLUB_CENTER_Z, 1.3, 1.12, 5.2, mats.blackMetal, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-dj-desk',
  });
  wb.placeBoxOn(50.48, CLUB_STAGE_Y + 0.56, CLUB_CENTER_Z, 0.08, 0.1, 5.1, mats.neonMagenta, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Dual turntables & center mixer on desk
  for (const dz of [-1.4, 1.4]) {
    wb.placeBoxOn(49.8, CLUB_STAGE_Y + 1.12, CLUB_CENTER_Z + dz, 0.62, 0.1, 0.72, mats.concrete, {
      collidePlayer: false,
      cameraBlock: false,
    });
    wb.placeBoxOn(49.8, CLUB_STAGE_Y + 1.22, CLUB_CENTER_Z + dz, 0.44, 0.04, 0.44, mats.neonCyan, {
      collidePlayer: false,
      cameraBlock: false,
    });
  }
  wb.placeBoxOn(49.8, CLUB_STAGE_Y + 1.12, CLUB_CENTER_Z, 0.56, 0.12, 0.88, mats.blackMetal, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Laptop screen glowing cyan on DJ desk
  wb.placeBoxOn(49.6, CLUB_STAGE_Y + 1.24, CLUB_CENTER_Z - 0.65, 0.06, 0.28, 0.38, mats.neonCyan, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Towering Subwoofer Stacks flanking the rear of the DJ Booth (x = 45.2, clear of stage stairs at x = 49.8)
  for (const sz of [165.2, 184.8]) {
    wb.placeBoxOn(45.2, CLUB_FLOOR_Y, sz, 2.4, 4.4, 2.8, mats.blackMetal, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'club-subwoofer-stack',
    });
    for (let sy = 1.0; sy <= 3.8; sy += 1.35) {
      wb.placeBoxOn(46.44, CLUB_FLOOR_Y + sy, sz, 0.08, 0.9, 1.9, mats.concrete, {
        collidePlayer: false,
        cameraBlock: false,
      });
    }
    wb.placeBoxOn(46.46, CLUB_FLOOR_Y + 4.3, sz, 0.08, 0.08, 2.7, mats.neonCyan, {
      collidePlayer: false,
      cameraBlock: false,
    });
  }

  // 3. Main Bar & Lounge (South Ground Floor under South Mezzanine, z = 192..203)
  wb.placeBoxOn(69.5, CLUB_FLOOR_Y, 197.6, 17.0, 1.12, 1.05, mats.darkWood, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-main-bar',
  });
  // L-return wing on East side of bar
  wb.placeBoxOn(77.6, CLUB_FLOOR_Y, 195.2, 1.05, 1.12, 4.2, mats.darkWood, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-main-bar-wing',
  });
  // Indirect under-bar cyan & warm amber LED strips
  wb.placeBoxOn(69.5, CLUB_FLOOR_Y + 0.06, 197.04, 16.8, 0.08, 0.06, mats.neonAmber, {
    collidePlayer: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(69.5, CLUB_FLOOR_Y + 1.04, 197.02, 17.0, 0.06, 0.06, mats.neonCyan, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Backlit liquor bottle shelf wall behind the bar (z = 202.8)
  const shelfMat = new THREE.MeshStandardMaterial({
    map: getBottleShelfTexture(),
    emissive: 0xffffff,
    emissiveMap: getBottleShelfTexture(),
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  const shelfMesh = new THREE.Mesh(new THREE.BoxGeometry(15.6, 2.8, 0.35), shelfMat);
  shelfMesh.position.set(69.5, CLUB_FLOOR_Y + 2.1, 202.7);
  wb.group.add(shelfMesh);
  // Barstools along the front of the Main Bar
  for (let bx = 62.5; bx <= 76.0; bx += 1.85) {
    wb.placeBoxOn(bx, CLUB_FLOOR_Y, 196.1, 0.14, 0.74, 0.14, mats.blackMetal, {
      collidePlayer: false,
      cameraBlock: false,
    });
    wb.placeBoxOn(bx, CLUB_FLOOR_Y + 0.74, 196.1, 0.44, 0.1, 0.44, mats.leatherVip, {
      collidePlayer: false,
      cameraBlock: false,
    });
  }

  // Side Leather Lounge Booths & Low Illuminated Tables (Ground Floor North Alcove)
  for (const lx of [60.0, 66.5, 72.5]) {
    wb.placeBoxOn(lx, CLUB_FLOOR_Y, 148.4, 3.8, 0.92, 1.1, mats.leatherDark, {
      collidePlayer: true,
      cameraBlock: false,
      tag: 'club-lounge-sofa',
    });
    wb.placeBoxOn(lx, CLUB_FLOOR_Y, 150.1, 2.2, 0.56, 0.95, mats.blackMetal, {
      collidePlayer: true,
      cameraBlock: false,
      tag: 'club-lounge-table',
    });
    // Warm amber table lamp
    wb.placeBoxOn(lx, CLUB_FLOOR_Y + 0.56, 150.1, 0.22, 0.28, 0.22, mats.neonAmber, {
      collidePlayer: false,
      cameraBlock: false,
    });
  }

  // 4. Restrooms (Ground Floor NE: x = 76..91.3, z = 146.7..162)
  wb.addInteriorSlab(83.6, CLUB_FLOOR_Y + 0.02, 154.3, 15.0, 0.04, 15.0, mats.restroomTile, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Partition wall West of Restrooms (x = 76, leaves 3.0m doorway at z ∈ [157.5, 160.5])
  wb.placeBoxOn(RESTROOM_MIN_X, CLUB_FLOOR_Y, 152.1, 0.34, vestH, 10.8, mats.acousticWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-restroom-w',
  });
  // Partition wall South of Restrooms (z = 162)
  wb.placeBoxOn(83.65, CLUB_FLOOR_Y, RESTROOM_MAX_Z, 15.3, vestH, 0.34, mats.acousticWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-restroom-s',
  });
  // 3 Restroom Stalls along North wall
  for (let i = 0; i < 4; i++) {
    wb.placeBoxOn(78.2 + i * 2.6, CLUB_FLOOR_Y, 149.2, 0.14, 2.2, 3.8, mats.blackMetal, {
      collidePlayer: true,
      cameraBlock: false,
      tag: 'club-restroom-stall',
    });
  }
  // Vanity Counter + 3 Sinks + Chrome Mirrors along East wall
  wb.placeBoxOn(90.2, CLUB_FLOOR_Y, 155.5, 1.0, 0.9, 6.8, mats.concrete, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-restroom-vanity',
  });
  wb.placeBoxOn(91.05, CLUB_FLOOR_Y + 1.15, 155.5, 0.06, 1.35, 6.2, mats.glassTinted, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Cool flickering fluorescent ceiling light bars in Restrooms
  wb.placeBoxOn(83.5, CLUB_MEZZ_Y - CLUB_MEZZ_SLAB_T - 0.14, 154.5, 0.24, 0.1, 6.5, mats.restroomTubeMat, {
    collidePlayer: false,
    cameraBlock: false,
  });
}

function buildMezzanineVipAndOffice(
  wb: ClubBuilder,
  mats: ClubMaterials
): { vipBarrierCollider: AABB; vipRopeGroup: THREE.Group; safeDoorPivot: THREE.Group } {
  // 1. U-Shaped Wrap-Around Mezzanine Slabs (top = CLUB_MEZZ_Y = 4.64, thickness = 0.24)
  // North Mezzanine Main Deck (x = 66..91.3, z = 146.7..158) — flush with top of North Staircase at x = 66.0!
  const northStairBotX = 57.2;
  const northStairTopX = 66.0;
  wb.addInteriorSlab(
    (northStairTopX + CLUB_IN_MAX_X) * 0.5,
    CLUB_MEZZ_Y,
    (CLUB_IN_MIN_Z + MEZZ_NORTH_MAX_Z) * 0.5,
    CLUB_IN_MAX_X - northStairTopX,
    CLUB_MEZZ_SLAB_T,
    MEZZ_NORTH_MAX_Z - CLUB_IN_MIN_Z,
    mats.mezzFloor,
    { collidePlayer: true, cameraBlock: true, tag: 'club-mezz-north' }
  );
  // South Mezzanine Deck (x = 59..91.3, z = 192..203.3)
  wb.addInteriorSlab(
    (MEZZ_STAIR_TOP_X + CLUB_IN_MAX_X) * 0.5,
    CLUB_MEZZ_Y,
    (MEZZ_SOUTH_MIN_Z + CLUB_IN_MAX_Z) * 0.5,
    CLUB_IN_MAX_X - MEZZ_STAIR_TOP_X,
    CLUB_MEZZ_SLAB_T,
    CLUB_IN_MAX_Z - MEZZ_SOUTH_MIN_Z,
    mats.mezzFloor,
    { collidePlayer: true, cameraBlock: true, tag: 'club-mezz-south' }
  );
  // East Mezzanine / VIP Deck (x = 77..91.3, z = 158..192) — full panoramic view of Main Floor & DJ!
  wb.addInteriorSlab(
    (MEZZ_EAST_MIN_X + CLUB_IN_MAX_X) * 0.5,
    CLUB_MEZZ_Y,
    CLUB_CENTER_Z,
    CLUB_IN_MAX_X - MEZZ_EAST_MIN_X,
    CLUB_MEZZ_SLAB_T,
    MEZZ_SOUTH_MIN_Z - MEZZ_NORTH_MAX_Z,
    mats.mezzFloor,
    { collidePlayer: true, cameraBlock: true, tag: 'club-mezz-east-vip' }
  );

  // 2. Two Unobstructed Single-Slope LED-Lit Staircases (1x North/Right + 1x South/Left)
  const mezzStairDepth = MEZZ_STAIR_TOP_X - MEZZ_STAIR_BOT_X; // 8.8m
  const mezzStairCenterX = (MEZZ_STAIR_BOT_X + MEZZ_STAIR_TOP_X) * 0.5; // 54.6m
  wb.addStairs({
    x: (northStairBotX + northStairTopX) * 0.5,
    z: 154.0,
    climbDir: '+X',
    fromY: CLUB_FLOOR_Y,
    toY: CLUB_MEZZ_Y,
    width: 3.6,
    totalDepth: northStairTopX - northStairBotX,
    stepMat: mats.blackMetal,
    lipMat: mats.neonCyan,
    tag: 'club-stairs-north',
  });
  wb.addStairs({
    x: mezzStairCenterX,
    z: 196.0,
    climbDir: '+X',
    fromY: CLUB_FLOOR_Y,
    toY: CLUB_MEZZ_Y,
    width: 3.6,
    totalDepth: mezzStairDepth,
    stepMat: mats.blackMetal,
    lipMat: mats.neonMagenta,
    tag: 'club-stairs-south',
  });

  // 3. Continuous Inner Mezzanine Balustrade (height 1.08m: dark steel posts + tinted glass + cyan LED rail)
  const addBalustrade = (x0: number, z0: number, x1: number, z1: number, tag: string): void => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const isX = Math.abs(dx) >= Math.abs(dz);
    const len = Math.max(Math.abs(dx), Math.abs(dz));
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const railH = 1.08;
    const w = isX ? len : 0.16;
    const d = isX ? 0.16 : len;

    // Solid player-blocking invisible/glass balustrade collider (never fall off the mezzanine!)
    wb.addCollider({
      minX: cx - w * 0.5 - 0.08,
      maxX: cx + w * 0.5 + 0.08,
      minY: CLUB_MEZZ_Y,
      maxY: CLUB_MEZZ_Y + railH + 0.12,
      minZ: cz - d * 0.5 - 0.08,
      maxZ: cz + d * 0.5 + 0.08,
      tag,
    });
    // Tinted glass panel
    wb.placeBoxOn(cx, CLUB_MEZZ_Y + 0.08, cz, isX ? len : 0.06, railH - 0.16, isX ? 0.06 : len, mats.glassTinted, {
      collidePlayer: false,
      cameraBlock: false,
    });
    // Top metal handrail + thin cyan LED edge
    wb.placeBoxOn(cx, CLUB_MEZZ_Y + railH - 0.06, cz, w, 0.07, d, mats.blackMetal, {
      collidePlayer: false,
      cameraBlock: false,
    });
    wb.placeBoxOn(cx, CLUB_MEZZ_Y + railH + 0.01, cz, isX ? len : 0.05, 0.04, isX ? 0.05 : len, mats.neonCyan, {
      collidePlayer: false,
      cameraBlock: false,
    });
  };

  // North inner edge (x = 66..77), East inner edge (x = 77.1), South inner edge (x = 59..77)
  addBalustrade(northStairTopX, MEZZ_NORTH_MAX_Z - 0.1, MEZZ_EAST_MIN_X, MEZZ_NORTH_MAX_Z - 0.1, 'club-rail-n');
  addBalustrade(MEZZ_EAST_MIN_X + 0.1, MEZZ_NORTH_MAX_Z, MEZZ_EAST_MIN_X + 0.1, MEZZ_SOUTH_MIN_Z, 'club-rail-e');
  addBalustrade(MEZZ_STAIR_TOP_X, MEZZ_SOUTH_MIN_Z + 0.1, MEZZ_EAST_MIN_X, MEZZ_SOUTH_MIN_Z + 0.1, 'club-rail-s');
  // Guardrails along Office catwalk bridge (north of North Stairwell) & South stair landing
  addBalustrade(OFFICE_MAX_X, 151.9, northStairTopX, 151.9, 'club-rail-bridge-n');
  addBalustrade(northStairTopX, 155.9, northStairTopX, MEZZ_NORTH_MAX_Z, 'club-rail-stair-n');
  addBalustrade(MEZZ_STAIR_TOP_X, MEZZ_SOUTH_MIN_Z, MEZZ_STAIR_TOP_X, 194.0, 'club-rail-stair-s');

  // 4. VIP Lounge (East Mezzanine, x = 77..91.3, z = 160..190)
  // South VIP frosted glass divider wall (closed so access is via North VIP checkpoint or Backstage)
  wb.placeBoxOn(84.2, CLUB_MEZZ_Y, VIP_MAX_Z, 14.0, 2.6, 0.24, mats.glassTinted, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-vip-divider-s',
  });
  // North VIP divider walls flanking the 4.2m velvet-rope entrance (x ∈ [80.5, 84.7])
  wb.placeBoxOn(78.8, CLUB_MEZZ_Y, VIP_MIN_Z, 3.4, 2.6, 0.24, mats.glassTinted, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-vip-divider-nw',
  });
  wb.placeBoxOn(88.0, CLUB_MEZZ_Y, VIP_MIN_Z, 6.6, 2.6, 0.24, mats.glassTinted, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-vip-divider-ne',
  });
  // Glowing VIP neon sign above VIP entrance
  const vipSignTex = getVipSignTexture();
  const vipSignMat = new THREE.MeshStandardMaterial({
    map: vipSignTex,
    emissive: 0xffffff,
    emissiveMap: vipSignTex,
    emissiveIntensity: 1.45,
    roughness: 0.3,
  });
  const vipSign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 0.16), vipSignMat);
  vipSign.position.set(82.6, CLUB_MEZZ_Y + 3.1, VIP_MIN_Z);
  wb.group.add(vipSign);

  // Toggleable VIP velvet rope barrier & collider (opens when bribed or sneaked via Backstage)
  const vipRopeGroup = new THREE.Group();
  for (const rx of [80.7, 84.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.0, 8), mats.gold);
    post.position.set(rx, CLUB_MEZZ_Y + 0.5, VIP_MIN_Z);
    vipRopeGroup.add(post);
  }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.8, 8), mats.velvetRed);
  rope.rotation.z = Math.PI * 0.5;
  rope.position.set(82.6, CLUB_MEZZ_Y + 0.78, VIP_MIN_Z);
  vipRopeGroup.add(rope);
  wb.group.add(vipRopeGroup);

  const vipBarrierCollider: AABB = {
    minX: 80.5,
    maxX: 84.7,
    minY: CLUB_MEZZ_Y,
    maxY: CLUB_MEZZ_Y + 2.4,
    minZ: VIP_MIN_Z - 0.25,
    maxZ: VIP_MIN_Z + 0.25,
    tag: 'club-vip-barrier',
  };
  wb.addCollider(vipBarrierCollider);

  // VIP Plush Sofas, Bottle-Service Tables, Champagne Buckets & Warm Amber Accent Strips
  for (const vz of [166.5, 175.0, 183.5]) {
    // Plush velvet sofa along East wall facing the Dancefloor & DJ
    wb.placeBoxOn(88.8, CLUB_MEZZ_Y, vz, 1.6, 0.96, 5.2, mats.leatherVip, {
      collidePlayer: true,
      cameraBlock: false,
      tag: 'club-vip-sofa',
    });
    // Low VIP bottle-service table
    wb.placeBoxOn(85.8, CLUB_MEZZ_Y, vz, 1.3, 0.56, 3.0, mats.blackMetal, {
      collidePlayer: true,
      cameraBlock: false,
      tag: 'club-vip-table',
    });
    // Gold champagne ice bucket + amber table glow
    wb.placeBoxOn(85.8, CLUB_MEZZ_Y + 0.56, vz - 0.5, 0.32, 0.34, 0.32, mats.gold, {
      collidePlayer: false,
      cameraBlock: false,
    });
    wb.placeBoxOn(85.8, CLUB_MEZZ_Y + 0.56, vz + 0.5, 0.2, 0.26, 0.2, mats.neonAmber, {
      collidePlayer: false,
      cameraBlock: false,
    });
  }
  wb.placeBoxOn(VIP_MAX_X - 0.14, CLUB_MEZZ_Y + 2.6, CLUB_CENTER_Z, 0.1, 0.1, 26.0, mats.neonAmber, {
    collidePlayer: false,
    cameraBlock: false,
  });

  // 5. Backstage & Manager's Office (NW Corner: x = 40.7..56.5, z = 146.7..158, floor = CLUB_MEZZ_Y)
  // Office floor slab (leaves opening at x ∈ [41.0, 48.8], z ∈ [153.5, 157.5] for Backstage Steel Stairs!)
  wb.addInteriorSlab(
    (OFFICE_MIN_X + OFFICE_MAX_X) * 0.5,
    CLUB_MEZZ_Y,
    150.1,
    OFFICE_MAX_X - OFFICE_MIN_X,
    CLUB_MEZZ_SLAB_T,
    6.8,
    mats.officeWall,
    { collidePlayer: true, cameraBlock: true, tag: 'club-office-floor-n' }
  );
  wb.addInteriorSlab(53.0, CLUB_MEZZ_Y, 155.7, 7.0, CLUB_MEZZ_SLAB_T, 4.6, mats.officeWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-office-floor-se',
  });
  // Connecting catwalk bridge from Manager's Office (x = 56.5) to North Mezzanine (x = 66.0), north of stair well
  wb.addInteriorSlab(
    (OFFICE_MAX_X + northStairTopX) * 0.5,
    CLUB_MEZZ_Y,
    149.35,
    northStairTopX - OFFICE_MAX_X + 0.2,
    CLUB_MEZZ_SLAB_T,
    5.2,
    mats.mezzFloor,
    { collidePlayer: true, cameraBlock: true, tag: 'club-office-bridge' }
  );
  // Backstage industrial steel staircase climbing +X from x = 41.2 flush to Manager's Office at x = 49.5
  wb.addStairs({
    x: (41.2 + 49.5) * 0.5,
    z: 155.5,
    climbDir: '+X',
    fromY: CLUB_FLOOR_Y,
    toY: CLUB_MEZZ_Y,
    width: 2.6,
    totalDepth: 49.5 - 41.2,
    stepMat: mats.concrete,
    lipMat: mats.neonAmber,
    tag: 'club-backstage-stairs',
  });
  // Office South wall overlooking DJ / Main Floor (solid privacy wall)
  const offH = CLUB_CEIL_Y - CLUB_MEZZ_Y;
  wb.placeBoxOn((OFFICE_MIN_X + OFFICE_MAX_X) * 0.5, CLUB_MEZZ_Y, OFFICE_MAX_Z, OFFICE_MAX_X - OFFICE_MIN_X, offH, 0.3, mats.officeWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-office-wall-s',
  });
  // Office East partition wall (x = 56.5) with discreet doorway to North Mezzanine (z ∈ [148.0, 150.6])
  wb.placeBoxOn(OFFICE_MAX_X, CLUB_MEZZ_Y, 154.3, 0.3, offH, 7.4, mats.officeWall, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-office-wall-e',
  });
  // Ground-floor backstage enclosure separating Backstage Stairwell (x = 40.7..50.2) cleanly from Main Floor
  wb.placeBoxOn(45.45, CLUB_FLOOR_Y, 158.0, 9.5, CLUB_MEZZ_Y - CLUB_FLOOR_Y, 0.32, mats.concrete, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-backstage-wall-s',
  });
  wb.placeBoxOn(50.2, CLUB_FLOOR_Y, 152.35, 0.32, CLUB_MEZZ_Y - CLUB_FLOOR_Y, 11.3, mats.concrete, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'club-backstage-wall-e',
  });

  // Manager's Desk, Computer, Supply Crates & Interactive Wall Safe
  wb.placeBoxOn(46.5, CLUB_MEZZ_Y, 149.2, 2.8, 0.82, 1.2, mats.darkWood, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-office-desk',
  });
  wb.placeBoxOn(46.5, CLUB_MEZZ_Y + 0.82, 149.0, 0.58, 0.44, 0.44, mats.concrete, {
    collidePlayer: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(46.5, CLUB_MEZZ_Y + 0.9, 149.23, 0.46, 0.3, 0.04, mats.neonCyan, {
    collidePlayer: false,
    cameraBlock: false,
  });
  // Supply crates in office corner
  const crateMat = getSolidMaterial(0x524438, 0.85, 0.05);
  wb.placeBoxOn(53.8, CLUB_MEZZ_Y, 156.2, 1.1, 0.9, 1.1, crateMat, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-office-crate',
  });
  wb.placeBoxOn(55.0, CLUB_MEZZ_Y, 156.4, 0.9, 0.7, 0.9, crateMat, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-office-crate',
  });

  // Heavy Interactive Wall Safe on West Office Wall (x = 41.2, z = 151.0)
  const safeBodyMat = getSolidMaterial(0x1f242c, 0.42, 0.82);
  wb.placeBoxOn(41.35, CLUB_MEZZ_Y + 0.8, 151.0, 0.95, 1.25, 1.05, safeBodyMat, {
    collidePlayer: true,
    cameraBlock: false,
    tag: 'club-office-safe',
  });
  const safeDoorPivot = new THREE.Group();
  safeDoorPivot.position.set(41.84, CLUB_MEZZ_Y + 1.42, 150.52);
  const safeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.92), mats.blackMetal);
  safeDoor.position.set(0, 0, 0.46);
  const safeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), mats.gold);
  safeDial.rotation.z = Math.PI * 0.5;
  safeDial.position.set(0.06, 0, 0.62);
  safeDoorPivot.add(safeDoor, safeDial);
  wb.group.add(safeDoorPivot);

  return { vipBarrierCollider, vipRopeGroup, safeDoorPivot };
}

export function buildNightclubArchitecture(
  ctx: NightclubArchitectureContext
): NightclubArchitectureHandle {
  const mats = createClubMaterials();

  const extWb = new WorldBuilder(ctx, 'Nightclub:Exterior');
  const { backDoorCollider, backDoorMesh, entranceBarrierCollider, entranceRopeGroup } =
    buildExteriorShellAndAlley(wrapBuilder(extWb), mats);
  extWb.flush();

  const intWb = new WorldBuilder(ctx, 'Nightclub:Interior');
  const intBuilder = wrapBuilder(intWb);
  buildGroundFloorInterior(intBuilder, mats);
  const { vipBarrierCollider, vipRopeGroup, safeDoorPivot } = buildMezzanineVipAndOffice(intBuilder, mats);
  intWb.flush();

  // Dark doorway shadow baffles shown only when `interiorGroup` is distance-culled (> 48m)
  const culledPortalGroup = new THREE.Group();
  culledPortalGroup.name = 'Nightclub:CulledDoorwayBaffles';
  culledPortalGroup.visible = false;
  markAuditSkip(culledPortalGroup);
  const baffleMat = getSolidMaterial(0x07060e, 0.96, 0.0);
  const eastBaffle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.7, 5.2), baffleMat);
  eastBaffle.position.set(CLUB_MAX_X - CLUB_WALL_T - 0.18, CLUB_SIDEWALK_Y + 1.85, CLUB_CENTER_Z);
  const northBaffle = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.16), baffleMat);
  northBaffle.position.set(BACK_DOOR_X, CLUB_SIDEWALK_Y + 1.4, CLUB_MIN_Z + CLUB_WALL_T + 0.18);
  culledPortalGroup.add(eastBaffle, northBaffle);
  extWb.group.add(culledPortalGroup);

  let backDoorIsOpen = false;

  // Register indoor 3rd-person camera framing & German HUD zone volumes
  ctx.cameraZones.push(...createClubCameraZones());
  ctx.zoneVolumes.push(createClubZoneVolume());

  const vipColliderOrigMinY = vipBarrierCollider.minY;
  const vipColliderOrigMaxY = vipBarrierCollider.maxY;
  const entranceOrigMinY = entranceBarrierCollider.minY;
  const entranceOrigMaxY = entranceBarrierCollider.maxY;
  const backDoorOrigMinY = backDoorCollider.minY;
  const backDoorOrigMaxY = backDoorCollider.maxY;

  return {
    exteriorGroup: extWb.group,
    interiorGroup: intWb.group,
    culledPortalGroup,
    vipBarrierCollider,
    vipRopeGroup,
    entranceBarrierCollider,
    entranceRopeGroup,
    backDoorCollider,
    backDoorMesh,
    safeDoorPivot,
    alleyLampMat: mats.alleyLampMat,
    restroomTubeMat: mats.restroomTubeMat,
    marqueeMat: mats.marqueeMat,
    isBackDoorOpen(): boolean {
      return backDoorIsOpen;
    },
    setMainEntranceOpen(open: boolean): void {
      entranceRopeGroup.visible = !open;
      entranceBarrierCollider.minY = open ? -100 : entranceOrigMinY;
      entranceBarrierCollider.maxY = open ? -99 : entranceOrigMaxY;
    },
    setVipUnlocked(unlocked: boolean): void {
      vipRopeGroup.visible = !unlocked;
      vipBarrierCollider.minY = unlocked ? -100 : vipColliderOrigMinY;
      vipBarrierCollider.maxY = unlocked ? -99 : vipColliderOrigMaxY;
    },
    setBackDoorOpen(open: boolean): void {
      backDoorIsOpen = open;
      backDoorMesh.rotation.y = open ? -1.35 : 0;
      backDoorMesh.position.set(
        open ? BACK_DOOR_X - 1.05 : BACK_DOOR_X,
        CLUB_SIDEWALK_Y + 1.35,
        open ? BACK_DOOR_Z + 1.15 : BACK_DOOR_Z + 0.2
      );
      backDoorCollider.minY = open ? -100 : backDoorOrigMinY;
      backDoorCollider.maxY = open ? -99 : backDoorOrigMaxY;
    },
  };
}
