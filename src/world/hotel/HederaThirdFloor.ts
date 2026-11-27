import * as THREE from 'three';
import type { SafeSpaceHooks, WorldInteractable } from '../../types';
import { buildSafeSpaceRoom301, type SafeSpaceHandle } from '../SafeSpaceRoom';
import type { LobbyBuildDeps } from './HederaLobby';
import { createLobbySignTexture } from './HederaTextures';

export interface ThirdFloorDeps extends LobbyBuildDeps {
  hotelCenterX: number;
  hotelBaseY: number;
  hotelCenterZ: number;
  tealMat: THREE.MeshStandardMaterial;
  interactables: WorldInteractable[];
  safeSpaceHooks?: SafeSpaceHooks;
}

/**
 * Walkable 3rd Floor (3. Stock):
 * - Central North-South corridor (x ∈ [-2.6, +2.6]) starting at the twin brass elevators
 * - Zimmer 301 (East-North): Player's Safe Space (Wardrobe + Real-Time Mirror, Gun Cabinet, GTA News TV, Save Bed)
 * - Zimmer 302 (East-South): Ocean-View hotel room
 * - Zimmer 303 & 304 (West): City-View hotel rooms
 */
export function buildThirdFloorSuite(d: ThirdFloorDeps): SafeSpaceHandle {
  const { depthX, widthZ, frontX, floorY, ceilingY } = d;
  const clearH = ceilingY - floorY; // 4.0m
  const wallT = 0.55;
  const frontWallX = frontX - wallT * 0.5;
  const hallHalfW = 2.6; // Central corridor x ∈ [-2.6, +2.6] (5.2m wide for 3rd-person camera)

  // Interior materials (warm self-lit <= 0.32 emissive, zero extra Three.js lights)
  const hallCarpetMat = new THREE.MeshStandardMaterial({
    color: 0x245e5b,
    emissive: 0x0d2624,
    emissiveIntensity: 0.24,
    roughness: 0.9,
  });
  const suiteFloorMat = new THREE.MeshStandardMaterial({
    color: 0xc9a378,
    emissive: 0x3b2c1d,
    emissiveIntensity: 0.24,
    roughness: 0.65,
  });
  const wallCreamMat = new THREE.MeshStandardMaterial({
    color: 0xebe0ca,
    emissive: 0x453223,
    emissiveIntensity: 0.28,
    roughness: 0.75,
  });
  const wallPastelTealMat = new THREE.MeshStandardMaterial({
    color: 0x5baea5,
    emissive: 0x1a3834,
    emissiveIntensity: 0.24,
    roughness: 0.72,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    emissive: 0x4f3b28,
    emissiveIntensity: 0.30,
    roughness: 0.78,
  });
  const beddingMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe6,
    emissive: 0x3d3026,
    emissiveIntensity: 0.22,
    roughness: 0.85,
  });
  const coralAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe36b82,
    emissive: 0x3a1820,
    emissiveIntensity: 0.22,
    roughness: 0.82,
  });
  const mintAccentMat = new THREE.MeshStandardMaterial({
    color: 0x3fa89e,
    emissive: 0x123330,
    emissiveIntensity: 0.22,
    roughness: 0.82,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbde8f5,
    roughness: 0.08,
    metalness: 0.18,
    transparent: true,
    opacity: 0.22,
  });
  const tvScreenMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x2cf6ff,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const floorSignMat = new THREE.MeshStandardMaterial({
    map: createLobbySignTexture('3. STOCK', 'ZIMMER 301 – 304'),
    emissive: 0xffffff,
    emissiveMap: createLobbySignTexture('3. STOCK', 'ZIMMER 301 – 304'),
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });

  const makeRoomPlaqueMat = (num: string, sub: string): THREE.MeshStandardMaterial => {
    const tex = createLobbySignTexture(num, sub);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.34,
      roughness: 0.4,
    });
  };

  // 1. Walkable 3rd Floor Slab & Ceiling Slab (inset 0.25m inside exterior walls -> zero exterior Z-fighting!)
  const floorSlab = d.addLobbyBox(
    depthX - 0.5,
    0.24,
    widthZ - 0.5,
    0,
    floorY - 0.12,
    0,
    [d.tealMat, d.tealMat, suiteFloorMat, d.tealMat, d.tealMat, d.tealMat],
    true,
    false,
    true,
    'hedera-floor3-slab'
  );
  floorSlab.receiveShadow = false;

  const ceilSlab = d.addLobbyBox(
    depthX - 0.5,
    0.24,
    widthZ - 0.5,
    0,
    ceilingY - 0.12,
    0,
    ceilingMat,
    false,
    false,
    true
  );
  ceilSlab.receiveShadow = false;

  // Central North-South corridor carpet runner (raised 2.5cm to prevent Z-fighting)
  const runner = d.addLocalMesh(
    new THREE.BoxGeometry(hallHalfW * 2 - 0.5, 0.025, widthZ - 1.6),
    hallCarpetMat,
    0,
    floorY + 0.025,
    0,
    false
  );
  runner.receiveShadow = false;

  // 2. Exterior Perimeter Walls of 3rd Floor (teal outside, cream inside; North/South sit strictly between Back & Front walls!)
  const f3SideLenX = depthX - wallT * 2;
  // Back wall (-X)
  d.addLobbyBox(
    wallT,
    clearH,
    widthZ,
    -depthX * 0.5 + wallT * 0.5,
    floorY + clearH * 0.5,
    0,
    [wallCreamMat, d.tealMat, d.tealMat, d.tealMat, d.tealMat, d.tealMat],
    true,
    true,
    true,
    'hedera-f3-wall-back'
  );
  // North wall (-Z)
  d.addLobbyBox(
    f3SideLenX,
    clearH,
    wallT,
    0,
    floorY + clearH * 0.5,
    -widthZ * 0.5 + wallT * 0.5,
    [d.tealMat, d.tealMat, d.tealMat, d.tealMat, wallCreamMat, d.tealMat],
    true,
    true,
    true,
    'hedera-f3-wall-north'
  );
  // South wall (+Z)
  d.addLobbyBox(
    f3SideLenX,
    clearH,
    wallT,
    0,
    floorY + clearH * 0.5,
    widthZ * 0.5 - wallT * 0.5,
    [d.tealMat, d.tealMat, d.tealMat, d.tealMat, d.tealMat, wallCreamMat],
    true,
    true,
    true,
    'hedera-f3-wall-south'
  );

  // Front Ocean-Facing Wall (+X) matching the EXACT 4-column Art Deco facade & protruding central bay!
  // Window positions match frontCols: z = -10.14 (wing), -3.2 (bay), +3.2 (bay), +10.14 (wing), size 2.1m x 2.55m centered at y = 14.5
  const bayHalfZ = widthZ * 0.27; // 7.02m (matches bayWidthZ = widthZ * 0.54)
  const bayWallX = frontX + d.bayDepthX - wallT * 0.5;
  const winW = 2.1;
  const winHalfW = winW * 0.5;
  const winCenterY = 14.5;
  const winH = 2.55;
  const winBotY = winCenterY - winH * 0.5; // 13.225
  const winTopY = winCenterY + winH * 0.5; // 15.775

  const addFrontPier = (wx: number, z0: number, z1: number, tag: string): void => {
    const span = z1 - z0;
    if (span <= 0.05) return;
    d.addLobbyBox(
      wallT,
      clearH,
      span,
      wx,
      floorY + clearH * 0.5,
      (z0 + z1) * 0.5,
      [d.tealMat, wallCreamMat, d.tealMat, d.tealMat, d.tealMat, d.tealMat],
      true,
      true,
      true,
      tag
    );
  };

  const addRealArtDecoWindow = (wx: number, zCenter: number, tag: string): void => {
    const sillH = winBotY - floorY;
    const headH = ceilingY - winTopY;

    // Wall sill below window
    d.addLobbyBox(
      wallT,
      sillH,
      winW,
      wx,
      floorY + sillH * 0.5,
      zCenter,
      [d.tealMat, wallCreamMat, d.goldTrimMat, d.tealMat, d.tealMat, d.tealMat],
      true,
      true,
      true,
      `${tag}-sill`
    );
    // Wall header above window
    d.addLobbyBox(
      wallT,
      headH,
      winW,
      wx,
      winTopY + headH * 0.5,
      zCenter,
      [d.tealMat, wallCreamMat, d.tealMat, d.tealMat, d.tealMat, d.tealMat],
      true,
      true,
      true,
      `${tag}-top`
    );
    // Real see-through glass pane + safety barrier
    d.addLobbyBox(
      0.08,
      winH,
      winW,
      wx,
      winCenterY,
      zCenter,
      glassMat,
      true,
      false,
      false,
      `${tag}-glass`
    );
    // Matching dark-bronze Art Deco casement outer frame & cross mullions (non-overlapping corners)
    const frameX = wx + wallT * 0.5 - 0.06;
    d.addLocalMesh(new THREE.BoxGeometry(0.18, 0.14, winW + 0.08), d.darkBronzeMat, frameX, winBotY + 0.07, zCenter, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.18, 0.14, winW + 0.08), d.darkBronzeMat, frameX, winTopY - 0.07, zCenter, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.18, winH - 0.28, 0.14), d.darkBronzeMat, frameX, winCenterY, zCenter - winHalfW + 0.07, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.18, winH - 0.28, 0.14), d.darkBronzeMat, frameX, winCenterY, zCenter + winHalfW - 0.07, false);
    // Cross mullions matching createWindowGlassTextures()
    d.addLocalMesh(new THREE.BoxGeometry(0.14, winH - 0.28, 0.09), d.darkBronzeMat, frameX - 0.01, winCenterY, zCenter, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.14, 0.09, winW - 0.28), d.darkBronzeMat, frameX + 0.01, winCenterY + 0.32, zCenter, false);

    // Subtle coral side drapes inside the room
    d.addLocalMesh(new THREE.BoxGeometry(0.18, winH + 0.2, 0.24), coralAccentMat, wx - wallT * 0.5 - 0.08, winCenterY, zCenter - winHalfW + 0.12, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.18, winH + 0.2, 0.24), coralAccentMat, wx - wallT * 0.5 - 0.08, winCenterY, zCenter + winHalfW - 0.12, false);
  };

  // Floor & ceiling extensions inside the protruding central bay (inset 0.25m from outer bay walls -> zero exterior Z-fighting!)
  const baySlabMinX = frontX - 0.25;
  const baySlabMaxX = frontX + d.bayDepthX - 0.25;
  const baySlabW = baySlabMaxX - baySlabMinX;
  const bayFloor = d.addLobbyBox(
    baySlabW,
    0.24,
    bayHalfZ * 2 - 0.5,
    (baySlabMinX + baySlabMaxX) * 0.5,
    floorY - 0.12,
    0,
    [d.tealMat, d.tealMat, suiteFloorMat, d.tealMat, d.tealMat, d.tealMat],
    true,
    false,
    true,
    'hedera-f3-bay-floor'
  );
  bayFloor.receiveShadow = false;
  const bayCeil = d.addLobbyBox(
    baySlabW,
    0.24,
    bayHalfZ * 2 - 0.5,
    (baySlabMinX + baySlabMaxX) * 0.5,
    ceilingY - 0.12,
    0,
    ceilingMat,
    false,
    false,
    true
  );
  bayCeil.receiveShadow = false;

  // Protruding central bay side return walls (strictly between frontX and bayWallX - wallT/2 -> zero corner overlap!)
  const bayReturnMinX = frontX;
  const bayReturnMaxX = bayWallX - wallT * 0.5;
  const bayReturnLenX = bayReturnMaxX - bayReturnMinX;
  for (const side of [-1, 1]) {
    d.addLobbyBox(
      bayReturnLenX,
      clearH,
      wallT,
      (bayReturnMinX + bayReturnMaxX) * 0.5,
      floorY + clearH * 0.5,
      side * (bayHalfZ - wallT * 0.5),
      [d.tealMat, d.tealMat, d.tealMat, d.tealMat, side < 0 ? wallCreamMat : d.tealMat, side > 0 ? wallCreamMat : d.tealMat],
      true,
      true,
      true,
      `hedera-f3-bay-side-${side > 0 ? 's' : 'n'}`
    );
  }

  // Outer North Wing (z ∈ [-13.0, -7.02], window at -10.14)
  const zWingN = -widthZ * 0.39;
  addFrontPier(frontWallX, -widthZ * 0.5, zWingN - winHalfW, 'hedera-f3-pier-nw');
  addRealArtDecoWindow(frontWallX, zWingN, 'hedera-f3-win0');
  addFrontPier(frontWallX, zWingN + winHalfW, -bayHalfZ, 'hedera-f3-pier-nmid');

  // Protruding Central Bay (z ∈ [-7.02, +7.02], windows at -3.2 and +3.2)
  addFrontPier(bayWallX, -bayHalfZ, -3.2 - winHalfW, 'hedera-f3-bay-n');
  addRealArtDecoWindow(bayWallX, -3.2, 'hedera-f3-win1');
  addFrontPier(bayWallX, -3.2 + winHalfW, 3.2 - winHalfW, 'hedera-f3-bay-center');
  addRealArtDecoWindow(bayWallX, 3.2, 'hedera-f3-win2');
  addFrontPier(bayWallX, 3.2 + winHalfW, bayHalfZ, 'hedera-f3-bay-s');

  // Outer South Wing (z ∈ [+7.02, +13.0], window at +10.14)
  const zWingS = widthZ * 0.39;
  addFrontPier(frontWallX, bayHalfZ, zWingS - winHalfW, 'hedera-f3-pier-smid');
  addRealArtDecoWindow(frontWallX, zWingS, 'hedera-f3-win3');
  addFrontPier(frontWallX, zWingS + winHalfW, widthZ * 0.5, 'hedera-f3-pier-sw');

  // Switch attachment target to culled 3rd-floor interior group (keeps outer shell & windows always intact!)
  d.onEnterInteriorPhase?.();

  // 3. Central Corridor Side Walls (at x = -hallHalfW and x = +hallHalfW) with 2 Open Doorways per side!
  // Room 301 (+X, north) & 303 (-X, north): doorway at z ∈ [-7.2, -5.0]
  // Room 302 (+X, south) & 304 (-X, south): doorway at z ∈ [+5.0, +7.2]
  const doorH = 2.85;
  const partT = 0.32;
  const buildCorridorWallWithDoors = (wallX: number, sideSign: 1 | -1, northNum: string, southNum: string, sub: string): void => {
    // Wall segments along Z: [-12.5, -7.2], [-5.0, +5.0], [+7.2, +12.5]
    const segs: Array<[number, number]> = [
      [-widthZ * 0.5 + wallT, -7.2],
      [-5.0, 5.0],
      [7.2, widthZ * 0.5 - wallT],
    ];
    for (const [z0, z1] of segs) {
      d.addLobbyBox(
        partT,
        clearH,
        z1 - z0,
        wallX,
        floorY + clearH * 0.5,
        (z0 + z1) * 0.5,
        wallCreamMat,
        true,
        true,
        true,
        `hedera-f3-hallwall-${northNum}`
      );
    }

    const doors: Array<{ z0: number; z1: number; label: string }> = [
      { z0: -7.2, z1: -5.0, label: northNum },
      { z0: 5.0, z1: 7.2, label: southNum },
    ];
    for (const dr of doors) {
      const zMid = (dr.z0 + dr.z1) * 0.5;
      // Door header lintel
      d.addLobbyBox(
        partT + 0.04,
        clearH - doorH,
        dr.z1 - dr.z0,
        wallX,
        floorY + doorH + (clearH - doorH) * 0.5,
        zMid,
        wallCreamMat,
        false,
        true,
        true
      );
      // Brass jambs
      d.addLocalMesh(new THREE.BoxGeometry(partT + 0.08, doorH, 0.14), d.goldTrimMat, wallX, floorY + doorH * 0.5, dr.z0, false);
      d.addLocalMesh(new THREE.BoxGeometry(partT + 0.08, doorH, 0.14), d.goldTrimMat, wallX, floorY + doorH * 0.5, dr.z1, false);
      // Wooden door propped open inward into the room
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.15, doorH - 0.08, 0.08), d.woodMat);
      leaf.position.set(wallX + sideSign * 0.65, floorY + (doorH - 0.08) * 0.5, dr.z0 + 0.12);
      d.root.add(leaf);

      // Room number plaque facing into the central corridor!
      const plaqueSub = dr.label === '301' ? 'MEIN SAFE SPACE' : sub;
      const plaqueMat = makeRoomPlaqueMat(`ZIMMER ${dr.label}`, plaqueSub);
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 1.45), plaqueMat);
      plaque.position.set(wallX - sideSign * (partT * 0.5 + 0.05), floorY + 2.15, dr.z1 + 0.95);
      d.root.add(plaque);
    }
  };

  buildCorridorWallWithDoors(hallHalfW, 1, '301', '302', 'MEERBLICK');
  buildCorridorWallWithDoors(-hallHalfW, -1, '303', '304', 'STADTBLICK');

  // 4. Dividing Walls between North & South rooms (at z = 0) on both East & West wings
  const eastSpanX = frontX + d.bayDepthX - wallT - hallHalfW;
  d.addLobbyBox(
    eastSpanX,
    clearH,
    partT,
    hallHalfW + eastSpanX * 0.5,
    floorY + clearH * 0.5,
    0,
    wallPastelTealMat,
    true,
    true,
    true,
    'hedera-f3-div-east'
  );
  const westSpanX = depthX * 0.5 - wallT - hallHalfW;
  d.addLobbyBox(
    westSpanX,
    clearH,
    partT,
    -hallHalfW - westSpanX * 0.5,
    floorY + clearH * 0.5,
    0,
    wallPastelTealMat,
    true,
    true,
    true,
    'hedera-f3-div-west'
  );

  // 5. Twin Brass Elevators at North End of Central Corridor + "3. STOCK" Sign at South End
  const elevZ = -widthZ * 0.5 + wallT + 0.12;
  for (const ex of [-1.25, 1.25]) {
    d.addLocalMesh(new THREE.BoxGeometry(2.1, 3.05, 0.22), d.goldTrimMat, ex, floorY + 1.525, elevZ, false);
    d.addLocalMesh(new THREE.BoxGeometry(1.72, 2.75, 0.28), d.darkBronzeMat, ex, floorY + 1.38, elevZ + 0.02, false);
    d.addLocalMesh(new THREE.SphereGeometry(0.18, 10, 8), d.warmBulbMat, ex, floorY + 3.3, elevZ + 0.08, false);
  }
  const southSign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.1), floorSignMat);
  southSign.position.set(0, floorY + 2.45, widthZ * 0.5 - wallT - 0.1);
  d.root.add(southSign);

  // Warm corridor ceiling globes down the center aisle
  for (const lz of [-8.5, -2.8, 2.8, 8.5]) {
    d.addLocalMesh(new THREE.SphereGeometry(0.18, 8, 8), d.warmBulbMat, 0, ceilingY - 0.34, lz, false);
  }

  // 6. Furnish all 4 Hotel Rooms (301, 302 Ocean-View + 303, 304 City-View)
  const furnishRoom = (
    roomCenterX: number,
    roomCenterZ: number,
    isEast: boolean,
    accentMat: THREE.Material,
    roomTag: string
  ): void => {
    const dir = isEast ? 1 : -1;
    // King-size Art Deco bed against the dividing wall (z ≈ roomCenterZ)
    const bedX = roomCenterX - dir * 2.2;
    const bedZ = roomCenterZ;
    d.addLobbyBox(2.4, 0.6, 2.2, bedX, floorY + 0.3, bedZ, beddingMat, true, true, false, `${roomTag}-bed`);
    d.addLocalMesh(new THREE.BoxGeometry(0.22, 1.45, 2.5), accentMat, bedX - dir * 1.25, floorY + 0.8, bedZ, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.85, 0.07, 2.26), accentMat, bedX + dir * 0.65, floorY + 0.62, bedZ, false);

    // Nightstands + glowing Art Deco bedside lamps
    for (const sz of [-1.6, 1.6]) {
      d.addLobbyBox(0.7, 0.64, 0.7, bedX - dir * 0.85, floorY + 0.32, bedZ + sz, d.woodMat, true, false, false, `${roomTag}-ns`);
      d.addLocalMesh(new THREE.CylinderGeometry(0.06, 0.11, 0.3, 8), d.goldTrimMat, bedX - dir * 0.85, floorY + 0.8, bedZ + sz, false);
      d.addLocalMesh(new THREE.SphereGeometry(0.15, 8, 8), d.warmBulbMat, bedX - dir * 0.85, floorY + 1.02, bedZ + sz, false);
    }

    // Lounge sofa & brass coffee table near the outer window/wall
    const sofaX = roomCenterX + dir * 3.2;
    const sofaZ = roomCenterZ + (roomCenterZ < 0 ? -2.2 : 2.2);
    d.addLobbyBox(1.0, 0.46, 2.8, sofaX - dir * 1.2, floorY + 0.23, sofaZ, accentMat, true, true, false, `${roomTag}-sofa`);
    d.addLocalMesh(new THREE.BoxGeometry(0.22, 0.54, 2.8), accentMat, sofaX - dir * 1.6, floorY + 0.64, sofaZ, false);
    d.addLobbyBox(1.0, 0.42, 1.7, sofaX + dir * 0.4, floorY + 0.21, sofaZ, d.goldTrimMat, true, false, false, `${roomTag}-table`);

    // Retro 80s TV console on the opposite side of the room
    const tvZ = roomCenterZ + (roomCenterZ < 0 ? 4.4 : -4.4);
    d.addLobbyBox(2.0, 0.68, 0.7, roomCenterX + dir * 1.8, floorY + 0.34, tvZ, d.woodMat, true, false, false, `${roomTag}-tv`);
    d.addLocalMesh(new THREE.BoxGeometry(0.85, 0.7, 0.55), d.darkBronzeMat, roomCenterX + dir * 1.8, floorY + 1.04, tvZ, false);
    d.addLocalMesh(
      new THREE.BoxGeometry(0.68, 0.5, 0.05),
      tvScreenMat,
      roomCenterX + dir * 1.8,
      floorY + 1.05,
      tvZ + (roomCenterZ < 0 ? -0.3 : 0.3),
      false
    );

    // Warm room ceiling chandelier ring
    const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 18), d.warmBulbMat);
    chRing.rotation.x = Math.PI * 0.5;
    chRing.position.set(roomCenterX, ceilingY - 0.58, roomCenterZ);
    d.root.add(chRing);
  };

  // Zimmer 301: Player's Personal Safe Space (Wardrobe + Mirror, Weapons Cabinet, GTA News TV, Save Bed)
  const safeSpace = buildSafeSpaceRoom301({
    root: d.root,
    hotelCenterX: d.hotelCenterX,
    hotelBaseY: d.hotelBaseY,
    hotelCenterZ: d.hotelCenterZ,
    floorY,
    ceilingY,
    woodMat: d.woodMat,
    goldTrimMat: d.goldTrimMat,
    darkBronzeMat: d.darkBronzeMat,
    warmBulbMat: d.warmBulbMat,
    beddingMat,
    coralAccentMat,
    mintAccentMat,
    interactables: d.interactables,
    safeSpaceHooks: d.safeSpaceHooks,
    addLocalMesh: d.addLocalMesh,
    addLobbyBox: d.addLobbyBox,
  });

  furnishRoom(9.5, 6.2, true, mintAccentMat, 'r302');    // Zimmer 302 (Ost-Süd, Meerblick)
  furnishRoom(-9.5, -6.2, false, mintAccentMat, 'r303'); // Zimmer 303 (West-Nord, Stadtblick)
  furnishRoom(-9.5, 6.2, false, coralAccentMat, 'r304'); // Zimmer 304 (West-Süd, Stadtblick)

  return safeSpace;
}
