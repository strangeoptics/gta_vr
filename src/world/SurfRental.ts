import * as THREE from 'three';
import type { AABB, GrabbableProp, ShopHooks, WorldInteractable, WorldZoneVolume } from '../types';
import { BOARDWALK_HEIGHT } from './CityLayout';
import {
  createAtmScreenTexture,
  createAtmSignTexture,
  createBannerTexture,
  createBodyboardGeometry,
  createInfoBoardTexture,
  createIsoDoorStencilTexture,
  createMapPosterTexture,
  createSurfboardGeometry,
  createSurfboardTexture,
  createUmbrellaCanopyTexture,
  createWeatheredSteelTexture,
} from './surf/SurfRentalAssets';

export interface SurfRentalContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  grabbables?: GrabbableProp[];
  zoneVolumes?: WorldZoneVolume[];
  shopHooks?: ShopHooks;
}

export interface SurfRentalHandle {
  update(elapsed: number, dt: number): void;
}

// Positioned along the east side of the Strandpromenade near x ≈ 138, z ≈ 9,
// facing west (-X) toward the promenade & Ocean Drive, with the beach behind (+X).
export const SURF_RENTAL_CENTER_X = 139.2;
export const SURF_RENTAL_CENTER_Z = 11.0;
export const SURF_RENTAL_CLEAR_MIN_Z = SURF_RENTAL_CENTER_Z - 7.0;
export const SURF_RENTAL_CLEAR_MAX_Z = SURF_RENTAL_CENTER_Z + 7.0;

const CONTAINER_LEN_Z = 10.0;
const CONTAINER_DEPTH_X = 2.6;
const CONTAINER_HEIGHT = 2.74;
const FRONT_X = SURF_RENTAL_CENTER_X - CONTAINER_DEPTH_X * 0.5; // 137.9
const BACK_X = SURF_RENTAL_CENTER_X + CONTAINER_DEPTH_X * 0.5;  // 140.5
const BASE_Y = BOARDWALK_HEIGHT;

const WINDOW_WIDTH_Z = 2.95;
const WINDOW_BOTTOM_Y = 0.96;
const WINDOW_TOP_Y = 2.48;


function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

export function buildSurfRental(ctx: SurfRentalContext): SurfRentalHandle {
  const root = new THREE.Group();
  root.name = 'SunwaveSurfRental';
  ctx.scene.add(root);

  // Materials (all large surfaces emissive <= 0.35; only thin light/sign accents > 1.0)
  const steelTex = createWeatheredSteelTexture('#9c9d98', 'rgba(130, 88, 34, 0.42)', true);
  const yellowTrimTex = createWeatheredSteelTexture('#b89426', 'rgba(98, 56, 20, 0.52)', false);

  const containerSteelMat = new THREE.MeshStandardMaterial({
    map: steelTex,
    roughness: 0.74,
    metalness: 0.38,
  });
  const containerRibMat = new THREE.MeshStandardMaterial({
    map: steelTex,
    color: 0xb2b4ae,
    roughness: 0.68,
    metalness: 0.42,
  });
  const yellowFrameMat = new THREE.MeshStandardMaterial({
    map: yellowTrimTex,
    roughness: 0.66,
    metalness: 0.32,
  });
  const darkInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x26282e,
    roughness: 0.9,
    metalness: 0.08,
  });
  const counterWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6f5339,
    roughness: 0.84,
    metalness: 0.04,
  });
  const pipeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7b7f82,
    roughness: 0.52,
    metalness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2d3138,
    roughness: 0.5,
    metalness: 0.62,
  });
  const lightPlasticMat = new THREE.MeshStandardMaterial({
    color: 0xd9d5ca,
    roughness: 0.62,
    metalness: 0.04,
  });
  const tableGreyMat = new THREE.MeshStandardMaterial({
    color: 0x6c7278,
    roughness: 0.78,
    metalness: 0.08,
  });

  const cx = SURF_RENTAL_CENTER_X;
  const cz = SURF_RENTAL_CENTER_Z;
  const halfLen = CONTAINER_LEN_Z * 0.5;
  const halfDepth = CONTAINER_DEPTH_X * 0.5;
  const wallThick = 0.14;

  // ============================================================================
  // 1. SHIPPING CONTAINER SHELL + RECESSED SERVICE WINDOW & INTERIOR
  // ============================================================================
  const sideSectionLen = (CONTAINER_LEN_Z - WINDOW_WIDTH_Z) * 0.5; // 3.525 m each side
  const leftSectionCenterZ = cz - WINDOW_WIDTH_Z * 0.5 - sideSectionLen * 0.5;
  const rightSectionCenterZ = cz + WINDOW_WIDTH_Z * 0.5 + sideSectionLen * 0.5;

  // Front wall left & right of service window (inset cleanly between top/bottom rails & corner posts)
  const panelHeight = CONTAINER_HEIGHT - 0.30;
  const panelCenterY = BASE_Y + CONTAINER_HEIGHT * 0.5;
  const frontLeft = addBox(
    root,
    wallThick,
    panelHeight,
    sideSectionLen - 0.30,
    FRONT_X + wallThick * 0.5,
    panelCenterY,
    leftSectionCenterZ + 0.03,
    containerSteelMat
  );
  const frontRight = addBox(
    root,
    wallThick,
    panelHeight,
    sideSectionLen - 0.30,
    FRONT_X + wallThick * 0.5,
    panelCenterY,
    rightSectionCenterZ - 0.03,
    containerSteelMat
  );

  // Front wall below window (counter apron) & lintel above window yellow header
  const apronH = WINDOW_BOTTOM_Y - 0.15;
  const frontApron = addBox(
    root,
    wallThick,
    apronH,
    WINDOW_WIDTH_Z,
    FRONT_X + wallThick * 0.5,
    BASE_Y + 0.15 + apronH * 0.5,
    cz,
    containerSteelMat
  );
  const lintelBottom = WINDOW_TOP_Y + 0.12;
  const lintelH = Math.max(0.04, CONTAINER_HEIGHT - 0.15 - lintelBottom);
  const frontLintel = addBox(
    root,
    wallThick,
    lintelH,
    WINDOW_WIDTH_Z,
    FRONT_X + wallThick * 0.5,
    BASE_Y + lintelBottom + lintelH * 0.5,
    cz,
    containerSteelMat
  );

  // Back wall (+X), North end wall (-Z), Roof & Walkable interior floor
  // (South end wall +Z is openable via authentic double ISO cargo doors!)
  const backWall = addBox(
    root,
    wallThick,
    panelHeight,
    CONTAINER_LEN_Z - 0.36,
    BACK_X - wallThick * 0.5,
    panelCenterY,
    cz,
    containerSteelMat
  );
  const northWall = addBox(
    root,
    CONTAINER_DEPTH_X - 0.36,
    panelHeight,
    wallThick,
    cx,
    panelCenterY,
    cz - halfLen + wallThick * 0.5,
    containerSteelMat
  );
  const roofPanel = addBox(
    root,
    CONTAINER_DEPTH_X - 0.32,
    0.12,
    CONTAINER_LEN_Z - 0.32,
    cx,
    BASE_Y + CONTAINER_HEIGHT - 0.085,
    cz,
    containerSteelMat
  );

  // Walkable interior plywood floor slab (step-up 0.10 m <= MAX_STEP_HEIGHT, receiveShadow = false per AGENTS.md)
  addBox(
    root,
    CONTAINER_DEPTH_X - 0.28,
    0.08,
    CONTAINER_LEN_Z - 0.2,
    cx,
    BASE_Y + 0.06,
    cz,
    counterWoodMat,
    false,
    false
  );
  // Interior dark steel wall liners
  addBox(
    root,
    0.04,
    CONTAINER_HEIGHT - 0.28,
    CONTAINER_LEN_Z - 0.34,
    BACK_X - wallThick - 0.03,
    BASE_Y + CONTAINER_HEIGHT * 0.5,
    cz,
    darkInteriorMat,
    false,
    false
  );
  addBox(
    root,
    CONTAINER_DEPTH_X - 0.34,
    CONTAINER_HEIGHT - 0.28,
    0.04,
    cx,
    BASE_Y + CONTAINER_HEIGHT * 0.5,
    cz - halfLen + wallThick + 0.03,
    darkInteriorMat,
    false,
    false
  );

  ctx.worldMeshes.push(frontLeft, frontRight, frontApron, frontLintel, backWall, northWall, roofPanel);

  // Vehicle collider covers whole footprint
  ctx.solidVehicleColliders.push({
    minX: FRONT_X - 0.05,
    maxX: BACK_X + 0.05,
    minY: BASE_Y,
    maxY: BASE_Y + CONTAINER_HEIGHT + 0.1,
    minZ: cz - halfLen - 0.05,
    maxZ: cz + halfLen + 0.05,
    tag: 'surf-rental-container',
  });

  ctx.zoneVolumes?.push({
    minX: FRONT_X - 3.9,
    maxX: BACK_X + 1.5,
    minZ: cz - halfLen - 1.5,
    maxZ: cz + halfLen + 1.5,
    priority: 20,
    resolveName: () => 'Sunwave Surf Rental',
  });

  // Walkable player wall colliders (front, back, north, roof + mutable south cargo door collider)
  const southDoorCollider: AABB = {
    minX: FRONT_X,
    maxX: BACK_X,
    minY: BASE_Y,
    maxY: BASE_Y + CONTAINER_HEIGHT,
    minZ: cz + halfLen - 0.18,
    maxZ: cz + halfLen + 0.08,
    tag: 'surf-rental-cargo-doors',
  };
  ctx.colliders.push(
    // Front wall (-X, full length — counter apron prevents walking through window)
    {
      minX: FRONT_X - 0.04,
      maxX: FRONT_X + wallThick + 0.04,
      minY: BASE_Y,
      maxY: BASE_Y + CONTAINER_HEIGHT,
      minZ: cz - halfLen,
      maxZ: cz + halfLen,
      tag: 'surf-rental-wall-front',
    },
    // Back wall (+X, full length)
    {
      minX: BACK_X - wallThick - 0.04,
      maxX: BACK_X + 0.04,
      minY: BASE_Y,
      maxY: BASE_Y + CONTAINER_HEIGHT,
      minZ: cz - halfLen,
      maxZ: cz + halfLen,
      tag: 'surf-rental-wall-back',
    },
    // North end wall (-Z)
    {
      minX: FRONT_X,
      maxX: BACK_X,
      minY: BASE_Y,
      maxY: BASE_Y + CONTAINER_HEIGHT,
      minZ: cz - halfLen - 0.04,
      maxZ: cz - halfLen + wallThick + 0.06,
      tag: 'surf-rental-wall-north',
    },
    // Roof slab
    {
      minX: FRONT_X,
      maxX: BACK_X,
      minY: BASE_Y + CONTAINER_HEIGHT - 0.16,
      maxY: BASE_Y + CONTAINER_HEIGHT + 0.06,
      minZ: cz - halfLen,
      maxZ: cz + halfLen,
      tag: 'surf-rental-roof',
    },
    // Walkable interior floor
    {
      minX: FRONT_X + 0.12,
      maxX: BACK_X - 0.12,
      minY: BASE_Y,
      maxY: BASE_Y + 0.1,
      minZ: cz - halfLen + 0.12,
      maxZ: cz + halfLen - 0.04,
      tag: 'surf-rental-floor',
    },
    // Mutable South cargo door collider (disabled when doors swing open)
    southDoorCollider
  );

  // ============================================================================
  // 2. 3D CORRUGATED STEEL RIBS (InstancedMesh for crisp shadows & high detail)
  // ============================================================================
  const ribSpecs: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const ribPitch = 0.24;

  // Front & back vertical ribs
  for (let z = cz - halfLen + 0.26; z <= cz + halfLen - 0.26; z += ribPitch) {
    // Back wall full-height ribs
    ribSpecs.push({
      x: BACK_X + 0.025,
      y: BASE_Y + CONTAINER_HEIGHT * 0.5,
      z,
      sx: 0.055,
      sy: CONTAINER_HEIGHT - 0.28,
      sz: 0.1,
    });

    // Front wall ribs (skip window opening, add short ribs below counter)
    const inWindow = Math.abs(z - cz) < WINDOW_WIDTH_Z * 0.5 + 0.08;
    if (!inWindow) {
      ribSpecs.push({
        x: FRONT_X - 0.025,
        y: BASE_Y + CONTAINER_HEIGHT * 0.5,
        z,
        sx: 0.055,
        sy: CONTAINER_HEIGHT - 0.28,
        sz: 0.1,
      });
    } else if (Math.abs(z - cz) < WINDOW_WIDTH_Z * 0.5 - 0.08) {
      ribSpecs.push({
        x: FRONT_X - 0.025,
        y: BASE_Y + (WINDOW_BOTTOM_Y - 0.14) * 0.5 + 0.08,
        z,
        sx: 0.055,
        sy: WINDOW_BOTTOM_Y - 0.22,
        sz: 0.1,
      });
    }
  }

  // North end wall ribs only (South end wall has hinged double ISO cargo doors)
  for (let x = FRONT_X + 0.28; x <= BACK_X - 0.28; x += ribPitch) {
    ribSpecs.push({
      x,
      y: BASE_Y + CONTAINER_HEIGHT * 0.5,
      z: cz - (halfLen + 0.025),
      sx: 0.1,
      sy: CONTAINER_HEIGHT - 0.28,
      sz: 0.055,
    });
  }

  // Roof transverse corrugation ribs
  for (let z = cz - halfLen + 0.35; z <= cz + halfLen - 0.35; z += 0.32) {
    ribSpecs.push({
      x: cx,
      y: BASE_Y + CONTAINER_HEIGHT + 0.02,
      z,
      sx: CONTAINER_DEPTH_X - 0.32,
      sy: 0.04,
      sz: 0.12,
    });
  }

  const ribGeo = new THREE.BoxGeometry(1, 1, 1);
  const ribMesh = new THREE.InstancedMesh(ribGeo, containerRibMat, ribSpecs.length);
  ribMesh.castShadow = true;
  ribMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  ribSpecs.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    ribMesh.setMatrixAt(i, dummy.matrix);
  });
  ribMesh.instanceMatrix.needsUpdate = true;
  root.add(ribMesh);

  // ============================================================================
  // 3. WEATHERED YELLOW-OCHRE STRUCTURAL RAILS, CORNER CASTINGS & WINDOW FRAME
  // ============================================================================
  // Top & bottom perimeter rails (trimmed cleanly between ISO corner castings)
  for (const sideX of [-1, 1]) {
    const rx = cx + sideX * (halfDepth - 0.04);
    addBox(root, 0.16, 0.15, CONTAINER_LEN_Z - 0.34, rx, BASE_Y + CONTAINER_HEIGHT - 0.075, cz, yellowFrameMat);
    addBox(root, 0.16, 0.16, CONTAINER_LEN_Z - 0.34, rx, BASE_Y + 0.08, cz, yellowFrameMat);
  }
  // North end perimeter rails (South end has low threshold sill + top header for cargo doors)
  const northRailZ = cz - (halfLen - 0.04);
  addBox(root, CONTAINER_DEPTH_X - 0.34, 0.15, 0.16, cx, BASE_Y + CONTAINER_HEIGHT - 0.075, northRailZ, yellowFrameMat);
  addBox(root, CONTAINER_DEPTH_X - 0.34, 0.16, 0.16, cx, BASE_Y + 0.08, northRailZ, yellowFrameMat);

  const southRailZ = cz + (halfLen - 0.04);
  addBox(root, CONTAINER_DEPTH_X - 0.34, 0.15, 0.16, cx, BASE_Y + CONTAINER_HEIGHT - 0.075, southRailZ, yellowFrameMat);
  addBox(root, CONTAINER_DEPTH_X - 0.34, 0.09, 0.16, cx, BASE_Y + 0.045, southRailZ, yellowFrameMat);

  // ============================================================================
  // 3B. AUTHENTIC OPENABLE ISO DOUBLE CARGO DOORS (SOUTH END +Z) & INTERIOR SHELF
  // ============================================================================
  const rubberGasketMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.92,
    metalness: 0.04,
  });
  const doorHeight = CONTAINER_HEIGHT - 0.26; // 2.48 m
  const doorCenterY = BASE_Y + 0.11 + doorHeight * 0.5;
  const doorLeafW = (CONTAINER_DEPTH_X - 0.34) * 0.5; // 1.13 m per leaf
  const doorZ = cz + halfLen - 0.05;

  const westDoorPivot = new THREE.Group();
  westDoorPivot.position.set(FRONT_X + 0.17, 0, doorZ);
  root.add(westDoorPivot);

  const eastDoorPivot = new THREE.Group();
  eastDoorPivot.position.set(BACK_X - 0.17, 0, doorZ);
  root.add(eastDoorPivot);

  const doorHandles: THREE.Group[] = [];

  const buildCargoDoorLeaf = (
    pivot: THREE.Group,
    dirX: 1 | -1, // +1 for west leaf (extends toward +X), -1 for east leaf (extends toward -X)
    isPrimaryRightDoor: boolean
  ): void => {
    const midX = dirX * (doorLeafW * 0.5);

    // Main steel door panel (recessed cleanly inside perimeter frame)
    addBox(pivot, doorLeafW - 0.15, doorHeight - 0.16, 0.048, midX, doorCenterY, 0, containerSteelMat);

    // Horizontal pressed steel stiffening ribs (5 bands, classic ISO door look)
    for (let i = 0; i < 5; i++) {
      const ry = BASE_Y + 0.36 + i * 0.48;
      addBox(pivot, doorLeafW - 0.18, 0.24, 0.036, midX, ry, 0.038, containerRibMat);
    }

    // Yellow-ochre steel perimeter door frame (non-overlapping top/bottom rails & vertical stiles)
    addBox(pivot, doorLeafW - 0.15, 0.08, 0.095, midX, BASE_Y + 0.11 + doorHeight - 0.04, 0, yellowFrameMat);
    addBox(pivot, doorLeafW - 0.15, 0.08, 0.095, midX, BASE_Y + 0.15, 0, yellowFrameMat);
    addBox(pivot, 0.08, doorHeight, 0.095, dirX * 0.04, doorCenterY, 0, yellowFrameMat);
    addBox(pivot, 0.07, doorHeight, 0.095, dirX * (doorLeafW - 0.035), doorCenterY, 0, yellowFrameMat);

    // Black rubber weather-seal gasket along center meeting edge
    addBox(pivot, 0.032, doorHeight + 0.02, 0.125, dirX * (doorLeafW + 0.012), doorCenterY, 0.005, rubberGasketMat);

    // 4 heavy forged hinges along the outer pivot edge
    for (let h = 0; h < 4; h++) {
      const hy = BASE_Y + 0.32 + h * 0.68;
      addBox(pivot, 0.14, 0.075, 0.055, dirX * 0.06, hy, 0.055, darkMetalMat);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8), pipeSteelMat);
      pin.position.set(0, hy, 0.055);
      pivot.add(pin);
    }

    // 2 vertical galvanized locking rods (Drehstangen) with cam keepers & pivoting lever handles
    const rodOffsets = [0.34, 0.84];
    for (const ro of rodOffsets) {
      const rx = dirX * ro;
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, doorHeight - 0.06, 8),
        pipeSteelMat
      );
      rod.position.set(rx, doorCenterY, 0.082);
      rod.castShadow = true;
      pivot.add(rod);

      // Top & bottom cam-lock keepers + 2 mid guide brackets
      for (const by of [BASE_Y + 0.14, BASE_Y + 0.85, BASE_Y + 1.85, BASE_Y + 0.1 + doorHeight - 0.04]) {
        addBox(pivot, 0.075, 0.065, 0.06, rx, by, 0.068, darkMetalMat);
      }

      // Pivoting locking lever handle (swings outward before door opens!)
      const handlePivot = new THREE.Group();
      handlePivot.position.set(rx, BASE_Y + 1.18, 0.095);
      pivot.add(handlePivot);
      doorHandles.push(handlePivot);

      const handleDir = dirX === 1 ? -1 : 1;
      addBox(handlePivot, 0.24, 0.032, 0.024, handleDir * 0.12, 0, 0.015, pipeSteelMat);
      addBox(handlePivot, 0.1, 0.04, 0.034, handleDir * 0.21, 0, 0.015, rubberGasketMat);
      // Retainer catch plate on door
      addBox(pivot, 0.05, 0.09, 0.03, rx + handleDir * 0.22, BASE_Y + 1.18, 0.065, darkMetalMat);
    }

    // ISO container stencil placard on the primary (west/left-from-outside or east/right-from-outside) door
    if (isPrimaryRightDoor) {
      const stencil = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.5),
        new THREE.MeshStandardMaterial({
          map: createIsoDoorStencilTexture(),
          transparent: true,
          roughness: 0.78,
        })
      );
      stencil.position.set(midX, BASE_Y + 2.02, 0.078);
      pivot.add(stencil);
    }
  };

  buildCargoDoorLeaf(westDoorPivot, 1, false);
  buildCargoDoorLeaf(eastDoorPivot, -1, true);

  // Walkable Interior Storage Shelf & Surf Gear along the North end wall (-Z)
  const shelfZ = cz - halfLen + 0.48;
  for (const sy of [0.16, 0.92, 1.62]) {
    addBox(root, CONTAINER_DEPTH_X - 0.56, 0.05, 0.52, cx, BASE_Y + sy, shelfZ, counterWoodMat, false, false);
  }
  for (const sx of [-0.95, 0.95]) {
    addBox(root, 0.05, 1.9, 0.5, cx + sx, BASE_Y + 1.05, shelfZ, darkMetalMat, false, false);
  }
  // Folded wetsuits & gear crates on the interior shelf
  const wetsuitColors = [0x1c2028, 0x22788a, 0xd8467a, 0x262b36];
  wetsuitColors.forEach((col, i) => {
    addBox(
      root,
      0.38,
      0.16,
      0.34,
      cx - 0.62 + i * 0.42,
      BASE_Y + 1.03,
      shelfZ,
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
      false,
      false
    );
  });
  addBox(root, 0.54, 0.34, 0.38, cx - 0.48, BASE_Y + 1.82, shelfZ, yellowFrameMat, false, false);
  addBox(root, 0.46, 0.28, 0.36, cx + 0.36, BASE_Y + 1.79, shelfZ, tableGreyMat, false, false);

  // Register interactive [F] / [E] prompt at the South cargo doors
  let doorsTargetOpen = false;
  let doorAnimProgress = 0; // 0 = closed, 1 = fully open

  const doorInteractable: WorldInteractable = {
    id: 'surf-rental-cargo-doors',
    label: '[F] Containertüren öffnen',
    position: new THREE.Vector3(cx, BASE_Y + 1.1, cz + halfLen + 0.35),
    radius: 2.6,
    onInteract: () => {
      doorsTargetOpen = !doorsTargetOpen;
      doorInteractable.label = doorsTargetOpen
        ? '[F] Containertüren schließen'
        : '[F] Containertüren öffnen';
    },
  };
  ctx.interactables.push(doorInteractable);

  // Heavy corner posts & ISO twist-lock corner castings (non-overlapping vertical post + proud castings)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = cx + sx * (halfDepth - 0.06);
      const pz = cz + sz * (halfLen - 0.06);
      addBox(root, 0.19, CONTAINER_HEIGHT - 0.38, 0.19, px, BASE_Y + CONTAINER_HEIGHT * 0.5, pz, yellowFrameMat);
      addBox(root, 0.24, 0.2, 0.24, px, BASE_Y + CONTAINER_HEIGHT - 0.08, pz, darkMetalMat);
      addBox(root, 0.24, 0.18, 0.24, px, BASE_Y + 0.09, pz, darkMetalMat);
    }
  }

  // Service window yellow steel frame, counter ledge & security crossbar
  const frameThick = 0.12;
  addBox(
    root,
    0.24,
    CONTAINER_HEIGHT - 0.32,
    frameThick,
    FRONT_X + 0.04,
    BASE_Y + CONTAINER_HEIGHT * 0.5,
    cz - WINDOW_WIDTH_Z * 0.5 - frameThick * 0.5,
    yellowFrameMat
  );
  addBox(
    root,
    0.24,
    CONTAINER_HEIGHT - 0.32,
    frameThick,
    FRONT_X + 0.04,
    BASE_Y + CONTAINER_HEIGHT * 0.5,
    cz + WINDOW_WIDTH_Z * 0.5 + frameThick * 0.5,
    yellowFrameMat
  );
  addBox(
    root,
    0.26,
    frameThick,
    WINDOW_WIDTH_Z,
    FRONT_X + 0.04,
    BASE_Y + WINDOW_TOP_Y + frameThick * 0.5,
    cz,
    yellowFrameMat
  );
  // Service counter top
  addBox(
    root,
    0.46,
    0.07,
    WINDOW_WIDTH_Z + 0.06,
    FRONT_X + 0.04,
    BASE_Y + WINDOW_BOTTOM_Y,
    cz,
    counterWoodMat
  );
  // Horizontal window crossbar (just like reference photo)
  addBox(
    root,
    0.04,
    0.04,
    WINDOW_WIDTH_Z,
    FRONT_X + 0.06,
    BASE_Y + 1.82,
    cz,
    darkMetalMat
  );

  // Interior cash register on left side of counter
  const regX = FRONT_X + 0.42;
  const regZ = cz - 0.92;
  const regY = BASE_Y + WINDOW_BOTTOM_Y + 0.035;
  addBox(root, 0.34, 0.14, 0.38, regX, regY + 0.07, regZ, darkMetalMat, false, false);
  addBox(root, 0.28, 0.16, 0.34, regX + 0.02, regY + 0.21, regZ, lightPlasticMat, false, false);
  const regScreenMat = new THREE.MeshStandardMaterial({
    color: 0x7effa8,
    emissive: 0x35d472,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  addBox(root, 0.02, 0.07, 0.16, regX - 0.12, regY + 0.25, regZ, regScreenMat, false, false);

  // Subtle warm interior fluorescent tube above counter (thin bloom tube > 1.0, zero extra Three.js lights)
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d8,
    emissive: 0xffd18a,
    emissiveIntensity: 1.3,
    roughness: 0.2,
  });
  addBox(root, 0.06, 0.05, 1.8, cx, BASE_Y + CONTAINER_HEIGHT - 0.22, cz, tubeMat, false, false);

  // ============================================================================
  // 4. ROOFTOP SCAFFOLD PIPE FRAME & "SUNWAVE SURF RENTAL" BANNER
  // ============================================================================
  const bannerWidthZ = 5.4;
  const bannerHeight = 1.28;
  const roofTopY = BASE_Y + CONTAINER_HEIGHT;
  const poleX = FRONT_X + 0.16;

  // 2 main banner poles + 1 extra weathered pole on the north-left roof (matching photo)
  const poleConfigs = [
    { z: cz - bannerWidthZ * 0.5 - 0.16, h: 2.38 },
    { z: cz + bannerWidthZ * 0.5 + 0.16, h: 2.48 },
    { z: cz - halfLen + 1.38, h: 2.08 },
  ];

  for (const p of poleConfigs) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, p.h, 8), pipeSteelMat);
    pole.position.set(poleX, roofTopY + p.h * 0.5, p.z);
    pole.castShadow = true;
    root.add(pole);

    // Base flange plate
    addBox(root, 0.18, 0.04, 0.18, poleX, roofTopY + 0.02, p.z, darkMetalMat);
  }

  // Horizontal top & bottom banner support pipes + clamp collars
  const bannerBottomY = roofTopY + 0.08;
  const bannerTopY = bannerBottomY + bannerHeight;
  for (const barY of [bannerBottomY, bannerTopY]) {
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, bannerWidthZ + 0.44, 8),
      pipeSteelMat
    );
    bar.rotation.x = Math.PI * 0.5;
    bar.position.set(poleX, barY, cz);
    bar.castShadow = true;
    root.add(bar);

    for (const side of [-1, 1]) {
      const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8), darkMetalMat);
      clamp.position.set(poleX, barY, cz + side * (bannerWidthZ * 0.5 + 0.16));
      root.add(clamp);
    }
  }

  // Rear diagonal brace struts anchoring the banner frame to the container roof
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.9, 6), pipeSteelMat);
    strut.position.set(poleX + 0.65, roofTopY + 0.68, cz + side * (bannerWidthZ * 0.5 + 0.16));
    strut.rotation.z = 0.72;
    root.add(strut);
  }

  // Double-sided vinyl banner mesh facing -X (front) and +X (back)
  const bannerTex = createBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const bannerGeo = new THREE.PlaneGeometry(bannerWidthZ, bannerHeight, 12, 2);
  // Subtle wind-taut wave in banner vertices
  const bPos = bannerGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i);
    const by = bPos.getY(i);
    const sag = Math.sin((bx / bannerWidthZ + 0.5) * Math.PI) * 0.028 * (1 - Math.abs(by / bannerHeight));
    bPos.setZ(i, sag);
  }
  bannerGeo.computeVertexNormals();
  const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
  bannerMesh.rotation.y = -Math.PI * 0.5;
  bannerMesh.position.set(poleX - 0.04, (bannerBottomY + bannerTopY) * 0.5, cz);
  bannerMesh.castShadow = true;
  bannerMesh.receiveShadow = true;
  root.add(bannerMesh);

  // ============================================================================
  // 5. SCULPTED SURFBOARDS (LEFT, RIGHT & INTERIOR RACK) + BODYBOARDS
  // ============================================================================
  const woodBoardMat = new THREE.MeshStandardMaterial({
    map: createSurfboardTexture('wood'),
    roughness: 0.42,
    metalness: 0.06,
  });
  const repairsBoardMat = new THREE.MeshStandardMaterial({
    map: createSurfboardTexture('repairs'),
    roughness: 0.48,
    metalness: 0.05,
  });
  const lessonsBoardMat = new THREE.MeshStandardMaterial({
    map: createSurfboardTexture('lessons'),
    roughness: 0.48,
    metalness: 0.05,
  });
  const lessonsWideBoardMat = new THREE.MeshStandardMaterial({
    map: createSurfboardTexture('lessons-wide'),
    roughness: 0.48,
    metalness: 0.05,
  });

  let surfBoardIdx = 0;
  const placeSurfboard = (
    height: number,
    width: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    leanZ = 0.08,
    tiltX = 0,
    yaw = 0,
    grabbable = false
  ): void => {
    const board = new THREE.Mesh(createSurfboardGeometry(height, width, 0.055), mat);
    board.position.set(x, y, z);
    board.rotation.order = 'YXZ';
    board.rotation.set(tiltX, yaw, -leanZ);
    board.castShadow = true;
    board.receiveShadow = true;

    // Rear skeg fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.018), darkMetalMat);
    fin.position.set(0.07, 0.22, 0);
    board.add(fin);

    if (grabbable) {
      ctx.scene.add(board);
      surfBoardIdx++;
      ctx.grabbables?.push({
        id: `surf-board-${surfBoardIdx}`,
        label: 'Surfboard',
        mesh: board,
        grabRadius: 0.65,
        centerOffsetY: height * 0.45,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.25,
        held: false,
        sleeping: true,
      });
    } else {
      root.add(board);
    }
  };

  // Left of window (under/beside green umbrella): Wood Longboard, REPAIRS, LESSONS (all grabbable in VR!)
  placeSurfboard(2.34, 0.56, FRONT_X - 0.22, BASE_Y, cz - 3.68, woodBoardMat, 0.09, 0.04, 0.08, true);
  placeSurfboard(2.16, 0.52, FRONT_X - 0.24, BASE_Y, cz - 3.06, repairsBoardMat, 0.1, -0.02, 0.04, true);
  placeSurfboard(2.22, 0.52, FRONT_X - 0.25, BASE_Y, cz - 2.48, lessonsBoardMat, 0.11, -0.14, -0.05, true);

  // Right of window: prominent wide LESSONS board + second board tucked behind (grabbable in VR!)
  placeSurfboard(2.26, 0.52, FRONT_X - 0.18, BASE_Y, cz + 2.02, lessonsBoardMat, 0.07, 0.05, -0.12, true);
  placeSurfboard(2.38, 0.58, FRONT_X - 0.28, BASE_Y, cz + 1.82, lessonsWideBoardMat, 0.11, -0.04, 0.05, true);

  // Inside container behind the counter (4 racked LESSONS boards visible through window!)
  for (let i = 0; i < 4; i++) {
    placeSurfboard(
      2.12,
      0.5,
      BACK_X - 0.42,
      BASE_Y + 0.16,
      cz + 0.02 + i * 0.34,
      lessonsBoardMat,
      0.06,
      0,
      -0.06 + i * 0.03
    );
  }

  // 2 pairs of upright Bodyboards leaning against the counter apron (yellow & turquoise!)
  const bodyYellowMat = new THREE.MeshStandardMaterial({ color: 0xeed95e, roughness: 0.56 });
  const bodyCyanMat = new THREE.MeshStandardMaterial({ color: 0x52b6c8, roughness: 0.56 });
  const bodyCoralMat = new THREE.MeshStandardMaterial({ color: 0xd65343, roughness: 0.6 });
  const bodyNavyMat = new THREE.MeshStandardMaterial({ color: 0x3a5270, roughness: 0.6 });

  const bodyGeo = createBodyboardGeometry(1.06, 0.54, 0.048);
  const bodyPlacements: Array<{ x: number; z: number; mat: THREE.Material; lean: number }> = [
    { x: FRONT_X - 0.16, z: cz + 0.52, mat: bodyNavyMat, lean: 0.08 },
    { x: FRONT_X - 0.24, z: cz + 0.52, mat: bodyYellowMat, lean: 0.11 },
    { x: FRONT_X - 0.16, z: cz + 1.14, mat: bodyCoralMat, lean: 0.08 },
    { x: FRONT_X - 0.24, z: cz + 1.14, mat: bodyCyanMat, lean: 0.11 },
  ];
  bodyPlacements.forEach((bp, idx) => {
    const bb = new THREE.Mesh(bodyGeo, bp.mat);
    bb.position.set(bp.x, BASE_Y, bp.z);
    bb.rotation.z = -bp.lean;
    bb.castShadow = true;
    bb.receiveShadow = true;
    ctx.scene.add(bb);
    ctx.grabbables?.push({
      id: `surf-bodyboard-${idx + 1}`,
      label: 'Bodyboard',
      mesh: bb,
      grabRadius: 0.48,
      centerOffsetY: 0.52,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.35,
      held: false,
      sleeping: true,
    });
  });

  // ============================================================================
  // 6. RETRO BEACHSIDE ATM MACHINE (Right of LESSONS Surfboard)
  // ============================================================================
  const atmX = FRONT_X - 0.38;
  const atmZ = cz + 2.72;
  const atmBodyMat = new THREE.MeshStandardMaterial({
    color: 0x62666e,
    roughness: 0.54,
    metalness: 0.45,
  });
  const atmScreenMat = new THREE.MeshStandardMaterial({
    map: createAtmScreenTexture(),
    emissive: 0x3582c4,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const atmSignMat = new THREE.MeshStandardMaterial({
    map: createAtmSignTexture(),
    emissive: 0x45c8ff,
    emissiveIntensity: 1.25, // Thin glowing ATM topper sign
    roughness: 0.25,
  });

  // Lower cabinet & upper recessed terminal head
  addBox(root, 0.58, 0.82, 0.62, atmX, BASE_Y + 0.41, atmZ, darkMetalMat);
  addBox(root, 0.6, 0.68, 0.64, atmX, BASE_Y + 1.16, atmZ, atmBodyMat);
  // Screen & keypad bezel facing -X
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), atmScreenMat);
  screenMesh.rotation.y = -Math.PI * 0.5;
  screenMesh.position.set(atmX - 0.305, BASE_Y + 1.25, atmZ);
  root.add(screenMesh);

  // Angled stainless keypad shelf & card/cash slots
  addBox(root, 0.16, 0.04, 0.42, atmX - 0.33, BASE_Y + 0.98, atmZ, lightPlasticMat);
  addBox(root, 0.03, 0.05, 0.22, atmX - 0.305, BASE_Y + 0.88, atmZ, darkMetalMat);

  // Illuminated ATM topper sign
  addBox(root, 0.22, 0.22, 0.42, atmX - 0.06, BASE_Y + 1.62, atmZ, darkMetalMat);
  const atmSignFront = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.18), atmSignMat);
  atmSignFront.rotation.y = -Math.PI * 0.5;
  atmSignFront.position.set(atmX - 0.175, BASE_Y + 1.62, atmZ);
  root.add(atmSignFront);

  ctx.colliders.push({
    minX: atmX - 0.35,
    maxX: atmX + 0.35,
    minY: BASE_Y,
    maxY: BASE_Y + 1.75,
    minZ: atmZ - 0.35,
    maxZ: atmZ + 0.35,
    tag: 'surf-rental-atm',
  });

  // ============================================================================
  // 7. WALL POSTERS: COASTAL SURF MAP (RIGHT) & RENTAL RATES BOARD (LEFT)
  // ============================================================================
  const mapPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 2.08),
    new THREE.MeshStandardMaterial({
      map: createMapPosterTexture(),
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  mapPoster.rotation.y = -Math.PI * 0.5;
  mapPoster.position.set(FRONT_X - 0.065, BASE_Y + 1.44, cz + 4.02);
  root.add(mapPoster);

  const infoPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.15),
    new THREE.MeshStandardMaterial({
      map: createInfoBoardTexture(),
      roughness: 0.76,
      metalness: 0.02,
    })
  );
  infoPoster.rotation.y = -Math.PI * 0.5;
  infoPoster.position.set(FRONT_X - 0.065, BASE_Y + 1.62, cz - 4.38);
  root.add(infoPoster);

  // ============================================================================
  // 8. LEFT PATIO AREA: GREEN PROMO UMBRELLA, PLASTIC CHAIR, SEATED PERSON & TABLE
  // ============================================================================
  const umbX = FRONT_X - 0.88;
  const umbZ = cz - 3.92;

  // Heavy molded umbrella base
  const umbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.14, 12), darkMetalMat);
  umbBase.position.set(umbX, BASE_Y + 0.07, umbZ);
  umbBase.castShadow = true;
  umbBase.receiveShadow = true;
  root.add(umbBase);

  // Umbrella pole
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 2.38, 8), pipeSteelMat);
  umbPole.position.set(umbX, BASE_Y + 1.24, umbZ);
  umbPole.castShadow = true;
  root.add(umbPole);

  // Dark-green octagonal canopy with coastal logo
  const canopyMat = new THREE.MeshStandardMaterial({
    map: createUmbrellaCanopyTexture(),
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const canopyCone = new THREE.Mesh(new THREE.ConeGeometry(1.26, 0.36, 8, 1, true), canopyMat);
  canopyCone.position.set(umbX, BASE_Y + 2.34, umbZ);
  canopyCone.castShadow = true;
  canopyCone.receiveShadow = true;
  root.add(canopyCone);

  // Umbrella valance skirt
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.28, 0.14, 8, 1, true), canopyMat);
  valance.position.set(umbX, BASE_Y + 2.1, umbZ);
  valance.castShadow = true;
  root.add(valance);

  // Molded plastic lawn chair under umbrella (facing -X / slightly NW)
  const chairGroup = new THREE.Group();
  chairGroup.position.set(umbX - 0.14, BASE_Y, umbZ - 0.66);
  chairGroup.rotation.y = -0.35;
  root.add(chairGroup);

  addBox(chairGroup, 0.48, 0.045, 0.48, 0, 0.44, 0, lightPlasticMat); // seat
  addBox(chairGroup, 0.045, 0.52, 0.46, 0.22, 0.7, 0, lightPlasticMat); // backrest
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.2, 0.2]) {
      addBox(chairGroup, 0.04, 0.44, 0.04, lx, 0.22, lz, lightPlasticMat);
    }
  }
  for (const lz of [-0.23, 0.23]) {
    addBox(chairGroup, 0.44, 0.04, 0.045, 0, 0.62, lz, lightPlasticMat); // armrests
    addBox(chairGroup, 0.04, 0.18, 0.04, -0.19, 0.53, lz, lightPlasticMat);
  }

  // Seated Beachgoer / Attendant (subtle breathing + head-scan idle animation)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd5a17e, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6e, roughness: 0.85 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x5c7a96, roughness: 0.86 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1a1e, roughness: 0.82 });

  const personUpper = new THREE.Group();
  personUpper.position.set(0.08, 0.48, 0);
  chairGroup.add(personUpper);

  // Torso leaning casually slightly forward
  const torso = addBox(personUpper, 0.24, 0.46, 0.36, -0.02, 0.24, 0, shirtMat);
  torso.rotation.z = 0.12;

  // Head group for gentle look-around animation
  const personHead = new THREE.Group();
  personHead.position.set(-0.06, 0.54, 0);
  personUpper.add(personHead);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skinMat);
  headMesh.castShadow = true;
  personHead.add(headMesh);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.122, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.position.y = 0.015;
  personHead.add(hairCap);

  // Arms resting on knees
  for (const side of [-1, 1]) {
    const upperArm = addBox(personUpper, 0.1, 0.26, 0.1, -0.05, 0.28, side * 0.22, shirtMat);
    upperArm.rotation.z = 0.38;
    const forearm = addBox(personUpper, 0.24, 0.08, 0.08, -0.22, 0.14, side * 0.19, skinMat);
    forearm.rotation.z = -0.22;
  }

  // Seated thighs, calves & sandals
  for (const side of [-1, 1]) {
    addBox(chairGroup, 0.38, 0.13, 0.14, -0.14, 0.51, side * 0.12, shortsMat);
    addBox(chairGroup, 0.11, 0.42, 0.11, -0.32, 0.26, side * 0.13, skinMat);
    addBox(chairGroup, 0.22, 0.05, 0.11, -0.38, 0.03, side * 0.13, darkMetalMat);
  }

  // Folding outdoor patio table to the north-left of the seated person
  const tableX = FRONT_X - 1.15;
  const tableZ = cz - 5.38;
  addBox(root, 0.84, 0.06, 1.32, tableX, BASE_Y + 0.74, tableZ, tableGreyMat);
  for (const lx of [-0.34, 0.34]) {
    for (const lz of [-0.56, 0.56]) {
      addBox(root, 0.055, 0.72, 0.055, tableX + lx, BASE_Y + 0.36, tableZ + lz, tableGreyMat);
    }
  }
  // Small props on the table (surf wax box + sunscreen bottle)
  addBox(root, 0.11, 0.05, 0.11, tableX - 0.12, BASE_Y + 0.795, tableZ + 0.22, lightPlasticMat, false, false);
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.04, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4a836, roughness: 0.4 })
  );
  bottle.position.set(tableX + 0.1, BASE_Y + 0.85, tableZ - 0.15);
  root.add(bottle);

  // Patio umbrella + table colliders
  ctx.colliders.push(
    {
      minX: umbX - 0.42,
      maxX: umbX + 0.36,
      minY: BASE_Y,
      maxY: BASE_Y + 1.2,
      minZ: umbZ - 0.96,
      maxZ: umbZ + 0.36,
      tag: 'surf-rental-patio',
    },
    {
      minX: tableX - 0.45,
      maxX: tableX + 0.45,
      minY: BASE_Y,
      maxY: BASE_Y + 0.8,
      minZ: tableZ - 0.68,
      maxZ: tableZ + 0.68,
      tag: 'surf-rental-table',
    }
  );

  if (ctx.shopHooks) {
    const hooks = ctx.shopHooks;
    ctx.interactables.push({
      id: 'shop-surf-rental',
      label: '[F] Einkaufen — Palm Beach Surf Rental',
      position: new THREE.Vector3(FRONT_X - 0.9, BASE_Y + 1.0, SURF_RENTAL_CENTER_Z - 1.5),
      radius: 3.2,
      onInteract: () => hooks.onOpenShop('surf'),
    });
  }

  return {
    update(elapsed: number, dt: number): void {
      // Gentle idle breathing & beach-watching head turn
      personUpper.position.y = 0.48 + Math.sin(elapsed * 1.9) * 0.006;
      personHead.rotation.y = Math.sin(elapsed * 0.55) * 0.26;
      personHead.rotation.x = Math.sin(elapsed * 0.35 + 1.1) * 0.05;

      // Smooth ISO cargo door animation (handles unlatch first, then staggered double-leaf swing)
      const target = doorsTargetOpen ? 1 : 0;
      if (doorAnimProgress !== target) {
        const speed = 0.9; // ~1.1s full open/close
        if (doorAnimProgress < target) {
          doorAnimProgress = Math.min(target, doorAnimProgress + dt * speed);
        } else {
          doorAnimProgress = Math.max(target, doorAnimProgress - dt * speed);
        }

        // Phase 1 (0..0.18): locking lever handles swing outward
        const handleT = Math.min(1, doorAnimProgress / 0.18);
        const handleAngle = handleT * 1.25;
        for (let i = 0; i < doorHandles.length; i++) {
          const isWest = i < 2;
          doorHandles[i].rotation.y = isWest ? handleAngle : -handleAngle;
        }

        // Phase 2: Right (East) primary leaf leads, Left (West) leaf follows slightly staggered
        const eastT = Math.min(1, Math.max(0, (doorAnimProgress - 0.14) / 0.78));
        const westT = Math.min(1, Math.max(0, (doorAnimProgress - 0.24) / 0.76));
        const smoothEast = eastT * eastT * (3 - 2 * eastT);
        const smoothWest = westT * westT * (3 - 2 * westT);

        // East leaf swings outward toward +Z/+X (+123°, stays clear of seawall); West leaf swings outward (-130°)
        eastDoorPivot.rotation.y = smoothEast * 2.15;
        westDoorPivot.rotation.y = -smoothWest * 2.27;

        // Enable walkable entry once doors are >45% open; re-lock collider when closing
        if (doorAnimProgress > 0.45) {
          southDoorCollider.minY = -100;
          southDoorCollider.maxY = -99;
        } else {
          southDoorCollider.minY = BASE_Y;
          southDoorCollider.maxY = BASE_Y + CONTAINER_HEIGHT;
        }
      }
    },
  };
}

