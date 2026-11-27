import * as THREE from 'three';
import type {
  AABB,
  PhysicalElevatorButton,
  SafeSpaceHooks,
  WorldInteractable,
  WorldZoneVolume,
} from '../types';
import { SIDEWALK_HEIGHT, createSeededRandom } from './CityLayout';
import type { SafeSpaceHandle } from './SafeSpaceRoom';
import {
  createHederaAwningTexture,
  createLimestoneTexture,
  createOrnamentalSpineTexture,
  createTealStuccoTexture,
  createTerraceMosaicTexture,
  createWindowGlassTextures,
} from './hotel/HederaTextures';
import { buildWalkableLobby } from './hotel/HederaLobby';
import { buildThirdFloorSuite } from './hotel/HederaThirdFloor';
import { buildFrontPalms, buildHotelCharacters } from './hotel/HederaStaff';
export interface HederaHotelOptions {
  /** World center X of the main hotel volume */
  x: number;
  /** World center Z of the main hotel volume */
  z: number;
  /** Base ground Y (typically SIDEWALK_HEIGHT) */
  baseY?: number;
  /** Building depth along X (front-to-back) */
  depthX?: number;
  /** Building width along Z (street frontage) */
  widthZ?: number;
}

export interface HederaHotelHandle {
  readonly safeSpace: SafeSpaceHandle;
  readonly lobbyInteriorGroup: THREE.Group;
  readonly floor3InteriorGroup: THREE.Group;
  readonly elevatorButtons: readonly PhysicalElevatorButton[];
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

export interface HederaHotelContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  zoneVolumes?: WorldZoneVolume[];
  safeSpaceHooks?: SafeSpaceHooks;
}

/**
 * Generates the procedural 7-story teal & limestone Art Deco "HEDERA" Hotel
 * facing +X (Ocean Drive & Boardwalk), complete with stepped gold roofline,
 * ornamental vertical relief spine, Juliet balconies, walkable raised café terrace,
 * yellow canvas awning, bistro tables, and twin Mexican fan palms.
 */
export function buildHederaHotel(ctx: HederaHotelContext, opts: HederaHotelOptions): HederaHotelHandle {
  const baseY = opts.baseY ?? SIDEWALK_HEIGHT;
  const depthX = opts.depthX ?? 34.0;
  const widthZ = opts.widthZ ?? 24.0;
  const cx = opts.x;
  const cz = opts.z;

  const podiumH = 8.4;   // Ground + 2nd floor limestone base
  const upperH = 20.8;   // 5 upper teal Art Deco floors
  const totalH = podiumH + upperH; // 29.2 m

  const root = new THREE.Group();
  root.name = 'HederaArtDecoHotel';
  root.position.set(cx, baseY, cz);

  // Materials
  const tealMat = new THREE.MeshStandardMaterial({
    map: createTealStuccoTexture(),
    roughness: 0.74,
    metalness: 0.04,
  });
  const limestoneMat = new THREE.MeshStandardMaterial({
    map: createLimestoneTexture(),
    roughness: 0.78,
    metalness: 0.02,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc99c3e,
    roughness: 0.42,
    metalness: 0.55,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c26,
    roughness: 0.62,
    metalness: 0.35,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x454148,
    roughness: 0.9,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    map: createOrnamentalSpineTexture(),
    roughness: 0.68,
  });
  const awningMat = new THREE.MeshStandardMaterial({
    map: createHederaAwningTexture(),
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: createTerraceMosaicTexture(),
    roughness: 0.65,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7c482b,
    roughness: 0.72,
  });

  const litWinTex = createWindowGlassTextures(true);
  const dimWinTex = createWindowGlassTextures(false);
  const litWindowMat = new THREE.MeshStandardMaterial({
    map: litWinTex.map,
    emissive: 0xffffff,
    emissiveMap: litWinTex.emissiveMap,
    emissiveIntensity: 0.34, // Strictly <= 0.35 for bloom rule
    roughness: 0.24,
    metalness: 0.22,
  });
  const darkWindowMat = new THREE.MeshStandardMaterial({
    map: dimWinTex.map,
    emissive: 0xffffff,
    emissiveMap: dimWinTex.emissiveMap,
    emissiveIntensity: 0.16, // Subtle twilight fake-room depth
    roughness: 0.22,
    metalness: 0.35,
  });
  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffba5c,
    emissiveIntensity: 1.6, // Thin accent bulbs allowed > 1.0
    roughness: 0.2,
  });

  let activeMeshParent: THREE.Group = root;

  const addLocalMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    lx: number,
    ly: number,
    lz: number,
    castShadow = true,
    registerWorldMesh = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(lx, ly, lz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    activeMeshParent.add(m);
    if (registerWorldMesh) ctx.worldMeshes.push(m);
    return m;
  };

  const addLobbyBox = (
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    mat: THREE.Material | THREE.Material[],
    solid = true,
    castShadow = true,
    registerWorldMesh = true,
    tag = 'hedera-lobby'
  ): THREE.Mesh => {
    const m = addLocalMesh(new THREE.BoxGeometry(w, h, d), mat, lx, ly, lz, castShadow, registerWorldMesh);
    m.name = tag;
    if (solid) {
      ctx.colliders.push({
        minX: cx + lx - w * 0.5,
        maxX: cx + lx + w * 0.5,
        minY: baseY + ly - h * 0.5,
        maxY: baseY + ly + h * 0.5,
        minZ: cz + lz - d * 0.5,
        maxZ: cz + lz + d * 0.5,
        tag,
      });
    }
    return m;
  };

  const lobbyTopY = 5.4; // Generous 4.74m clear ceiling height above floor (0.66m) for 3rd-person camera!
  const upperPodiumH = podiumH - lobbyTopY; // 3.0m solid 2nd-floor limestone band
  const floor3Y = 12.6;     // Walkable 3rd floor (3. Stock — Flur & Suite 301)
  const floor3TopY = 16.6;  // 4.0m ceiling height on 3rd floor

  // 1. Upper 2nd-floor limestone podium band (y = 5.4 .. 8.4)
  addLocalMesh(
    new THREE.BoxGeometry(depthX, upperPodiumH, widthZ),
    limestoneMat,
    0,
    lobbyTopY + upperPodiumH * 0.5,
    0,
    true,
    true
  );

  // Gold belt cornice separating limestone podium & teal tower
  addLocalMesh(
    new THREE.BoxGeometry(depthX + 0.55, 0.52, widthZ + 0.55),
    goldTrimMat,
    0,
    podiumH + 0.2,
    0
  );

  // Lower teal band below 3rd floor (y = 8.4 .. 12.52, cleanly separated from 3rd-floor interior slab)
  const lowerTealH = floor3Y - podiumH - 0.08;
  addLocalMesh(
    new THREE.BoxGeometry(depthX, lowerTealH, widthZ),
    tealMat,
    0,
    podiumH + lowerTealH * 0.5,
    0,
    true,
    true
  );

  // Upper teal band above 3rd floor (y = 16.68 .. 29.2, cleanly separated from 3rd-floor interior ceiling)
  const upperTealH = totalH - (floor3TopY + 0.08);
  addLocalMesh(
    new THREE.BoxGeometry(depthX, upperTealH, widthZ),
    [tealMat, tealMat, roofMat, roofMat, tealMat, tealMat],
    0,
    floor3TopY + 0.08 + upperTealH * 0.5,
    0,
    true,
    true
  );

  // 2. Protruding central Art Deco risalit bay on the front (+X) facade
  const frontX = depthX * 0.5;
  const bayWidthZ = widthZ * 0.54;
  const bayDepthX = 1.45;

  // Upper 2nd-floor limestone bay above the lobby entrance
  addLocalMesh(
    new THREE.BoxGeometry(bayDepthX, upperPodiumH, bayWidthZ),
    limestoneMat,
    frontX + bayDepthX * 0.5,
    lobbyTopY + upperPodiumH * 0.5,
    0,
    true,
    true
  );

  // Gold belt around central bay (starts strictly outside main gold belt at frontX + 0.275 -> zero overlap!)
  const bayBeltStartX = frontX + 0.275;
  const bayBeltEndX = frontX + bayDepthX + 0.275;
  const bayBeltW = bayBeltEndX - bayBeltStartX;
  addLocalMesh(
    new THREE.BoxGeometry(bayBeltW, 0.52, bayWidthZ + 0.45),
    goldTrimMat,
    (bayBeltStartX + bayBeltEndX) * 0.5,
    podiumH + 0.2,
    0
  );

  // Lower teal central bay below 3rd floor (y = 8.4 .. 12.52)
  addLocalMesh(
    new THREE.BoxGeometry(bayDepthX, lowerTealH, bayWidthZ),
    tealMat,
    frontX + bayDepthX * 0.5,
    podiumH + lowerTealH * 0.5,
    0,
    true,
    true
  );

  // Upper teal central bay above 3rd floor (y = 16.68 .. 30.55, cleanly separated from 3rd-floor bay ceiling)
  const upperBayTealH = totalH + 1.35 - (floor3TopY + 0.08);
  addLocalMesh(
    new THREE.BoxGeometry(bayDepthX, upperBayTealH, bayWidthZ),
    [tealMat, tealMat, roofMat, roofMat, tealMat, tealMat],
    frontX + bayDepthX * 0.5,
    floor3TopY + 0.08 + upperBayTealH * 0.5,
    0,
    true,
    true
  );

  // 3. Stepped gold roofline coping & horizontal Art Deco brow ledges
  // Side wings top gold parapet
  addLocalMesh(
    new THREE.BoxGeometry(depthX + 0.45, 0.72, widthZ + 0.45),
    goldTrimMat,
    0,
    totalH + 0.36,
    0
  );
  // Center risalit taller gold crown
  addLocalMesh(
    new THREE.BoxGeometry(bayDepthX + 0.45, 0.82, bayWidthZ + 0.45),
    goldTrimMat,
    frontX + bayDepthX * 0.5,
    totalH + 1.35 + 0.41,
    0
  );
  // Upper-floor horizontal teal cornice band (below top floor)
  const topFloorLedgeY = totalH - 4.1;
  addLocalMesh(
    new THREE.BoxGeometry(depthX + 0.7, 0.42, widthZ + 0.7),
    tealMat,
    0,
    topFloorLedgeY,
    0
  );
  // Bay cornice starts strictly outside main cornice at frontX + 0.35 -> zero coplanar overlap!
  const bayLedgeStartX = frontX + 0.35;
  const bayLedgeEndX = frontX + bayDepthX + 0.35;
  addLocalMesh(
    new THREE.BoxGeometry(bayLedgeEndX - bayLedgeStartX, 0.42, bayWidthZ + 0.6),
    tealMat,
    (bayLedgeStartX + bayLedgeEndX) * 0.5,
    topFloorLedgeY,
    0
  );

  // Circular limestone Art Deco medallions at the top front corners
  const medallionGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.28, 12);
  medallionGeo.rotateZ(Math.PI * 0.5);
  for (const sz of [-1, 1]) {
    addLocalMesh(medallionGeo, limestoneMat, frontX + 0.14, totalH - 1.1, sz * (widthZ * 0.5 - 1.3), false);
    addLocalMesh(medallionGeo, limestoneMat, frontX + bayDepthX + 0.14, totalH + 0.25, sz * (bayWidthZ * 0.5 - 1.0), false);
  }

  // 4. Signature Center Vertical Ornamental Relief Spine (cream limestone + terracotta filigree)
  addLocalMesh(
    new THREE.BoxGeometry(0.28, upperH + 3.2, 2.2),
    spineMat,
    frontX + bayDepthX + 0.08,
    podiumH - 2.6 + (upperH + 3.2) * 0.5,
    0,
    false
  );

  // 5. Recessed Front (+X) Windows, Top-Floor Arched Lunettes & Juliet Balconies
  const rand = createSeededRandom(198601);
  const floorYs = [6.2, 10.6, 14.5, 18.4, 22.3, 26.2]; // Floors 2..7
  const frontCols: Array<{ z: number; xOffset: number; isCenter: boolean }> = [
    { z: -widthZ * 0.39, xOffset: frontX, isCenter: false },
    { z: -3.2, xOffset: frontX + bayDepthX, isCenter: true },
    { z: 3.2, xOffset: frontX + bayDepthX, isCenter: true },
    { z: widthZ * 0.39, xOffset: frontX, isCenter: false },
  ];

  const winFrameGeo = new THREE.BoxGeometry(0.22, 2.55, 2.1);
  const winPaneGeo = new THREE.BoxGeometry(0.26, 2.25, 1.8);
  const lunetteGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.22, 12, 1, false, 0, Math.PI);
  lunetteGeo.rotateZ(Math.PI * 0.5);

  for (let fi = 0; fi < floorYs.length; fi++) {
    const fy = floorYs[fi];
    for (let ci = 0; ci < frontCols.length; ci++) {
      const col = frontCols[ci];
      const wx = col.xOffset;

      // On 3rd floor (fi === 2), real see-through windows are built by buildThirdFloorSuite;
      // still keep Juliet balconies & ornaments consistent with the facade rhythm!
      if (fi !== 2) {
        const lit = rand() < 0.52;
        addLocalMesh(winFrameGeo, darkBronzeMat, wx + 0.02, fy, col.z, false);
        addLocalMesh(winPaneGeo, lit ? litWindowMat : darkWindowMat, wx + 0.05, fy, col.z, false);
      }

      // Arched limestone Art Deco lunette above top-floor center windows
      if (fi === floorYs.length - 1 && col.isCenter) {
        addLocalMesh(lunetteGeo, limestoneMat, wx + 0.12, fy + 1.45, col.z, false);
      }

      // Decorative Juliet balconies on select windows (matching the reference photo)
      const hasBalcony =
        (fi === 0 && col.isCenter) ||
        (fi === 2 && ci === 1) ||
        (fi === 5 && !col.isCenter);

      if (hasBalcony) {
        const bMat = fi === 0 ? limestoneMat : goldTrimMat;
        addLocalMesh(new THREE.BoxGeometry(0.75, 0.16, 2.35), darkBronzeMat, wx + 0.36, fy - 1.28, col.z);
        // Side bars stop at wx + 0.66 so they meet the front bar (wx + 0.66..0.74) with zero overlap
        addLocalMesh(new THREE.BoxGeometry(0.66, 0.72, 0.08), bMat, wx + 0.33, fy - 0.88, col.z - 1.12, false);
        addLocalMesh(new THREE.BoxGeometry(0.66, 0.72, 0.08), bMat, wx + 0.33, fy - 0.88, col.z + 1.12, false);
        addLocalMesh(new THREE.BoxGeometry(0.08, 0.72, 2.32), bMat, wx + 0.70, fy - 0.88, col.z, false);
      }
    }
  }

  // Side facade windows (-Z and +Z walls)
  for (const side of [-1, 1]) {
    const sz = side * (widthZ * 0.5);
    for (const fy of floorYs) {
      for (let lx = -depthX * 0.36; lx <= depthX * 0.36; lx += 5.4) {
        const lit = rand() < 0.38;
        addLocalMesh(new THREE.BoxGeometry(2.0, 2.4, 0.22), darkBronzeMat, lx, fy, sz + side * 0.02, false);
        addLocalMesh(
          new THREE.BoxGeometry(1.72, 2.1, 0.26),
          lit ? litWindowMat : darkWindowMat,
          lx,
          fy,
          sz + side * 0.05,
          false
        );
      }
    }
  }

  // 6. Ground-Floor Raised "HEDERA" Café Terrace & Sloped Pale-Yellow Awning
  const terraceDepthX = 6.2;
  const terraceWidthZ = widthZ - 0.8;
  const terraceH = 0.66; // 3 walkable steps of 0.22m (<= 0.28m step-up)
  const terraceStartX = frontX + bayDepthX;
  const terraceCenterX = terraceStartX + terraceDepthX * 0.5;

  // Main raised terrace deck
  addLocalMesh(
    new THREE.BoxGeometry(terraceDepthX, terraceH, terraceWidthZ),
    [mosaicMat, mosaicMat, limestoneMat, limestoneMat, mosaicMat, mosaicMat],
    terraceCenterX,
    terraceH * 0.5,
    0,
    true,
    true
  );

  // Register walkable terrace deck collider
  ctx.colliders.push({
    minX: cx + terraceStartX,
    maxX: cx + terraceStartX + terraceDepthX,
    minY: baseY,
    maxY: baseY + terraceH,
    minZ: cz - terraceWidthZ * 0.5,
    maxZ: cz + terraceWidthZ * 0.5,
    tag: 'hedera-terrace',
  });

  // 3 Walkable central stone entrance steps (0.22m rise each, exact stepRun width -> zero Z-fighting)
  const stairWidthZ = 3.8;
  for (let s = 0; s < 3; s++) {
    const stepTop = (s + 1) * 0.22;
    const stepRun = 0.45;
    const sx = terraceStartX + terraceDepthX + (2 - s) * stepRun + stepRun * 0.5;
    addLocalMesh(
      new THREE.BoxGeometry(stepRun, stepTop, stairWidthZ),
      limestoneMat,
      sx,
      stepTop * 0.5,
      0,
      true,
      true
    );
    ctx.colliders.push({
      minX: cx + sx - stepRun * 0.5,
      maxX: cx + sx + stepRun * 0.5,
      minY: baseY,
      maxY: baseY + stepTop,
      minZ: cz - stairWidthZ * 0.5,
      maxZ: cz + stairWidthZ * 0.5,
      tag: 'hedera-step',
    });
  }

  // Decorative gold wrought-iron terrace railings (leaving central stair gap open!)
  const railH = 0.92;
  const frontRailX = terraceStartX + terraceDepthX - 0.14;
  const sideSpanZ = (terraceWidthZ - stairWidthZ) * 0.5;

  for (const side of [-1, 1]) {
    const segCenterZ = side * (stairWidthZ * 0.5 + sideSpanZ * 0.5);
    // Front railing top & bottom bars
    addLocalMesh(new THREE.BoxGeometry(0.1, 0.1, sideSpanZ), goldTrimMat, frontRailX, terraceH + railH, segCenterZ, false);
    addLocalMesh(new THREE.BoxGeometry(0.08, 0.55, sideSpanZ), goldTrimMat, frontRailX, terraceH + railH * 0.45, segCenterZ, false);

    // Side return railing (stops cleanly at frontRailX - 0.05 -> zero corner overlap)
    const sideRailLen = frontRailX - 0.05 - terraceStartX;
    addLocalMesh(
      new THREE.BoxGeometry(sideRailLen, 0.1, 0.1),
      goldTrimMat,
      terraceStartX + sideRailLen * 0.5,
      terraceH + railH,
      side * (terraceWidthZ * 0.5 - 0.12),
      false
    );

    // Front railing collider (so player enters cleanly via the central stairs)
    ctx.colliders.push({
      minX: cx + frontRailX - 0.15,
      maxX: cx + frontRailX + 0.15,
      minY: baseY + terraceH,
      maxY: baseY + terraceH + railH,
      minZ: cz + segCenterZ - sideSpanZ * 0.5,
      maxZ: cz + segCenterZ + sideSpanZ * 0.5,
      tag: 'hedera-railing',
    });
  }

  // Slender bronze awning support posts
  const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 3.1, 8);
  for (const pz of [-terraceWidthZ * 0.48, -stairWidthZ * 0.55, stairWidthZ * 0.55, terraceWidthZ * 0.48]) {
    addLocalMesh(postGeo, darkBronzeMat, frontRailX - 0.06, terraceH + 1.55, pz);
  }

  // Iconic sloped pale-yellow "HEDERA" canvas awning
  const awningLenX = terraceDepthX + 1.0;
  const awningSlopeGeo = new THREE.PlaneGeometry(terraceWidthZ + 0.6, awningLenX);
  // Orient so texture reads horizontally across the front (+X) slope facing Ocean Drive
  awningSlopeGeo.rotateX(-Math.PI * 0.5);
  awningSlopeGeo.rotateY(Math.PI * 0.5);

  const awningMesh = new THREE.Mesh(awningSlopeGeo, awningMat);
  awningMesh.position.set(terraceCenterX + 0.25, terraceH + 3.95, 0);
  awningMesh.rotation.z = -0.34; // Authentic downward front slope
  awningMesh.castShadow = true;
  awningMesh.receiveShadow = true;
  root.add(awningMesh);

  // Side triangular/box valance skirts on the awning
  const valanceMat = new THREE.MeshStandardMaterial({ color: 0xded77e, roughness: 0.88 });
  addLocalMesh(
    new THREE.BoxGeometry(0.12, 0.45, terraceWidthZ + 0.6),
    valanceMat,
    terraceStartX + terraceDepthX + 0.55,
    terraceH + 2.65,
    0,
    false
  );

  // Subtle glowing sconces beneath the awning (flanking the open lobby entrance)
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 8);
  for (const bz of [-8.5, -4.5, 4.5, 8.5]) {
    addLocalMesh(bulbGeo, warmBulbMat, terraceStartX + 0.45, terraceH + 3.45, bz, false);
  }

  // Wooden bistro tables & chairs under the awning
  const tableTopGeo = new THREE.BoxGeometry(1.1, 0.08, 1.1);
  const tableLegGeo = new THREE.CylinderGeometry(0.06, 0.14, 0.78, 8);
  const chairGeo = new THREE.BoxGeometry(0.45, 0.46, 0.45);
  const tableZs = [-8.5, -5.0, 5.0, 8.5];
  for (const tz of tableZs) {
    const tx = terraceCenterX + 0.1;
    addLocalMesh(tableTopGeo, woodMat, tx, terraceH + 0.82, tz);
    addLocalMesh(tableLegGeo, darkBronzeMat, tx, terraceH + 0.4, tz, false);
    addLocalMesh(chairGeo, woodMat, tx - 0.85, terraceH + 0.24, tz, false);
    addLocalMesh(chairGeo, woodMat, tx + 0.85, terraceH + 0.24, tz, false);
  }

  // Dedicated interior portal-culling groups (outer walls & windows stay on `root`)
  const lobbyInteriorGroup = new THREE.Group();
  lobbyInteriorGroup.name = 'HederaLobbyInterior';
  root.add(lobbyInteriorGroup);

  const floor3InteriorGroup = new THREE.Group();
  floor3InteriorGroup.name = 'HederaFloor3Interior';
  root.add(floor3InteriorGroup);

  // 7. Seamless Walkable Ground-Floor Art Deco Hotel Lobby (y = 0.66 .. 5.4)
  const lobbyDeps = {
    root,
    depthX,
    widthZ,
    frontX,
    bayDepthX,
    floorY: terraceH,
    ceilingY: lobbyTopY,
    limestoneMat,
    goldTrimMat,
    darkBronzeMat,
    woodMat,
    warmBulbMat,
    onEnterInteriorPhase: () => {
      activeMeshParent = lobbyInteriorGroup;
      lobbyDeps.root = lobbyInteriorGroup;
    },
    addLocalMesh,
    addLobbyBox,
  };
  buildWalkableLobby(lobbyDeps);
  activeMeshParent = root;

  // 8. Walkable 3rd Floor (3. Stock — Aufzug-Foyer, Flur, Safe Space 301 & Zimmer 302–304)
  const floor3Deps = {
    root,
    hotelCenterX: cx,
    hotelBaseY: baseY,
    hotelCenterZ: cz,
    depthX,
    widthZ,
    frontX,
    bayDepthX,
    floorY: floor3Y,
    ceilingY: floor3TopY,
    tealMat,
    limestoneMat,
    goldTrimMat,
    darkBronzeMat,
    woodMat,
    warmBulbMat,
    interactables: ctx.interactables,
    safeSpaceHooks: ctx.safeSpaceHooks,
    onEnterInteriorPhase: () => {
      activeMeshParent = floor3InteriorGroup;
      floor3Deps.root = floor3InteriorGroup;
    },
    addLocalMesh,
    addLobbyBox,
  };
  const safeSpace = buildThirdFloorSuite(floor3Deps);
  activeMeshParent = root;

  // Physical Art Deco finger-press call buttons between the twin brass elevators (Lobby & 3rd Floor)
  const elevatorButtons: PhysicalElevatorButton[] = [];
  const addElevatorCallButton = (
    id: 'hedera-lobby' | 'hedera-floor3',
    parent: THREE.Group,
    localFloorY: number,
    requiresHotelKey: boolean,
    targetPosition: THREE.Vector3,
    targetYaw: number
  ): void => {
    const wallInnerZ = -widthZ * 0.5 + 0.65;
    const panelZ = wallInnerZ + 0.06;
    const btnY = localFloorY + 1.28;

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.03), goldTrimMat);
    plate.position.set(0, btnY, panelZ);
    parent.add(plate);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x2cf6ff,
      emissive: 0x2cf6ff,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 12), ringMat);
    ring.position.set(0, btnY, panelZ + 0.018);
    parent.add(ring);

    const btnGeo = new THREE.CylinderGeometry(0.028, 0.03, 0.026, 10);
    btnGeo.rotateX(Math.PI * 0.5);
    const buttonMesh = new THREE.Mesh(btnGeo, warmBulbMat);
    const baseLocalZ = panelZ + 0.028;
    buttonMesh.position.set(0, btnY, baseLocalZ);
    parent.add(buttonMesh);

    elevatorButtons.push({
      id,
      worldPos: new THREE.Vector3(cx, baseY + btnY, cz + baseLocalZ + 0.012),
      buttonMesh,
      ringMat,
      baseLocalZ,
      requiresHotelKey,
      targetPosition,
      targetYaw,
    });
  };

  const floor3TargetPos = new THREE.Vector3(cx, baseY + floor3Y, cz - widthZ * 0.5 + 2.4);
  const lobbyTargetPos = new THREE.Vector3(cx, baseY + terraceH, cz - widthZ * 0.5 + 2.4);
  addElevatorCallButton('hedera-lobby', lobbyInteriorGroup, terraceH, true, floor3TargetPos, Math.PI);
  addElevatorCallButton('hedera-floor3', floor3InteriorGroup, floor3Y, false, lobbyTargetPos, Math.PI);

  // Register Reception Room-Rental Check-In & Elevator Interactables (Lobby <-> 3. Stock)
  ctx.interactables.push(
    {
      id: 'hedera-reception-checkin',
      label: '[F] Rezeption — Zimmer 301 mieten ($500) & Schlüssel erhalten',
      getLabel: () =>
        ctx.safeSpaceHooks?.hasHotelRoomKey()
          ? '[F] Rezeption — Schlüssel für Zimmer 301 aktiv'
          : '[F] Rezeption — Zimmer 301 mieten ($500) & Schlüssel erhalten',
      position: new THREE.Vector3(cx - 7.1, baseY + terraceH + 1.0, cz),
      radius: 3.5,
      onInteract: () => ctx.safeSpaceHooks?.onRentHotelRoom(),
    },
    {
      id: 'hedera-elevator-lobby',
      label: '[F] Aufzug — 3. Stock (Safe Space 301 & Zimmer)',
      getLabel: () =>
        ctx.safeSpaceHooks?.hasHotelRoomKey()
          ? '[F] Aufzug — 3. Stock (Safe Space 301 & Zimmer)'
          : '[F] Aufzug — 3. Stock (🔒 Schlüssel an der Rezeption mieten)',
      position: new THREE.Vector3(cx, baseY + terraceH + 1.0, cz - widthZ * 0.5 + 1.8),
      radius: 3.2,
      requiresHotelKey: true,
      targetPosition: new THREE.Vector3(cx, baseY + floor3Y, cz - widthZ * 0.5 + 2.4),
      targetYaw: Math.PI, // Facing south down the central 3rd-floor corridor
    },
    {
      id: 'hedera-elevator-floor3',
      label: '[F] Aufzug — Erdgeschoss (Lobby)',
      position: new THREE.Vector3(cx, baseY + floor3Y + 1.0, cz - widthZ * 0.5 + 1.8),
      radius: 3.2,
      targetPosition: new THREE.Vector3(cx, baseY + terraceH, cz - widthZ * 0.5 + 2.4),
      targetYaw: Math.PI, // Facing south into the grand lobby
    }
  );

  // 9. Populate Café Terrace, Lobby & Kitchen with Animated 1980s Staff & Guests
  const { npcs: animatedNpcs, waiter: animatedWaiter } = buildHotelCharacters(
    root,
    {
      terraceCenterX,
      terraceH,
      widthZ,
      floorY: terraceH,
    },
    lobbyInteriorGroup
  );

  // 10. Twin Tall Mexican Fan Palms framing the front sidewalk (as in reference photo)
  buildFrontPalms(root, terraceStartX + terraceDepthX + 2.2, 4.6);

  ctx.scene.add(root);

  // Solid building colliders for player below and above the 3rd floor
  ctx.colliders.push(
    {
      minX: cx - depthX * 0.5,
      maxX: cx + frontX + bayDepthX,
      minY: baseY + lobbyTopY,
      maxY: baseY + floor3Y,
      minZ: cz - widthZ * 0.5,
      maxZ: cz + widthZ * 0.5,
      tag: 'hedera-hotel-mid',
    },
    {
      minX: cx - depthX * 0.5,
      maxX: cx + frontX + bayDepthX,
      minY: baseY + floor3TopY,
      maxY: baseY + totalH + 2.2,
      minZ: cz - widthZ * 0.5,
      maxZ: cz + widthZ * 0.5,
      tag: 'hedera-hotel-upper',
    }
  );

  // Full solid footprint collider for vehicles (keeps cars outside terrace & lobby)
  const hotelMaxX = cx + terraceStartX + terraceDepthX + 1.2;
  ctx.solidVehicleColliders.push({
    minX: cx - depthX * 0.5,
    maxX: hotelMaxX,
    minY: baseY,
    maxY: baseY + totalH + 2.2,
    minZ: cz - widthZ * 0.5,
    maxZ: cz + widthZ * 0.5,
    tag: 'hedera-hotel-vehicle-solid',
  });

  ctx.zoneVolumes?.push({
    minX: cx - depthX * 0.5,
    maxX: hotelMaxX,
    minZ: cz - widthZ * 0.5,
    maxZ: cz + widthZ * 0.5,
    priority: 20,
    resolveName: (wx, wy, wz) => {
      const lx = wx - cx;
      const lz = wz - cz;
      if (wy >= baseY + floor3Y - 0.5) {
        if (Math.abs(lx) <= 2.6) return 'Hotel Hedera — 3. Stock (Flur)';
        if (lx > 2.6) {
          return lz < 0 ? 'Hotel Hedera — Safe Space (301)' : 'Hotel Hedera — Zimmer 302';
        }
        return lz < 0 ? 'Hotel Hedera — Zimmer 303' : 'Hotel Hedera — Zimmer 304';
      }
      if (lx < -10.8) {
        return lz < 0 ? 'Hotel Hedera — Büro' : 'Hotel Hedera — Küche';
      }
      return 'Hotel Hedera — Lobby';
    },
  });

  return {
    safeSpace,
    lobbyInteriorGroup,
    floor3InteriorGroup,
    elevatorButtons,
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      const nearHotel = dx * dx + dz * dz <= 72 * 72;
      if (nearHotel) {
        const lobbyVis = lobbyInteriorGroup.visible;
        for (let i = 0; i < animatedNpcs.length; i++) {
          const npc = animatedNpcs[i];
          if ((npc.isIndoor && !lobbyVis) || !npc.rig.shouldAnimateJoints) continue;
          npc.head.rotation.y = Math.sin(elapsed * npc.headSpeed + npc.phase) * npc.headAmp;
          npc.head.rotation.x = Math.sin(elapsed * (npc.headSpeed * 0.7) + npc.phase) * 0.06;
          if (npc.rightArm) {
            npc.rightArm.rotation.x =
              npc.baseArmX + Math.sin(elapsed * npc.armSpeed + npc.phase) * npc.armAmp;
          }
        }
        animatedWaiter.update(elapsed);
      }
      if (floor3InteriorGroup.visible) {
        safeSpace.update(elapsed, dt, playerPos);
      }
    },
  };
}

