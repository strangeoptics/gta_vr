import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { SIDEWALK_HEIGHT, createSeededRandom } from '../CityLayout';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import { buildGeorgianFoliage } from './GeorgianFoliage';
import { buildGeorgianLobby } from './GeorgianLobby';
import type { GeorgianPianoHandle } from './GeorgianPiano';
import { buildGeorgianSecondFloor } from './GeorgianSecondFloor';
import {
  getGeorgianAwningRoofStripeTexture,
  getGeorgianAwningStripeTexture,
  getGeorgianCreamStoneTexture,
  getGeorgianFiligreeGrilleTexture,
  getGeorgianFlagTexture,
  getGeorgianGoldCrestTexture,
  getGeorgianLowerStuccoTexture,
  getGeorgianSignTexture,
  getGeorgianTurquoiseStuccoTexture,
  getGeorgianWindowTextures,
} from './GeorgianTextures';

export interface GeorgianHotelContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables?: WorldInteractable[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
}

export interface GeorgianHotelOptions {
  /** World center X of the hotel volume */
  x: number;
  /** World center Z of the hotel volume */
  z: number;
  /** Base ground Y (defaults to SIDEWALK_HEIGHT) */
  baseY?: number;
  /** Building depth along X (front-to-back) */
  depthX?: number;
  /** Building width along Z (Ocean Drive frontage) */
  widthZ?: number;
}

export interface GeorgianHotelHandle {
  readonly piano: GeorgianPianoHandle;
  readonly lobbyInteriorGroup: THREE.Group;
  readonly floor2InteriorGroup: THREE.Group;
  update(elapsed: number, dt?: number, playerPos?: THREE.Vector3): void;
}

interface FlagAnimator {
  update(elapsed: number): void;
}

/**
 * Adds a curved semi-circular Art Deco Juliet balcony protruding in +X
 * with dark bronze soffit, curved gold handrail ring, and vertical balusters.
 */
function addJulietBalcony(
  kit: WorldBuilder,
  wallX: number,
  sillY: number,
  z: number,
  radius: number,
  goldMat: THREE.Material,
  darkBronzeMat: THREE.Material
): void {
  // Semi-circular floor slab & dark underside corbelled soffit
  const slabGeo = new THREE.CylinderGeometry(radius, radius * 0.92, 0.14, 16, 1, false, 0, Math.PI);
  kit.addStaticGeometry(slabGeo, darkBronzeMat, wallX, sillY - 0.08, z, {
    castShadow: true,
    receiveShadow: true,
    tag: 'georgian-juliet-slab',
  });

  // Curved top & bottom gold handrail arcs
  const railH = 0.88;
  for (const ry of [sillY + 0.06, sillY + railH]) {
    const ringGeo = new THREE.TorusGeometry(radius - 0.04, 0.032, 6, 18, Math.PI);
    ringGeo.rotateX(Math.PI * 0.5);
    ringGeo.rotateZ(-Math.PI * 0.5);
    kit.addStaticGeometry(ringGeo, goldMat, wallX, ry, z, {
      castShadow: false,
      tag: 'georgian-juliet-rail',
    });
  }

  // Delicate vertical gold balusters along the semi-circle
  const balusterCount = 11;
  for (let i = 0; i <= balusterCount; i++) {
    const ang = -Math.PI * 0.5 + (i / balusterCount) * Math.PI;
    const bx = wallX + Math.cos(ang) * (radius - 0.05);
    const bz = z + Math.sin(ang) * (radius - 0.05);
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.018, 0.018, railH - 0.04, 6),
      goldMat,
      bx,
      sillY + railH * 0.5,
      bz,
      { castShadow: false, tag: 'georgian-juliet-baluster' }
    );
  }
}

/**
 * Builds the iconic black-and-white vertical striped canvas awning of The Georgian Hotel:
 * - Left & right sloped striped canopies with closed side gussets and valance
 * - Central arched barrel-vault striped entrance canopy over the marble stairs
 */
function addGeorgianStripedAwning(
  kit: WorldBuilder,
  frontX: number,
  cz: number,
  baseY: number,
  widthZ: number
): void {
  const shared = getSharedMaterials();
  const wingRoofMat = new THREE.MeshStandardMaterial({
    map: getGeorgianAwningRoofStripeTexture(11),
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const wingValanceMat = new THREE.MeshStandardMaterial({
    map: getGeorgianAwningStripeTexture(11, 1),
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const archAwningMat = new THREE.MeshStandardMaterial({
    map: getGeorgianAwningStripeTexture(5, 1),
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const endCapMat = getSolidMaterial(0x181c26, 0.86, 0.02);

  const archHalfW = 2.25;
  const wingLenZ = widthZ * 0.5 + 0.8 - archHalfW;
  const wallAttachY = baseY + 5.15;
  const projX = 3.75;
  const slopeAngle = 0.36;
  const slopeDrop = Math.sin(slopeAngle) * projX; // ~1.32 m
  const frontLipY = wallAttachY - slopeDrop;

  // Left (+Z) and right (-Z) sloped striped canopies
  for (const side of [-1, 1]) {
    const wz = cz + side * (archHalfW + wingLenZ * 0.5);
    // Main sloped striped roof canvas (stripes run cleanly down the slope from facade to street)
    kit.addStaticGeometry(
      new THREE.BoxGeometry(projX, 0.1, wingLenZ),
      wingRoofMat,
      frontX + projX * 0.48,
      wallAttachY - slopeDrop * 0.5,
      wz,
      { rotZ: -slopeAngle, castShadow: true, receiveShadow: true, tag: 'georgian-awning-slope' }
    );
    // Crisp vertical front valance flap hanging cleanly below the front lip (zero overlap)
    kit.addBox(0.08, 0.42, wingLenZ, frontX + projX - 0.12, frontLipY - 0.28, wz, wingValanceMat, {
      castShadow: false,
      tag: 'georgian-awning-valance',
    });
    // Underside dark steel support struts
    for (const sOff of [0.22, 0.55, 0.85]) {
      const sz = cz + side * (archHalfW + wingLenZ * sOff);
      kit.addStaticGeometry(
        new THREE.BoxGeometry(projX - 0.4, 0.06, 0.06),
        shared.darkMetal,
        frontX + projX * 0.45,
        frontLipY - 0.08,
        sz,
        { rotZ: 0.12, castShadow: false, tag: 'georgian-awning-strut' }
      );
    }
  }

  // Sculpted Central Barrel-Vault Arched Striped Canopy arching UPWARD (+Y) over the marble entrance stairs!
  // CylinderGeometry(theta 0..PI) bulges toward +X; rotateZ(+PI/2) aligns axis along X and arch UPWARD (+Y)!
  const archR = archHalfW;
  const archDepthX = projX + 0.18;
  const archSpringY = frontLipY - 0.46;
  const archGeo = new THREE.CylinderGeometry(archR, archR, archDepthX, 24, 1, true, 0, Math.PI);
  archGeo.rotateZ(Math.PI * 0.5);
  kit.addStaticGeometry(archGeo, archAwningMat, frontX + archDepthX * 0.5, archSpringY, cz, {
    castShadow: true,
    receiveShadow: true,
    tag: 'georgian-awning-arch',
  });

  // Crisp dark-metal front arch rim trimming the entrance barrel vault
  const archRimGeo = new THREE.TorusGeometry(archR, 0.055, 8, 24, Math.PI);
  archRimGeo.rotateY(Math.PI * 0.5);
  kit.addStaticGeometry(archRimGeo, endCapMat, frontX + archDepthX, archSpringY, cz, {
    castShadow: false,
    tag: 'georgian-awning-arch-rim',
  });
}

/**
 * Builds the tall rooftop flagpole and animated waving American flag above
 * the golden Art Deco crown (zero per-frame allocations).
 */
function buildRooftopFlagpole(
  parent: THREE.Object3D,
  x: number,
  crownTopY: number,
  z: number
): FlagAnimator {
  const poleH = 8.4;
  const poleMat = getSolidMaterial(0xd8dce2, 0.34, 0.78);
  const goldBallMat = getSolidMaterial(0xf2be24, 0.28, 0.72);

  const poleGroup = new THREE.Group();
  poleGroup.name = 'GeorgianHotelFlagpole';
  poleGroup.position.set(x, crownTopY, z);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, poleH, 8), poleMat);
  pole.position.y = poleH * 0.5;
  pole.castShadow = true;
  poleGroup.add(pole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), goldBallMat);
  finial.position.y = poleH + 0.08;
  poleGroup.add(finial);

  const flagW = 3.2;
  const flagH = 1.85;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 12, 4);
  flagGeo.translate(flagW * 0.5, 0, 0);

  const flagMat = new THREE.MeshStandardMaterial({
    map: getGeorgianFlagTexture(),
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.04, poleH - flagH * 0.5 - 0.15, 0);
  // Fly slightly seaward & southward with coastal breeze
  flagMesh.rotation.y = 0.55;
  flagMesh.castShadow = true;
  poleGroup.add(flagMesh);

  parent.add(poleGroup);

  const posAttr = flagGeo.attributes.position as THREE.BufferAttribute;
  const baseX = new Float32Array(posAttr.count);
  const baseY = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    baseX[i] = posAttr.getX(i);
    baseY[i] = posAttr.getY(i);
  }

  return {
    update(elapsed: number): void {
      for (let i = 0; i < posAttr.count; i++) {
        const u = baseX[i] / flagW; // 0 at pole, 1 at trailing edge
        const wave =
          Math.sin(u * 6.2 - elapsed * 3.8 + baseY[i] * 0.6) * 0.16 * u +
          Math.sin(u * 11.0 - elapsed * 5.6) * 0.045 * u * u;
        posAttr.setZ(i, wave);
      }
      posAttr.needsUpdate = true;
      flagGeo.computeVertexNormals();
    },
  };
}

/**
 * Generates the iconic 8-story Santa Monica Art Deco landmark "The Georgian Hotel"
 * facing +X (Ocean Drive) with turquoise stucco, golden-yellow sculpted crown,
 * continuous cream center filigree spine, curved Juliet balconies, fluted penthouse
 * pilasters, black-and-white striped arched awning, turquoise planters, hero palms,
 * and a walkable Art Deco veranda & lobby.
 */
export function buildGeorgianHotel(
  ctx: GeorgianHotelContext,
  opts: GeorgianHotelOptions
): GeorgianHotelHandle {
  const baseY = opts.baseY ?? SIDEWALK_HEIGHT;
  const depthX = opts.depthX ?? 34.0;
  const widthZ = opts.widthZ ?? 30.0;
  const cx = opts.x;
  const cz = opts.z;
  const frontX = cx + depthX * 0.5;
  const backX = cx - depthX * 0.5;

  const kit = new WorldBuilder(ctx, 'TheGeorgianHotel');
  const lobbyIntKit = new WorldBuilder(ctx, 'TheGeorgianHotel:LobbyInterior', kit.group);
  // Direct child of scene (like Club Eclipse interior) so enclosed 2. Stock corridor can occlude the entire city!
  const floor2IntKit = new WorldBuilder(ctx, 'TheGeorgianHotel:Floor2Interior', ctx.scene);
  const shared = getSharedMaterials();
  const rand = createSeededRandom(193386);

  // Materials
  const turquoiseMat = createWallMaterial({
    map: getGeorgianTurquoiseStuccoTexture(),
    roughness: 0.74,
    metalness: 0.04,
  });
  const lowerAquaMat = createWallMaterial({
    map: getGeorgianLowerStuccoTexture(),
    roughness: 0.76,
    metalness: 0.03,
  });
  const creamMat = createWallMaterial({
    map: getGeorgianCreamStoneTexture(),
    roughness: 0.7,
    metalness: 0.03,
  });
  const flutedTealMat = getSolidMaterial(0x479eae, 0.66, 0.06);
  const goldStuccoMat = getSolidMaterial(0xefb316, 0.56, 0.12);
  const goldCrestMat = createWallMaterial({
    map: getGeorgianGoldCrestTexture(),
    roughness: 0.52,
    metalness: 0.16,
  });
  const antiqueGoldMat = getSolidMaterial(0xd4a134, 0.36, 0.64);
  const darkBronzeMat = getSolidMaterial(0x2d241e, 0.58, 0.42);
  const filigreeMat = createWallMaterial({
    map: getGeorgianFiligreeGrilleTexture(),
    roughness: 0.52,
    metalness: 0.35,
  });
  const signMat = createWallMaterial({
    map: getGeorgianSignTexture(),
    roughness: 0.52,
    metalness: 0.24,
  });

  const litWinTex = getGeorgianWindowTextures(true);
  const dimWinTex = getGeorgianWindowTextures(false);
  const litWindowMat = createWallMaterial({
    map: litWinTex.map,
    emissive: 0xffffff,
    emissiveMap: litWinTex.emissiveMap,
    emissiveIntensity: 0.34, // Strictly <= 0.35 bloom guardrail
    roughness: 0.24,
    metalness: 0.22,
  });
  const dimWindowMat = createWallMaterial({
    map: dimWinTex.map,
    emissive: 0xffffff,
    emissiveMap: dimWinTex.emissiveMap,
    emissiveIntensity: 0.14,
    roughness: 0.22,
    metalness: 0.34,
  });

  // Vertical floor schedule (1 unit = 1 meter, 8 stories total!)
  const verandaY = baseY + 0.9;
  const lobbyCeilY = baseY + 5.5;
  const towerStartY = lobbyCeilY + 0.14; // >= 0.08m clean gap above lobby interior slab
  const floor2H = 3.55;                  // Floor 2 light-aqua lower tier + "the GEORGIAN" frieze
  const floor2TopY = towerStartY + floor2H;
  const upperFloorH = 3.35;              // Floors 3, 4, 5, 6, 7 (5 stories)
  const penthouseFloorH = 4.15;          // Floor 8 taller fluted penthouse tier
  const floor8BaseY = floor2TopY + upperFloorH * 5;
  const mainRoofY = floor8BaseY + penthouseFloorH; // ~30.1m above sidewalk!

  // Walkable 2nd Floor ("2. Stock") carved cleanly between floor2TopY and floor2ShellMaxY (3.9m clear ceiling!)
  const floor2ShellMinY = floor2TopY;
  const floor2WalkY = floor2ShellMinY + 0.16;
  const floor2CeilY = floor2WalkY + 3.92;
  const floor2ShellMaxY = floor2CeilY + 0.14; // >= 0.14m clean gap below upper solid tower -> ZERO Z-fighting!

  // 1. Walkable 2nd Floor ("2. Stock": Corridor + 4 Art Deco Suites + Elevator back to Lobby)
  const secondFloor = buildGeorgianSecondFloor(
    kit,
    floor2IntKit,
    {
      cx,
      cz,
      depthX,
      widthZ,
      shellMinY: floor2ShellMinY,
      shellMaxY: floor2ShellMaxY,
      floorY: floor2WalkY,
      ceilY: floor2CeilY,
      lobbyElevatorExitX: frontX - 13.0,
      lobbyElevatorExitY: verandaY,
      lobbyElevatorExitZ: cz - 11.2 + 2.0,
    },
    ctx.interactables,
    ctx.zoneVolumes,
    ctx.cameraZones
  );

  // 2. Walkable Ground-Floor Veranda & Art Deco Lobby (with working Elevator up to 2. Stock!)
  const lobby = buildGeorgianLobby(
    kit,
    lobbyIntKit,
    {
      cx,
      cz,
      frontX,
      baseY,
      depthX,
      widthZ,
      verandaY,
      lobbyCeilY,
      secondFloorElevatorTarget: {
        position: secondFloor.elevatorLandingPos,
        yaw: secondFloor.elevatorLandingYaw,
      },
    },
    ctx.zoneVolumes,
    ctx.cameraZones,
    ctx.interactables
  );

  // 3. Main 8-Story Tower Massing (cleanly split around the walkable 2. Stock!)
  // Floor 2 lower light-aqua band (below 2. Stock)
  kit.placeBoxOn(depthX, floor2H, widthZ, cx, towerStartY, cz, lowerAquaMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'georgian-floor2-body',
  });

  // Upper turquoise Art Deco tower ABOVE the walkable 2. Stock (floor2ShellMaxY .. mainRoofY)
  const upperTowerH = mainRoofY - floor2ShellMaxY;
  kit.placeBoxOn(depthX, upperTowerH, widthZ, cx, floor2ShellMaxY, cz, [
    turquoiseMat,
    turquoiseMat,
    shared.roof,
    shared.roof,
    turquoiseMat,
    turquoiseMat,
  ], {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'georgian-tower-body',
  });

  // Subtle protruding 3-bay central risalit on the +X Ocean Drive facade (leaves 2. Stock ocean windows open!)
  const risalitW = 16.2;
  const risalitDepth = 0.56;
  const risalitX = frontX + risalitDepth * 0.5;
  kit.placeBoxOn(risalitDepth, floor2H, risalitW, risalitX, towerStartY, cz, lowerAquaMat, {
    cameraBlock: true,
    tag: 'georgian-risalit-lower',
  });
  kit.placeBoxOn(risalitDepth, upperTowerH, risalitW, risalitX, floor2ShellMaxY, cz, turquoiseMat, {
    cameraBlock: true,
    tag: 'georgian-risalit-upper',
  });
  // Center spine risalit pier across the 2. Stock (between the open ocean-view windows at z = ±5.2)
  kit.placeBoxOn(risalitDepth, floor2ShellMaxY - floor2ShellMinY, 4.2, risalitX, floor2ShellMinY, cz, turquoiseMat, {
    cameraBlock: true,
    tag: 'georgian-risalit-f2-center',
  });

  // 3. Gold Belt Cornice & Iconic `"the GEORGIAN"` Sign above Floor 2
  // Hollow 4-sided golden-yellow cornice belt wrapping main body exterior (keeps walkable 2. Stock interior clear!)
  const beltOverhang = 0.25;
  const beltH = 0.58;
  const beltY = floor2TopY - 0.14;
  // East (+X) & West (-X) perimeter strips (full widthZ + corners)
  kit.placeBoxOn(beltOverhang, beltH, widthZ + beltOverhang * 2, frontX + beltOverhang * 0.5, beltY, cz, goldStuccoMat, {
    tag: 'georgian-gold-belt',
  });
  kit.placeBoxOn(beltOverhang, beltH, widthZ + beltOverhang * 2, backX - beltOverhang * 0.5, beltY, cz, goldStuccoMat, {
    tier: 'detail',
    tag: 'georgian-gold-belt',
  });
  // North (-Z) & South (+Z) perimeter strips (trimmed between backX and frontX -> zero corner overlap)
  for (const side of [-1, 1]) {
    kit.placeBoxOn(
      depthX,
      beltH,
      beltOverhang,
      cx,
      beltY,
      cz + side * (widthZ * 0.5 + beltOverhang * 0.5),
      goldStuccoMat,
      { tier: 'detail', tag: 'georgian-gold-belt' }
    );
  }
  // Risalit belt starts strictly outside main belt (frontX + 0.25 -> ZERO coplanar Z-fighting!)
  kit.placeBoxOn(
    risalitDepth,
    beltH,
    risalitW + beltOverhang * 2,
    frontX + beltOverhang + risalitDepth * 0.5,
    beltY,
    cz,
    goldStuccoMat,
    { tag: 'georgian-gold-belt-risalit' }
  );

  // Iconic `"the GEORGIAN"` raised metallic gold lettering frieze right beneath the gold belt
  const signW = 11.4;
  const signH = 1.18;
  kit.addBox(0.12, signH, signW, frontX + risalitDepth + 0.09, floor2TopY - 0.82, cz, [
    signMat,
    lowerAquaMat,
    lowerAquaMat,
    lowerAquaMat,
    lowerAquaMat,
    lowerAquaMat,
  ], { castShadow: false, tag: 'georgian-facade-sign' });

  // 4. Continuous Cream Carved-Stone Center Vertical Spine (split cleanly around sign, belt & Floor 8 ledge -> ZERO Z-fighting!)
  const spineW = 2.9;
  const spineX = frontX + risalitDepth + 0.06;
  const spineSegs: Array<[number, number]> = [
    [towerStartY + 0.08, floor2TopY - 1.46], // Floor 2 below "the GEORGIAN" sign
    [floor2TopY + 0.48, floor8BaseY - 0.96], // Floors 3-7 between gold belt and Floor 8 relief
    [floor8BaseY + 0.26, mainRoofY - 0.22],  // Floor 8 above penthouse ledge
  ];
  for (const [y0, y1] of spineSegs) {
    const h = y1 - y0;
    if (h > 0.1) {
      kit.placeBoxOn(0.12, h, spineW, spineX, y0, cz, creamMat, {
        castShadow: false,
        tag: 'georgian-center-spine',
      });
    }
  }

  // Floor center Ys for all 7 upper window tiers (Floors 2 through 8)
  const floorWinYs: number[] = [
    towerStartY + 1.42, // Floor 2
    floor2TopY + upperFloorH * 0.52, // Floor 3
    floor2TopY + upperFloorH * 1.52, // Floor 4
    floor2TopY + upperFloorH * 2.52, // Floor 5
    floor2TopY + upperFloorH * 3.52, // Floor 6
    floor2TopY + upperFloorH * 4.52, // Floor 7
    floor8BaseY + penthouseFloorH * 0.48, // Floor 8 (Penthouse)
  ];

  // 5-Bay Z positions: Outer Left (+11.2), Inner Left (+5.2), Center (0), Inner Right (-5.2), Outer Right (-11.2)
  const outerBayZs = [-11.2, 11.2];
  const innerBayZs = [-5.2, 5.2];

  // 7 recessed ornate bronze-and-gold filigree grilles along the center spine
  for (let f = 0; f < floorWinYs.length; f++) {
    const wy = floorWinYs[f];
    const gh = f === 6 ? 2.55 : f === 0 ? 1.85 : 2.15;
    kit.addBox(0.12, gh, 2.24, spineX + 0.08, wy, cz, [
      filigreeMat,
      creamMat,
      creamMat,
      creamMat,
      creamMat,
      creamMat,
    ], { castShadow: false, tag: 'georgian-filigree-grille' });
  }

  // Front (+X) Windows across all 7 upper floors on Bays 1, 2, 4, 5
  // (Skip f === 1 because the walkable 2. Stock builds real clear-glass ocean-view windows there!)
  for (let f = 0; f < floorWinYs.length; f++) {
    if (f === 1) continue;
    const wy = floorWinYs[f];
    const isTop = f === 6;
    const isFloor2 = f === 0;
    const winH = isTop ? 2.45 : isFloor2 ? 1.8 : 2.05;

    // Outer wings (Bays 1 & 5 — wider windows)
    for (const bz of outerBayZs) {
      const lit = rand() > 0.48;
      kit.addRecessedWindow({
        x: frontX + 0.02,
        y: wy,
        z: cz + bz,
        width: 3.1,
        height: winH,
        facing: '+X',
        frameMat: shared.whiteTrim,
        glassMat: lit ? litWindowMat : dimWindowMat,
        sillMat: creamMat,
        hasMullion: false,
      });
    }

    // Inner risalit bays (Bays 2 & 4 — slightly narrower elegant windows)
    for (const bz of innerBayZs) {
      const lit = rand() > 0.44;
      kit.addRecessedWindow({
        x: frontX + risalitDepth + 0.02,
        y: wy,
        z: cz + bz,
        width: 2.35,
        height: winH,
        facing: '+X',
        frameMat: shared.whiteTrim,
        glassMat: lit ? litWindowMat : dimWindowMat,
        sillMat: creamMat,
        hasMullion: false,
      });
    }

    // Floor 2 ornate cream corbelled balconette boxes under inner bays 2 & 4
    if (isFloor2) {
      for (const bz of innerBayZs) {
        kit.placeBoxOn(0.55, 0.72, 2.55, frontX + risalitDepth + 0.28, towerStartY + 0.06, cz + bz, creamMat, {
          castShadow: true,
          tag: 'georgian-floor2-balconette',
        });
      }
    }
  }

  // 5. Iconic 4 Curved Semi-Circular Juliet Balconies!
  // Floor 4: inner bays (2 & 4)
  for (const bz of innerBayZs) {
    addJulietBalcony(kit, frontX + risalitDepth + 0.02, floorWinYs[2] - 1.02, cz + bz, 1.32, antiqueGoldMat, darkBronzeMat);
  }
  // Floor 8 (Penthouse): outer bays (1 & 5)
  for (const bz of outerBayZs) {
    addJulietBalcony(kit, frontX + 0.02, floorWinYs[6] - 1.22, cz + bz, 1.56, antiqueGoldMat, darkBronzeMat);
  }

  // 6. Floor 8 Penthouse Architectural Crown Details
  // Pronounced horizontal turquoise cornice ledge below Floor 8 (non-overlapping main + risalit)
  const ledgeOverhang = 0.38;
  kit.placeBoxOn(depthX + ledgeOverhang * 2, 0.44, widthZ + ledgeOverhang * 2, cx, floor8BaseY - 0.22, cz, turquoiseMat, {
    tag: 'georgian-floor8-ledge',
  });
  kit.placeBoxOn(
    risalitDepth,
    0.44,
    risalitW + ledgeOverhang * 2,
    frontX + ledgeOverhang + risalitDepth * 0.5,
    floor8BaseY - 0.22,
    cz,
    turquoiseMat,
    { tag: 'georgian-floor8-ledge-risalit' }
  );
  // Decorative cream stone frieze blocks under the center 3 penthouse bays (cleanly below ledge)
  for (const bz of [-5.2, 0, 5.2]) {
    kit.placeBoxOn(0.28, 0.66, 2.7, frontX + risalitDepth + 0.14, floor8BaseY - 0.92, cz + bz, creamMat, {
      castShadow: false,
      tag: 'georgian-floor8-relief-block',
    });
  }

  // 4 Fluted Deep-Cyan Art Deco Pilasters framing Bays 2, 3, 4 on Floor 8
  const pilasterZs = [-7.35, -2.55, 2.55, 7.35];
  for (const pz of pilasterZs) {
    kit.placeBoxOn(0.42, penthouseFloorH - 0.28, 1.05, frontX + risalitDepth + 0.21, floor8BaseY + 0.24, cz + pz, flutedTealMat, {
      castShadow: true,
      tag: 'georgian-fluted-pilaster',
    });
    // Vertical flutes (3 ribs per pilaster, strictly proud of pilaster face)
    for (const fOff of [-0.32, 0, 0.32]) {
      kit.placeBoxOn(0.08, penthouseFloorH - 0.36, 0.14, frontX + risalitDepth + 0.46, floor8BaseY + 0.28, cz + pz + fOff, turquoiseMat, {
        castShadow: false,
        tag: 'georgian-pilaster-flute',
      });
    }
  }

  // 3 Cream Scalloped Arched Art Deco Spandrel Hoods arching UPWARD (+Y) over Bays 2, 3, 4 on Floor 8
  for (const bz of [-5.2, 0, 5.2]) {
    const hoodY = floorWinYs[6] + 1.24;
    const archHoodGeo = new THREE.CylinderGeometry(1.32, 1.32, 0.24, 16, 1, false, 0, Math.PI);
    archHoodGeo.rotateZ(Math.PI * 0.5);
    kit.addStaticGeometry(archHoodGeo, creamMat, frontX + risalitDepth + 0.16, hoodY, cz + bz, {
      castShadow: false,
      tag: 'georgian-penthouse-arch-hood',
    });
  }

  // Small cream square Art Deco rosette medallions above Floor 8 outer windows (Bays 1 & 5)
  for (const bz of outerBayZs) {
    kit.addBox(0.18, 0.55, 0.55, frontX + 0.09, mainRoofY - 0.55, cz + bz, creamMat, {
      castShadow: false,
      tag: 'georgian-outer-rosette',
    });
  }

  // 7. Sculpted Golden-Yellow Roof Parapet & Raised Art Deco Pediment Crown (zero overlap!)
  const wingCrownH = 1.65;
  const parapetOverhang = 0.21;
  kit.placeBoxOn(depthX + parapetOverhang * 2, wingCrownH, widthZ + parapetOverhang * 2, cx, mainRoofY, cz, [
    goldStuccoMat,
    goldStuccoMat,
    shared.roof,
    shared.roof,
    goldStuccoMat,
    goldStuccoMat,
  ], { tag: 'georgian-gold-parapet' });

  // Raised central sculpted Art Deco golden crest starting strictly outside parapet front (frontX + 0.21)
  const crestH = 2.65;
  const crestDepth = risalitDepth + 0.08;
  kit.placeBoxOn(
    crestDepth,
    crestH,
    risalitW + 0.35,
    frontX + parapetOverhang + crestDepth * 0.5,
    mainRoofY,
    cz,
    [
      goldCrestMat,
      goldStuccoMat,
      shared.roof,
      shared.roof,
      goldStuccoMat,
      goldStuccoMat,
    ],
    { tag: 'georgian-gold-crest' }
  );

  // Twin sculpted golden corner finials flanking the central crest
  for (const side of [-1, 1]) {
    kit.placeBoxOn(0.95, 0.65, 1.35, frontX + risalitDepth + 0.12, mainRoofY + crestH, cz + side * 7.45, goldStuccoMat, {
      tag: 'georgian-crest-corner-finial',
    });
  }
  // Stepped arched central pediment climaxing in the iconic golden spire finial
  kit.placeBoxOn(0.9, 0.62, 6.4, frontX + risalitDepth + 0.12, mainRoofY + crestH, cz, goldStuccoMat, {
    tag: 'georgian-crest-pediment-1',
  });
  kit.placeBoxOn(0.82, 0.58, 3.2, frontX + risalitDepth + 0.14, mainRoofY + crestH + 0.62, cz, goldStuccoMat, {
    tag: 'georgian-crest-pediment-2',
  });
  kit.addStaticGeometry(
    new THREE.ConeGeometry(0.68, 1.35, 6),
    goldStuccoMat,
    frontX + risalitDepth + 0.15,
    mainRoofY + crestH + 1.65,
    cz,
    { castShadow: true, tag: 'georgian-crest-spire' }
  );

  // 8. Side (-Z, +Z) and Rear (-X) Architectural Art Deco Windows so all 4 sides look crisp
  for (let f = 1; f < floorWinYs.length; f++) {
    const wy = floorWinYs[f];
    const winH = f === 6 ? 2.3 : 1.95;
    for (const side of [-1, 1]) {
      const sideZ = cz + side * (widthZ * 0.5 + 0.02);
      const facing = side > 0 ? '+Z' : '-Z';
      for (const sxOff of [-11.5, -5.5, 0.5, 6.5, 12.0]) {
        kit.addRecessedWindow({
          x: cx + sxOff,
          y: wy,
          z: sideZ,
          width: 2.3,
          height: winH,
          facing,
          frameMat: shared.whiteTrim,
          glassMat: rand() > 0.55 ? litWindowMat : dimWindowMat,
          sillMat: creamMat,
        });
      }
    }
    // Rear -X facade windows
    for (const bz of [-10.0, -3.5, 3.5, 10.0]) {
      kit.addRecessedWindow({
        x: backX - 0.02,
        y: wy,
        z: cz + bz,
        width: 2.4,
        height: winH,
        facing: '-X',
        frameMat: shared.whiteTrim,
        glassMat: rand() > 0.6 ? litWindowMat : dimWindowMat,
        sillMat: creamMat,
      });
    }
  }

  // 9. Iconic Black-and-White Striped Awning & Central Arched Entrance Canopy
  addGeorgianStripedAwning(kit, frontX, cz, baseY, widthZ);

  // 10. Turquoise Planter Boxes, Tropical Greenery, Menu Pedestal & Hero Palms
  buildGeorgianFoliage(kit, { frontX, centerZ: cz, baseY, widthZ });

  // Merge all static single-material geometries into minimal draw-calls!
  kit.flush();
  lobbyIntKit.flush();
  floor2IntKit.flush();

  // 11. Tall Rooftop Flagpole & Animated Waving American Flag
  const flagpole = buildRooftopFlagpole(kit.group, frontX + risalitDepth - 0.6, mainRoofY + crestH + 0.8, cz);

  return {
    piano: lobby.piano,
    lobbyInteriorGroup: lobbyIntKit.group,
    floor2InteriorGroup: floor2IntKit.group,
    update(elapsed: number, dt = 0.016, playerPos?: THREE.Vector3): void {
      if (!playerPos || (Math.abs(playerPos.x - cx) < 110 && Math.abs(playerPos.z - cz) < 110)) {
        flagpole.update(elapsed);
      }
      lobby.update(elapsed, dt);
    },
  };
}
