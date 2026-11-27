import * as THREE from 'three';
import {
  createArtDecoPaintingTexture,
  createKitchenTileTexture,
  createLobbyFloorTexture,
  createLobbySignTexture,
} from './HederaTextures';

export interface LobbyBuildDeps {
  root: THREE.Group;
  depthX: number;
  widthZ: number;
  frontX: number;
  bayDepthX: number;
  floorY: number;
  ceilingY: number;
  limestoneMat: THREE.MeshStandardMaterial;
  goldTrimMat: THREE.MeshStandardMaterial;
  darkBronzeMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  warmBulbMat: THREE.MeshStandardMaterial;
  onEnterInteriorPhase?: () => void;
  addLocalMesh: (
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    lx: number,
    ly: number,
    lz: number,
    castShadow?: boolean,
    registerWorldMesh?: boolean
  ) => THREE.Mesh;
  addLobbyBox: (
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    mat: THREE.Material | THREE.Material[],
    solid?: boolean,
    castShadow?: boolean,
    registerWorldMesh?: boolean,
    tag?: string
  ) => THREE.Mesh;
}

export function buildWalkableLobby(d: LobbyBuildDeps): void {
  const { depthX, widthZ, frontX, bayDepthX, floorY, ceilingY } = d;
  const wallT = 0.65;
  const clearH = ceilingY - floorY;
  const frontWallX = frontX + bayDepthX - wallT * 0.5;
  const doorHalfW = 1.95; // 3.9m wide open entrance directly from the café terrace!
  const doorH = 3.45;

  // Warm softly self-lit interior materials (emissiveIntensity <= 0.32 -> zero bloom blowout, warm inviting glow without extra lights!)
  const lobbyFloorMat = new THREE.MeshStandardMaterial({
    map: createLobbyFloorTexture(),
    emissive: 0x3b2c1f,
    emissiveIntensity: 0.24,
    roughness: 0.35,
    metalness: 0.08,
  });
  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0xe8dcc4,
    emissive: 0x453122,
    emissiveIntensity: 0.28,
    roughness: 0.72,
  });
  const tealPanelMat = new THREE.MeshStandardMaterial({
    color: 0x2c7872,
    emissive: 0x163836,
    emissiveIntensity: 0.26,
    roughness: 0.62,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xf0e4cf,
    emissive: 0x523b26,
    emissiveIntensity: 0.30,
    roughness: 0.75,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0x7c2944,
    emissive: 0x260d16,
    emissiveIntensity: 0.22,
    roughness: 0.92,
  });
  const sofaCoralMat = new THREE.MeshStandardMaterial({
    color: 0xd96b7c,
    emissive: 0x36181e,
    emissiveIntensity: 0.20,
    roughness: 0.85,
  });
  const sofaTealMat = new THREE.MeshStandardMaterial({
    color: 0x35968d,
    emissive: 0x12302d,
    emissiveIntensity: 0.20,
    roughness: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xaedce8,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.26,
  });
  const coveGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b3,
    emissive: 0xffc066,
    emissiveIntensity: 1.25, // Thin ceiling cove strip
    roughness: 0.2,
  });
  const barBackGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8af4ff,
    emissive: 0x2ce6f5,
    emissiveIntensity: 1.3, // Thin neon bar accent
    roughness: 0.25,
  });
  const receptionSignMat = new THREE.MeshStandardMaterial({
    map: createLobbySignTexture('HEDERA', 'REZEPTION · CHECK-IN'),
    emissive: 0xffffff,
    emissiveMap: createLobbySignTexture('HEDERA', 'REZEPTION · CHECK-IN'),
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });
  const barSignMat = new THREE.MeshStandardMaterial({
    map: createLobbySignTexture('HEDERA LOUNGE', 'COCKTAILS · 1986'),
    emissive: 0xffffff,
    emissiveMap: createLobbySignTexture('HEDERA LOUNGE', 'COCKTAILS · 1986'),
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });

  // A. Walkable Lobby Floor Slab & Ceiling Slab (inset cleanly inside perimeter walls -> zero exterior Z-fighting!)
  const lobbyFloorMinX = -depthX * 0.5 + 0.25;
  const lobbyFloorMaxX = frontX + bayDepthX - 0.02;
  const lobbyFloorW = lobbyFloorMaxX - lobbyFloorMinX;
  const lobbyFloor = d.addLobbyBox(
    lobbyFloorW,
    floorY,
    widthZ - 0.5,
    (lobbyFloorMinX + lobbyFloorMaxX) * 0.5,
    floorY * 0.5,
    0,
    [d.limestoneMat, d.limestoneMat, lobbyFloorMat, d.limestoneMat, d.limestoneMat, d.limestoneMat],
    true,
    false,
    true,
    'hedera-lobby-floor'
  );
  lobbyFloor.receiveShadow = false;

  // Ceiling slab (inset 0.25m from all 4 exterior faces and 0.08m below upper podium band -> zero Z-fighting!)
  const lobbyCeil = d.addLobbyBox(
    depthX + bayDepthX - 0.5,
    0.24,
    widthZ - 0.5,
    bayDepthX * 0.5,
    ceilingY - 0.20,
    0,
    ceilingMat,
    false,
    false,
    true
  );
  lobbyCeil.receiveShadow = false;

  // B. Perimeter Walls (Back -X spans full widthZ; North & South sit strictly between Back & Front walls -> zero corner Z-fighting!)
  const sideWallMinX = -depthX * 0.5 + wallT;
  const sideWallMaxX = frontWallX - wallT * 0.5;
  const sideWallLenX = sideWallMaxX - sideWallMinX;
  const sideWallCenterX = (sideWallMinX + sideWallMaxX) * 0.5;

  // Back wall (-X)
  d.addLobbyBox(
    wallT,
    ceilingY,
    widthZ,
    -depthX * 0.5 + wallT * 0.5,
    ceilingY * 0.5,
    0,
    [innerWallMat, d.limestoneMat, d.limestoneMat, d.limestoneMat, d.limestoneMat, d.limestoneMat],
    true,
    true,
    true,
    'hedera-wall-back'
  );
  // North wall (-Z)
  d.addLobbyBox(
    sideWallLenX,
    ceilingY,
    wallT,
    sideWallCenterX,
    ceilingY * 0.5,
    -widthZ * 0.5 + wallT * 0.5,
    [d.limestoneMat, d.limestoneMat, d.limestoneMat, d.limestoneMat, innerWallMat, d.limestoneMat],
    true,
    true,
    true,
    'hedera-wall-north'
  );
  // South wall (+Z)
  d.addLobbyBox(
    sideWallLenX,
    ceilingY,
    wallT,
    sideWallCenterX,
    ceilingY * 0.5,
    widthZ * 0.5 - wallT * 0.5,
    [d.limestoneMat, d.limestoneMat, d.limestoneMat, d.limestoneMat, d.limestoneMat, innerWallMat],
    true,
    true,
    true,
    'hedera-wall-south'
  );

  // C. Front Wall (+X) with Wide Open Central Entrance & Panoramic Café Windows
  const jambOuterZ = doorHalfW + 0.34;
  const sideWallSpanZ = widthZ * 0.5 - jambOuterZ;
  for (const side of [-1, 1]) {
    const segCenterZ = side * (jambOuterZ + sideWallSpanZ * 0.5);

    // Low limestone knee-wall beneath panoramic front glass
    d.addLobbyBox(
      wallT,
      1.35,
      sideWallSpanZ,
      frontWallX,
      floorY + 0.675,
      segCenterZ,
      [d.limestoneMat, innerWallMat, d.goldTrimMat, d.limestoneMat, d.limestoneMat, d.limestoneMat],
      true,
      true,
      true,
      'hedera-wall-front'
    );
    // Lower skirt below floorY on front (+X) so exterior front corners are solid limestone down to sidewalk
    d.addLobbyBox(
      wallT,
      floorY,
      sideWallSpanZ,
      frontWallX,
      floorY * 0.5,
      segCenterZ,
      d.limestoneMat,
      false,
      false,
      false
    );
    // Upper header above front glass
    d.addLobbyBox(
      wallT,
      ceilingY - (floorY + doorH),
      sideWallSpanZ,
      frontWallX,
      floorY + doorH + (ceilingY - (floorY + doorH)) * 0.5,
      segCenterZ,
      d.limestoneMat,
      true,
      true,
      true,
      'hedera-wall-front-top'
    );
    // See-through glass pane + collider (so you can see into the lobby from the terrace!)
    d.addLobbyBox(
      0.12,
      doorH - 1.35,
      sideWallSpanZ - 0.4,
      frontWallX,
      floorY + 1.35 + (doorH - 1.35) * 0.5,
      segCenterZ,
      glassMat,
      true,
      false,
      false,
      'hedera-front-glass'
    );
    // Bronze doorway jamb pillar
    d.addLobbyBox(
      wallT + 0.14,
      ceilingY - floorY,
      0.34,
      frontWallX,
      floorY + (ceilingY - floorY) * 0.5,
      side * (doorHalfW + 0.17),
      d.darkBronzeMat,
      true,
      true,
      true,
      'hedera-door-jamb'
    );

    // Propped-open Art Deco bronze & glass double doors welcoming the player inside
    const doorPivot = new THREE.Group();
    doorPivot.position.set(frontWallX - 0.15, floorY, side * doorHalfW);
    doorPivot.rotation.y = side * 1.15; // Swung wide open inward
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH - 0.1, 1.55), d.darkBronzeMat);
    doorLeaf.position.set(0, (doorH - 0.1) * 0.5, -side * 0.78);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH - 0.65, 1.15), glassMat);
    doorGlass.position.set(0, (doorH - 0.1) * 0.5, -side * 0.78);
    doorPivot.add(doorLeaf, doorGlass);
    d.root.add(doorPivot);
  }

  // Lintel above central open doorway (exact doorHalfW * 2 span -> zero overlap with side headers!)
  d.addLobbyBox(
    wallT,
    ceilingY - (floorY + doorH),
    doorHalfW * 2,
    frontWallX,
    floorY + doorH + (ceilingY - (floorY + doorH)) * 0.5,
    0,
    [d.limestoneMat, innerWallMat, d.limestoneMat, d.goldTrimMat, d.limestoneMat, d.limestoneMat],
    false,
    true,
    true
  );

  // Switch attachment target to culled interior group for all indoor lobby/kitchen furnishings
  d.onEnterInteriorPhase?.();

  // D. Grand Central Red-Burgundy Art Deco Runner Carpet
  const mainRunner = d.addLocalMesh(
    new THREE.BoxGeometry(22.4, 0.025, 3.6),
    carpetMat,
    4.8,
    floorY + 0.02,
    0,
    false
  );
  mainRunner.receiveShadow = false;

  // E. 6 Fluted Teal & Gold Art Deco Columns framing the grand lobby hall
  const colPositions: Array<[number, number]> = [
    [-4.2, -5.8], [-4.2, 5.8],
    [3.8, -5.8],  [3.8, 5.8],
    [11.2, -5.8], [11.2, 5.8],
  ];
  const colShaftGeo = new THREE.CylinderGeometry(0.46, 0.52, clearH - 0.4, 12);
  for (const [colX, colZ] of colPositions) {
    d.addLocalMesh(colShaftGeo, tealPanelMat, colX, floorY + clearH * 0.5, colZ, true, true);
    d.addLocalMesh(new THREE.BoxGeometry(1.25, 0.36, 1.25), d.goldTrimMat, colX, floorY + 0.18, colZ, false);
    d.addLocalMesh(new THREE.BoxGeometry(1.3, 0.38, 1.3), d.goldTrimMat, colX, ceilingY - 0.38, colZ, false);
    d.addLobbyBox(1.05, clearH, 1.05, colX, floorY + clearH * 0.5, colZ, tealPanelMat, true, false, false, 'hedera-column').visible = false;
  }

  // F. Grand Reception Desk + Two Walkable Back-of-House Rooms Behind Reception (Büro & Küche)
  const deskX = -8.6;
  const backPartX = -10.8;
  const backPartT = 0.32;
  const backDoorH = 2.95;

  d.addLobbyBox(1.4, 1.15, 8.8, deskX, floorY + 0.575, 0, d.woodMat, true, true, true, 'hedera-reception');
  d.addLocalMesh(new THREE.BoxGeometry(1.62, 0.12, 9.05), d.goldTrimMat, deskX, floorY + 1.18, 0, false);

  // Partition wall behind reception (x = -10.8) with open doorways to Office (-8.8..-6.6) & Kitchen (+6.4..+8.8)
  const backWallSegs: Array<[number, number, string]> = [
    [-widthZ * 0.5 + wallT, -8.8, 'hedera-backpart-n'],
    [-6.6, 6.4, 'hedera-backpart-mid'],
    [8.8, widthZ * 0.5 - wallT, 'hedera-backpart-s'],
  ];
  for (const [z0, z1, tag] of backWallSegs) {
    d.addLobbyBox(
      backPartT,
      clearH,
      z1 - z0,
      backPartX,
      floorY + clearH * 0.5,
      (z0 + z1) * 0.5,
      innerWallMat,
      true,
      true,
      true,
      tag
    );
  }

  // Teal Art Deco backdrop + "HEDERA — REZEPTION" sign on the east face of the partition wall
  d.addLocalMesh(new THREE.BoxGeometry(0.14, clearH - 0.4, 9.4), tealPanelMat, backPartX + backPartT * 0.5 + 0.08, floorY + clearH * 0.5, 0, false);
  const recSign = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 4.8), receptionSignMat);
  recSign.position.set(backPartX + backPartT * 0.5 + 0.2, floorY + 3.1, 0);
  d.root.add(recSign);

  // Two warm glowing Art Deco brass desk lamps on the reception counter
  for (const lz of [-3.0, 3.0]) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.08, 0.14, 0.45, 8), d.goldTrimMat, deskX + 0.1, floorY + 1.42, lz, false);
    d.addLocalMesh(new THREE.SphereGeometry(0.16, 10, 8), d.warmBulbMat, deskX + 0.1, floorY + 1.68, lz, false);
  }

  // Door headers, brass jambs, propped-open doors & room plaques for Büro (North) and Küche (South)
  const backDoors: Array<{ z0: number; z1: number; title: string; sub: string; plaqueZ: number; isKitchen: boolean }> = [
    { z0: -8.8, z1: -6.6, title: 'BÜRO', sub: 'HOTELLEITUNG', plaqueZ: -5.65, isKitchen: false },
    { z0: 6.4, z1: 8.8, title: 'KÜCHE', sub: 'TERRASSEN-SERVICE', plaqueZ: 5.45, isKitchen: true },
  ];
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0d6,
    emissive: 0x262c30,
    emissiveIntensity: 0.18,
    roughness: 0.28,
    metalness: 0.78,
  });

  for (const dr of backDoors) {
    const zMid = (dr.z0 + dr.z1) * 0.5;
    // Lintel above doorway
    d.addLobbyBox(
      backPartT + 0.04,
      clearH - backDoorH,
      dr.z1 - dr.z0,
      backPartX,
      floorY + backDoorH + (clearH - backDoorH) * 0.5,
      zMid,
      innerWallMat,
      false,
      true,
      true
    );
    // Brass door jambs
    d.addLocalMesh(new THREE.BoxGeometry(backPartT + 0.08, backDoorH, 0.14), d.goldTrimMat, backPartX, floorY + backDoorH * 0.5, dr.z0, false);
    d.addLocalMesh(new THREE.BoxGeometry(backPartT + 0.08, backDoorH, 0.14), d.goldTrimMat, backPartX, floorY + backDoorH * 0.5, dr.z1, false);

    // Propped-open door leaf(s) swung inward into the room
    if (dr.isKitchen) {
      // Twin stainless steel kitchen swing doors held open inward
      for (const s of [-1, 1]) {
        const edgeZ = s < 0 ? dr.z0 + 0.14 : dr.z1 - 0.14;
        d.addLocalMesh(new THREE.BoxGeometry(1.05, backDoorH - 0.12, 0.07), steelMat, backPartX - 0.62, floorY + (backDoorH - 0.12) * 0.5, edgeZ, false);
      }
    } else {
      // Wooden office door swung open inward
      d.addLocalMesh(new THREE.BoxGeometry(1.15, backDoorH - 0.08, 0.08), d.woodMat, backPartX - 0.68, floorY + (backDoorH - 0.08) * 0.5, dr.z0 + 0.14, false);
    }

    // Room plaque facing into the lobby
    const plaqueTex = createLobbySignTexture(dr.title, dr.sub);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      emissive: 0xffffff,
      emissiveMap: plaqueTex,
      emissiveIntensity: 0.34,
      roughness: 0.4,
    });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 1.55), plaqueMat);
    plaque.position.set(backPartX + backPartT * 0.5 + 0.05, floorY + 2.2, dr.plaqueZ);
    d.root.add(plaque);
  }

  // Dividing wall between Office (North, z < 0) and Kitchen (South, z > 0)
  const backInnerMinX = -depthX * 0.5 + wallT; // -16.35
  const backInnerMaxX = backPartX - backPartT * 0.5; // -10.96
  const backRoomDepthX = backInnerMaxX - backInnerMinX; // 5.39m
  const backRoomCenterX = (backInnerMinX + backInnerMaxX) * 0.5; // -13.655

  d.addLobbyBox(
    backRoomDepthX,
    clearH,
    backPartT,
    backRoomCenterX,
    floorY + clearH * 0.5,
    0,
    innerWallMat,
    true,
    true,
    true,
    'hedera-back-divider'
  );

  // --- Back Room 1 (North, z ∈ [-12.35, -0.16]): Hotel-Büro ---
  const officeFloorMat = new THREE.MeshStandardMaterial({
    color: 0x5c3642,
    emissive: 0x1c0f14,
    emissiveIntensity: 0.22,
    roughness: 0.9,
  });
  const officeFloor = d.addLocalMesh(
    new THREE.BoxGeometry(backRoomDepthX - 0.12, 0.024, widthZ * 0.5 - wallT - 0.24),
    officeFloorMat,
    backRoomCenterX,
    floorY + 0.022,
    -(widthZ * 0.5 - wallT) * 0.5 - 0.08,
    false
  );
  officeFloor.receiveShadow = false;

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b241d,
    emissive: 0x120a08,
    emissiveIntensity: 0.16,
    roughness: 0.55,
  });
  const beigePlasticMat = new THREE.MeshStandardMaterial({
    color: 0xd8cfbc,
    emissive: 0x363128,
    emissiveIntensity: 0.2,
    roughness: 0.65,
  });
  const crtScreenMat = new THREE.MeshStandardMaterial({
    color: 0x3cff9e,
    emissive: 0x26e885,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf6f2e8, roughness: 0.85 });

  // Executive mahogany desk (facing east towards the doorway)
  const offDeskX = -13.6;
  const offDeskZ = -3.8;
  d.addLobbyBox(1.15, 0.78, 2.5, offDeskX, floorY + 0.39, offDeskZ, d.woodMat, true, true, false, 'hedera-office-desk');
  d.addLocalMesh(new THREE.BoxGeometry(1.24, 0.06, 2.6), d.goldTrimMat, offDeskX, floorY + 0.80, offDeskZ, false);

  // 1986 beige CRT computer monitor + keyboard + glowing green terminal
  d.addLocalMesh(new THREE.BoxGeometry(0.42, 0.38, 0.44), beigePlasticMat, offDeskX - 0.15, floorY + 1.02, offDeskZ - 0.55, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.04, 0.26, 0.32), crtScreenMat, offDeskX + 0.06, floorY + 1.03, offDeskZ - 0.55, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.22, 0.04, 0.44), beigePlasticMat, offDeskX + 0.25, floorY + 0.85, offDeskZ - 0.55, false);

  // Brass desk lamp & stacked hotel ledger folders
  d.addLocalMesh(new THREE.CylinderGeometry(0.05, 0.10, 0.34, 8), d.goldTrimMat, offDeskX - 0.2, floorY + 1.0, offDeskZ + 0.85, false);
  d.addLocalMesh(new THREE.SphereGeometry(0.12, 8, 8), d.warmBulbMat, offDeskX - 0.2, floorY + 1.22, offDeskZ + 0.85, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), paperMat, offDeskX + 0.1, floorY + 0.87, offDeskZ + 0.2, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.28, 0.06, 0.22), sofaTealMat, offDeskX + 0.08, floorY + 0.94, offDeskZ + 0.22, false);

  // Executive swivel chair behind desk + 2 visitor chairs in front
  d.addLobbyBox(0.68, 0.52, 0.68, offDeskX - 1.05, floorY + 0.26, offDeskZ, leatherMat, true, false, false, 'hedera-office-chair');
  d.addLocalMesh(new THREE.BoxGeometry(0.14, 0.72, 0.66), leatherMat, offDeskX - 1.34, floorY + 0.78, offDeskZ, false);
  for (const vz of [offDeskZ - 0.72, offDeskZ + 0.72]) {
    d.addLobbyBox(0.58, 0.46, 0.58, offDeskX + 1.15, floorY + 0.23, vz, sofaTealMat, true, false, false, 'hedera-office-guestchair');
    d.addLocalMesh(new THREE.BoxGeometry(0.12, 0.52, 0.56), sofaTealMat, offDeskX + 1.4, floorY + 0.64, vz, false);
  }

  // Tall filing cabinets, bookcase with colored 80s binders & hotel safe along west wall
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x3b444c,
    emissive: 0x101418,
    emissiveIntensity: 0.16,
    roughness: 0.5,
    metalness: 0.45,
  });
  d.addLobbyBox(0.75, 1.95, 2.2, backInnerMinX + 0.42, floorY + 0.975, -10.5, d.woodMat, true, true, false, 'hedera-office-bookcase');
  const binderColors = [0xd94b68, 0x2ca89e, 0xe6a83a, 0x4b74c9];
  for (let row = 0; row < 3; row++) {
    for (let b = 0; b < 5; b++) {
      d.addLocalMesh(
        new THREE.BoxGeometry(0.32, 0.34, 0.12),
        new THREE.MeshStandardMaterial({ color: binderColors[(row + b) % binderColors.length], roughness: 0.7 }),
        backInnerMinX + 0.58,
        floorY + 0.52 + row * 0.52,
        -11.35 + b * 0.38,
        false
      );
    }
  }
  d.addLobbyBox(0.68, 1.38, 1.35, backInnerMinX + 0.38, floorY + 0.69, -7.8, cabinetMat, true, true, false, 'hedera-office-files');
  // Hotel safe in the SW corner of the office
  d.addLobbyBox(0.78, 0.92, 0.78, backInnerMinX + 0.44, floorY + 0.46, -1.0, cabinetMat, true, true, false, 'hedera-office-safe');
  d.addLocalMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), d.goldTrimMat, backInnerMinX + 0.85, floorY + 0.54, -1.0, false).rotation.z = Math.PI * 0.5;

  // Office ceiling warm lights
  for (const oz of [-9.2, -3.6]) {
    d.addLocalMesh(new THREE.SphereGeometry(0.18, 10, 8), d.warmBulbMat, backRoomCenterX, ceilingY - 0.42, oz, false);
  }

  // --- Back Room 2 (South, z ∈ [+0.16, +12.35]): Hotel-Küche für Terrassen-Gäste ---
  const kitchenFloorMat = new THREE.MeshStandardMaterial({
    map: createKitchenTileTexture(),
    emissive: 0x2a2d30,
    emissiveIntensity: 0.24,
    roughness: 0.42,
    metalness: 0.08,
  });
  const kitchenFloor = d.addLocalMesh(
    new THREE.BoxGeometry(backRoomDepthX - 0.12, 0.024, widthZ * 0.5 - wallT - 0.24),
    kitchenFloorMat,
    backRoomCenterX,
    floorY + 0.022,
    (widthZ * 0.5 - wallT) * 0.5 + 0.08,
    false
  );
  kitchenFloor.receiveShadow = false;

  const darkCastIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e2026,
    roughness: 0.65,
    metalness: 0.6,
  });
  const burnerGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff7a33,
    emissive: 0xff4512,
    emissiveIntensity: 1.45, // Thin glowing stove burner ring
    roughness: 0.3,
  });
  const copperPotMat = new THREE.MeshStandardMaterial({
    color: 0xc97442,
    roughness: 0.32,
    metalness: 0.78,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5ef,
    emissive: 0x36342e,
    emissiveIntensity: 0.18,
    roughness: 0.25,
  });

  // 1. Commercial Stainless Steel Stove / Range (Herd) along the west wall (z = +5.2)
  const stoveX = backInnerMinX + 0.58; // -15.77
  const stoveZ = 5.2;
  d.addLobbyBox(1.08, 0.92, 3.2, stoveX, floorY + 0.46, stoveZ, steelMat, true, true, false, 'hedera-kitchen-stove');
  d.addLocalMesh(new THREE.BoxGeometry(1.02, 0.06, 3.12), darkCastIronMat, stoveX + 0.02, floorY + 0.95, stoveZ, false);
  // Oven door handles on east face of stove
  for (const oz of [stoveZ - 0.78, stoveZ + 0.78]) {
    d.addLocalMesh(new THREE.BoxGeometry(0.06, 0.06, 1.05), d.darkBronzeMat, stoveX + 0.58, floorY + 0.66, oz, false);
  }
  // 4 glowing stove burners + simmering copper stockpot & frying pan
  const burnerOffsets: Array<[number, number]> = [
    [-0.18, -0.95], [0.22, -0.95],
    [-0.18, 0.15],  [0.22, 0.95],
  ];
  for (const [bx, bz] of burnerOffsets) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 16), burnerGlowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(stoveX + bx, floorY + 0.99, stoveZ + bz);
    d.root.add(ring);
  }
  // Large simmering stockpot on burner
  d.addLocalMesh(new THREE.CylinderGeometry(0.20, 0.19, 0.26, 12), copperPotMat, stoveX + 0.22, floorY + 1.13, stoveZ - 0.95, true);
  // Frying pan with handle on middle burner
  d.addLocalMesh(new THREE.CylinderGeometry(0.18, 0.16, 0.07, 12), darkCastIronMat, stoveX + 0.22, floorY + 1.04, stoveZ + 0.15, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.28, 0.03, 0.04), darkCastIronMat, stoveX + 0.44, floorY + 1.06, stoveZ + 0.15, false);

  // Large stainless steel commercial exhaust hood (Dunstabzugshaube) above the stove
  d.addLocalMesh(new THREE.BoxGeometry(1.35, 0.58, 3.55), steelMat, stoveX + 0.12, floorY + 2.58, stoveZ, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.58, clearH - 2.9, 1.25), steelMat, stoveX - 0.12, floorY + 2.86 + (clearH - 2.9) * 0.5, stoveZ, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.12, 0.06, 3.0), coveGlowMat, stoveX + 0.35, floorY + 2.27, stoveZ, false);

  // 2. Commercial Stainless Refrigerator (NW corner of kitchen, z = +1.35)
  d.addLobbyBox(1.02, 2.35, 1.55, backInnerMinX + 0.55, floorY + 1.175, 1.35, steelMat, true, true, false, 'hedera-kitchen-fridge');
  d.addLocalMesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), d.darkBronzeMat, backInnerMinX + 1.09, floorY + 1.42, 0.92, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), d.darkBronzeMat, backInnerMinX + 1.09, floorY + 1.42, 1.78, false);

  // 3. Stainless Steel Prep & Pass-Through Counter (Anrichte) where the waiter picks up dishes!
  const passX = -12.65;
  const passZ = 2.6;
  d.addLobbyBox(0.95, 0.92, 3.4, passX, floorY + 0.46, passZ, steelMat, true, true, false, 'hedera-kitchen-pass');
  // Wooden cutting board & ready-to-serve gourmet plates on the pass-through counter
  d.addLocalMesh(new THREE.BoxGeometry(0.45, 0.04, 0.65), d.woodMat, passX, floorY + 0.94, passZ - 0.9, false);
  for (const pz of [passZ + 0.15, passZ + 0.85, passZ + 1.3]) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.18, 0.15, 0.04, 12), plateMat, passX + 0.05, floorY + 0.94, pz, false);
  }
  // Stacked white plates & silver cloche dome waiting for the waiter
  for (let s = 0; s < 4; s++) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.16, 0.14, 0.03, 10), plateMat, passX - 0.18, floorY + 0.94 + s * 0.032, passZ - 0.25, false);
  }
  d.addLocalMesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat, passX + 0.05, floorY + 0.96, passZ + 0.85, false);
  // Warm overhead heat-lamp bar above pass-through counter
  d.addLocalMesh(new THREE.BoxGeometry(0.16, 0.08, 2.8), coveGlowMat, passX, floorY + 2.35, passZ, false);

  // 4. South-Wall Stainless Sink, Prep Bench & Dish Shelf
  const sinkZ = widthZ * 0.5 - wallT - 0.5; // +11.85
  d.addLobbyBox(4.2, 0.92, 0.92, backRoomCenterX - 0.35, floorY + 0.46, sinkZ, steelMat, true, true, false, 'hedera-kitchen-sink');
  d.addLocalMesh(new THREE.BoxGeometry(1.1, 0.05, 0.62), darkCastIronMat, backRoomCenterX - 0.35, floorY + 0.93, sinkZ, false);
  d.addLocalMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 8), steelMat, backRoomCenterX - 0.35, floorY + 1.12, sinkZ + 0.32, false);
  // Upper wall dish shelf above sink
  d.addLocalMesh(new THREE.BoxGeometry(3.8, 0.08, 0.42), steelMat, backRoomCenterX - 0.35, floorY + 2.05, sinkZ + 0.2, false);
  for (let i = 0; i < 4; i++) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 10), plateMat, backRoomCenterX - 1.6 + i * 0.8, floorY + 2.16, sinkZ + 0.18, false);
  }

  // Kitchen ceiling warm utility light bars
  for (const kz of [3.2, 8.8]) {
    d.addLocalMesh(new THREE.BoxGeometry(2.6, 0.08, 0.2), coveGlowMat, backRoomCenterX, ceilingY - 0.36, kz, false);
  }

  // G. South Wing Cocktail Bar ("HEDERA LOUNGE")
  const barZ = widthZ * 0.5 - 3.0;
  d.addLobbyBox(8.2, 1.12, 1.1, 0.5, floorY + 0.56, barZ, d.woodMat, true, true, true, 'hedera-bar');
  d.addLocalMesh(new THREE.BoxGeometry(8.4, 0.1, 1.3), d.goldTrimMat, 0.5, floorY + 1.15, barZ, false);
  // Glowing turquoise back-bar shelf & lounge sign on south wall
  d.addLocalMesh(new THREE.BoxGeometry(7.2, 0.12, 0.45), barBackGlowMat, 0.5, floorY + 1.85, widthZ * 0.5 - wallT - 0.3, false);
  d.addLocalMesh(new THREE.BoxGeometry(7.2, 0.12, 0.45), barBackGlowMat, 0.5, floorY + 2.55, widthZ * 0.5 - wallT - 0.3, false);
  const barSign = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 0.12), barSignMat);
  barSign.position.set(0.5, floorY + 3.55, widthZ * 0.5 - wallT - 0.1);
  d.root.add(barSign);

  // Brass bar stools in front of the cocktail bar
  for (let sx = -2.8; sx <= 3.8; sx += 1.65) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.06, 0.18, 0.72, 8), d.goldTrimMat, sx, floorY + 0.36, barZ - 1.05, false);
    d.addLocalMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10), sofaCoralMat, sx, floorY + 0.76, barZ - 1.05, false);
  }

  // H. North Wing Twin Brass Art Deco Elevators
  const elevZ = -widthZ * 0.5 + wallT + 0.12;
  for (const ex of [-2.2, 2.2]) {
    d.addLocalMesh(new THREE.BoxGeometry(2.6, 3.2, 0.22), d.goldTrimMat, ex, floorY + 1.6, elevZ, false);
    d.addLocalMesh(new THREE.BoxGeometry(2.15, 2.85, 0.28), d.darkBronzeMat, ex, floorY + 1.45, elevZ + 0.02, false);
    // Glowing semicircular Art Deco floor dial above elevator
    d.addLocalMesh(new THREE.SphereGeometry(0.22, 10, 8), d.warmBulbMat, ex, floorY + 3.45, elevZ + 0.08, false);
  }

  // I. Plush 80s Lounge Seating Areas (North-East & South-East) + Armchairs, Vases & Floor Lamps
  const buildLoungeGroup = (lx: number, lz: number, sofaMat: THREE.Material): void => {
    const rug = d.addLocalMesh(new THREE.BoxGeometry(5.8, 0.025, 4.6), carpetMat, lx, floorY + 0.025, lz, false);
    rug.receiveShadow = false;
    // Low marble coffee table + decorative turquoise Art Deco vase
    d.addLobbyBox(2.2, 0.48, 1.2, lx, floorY + 0.24, lz, d.goldTrimMat, true, false, false, 'hedera-table');
    d.addLocalMesh(new THREE.CylinderGeometry(0.11, 0.17, 0.36, 10), tealPanelMat, lx, floorY + 0.66, lz, false);

    // Facing Art Deco sofas
    for (const side of [-1, 1]) {
      const sz = lz + side * 1.65;
      d.addLobbyBox(3.0, 0.45, 0.95, lx, floorY + 0.225, sz, sofaMat, true, true, false, 'hedera-sofa');
      d.addLocalMesh(new THREE.BoxGeometry(3.0, 0.55, 0.24), sofaMat, lx, floorY + 0.65, sz + side * 0.36, false);
    }

    // Flanking velvet armchair on the west side of the coffee table
    d.addLobbyBox(0.95, 0.45, 1.15, lx - 2.0, floorY + 0.225, lz, sofaMat, true, true, false, 'hedera-armchair');
    d.addLocalMesh(new THREE.BoxGeometry(0.22, 0.55, 1.15), sofaMat, lx - 2.36, floorY + 0.65, lz, false);

    // Tall Art Deco brass floor lamp with warm frosted globe
    const lampX = lx + 2.25;
    const lampZ = lz + (lz < 0 ? -1.6 : 1.6);
    d.addLocalMesh(new THREE.CylinderGeometry(0.04, 0.16, 1.85, 8), d.goldTrimMat, lampX, floorY + 0.925, lampZ, false);
    d.addLocalMesh(new THREE.SphereGeometry(0.22, 10, 8), d.warmBulbMat, lampX, floorY + 1.95, lampZ, false);
  };
  buildLoungeGroup(9.2, -9.2, sofaTealMat);
  buildLoungeGroup(9.2, 9.2, sofaCoralMat);

  // J. Grand Centerpiece Art Deco Sculpture on Stepped Marble Pedestal (Atrium Center)
  const scX = 1.8;
  const scZ = 0.0;
  const darkMarbleMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    emissive: 0x0c0e14,
    emissiveIntensity: 0.18,
    roughness: 0.22,
    metalness: 0.3,
  });
  const polishedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    roughness: 0.2,
    metalness: 0.85,
  });
  // Stepped dark marble plinth + gold trim collar
  d.addLobbyBox(2.1, 0.34, 2.1, scX, floorY + 0.17, scZ, darkMarbleMat, true, true, false, 'hedera-sculpture-base');
  d.addLobbyBox(1.45, 0.95, 1.45, scX, floorY + 0.34 + 0.475, scZ, darkMarbleMat, true, true, false, 'hedera-sculpture-plinth');
  d.addLocalMesh(new THREE.BoxGeometry(1.56, 0.09, 1.56), polishedGoldMat, scX, floorY + 1.32, scZ, false);
  // Subtle glowing warm rim around top of pedestal
  d.addLocalMesh(new THREE.BoxGeometry(1.22, 0.04, 1.22), coveGlowMat, scX, floorY + 1.38, scZ, false);
  // Abstract 1986 Art Deco golden TorusKnot + floating teal orb centerpiece
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.56, 0.11, 48, 10, 2, 3), polishedGoldMat);
  knot.position.set(scX, floorY + 2.28, scZ);
  knot.castShadow = true;
  d.root.add(knot);
  d.addLocalMesh(new THREE.SphereGeometry(0.24, 14, 12), tealPanelMat, scX, floorY + 2.28, scZ, false);

  // K. 10 Lush Potted Indoor Palms in Gold-Rimmed Art Deco Urns
  const plantLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2e6e42,
    emissive: 0x0d2616,
    emissiveIntensity: 0.18,
    roughness: 0.82,
  });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x33241a, roughness: 0.95 });
  const leafGeo = new THREE.ConeGeometry(0.26, 1.45, 4);
  leafGeo.rotateX(Math.PI * 0.5);
  leafGeo.scale(1, 0.22, 1);
  leafGeo.translate(0, 0, 0.72);

  const addPottedPalm = (px: number, pz: number, scale = 1.0): void => {
    const potH = 0.72 * scale;
    const potR = 0.44 * scale;
    d.addLocalMesh(new THREE.CylinderGeometry(potR, potR * 0.72, potH, 10), tealPanelMat, px, floorY + potH * 0.5, pz, true);
    d.addLocalMesh(new THREE.TorusGeometry(potR, 0.045 * scale, 8, 14), d.goldTrimMat, px, floorY + potH - 0.04, pz, false).rotation.x = Math.PI * 0.5;
    d.addLocalMesh(new THREE.CylinderGeometry(potR * 0.88, potR * 0.88, 0.04, 10), soilMat, px, floorY + potH + 0.015, pz, false);

    // Multi-layered tropical palm fronds
    const crownY = floorY + potH + 0.15 * scale;
    const frondCount = 8;
    for (let f = 0; f < frondCount; f++) {
      const frond = new THREE.Mesh(leafGeo, plantLeafMat);
      frond.position.set(px, crownY + (f % 2) * 0.28 * scale, pz);
      frond.rotation.order = 'YXZ';
      frond.rotation.set(-0.55 + (f % 2) * 0.25, (f / frondCount) * Math.PI * 2, 0);
      frond.scale.setScalar(scale * (f % 2 === 0 ? 1.05 : 0.82));
      d.root.add(frond);
    }
    // Compact solid cylinder-box collider for the planter
    d.addLobbyBox(potR * 1.7, potH + 0.5, potR * 1.7, px, floorY + (potH + 0.5) * 0.5, pz, tealPanelMat, true, false, false, 'hedera-planter').visible = false;
  };

  const planterSpots: Array<[number, number, number]> = [
    [15.4, -3.2, 1.15], [15.4, 3.2, 1.15],   // Flanking grand entrance doors
    [-7.8, -5.2, 1.05], [-7.8, 5.2, 1.05],   // Framing reception desk (clear of office & kitchen doors)
    [-5.2, -11.2, 1.0], [5.2, -11.2, 1.0],   // Flanking twin brass elevators
    [14.2, -11.0, 1.05], [14.2, 11.0, 1.05], // Front lounge corners
    [-5.6, 11.0, 1.0], [5.8, 11.0, 1.0],     // Flanking cocktail bar
  ];
  for (const [px, pz, sc] of planterSpots) {
    addPottedPalm(px, pz, sc);
  }

  // L. Vintage Brass Hotel Luggage Cart (Gepäckwagen) with 80s Suitcases
  const cartX = -7.4;
  const cartZ = -7.8;
  d.addLobbyBox(1.5, 0.16, 0.9, cartX, floorY + 0.22, cartZ, carpetMat, true, true, false, 'hedera-luggage-cart');
  d.addLocalMesh(new THREE.BoxGeometry(1.56, 0.08, 0.96), polishedGoldMat, cartX, floorY + 0.16, cartZ, false);
  // Brass birdcage arch frame
  for (const sx of [-0.68, 0.68]) {
    d.addLocalMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.55, 8), polishedGoldMat, cartX + sx, floorY + 0.98, cartZ, false);
  }
  const cartArch = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 8, 16, Math.PI), polishedGoldMat);
  cartArch.position.set(cartX, floorY + 1.72, cartZ);
  d.root.add(cartArch);
  // Stacked retro suitcases on the cart
  d.addLocalMesh(new THREE.BoxGeometry(0.75, 0.34, 0.56), new THREE.MeshStandardMaterial({ color: 0x8f4e32, roughness: 0.7 }), cartX - 0.15, floorY + 0.47, cartZ, true);
  d.addLocalMesh(new THREE.BoxGeometry(0.58, 0.26, 0.44), sofaTealMat, cartX - 0.1, floorY + 0.77, cartZ + 0.04, true);
  d.addLocalMesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), sofaCoralMat, cartX + 0.42, floorY + 0.54, cartZ - 0.06, true);

  // M. Cocktail Bottles on the Illuminated Back-Bar Shelves (HEDERA LOUNGE)
  const bottleColors = [0x38e8ff, 0xff5fa2, 0xffbe55, 0x6ef2a8, 0xd88cff];
  const bottleGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.32, 8);
  for (let b = 0; b < 14; b++) {
    const bx = -2.6 + b * 0.48;
    const shelfY = b % 2 === 0 ? floorY + 2.08 : floorY + 2.78;
    const bMat = new THREE.MeshStandardMaterial({
      color: bottleColors[b % bottleColors.length],
      emissive: bottleColors[b % bottleColors.length],
      emissiveIntensity: 0.28,
      roughness: 0.18,
    });
    d.addLocalMesh(bottleGeo, bMat, bx, shelfY, widthZ * 0.5 - wallT - 0.3, false);
  }

  // N. Framed 1986 Miami Art Deco Gallery Paintings on North & South Lobby Walls
  const artMatA = new THREE.MeshStandardMaterial({ map: createArtDecoPaintingTexture(0), roughness: 0.5 });
  const artMatB = new THREE.MeshStandardMaterial({ map: createArtDecoPaintingTexture(1), roughness: 0.5 });
  const wallPaintings: Array<{ x: number; z: number; mat: THREE.Material }> = [
    { x: -6.8, z: -widthZ * 0.5 + wallT + 0.08, mat: artMatA },
    { x: 9.2, z: -widthZ * 0.5 + wallT + 0.08, mat: artMatB },
    { x: -6.8, z: widthZ * 0.5 - wallT - 0.08, mat: artMatB },
    { x: 9.2, z: widthZ * 0.5 - wallT - 0.08, mat: artMatA },
    { x: -13.6, z: -0.22, mat: artMatA }, // Office dividing-wall Art Deco poster
  ];
  for (const wp of wallPaintings) {
    d.addLocalMesh(new THREE.BoxGeometry(1.75, 2.15, 0.08), d.goldTrimMat, wp.x, floorY + 2.55, wp.z, false);
    d.addLocalMesh(new THREE.BoxGeometry(1.56, 1.96, 0.11), wp.mat, wp.x, floorY + 2.55, wp.z, false);
  }

  // O. Two Grand Circular Art Deco Chandeliers + Warm Ceiling Cove Strips
  for (const chX of [-3.5, 7.2]) {
    const chY = ceilingY - 1.05;
    d.addLocalMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), d.goldTrimMat, chX, ceilingY - 0.55, 0, false);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.09, 10, 24), d.goldTrimMat);
    outerRing.rotation.x = Math.PI * 0.5;
    outerRing.position.set(chX, chY, 0);
    d.root.add(outerRing);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 20), d.warmBulbMat);
    glowRing.rotation.x = Math.PI * 0.5;
    glowRing.position.set(chX, chY - 0.12, 0);
    d.root.add(glowRing);
  }

  // Thin warm ceiling cove light strips along north & south aisles
  d.addLocalMesh(new THREE.BoxGeometry(depthX - 3.0, 0.08, 0.12), coveGlowMat, 0, ceilingY - 0.38, -widthZ * 0.5 + 1.1, false);
  d.addLocalMesh(new THREE.BoxGeometry(depthX - 3.0, 0.08, 0.12), coveGlowMat, 0, ceilingY - 0.38, widthZ * 0.5 - 1.1, false);
}
