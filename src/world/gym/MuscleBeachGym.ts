import * as THREE from 'three';
import type { GrabbableProp, GymHooks, WorldInteractable } from '../../types';
import { WorldBuilder, registerDetailLodGroup, type BuildKitContext } from '../kit/BuildKit';
import { createCharacter, type AnimatedCharacter } from '../kit/CharacterFactory';
import { createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import { MuscleBeachController } from './MuscleBeachController';
import {
  BENCH_BAR_REST_Y,
  BENCH_X,
  BENCH_Z,
  FITNESS_BOARD_X,
  FITNESS_BOARD_Z,
  GYM_CENTER_X,
  GYM_CENTER_Z,
  GYM_DECK_Y,
  GYM_MAX_X,
  GYM_MAX_Z,
  GYM_MIN_X,
  GYM_MIN_Z,
  PULLUP_BAR_Y,
  PULLUP_X,
  PULLUP_Z,
  PUNCHBAG_ANCHOR_Y,
  PUNCHBAG_HALF_HEIGHT,
  PUNCHBAG_RADIUS,
  PUNCHBAG_X,
  PUNCHBAG_Z,
  WATER_COOLER_X,
  WATER_COOLER_Z,
} from './MuscleBeachLayout';
import {
  getGymRubberMatTexture,
  getMuscleBeachSignTexture,
  MuscleBeachFitnessBoard,
} from './MuscleBeachTextures';

export interface MuscleBeachBuildContext extends BuildKitContext {
  interactables: WorldInteractable[];
  grabbables?: GrabbableProp[];
  gymHooks?: GymHooks;
}

export interface MuscleBeachHandle {
  readonly controller: MuscleBeachController;
  readonly root: THREE.Group;
  setHooks(hooks: GymHooks): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3, actionDown: boolean): void;
  dispose(): void;
}

function buildDumbbellPropMesh(plateHex: number): THREE.Group {
  const g = new THREE.Group();
  const steelMat = getSolidMaterial(0xcbd5e1, 0.35, 0.75);
  const plateMat = getSolidMaterial(plateHex, 0.45, 0.2);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), steelMat);
  bar.rotation.z = Math.PI * 0.5;
  g.add(bar);

  const pGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.045, 10);
  const left = new THREE.Mesh(pGeo, plateMat);
  left.rotation.z = Math.PI * 0.5;
  left.position.x = -0.14;
  const right = new THREE.Mesh(pGeo, plateMat);
  right.rotation.z = Math.PI * 0.5;
  right.position.x = 0.14;
  g.add(left, right);
  return g;
}

/**
 * Builds the open-air 1980s "MUSCLE BEACH '86" gym on Palm Beach just east of the boardwalk:
 * - Rubberized concrete deck with deep sand foundation & step-up access
 * - Entrance arch sign, shade pergola, low turquoise rails, and live fitness progress board
 * - 3 interactive stations: Heavy Punching Bag (2-axis pendulum), Bench Press (animated barbell), Pull-Up Bar
 * - 4 grabbable 3D dumbbells, water cooler (+25 HP), and 2 animated 80s beach athletes
 */
export function buildMuscleBeachGym(ctx: MuscleBeachBuildContext): MuscleBeachHandle {
  const wb = new WorldBuilder(ctx, 'MuscleBeachGym');
  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'MuscleBeachGym:Dynamic';
  wb.group.add(dynamicGroup);

  const npcs: AnimatedCharacter[] = [];

  // Zone label
  ctx.zoneVolumes?.push({
    minX: GYM_MIN_X - 0.5,
    maxX: GYM_MAX_X + 0.5,
    minZ: GYM_MIN_Z - 0.5,
    maxZ: GYM_MAX_Z + 0.5,
    priority: 22,
    resolveName: () => "Muscle Beach '86 — Freiluft-Gym",
  });

  // Materials
  const concreteMat = getSolidMaterial(0xd8cfc2, 0.86, 0.03);
  const rubberMat = new THREE.MeshStandardMaterial({
    map: getGymRubberMatTexture(),
    roughness: 0.9,
    metalness: 0.04,
  });
  const tealSteelMat = getSolidMaterial(0x18b4c8, 0.42, 0.55);
  const darkSteelMat = getSolidMaterial(0x222634, 0.45, 0.68);
  const chromeMat = getSolidMaterial(0xdbe4f0, 0.25, 0.85);
  const benchPadMat = getSolidMaterial(0xd93878, 0.62, 0.08);
  const bagLeatherMat = getSolidMaterial(0xc82333, 0.55, 0.12);
  const woodMat = getSolidMaterial(0x8c5e3c, 0.82, 0.04);
  const neonCyanMat = createNeonMaterial(0x2cf6ff, 1.42);
  const neonPinkMat = createNeonMaterial(0xff3e9d, 1.45);

  const wX = GYM_MAX_X - GYM_MIN_X; // 12m
  const dZ = GYM_MAX_Z - GYM_MIN_Z; // 22m

  // === 1. CONCRETE FOUNDATION & RUBBER TRAINING DECK ===
  // Deep concrete plinth anchored well below sloping beach sand
  wb.addBox(wX, 1.8, dZ, GYM_CENTER_X, GYM_DECK_Y - 0.96, GYM_CENTER_Z, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: false,
    castShadow: false,
    receiveShadow: true,
    tier: 'shell',
    tag: 'gym-foundation',
  });
  // Rubber training mat deck top (0.06m thick, ends flush at GYM_DECK_Y)
  wb.placeBoxOn(wX - 0.3, 0.06, dZ - 0.3, GYM_CENTER_X, GYM_DECK_Y - 0.06, GYM_CENTER_Z, rubberMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: true,
    tier: 'detail',
    tag: 'gym-deck',
  });

  // Walkable approach ramps/steps on North, South, and West edges (step-up <= 0.16m)
  wb.placeBoxOn(2.0, 0.14, 4.4, GYM_MIN_X - 0.8, GYM_DECK_Y - 0.24, GYM_CENTER_Z, concreteMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'gym-west-step',
  });
  wb.placeBoxOn(4.4, 0.14, 1.8, GYM_CENTER_X - 2.0, GYM_DECK_Y - 0.24, GYM_MIN_Z - 0.7, concreteMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'gym-north-step',
  });
  wb.placeBoxOn(4.4, 0.14, 1.8, GYM_CENTER_X - 2.0, GYM_DECK_Y - 0.24, GYM_MAX_Z + 0.7, concreteMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'gym-south-step',
  });

  // === 2. ENTRANCE ARCHWAY & SIGN ("MUSCLE BEACH '86") ===
  const archX = GYM_MIN_X + 0.55;
  wb.placeBoxOn(0.26, 3.6, 0.26, archX, GYM_DECK_Y, GYM_CENTER_Z - 2.4, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.26, 3.6, 0.26, archX, GYM_DECK_Y, GYM_CENTER_Z + 2.4, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.32, 0.34, 5.4, archX, GYM_DECK_Y + 3.55, GYM_CENTER_Z, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.06, 0.06, 5.4, archX - 0.18, GYM_DECK_Y + 3.88, GYM_CENTER_Z, neonCyanMat, {
    castShadow: false,
    tier: 'detail',
  });

  const signTex = getMuscleBeachSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 1.05,
    roughness: 0.32,
  });
  const archSignW = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.15), signMat);
  archSignW.position.set(archX - 0.18, GYM_DECK_Y + 3.72, GYM_CENTER_Z);
  archSignW.rotation.y = -Math.PI * 0.5;
  dynamicGroup.add(archSignW);
  const archSignE = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.15), signMat);
  archSignE.position.set(archX + 0.18, GYM_DECK_Y + 3.72, GYM_CENTER_Z);
  archSignE.rotation.y = Math.PI * 0.5;
  dynamicGroup.add(archSignE);

  // Low perimeter corner rails (keeping wide open walkways)
  wb.placeBoxOn(0.1, 0.9, 6.5, GYM_MIN_X + 0.25, GYM_DECK_Y, GYM_MIN_Z + 3.5, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.1, 0.9, 6.5, GYM_MIN_X + 0.25, GYM_DECK_Y, GYM_MAX_Z - 3.5, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.1, 0.9, 18.0, GYM_MAX_X - 0.25, GYM_DECK_Y, GYM_CENTER_Z, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });

  // === 3. SHADE PERGOLA OVER TRAINING AREA ===
  const pergMinX = 148.5;
  const pergMaxX = 154.5;
  const pergPosts: Array<[number, number]> = [
    [pergMinX, GYM_MIN_Z + 2.2],
    [pergMaxX, GYM_MIN_Z + 2.2],
    [pergMinX, GYM_MAX_Z - 2.2],
    [pergMaxX, GYM_MAX_Z - 2.2],
  ];
  for (const [px, pz] of pergPosts) {
    wb.placeBoxOn(0.22, 3.25, 0.22, px, GYM_DECK_Y, pz, woodMat, {
      collidePlayer: true,
      castShadow: false,
      tier: 'detail',
    });
  }
  for (let z = GYM_MIN_Z + 2.2; z <= GYM_MAX_Z - 2.1; z += 2.2) {
    wb.placeBoxOn(pergMaxX - pergMinX + 0.6, 0.1, 0.16, (pergMinX + pergMaxX) * 0.5, GYM_DECK_Y + 3.25, z, woodMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // === 4. STATION A: HEAVY PUNCHING BAG (2-AXIS PENDULUM) ===
  // Steel gallows stand
  wb.placeBoxOn(0.14, 2.55, 0.14, PUNCHBAG_X + 0.95, GYM_DECK_Y, PUNCHBAG_Z, darkSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(1.2, 0.12, 0.14, PUNCHBAG_X + 0.45, GYM_DECK_Y + 2.46, PUNCHBAG_Z, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  const punchBagPivot = new THREE.Group();
  punchBagPivot.position.set(PUNCHBAG_X, PUNCHBAG_ANCHOR_Y, PUNCHBAG_Z);
  dynamicGroup.add(punchBagPivot);

  const chainMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), chromeMat);
  chainMesh.position.y = -0.22;
  punchBagPivot.add(chainMesh);

  const bagMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(PUNCHBAG_RADIUS, PUNCHBAG_RADIUS * 0.96, PUNCHBAG_HALF_HEIGHT * 2, 12),
    bagLeatherMat
  );
  bagMesh.position.y = -1.0;
  punchBagPivot.add(bagMesh);

  const bagStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(PUNCHBAG_RADIUS + 0.006, PUNCHBAG_RADIUS + 0.006, 0.14, 12),
    neonPinkMat
  );
  bagStripe.position.y = -0.96;
  punchBagPivot.add(bagStripe);

  // === 5. STATION B: BENCH PRESS (ANIMATED BARBELL) ===
  // Flat bench + legs + uprights
  wb.placeBoxOn(1.5, 0.14, 0.42, BENCH_X, GYM_DECK_Y + 0.44, BENCH_Z, benchPadMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'gym-bench',
  });
  wb.placeBoxOn(0.12, 0.44, 0.34, BENCH_X - 0.52, GYM_DECK_Y, BENCH_Z, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.12, 0.44, 0.34, BENCH_X + 0.52, GYM_DECK_Y, BENCH_Z, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Rack uprights
  wb.placeBoxOn(0.1, 1.24, 0.1, BENCH_X + 0.58, GYM_DECK_Y, BENCH_Z - 0.56, tealSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.1, 1.24, 0.1, BENCH_X + 0.58, GYM_DECK_Y, BENCH_Z + 0.56, tealSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Animated 3D Barbell
  const barbellGroup = new THREE.Group();
  barbellGroup.position.set(BENCH_X + 0.52, BENCH_BAR_REST_Y, BENCH_Z);
  dynamicGroup.add(barbellGroup);

  const barRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.95, 8), chromeMat);
  barRod.rotation.x = Math.PI * 0.5;
  barbellGroup.add(barRod);

  const plateGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.055, 12);
  for (const side of [-1, 1]) {
    const p1 = new THREE.Mesh(plateGeo, benchPadMat);
    p1.rotation.x = Math.PI * 0.5;
    p1.position.z = side * 0.78;
    const p2 = new THREE.Mesh(plateGeo, tealSteelMat);
    p2.rotation.x = Math.PI * 0.5;
    p2.position.z = side * 0.86;
    barbellGroup.add(p1, p2);
  }

  // === 6. STATION C: PULL-UP BAR ===
  wb.placeBoxOn(0.12, 2.38, 0.12, PULLUP_X, GYM_DECK_Y, PULLUP_Z - 0.88, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.12, 2.38, 0.12, PULLUP_X, GYM_DECK_Y, PULLUP_Z + 0.88, tealSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.08, 0.08, 1.88, PULLUP_X, PULLUP_BAR_Y, PULLUP_Z, chromeMat, {
    castShadow: false,
    tier: 'detail',
  });

  // === 7. DUMBBELL RACK + 4 GRABBABLE 3D DUMBBELLS ===
  const rackX = 146.2;
  const rackZ = -63.0;
  wb.placeBoxOn(0.55, 0.72, 2.6, rackX, GYM_DECK_Y, rackZ, darkSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'gym-dumbbell-rack',
  });
  const dbColors = [0xff3e9d, 0x2cf6ff, 0xfacc15, 0x4ade80];
  for (let i = 0; i < 4; i++) {
    const dbMesh = buildDumbbellPropMesh(dbColors[i]);
    dbMesh.position.set(rackX, GYM_DECK_Y + 0.8, rackZ - 0.9 + i * 0.6);
    dynamicGroup.add(dbMesh);
    ctx.grabbables?.push({
      id: `gym-dumbbell-${i}`,
      label: `Kurzhantel (${10 + i * 5} kg)`,
      mesh: dbMesh,
      grabRadius: 0.24,
      centerOffsetY: 0,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.18,
      held: false,
      sleeping: true,
    });
  }

  // === 8. WATER COOLER (+25 HP) & LIVE FITNESS BOARD ===
  wb.placeBoxOn(0.46, 0.95, 0.46, WATER_COOLER_X, GYM_DECK_Y, WATER_COOLER_Z, chromeMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.32, 0.48, 0.32, WATER_COOLER_X, GYM_DECK_Y + 0.95, WATER_COOLER_Z, tealSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  const fitnessBoard = new MuscleBeachFitnessBoard();
  wb.placeBoxOn(0.14, 2.15, 2.1, FITNESS_BOARD_X, GYM_DECK_Y, FITNESS_BOARD_Z, darkSteelMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
  });
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.42),
    new THREE.MeshStandardMaterial({
      map: fitnessBoard.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: fitnessBoard.texture,
      emissiveIntensity: 0.68,
      roughness: 0.35,
    })
  );
  boardMesh.position.set(FITNESS_BOARD_X + 0.09, GYM_DECK_Y + 1.32, FITNESS_BOARD_Z);
  boardMesh.rotation.y = Math.PI * 0.5;
  dynamicGroup.add(boardMesh);

  // Register dynamic gym details under Distance-LOD so they cull cleanly from Cliffside Villa
  registerDetailLodGroup(dynamicGroup, {
    minX: GYM_MIN_X - 1,
    maxX: GYM_MAX_X + 1,
    minZ: GYM_MIN_Z - 1,
    maxZ: GYM_MAX_Z + 1,
  });

  // === 9. 2 ANIMATED 80s BEACH ATHLETES ===
  const athlete1 = createCharacter(dynamicGroup, {
    x: 147.8,
    y: GYM_DECK_Y,
    z: -59.5,
    yaw: Math.PI * 0.4,
    shirtHex: 0xff3e9d,
    pantsHex: 0x1e293b,
    skinHex: 0xc98a5b,
    hairHex: 0x1a1410,
    bodyBuild: 'heavy',
    behavior: 'idleStanding',
    phase: 0.8,
  });
  npcs.push(athlete1);

  const athlete2 = createCharacter(dynamicGroup, {
    x: 147.6,
    y: GYM_DECK_Y,
    z: -67.2,
    yaw: Math.PI * 0.6,
    shirtHex: 0x2cf6ff,
    pantsHex: 0x312e81,
    skinHex: 0xf0c29e,
    hairHex: 0xd4a24c,
    hairStyle: 'ponytail',
    bodyType: 'female',
    behavior: 'idleStanding',
    phase: 2.3,
  });
  npcs.push(athlete2);

  // Flush static geometry batches
  wb.flush();

  // Controller & interactables
  const controller = new MuscleBeachController(
    { punchBagPivot, barbellGroup, fitnessBoard },
    ctx.gymHooks
  );

  ctx.interactables.push(
    {
      id: 'gym-punchbag',
      label: '[F] Boxsack-Training (Kraft)',
      getLabel: () =>
        controller.isWorkingOut()
          ? '[F] Training beenden'
          : '[F] Boxsack-Training (trainiert Nahkampfschaden)',
      position: new THREE.Vector3(PUNCHBAG_X - 1.1, GYM_DECK_Y + 1.1, PUNCHBAG_Z),
      radius: 2.3,
      onInteract: () => controller.toggleStation('punchbag'),
    },
    {
      id: 'gym-bench',
      label: '[F] Hantelbank (Kraft)',
      getLabel: () =>
        controller.isWorkingOut()
          ? '[F] Training beenden'
          : '[F] Bankdrücken (trainiert Nahkampfschaden)',
      position: new THREE.Vector3(BENCH_X - 1.2, GYM_DECK_Y + 0.9, BENCH_Z),
      radius: 2.3,
      onInteract: () => controller.toggleStation('bench'),
    },
    {
      id: 'gym-pullup',
      label: '[F] Klimmzugstange (Ausdauer)',
      getLabel: () =>
        controller.isWorkingOut()
          ? '[F] Training beenden'
          : '[F] Klimmzüge (trainiert Sprint-Ausdauer)',
      position: new THREE.Vector3(PULLUP_X - 1.1, GYM_DECK_Y + 1.2, PULLUP_Z),
      radius: 2.3,
      onInteract: () => controller.toggleStation('pullup'),
    },
    {
      id: 'gym-water-cooler',
      label: '[F] Kaltes Wasser trinken (+25 HP)',
      position: new THREE.Vector3(WATER_COOLER_X, GYM_DECK_Y + 1.0, WATER_COOLER_Z),
      radius: 2.0,
      onInteract: () => ctx.gymHooks?.onDrinkWater(),
    }
  );

  return {
    controller,
    root: wb.group,
    setHooks(hooks: GymHooks): void {
      controller.setHooks(hooks);
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3, actionDown: boolean): void {
      controller.update(dt, playerPos, actionDown);
      for (let i = 0; i < npcs.length; i++) {
        npcs[i].update(elapsed);
      }
    },
    dispose(): void {
      controller.dispose();
    },
  };
}
