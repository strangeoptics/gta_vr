import * as THREE from 'three';
import { createRagdollNpc } from '../../engine/RagdollSystem';
import type { AABB, RagdollNpc, WorldInteractable } from '../../types';
import type { FishingHooks } from '../fishing/FishingCatalog';
import { CITY_MIN_X, ROAD_CENTERS_X, createSeededRandom } from '../CityLayout';
import { getAsphaltTextures, getBoardwalkTextures, getNeonSignTexture } from '../Textures';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { buildCharacterRig, type CharacterRig } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import { addPatioTableSet, addTrashCan } from '../kit/PropKit';
import {
  BOARDWALK_HEIGHT,
  BOARDWALK_MIN_X,
  HARBOR_MAX_Z,
  HARBOR_QUAY_X,
  HARBOR_ROAD_WEST_X,
  HOOK_MOLE_BEACON,
  HOOK_MOLE_DECK_Y,
  HOOK_MOLE_SEGMENTS,
  MAIN_MARINA_PIER_DECK_Y,
  MAIN_MARINA_PIER_END_X,
  MAIN_MARINA_PIER_HALF_W,
  MAIN_MARINA_PIER_START_X,
  MAIN_MARINA_PIER_Z,
  MARINA_MIN_Z,
  PONTOON_DECK_Y,
  PONTOON_END_XS,
  PONTOON_HALF_W,
  PONTOON_ZS,
  WATER_Y,
} from './HarborLayout';
import { getDetailedDockWoodTextures, getHarborConcreteTexture } from './HarborTextures';
import { SUPERYACHT_GANGWAY_HALF_W, SUPERYACHT_GANGWAY_X } from './HarborVessels';

export interface MarinaContext extends BuildKitContext {
  interactables: WorldInteractable[];
  ragdollNpcs?: RagdollNpc[];
  fishingHooks?: FishingHooks;
}

export interface MarinaHandle {
  update(elapsed: number): void;
}

interface MarinaNpcEntry {
  rig: CharacterRig;
  ragdoll: RagdollNpc;
  phase: number;
  walkCenterZ?: number;
  walkRangeZ?: number;
  walkX?: number;
}

function addDockCleatAndRope(
  wb: WorldBuilder,
  x: number,
  surfaceY: number,
  z: number,
  withRopeCoil: boolean
): void {
  const chrome = getSharedMaterials().chrome;
  const ropeMat = getSolidMaterial(0xd6cbb8, 0.86, 0.02);

  // Twin-horn stainless mooring cleat
  wb.placeBoxOn(0.18, 0.04, 0.34, x, surfaceY, z, chrome, { castShadow: false });
  wb.placeBoxOn(0.06, 0.11, 0.06, x, surfaceY + 0.04, z - 0.08, chrome, { castShadow: false });
  wb.placeBoxOn(0.06, 0.11, 0.06, x, surfaceY + 0.04, z + 0.08, chrome, { castShadow: false });
  wb.addBox(0.08, 0.05, 0.46, x, surfaceY + 0.16, z, chrome, { castShadow: false });

  if (withRopeCoil) {
    for (let c = 0; c < 3; c++) {
      wb.addStaticGeometry(
        new THREE.TorusGeometry(0.24 - c * 0.055, 0.026, 6, 14),
        ropeMat,
        x + 0.38,
        surfaceY + 0.028,
        z,
        { rotX: Math.PI * 0.5, castShadow: false }
      );
    }
  }
}

function addLifebuoyPost(wb: WorldBuilder, x: number, surfaceY: number, z: number): void {
  const redMat = getSolidMaterial(0xdc2626, 0.48, 0.15);
  const orangeMat = getSolidMaterial(0xf97316, 0.45, 0.05);
  const whiteMat = getSolidMaterial(0xf8fafc, 0.5, 0.05);

  wb.placeBoxOn(0.12, 1.38, 0.12, x, surfaceY, z, redMat);
  wb.placeBoxOn(0.22, 0.28, 0.55, x, surfaceY + 1.15, z, whiteMat);
  wb.addStaticGeometry(
    new THREE.TorusGeometry(0.32, 0.075, 8, 18),
    orangeMat,
    x - 0.14,
    surfaceY + 1.05,
    z,
    { rotY: Math.PI * 0.5 }
  );
}

export function buildMarina(ctx: MarinaContext): MarinaHandle {
  const wb = new WorldBuilder(ctx, 'PalmBayMarina');
  const shared = getSharedMaterials();
  const rand = createSeededRandom(861986);

  const concreteMat = createWallMaterial({ map: getHarborConcreteTexture(8, 8), roughness: 0.84 });
  const quayWallMat = createWallMaterial({ color: 0x7a7670, roughness: 0.88 });

  // High-res 1024x1024 weathered pier & pontoon wood planking with bump & roughness maps!
  const pierWoodSet = getDetailedDockWoodTextures(10, 1.8);
  const pierWoodMat = createWallMaterial({
    map: pierWoodSet.map,
    roughnessMap: pierWoodSet.roughnessMap,
    bumpMap: pierWoodSet.bumpMap,
    bumpScale: 0.022,
    roughness: 0.84,
    metalness: 0.04,
  });

  const pontoonWoodSet = getDetailedDockWoodTextures(6, 1.1);
  const pontoonWoodMat = createWallMaterial({
    map: pontoonWoodSet.map,
    roughnessMap: pontoonWoodSet.roughnessMap,
    bumpMap: pontoonWoodSet.bumpMap,
    bumpScale: 0.022,
    roughness: 0.84,
    metalness: 0.04,
  });

  const darkTimberKerbMat = getSolidMaterial(0x4a3525, 0.88, 0.03);
  const floatDrumMat = getSolidMaterial(0x181c24, 0.85, 0.08);
  const bwTex = getBoardwalkTextures();
  const promenadeMat = createWallMaterial({
    map: bwTex.map,
    roughnessMap: bwTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
  });
  const stuccoPastelMat = createWallMaterial({ color: 0xe6f7f4, roughness: 0.72 });
  const stuccoUpperMat = createWallMaterial({ color: 0xfdf4eb, roughness: 0.72 });
  const coralTrimMat = getSolidMaterial(0xff6b8b, 0.52, 0.05);
  const turquoiseAwningMat = getSolidMaterial(0x14b8a6, 0.56, 0.06);
  const fenderRubberMat = getSolidMaterial(0x181a20, 0.9, 0.04);

  // ==========================================================================
  // 1. Harbor Drive Road Extension (x ∈ [96, 126], z ∈ [-246, -126.03], y = 0)
  // ==========================================================================
  const asphalt = getAsphaltTextures();
  const harborRoadMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  const roadW = BOARDWALK_MIN_X - HARBOR_ROAD_WEST_X;
  const roadLenZ = (HARBOR_MAX_Z - 0.03) - MARINA_MIN_Z;
  const roadCenterZ = (HARBOR_MAX_Z - 0.03 + MARINA_MIN_Z) * 0.5;
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(roadW, roadLenZ), harborRoadMat);
  roadMesh.name = 'PalmBayMarina:harbor-drive-asphalt';
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set((HARBOR_ROAD_WEST_X + BOARDWALK_MIN_X) * 0.5, 0, roadCenterZ);
  roadMesh.receiveShadow = true;
  wb.group.add(roadMesh);
  ctx.worldMeshes.push(roadMesh);

  const yellowDashMat = getSolidMaterial(0xe6b64c, 0.55, 0.02);
  const whiteLineMat = getSolidMaterial(0xe2e8f0, 0.55, 0.02);
  for (let z = HARBOR_MAX_Z - 4.0; z >= MARINA_MIN_Z + 4.0; z -= 5.2) {
    wb.addFloorDecal(0.22, 2.6, ROAD_CENTERS_X[2], 0, z, yellowDashMat);
  }
  // Curbside parking bay lines along Harbor Drive West
  for (let pz = -140.0; pz >= MARINA_MIN_Z + 10.0; pz -= 8.0) {
    wb.addFloorDecal(2.2, 0.14, ROAD_CENTERS_X[2] - 8.2, 0, pz, whiteLineMat);
  }

  // Northern boundary wall closing off North Blvd west of Harbor Drive + decorative planters
  const northClosureW = HARBOR_ROAD_WEST_X - CITY_MIN_X;
  wb.placeBoxOn(
    northClosureW,
    1.25,
    0.8,
    (CITY_MIN_X + HARBOR_ROAD_WEST_X) * 0.5,
    0,
    HARBOR_MAX_Z - 0.45,
    concreteMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'north-blvd-closure' }
  );
  wb.placeBoxOn(
    0.8,
    1.25,
    HARBOR_MAX_Z - 0.9 - MARINA_MIN_Z,
    HARBOR_ROAD_WEST_X - 0.4,
    0,
    (HARBOR_MAX_Z - 0.9 + MARINA_MIN_Z) * 0.5,
    concreteMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'harbor-drive-west-wall' }
  );

  // ==========================================================================
  // 2. Marina Waterfront Promenade (x ∈ [126, 142], z ∈ [-246, -126.03], y = 0.22)
  // ==========================================================================
  const promW = HARBOR_QUAY_X - BOARDWALK_MIN_X;
  const promSlabH = BOARDWALK_HEIGHT - (WATER_Y - 0.6);
  wb.placeBoxOn(
    promW,
    promSlabH,
    roadLenZ,
    (BOARDWALK_MIN_X + HARBOR_QUAY_X) * 0.5,
    WATER_Y - 0.6,
    roadCenterZ,
    [quayWallMat, quayWallMat, promenadeMat, quayWallMat, quayWallMat, quayWallMat],
    { cameraBlock: true, tag: 'marina-promenade-deck' }
  );

  // Heavy Quay Coping Stone, Cast-Iron Mooring Bollards & Nautical Chain Stanchions
  wb.placeBoxOn(
    0.68,
    0.26,
    roadLenZ - 0.2,
    HARBOR_QUAY_X - 0.35,
    BOARDWALK_HEIGHT,
    roadCenterZ,
    concreteMat,
    { collideVehicle: true, tag: 'marina-quay-curb' }
  );
  for (let bz = HARBOR_MAX_Z - 6.0; bz >= MARINA_MIN_Z + 4.0; bz -= 9.5) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.16, 0.22, 0.54, 8),
      shared.darkMetal,
      HARBOR_QUAY_X - 0.38,
      BOARDWALK_HEIGHT + 0.53,
      bz
    );
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.23, 0.23, 0.1, 8),
      shared.darkMetal,
      HARBOR_QUAY_X - 0.38,
      BOARDWALK_HEIGHT + 0.82,
      bz
    );
  }

  const hmX = 131.0;
  const hmZ = MAIN_MARINA_PIER_Z - 10.0;

  // Yacht-Club Flagpoles with colorful nautical pennants along the promenade
  const pennantColors = [0xff3e9d, 0x14b8a6, 0xfacc15];
  [MAIN_MARINA_PIER_Z + 10.0, MAIN_MARINA_PIER_Z + 6.5, MAIN_MARINA_PIER_Z - 6.5].forEach((fz, idx) => {
    const fx = HARBOR_QUAY_X - 1.25;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.065, 8.2, 8),
      shared.whiteTrim,
      fx,
      BOARDWALK_HEIGHT + 4.1,
      fz
    );
    const flagGeo = new THREE.ConeGeometry(0.45, 1.85, 3);
    flagGeo.rotateZ(-Math.PI * 0.5);
    flagGeo.scale(1, 0.75, 0.08);
    wb.addStaticGeometry(
      flagGeo,
      getSolidMaterial(pennantColors[idx % pennantColors.length], 0.6, 0.04),
      fx + 0.95,
      BOARDWALK_HEIGHT + 7.7,
      fz,
      { castShadow: false }
    );
  });

  // Segmented Curved Marina Palms & Warm Promenade Globe Lamps
  const trunkMat = getSolidMaterial(0x7b5b43, 0.92, 0.02);
  const frondMat = getSolidMaterial(0x3a6e41, 0.82, 0.02);
  const globeMat = createNeonMaterial(0xffb357, 1.85);

  for (let z = HARBOR_MAX_Z - 9.0; z >= MARINA_MIN_Z + 8.0; z -= 13.5) {
    if (Math.abs(z - MAIN_MARINA_PIER_Z) < 8.5 || (z < hmZ + 7.0 && z > hmZ - 9.0)) continue;
    const px = BOARDWALK_MIN_X + 2.45;
    let cxP = px;
    let cyP = BOARDWALK_HEIGHT;
    const lean = ((Math.abs(Math.round(z)) % 3) - 1) * 0.07;
    for (let s = 0; s < 5; s++) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.21 - s * 0.022, 0.24 - s * 0.022, 1.42, 7),
        trunkMat,
        cxP,
        cyP + 0.71,
        z,
        { rotZ: -lean * (s + 1) * 0.45 }
      );
      cxP += lean * 0.32;
      cyP += 1.36;
    }
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2 + z * 0.1;
      const frondGeo = new THREE.ConeGeometry(0.36, 3.25, 4);
      frondGeo.rotateX(Math.PI * 0.5);
      frondGeo.scale(1, 0.22, 1);
      frondGeo.translate(0, 0, 1.5);
      wb.addStaticGeometry(
        frondGeo,
        frondMat,
        cxP,
        cyP + 0.1 + (f % 3) * 0.04,
        z,
        { rotY: ang, rotX: 0.28 + (f % 2) * 0.12 }
      );
    }
    const palmCol: AABB = {
      minX: px - 0.28,
      maxX: px + 0.28,
      minY: BOARDWALK_HEIGHT,
      maxY: BOARDWALK_HEIGHT + 3.5,
      minZ: z - 0.28,
      maxZ: z + 0.28,
      tag: 'marina-palm',
    };
    wb.addCollider(palmCol);
    wb.addVehicleCollider(palmCol);
  }

  for (let lz = HARBOR_MAX_Z - 12.0; lz >= MARINA_MIN_Z + 10.0; lz -= 18.0) {
    const lx = BOARDWALK_MIN_X + 1.1;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.07, 0.11, 4.3, 8),
      shared.darkMetal,
      lx,
      BOARDWALK_HEIGHT + 2.15,
      lz
    );
    wb.addStaticGeometry(
      new THREE.SphereGeometry(0.24, 10, 8),
      globeMat,
      lx,
      BOARDWALK_HEIGHT + 4.42,
      lz,
      { castShadow: false }
    );
  }

  // Sittable Marina Harbor-View Benches + Trash Cans
  const benchZs = [-168.0, -230.0, -270.0];
  const slatMat = getSolidMaterial(0x4dbeb5, 0.58, 0.06);
  benchZs.forEach((bz, idx) => {
    const bx = HARBOR_QUAY_X - 2.6;
    wb.placeBoxOn(0.56, 0.46, 2.0, bx, BOARDWALK_HEIGHT, bz, slatMat, {
      collidePlayer: true,
      collideVehicle: true,
      tag: 'marina-bench',
    });
    wb.placeBoxOn(0.12, 0.48, 2.0, bx - 0.24, BOARDWALK_HEIGHT + 0.47, bz, slatMat);
    ctx.interactables.push({
      id: `marina-bench-${idx}`,
      label: '[F] Hinsetzen — Hafenbank (Blick auf die Yachten)',
      position: new THREE.Vector3(bx + 0.35, BOARDWALK_HEIGHT + 0.65, bz),
      radius: 2.2,
      seat: {
        seatPosition: new THREE.Vector3(bx - 0.02, BOARDWALK_HEIGHT, bz),
        facingYaw: Math.PI * 0.5,
        lateralHalfWidth: 0.5,
        exitPosition: new THREE.Vector3(bx + 0.9, BOARDWALK_HEIGHT, bz),
      },
    });
  });
  addTrashCan(wb, HARBOR_QUAY_X - 2.6, BOARDWALK_HEIGHT, -176.0);
  addTrashCan(wb, HARBOR_QUAY_X - 2.6, BOARDWALK_HEIGHT, MAIN_MARINA_PIER_Z - 16.5);

  // ==========================================================================
  // 3. 2-Story Yacht Club & Capitaneria ("PALM MARINA")
  // ==========================================================================
  // Ground floor pavilion
  wb.placeBoxOn(6.2, 3.6, 10.6, hmX, BOARDWALK_HEIGHT, hmZ, stuccoPastelMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'capitaneria-gf',
  });
  wb.placeBoxOn(7.8, 0.28, 11.4, hmX + 0.6, BOARDWALK_HEIGHT + 3.62, hmZ, coralTrimMat, {
    collidePlayer: true,
    tag: 'capitaneria-terrace-slab',
  });
  // Arched/pillared colonnade posts along front (+X)
  for (const czOff of [-4.8, -1.6, 1.6, 4.8]) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.18, 0.2, 3.6, 10),
      shared.whiteTrim,
      hmX + 4.1,
      BOARDWALK_HEIGHT + 1.8,
      hmZ + czOff
    );
  }
  wb.placeBoxOn(1.8, 0.2, 10.8, hmX + 3.8, BOARDWALK_HEIGHT + 2.85, hmZ, turquoiseAwningMat);
  wb.addRecessedWindow({
    x: hmX + 3.1,
    y: BOARDWALK_HEIGHT + 1.8,
    z: hmZ - 2.0,
    width: 3.4,
    height: 1.5,
    facing: '+X',
    frameMat: shared.whiteTrim,
    glassMat: shared.darkWindowGlass,
    sillMat: coralTrimMat,
    hasMullion: true,
  });
  wb.addRecessedWindow({
    x: hmX + 3.1,
    y: BOARDWALK_HEIGHT + 1.8,
    z: hmZ + 2.2,
    width: 3.0,
    height: 1.5,
    facing: '+X',
    frameMat: shared.whiteTrim,
    glassMat: shared.darkWindowGlass,
    sillMat: coralTrimMat,
    hasMullion: true,
  });

  // Second-story Art-Deco Observation Tower & Harbor Lookout Terrace
  wb.placeBoxOn(4.4, 2.9, 6.2, hmX - 0.6, BOARDWALK_HEIGHT + 3.92, hmZ, stuccoUpperMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'capitaneria-2f',
  });
  wb.placeBoxOn(5.0, 0.26, 6.8, hmX - 0.6, BOARDWALK_HEIGHT + 6.84, hmZ, turquoiseAwningMat);
  wb.addRecessedWindow({
    x: hmX + 1.6,
    y: BOARDWALK_HEIGHT + 5.3,
    z: hmZ,
    width: 3.8,
    height: 1.35,
    facing: '+X',
    frameMat: shared.whiteTrim,
    glassMat: shared.darkWindowGlass,
    hasMullion: true,
  });
  // Brass harbor telescope on upper terrace
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.04, 0.08, 1.15, 8),
    getSolidMaterial(0xd97706, 0.3, 0.8),
    hmX + 3.6,
    BOARDWALK_HEIGHT + 4.48,
    hmZ + 2.2
  );
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.06, 0.08, 0.68, 8),
    getSolidMaterial(0xfbbf24, 0.25, 0.85),
    hmX + 3.6,
    BOARDWALK_HEIGHT + 5.1,
    hmZ + 2.2,
    { rotZ: 1.35 }
  );

  // Waterfront Yacht-Club Café Patio Sets next to Capitaneria
  addPatioTableSet(wb, { x: 136.8, surfaceY: BOARDWALK_HEIGHT, z: hmZ + 2.5, cupColor: 0x14b8a6 });
  addPatioTableSet(wb, { x: 136.8, surfaceY: BOARDWALK_HEIGHT, z: hmZ - 2.5, cupColor: 0xff3e9d });

  const marinaSignTex = getNeonSignTexture('PALM MARINA', 'CAPITANERIA · YACHT CLUB', '#2cf6ff', '#ff3e9d');
  const marinaSignMat = createNeonMaterial(0xffffff, 1.55, marinaSignTex);
  wb.addBox(0.24, 1.55, 6.6, hmX + 1.95, BOARDWALK_HEIGHT + 7.9, hmZ, marinaSignMat, {
    castShadow: false,
    tag: 'marina-neon-sign',
  });

  // ==========================================================================
  // 4. Curved Southern Hook Breakwater (connecting Palm Beach to Marina)
  // ==========================================================================
  wb.addStairs({
    x: HARBOR_QUAY_X + 0.6,
    z: -128.5,
    climbDir: '+X',
    fromY: BOARDWALK_HEIGHT,
    toY: HOOK_MOLE_DECK_Y,
    width: 3.8,
    totalDepth: 1.2,
    stepMat: concreteMat,
    tag: 'hook-mole-stairs',
  });

  const boulderMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let sIdx = 0; sIdx < HOOK_MOLE_SEGMENTS.length; sIdx++) {
    const seg = HOOK_MOLE_SEGMENTS[sIdx];
    const dx = seg.x1 - seg.x0;
    const dz = seg.z1 - seg.z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (seg.x0 + seg.x1) * 0.5;
    const mz = (seg.z0 + seg.z1) * 0.5;
    const topY = HOOK_MOLE_DECK_Y - sIdx * 0.016;
    const slabH = topY - (WATER_Y - 0.9);

    wb.addStaticGeometry(
      new THREE.BoxGeometry(seg.width, slabH, len),
      concreteMat,
      mx,
      topY - slabH * 0.5,
      mz,
      { rotY: yaw, cameraBlock: true, tag: `hook-mole-seg-${sIdx}` }
    );

    // Low concrete wave-curb along outer seaward side of Hook Mole
    const nx = dz / len;
    const nz = -dx / len;
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.55, 0.52, len - 0.2),
      quayWallMat,
      mx + nx * (seg.width * 0.5 - 0.3),
      topY + 0.26,
      mz + nz * (seg.width * 0.5 - 0.3),
      { rotY: yaw }
    );

    const steps = Math.max(4, Math.ceil(len / 3.5));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const px = seg.x0 + dx * t;
      const pz = seg.z0 + dz * t;
      const padHalf = Math.max(2.2, (len / steps) * 0.62);
      wb.addCollider({
        minX: px - padHalf,
        maxX: px + padHalf,
        minY: WATER_Y - 1.0,
        maxY: topY,
        minZ: pz - padHalf,
        maxZ: pz + padHalf,
        tag: 'hook-mole-walk',
      });
      for (const side of [-1, 1]) {
        const bx = px + nx * side * (seg.width * 0.5 + 0.35);
        const bz = pz + nz * side * (seg.width * 0.5 + 0.35);
        wb.addCollider({
          minX: bx - 0.45,
          maxX: bx + 0.45,
          minY: topY,
          maxY: topY + 1.1,
          minZ: bz - 0.45,
          maxZ: bz + 0.45,
          tag: 'hook-mole-guard',
        });
      }

      // Dense riprap granite armor boulders on both embankments
      for (const side of [-1, 1]) {
        const count = side === 1 ? 2 : 1;
        for (let c = 0; c < count; c++) {
          const dist = seg.width * 0.5 + 0.65 + c * 0.95 + rand() * 0.9;
          dummy.position.set(
            px + nx * side * dist,
            WATER_Y + 0.3 + rand() * 0.42,
            pz + nz * side * dist
          );
          dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
          const sc = 0.85 + rand() * 0.8;
          dummy.scale.set(sc * 1.25, sc * 0.85, sc);
          dummy.updateMatrix();
          boulderMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }

  // Detailed Starboard Green Harbor Entrance Beacon Tower with Gallery & Lantern Room (221, -169)
  const greenBeaconMat = createNeonMaterial(0x22ff88, 2.2, undefined, true);
  const greenTowerMat = getSolidMaterial(0x15803d, 0.48, 0.18);
  const hbX = HOOK_MOLE_BEACON.x;
  const hbZ = HOOK_MOLE_BEACON.z;
  wb.placeBoxOn(2.8, 0.55, 2.8, hbX, HOOK_MOLE_DECK_Y - 0.06, hbZ, concreteMat, {
    collidePlayer: true,
    tag: 'hook-beacon-base',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.55, 0.82, 3.2, 10), greenTowerMat, hbX, HOOK_MOLE_DECK_Y + 2.08, hbZ);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.52, 0.55, 1.4, 10), shared.whiteTrim, hbX, HOOK_MOLE_DECK_Y + 4.38, hbZ);
  // Gallery deck & railing ring
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.88, 0.82, 0.18, 12), shared.darkMetal, hbX, HOOK_MOLE_DECK_Y + 5.15, hbZ);
  wb.addStaticGeometry(new THREE.TorusGeometry(0.82, 0.03, 6, 16), shared.chrome, hbX, HOOK_MOLE_DECK_Y + 5.68, hbZ, { rotX: Math.PI * 0.5 });
  // Lantern room Fresnel core & cap
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.46, 0.46, 0.9, 10), greenBeaconMat, hbX, HOOK_MOLE_DECK_Y + 5.7, hbZ, { castShadow: false });
  wb.addStaticGeometry(new THREE.ConeGeometry(0.65, 0.55, 10), greenTowerMat, hbX, HOOK_MOLE_DECK_Y + 6.42, hbZ);

  // ==========================================================================
  // 5. Main 74m Superyacht Pier with HD Planking, Edge Timbers, Cleats & Lifebuoys
  // ==========================================================================
  const pierLen = MAIN_MARINA_PIER_END_X - MAIN_MARINA_PIER_START_X; // 74m
  const pierCenterX = (MAIN_MARINA_PIER_START_X + MAIN_MARINA_PIER_END_X) * 0.5;
  const pierW = MAIN_MARINA_PIER_HALF_W * 2; // 8.4m

  wb.addStairs({
    x: MAIN_MARINA_PIER_START_X + 0.55,
    z: MAIN_MARINA_PIER_Z,
    climbDir: '+X',
    fromY: BOARDWALK_HEIGHT,
    toY: MAIN_MARINA_PIER_DECK_Y,
    width: pierW - 0.6,
    totalDepth: 1.1,
    stepMat: concreteMat,
    tag: 'main-pier-stairs',
  });

  wb.placeBoxOn(
    pierLen - 1.12,
    0.42,
    pierW - 0.36,
    pierCenterX + 0.56,
    MAIN_MARINA_PIER_DECK_Y - 0.42,
    MAIN_MARINA_PIER_Z,
    [concreteMat, concreteMat, pierWoodMat, concreteMat, concreteMat, concreteMat],
    { collidePlayer: true, cameraBlock: true, tag: 'main-marina-pier' }
  );

  // Heavy dark timber kerb stringers along both outer edges of the Main Pier
  for (const side of [-1, 1]) {
    wb.placeBoxOn(
      pierLen - 1.2,
      0.5,
      0.24,
      pierCenterX + 0.56,
      MAIN_MARINA_PIER_DECK_Y - 0.44,
      MAIN_MARINA_PIER_Z + side * (MAIN_MARINA_PIER_HALF_W - 0.12),
      darkTimberKerbMat
    );
  }

  // Paired timber & concrete pilings with cross-braces underneath
  for (let px = MAIN_MARINA_PIER_START_X + 4.5; px <= MAIN_MARINA_PIER_END_X - 1.5; px += 6.2) {
    for (const side of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.26, 0.28, 3.5, 8),
        darkTimberKerbMat,
        px,
        MAIN_MARINA_PIER_DECK_Y - 1.9,
        MAIN_MARINA_PIER_Z + side * (MAIN_MARINA_PIER_HALF_W - 0.45)
      );
    }
    wb.addBox(0.18, 0.22, pierW - 0.5, px, MAIN_MARINA_PIER_DECK_Y - 0.55, MAIN_MARINA_PIER_Z, darkTimberKerbMat);
  }

  // Rubber Superyacht fenders, Mooring Cleats + Coiled Ropes & Lifebuoy Posts
  for (let fx = 164.0; fx <= 204.0; fx += 5.0) {
    wb.addBox(
      1.65,
      0.8,
      0.34,
      fx,
      MAIN_MARINA_PIER_DECK_Y - 0.35,
      MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W + 0.18,
      fenderRubberMat
    );
    if (Math.abs(fx - SUPERYACHT_GANGWAY_X) > 2.5) {
      addDockCleatAndRope(
        wb,
        fx,
        MAIN_MARINA_PIER_DECK_Y,
        MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W - 0.42,
        fx % 10 === 4
      );
    }
  }
  addLifebuoyPost(wb, 156.0, MAIN_MARINA_PIER_DECK_Y, MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W + 0.45);
  addLifebuoyPost(wb, 188.0, MAIN_MARINA_PIER_DECK_Y, MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W + 0.45);
  addLifebuoyPost(wb, 213.5, MAIN_MARINA_PIER_DECK_Y, MAIN_MARINA_PIER_Z);

  // Pier Safety Railings (leaving clean opening on south side for Superyacht Gangway!)
  const addPierRail = (x0: number, x1: number, zPos: number, tag: string): void => {
    const len = x1 - x0;
    if (len <= 0.2) return;
    const mx = (x0 + x1) * 0.5;
    wb.addBox(len, 0.07, 0.09, mx, MAIN_MARINA_PIER_DECK_Y + 0.94, zPos, darkTimberKerbMat);
    wb.addBox(len, 0.03, 0.03, mx, MAIN_MARINA_PIER_DECK_Y + 0.52, zPos, shared.chrome, { castShadow: false });
    const posts = Math.max(2, Math.floor(len / 2.6));
    for (let p = 0; p <= posts; p++) {
      wb.placeBoxOn(0.08, 0.94, 0.08, x0 + (len * p) / posts, MAIN_MARINA_PIER_DECK_Y, zPos, darkTimberKerbMat);
    }
    wb.addCollider({
      minX: x0,
      maxX: x1,
      minY: MAIN_MARINA_PIER_DECK_Y,
      maxY: MAIN_MARINA_PIER_DECK_Y + 1.05,
      minZ: zPos - 0.14,
      maxZ: zPos + 0.14,
      tag,
    });
  };
  const pierNorthZ = MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W + 0.14;
  const pierSouthZ = MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W - 0.14;
  addPierRail(MAIN_MARINA_PIER_START_X + 1.2, MAIN_MARINA_PIER_END_X, pierNorthZ, 'main-pier-rail-n');
  addPierRail(
    MAIN_MARINA_PIER_START_X + 1.2,
    SUPERYACHT_GANGWAY_X - SUPERYACHT_GANGWAY_HALF_W - 0.25,
    pierSouthZ,
    'main-pier-rail-s1'
  );
  addPierRail(
    SUPERYACHT_GANGWAY_X + SUPERYACHT_GANGWAY_HALF_W + 0.25,
    MAIN_MARINA_PIER_END_X,
    pierSouthZ,
    'main-pier-rail-s2'
  );
  wb.addBox(0.09, 0.07, pierW, MAIN_MARINA_PIER_END_X - 0.1, MAIN_MARINA_PIER_DECK_Y + 0.94, MAIN_MARINA_PIER_Z, darkTimberKerbMat);
  wb.addCollider({
    minX: MAIN_MARINA_PIER_END_X - 0.2,
    maxX: MAIN_MARINA_PIER_END_X + 0.1,
    minY: MAIN_MARINA_PIER_DECK_Y,
    maxY: MAIN_MARINA_PIER_DECK_Y + 1.05,
    minZ: MAIN_MARINA_PIER_Z - MAIN_MARINA_PIER_HALF_W,
    maxZ: MAIN_MARINA_PIER_Z + MAIN_MARINA_PIER_HALF_W,
    tag: 'main-pier-rail-end',
  });

  // Illuminated Nautical Bollard Pedestals along Main Pier
  for (let lx = MAIN_MARINA_PIER_START_X + 6.5; lx <= MAIN_MARINA_PIER_END_X - 2.5; lx += 9.5) {
    for (const side of [-1, 1]) {
      if (side === 1 && Math.abs(lx - SUPERYACHT_GANGWAY_X) < 3.2) continue;
      const lz = MAIN_MARINA_PIER_Z + side * (MAIN_MARINA_PIER_HALF_W - 0.42);
      wb.placeBoxOn(0.22, 0.84, 0.22, lx, MAIN_MARINA_PIER_DECK_Y, lz, shared.darkMetal);
      wb.addBox(0.24, 0.14, 0.24, lx, MAIN_MARINA_PIER_DECK_Y + 0.92, lz, globeMat, { castShadow: false });
    }
  }

  // ==========================================================================
  // 6. Three Walkable Floating Pontoons with HD Planks, HDPE Floats, Finger Slips & Pedestals
  // ==========================================================================
  const powerPedestalMat = getSolidMaterial(0x1d4ed8, 0.4, 0.18);
  const powerCordMat = getSolidMaterial(0xeab308, 0.55, 0.1);
  const meterLedMat = createNeonMaterial(0x38bdf8, 1.5);

  const fingerSlipSpecs: ReadonlyArray<ReadonlyArray<{ x: number; side: 1 | -1; len: number }>> = [
    // Pontoon 0 (z = -150): North-side (-1) finger slips flanking the 3 stern-moored yachts
    [
      { x: 151.8, side: -1, len: 6.8 },
      { x: 159.6, side: -1, len: 7.2 },
      { x: 168.5, side: -1, len: 7.5 },
    ],
    // Pontoon 1 (z = -214): South-side (+1) finger slips flanking the 2 stern-moored yachts
    [
      { x: 152.5, side: 1, len: 6.8 },
      { x: 161.2, side: 1, len: 7.4 },
    ],
    // Pontoon 2 (z = -233): South-side (+1) finger slip
    [{ x: 157.0, side: 1, len: 7.0 }],
  ];

  for (let i = 0; i < PONTOON_ZS.length; i++) {
    const pz = PONTOON_ZS[i];
    const endX = PONTOON_END_XS[i];
    const rampStartX = HARBOR_QUAY_X;
    const rampRun = 5.4;
    const deckStartX = rampStartX + rampRun;
    const deckLen = endX - deckStartX;
    const pw = PONTOON_HALF_W * 2; // 3.3m

    // Aluminum-framed gangway ramp with handrails descending from Quay (0.22) to Pontoon (-0.97)
    wb.addStairs({
      x: rampStartX + rampRun * 0.5,
      z: pz,
      climbDir: '-X',
      fromY: PONTOON_DECK_Y,
      toY: BOARDWALK_HEIGHT,
      width: 1.9,
      totalDepth: rampRun,
      stepMat: pierWoodMat,
      lipMat: shared.chrome,
      tag: `pontoon-ramp-${i}`,
    });
    for (const side of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(rampRun + 0.3, 0.06, 0.06),
        shared.chrome,
        rampStartX + rampRun * 0.5,
        (BOARDWALK_HEIGHT + PONTOON_DECK_Y) * 0.5 + 0.88,
        pz + side * 0.98,
        { rotZ: -Math.atan2(BOARDWALK_HEIGHT - PONTOON_DECK_Y, rampRun) }
      );
    }

    // Main floating pontoon HD timber deck + edge kerbs + black HDPE flotation drums + steel guide piles
    wb.placeBoxOn(
      deckLen,
      0.22,
      pw - 0.24,
      deckStartX + deckLen * 0.5,
      PONTOON_DECK_Y - 0.22,
      pz,
      pontoonWoodMat,
      { collidePlayer: true, cameraBlock: true, tag: `pontoon-deck-${i}` }
    );
    for (const side of [-1, 1]) {
      wb.placeBoxOn(
        deckLen,
        0.28,
        0.16,
        deckStartX + deckLen * 0.5,
        PONTOON_DECK_Y - 0.24,
        pz + side * (PONTOON_HALF_W - 0.08),
        darkTimberKerbMat
      );
    }
    for (let fx = deckStartX + 2.5; fx <= endX - 2.0; fx += 4.8) {
      wb.placeBoxOn(2.6, 0.42, pw - 0.16, fx, PONTOON_DECK_Y - 0.65, pz, floatDrumMat);
    }
    // Tall galvanized steel guide piles holding the floating pontoon in place
    for (const gx of [deckStartX + 1.5, (deckStartX + endX) * 0.5, endX - 1.2]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8),
        shared.chrome,
        gx,
        PONTOON_DECK_Y + 0.6,
        pz - PONTOON_HALF_W + 0.18
      );
    }

    // Perpendicular Finger Slips branching off beside the moored yachts
    for (const slip of fingerSlipSpecs[i]) {
      const sz = pz + slip.side * (PONTOON_HALF_W + slip.len * 0.5 - 0.05);
      wb.placeBoxOn(1.15, 0.2, slip.len, slip.x, PONTOON_DECK_Y - 0.2, sz, pontoonWoodMat);
      wb.placeBoxOn(1.22, 0.36, slip.len - 0.3, slip.x, PONTOON_DECK_Y - 0.58, sz, floatDrumMat);
      addDockCleatAndRope(wb, slip.x, PONTOON_DECK_Y, sz + slip.side * (slip.len * 0.5 - 0.45), false);
    }

    // Side & end invisible water-guard colliders so player walks safely along the main pontoon
    for (const side of [-1, 1]) {
      const rz = pz + side * (PONTOON_HALF_W + 0.08);
      wb.addCollider({
        minX: rampStartX,
        maxX: endX,
        minY: PONTOON_DECK_Y - 0.5,
        maxY: BOARDWALK_HEIGHT + 1.0,
        minZ: rz - 0.12,
        maxZ: rz + 0.12,
        tag: 'pontoon-guard',
      });
    }
    wb.addCollider({
      minX: endX - 0.15,
      maxX: endX + 0.15,
      minY: PONTOON_DECK_Y,
      maxY: PONTOON_DECK_Y + 1.0,
      minZ: pz - PONTOON_HALF_W,
      maxZ: pz + PONTOON_HALF_W,
      tag: 'pontoon-end-guard',
    });

    // Shore-power & fresh-water pedestals + cleats + coiled ropes + lifebuoy at end
    for (let sx = deckStartX + 5.0; sx <= endX - 3.0; sx += 8.5) {
      const pedZ = pz - PONTOON_HALF_W + 0.32;
      wb.placeBoxOn(0.26, 0.96, 0.26, sx, PONTOON_DECK_Y, pedZ, shared.whiteTrim);
      wb.placeBoxOn(0.28, 0.18, 0.28, sx, PONTOON_DECK_Y + 0.97, pedZ, powerPedestalMat);
      wb.addBox(0.04, 0.08, 0.14, sx - 0.14, PONTOON_DECK_Y + 0.76, pedZ, meterLedMat, { castShadow: false });
      // Coiled yellow shore-power cable hung on side of pedestal
      wb.addStaticGeometry(
        new THREE.TorusGeometry(0.14, 0.025, 6, 12),
        powerCordMat,
        sx + 0.16,
        PONTOON_DECK_Y + 0.52,
        pedZ,
        { rotY: Math.PI * 0.5, castShadow: false }
      );
      addDockCleatAndRope(wb, sx + 1.6, PONTOON_DECK_Y, pz + PONTOON_HALF_W - 0.28, true);
    }
    addLifebuoyPost(wb, endX - 0.55, PONTOON_DECK_Y, pz);
  }

  // ==========================================================================
  // 6b. Harbor Fish-Buyer Stand ("HAFEN-FISCHANKAUF" beside Harbor Master)
  // ==========================================================================
  const fishStandX = 135.4;
  const fishStandZ = hmZ + 6.45;
  const coolerBlueMat = getSolidMaterial(0x0ea5e9, 0.42, 0.1);
  const iceMat = getSolidMaterial(0xe0f2fe, 0.25, 0.08);
  const brassMat = getSolidMaterial(0xd97706, 0.3, 0.78);
  const fishSignTex = getNeonSignTexture(
    'HAFEN-FISCHANKAUF',
    '+25 % RARITÄTEN & FUNDE',
    '#2cf6ff',
    '#ff3e9d'
  );
  const fishSignMat = createNeonMaterial(0xffffff, 1.18, fishSignTex, true);

  // Market table + blue ice chest with crushed ice + brass hanging scale
  wb.placeBoxOn(1.5, 0.76, 0.72, fishStandX, BOARDWALK_HEIGHT, fishStandZ, pierWoodMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'harbor-fish-stand',
    tier: 'shell',
  });
  wb.placeBoxOn(0.72, 0.38, 0.46, fishStandX - 0.26, BOARDWALK_HEIGHT + 0.76, fishStandZ, coolerBlueMat, {
    castShadow: false,
    tag: 'harbor-fish-cooler',
    tier: 'detail',
  });
  wb.placeBoxOn(0.64, 0.05, 0.38, fishStandX - 0.26, BOARDWALK_HEIGHT + 1.14, fishStandZ, iceMat, {
    castShadow: false,
    tag: 'harbor-fish-ice',
    tier: 'detail',
  });
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.14, 0.16, 0.08, 10),
    brassMat,
    fishStandX + 0.42,
    BOARDWALK_HEIGHT + 0.8,
    fishStandZ,
    { castShadow: false, tag: 'harbor-fish-scale', tier: 'detail' }
  );
  wb.addBox(1.36, 0.42, 0.08, fishStandX, BOARDWALK_HEIGHT + 1.56, fishStandZ - 0.32, fishSignMat, {
    castShadow: false,
    tag: 'harbor-fish-sign',
    tier: 'shell',
  });

  if (ctx.fishingHooks) {
    const fHooks = ctx.fishingHooks;
    ctx.interactables.push({
      id: 'harbor-fish-buyer',
      label: '[F] Fang verkaufen — Hafen-Fischankauf (+25 % Raritäten & Easter-Eggs)',
      getLabel: () => {
        const b = fHooks.getBasketSummary();
        if (b.totalCount === 0) {
          return '[F] Hafen-Fischankauf — Fangkorb leer (+25 % auf Raritäten & Funde)';
        }
        return `[F] Fang verkaufen — Hafen-Fischankauf (${b.totalCount} Teile · $${b.harborTotal})`;
      },
      position: new THREE.Vector3(fishStandX, BOARDWALK_HEIGHT + 1.0, fishStandZ - 0.5),
      radius: 2.8,
      onInteract: () => {
        fHooks.onSellAll('harbor');
      },
    });
  }

  wb.flush();

  // Instanced Granite Breakwater Boulders along Hook Mole
  if (boulderMatrices.length > 0) {
    const boulderGeo = new THREE.DodecahedronGeometry(0.95, 0);
    const boulderMat = getSolidMaterial(0x696763, 0.92, 0.03);
    const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderMatrices.length);
    boulders.castShadow = true;
    boulders.receiveShadow = true;
    for (let i = 0; i < boulderMatrices.length; i++) {
      boulders.setMatrixAt(i, boulderMatrices[i]);
    }
    boulders.instanceMatrix.needsUpdate = true;
    wb.group.add(boulders);
  }

  // ==========================================================================
  // 7. Marina Harbor Master & Strolling Yacht-Club NPCs
  // ==========================================================================
  const npcs: MarinaNpcEntry[] = [];
  const spawnNpc = (opts: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    shirtHex: number;
    pantsHex: number;
    skinHex: number;
    hairHex: number;
    capHex?: number;
    hasGlasses?: boolean;
    phase: number;
    walkRangeZ?: number;
  }): void => {
    const rig = buildCharacterRig({
      shirtHex: opts.shirtHex,
      pantsHex: opts.pantsHex,
      skinHex: opts.skinHex,
      hairHex: opts.hairHex,
      capHex: opts.capHex,
      hasGlasses: opts.hasGlasses ?? true,
    });
    rig.root.position.set(opts.x, opts.y, opts.z);
    rig.root.rotation.y = opts.yaw;
    wb.group.add(rig.root);
    const ragdoll = createRagdollNpc(rig);
    ctx.ragdollNpcs?.push(ragdoll);
    npcs.push({
      rig,
      ragdoll,
      phase: opts.phase,
      walkCenterZ: opts.walkRangeZ ? opts.z : undefined,
      walkRangeZ: opts.walkRangeZ,
      walkX: opts.x,
    });
  };

  spawnNpc({
    x: 135.4,
    y: BOARDWALK_HEIGHT,
    z: hmZ + 4.8,
    yaw: Math.PI * 0.5,
    shirtHex: 0xf8fafc,
    pantsHex: 0x1e293b,
    skinHex: 0xdca583,
    hairHex: 0x3b2616,
    capHex: 0x1e3a8a,
    phase: 0.3,
  });
  spawnNpc({
    x: 162.5,
    y: MAIN_MARINA_PIER_DECK_Y,
    z: MAIN_MARINA_PIER_Z + 1.8,
    yaw: 0.15,
    shirtHex: 0x2dd4bf,
    pantsHex: 0xf8fafc,
    skinHex: 0xc88d64,
    hairHex: 0x171416,
    phase: 1.7,
  });
  spawnNpc({
    x: 134.8,
    y: BOARDWALK_HEIGHT,
    z: -170.0,
    yaw: 0,
    shirtHex: 0xff4fb8,
    pantsHex: 0xfef3c7,
    skinHex: 0xeac2a6,
    hairHex: 0xc89e52,
    phase: 2.4,
    walkRangeZ: 24.0,
  });

  return {
    update(elapsed: number): void {
      greenBeaconMat.emissiveIntensity = 1.6 + Math.max(0, Math.sin(elapsed * 2.6)) * 1.3;

      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.ragdoll.ragdollActive || n.rig.lodTier === 2) continue;
        if (n.walkRangeZ !== undefined && n.walkCenterZ !== undefined && n.walkX !== undefined) {
          const cycle = elapsed * 0.065 + n.phase;
          const u = cycle % 2;
          const goingNorth = u >= 1;
          const frac = goingNorth ? 2 - u : u;
          const z = n.walkCenterZ - n.walkRangeZ + frac * n.walkRangeZ * 2;
          n.rig.root.position.set(n.walkX, BOARDWALK_HEIGHT, z);
          n.rig.root.rotation.y = goingNorth ? Math.PI : 0;
          if (!n.rig.shouldAnimateJoints) continue;
          const w = elapsed * 5.2 + n.phase;
          const swing = Math.sin(w) * 0.45;
          n.rig.leftLeg.rotation.x = swing;
          n.rig.rightLeg.rotation.x = -swing;
          n.rig.leftArm.rotation.x = -swing * 0.7;
          n.rig.rightArm.rotation.x = swing * 0.7;
          n.rig.head.rotation.y = Math.sin(elapsed * 0.9 + n.phase) * 0.18;
        } else {
          if (!n.rig.shouldAnimateJoints) continue;
          const t = elapsed + n.phase;
          n.rig.head.rotation.y = Math.sin(t * 0.85) * 0.28;
          n.rig.head.rotation.x = Math.sin(t * 1.3) * 0.05;
          n.rig.leftArm.rotation.x = Math.sin(t * 1.4) * 0.08;
          n.rig.rightArm.rotation.x = -Math.sin(t * 1.4 + 0.8) * 0.1;
        }
      }
    },
  };
}
