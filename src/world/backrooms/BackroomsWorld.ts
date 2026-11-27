import * as THREE from 'three';
import { SpatialAABBGrid, SpatialMeshGrid } from '../../engine/SpatialGrid';
import type { AABB, WorldBounds, WorldInteractable } from '../../types';
import { createSeededRandom } from '../CityLayout';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  getGeorgianDropCeilingTexture,
  getGeorgianLiminalCarpetTexture,
  getGeorgianLiminalWallpaperTexture,
} from '../georgian/GeorgianTextures';
import { createBackroomsEntity } from './BackroomsEntity';

export type BackroomsAmbientSoundKind = 'footsteps' | 'movement' | 'retreat' | 'shriek';

export interface BackroomsWorldConfig {
  /** Exact world X of the Georgian 2nd-floor N-S corridor center (79.5) */
  anchorX: number;
  /** Exact world Z of the Georgian 2nd-floor South L-corner center (-64.0) */
  anchorZ: number;
  /** Exact world floor Y matching the Georgian 2nd-floor slab (~9.53) */
  floorY: number;
  /** Exact world ceiling Y matching the Georgian 2nd-floor ceiling (~13.45) */
  ceilY: number;
  /** Georgian Hotel Lobby elevator return target */
  lobbyReturnPos: THREE.Vector3;
  lobbyReturnYaw: number;
  /** Callback when the player uses the materialized twin elevators to return to the Lobby */
  onReturnToLobby: () => void;
  /** Optional 3D spatial ambient audio callback (distant footsteps, quiet movement, entity retreat) */
  onAmbientSound?: (
    kind: BackroomsAmbientSoundKind,
    x: number,
    y: number,
    z: number,
    gainScale?: number
  ) => void;
}

export interface BackroomsWorldHandle {
  readonly root: THREE.Group;
  readonly colliders: AABB[];
  readonly solidVehicleColliders: AABB[];
  readonly worldMeshes: THREE.Object3D[];
  readonly interactables: WorldInteractable[];
  readonly bounds: WorldBounds;
  readonly floorY: number;
  readonly ceilY: number;
  onEntered(): void;
  queryColliders(minX: number, maxX: number, minZ: number, maxZ: number, out?: AABB[]): readonly AABB[];
  queryCameraMeshes(p0: THREE.Vector3, p1: THREE.Vector3, out?: THREE.Object3D[]): readonly THREE.Object3D[];
  update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void;
}

const ELEVATOR_APPEAR_DELAY_SEC = 60.0;

/**
 * Builds the seamless Backrooms Level 0 parallel dimension:
 * - Aligned millimeter-for-millimeter (walls, carpet/ceiling texel density, fluorescent lights)
 *   with the Georgian Hotel 2nd-floor L-corner so stepping around the corner is imperceptible.
 * - Clean, open, easy-to-navigate Level 0 office labyrinth (wide rooms, occasional pillars &
 *   simple partition walls) stretching in every direction — including behind you where the
 *   hotel elevators vanished.
 * - After 60 seconds (1 minute) inside the Backrooms, the twin brass Georgian Hotel elevators
 *   materialize nearby in an open cell so the player can ride back to the Lobby.
 */
export function buildBackroomsWorld(
  scene: THREE.Scene,
  cfg: BackroomsWorldConfig
): BackroomsWorldHandle {
  const {
    anchorX,
    anchorZ,
    floorY,
    ceilY,
    lobbyReturnPos,
    lobbyReturnYaw,
    onReturnToLobby,
    onAmbientSound,
  } = cfg;
  const colliders: AABB[] = [];
  const solidVehicleColliders: AABB[] = [];
  const worldMeshes: THREE.Object3D[] = [];
  const interactables: WorldInteractable[] = [];

  const root = new THREE.Group();
  root.name = 'BackroomsLevel0World';
  root.visible = false;
  scene.add(root);

  const kit = new WorldBuilder(
    {
      scene: root as unknown as THREE.Scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
    },
    'BackroomsLabyrinth'
  );

  // Grid parameters: 5.0m cell size matches the Georgian 2nd-floor corridor width EXACTLY!
  const cell = 5.0;
  const halfGrid = 14; // 29 x 29 cells = 145m x 145m labyrinth
  const totalSpan = (halfGrid * 2 + 1) * cell; // 145 m
  const clearH = ceilY - floorY;

  // Lower emissive so the 4 real moving ceiling PointLights carve dramatic light pools & dark corners!
  const wallMat = createWallMaterial({
    map: getGeorgianLiminalWallpaperTexture(4, 1),
    emissive: 0x463d14,
    emissiveIntensity: 0.16,
    roughness: 0.86,
  });
  const plainYellowWallMat = createWallMaterial({
    color: 0xdcc968,
    emissive: 0x423914,
    emissiveIntensity: 0.15,
    roughness: 0.86,
  });
  const baseboardMat = createWallMaterial({
    color: 0xe2dec2,
    emissive: 0x3a3624,
    emissiveIntensity: 0.14,
    roughness: 0.72,
  });
  const outletMat = getSolidMaterial(0xdad6bc, 0.65, 0.04);
  const floorMat = createWallMaterial({
    map: getGeorgianLiminalCarpetTexture(29, 29),
    emissive: 0x3e361a,
    emissiveIntensity: 0.2,
    roughness: 0.94,
    metalness: 0.0,
  });
  const ceilMat = createWallMaterial({
    map: getGeorgianDropCeilingTexture(29, 29),
    emissive: 0x3b3414,
    emissiveIntensity: 0.18,
    roughness: 0.88,
  });
  const chairWoodMat = getSolidMaterial(0x6e4726, 0.72, 0.05);
  const chairSeatMat = getSolidMaterial(0x3a4a3c, 0.86, 0.02);
  const fluorMat = createNeonMaterial(0xf7fae6, 1.6);
  const flickerFluorMat = createNeonMaterial(0xf7fae6, 1.52, undefined, true);
  const brassMat = getSolidMaterial(0xd9a83c, 0.32, 0.7);
  const darkTealMat = getSolidMaterial(0x1f4e52, 0.65, 0.08);
  const elevGlowMat = createNeonMaterial(0xffd97d, 1.55);

  // 1. Continuous damp tan carpet floor & acoustic drop ceiling (receiveShadow = false)
  kit.addInteriorSlab(totalSpan, 0.16, totalSpan, anchorX, floorY - 0.16, anchorZ, floorMat, true, 'backrooms-floor');
  kit.addInteriorSlab(totalSpan, 0.16, totalSpan, anchorX, ceilY - 0.16, anchorZ, ceilMat, false, 'backrooms-ceil');

  // 2. Organic Randomized Rooms-and-Corridors Generator (NO regular matrix!)
  //    Grid indices: ix, iz ∈ [0 .. gridN - 1], where center (halfGrid, halfGrid) = (anchorX, anchorZ)
  //    Every uncarved cell bordering a carved cell becomes a single solid 5m x 5m block ->
  //    100% razor-sharp seamless 90° inside & outside corners with ZERO notches or end-cap seams!
  const rand = createSeededRandom(1986077);
  const gridN = halfGrid * 2 + 1; // 29 x 29 cells
  const carved = new Uint8Array(gridN * gridN);
  const idxOf = (ix: number, iz: number): number => iz * gridN + ix;
  const isCarved = (ix: number, iz: number): boolean =>
    ix >= 0 && ix < gridN && iz >= 0 && iz < gridN && carved[idxOf(ix, iz)] === 1;
  const carve = (ix: number, iz: number): void => {
    if (ix >= 1 && ix < gridN - 1 && iz >= 1 && iz < gridN - 1) {
      carved[idxOf(ix, iz)] = 1;
    }
  };

  interface OrganicRoom {
    x0: number;
    z0: number;
    w: number;
    h: number;
    cx: number;
    cz: number;
  }
  const rooms: OrganicRoom[] = [];
  const openCells: Array<{ gx: number; gz: number; wx: number; wz: number }> = [];

  // Carve the exact seamless entry L-corner corridor matching Georgian Hotel 2. Stock:
  // (0, 0) = corner, (0, -1..-2) = N-S entry, (-1..-3, 0) = W-turning corridor
  for (let gz = -2; gz <= 0; gz++) carve(halfGrid, halfGrid + gz);
  for (let gx = -3; gx <= 0; gx++) carve(halfGrid + gx, halfGrid);

  // Place an organic entry hall directly North of where the hotel elevators vanished
  const northHall: OrganicRoom = {
    x0: halfGrid - 2,
    z0: halfGrid - 5,
    w: 4,
    h: 3,
    cx: halfGrid,
    cz: halfGrid - 4,
  };
  // Place an organic chamber directly West around the corner
  const westHall: OrganicRoom = {
    x0: halfGrid - 6,
    z0: halfGrid - 1,
    w: 3,
    h: 3,
    cx: halfGrid - 5,
    cz: halfGrid,
  };
  for (const r of [northHall, westHall]) {
    rooms.push(r);
    for (let x = r.x0; x < r.x0 + r.w; x++) {
      for (let z = r.z0; z < r.z0 + r.h; z++) carve(x, z);
    }
  }

  // Generate 42 varied, irregularly sized rectangular rooms across the 145m x 145m space
  for (let attempt = 0; attempt < 110 && rooms.length < 44; attempt++) {
    const w = 1 + Math.floor(rand() * 4); // 1..4 cells (5m..20m wide!)
    const h = 1 + Math.floor(rand() * 4); // 1..4 cells (5m..20m deep!)
    if (w === 1 && h === 1) continue;
    const x0 = 1 + Math.floor(rand() * (gridN - 2 - w));
    const z0 = 1 + Math.floor(rand() * (gridN - 2 - h));

    // Keep the immediate entry L-corner walls intact so the transition corner stays exact!
    if (x0 <= halfGrid + 1 && x0 + w >= halfGrid - 3 && z0 <= halfGrid + 1 && z0 + h >= halfGrid - 2) {
      continue;
    }

    // Allow occasional room overlap for organic L/T-shaped halls, while keeping variety
    let overlapCount = 0;
    for (let x = x0; x < x0 + w; x++) {
      for (let z = z0; z < z0 + h; z++) {
        if (isCarved(x, z)) overlapCount++;
      }
    }
    if (overlapCount > Math.floor(w * h * 0.35)) continue;

    for (let x = x0; x < x0 + w; x++) {
      for (let z = z0; z < z0 + h; z++) carve(x, z);
    }
    rooms.push({
      x0,
      z0,
      w,
      h,
      cx: x0 + Math.floor(w * 0.5),
      cz: z0 + Math.floor(h * 0.5),
    });
  }

  // Connect rooms with organic L-shaped corridors (chain + extra random loops so there are no frustrating dead ends!)
  const carveCorridor = (xA: number, zA: number, xB: number, zB: number, horizFirst: boolean): void => {
    let x = xA;
    let z = zA;
    if (horizFirst) {
      while (x !== xB) {
        carve(x, z);
        x += x < xB ? 1 : -1;
      }
      while (z !== zB) {
        carve(x, z);
        z += z < zB ? 1 : -1;
      }
    } else {
      while (z !== zB) {
        carve(x, z);
        z += z < zB ? 1 : -1;
      }
      while (x !== xB) {
        carve(x, z);
        x += x < xB ? 1 : -1;
      }
    }
    carve(xB, zB);
  };

  for (let i = 1; i < rooms.length; i++) {
    // Connect each room to its nearest earlier room
    let nearestIdx = 0;
    let bestD = Infinity;
    for (let j = 0; j < i; j++) {
      const d = Math.abs(rooms[i].cx - rooms[j].cx) + Math.abs(rooms[i].cz - rooms[j].cz);
      if (d < bestD) {
        bestD = d;
        nearestIdx = j;
      }
    }
    carveCorridor(rooms[i].cx, rooms[i].cz, rooms[nearestIdx].cx, rooms[nearestIdx].cz, rand() < 0.5);
    // Add an extra loop connection 40% of the time for organic branching!
    if (rand() < 0.4) {
      const other = Math.floor(rand() * i);
      carveCorridor(rooms[i].cx, rooms[i].cz, rooms[other].cx, rooms[other].cz, rand() < 0.5);
    }
  }

  // Re-enforce exact entry L-corner outer walls (keep cells directly outside the L-turn uncarved)
  carved[idxOf(halfGrid + 1, halfGrid)] = 0;
  carved[idxOf(halfGrid + 1, halfGrid - 1)] = 0;
  carved[idxOf(halfGrid, halfGrid + 1)] = 0;
  carved[idxOf(halfGrid - 1, halfGrid + 1)] = 0;
  carved[idxOf(halfGrid - 2, halfGrid + 1)] = 0;
  carved[idxOf(halfGrid - 1, halfGrid - 1)] = 0;
  carved[idxOf(halfGrid - 2, halfGrid - 1)] = 0;

  // Helper for a thick architectural wall-pier with cream top & bottom trim collars (Reference Image #1)
  const addTrimmedPier = (wx: number, wz: number): void => {
    kit.placeBoxOn(1.15, clearH - 0.16, 1.15, wx, floorY, wz, plainYellowWallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      receiveShadow: false,
      tag: 'backrooms-pier',
    });
    kit.placeBoxOn(1.22, 0.22, 1.22, wx, floorY, wz, baseboardMat, {
      castShadow: false,
      tag: 'backrooms-pier-base',
    });
    kit.placeBoxOn(1.22, 0.2, 1.22, wx, ceilY - 0.36, wz, baseboardMat, {
      castShadow: false,
      tag: 'backrooms-pier-cap',
    });
  };

  // Helper for an eerie lonely wooden office chair tucked against a wall (Reference Image #4)
  const addLonelyChair = (wx: number, wz: number, yaw: number): void => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    kit.placeBoxOn(0.46, 0.06, 0.46, wx, floorY + 0.44, wz, chairSeatMat, {
      collidePlayer: true,
      castShadow: false,
      tag: 'backrooms-chair-seat',
    });
    for (const [lx, lz] of [
      [-0.19, -0.19],
      [0.19, -0.19],
      [-0.19, 0.19],
      [0.19, 0.19],
    ]) {
      const rx = lx * cosY - lz * sinY;
      const rz = lx * sinY + lz * cosY;
      kit.placeBoxOn(0.05, 0.44, 0.05, wx + rx, floorY, wz + rz, chairWoodMat, {
        castShadow: false,
        tag: 'backrooms-chair-leg',
      });
    }
    const bx = -0.2 * sinY;
    const bz = -0.2 * cosY;
    kit.addStaticGeometry(new THREE.BoxGeometry(0.44, 0.48, 0.05), chairWoodMat, wx + bx, floorY + 0.72, wz + bz, {
      rotY: yaw,
      castShadow: false,
      tag: 'backrooms-chair-back',
    });
  };

  // 4. Emit seamless solid 5m x 5m wall blocks for uncarved boundary cells + ceiling lights in carved cells!
  const halfSpan = totalSpan * 0.5;
  const bbThick = 0.04;
  const bbHalf = bbThick * 0.5;

  for (let ix = 0; ix < gridN; ix++) {
    for (let iz = 0; iz < gridN; iz++) {
      const gx = ix - halfGrid;
      const gz = iz - halfGrid;
      const wx = anchorX + gx * cell;
      const wz = anchorZ + gz * cell;

      if (isCarved(ix, iz)) {
        // Record open carved cells (away from the immediate entry turn) for elevator spawning
        if (Math.abs(gx) > 2 || Math.abs(gz) > 2) {
          openCells.push({ gx, gz, wx, wz });
        }

        // Square 1.15m x 1.15m fluorescent ceiling panels
        const isEntryN = gx === 0 && gz >= -2 && gz <= 0;
        const isEntryW = gz === 0 && gx >= -2 && gx <= -1;
        if (isEntryN || isEntryW || ((ix + iz) % 2 === 0 && rand() > 0.16)) {
          const isFlicker = !isEntryN && !isEntryW && rand() > 0.93;
          kit.addBox(
            1.15,
            0.05,
            1.15,
            wx,
            ceilY - 0.19,
            wz,
            isFlicker ? flickerFluorMat : fluorMat,
            { castShadow: false, receiveShadow: false, tag: 'backrooms-fluor' }
          );
        }
        continue;
      }

      // Uncarved cell: check if it touches any carved cell (4 cardinal neighbors)
      const openN = isCarved(ix, iz - 1);
      const openS = isCarved(ix, iz + 1);
      const openW = isCarved(ix - 1, iz);
      const openE = isCarved(ix + 1, iz);
      if (!openN && !openS && !openW && !openE) continue;

      // Single solid 5m x 5m wallpapered block -> ZERO corner notches, ZERO stretched end-caps!
      kit.placeBoxOn(cell, clearH - 0.16, cell, wx, floorY, wz, wallMat, {
        collidePlayer: true,
        cameraBlock: true,
        castShadow: false,
        receiveShadow: false,
        tag: 'backrooms-wall-block',
      });

      // Seamless mitered baseboards along every exposed face (N/S strips wrap outside corners flush!)
      if (openN) {
        const extW = openW ? bbThick : 0;
        const extE = openE ? bbThick : 0;
        const len = cell + extW + extE;
        kit.placeBoxOn(len, 0.16, bbThick, wx + (extE - extW) * 0.5, floorY, wz - cell * 0.5 - bbHalf, baseboardMat, {
          castShadow: false,
          receiveShadow: false,
          tag: 'backrooms-baseboard',
        });
        if (rand() < 0.14) {
          kit.addBox(0.09, 0.14, 0.03, wx, floorY + 0.34, wz - cell * 0.5 - 0.016, outletMat, {
            castShadow: false,
            tag: 'backrooms-outlet',
          });
        }
      }
      if (openS) {
        const extW = openW ? bbThick : 0;
        const extE = openE ? bbThick : 0;
        const len = cell + extW + extE;
        kit.placeBoxOn(len, 0.16, bbThick, wx + (extE - extW) * 0.5, floorY, wz + cell * 0.5 + bbHalf, baseboardMat, {
          castShadow: false,
          receiveShadow: false,
          tag: 'backrooms-baseboard',
        });
        if (rand() < 0.14) {
          kit.addBox(0.09, 0.14, 0.03, wx, floorY + 0.34, wz + cell * 0.5 + 0.016, outletMat, {
            castShadow: false,
            tag: 'backrooms-outlet',
          });
        }
      }
      if (openW) {
        kit.placeBoxOn(bbThick, 0.16, cell, wx - cell * 0.5 - bbHalf, floorY, wz, baseboardMat, {
          castShadow: false,
          receiveShadow: false,
          tag: 'backrooms-baseboard',
        });
        if (rand() < 0.14) {
          kit.addBox(0.03, 0.14, 0.09, wx - cell * 0.5 - 0.016, floorY + 0.34, wz, outletMat, {
            castShadow: false,
            tag: 'backrooms-outlet',
          });
        }
      }
      if (openE) {
        kit.placeBoxOn(bbThick, 0.16, cell, wx + cell * 0.5 + bbHalf, floorY, wz, baseboardMat, {
          castShadow: false,
          receiveShadow: false,
          tag: 'backrooms-baseboard',
        });
        if (rand() < 0.14) {
          kit.addBox(0.03, 0.14, 0.09, wx + cell * 0.5 + 0.016, floorY + 0.34, wz, outletMat, {
            castShadow: false,
            tag: 'backrooms-outlet',
          });
        }
      }
    }
  }

  // 5. Add organic architectural details inside larger carved rooms (soffit beams, rare trimmed piers, lonely chairs)
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    const centerX = anchorX + (r.x0 + r.w * 0.5 - 0.5 - halfGrid) * cell;
    const centerZ = anchorZ + (r.z0 + r.h * 0.5 - 0.5 - halfGrid) * cell;

    // Ceiling drop-soffit beam across larger rooms (Reference Image #4)
    if (r.w >= 3 && rand() < 0.55) {
      kit.addBox(r.w * cell - 0.5, 0.36, 0.42, centerX, ceilY - 0.36, centerZ, plainYellowWallMat, {
        castShadow: false,
        tag: 'backrooms-soffit-beam',
      });
    }
    // Rare trimmed architectural pier inside big open halls (Reference Image #1)
    if (r.w >= 3 && r.h >= 3 && rand() < 0.45) {
      addTrimmedPier(centerX + (rand() - 0.5) * 2.5, centerZ + (rand() - 0.5) * 2.5);
    }
    // Occasional lonely wooden chairs along a solid North wall (Reference Image #4)
    if (r.w >= 2 && !isCarved(r.cx, r.z0 - 1) && rand() < 0.24) {
      const wallZ = anchorZ + (r.z0 - halfGrid) * cell - cell * 0.5 + 0.6;
      const chairX = anchorX + (r.cx - halfGrid) * cell;
      addLonelyChair(chairX - 0.45, wallZ, 0.08);
      if (rand() < 0.5) addLonelyChair(chairX + 0.4, wallZ + 0.08, -0.22);
    }
  }

  // Merge all static labyrinth geometry into minimal draw-calls!
  kit.flush();

  // 5. Twin Brass Art Deco Return Elevators (hidden until 60 seconds have elapsed in the Backrooms!)
  const elevGroup = new THREE.Group();
  elevGroup.name = 'BackroomsReturnElevators';
  elevGroup.visible = false;

  // Freestanding yellow-wallpapered elevator shaft wall backing the twin brass doors
  const shaftWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, clearH - 0.18, 0.42), wallMat);
  shaftWall.position.set(0, (clearH - 0.18) * 0.5, -0.25);
  elevGroup.add(shaftWall);

  for (const exOff of [-1.15, 1.15]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.14), brassMat);
    door.position.set(exOff, 2.55 * 0.5, 0.02);
    elevGroup.add(door);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, 0.18), darkTealMat);
    seam.position.set(exOff, 2.45 * 0.5 + 0.04, 0.04);
    elevGroup.add(seam);

    const dialGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14, 1, false, 0, Math.PI);
    dialGeo.rotateX(Math.PI * 0.5);
    const dial = new THREE.Mesh(dialGeo, brassMat);
    dial.position.set(exOff, 2.75, 0.06);
    elevGroup.add(dial);

    // Subtle warm golden indicator light above each materialized elevator so the player spots them
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.06), elevGlowMat);
    indicator.position.set(exOff, 3.12, 0.06);
    elevGroup.add(indicator);
  }
  root.add(elevGroup);

  const returnElevatorInteractable: WorldInteractable = {
    id: 'backrooms-return-elevators',
    label: '[F] Aufzug — Zurück in die Lobby (The Georgian Hotel)',
    position: new THREE.Vector3(anchorX, floorY + 1.2, anchorZ),
    radius: 2.6,
    targetPosition: lobbyReturnPos.clone(),
    targetYaw: lobbyReturnYaw,
    onInteract: onReturnToLobby,
  };

  // 5b. Atmospheric corner-peeking Backrooms entity ("Bacteria" silhouette)
  const entity = createBackroomsEntity({
    anchorX,
    anchorZ,
    floorY,
    cell,
    halfGrid,
    gridN,
    isCarved,
    onPeekSound: (x, y, z) => {
      onAmbientSound?.('movement', x, y, z, 1.05);
    },
    onRetreatSound: (x, y, z) => {
      onAmbientSound?.('retreat', x, y, z, 1.15);
    },
    onChaseRoar: (x, y, z) => {
      onAmbientSound?.('shriek', x, y, z, 1.35);
    },
    onChaseStep: (x, y, z) => {
      onAmbientSound?.('footsteps', x, y, z, 1.2);
    },
  });
  root.add(entity.group);

  let timeInBackrooms = 0;
  let nextElevatorSpawnTime = ELEVATOR_APPEAR_DELAY_SEC;
  let elevatorsSpawned = false;
  let ambientCueCooldown = 5.5;
  let ambientRngState = 1986117;

  const nextAmbientRand = (): number => {
    ambientRngState = (ambientRngState * 1664525 + 1013904223) >>> 0;
    return ambientRngState / 0x100000000;
  };

  const triggerBackgroundCue = (playerPos: THREE.Vector3): void => {
    if (!onAmbientSound || openCells.length === 0) return;

    // Pick a random nearby open corridor cell 9..22m away for eerie directional footsteps or movement
    const startIdx = Math.floor(nextAmbientRand() * openCells.length);
    let chosenX = playerPos.x + (nextAmbientRand() > 0.5 ? 12 : -12);
    let chosenZ = playerPos.z + (nextAmbientRand() > 0.5 ? 12 : -12);

    for (let step = 0; step < Math.min(48, openCells.length); step++) {
      const c = openCells[(startIdx + step * 7) % openCells.length];
      const dist = Math.hypot(c.wx - playerPos.x, c.wz - playerPos.z);
      if (dist >= 9.0 && dist <= 22.0) {
        chosenX = c.wx;
        chosenZ = c.wz;
        break;
      }
    }

    const roll = nextAmbientRand();
    const kind: BackroomsAmbientSoundKind =
      roll < 0.5 ? 'footsteps' : roll < 0.8 ? 'movement' : 'shriek';
    const gainScale = kind === 'shriek' ? 0.65 + nextAmbientRand() * 0.25 : 0.72 + nextAmbientRand() * 0.35;
    onAmbientSound(kind, chosenX, floorY + 0.55, chosenZ, gainScale);
  };

  const spawnElevatorsNearPlayer = (playerPos: THREE.Vector3): void => {
    // Pick the nearest open cell ~7..14 meters away from the player so it feels eerie & easy to find
    let bestCell: { wx: number; wz: number } | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < openCells.length; i++) {
      const c = openCells[i];
      const dist = Math.hypot(c.wx - playerPos.x, c.wz - playerPos.z);
      if (dist < 6.0 || dist > 18.0) continue;
      const score = Math.abs(dist - 10.0);
      if (score < bestScore) {
        bestScore = score;
        bestCell = c;
      }
    }

    const ex = bestCell ? bestCell.wx : playerPos.x;
    const ez = bestCell ? bestCell.wz : playerPos.z - 8.0;
    elevGroup.position.set(ex, floorY, ez);
    // Face the elevators directly toward the player!
    elevGroup.rotation.y = Math.atan2(playerPos.x - ex, playerPos.z - ez);
    elevGroup.visible = true;

    const fwdX = Math.sin(elevGroup.rotation.y);
    const fwdZ = Math.cos(elevGroup.rotation.y);
    returnElevatorInteractable.position.set(ex + fwdX * 0.9, floorY + 1.2, ez + fwdZ * 0.9);
    interactables.length = 0;
    interactables.push(returnElevatorInteractable);
    elevatorsSpawned = true;
  };

  // Build O(1) spatial hash grids for static colliders & camera raycasts
  root.updateMatrixWorld(true);
  const colliderGrid = new SpatialAABBGrid(colliders, 16);
  const cameraMeshGrid = new SpatialMeshGrid(worldMeshes, 16);

  const bounds: WorldBounds = {
    minX: anchorX - halfSpan + 1.0,
    maxX: anchorX + halfSpan - 1.0,
    minZ: anchorZ - halfSpan + 1.0,
    maxZ: anchorZ + halfSpan - 1.0,
  };

  return {
    root,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    bounds,
    floorY,
    ceilY,
    onEntered(): void {
      timeInBackrooms = 0;
      nextElevatorSpawnTime = ELEVATOR_APPEAR_DELAY_SEC;
      elevatorsSpawned = false;
      elevGroup.visible = false;
      interactables.length = 0;
      entity.reset();
      ambientCueCooldown = 4.5 + nextAmbientRand() * 4.5;
    },
    queryColliders(minX, maxX, minZ, maxZ, out) {
      return colliderGrid.query(minX, maxX, minZ, maxZ, out);
    },
    queryCameraMeshes(p0, p1, out) {
      return cameraMeshGrid.querySegment(p0, p1, 1.0, out);
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void {
      // Subtle erratic flicker on old fluorescent tubes (zero allocations)
      const pulse =
        Math.sin(elapsed * 29.0) * Math.sin(elapsed * 7.3) > 0.72
          ? 0.35
          : 1.42 + Math.sin(elapsed * 120.0) * 0.05;
      flickerFluorMat.emissiveIntensity = pulse;

      // Update corner-peeking entity & periodic distant footsteps/movement cues
      entity.update(elapsed, dt, playerPos, viewForward);

      ambientCueCooldown -= dt;
      if (ambientCueCooldown <= 0) {
        triggerBackgroundCue(playerPos);
        ambientCueCooldown = 6.5 + nextAmbientRand() * 9.0;
      }

      // Materialize (or re-materialize every 60s if missed/unused) the twin return elevator doors near the player
      timeInBackrooms += dt;
      if (timeInBackrooms >= nextElevatorSpawnTime) {
        const distToExisting = elevatorsSpawned
          ? Math.hypot(elevGroup.position.x - playerPos.x, elevGroup.position.z - playerPos.z)
          : Infinity;
        if (!elevatorsSpawned || distToExisting > 12.0) {
          spawnElevatorsNearPlayer(playerPos);
          nextElevatorSpawnTime = timeInBackrooms + ELEVATOR_APPEAR_DELAY_SEC;
        } else {
          // Player is right next to the doors — check again shortly so they don't vanish in front of them
          nextElevatorSpawnTime = timeInBackrooms + 6.0;
        }
      }
    },
  };
}
