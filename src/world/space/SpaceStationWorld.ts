import * as THREE from 'three';
import { SpatialAABBGrid, SpatialMeshGrid } from '../../engine/SpatialGrid';
import type { AABB, CameraZoneVolume, WorldBounds, WorldInteractable } from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import { buildSpaceBackdrop } from './SpaceBackdrop';
import {
  STATION_AIRLOCK_HALF_Z,
  STATION_AIRLOCK_MAX_X,
  STATION_AIRLOCK_MIN_X,
  STATION_CEIL_Y,
  STATION_EVA_MAX_RADIUS,
  STATION_FLOOR_Y,
  STATION_HUB_HALF,
  STATION_OBS_HALF_Z,
  STATION_OBS_MAX_X,
  STATION_OBS_MIN_X,
  STATION_SUIT_HALF_Z,
  STATION_SUIT_MAX_X,
  isInsideStationAirlock,
  isInsideStationInterior,
} from './SpaceElevatorLayout';
import { buildSpaceStationExterior } from './SpaceStationExterior';
import {
  getHazardStripeTexture,
  getOrbitalScreenTexture,
  getStationDeckFloorTexture,
  getStationPanelTexture,
} from './SpaceTextures';

export interface SpaceStationCallbacks {
  onReturnToEarth: () => void;
  onToggleSpacesuit: () => void;
  hasSpacesuit: () => boolean;
  onAirlockNotice: (message: string) => void;
  onAirlockHiss: () => void;
  onAirlockWarning: () => void;
  onAirlockCycleTriggered?: (targetVacuum: boolean) => void;
}

export interface SpaceStationHandle {
  readonly root: THREE.Group;
  readonly colliders: AABB[];
  readonly solidVehicleColliders: AABB[];
  readonly worldMeshes: THREE.Object3D[];
  readonly interactables: WorldInteractable[];
  readonly bounds: WorldBounds;
  readonly cameraZone: CameraZoneVolume;
  isPlayerInZeroG(playerPos: THREE.Vector3): boolean;
  getZoneName(x: number, y: number, z: number): string;
  onEntered(): void;
  applyRemoteAirlockState(targetVacuum: boolean, immediate?: boolean, peerName?: string): void;
  queryColliders(minX: number, maxX: number, minZ: number, maxZ: number, out?: AABB[]): readonly AABB[];
  queryCameraMeshes(p0: THREE.Vector3, p1: THREE.Vector3, out?: THREE.Object3D[]): readonly THREE.Object3D[];
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

type AirlockState = 'pressurized' | 'depressurizing' | 'vacuum' | 'pressurizing';
const AIRLOCK_CYCLE_SEC = 3.2;

/**
 * Builds the Geostationary Counterweight Space Station (Era 'orbit'):
 * - Central Arrival Hub (tether anchor & climber return to Palm City '86)
 * - Panorama Observation Deck with floor-to-ceiling viewports to Earth, Moon & Stars
 * - Spacesuit Chamber (3D EMU suit rack + [F] Raumanzug an-/ablegen)
 * - Functional 2-door Decompression Airlock (safety interlock requires spacesuit!)
 * - Full 3D exterior superstructure navigable in Zero-G EVA mode
 */
export function buildSpaceStationWorld(
  scene: THREE.Scene,
  callbacks: SpaceStationCallbacks
): SpaceStationHandle {
  const colliders: AABB[] = [];
  const solidVehicleColliders: AABB[] = [];
  const worldMeshes: THREE.Object3D[] = [];
  const interactables: WorldInteractable[] = [];

  const root = new THREE.Group();
  root.name = 'GeostationarySpaceStation';
  root.visible = false;
  scene.add(root);

  const backdrop = buildSpaceBackdrop(root);

  const ctx: BuildKitContext = {
    scene: root as unknown as THREE.Scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
  };
  const wb = new WorldBuilder(ctx, 'SpaceStationInterior', root);

  const floorY = STATION_FLOOR_Y;
  const ceilY = STATION_CEIL_Y;
  const clearH = ceilY - floorY;

  // Materials (strict bloom discipline)
  const floorMat = createWallMaterial({
    map: getStationDeckFloorTexture(8, 8),
    roughness: 0.64,
    metalness: 0.28,
  });
  const wallMat = createWallMaterial({
    map: getStationPanelTexture(3, 2),
    roughness: 0.56,
    metalness: 0.16,
  });
  const ceilMat = createWallMaterial({
    color: 0x263040,
    emissive: 0x162438,
    emissiveIntensity: 0.24,
    roughness: 0.78,
  });
  const darkMetalMat = getSolidMaterial(0x273140, 0.44, 0.58);
  const frameMat = getSolidMaterial(0x4b586e, 0.4, 0.52);
  const hazardMat = createWallMaterial({
    map: getHazardStripeTexture(4, 1),
    roughness: 0.66,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0x99dcff,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.16,
  });
  const cyanStripMat = createNeonMaterial(0x38e8ff, 1.55);
  const warmLightMat = createNeonMaterial(0xfff1d6, 1.45);
  const airlockBeaconMat = createNeonMaterial(0xffaa22, 1.5, undefined, true);
  const suitWhiteMat = getSolidMaterial(0xeef2f7, 0.42, 0.08);
  const visorGoldMat = getSolidMaterial(0xdca632, 0.14, 0.88);

  const wallT = 0.45;

  // ── 1. Floors & Ceilings (each module gets a clean solid slab, receiveShadow = false) ──
  // Central Arrival Hub: x ∈ [-8, 8], z ∈ [-8, 8]
  wb.addInteriorSlab(16, 0.24, 16, 0, floorY - 0.24, 0, floorMat, true, 'station-hub-floor');
  wb.addInteriorSlab(16, 0.28, 16, 0, ceilY, 0, ceilMat, true, 'station-hub-ceil');

  // Panorama Observation Deck: x ∈ [8, 22], z ∈ [-9, 9] with central glass floor viewport
  // looking straight down onto Earth & the tether anchor!
  wb.addInteriorSlab(3, 0.24, 18, 9.5, floorY - 0.24, 0, floorMat, true, 'station-obs-floor-w');
  wb.addInteriorSlab(3, 0.24, 18, 20.5, floorY - 0.24, 0, floorMat, true, 'station-obs-floor-e');
  wb.addInteriorSlab(8, 0.24, 4.5, 15, floorY - 0.24, -6.75, floorMat, true, 'station-obs-floor-n');
  wb.addInteriorSlab(8, 0.24, 4.5, 15, floorY - 0.24, 6.75, floorMat, true, 'station-obs-floor-s');
  // Walkable reinforced panoramic glass floor panel (x ∈ [11, 19], z ∈ [-4.5, 4.5])
  wb.addInteriorSlab(8, 0.14, 9, 15, floorY - 0.14, 0, windowGlassMat, true, 'station-obs-floor-glass');
  for (const gx of [11.1, 15.0, 18.9]) {
    wb.placeBoxOn(0.16, 0.16, 9.0, gx, floorY - 0.16, 0, frameMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'detail',
    });
  }
  wb.addInteriorSlab(14, 0.28, 18, 15, ceilY, 0, ceilMat, true, 'station-obs-ceil');

  // Suit-Up Bay: x ∈ [-18, -8], z ∈ [-5, 5]
  wb.addInteriorSlab(10, 0.24, 10, -13, floorY - 0.24, 0, floorMat, true, 'station-suit-floor');
  wb.addInteriorSlab(10, 0.28, 10, -13, ceilY, 0, ceilMat, true, 'station-suit-ceil');

  // Decompression Airlock Chamber: x ∈ [-24, -18], z ∈ [-3.2, 3.2]
  wb.addInteriorSlab(6, 0.24, 6.4, -21, floorY - 0.24, 0, floorMat, true, 'station-airlock-floor');
  wb.addInteriorSlab(6, 0.28, 6.4, -21, ceilY, 0, ceilMat, true, 'station-airlock-ceil');

  // ── 2. Structural Walls & Huge Panorama Windows ──
  // Central Hub North & South walls
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(16, clearH, wallT, 0, floorY, sign * (STATION_HUB_HALF - wallT * 0.5), wallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-hub-wall',
      tier: 'shell',
    });
  }
  // Hub West bulkhead with doorway into Suit-Up Bay (z ∈ [-2.8, 2.8])
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(wallT, clearH, 5.2, -STATION_HUB_HALF, floorY, sign * 5.4, wallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-hub-west',
      tier: 'shell',
    });
  }
  wb.placeBoxOn(wallT, clearH - 3.2, 5.6, -STATION_HUB_HALF, floorY + 3.2, 0, wallMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-hub-west-lintel',
    tier: 'shell',
  });

  // Hub East side-wings connecting to wider Observation Deck
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(wallT, clearH, 1.4, STATION_OBS_MIN_X, floorY, sign * 8.3, wallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-obs-shoulder',
      tier: 'shell',
    });
  }

  // Panorama Observation Deck: Floor-to-ceiling viewport walls on East, North & South!
  // Low knee wall (0.75 m) + upper header (0.65 m) + slim mullions + clear viewport glass
  const kneeH = 0.72;
  const headerH = 0.64;
  const glassH = clearH - kneeH - headerH;

  // East Panorama Wall (x = 22, facing Earth & Moon!)
  wb.placeBoxOn(wallT, kneeH, STATION_OBS_HALF_Z * 2, STATION_OBS_MAX_X, floorY, 0, darkMetalMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-obs-knee-e',
    tier: 'shell',
  });
  wb.placeBoxOn(wallT, headerH, STATION_OBS_HALF_Z * 2, STATION_OBS_MAX_X, ceilY - headerH, 0, darkMetalMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-obs-head-e',
    tier: 'shell',
  });
  // Transparent glass + collision wall so player stays safely inside Panorama Deck
  wb.placeBoxOn(0.14, glassH, STATION_OBS_HALF_Z * 2 - 0.5, STATION_OBS_MAX_X, floorY + kneeH, 0, windowGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'station-obs-glass-e',
    tier: 'shell',
  });
  for (const mz of [-8.8, -4.4, 0, 4.4, 8.8]) {
    wb.placeBoxOn(0.32, glassH, 0.24, STATION_OBS_MAX_X, floorY + kneeH, mz, frameMat, {
      castShadow: false,
      tier: 'shell',
    });
  }

  // North & South Panorama Walls (z = ±9, x ∈ [8, 22])
  for (const sign of [-1, 1]) {
    const wz = sign * STATION_OBS_HALF_Z;
    wb.placeBoxOn(14, kneeH, wallT, 15, floorY, wz, darkMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-obs-knee-ns',
      tier: 'shell',
    });
    wb.placeBoxOn(14, headerH, wallT, 15, ceilY - headerH, wz, darkMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-obs-head-ns',
      tier: 'shell',
    });
    wb.placeBoxOn(13.6, glassH, 0.14, 15, floorY + kneeH, wz, windowGlassMat, {
      collidePlayer: true,
      castShadow: false,
      receiveShadow: false,
      tag: 'station-obs-glass-ns',
      tier: 'shell',
    });
    for (const mx of [11.5, 15.0, 18.5]) {
      wb.placeBoxOn(0.24, glassH, 0.32, mx, floorY + kneeH, wz, frameMat, {
        castShadow: false,
        tier: 'shell',
      });
    }
  }

  // Observation Deck viewing benches & telemetry console
  for (const bz of [-4.2, 4.2]) {
    wb.placeBoxOn(1.1, 0.52, 3.2, 18.2, floorY, bz, darkMetalMat, {
      collidePlayer: true,
      castShadow: false,
      tag: 'station-obs-bench',
      tier: 'detail',
    });
  }

  // ── 3. Suit-Up Bay Walls (x ∈ [-18, -8], z ∈ [-5, 5]) ──
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(10, clearH, wallT, -13, floorY, sign * STATION_SUIT_HALF_Z, wallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-suit-wall',
      tier: 'shell',
    });
  }
  // West bulkhead of Suit-Up Bay (x = -18) with Airlock Inner Doorway (z ∈ [-1.6, 1.6], y ∈ [0, 3.0])
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(wallT, clearH, 3.4, STATION_AIRLOCK_MAX_X, floorY, sign * 3.3, wallMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-airlock-bulkhead-in',
      tier: 'shell',
    });
  }
  wb.placeBoxOn(wallT, clearH - 3.0, 3.2, STATION_AIRLOCK_MAX_X, floorY + 3.0, 0, wallMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-airlock-lintel-in',
    tier: 'shell',
  });

  // ── 4. Decompression Airlock Chamber (x ∈ [-24, -18], z ∈ [-3.2, 3.2]) ──
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(6.2, clearH, wallT, -21, floorY, sign * STATION_AIRLOCK_HALF_Z, darkMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-airlock-wall',
      tier: 'shell',
    });
  }
  // Outer EVA bulkhead (x = -24) with Outer EVA Hatch (z ∈ [-1.7, 1.7], y ∈ [0, 3.1])
  for (const sign of [-1, 1]) {
    wb.placeBoxOn(wallT, clearH, 1.5, STATION_AIRLOCK_MIN_X, floorY, sign * 2.45, darkMetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-airlock-bulkhead-out',
      tier: 'shell',
    });
  }
  wb.placeBoxOn(wallT, clearH - 3.1, 3.4, STATION_AIRLOCK_MIN_X, floorY + 3.1, 0, darkMetalMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-airlock-lintel-out',
    tier: 'shell',
  });
  // Hazard floor markings inside the airlock
  wb.placeBoxOn(5.2, 0.03, 0.36, -21, floorY + 0.02, -2.5, hazardMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(5.2, 0.03, 0.36, -21, floorY + 0.02, 2.5, hazardMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  // Airlock warning beacons on ceiling
  wb.placeBoxOn(0.32, 0.24, 0.32, -21, ceilY - 0.24, -2.0, airlockBeaconMat, {
    castShadow: false,
    tier: 'shell',
  });
  wb.placeBoxOn(0.32, 0.24, 0.32, -21, ceilY - 0.24, 2.0, airlockBeaconMat, {
    castShadow: false,
    tier: 'shell',
  });

  // Interior Ceiling Lights & Information Screens
  for (const lx of [-13, 0, 14]) {
    wb.placeBoxOn(4.4, 0.1, 0.26, lx, ceilY - 0.12, 0, warmLightMat, {
      castShadow: false,
      tier: 'shell',
    });
  }
  wb.placeBoxOn(0.18, 0.18, 5.2, 1.5, floorY + 0.04, 0, cyanStripMat, {
    castShadow: false,
    tier: 'shell',
  });

  const orbitScreenMat = createNeonMaterial(
    0xffffff,
    1.12,
    getOrbitalScreenTexture(
      'GEOSTATIONÄRE STATION · GEO-1',
      [
        'ORBIT: 35.786 KM · GEGENGEWICHT',
        'AUSSICHT: ERDE · MOND · STERNE',
        'WEST-TRAKT: RAUMANZUG & SCHLEUSE',
        'TETHER-LIFT: RÜCKFAHRT BEREIT',
      ],
      '#38bdf8'
    )
  );
  wb.placeBoxOn(4.8, 2.2, 0.16, 0, floorY + 1.8, -STATION_HUB_HALF + 0.36, orbitScreenMat, {
    castShadow: false,
    tier: 'shell',
  });

  const suitScreenMat = createNeonMaterial(
    0xffffff,
    1.12,
    getOrbitalScreenTexture(
      'RAUMANZUG-KAMMER · EMU-86',
      [
        'PFLICHT VOR DEKOMPRESSION!',
        'LEBENSERHALTUNG: 100 % O2',
        'EVA-SCHUBDÜSEN: WASD + SPACE/SHIFT',
        'SCHLEUSE: WEST-LUKE (-X)',
      ],
      '#f59e0b'
    )
  );
  wb.placeBoxOn(3.6, 1.8, 0.16, -13, floorY + 1.9, STATION_SUIT_HALF_Z - 0.36, suitScreenMat, {
    castShadow: false,
    tier: 'shell',
  });

  // Climber Return Docking Console in Arrival Hub
  wb.placeBoxOn(1.2, 1.15, 1.8, -5.6, floorY, -3.4, darkMetalMat, {
    collidePlayer: true,
    castShadow: false,
    tag: 'station-climber-console',
    tier: 'detail',
  });
  wb.placeBoxOn(0.16, 0.65, 1.4, -5.0, floorY + 0.8, -3.4, cyanStripMat, {
    castShadow: false,
    tier: 'shell',
  });

  // Spacesuit Rack Alcove (North side of Suit-Up Bay at x = -13, z = -3.8)
  wb.placeBoxOn(2.6, 2.4, 1.1, -13, floorY, -4.15, darkMetalMat, {
    collidePlayer: true,
    castShadow: false,
    tag: 'station-suit-locker',
    tier: 'detail',
  });

  // Airlock Control Pedestal inside Airlock Chamber
  wb.placeBoxOn(0.9, 1.25, 0.55, -21.0, floorY, -2.55, darkMetalMat, {
    collidePlayer: true,
    castShadow: false,
    tag: 'station-airlock-console',
    tier: 'detail',
  });

  wb.flush();

  // Build 3D exterior superstructure for Zero-G EVA flight around the station
  buildSpaceStationExterior(ctx, root);

  // ── 5. Dynamic 3D Spacesuit Display on Rack (hides when player puts it on!) ──
  const rackSuitGroup = new THREE.Group();
  rackSuitGroup.name = 'SpacesuitRackDisplay';
  rackSuitGroup.position.set(-13.0, floorY + 0.12, -3.55);
  root.add(rackSuitGroup);

  const wbSuit = new WorldBuilder(
    {
      scene: rackSuitGroup as unknown as THREE.Scene,
      colliders: [],
      solidVehicleColliders: [],
      worldMeshes: [],
    },
    'SpacesuitDisplay',
    rackSuitGroup
  );
  // Boots, legs, bulky pressurized torso, arms, PLSS backpack, and gold-visored helmet
  wbSuit.placeBoxOn(0.22, 0.82, 0.24, -0.15, 0.0, 0, suitWhiteMat, { castShadow: false, tier: 'shell' });
  wbSuit.placeBoxOn(0.22, 0.82, 0.24, 0.15, 0.0, 0, suitWhiteMat, { castShadow: false, tier: 'shell' });
  wbSuit.placeBoxOn(0.56, 0.68, 0.34, 0, 0.82, 0, suitWhiteMat, { castShadow: false, tier: 'shell' });
  wbSuit.placeBoxOn(0.42, 0.54, 0.22, 0, 0.9, -0.24, darkMetalMat, { castShadow: false, tier: 'shell' });
  wbSuit.placeBoxOn(0.18, 0.62, 0.18, -0.38, 0.86, 0, suitWhiteMat, { castShadow: false, tier: 'shell' });
  wbSuit.placeBoxOn(0.18, 0.62, 0.18, 0.38, 0.86, 0, suitWhiteMat, { castShadow: false, tier: 'shell' });
  wbSuit.addStaticGeometry(new THREE.SphereGeometry(0.22, 14, 12), suitWhiteMat, 0, 1.72, 0, {
    castShadow: false,
    tier: 'shell',
  });
  wbSuit.addStaticGeometry(new THREE.SphereGeometry(0.18, 12, 10), visorGoldMat, 0, 1.72, 0.09, {
    castShadow: false,
    tier: 'shell',
  });
  wbSuit.flush();

  // ── 6. Animated Sliding Airlock Doors (Inner @ x = -18, Outer @ x = -24) ──
  const doorMat = createWallMaterial({ color: 0x3b485c, roughness: 0.45, metalness: 0.55 });
  const innerDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.0, 3.2), doorMat);
  innerDoorMesh.name = 'AirlockInnerDoor';
  innerDoorMesh.position.set(STATION_AIRLOCK_MAX_X, floorY + 1.5, 0);
  root.add(innerDoorMesh);

  const outerDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.1, 3.4), doorMat);
  outerDoorMesh.name = 'AirlockOuterDoor';
  outerDoorMesh.position.set(STATION_AIRLOCK_MIN_X, floorY + 1.55, 0);
  root.add(outerDoorMesh);

  const innerDoorCollider: AABB = {
    minX: STATION_AIRLOCK_MAX_X - 0.26,
    maxX: STATION_AIRLOCK_MAX_X + 0.26,
    minY: floorY,
    maxY: floorY + 3.0,
    minZ: -1.65,
    maxZ: 1.65,
    tag: 'airlock-inner-door',
  };
  const outerDoorCollider: AABB = {
    minX: STATION_AIRLOCK_MIN_X - 0.28,
    maxX: STATION_AIRLOCK_MIN_X + 0.28,
    minY: floorY,
    maxY: floorY + 3.1,
    minZ: -1.75,
    maxZ: 1.75,
    tag: 'airlock-outer-door',
  };

  let airlockState: AirlockState = 'pressurized';
  let airlockTimer = 0;
  let innerDoorOpen = 1.0; // Starts open so player can walk right into the airlock from Suit-Up Bay
  let outerDoorOpen = 0.0; // Starts sealed to vacuum
  let hasSyncedAirlockState = false;

  const triggerAirlockCycle = (): void => {
    if (airlockState === 'depressurizing' || airlockState === 'pressurizing') {
      callbacks.onAirlockNotice('⏳ Schleusen-Zyklus läuft bereits...');
      return;
    }
    if (airlockState === 'pressurized') {
      if (!callbacks.hasSpacesuit()) {
        callbacks.onAirlockWarning();
        callbacks.onAirlockNotice(
          '⚠ Dekompression gesperrt! Bitte zuerst den Raumanzug in der Raumanzug-Kammer anziehen.'
        );
        return;
      }
      airlockState = 'depressurizing';
      airlockTimer = 0;
      hasSyncedAirlockState = true;
      callbacks.onAirlockHiss();
      callbacks.onAirlockNotice('🔓 Innentür verriegelt — Dekompression gestartet (101 kPa → 0 kPa)...');
      callbacks.onAirlockCycleTriggered?.(true);
    } else if (airlockState === 'vacuum') {
      airlockState = 'pressurizing';
      airlockTimer = 0;
      hasSyncedAirlockState = true;
      callbacks.onAirlockHiss();
      callbacks.onAirlockNotice('🔒 Außenluke verriegelt — Druckausgleich gestartet (0 kPa → 101 kPa)...');
      callbacks.onAirlockCycleTriggered?.(false);
    }
  };

  // ── 7. Station Interactables ──
  interactables.push(
    {
      id: 'station-return-earth',
      label: 'Rückfahrt nach Palm City \'86 (Weltraum-Lift)',
      position: new THREE.Vector3(-4.6, floorY + 1.1, -3.2),
      radius: 3.2,
      onInteract: callbacks.onReturnToEarth,
    },
    {
      id: 'station-spacesuit-rack',
      label: 'Raumanzug anziehen',
      getLabel: () =>
        callbacks.hasSpacesuit() ? 'Raumanzug ablegen' : 'Raumanzug anziehen (für EVA-Schleuse)',
      position: new THREE.Vector3(-13.0, floorY + 1.1, -3.1),
      radius: 2.8,
      onInteract: () => {
        if (callbacks.hasSpacesuit() && airlockState !== 'pressurized') {
          callbacks.onAirlockWarning();
          callbacks.onAirlockNotice('⚠ Raumanzug kann nur bei normalem Kabinendruck abgelegt werden!');
          return;
        }
        callbacks.onToggleSpacesuit();
      },
    },
    {
      id: 'station-airlock-panel',
      label: 'Dekompression starten',
      getLabel: () => {
        if (airlockState === 'depressurizing') return 'Dekompression läuft...';
        if (airlockState === 'pressurizing') return 'Druckausgleich läuft...';
        if (airlockState === 'vacuum') return 'Druckausgleich starten (zurück in Station)';
        return callbacks.hasSpacesuit()
          ? 'Dekompression starten (Luke zum Weltraum öffnen)'
          : 'Dekompression gesperrt (Raumanzug erforderlich)';
      },
      position: new THREE.Vector3(-21.0, floorY + 1.1, -2.0),
      radius: 2.8,
      onInteract: triggerAirlockCycle,
    },
    // Exterior recall button right outside the outer airlock hatch so EVA players can always re-open it if needed
    {
      id: 'station-airlock-exterior-hatch',
      label: 'Schleuse betreten',
      getLabel: () =>
        airlockState === 'vacuum'
          ? 'Außenluke ist offen — hineinschweben'
          : 'Außenluke öffnen (Dekompressionsschleuse)',
      position: new THREE.Vector3(STATION_AIRLOCK_MIN_X - 1.6, floorY + 1.3, 0),
      radius: 3.0,
      onInteract: () => {
        if (airlockState === 'pressurized') {
          triggerAirlockCycle();
        }
      },
    }
  );

  // Build spatial hash grids for static colliders & 3rd-person camera meshes
  root.updateMatrixWorld(true);
  const colliderGrid = new SpatialAABBGrid(colliders, 12);
  const cameraMeshGrid = new SpatialMeshGrid(worldMeshes, 12);

  const bounds: WorldBounds = {
    minX: -STATION_EVA_MAX_RADIUS,
    maxX: STATION_EVA_MAX_RADIUS,
    minZ: -STATION_EVA_MAX_RADIUS,
    maxZ: STATION_EVA_MAX_RADIUS,
  };

  const cameraZone: CameraZoneVolume = {
    id: 'space-station-interior',
    minX: -24.5,
    maxX: 22.5,
    minZ: -9.5,
    maxZ: 9.5,
    maxPlayerY: ceilY + 0.4,
    distance: 3.4,
    height: 1.62,
    maxCamY: ceilY - 0.35,
    yLift: 0.16,
    blendSpeed: 7.5,
    minClipDist: 0.9,
    clipPad: 0.25,
  };

  return {
    root,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    bounds,
    cameraZone,
    isPlayerInZeroG(playerPos: THREE.Vector3): boolean {
      // Zero-G EVA activates as soon as the player exits the outer airlock hatch into open space!
      return !isInsideStationInterior(playerPos.x, playerPos.y, playerPos.z);
    },
    getZoneName(x: number, y: number, z: number): string {
      if (!isInsideStationInterior(x, y, z)) {
        return 'Freier Weltraum (EVA · Zero-G)';
      }
      if (isInsideStationAirlock(x, y, z)) {
        const status =
          airlockState === 'vacuum'
            ? 'Vakuum · 0 kPa'
            : airlockState === 'depressurizing'
              ? 'Dekompression...'
              : airlockState === 'pressurizing'
                ? 'Druckausgleich...'
                : '101 kPa';
        return `Dekompressionsschleuse (${status})`;
      }
      if (x >= STATION_OBS_MIN_X) {
        return 'Raumstation — Panorama-Deck';
      }
      if (x <= STATION_SUIT_MAX_X) {
        return 'Raumstation — Raumanzug-Kammer';
      }
      return 'Raumstation — Lift-Ankunft (GEO)';
    },
    onEntered(): void {
      if (!hasSyncedAirlockState) {
        airlockState = 'pressurized';
        airlockTimer = 0;
        innerDoorOpen = 1.0;
        outerDoorOpen = 0.0;
      }
    },
    applyRemoteAirlockState(targetVacuum: boolean, immediate = false, peerName?: string): void {
      hasSyncedAirlockState = true;
      if (immediate) {
        airlockState = targetVacuum ? 'vacuum' : 'pressurized';
        airlockTimer = 0;
        innerDoorOpen = targetVacuum ? 0.0 : 1.0;
        outerDoorOpen = targetVacuum ? 1.0 : 0.0;
        innerDoorMesh.position.y = floorY + 1.5 + innerDoorOpen * 3.05;
        outerDoorMesh.position.y = floorY + 1.55 + outerDoorOpen * 3.15;
        return;
      }
      if (targetVacuum && airlockState !== 'vacuum' && airlockState !== 'depressurizing') {
        airlockState = 'depressurizing';
        airlockTimer = 0;
        if (root.visible) {
          callbacks.onAirlockHiss();
          if (peerName) {
            callbacks.onAirlockNotice(`🔓 ${peerName} startet Dekompression (101 kPa → 0 kPa)...`);
          }
        }
      } else if (!targetVacuum && airlockState !== 'pressurized' && airlockState !== 'pressurizing') {
        airlockState = 'pressurizing';
        airlockTimer = 0;
        if (root.visible) {
          callbacks.onAirlockHiss();
          if (peerName) {
            callbacks.onAirlockNotice(`🔒 ${peerName} startet Druckausgleich (0 kPa → 101 kPa)...`);
          }
        }
      }
    },
    queryColliders(minX, maxX, minZ, maxZ, out) {
      const list = colliderGrid.query(minX, maxX, minZ, maxZ, out) as AABB[];
      if (
        innerDoorOpen < 0.72 &&
        maxX >= innerDoorCollider.minX &&
        minX <= innerDoorCollider.maxX &&
        maxZ >= innerDoorCollider.minZ &&
        minZ <= innerDoorCollider.maxZ
      ) {
        list.push(innerDoorCollider);
      }
      if (
        outerDoorOpen < 0.72 &&
        maxX >= outerDoorCollider.minX &&
        minX <= outerDoorCollider.maxX &&
        maxZ >= outerDoorCollider.minZ &&
        minZ <= outerDoorCollider.maxZ
      ) {
        list.push(outerDoorCollider);
      }
      return list;
    },
    queryCameraMeshes(p0, p1, out) {
      return cameraMeshGrid.querySegment(p0, p1, 1.0, out);
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      backdrop.update(elapsed, dt, playerPos);

      // Show or hide the 3D display spacesuit on the rack based on whether the player is wearing it
      rackSuitGroup.visible = !callbacks.hasSpacesuit();

      // Advance airlock pressurization / depressurization cycle
      if (airlockState === 'depressurizing') {
        airlockTimer += dt;
        if (airlockTimer >= AIRLOCK_CYCLE_SEC) {
          airlockState = 'vacuum';
          callbacks.onAirlockNotice('🌌 Dekompression abgeschlossen (0 kPa) — Außenluke zum Weltraum offen!');
        }
      } else if (airlockState === 'pressurizing') {
        airlockTimer += dt;
        if (airlockTimer >= AIRLOCK_CYCLE_SEC) {
          airlockState = 'pressurized';
          callbacks.onAirlockNotice('✅ Druckausgleich abgeschlossen (101 kPa) — Innentür zur Station offen.');
        }
      }

      // Smoothly slide inner & outer airlock doors upward into the bulkhead recess
      const targetInner = airlockState === 'pressurized' ? 1.0 : 0.0;
      const targetOuter = airlockState === 'vacuum' ? 1.0 : 0.0;
      const slideRate = Math.min(1, dt * 3.8);
      innerDoorOpen += (targetInner - innerDoorOpen) * slideRate;
      outerDoorOpen += (targetOuter - outerDoorOpen) * slideRate;

      innerDoorMesh.position.y = floorY + 1.5 + innerDoorOpen * 3.05;
      outerDoorMesh.position.y = floorY + 1.55 + outerDoorOpen * 3.15;

      // Pulse amber warning beacons rapidly during active airlock cycling
      if (airlockState === 'depressurizing' || airlockState === 'pressurizing') {
        airlockBeaconMat.emissiveIntensity = 1.2 + Math.abs(Math.sin(elapsed * 9.0)) * 1.1;
      } else if (airlockState === 'vacuum') {
        airlockBeaconMat.emissiveIntensity = 1.65;
      } else {
        airlockBeaconMat.emissiveIntensity = 0.55;
      }
    },
  };
}
