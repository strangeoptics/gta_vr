import * as THREE from 'three';
import type { AABB, MinimapDinoMarker, PredatorRuntimeHooks, WorldBounds } from '../../types';
import { SpatialAABBGrid, SpatialMeshGrid } from '../../engine/SpatialGrid';
import { validateColliders } from '../kit/WorldValidator';
import { buildDinosaurHerd } from './DinosaurHerd';
import {
  getPrehistoricGroundHeight,
  getPrehistoricZoneName,
  PREHISTORIC_PLAYER_BOUNDS,
  PREHISTORIC_VEHICLE_BOUNDS,
} from './PrehistoricLayout';
import { buildPrehistoricTerrain } from './PrehistoricTerrain';
import { buildTrexEncounter } from './TrexEncounter';

export interface PrehistoricWorldHandle {
  readonly root: THREE.Group;
  readonly colliders: AABB[];
  readonly solidVehicleColliders: AABB[];
  readonly worldMeshes: THREE.Object3D[];
  readonly bounds: WorldBounds;
  readonly vehicleBounds: WorldBounds;
  onPlayerArrived(): void;
  bindPredatorHooks(hooks: PredatorRuntimeHooks): void;
  setPredatorTargetContext(inVehicle: boolean, deloreanX: number, deloreanZ: number): void;
  pushBackPredator(focusPos: THREE.Vector3): void;
  queryColliders(minX: number, maxX: number, minZ: number, maxZ: number, out?: AABB[]): readonly AABB[];
  queryVehicleColliders(
    minX: number,
    maxX: number,
    minZ: number,
    minZMax: number,
    out?: AABB[]
  ): readonly AABB[];
  queryCameraMeshes(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    out?: THREE.Object3D[]
  ): readonly THREE.Object3D[];
  getGroundHeight(x: number, z: number): number;
  getZoneName(x: number, z: number): string;
  getMinimapBlips(): readonly MinimapDinoMarker[];
  getVolcanoEruptionIntensity(): number;
  update(elapsed: number, dt: number, focusPos: THREE.Vector3): void;
}

/**
 * Builds the complete Cretaceous realm (Steppe -> Oasis Watering Hole -> Dense Jungle,
 * volcanic horizon, static spatial collision grids, animated dinosaur herds, and T-Rex ambush).
 */
export function buildPrehistoricWorld(scene: THREE.Scene): PrehistoricWorldHandle {
  const root = new THREE.Group();
  root.name = 'PrehistoricEraRoot';
  root.visible = false;
  scene.add(root);

  const staticColliders: AABB[] = [];
  const staticVehicleColliders: AABB[] = [];
  const dynamicColliders: AABB[] = [];
  const dynamicVehicleColliders: AABB[] = [];
  const worldMeshes: THREE.Object3D[] = [];

  const terrain = buildPrehistoricTerrain(root, staticColliders, staticVehicleColliders, worldMeshes);
  const herd = buildDinosaurHerd(root, staticColliders, staticVehicleColliders);
  const trex = buildTrexEncounter(root, dynamicColliders, dynamicVehicleColliders);

  validateColliders(staticColliders, 'prehistoricColliders');
  validateColliders(staticVehicleColliders, 'prehistoricVehicleColliders');

  root.updateMatrixWorld(true);
  const colliderGrid = new SpatialAABBGrid(staticColliders, 16);
  const vehicleColliderGrid = new SpatialAABBGrid(staticVehicleColliders, 16);
  const cameraMeshGrid = new SpatialMeshGrid(worldMeshes, 16);

  const allColliders: AABB[] = [...staticColliders, ...dynamicColliders];
  const allVehicleColliders: AABB[] = [...staticVehicleColliders, ...dynamicVehicleColliders];
  const combinedBlips: MinimapDinoMarker[] = [];
  const queryOutScratch: AABB[] = [];

  let playerInVehicle = false;
  const deloreanPosScratch = { x: 0, z: 0 };

  function appendDynamicOverlaps(
    dynList: readonly AABB[],
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    target: AABB[]
  ): void {
    for (let i = 0; i < dynList.length; i++) {
      const b = dynList[i];
      if (b.maxX >= minX && b.minX <= maxX && b.maxZ >= minZ && b.minZ <= maxZ) {
        target.push(b);
      }
    }
  }

  return {
    root,
    colliders: allColliders,
    solidVehicleColliders: allVehicleColliders,
    worldMeshes,
    bounds: PREHISTORIC_PLAYER_BOUNDS,
    vehicleBounds: PREHISTORIC_VEHICLE_BOUNDS,
    onPlayerArrived() {
      trex.resetOnArrival();
      terrain.volcano.resetOnArrival();
    },
    bindPredatorHooks(hooks: PredatorRuntimeHooks) {
      trex.setRuntimeEvents(hooks);
      terrain.volcano.setEvents({
        onVolcanoWarning: hooks.onVolcanoWarning,
        onVolcanoErupt: hooks.onVolcanoErupt,
        onVolcanoRumble: hooks.onVolcanoRumble,
      });
    },
    setPredatorTargetContext(inVehicle: boolean, deloreanX: number, deloreanZ: number) {
      playerInVehicle = inVehicle;
      deloreanPosScratch.x = deloreanX;
      deloreanPosScratch.z = deloreanZ;
    },
    pushBackPredator(focusPos: THREE.Vector3) {
      trex.pushBackFromPlayer(focusPos);
    },
    queryColliders(minX, maxX, minZ, maxZ, out) {
      const target = out ?? queryOutScratch;
      colliderGrid.query(minX, maxX, minZ, maxZ, target);
      appendDynamicOverlaps(dynamicColliders, minX, maxX, minZ, maxZ, target);
      return target;
    },
    queryVehicleColliders(minX, maxX, minZ, maxZ, out) {
      const target = out ?? queryOutScratch;
      vehicleColliderGrid.query(minX, maxX, minZ, maxZ, target);
      appendDynamicOverlaps(dynamicVehicleColliders, minX, maxX, minZ, maxZ, target);
      return target;
    },
    queryCameraMeshes(p0, p1, out) {
      return cameraMeshGrid.querySegment(p0, p1, 1.0, out);
    },
    getGroundHeight(x, z) {
      return getPrehistoricGroundHeight(x, z);
    },
    getZoneName(x, z) {
      return getPrehistoricZoneName(x, z);
    },
    getMinimapBlips() {
      combinedBlips.length = 0;
      const base = herd.getMinimapBlips();
      for (let i = 0; i < base.length; i++) {
        combinedBlips.push(base[i]);
      }
      const rexBlip = trex.getMinimapMarker();
      if (rexBlip) {
        combinedBlips.push(rexBlip);
      }
      return combinedBlips;
    },
    getVolcanoEruptionIntensity() {
      return terrain.volcano.getEruptionIntensity();
    },
    update(elapsed, dt, focusPos) {
      terrain.update(elapsed, dt, focusPos);
      herd.update(elapsed, dt, focusPos);
      trex.update(elapsed, dt, focusPos, playerInVehicle, deloreanPosScratch);
    },
  };
}
