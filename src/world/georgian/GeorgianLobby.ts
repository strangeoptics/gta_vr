import * as THREE from 'three';
import type { CameraZoneVolume, WorldInteractable, WorldZoneVolume } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import { createCharacter, type AnimatedCharacter } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  getGeorgianCreamStoneTexture,
  getGeorgianLobbyFloorTexture,
  getGeorgianLobbySignTexture,
  getGeorgianMuralTexture,
  getGeorgianTurquoiseStuccoTexture,
} from './GeorgianTextures';
import { GeorgianPianoController } from './GeorgianPiano';

export interface GeorgianLobbyLayout {
  cx: number;
  cz: number;
  frontX: number;
  baseY: number;
  depthX: number;
  widthZ: number;
  verandaY: number;
  lobbyCeilY: number;
  secondFloorElevatorTarget?: {
    position: THREE.Vector3;
    yaw: number;
  };
}

export interface GeorgianLobbyHandle {
  readonly piano: GeorgianPianoController;
  update(elapsed: number, dt?: number): void;
}

/**
 * Adds the grand black lacquer Art Deco Grand Piano on the North Lounge side,
 * with 25 physically depressible 3D piano keys and a VR-clickable music stand.
 */
function addGrandPiano(
  kit: WorldBuilder,
  pianoParent: THREE.Object3D,
  x: number,
  floorY: number,
  z: number,
  brassMat: THREE.Material,
  piano: GeorgianPianoController,
  interactables?: WorldInteractable[]
): void {
  const lacquerMat = getSolidMaterial(0x16171d, 0.22, 0.35);

  // Main piano body + curved tail extension
  kit.placeBoxOn(1.55, 0.34, 1.54, x, floorY + 0.72, z, lacquerMat, {
    collidePlayer: true,
    tag: 'georgian-piano-body',
  });
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.7, 0.7, 0.34, 14),
    lacquerMat,
    x - 0.58,
    floorY + 0.89,
    z - 0.16,
    { castShadow: true, tag: 'georgian-piano-tail' }
  );
  // Propped-open angled grand lid hinged along the back (-X) edge, clear of the front music stand!
  kit.addStaticGeometry(
    new THREE.BoxGeometry(1.18, 0.05, 1.46),
    lacquerMat,
    x - 0.22,
    floorY + 1.24,
    z,
    { rotZ: 0.26, castShadow: true, tag: 'georgian-piano-lid' }
  );
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6),
    brassMat,
    x + 0.26,
    floorY + 1.22,
    z + 0.56,
    { castShadow: false, tag: 'georgian-piano-prop' }
  );
  // Dark lacquer keybed rail beneath the 25 movable 3D keys
  kit.placeBoxOn(0.36, 0.05, 1.52, x + 0.88, floorY + 0.72, z, lacquerMat, {
    castShadow: false,
    tag: 'georgian-piano-keybed',
  });
  // Attach 25 individually animated 3D keys + VR laser-clickable Art Deco music stand!
  piano.attach3DKeyboard(pianoParent, x, floorY, z);

  // 3 tapered legs + brass pedal lyre
  for (const [lx, lz] of [
    [0.62, -0.58],
    [0.62, 0.58],
    [-0.95, -0.18],
  ]) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.05, 0.035, 0.72, 8),
      lacquerMat,
      x + lx,
      floorY + 0.36,
      z + lz,
      { castShadow: false, tag: 'georgian-piano-leg' }
    );
  }
  kit.placeBoxOn(0.08, 0.52, 0.26, x + 0.44, floorY + 0.14, z, brassMat, {
    castShadow: false,
    tag: 'georgian-piano-pedals',
  });
  // Piano bench
  kit.placeBoxOn(0.42, 0.48, 0.92, x + 1.36, floorY, z, lacquerMat, {
    collidePlayer: true,
    tag: 'georgian-piano-bench',
  });

  // Playable Grand Piano interaction ([F] Desktop overlay / [A] VR demo & direct hand play)
  interactables?.push({
    id: 'georgian-grand-piano',
    label: '[F] Klavier spielen — The Georgian Konzertflügel',
    position: new THREE.Vector3(x + 1.25, floorY + 0.9, z),
    radius: 2.35,
    onInteract: () => {
      piano.open();
    },
  });
}

/**
 * Adds the signature "The Georgian Room" Art Deco Cocktail Bar in the South wing of the lobby.
 */
function addGeorgianCocktailBar(
  kit: WorldBuilder,
  barCenterX: number,
  floorY: number,
  barWallZ: number,
  walnutMat: THREE.Material,
  creamMat: THREE.Material,
  brassMat: THREE.Material,
  velvetMat: THREE.Material,
  barGlowMat: THREE.Material,
  interactables?: WorldInteractable[]
): void {
  const barSignMat = createWallMaterial({
    map: getGeorgianLobbySignTexture('THE GEORGIAN ROOM', 'COCKTAILS · LOUNGE · 1933'),
    emissive: 0xffffff,
    emissiveMap: getGeorgianLobbySignTexture('THE GEORGIAN ROOM', 'COCKTAILS · LOUNGE · 1933'),
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });

  // Back-bar shelving unit flush against South lobby wall
  kit.placeBoxOn(6.2, 1.02, 0.65, barCenterX, floorY, barWallZ - 0.65, walnutMat, {
    collidePlayer: true,
    tag: 'georgian-backbar-base',
  });
  kit.placeBoxOn(6.2, 1.85, 0.34, barCenterX, floorY + 1.02, barWallZ - 0.52, walnutMat, {
    castShadow: false,
    tag: 'georgian-backbar-upper',
  });
  // Thin illuminated turquoise Art Deco bottle display strips
  for (const sy of [1.45, 2.02, 2.58]) {
    kit.addBox(5.6, 0.06, 0.08, barCenterX, floorY + sy, barWallZ - 0.72, barGlowMat, {
      castShadow: false,
      tag: 'georgian-bar-shelf-glow',
    });
  }
  // Colorful Art Deco liquor bottles along the back-bar shelves
  const bottleColors = [0x38bdf8, 0xf59e0b, 0x34d399, 0xf472b6, 0xfacc15];
  for (let i = 0; i < 12; i++) {
    const bx = barCenterX - 2.4 + i * 0.44;
    const by = i % 2 === 0 ? floorY + 1.62 : floorY + 2.19;
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.045, 0.055, 0.28, 8),
      getSolidMaterial(bottleColors[i % bottleColors.length], 0.22, 0.15),
      bx,
      by,
      barWallZ - 0.76,
      { castShadow: false, tag: 'georgian-bar-bottle' }
    );
  }
  // Illuminated "THE GEORGIAN ROOM" sign above the back bar
  kit.addBox(3.8, 0.92, 0.1, barCenterX, floorY + 3.48, barWallZ - 0.38, barSignMat, {
    castShadow: false,
    tag: 'georgian-bar-sign',
  });

  // Front walnut & brass cocktail bar counter
  const counterZ = barWallZ - 2.45;
  kit.placeBoxOn(5.8, 1.08, 0.78, barCenterX, floorY, counterZ, walnutMat, {
    collidePlayer: true,
    tag: 'georgian-bar-counter',
  });
  kit.placeBoxOn(6.0, 0.09, 0.94, barCenterX, floorY + 1.08, counterZ, creamMat, {
    castShadow: false,
    tag: 'georgian-bar-top',
  });
  // Brass footrail along the guest side of the bar
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.03, 0.03, 5.6, 8),
    brassMat,
    barCenterX,
    floorY + 0.22,
    counterZ - 0.52,
    { rotZ: Math.PI * 0.5, castShadow: false, tag: 'georgian-bar-footrail' }
  );

  // 4 Velvet & Brass Art Deco Bar Stools (with walkable sit interaction on middle stools)
  for (let i = 0; i < 4; i++) {
    const sx = barCenterX - 2.1 + i * 1.4;
    const sz = counterZ - 0.88;
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.2, 0.7, 8),
      brassMat,
      sx,
      floorY + 0.35,
      sz,
      { castShadow: false, tag: 'georgian-bar-stool-leg' }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12),
      velvetMat,
      sx,
      floorY + 0.74,
      sz,
      { castShadow: false, tag: 'georgian-bar-stool-seat' }
    );

    if (i === 1 || i === 2) {
      interactables?.push({
        id: `georgian-bar-stool-${i}`,
        label: '[F] Hinsetzen — The Georgian Room Bar',
        position: new THREE.Vector3(sx, floorY + 0.85, sz),
        radius: 1.85,
        seat: {
          seatPosition: new THREE.Vector3(sx, floorY + 0.22, sz),
          facingYaw: Math.PI, // Facing +Z toward the cocktail bar
          lateralHalfWidth: 0.25,
          exitPosition: new THREE.Vector3(sx, floorY, sz - 0.75),
        },
      });
    }
  }
}

/**
 * Builds the spacious, warmly illuminated, fully walkable Art Deco Lobby & Veranda
 * of The Georgian Hotel:
 * - Raised Ocean Drive veranda with bistro tables & central marble entrance staircase
 * - Wide-open brass Art Deco double doors
 * - 22 m × 18 m grand Art Deco lobby hall with self-lit warm cream & turquoise walls,
 *   coffered ceiling with warm cove-light strips, 3 tiered Art Deco chandeliers,
 *   4 fluted columns, grand curved reception desk, "The Georgian Room" cocktail bar,
 *   lacquered grand piano, framed 1930s coastal murals, twin brass elevator doors,
 *   interactive seating, and animated hotel staff & guests.
 */
export function buildGeorgianLobby(
  extKit: WorldBuilder,
  intKit: WorldBuilder,
  layout: GeorgianLobbyLayout,
  zoneVolumes?: WorldZoneVolume[],
  cameraZones?: CameraZoneVolume[],
  interactables?: WorldInteractable[]
): GeorgianLobbyHandle {
  let kit = extKit;
  const { cx, cz, frontX, baseY, depthX, widthZ, verandaY, lobbyCeilY } = layout;
  const shared = getSharedMaterials();

  // Exterior veranda materials
  const creamMat = createWallMaterial({ map: getGeorgianCreamStoneTexture(), roughness: 0.72 });
  const turquoiseMat = createWallMaterial({ map: getGeorgianTurquoiseStuccoTexture(), roughness: 0.74 });
  const darkTealMat = getSolidMaterial(0x1f4e52, 0.65, 0.08);
  const walnutMat = getSolidMaterial(0x4a2c1c, 0.56, 0.08);
  const brassMat = getSolidMaterial(0xd9a83c, 0.32, 0.7);

  // Warm softly self-lit Art Deco interior materials (emissiveIntensity <= 0.32 -> inviting without extra lights!)
  const floorMat = createWallMaterial({
    map: getGeorgianLobbyFloorTexture(),
    emissive: 0x3f3020,
    emissiveIntensity: 0.26,
    roughness: 0.36,
    metalness: 0.08,
  });
  const innerCreamWallMat = createWallMaterial({
    color: 0xf0e5d0,
    emissive: 0x4c3724,
    emissiveIntensity: 0.28,
    roughness: 0.7,
  });
  const innerTealWallMat = createWallMaterial({
    color: 0x3b8c90,
    emissive: 0x163a3e,
    emissiveIntensity: 0.26,
    roughness: 0.64,
  });
  const innerCeilMat = createWallMaterial({
    color: 0xf4ead6,
    emissive: 0x563f28,
    emissiveIntensity: 0.3,
    roughness: 0.74,
  });
  const carpetMat = createWallMaterial({
    color: 0x1e5a5e,
    emissive: 0x0d282c,
    emissiveIntensity: 0.22,
    roughness: 0.92,
  });
  const carpetGoldBorderMat = createWallMaterial({
    color: 0xd4a43a,
    emissive: 0x453210,
    emissiveIntensity: 0.24,
    roughness: 0.78,
  });
  const velvetTealMat = createWallMaterial({
    color: 0x2c7e82,
    emissive: 0x123236,
    emissiveIntensity: 0.22,
    roughness: 0.84,
  });
  const velvetCoralMat = createWallMaterial({
    color: 0xd46a76,
    emissive: 0x3c1b20,
    emissiveIntensity: 0.22,
    roughness: 0.84,
  });
  const warmBulbMat = createNeonMaterial(0xffd482, 1.55);
  const coveGlowMat = createNeonMaterial(0xffc970, 1.25);
  const barGlowMat = createNeonMaterial(0x4ef2f5, 1.3);

  const verandaH = verandaY - baseY; // 0.90 m
  const verandaDepth = 2.4;
  const verandaCenterX = frontX + verandaDepth * 0.5;
  const doorHalfW = 1.85; // Generous 3.7 m wide open Art Deco grand entrance!

  // 1. Raised Veranda Deck (frontX .. frontX + 2.4) spanning the facade
  kit.placeBoxOn(verandaDepth, verandaH, widthZ, verandaCenterX, baseY, cz, floorMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'georgian-veranda-deck',
  });
  // Cream marble edge trim along veranda front (split left & right of central stairs -> zero overlap)
  const stairHalfW = 1.88;
  const trimWingLen = widthZ * 0.5 - stairHalfW;
  for (const side of [-1, 1]) {
    kit.placeBoxOn(
      0.12,
      verandaH,
      trimWingLen,
      frontX + verandaDepth + 0.07,
      baseY,
      cz + side * (stairHalfW + trimWingLen * 0.5),
      creamMat,
      { castShadow: false, tag: 'georgian-veranda-trim' }
    );
  }

  // 2. Central Walkable Marble Entrance Staircase (climbs -X flush onto veranda)
  const stairsDepth = 1.9;
  kit.addStairs({
    x: frontX + verandaDepth + stairsDepth * 0.5,
    z: cz,
    climbDir: '-X',
    fromY: baseY,
    toY: verandaY,
    width: 3.7,
    totalDepth: stairsDepth,
    stepMat: creamMat,
    lipMat: brassMat,
    tag: 'georgian-entry-stairs',
  });

  // Low dark-teal masonry cheek walls flanking the central steps
  for (const side of [-1, 1]) {
    kit.placeBoxOn(
      stairsDepth + 0.04,
      verandaH + 0.24,
      0.32,
      frontX + verandaDepth + stairsDepth * 0.5 + 0.02,
      baseY,
      cz + side * 2.04,
      darkTealMat,
      { collidePlayer: true, cameraBlock: true, tag: 'georgian-stair-cheek' }
    );
    kit.placeBoxOn(
      0.36,
      0.08,
      0.38,
      frontX + verandaDepth + stairsDepth - 0.14,
      baseY + verandaH + 0.24,
      cz + side * 2.04,
      brassMat,
      { castShadow: false, tag: 'georgian-stair-cap' }
    );
  }

  // 3. Veranda French Windows & Wide-Open Brass Entry Archway along frontX
  const groundWallH = lobbyCeilY - verandaY;
  const wallThick = 0.55;
  const lobbyHalfZ = 11.2; // 22.4 m wide grand Art Deco lobby!
  const lobbyDepth = 18.0; // 18.0 m deep!
  const lobbyMinX = frontX - lobbyDepth;
  const lobbyCenterX = frontX - lobbyDepth * 0.5;

  const frontWingSpan = widthZ * 0.5 - doorHalfW;
  for (const side of [-1, 1]) {
    const wingCenterZ = cz + side * (doorHalfW + frontWingSpan * 0.5);
    kit.placeBoxOn(wallThick, 0.95, frontWingSpan, frontX - wallThick * 0.5, verandaY, wingCenterZ, creamMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'georgian-front-knee',
    });
    kit.placeBoxOn(wallThick, 0.95, frontWingSpan, frontX - wallThick * 0.5, lobbyCeilY - 0.95, wingCenterZ, creamMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'georgian-front-transom',
    });

    const glassH = groundWallH - 1.92;
    kit.placeBoxOn(0.08, glassH, frontWingSpan - 0.4, frontX - 0.28, verandaY + 0.96, wingCenterZ, shared.glass, {
      castShadow: false,
      collidePlayer: true,
      tag: 'georgian-veranda-glass',
    });

    const pilasterZs = [2.4, 5.6, 8.8, 12.0, 14.6];
    for (const pzOff of pilasterZs) {
      if (pzOff > widthZ * 0.5 - 0.22) continue;
      kit.placeBoxOn(0.16, groundWallH - 0.04, 0.42, frontX + 0.08, verandaY + 0.02, cz + side * pzOff, creamMat, {
        collidePlayer: true,
        cameraBlock: true,
        tag: 'georgian-veranda-pilaster',
      });
    }
  }

  // Brass Art Deco Entry Header + Propped-Open Double Doors + Warm Sconces
  kit.placeBoxOn(wallThick + 0.04, 0.65, doorHalfW * 2 - 0.02, frontX - wallThick * 0.5, lobbyCeilY - 0.65, cz, brassMat, {
    tag: 'georgian-door-header',
  });
  for (const side of [-1, 1]) {
    kit.placeBoxOn(1.05, 3.0, 0.08, frontX - 1.02, verandaY, cz + side * (doorHalfW - 0.14), brassMat, {
      castShadow: false,
      tag: 'georgian-open-door',
    });
    kit.addBox(0.14, 0.48, 0.16, frontX + 0.08, verandaY + 2.35, cz + side * (doorHalfW + 0.52), brassMat, {
      castShadow: false,
      tag: 'georgian-sconce-base',
    });
    kit.addBox(0.12, 0.32, 0.12, frontX + 0.15, verandaY + 2.4, cz + side * (doorHalfW + 0.52), warmBulbMat, {
      castShadow: false,
      tag: 'georgian-sconce-bulb',
    });
  }

  // 4. Grand Walkable Art Deco Lobby Floor, Coffered Ceiling & Perimeter Walls (zero Z-fighting)
  extKit.addInteriorSlab(
    lobbyDepth - 0.12,
    0.16,
    lobbyHalfZ * 2 - 0.12,
    lobbyCenterX,
    verandaY - 0.16,
    cz,
    floorMat,
    true,
    'georgian-lobby-floor'
  );
  extKit.addInteriorSlab(
    lobbyDepth - 0.12,
    0.18,
    lobbyHalfZ * 2 - 0.12,
    lobbyCenterX,
    lobbyCeilY - 0.18,
    cz,
    innerCeilMat,
    false,
    'georgian-lobby-ceil'
  );

  // Switch builder to culled lobby interior group for indoor furnishings, columns, bar & piano
  kit = intKit;

  // Grand Art Deco teal-and-gold entrance carpet runner (offset +0.02m via addFloorDecal -> zero Z-fight)
  kit.addFloorDecal(11.6, 3.6, frontX - 6.8, verandaY, cz, carpetGoldBorderMat);
  kit.addFloorDecal(11.2, 3.1, frontX - 6.8, verandaY + 0.008, cz, carpetMat);

  // Coffered Ceiling Beams & Warm Art Deco Cove Light Strips
  const coveY = lobbyCeilY - 0.24;
  for (const bx of [frontX - 4.5, frontX - 9.0, frontX - 13.5]) {
    kit.addBox(0.42, 0.22, lobbyHalfZ * 2 - 1.2, bx, lobbyCeilY - 0.3, cz, innerCreamWallMat, {
      castShadow: false,
      tag: 'georgian-ceil-beam',
    });
  }
  for (const side of [-1, 1]) {
    kit.addBox(lobbyDepth - 2.4, 0.07, 0.09, lobbyCenterX, coveY, cz + side * (lobbyHalfZ - 0.85), coveGlowMat, {
      castShadow: false,
      tag: 'georgian-cove-strip-ns',
    });
  }
  kit.addBox(0.09, 0.07, lobbyHalfZ * 2 - 2.2, lobbyMinX + 0.85, coveY, cz, coveGlowMat, {
    castShadow: false,
    tag: 'georgian-cove-strip-w',
  });

  // Solid West, North & South Lobby Walls (with wainscot teal lower paneling & warm cream upper walls)
  kit.placeBoxOn(0.55, groundWallH, lobbyHalfZ * 2 - 0.04, lobbyMinX + 0.28, verandaY, cz, innerCreamWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'georgian-lobby-west-wall',
  });
  kit.placeBoxOn(0.06, 1.35, lobbyHalfZ * 2 - 1.16, lobbyMinX + 0.59, verandaY, cz, innerTealWallMat, {
    castShadow: false,
    tag: 'georgian-lobby-west-wainscot',
  });
  kit.placeBoxOn(0.08, 0.07, lobbyHalfZ * 2 - 1.16, lobbyMinX + 0.6, verandaY + 1.35, cz, brassMat, {
    castShadow: false,
    tag: 'georgian-lobby-west-rail',
  });

  const innerWallLenX = lobbyDepth - wallThick - 0.58;
  const innerWallCenterX = lobbyMinX + 0.56 + innerWallLenX * 0.5;
  for (const side of [-1, 1]) {
    kit.placeBoxOn(
      innerWallLenX,
      groundWallH,
      0.55,
      innerWallCenterX,
      verandaY,
      cz + side * (lobbyHalfZ - 0.28),
      innerCreamWallMat,
      { collidePlayer: true, cameraBlock: true, tag: 'georgian-lobby-side-wall' }
    );
    kit.placeBoxOn(
      innerWallLenX - 0.08,
      1.35,
      0.06,
      innerWallCenterX,
      verandaY,
      cz + side * (lobbyHalfZ - 0.59),
      innerTealWallMat,
      { castShadow: false, tag: 'georgian-lobby-side-wainscot' }
    );
    kit.placeBoxOn(
      innerWallLenX - 0.08,
      0.07,
      0.08,
      innerWallCenterX,
      verandaY + 1.35,
      cz + side * (lobbyHalfZ - 0.6),
      brassMat,
      { castShadow: false, tag: 'georgian-lobby-side-rail' }
    );
  }

  // Solid back-of-house ground-floor mass behind & beside the lobby (strictly outside lobby -> zero Z-fight)
  const backMassDepth = depthX - lobbyDepth - 0.04;
  if (backMassDepth > 0.5) {
    extKit.placeBoxOn(
      backMassDepth,
      lobbyCeilY - baseY,
      widthZ,
      cx - depthX * 0.5 + backMassDepth * 0.5,
      baseY,
      cz,
      turquoiseMat,
      { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'georgian-back-mass' }
    );
  }
  const sideWingMassZ = widthZ * 0.5 - lobbyHalfZ - 0.04;
  const sideWingDepthX = lobbyDepth - wallThick - 0.08;
  if (sideWingMassZ > 0.5) {
    for (const side of [-1, 1]) {
      extKit.placeBoxOn(
        sideWingDepthX,
        lobbyCeilY - baseY,
        sideWingMassZ,
        lobbyMinX + sideWingDepthX * 0.5,
        baseY,
        cz + side * (lobbyHalfZ + 0.04 + sideWingMassZ * 0.5),
        turquoiseMat,
        { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'georgian-side-mass' }
      );
    }
  }

  // 5. Four Fluted Art Deco Lobby Columns with Brass Plinths & Illuminated Capitals
  for (const colX of [frontX - 5.2, frontX - 11.4]) {
    for (const side of [-1, 1]) {
      const colZ = cz + side * 4.4;
      kit.placeBoxOn(0.68, 0.34, 0.68, colX, verandaY, colZ, darkTealMat, {
        collidePlayer: true,
        tag: 'georgian-col-base',
      });
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.28, 0.32, groundWallH - 0.85, 12),
        innerCreamWallMat,
        colX,
        verandaY + 0.34 + (groundWallH - 0.85) * 0.5,
        colZ,
        { castShadow: false, tag: 'georgian-col-shaft' }
      );
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.4, 0.3, 0.24, 12),
        brassMat,
        colX,
        lobbyCeilY - 0.42,
        colZ,
        { castShadow: false, tag: 'georgian-col-cap' }
      );
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.36, 0.36, 0.07, 12),
        warmBulbMat,
        colX,
        lobbyCeilY - 0.56,
        colZ,
        { castShadow: false, tag: 'georgian-col-ring' }
      );
    }
  }

  // 6. Grand Art Deco Reception Desk & Illuminated Key-Cubby Wall (West Side)
  const deskX = lobbyMinX + 3.1;
  kit.placeBoxOn(0.95, 1.1, 6.0, deskX, verandaY, cz, walnutMat, {
    collidePlayer: true,
    tag: 'georgian-reception-desk',
  });
  kit.placeBoxOn(1.08, 0.09, 6.18, deskX, verandaY + 1.1, cz, innerCreamWallMat, {
    castShadow: false,
    tag: 'georgian-reception-top',
  });
  // Fluted brass Art Deco vertical ribs along the front of the reception counter
  for (let rz = -2.4; rz <= 2.4; rz += 0.6) {
    kit.placeBoxOn(0.06, 0.86, 0.06, deskX + 0.5, verandaY + 0.12, cz + rz, brassMat, {
      castShadow: false,
      tag: 'georgian-desk-flute',
    });
  }
  // Twin brass Art Deco banker/desk lamps on the reception counter
  for (const lz of [-2.1, 2.1]) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.06, 0.1, 0.32, 8),
      brassMat,
      deskX + 0.12,
      verandaY + 1.34,
      cz + lz,
      { castShadow: false, tag: 'georgian-desk-lamp-stem' }
    );
    kit.addStaticGeometry(
      new THREE.SphereGeometry(0.14, 10, 8),
      warmBulbMat,
      deskX + 0.12,
      verandaY + 1.54,
      cz + lz,
      { castShadow: false, tag: 'georgian-desk-lamp-globe' }
    );
  }
  // Vintage key-cubby cabinet & illuminated "THE GEORGIAN · REZEPTION" sign on the West wall
  kit.placeBoxOn(0.24, 2.1, 4.4, lobbyMinX + 0.74, verandaY + 1.12, cz, walnutMat, {
    castShadow: false,
    tag: 'georgian-key-rack',
  });
  const receptionSignMat = createWallMaterial({
    map: getGeorgianLobbySignTexture('the GEORGIAN', 'REZEPTION · CONCIERGE · 1933'),
    emissive: 0xffffff,
    emissiveMap: getGeorgianLobbySignTexture('the GEORGIAN', 'REZEPTION · CONCIERGE · 1933'),
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });
  kit.addBox(0.1, 0.96, 4.2, lobbyMinX + 0.68, verandaY + 3.68, cz, receptionSignMat, {
    castShadow: false,
    tag: 'georgian-reception-sign',
  });

  // Framed 1930s Coastal Art Deco Murals flanking the Reception & North/South walls
  const muralMat0 = createWallMaterial({
    map: getGeorgianMuralTexture(0),
    emissive: 0xffffff,
    emissiveMap: getGeorgianMuralTexture(0),
    emissiveIntensity: 0.24,
    roughness: 0.45,
  });
  const muralMat1 = createWallMaterial({
    map: getGeorgianMuralTexture(1),
    emissive: 0xffffff,
    emissiveMap: getGeorgianMuralTexture(1),
    emissiveIntensity: 0.24,
    roughness: 0.45,
  });
  kit.addBox(0.08, 2.2, 1.5, lobbyMinX + 0.66, verandaY + 2.65, cz - 6.6, muralMat0, {
    castShadow: false,
    tag: 'georgian-mural-w1',
  });
  kit.addBox(0.08, 2.2, 1.5, lobbyMinX + 0.66, verandaY + 2.65, cz + 6.6, muralMat1, {
    castShadow: false,
    tag: 'georgian-mural-w2',
  });

  // 7. Three Tiered Art Deco Brass & Frosted-Glass Chandeliers along the Central Axis
  for (const chX of [frontX - 3.6, frontX - 8.2, frontX - 12.8]) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8),
      brassMat,
      chX,
      lobbyCeilY - 0.62,
      cz,
      { castShadow: false, tag: 'georgian-chandelier-rod' }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.68, 0.48, 0.22, 14),
      brassMat,
      chX,
      lobbyCeilY - 1.08,
      cz,
      { castShadow: false, tag: 'georgian-chandelier-tier1' }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.42, 0.26, 0.24, 12),
      warmBulbMat,
      chX,
      lobbyCeilY - 1.28,
      cz,
      { castShadow: false, tag: 'georgian-chandelier-tier2' }
    );
  }

  // 8. Twin Brass Art Deco Elevator Doors + Floor-Indicator Dials (North Wall)
  const lobbyElevCenterX = frontX - 13.0;
  const lobbyElevZ = cz - lobbyHalfZ + 0.62;
  for (const exOff of [-1.45, 1.45]) {
    const ex = lobbyElevCenterX + exOff;
    kit.placeBoxOn(1.85, 2.65, 0.14, ex, verandaY, lobbyElevZ, brassMat, {
      castShadow: false,
      tag: 'georgian-elevator-door',
    });
    kit.placeBoxOn(0.06, 2.55, 0.18, ex, verandaY + 0.04, lobbyElevZ + 0.02, darkTealMat, {
      castShadow: false,
      tag: 'georgian-elevator-seam',
    });
    // Semicircular brass Art Deco floor-indicator dial above each elevator
    const dialGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.08, 14, 1, false, 0, Math.PI);
    dialGeo.rotateX(Math.PI * 0.5);
    kit.addStaticGeometry(dialGeo, brassMat, ex, verandaY + 2.86, lobbyElevZ + 0.04, {
      castShadow: false,
      tag: 'georgian-elevator-dial',
    });
  }

  // Working Elevator Interactable up to the 2nd Floor ("2. Stock — Flur & Zimmer")
  if (layout.secondFloorElevatorTarget) {
    interactables?.push({
      id: 'georgian-elevator-up',
      label: '[F] Aufzug — 2. Stock (Flur & Zimmer)',
      position: new THREE.Vector3(lobbyElevCenterX, verandaY + 1.2, lobbyElevZ + 0.9),
      radius: 2.4,
      targetPosition: layout.secondFloorElevatorTarget.position,
      targetYaw: layout.secondFloorElevatorTarget.yaw,
    });
  }

  // 9. South Wing: "The Georgian Room" Art Deco Cocktail Bar
  addGeorgianCocktailBar(
    kit,
    frontX - 9.2,
    verandaY,
    cz + lobbyHalfZ - 0.28,
    walnutMat,
    innerCreamWallMat,
    brassMat,
    velvetCoralMat,
    barGlowMat,
    interactables
  );

  // 10. North Wing: Playable Grand Piano Salon & Plush Velvet Art Deco Lounge Seating
  const piano = new GeorgianPianoController();
  addGrandPiano(kit, intKit.group, frontX - 7.8, verandaY, cz - 7.8, brassMat, piano, interactables);

  // Plush Art Deco Lounge Sofas & Marble Coffee Table near the North-East panoramic window
  const loungeX = frontX - 3.6;
  const loungeZ = cz - 7.8;
  kit.placeBoxOn(2.8, 0.45, 0.94, loungeX, verandaY, loungeZ - 1.4, velvetTealMat, {
    collidePlayer: true,
    tag: 'georgian-lounge-sofa-n',
  });
  kit.placeBoxOn(2.8, 0.56, 0.22, loungeX, verandaY + 0.45, loungeZ - 1.76, velvetTealMat, {
    castShadow: false,
    tag: 'georgian-lounge-sofa-n-back',
  });
  kit.placeBoxOn(2.8, 0.45, 0.94, loungeX, verandaY, loungeZ + 1.4, velvetCoralMat, {
    collidePlayer: true,
    tag: 'georgian-lounge-sofa-s',
  });
  kit.placeBoxOn(2.8, 0.56, 0.22, loungeX, verandaY + 0.45, loungeZ + 1.76, velvetCoralMat, {
    castShadow: false,
    tag: 'georgian-lounge-sofa-s-back',
  });
  // Round marble & brass cocktail table between the sofas
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.56, 0.56, 0.06, 14),
    innerCreamWallMat,
    loungeX,
    verandaY + 0.46,
    loungeZ,
    { castShadow: false, tag: 'georgian-coffee-table' }
  );
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.08, 0.24, 0.44, 8),
    brassMat,
    loungeX,
    verandaY + 0.22,
    loungeZ,
    { castShadow: false, tag: 'georgian-coffee-pedestal' }
  );
  // Sit-down interactable on the turquoise Art Deco lounge sofa
  interactables?.push({
    id: 'georgian-lounge-sofa',
    label: '[F] Hinsetzen — Georgian Lounge Sofa',
    position: new THREE.Vector3(loungeX, verandaY + 0.65, loungeZ - 1.2),
    radius: 2.0,
    seat: {
      seatPosition: new THREE.Vector3(loungeX, verandaY, loungeZ - 1.32),
      facingYaw: Math.PI, // Facing +Z toward lobby & table
      lateralHalfWidth: 0.75,
      exitPosition: new THREE.Vector3(loungeX, verandaY, loungeZ - 0.55),
    },
  });

  // Vintage brass luggage cart near the lobby entrance
  const cartX = frontX - 2.9;
  const cartZ = cz + 3.4;
  kit.placeBoxOn(0.76, 0.14, 1.18, cartX, verandaY + 0.08, cartZ, brassMat, {
    collidePlayer: true,
    tag: 'georgian-luggage-cart',
  });
  kit.placeBoxOn(0.44, 0.34, 0.62, cartX, verandaY + 0.22, cartZ, walnutMat, {
    castShadow: false,
    tag: 'georgian-suitcase',
  });

  // Outdoor Veranda Café Bistro Tables (under the black-and-white striped awning!)
  for (const side of [-1, 1]) {
    for (const tz of [4.4, 8.4, 12.2]) {
      const bz = cz + side * tz;
      const bx = frontX + 1.25;
      extKit.addStaticGeometry(
        new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12),
        creamMat,
        bx,
        verandaY + 0.76,
        bz,
        { castShadow: true, tag: 'georgian-veranda-table' }
      );
      extKit.addStaticGeometry(
        new THREE.CylinderGeometry(0.05, 0.22, 0.74, 8),
        brassMat,
        bx,
        verandaY + 0.37,
        bz,
        { castShadow: false, tag: 'georgian-veranda-table-leg' }
      );
      extKit.addCollider({
        minX: bx - 0.45,
        maxX: bx + 0.45,
        minY: verandaY,
        maxY: verandaY + 0.85,
        minZ: bz - 0.45,
        maxZ: bz + 0.45,
        tag: 'georgian-veranda-table',
      });
    }
  }

  // 11. Animated Georgian Hotel Staff & Guests (4 indoor on `intKit.group`, 1 veranda guest on `extKit.group`)
  const indoorNpcs: AnimatedCharacter[] = [
    // Receptionist behind the grand front desk
    createCharacter(intKit.group, {
      x: deskX - 1.05,
      y: verandaY,
      z: cz,
      yaw: Math.PI * 0.5,
      shirtHex: 0x1e5c60,
      accentHex: 0xd9a83c,
      pantsHex: 0x1c1e26,
      skinHex: 0xdca482,
      hairHex: 0x2c1c14,
      hairStyle: 'ponytail',
      bodyType: 'female',
      behavior: 'idleCounter',
      counterArmPose: true,
      phase: 0.7,
    }),
    // Bartender behind "The Georgian Room" cocktail bar
    createCharacter(intKit.group, {
      x: frontX - 9.2,
      y: verandaY,
      z: cz + lobbyHalfZ - 1.75,
      yaw: 0,
      shirtHex: 0xf6f2e8,
      accentHex: 0x1e5c60,
      pantsHex: 0x181a22,
      skinHex: 0xd49a76,
      hairHex: 0x221712,
      hairStyle: 'short',
      behavior: 'idleCounter',
      counterArmPose: true,
      phase: 1.4,
    }),
    // Bellhop welcoming guests near the brass entryway
    createCharacter(intKit.group, {
      x: frontX - 2.1,
      y: verandaY,
      z: cz - 2.9,
      yaw: Math.PI * 0.35,
      shirtHex: 0x246b70,
      accentHex: 0xd9a83c,
      pantsHex: 0x181c24,
      skinHex: 0xc98b66,
      hairHex: 0x1e1612,
      hairStyle: 'short',
      behavior: 'idleStanding',
      phase: 2.1,
    }),
    // Cocktail Lounge guest chatting near the bar
    createCharacter(intKit.group, {
      x: frontX - 7.1,
      y: verandaY,
      z: cz + lobbyHalfZ - 4.3,
      yaw: Math.PI * 0.85,
      shirtHex: 0xe67a8a,
      pantsHex: 0x282636,
      skinHex: 0xe0ae8c,
      hairHex: 0x4b2f1c,
      hairStyle: 'long',
      bodyType: 'female',
      behavior: 'idleStanding',
      phase: 2.9,
    }),
  ];
  // Veranda guest enjoying the Ocean Drive view (stays visible outdoors)
  const verandaGuest = createCharacter(extKit.group, {
    x: frontX + 1.25,
    y: verandaY,
    z: cz + 5.2,
    yaw: Math.PI * 0.5,
    shirtHex: 0xf4e8d2,
    pantsHex: 0x2b3c54,
    skinHex: 0xe2b08d,
    hairHex: 0x5c3c22,
    hairStyle: 'wavy',
    hasGlasses: true,
    behavior: 'idleStanding',
    phase: 3.4,
  });

  // 12. Zone & Camera Volumes
  zoneVolumes?.push(
    {
      minX: lobbyMinX,
      maxX: frontX,
      minZ: cz - lobbyHalfZ,
      maxZ: cz + lobbyHalfZ,
      priority: 30,
      resolveName: () => 'The Georgian Hotel — Lobby',
    },
    {
      minX: frontX,
      maxX: frontX + 5.2,
      minZ: cz - widthZ * 0.5 - 1.5,
      maxZ: cz + widthZ * 0.5 + 1.5,
      priority: 22,
      resolveName: () => 'The Georgian Hotel — Veranda',
    }
  );

  cameraZones?.push({
    id: 'georgian-lobby',
    minX: lobbyMinX,
    maxX: frontX,
    minZ: cz - lobbyHalfZ,
    maxZ: cz + lobbyHalfZ,
    maxPlayerY: lobbyCeilY,
    distance: 3.3,
    height: 1.58,
    maxCamY: lobbyCeilY - 0.42,
    yLift: 0.24,
    blendSpeed: 7.0,
    minClipDist: 1.1,
    clipPad: 0.28,
  });

  return {
    piano,
    update(elapsed: number, dt = 0.016): void {
      verandaGuest.update(elapsed);
      if (!intKit.group.visible) return;
      piano.update3D(dt);
      for (let i = 0; i < indoorNpcs.length; i++) {
        indoorNpcs[i].update(elapsed);
      }
    },
  };
}
