import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, WorldInteractable } from '../../types';
import { BOARDWALK_HEIGHT, WATER_Y, createSeededRandom } from '../CityLayout';
import { getAsphaltTextures, getBoardwalkTextures, getSandTextures } from '../Textures';
import { WorldBuilder, registerDetailLodGroup } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  CAPE_OVERLOOK_CENTER_X,
  CAPE_OVERLOOK_CENTER_Z,
  CAPE_OVERLOOK_NECK_Z,
  CAPE_OVERLOOK_TIP_Z,
  COAST_BEACH_END_Z,
  COAST_CLIFF_MIN_X,
  COAST_LOD_NEAR_Z,
  COAST_START_Z,
  COAST_TERRAIN_MAX_Z,
  VILLA_DECK_MAX_Z,
  VILLA_FORECOURT_MIN_Z,
  VILLA_POOL_MAX_X,
  VILLA_ROAD_Y,
  getCliffCoastGroundHeight,
  getCoastalRoadCenterX,
  getCoastalRoadElevation,
  getCoastalRoadHalfWidth,
  getSouthernCoastWaterlineX,
} from './CliffCoastLayout';
import { getBoardFormedConcreteTexture, getCoastalCliffRockTexture } from './CliffCoastTextures';

export interface RockyCoastContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
}

export interface RockyCoastHandle {
  readonly nearGroup: THREE.Group;
  readonly farSilhouetteGroup: THREE.Group;
  setForceDetail(force: boolean): void;
  updateLod(playerPos: THREE.Vector3): void;
}

/**
 * Generates a single watertight, gap-free quad-strip mesh for the entire Southern Coastal
 * Highway AND the rounded Cape Overlook Turnaround Plaza (`z = 242.04 .. 588.0`).
 * Every triangle has upward (+Y) normal and meter-scaled UVs.
 */
function buildHighwayRibbonGeometry(): THREE.BufferGeometry {
  const zStart = COAST_START_Z + 0.04;
  const zSamples: number[] = [];

  // Normal spacing along highway (z = 242..548), finer spacing around rounded cul-de-sac (z = 548..588)
  const mainSteps = 62;
  for (let i = 0; i < mainSteps; i++) {
    zSamples.push(zStart + ((CAPE_OVERLOOK_NECK_Z - zStart) * i) / mainSteps);
  }
  const bulbSteps = 32;
  for (let i = 0; i <= bulbSteps; i++) {
    zSamples.push(
      CAPE_OVERLOOK_NECK_Z + ((CAPE_OVERLOOK_TIP_Z - CAPE_OVERLOOK_NECK_Z) * i) / bulbSteps
    );
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < zSamples.length; i++) {
    const z = zSamples[i];
    const cx = getCoastalRoadCenterX(z);
    const hw = getCoastalRoadHalfWidth(z);
    const y = getCoastalRoadElevation(z);
    const leftX = cx - hw;
    const rightX = cx + hw;

    positions.push(leftX, y, z);
    positions.push(rightX, y, z);

    // Match CityBuilder road asphalt UV density (22 repeats / 252m = 0.0873 repeats/m)
    uvs.push(leftX * 0.0873, z * 0.0873);
    uvs.push(rightX * 0.0873, z * 0.0873);

    if (i < zSamples.length - 1) {
      const row = i * 2;
      indices.push(row, row + 2, row + 1);
      indices.push(row + 1, row + 2, row + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extrudes a continuous vertical board-formed concrete / coastal stone retaining wall skirt
 * beneath the entire Highway & Cape Overlook perimeter (`y = roadY - 0.02` down to `y = -1.8m`),
 * guaranteeing zero floating edges or sky gaps from any camera angle.
 */
function buildRoadbedRetainingSkirtGeometry(): THREE.BufferGeometry {
  const zStart = 252.0;
  const steps = 64;
  const bottomY = WATER_Y - 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // 1. East outer cliff retaining wall (z = 252 .. 588, outward normal +X/+Z)
  let baseVert = 0;
  for (let i = 0; i <= steps; i++) {
    const z = zStart + ((CAPE_OVERLOOK_TIP_Z - zStart) * i) / steps;
    // Along Villa Forecourt (z = 488..548), push skirt under the Villa Forecourt/Deck edge
    const roadRight = getCoastalRoadCenterX(z) + getCoastalRoadHalfWidth(z);
    const x =
      z >= VILLA_FORECOURT_MIN_Z && z <= VILLA_DECK_MAX_Z
        ? Math.max(roadRight, 127.05)
        : roadRight - 0.04;
    const topY = getCoastalRoadElevation(z) - 0.02;

    positions.push(x, topY, z);
    positions.push(x, bottomY, z);
    uvs.push((z - zStart) * 0.12, (topY - bottomY) * 0.18);
    uvs.push((z - zStart) * 0.12, 0);

    if (i < steps) {
      const r = baseVert + i * 2;
      indices.push(r, r + 1, r + 2);
      indices.push(r + 1, r + 3, r + 2);
    }
  }

  // 2. West rock-toe retaining skirt around Turnaround & Highway (z = 252 .. 588, outward normal -X/+Z)
  baseVert = positions.length / 3;
  for (let i = 0; i <= steps; i++) {
    const z = zStart + ((CAPE_OVERLOOK_TIP_Z - zStart) * i) / steps;
    const x = getCoastalRoadCenterX(z) - getCoastalRoadHalfWidth(z) + 0.04;
    const topY = getCoastalRoadElevation(z) - 0.02;

    positions.push(x, topY, z);
    positions.push(x, bottomY, z);
    uvs.push((z - zStart) * 0.12, (topY - bottomY) * 0.18);
    uvs.push((z - zStart) * 0.12, 0);

    if (i < steps) {
      const r = baseVert + i * 2;
      indices.push(r, r + 2, r + 1);
      indices.push(r + 1, r + 2, r + 3);
    }
  }

  // 3. Southern tip cap across z = CAPE_OVERLOOK_TIP_Z (closes the 0.7m nose cleanly)
  const tipCx = getCoastalRoadCenterX(CAPE_OVERLOOK_TIP_Z);
  const tipHw = getCoastalRoadHalfWidth(CAPE_OVERLOOK_TIP_Z);
  const tipTopY = VILLA_ROAD_Y - 0.02;
  const cBase = positions.length / 3;
  positions.push(
    tipCx - tipHw + 0.04, tipTopY, CAPE_OVERLOOK_TIP_Z,
    tipCx - tipHw + 0.04, bottomY, CAPE_OVERLOOK_TIP_Z,
    tipCx + tipHw - 0.04, tipTopY, CAPE_OVERLOOK_TIP_Z,
    tipCx + tipHw - 0.04, bottomY, CAPE_OVERLOOK_TIP_Z
  );
  uvs.push(0, 1, 0, 0, 1, 1, 1, 0);
  indices.push(cBase, cBase + 2, cBase + 1, cBase + 1, cBase + 2, cBase + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWestMountainCliffGeometry(): THREE.BufferGeometry {
  const zMin = COAST_START_Z + 0.2;
  const zMax = COAST_TERRAIN_MAX_Z;
  const zSegs = 84;
  const xSegs = 14;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rand = createSeededRandom(860511);

  for (let iz = 0; iz <= zSegs; iz++) {
    const tz = iz / zSegs;
    const z = zMin + (zMax - zMin) * tz;
    const clampedZ = Math.min(z, CAPE_OVERLOOK_TIP_Z);
    const roadCx = getCoastalRoadCenterX(clampedZ);
    const roadHw = getCoastalRoadHalfWidth(clampedZ);
    const roadY = getCoastalRoadElevation(clampedZ);

    // Tuck cliff toe 0.30m inside the roadbed retaining skirt so there is NEVER a seam;
    // south of CAPE_OVERLOOK_TIP_Z (588), sweep mountain headland eastward to meet sea cliff!
    let toeX = roadCx - roadHw + 0.3;
    let toeY = roadY - 0.16;
    if (z > CAPE_OVERLOOK_TIP_Z) {
      const wrapT = Math.min(1, (z - CAPE_OVERLOOK_TIP_Z) / 22.0);
      const targetX = CAPE_OVERLOOK_CENTER_X + wrapT * 18.0;
      toeX = (CAPE_OVERLOOK_CENTER_X - 0.1) + (targetX - CAPE_OVERLOOK_CENTER_X) * wrapT;
      toeY = VILLA_ROAD_Y * (1 - wrapT * 0.55) - 0.2;
    }

    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = ix / xSegs;
      const x = COAST_CLIFF_MIN_X + (toeX - COAST_CLIFF_MIN_X) * tx;
      let y: number;
      if (ix === xSegs) {
        y = toeY;
      } else if (ix === 0) {
        const crestH = getCliffCoastGroundHeight(COAST_CLIFF_MIN_X + 6, z);
        y = Math.max(0.5, crestH - 7.0);
      } else {
        const baseH = getCliffCoastGroundHeight(x, z);
        const facet = (rand() - 0.5) * 0.85 * Math.sin(tx * Math.PI);
        y = baseH + facet;
      }

      positions.push(x, y, z);
      uvs.push((x - COAST_CLIFF_MIN_X) * 0.055, (z - zMin) * 0.045);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSandyCoveGeometry(): THREE.BufferGeometry {
  const zMin = COAST_START_Z + 0.05;
  const zMax = COAST_BEACH_END_Z;
  const zSegs = 22;
  const xSegs = 14;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const z = zMin + ((zMax - zMin) * iz) / zSegs;
    const roadCx = getCoastalRoadCenterX(z);
    const roadHw = getCoastalRoadHalfWidth(z);
    const xStart = z <= 252.2 ? 141.8 : roadCx + roadHw - 0.2;
    const wlX = getSouthernCoastWaterlineX(z) + 16.0;

    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = ix / xSegs;
      const x = xStart + (wlX - xStart) * tx;
      const y = getCliffCoastGroundHeight(x, z) - (z > 292 ? (z - 292) * 0.05 : 0);
      positions.push(x, y, z);
      uvs.push(tx * 4.0, ((z - zMin) / 66.0) * 6.0);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getEastSeaCliffSurfaceY(x: number, z: number): number {
  const clampedZ = Math.min(z, CAPE_OVERLOOK_TIP_Z);
  const roadCx = getCoastalRoadCenterX(clampedZ);
  const roadHw = getCoastalRoadHalfWidth(clampedZ);
  const roadY = getCoastalRoadElevation(clampedZ);
  const wlX = getSouthernCoastWaterlineX(z);
  const underVilla = z >= VILLA_FORECOURT_MIN_Z - 0.5 && z <= VILLA_DECK_MAX_Z + 0.5;

  let xInner = roadCx + roadHw - 0.3;
  let yInner = roadY - 0.22;
  if (underVilla) {
    xInner = 126.8;
    yInner = 6.15;
  } else if (z > VILLA_DECK_MAX_Z + 0.5 && z < 558.0) {
    const bt = (z - (VILLA_DECK_MAX_Z + 0.5)) / (558.0 - (VILLA_DECK_MAX_Z + 0.5));
    const s = bt * bt * (3 - 2 * bt);
    xInner = 126.8 + (roadCx + roadHw - 0.3 - 126.8) * s;
    yInner = 6.15 + (roadY - 0.22 - 6.15) * s;
  } else if (z > CAPE_OVERLOOK_TIP_Z) {
    const wrapT = Math.min(1, (z - CAPE_OVERLOOK_TIP_Z) / 22.0);
    const targetX = CAPE_OVERLOOK_CENTER_X + wrapT * 18.0;
    xInner = (CAPE_OVERLOOK_CENTER_X - 0.2) + (targetX - CAPE_OVERLOOK_CENTER_X) * wrapT;
    yInner = VILLA_ROAD_Y * (1 - wrapT * 0.55) - 0.18;
  }

  const xOuter = wlX + 10.0;
  const tx = THREE.MathUtils.clamp((x - xInner) / Math.max(1.0, xOuter - xInner), 0, 1);
  if (tx >= 1) return WATER_Y - 4.2;
  const dropT = Math.pow(tx, 1.25);
  return yInner * (1 - dropT) + (WATER_Y - 1.1) * dropT;
}

function buildEastSeaCliffGeometry(): THREE.BufferGeometry {
  const zMin = COAST_BEACH_END_Z - 14.0;
  const zMax = COAST_TERRAIN_MAX_Z;
  const zSegs = 84;
  const xSegs = 10;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rand = createSeededRandom(860512);

  for (let iz = 0; iz <= zSegs; iz++) {
    const z = zMin + ((zMax - zMin) * iz) / zSegs;
    const clampedZ = Math.min(z, CAPE_OVERLOOK_TIP_Z);
    const roadCx = getCoastalRoadCenterX(clampedZ);
    const roadHw = getCoastalRoadHalfWidth(clampedZ);
    const roadY = getCoastalRoadElevation(clampedZ);
    const wlX = getSouthernCoastWaterlineX(z);

    const underVilla = z >= VILLA_FORECOURT_MIN_Z - 0.5 && z <= VILLA_DECK_MAX_Z + 0.5;

    // Default: tuck 0.30m inside the roadbed retaining skirt so zero gap ever appears!
    let xInner = roadCx + roadHw - 0.3;
    let yInner = roadY - 0.22;

    if (underVilla) {
      // Smoothly tuck inside Villa concrete foundations & strictly below Infinity Pool floor (6.72m)!
      xInner = 126.8;
      yInner = 6.15;
    } else if (z > VILLA_DECK_MAX_Z + 0.5 && z < 558.0) {
      // Smooth blend from Villa foundation line (126.8) into Turnaround east edge (roadCx + roadHw - 0.3)
      const bt = (z - (VILLA_DECK_MAX_Z + 0.5)) / (558.0 - (VILLA_DECK_MAX_Z + 0.5));
      const s = bt * bt * (3 - 2 * bt);
      xInner = 126.8 + (roadCx + roadHw - 0.3 - 126.8) * s;
      yInner = 6.15 + (roadY - 0.22 - 6.15) * s;
    } else if (z > CAPE_OVERLOOK_TIP_Z) {
      // Meet WestMountainCliff headland ridge seamlessly south of z = 588!
      const wrapT = Math.min(1, (z - CAPE_OVERLOOK_TIP_Z) / 22.0);
      const targetX = CAPE_OVERLOOK_CENTER_X + wrapT * 18.0;
      xInner = (CAPE_OVERLOOK_CENTER_X - 0.2) + (targetX - CAPE_OVERLOOK_CENTER_X) * wrapT;
      yInner = VILLA_ROAD_Y * (1 - wrapT * 0.55) - 0.18;
    }

    const xOuter = wlX + 10.0;

    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = ix / xSegs;
      const x = xInner + (xOuter - xInner) * tx;
      let y: number;
      if (ix === 0) {
        y = yInner;
      } else if (ix === xSegs) {
        y = WATER_Y - 4.2;
      } else {
        const dropT = Math.pow(tx, 1.25);
        const rawY = yInner * (1 - dropT) + (WATER_Y - 1.1) * dropT;
        const crag = (rand() - 0.45) * 0.72 * Math.sin(tx * Math.PI);
        y = underVilla && x <= VILLA_POOL_MAX_X + 0.8 ? Math.min(6.28, rawY + crag) : rawY + crag;
      }
      positions.push(x, y, z);
      uvs.push(tx * 3.2, ((z - zMin) / 320.0) * 14.0);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ultra-lightweight (< 650 tris) distant southern headland & villa silhouette rendered
 * when the player is far north in Downtown / Harbor (`z < 115`), saving ~28k tris in VR!
 */
function buildDistantCoastSilhouette(
  rockMat: THREE.Material,
  concreteMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'RockyCoast:FarSilhouette';
  markAuditSkip(group);

  const zSegs = 18;
  const xSegs = 6;
  const zMin = COAST_START_Z + 18;
  const zMax = COAST_TERRAIN_MAX_Z;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const z = zMin + ((zMax - zMin) * iz) / zSegs;
    const wlX = getSouthernCoastWaterlineX(z) + 4;
    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = ix / xSegs;
      const x = COAST_CLIFF_MIN_X + (wlX - COAST_CLIFF_MIN_X) * tx;
      let y: number;
      if (ix === 0) y = 2.0;
      else if (ix === xSegs) y = WATER_Y - 1.5;
      else y = getCliffCoastGroundHeight(x, z);
      positions.push(x, y, z);
      uvs.push(tx * 4, (iz / zSegs) * 8);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const cliffProxy = new THREE.Mesh(geo, rockMat);
  cliffProxy.castShadow = false;
  cliffProxy.receiveShadow = false;
  group.add(cliffProxy);

  const villaSilhouette = new THREE.Mesh(new THREE.BoxGeometry(22, 9.2, 32), concreteMat);
  villaSilhouette.position.set(139, VILLA_ROAD_Y + 4.6, 510);
  villaSilhouette.castShadow = false;
  group.add(villaSilhouette);

  return group;
}

export function buildRockyCoastAndHighway(ctx: RockyCoastContext): RockyCoastHandle {
  const nearGroup = new THREE.Group();
  nearGroup.name = 'RockyCoast:Near';
  ctx.parentGroup.add(nearGroup);

  const rockMat = createWallMaterial({
    map: getCoastalCliffRockTexture(7, 5),
    roughness: 0.9,
    metalness: 0.02,
  });
  const boulderMat = createWallMaterial({
    map: getCoastalCliffRockTexture(2, 2),
    roughness: 0.88,
    metalness: 0.03,
  });
  const concreteMat = createWallMaterial({
    map: getBoardFormedConcreteTexture(3, 2),
    roughness: 0.76,
    metalness: 0.05,
  });

  const farSilhouetteGroup = buildDistantCoastSilhouette(rockMat, concreteMat);
  farSilhouetteGroup.visible = false;
  ctx.parentGroup.add(farSilhouetteGroup);

  // 1. Dry Matte Coastal Highway + Watertight Teardrop Turnaround Plaza
  // IMPORTANT: Reset repeat to (1, 1) since vertex UVs are already meter-scaled (0.0873/m)!
  const baseAsphalt = getAsphaltTextures();
  const hwyAsphaltMap = baseAsphalt.map.clone();
  hwyAsphaltMap.wrapS = THREE.RepeatWrapping;
  hwyAsphaltMap.wrapT = THREE.RepeatWrapping;
  hwyAsphaltMap.repeat.set(1, 1);
  hwyAsphaltMap.needsUpdate = true;
  const hwyRoadMat = new THREE.MeshStandardMaterial({
    map: hwyAsphaltMap,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  const hwyMesh = new THREE.Mesh(buildHighwayRibbonGeometry(), hwyRoadMat);
  hwyMesh.name = 'RockyCoast:HighwayAsphalt';
  hwyMesh.receiveShadow = true;
  nearGroup.add(hwyMesh);
  ctx.worldMeshes.push(hwyMesh);

  // Solid Concrete/Rock Roadbed Retaining Wall Skirt (eliminates any under-road gap!)
  const skirtMesh = new THREE.Mesh(buildRoadbedRetainingSkirtGeometry(), concreteMat);
  skirtMesh.name = 'RockyCoast:RoadbedRetainingWall';
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  nearGroup.add(skirtMesh);
  ctx.worldMeshes.push(skirtMesh);

  // 2. Tapering Sandy Cove (z = 242..308) + West Mountain Cliffs + East Sea Cliffs
  const sandTex = getSandTextures();
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex.map,
    roughness: 0.92,
    metalness: 0.02,
  });
  const coveMesh = new THREE.Mesh(buildSandyCoveGeometry(), sandMat);
  coveMesh.name = 'RockyCoast:SandyCove';
  coveMesh.receiveShadow = true;
  nearGroup.add(coveMesh);
  ctx.worldMeshes.push(coveMesh);

  const westCliffMesh = new THREE.Mesh(buildWestMountainCliffGeometry(), rockMat);
  westCliffMesh.name = 'RockyCoast:WestMountainBluff';
  westCliffMesh.castShadow = true;
  westCliffMesh.receiveShadow = true;
  nearGroup.add(westCliffMesh);
  ctx.worldMeshes.push(westCliffMesh);

  const eastCliffMesh = new THREE.Mesh(buildEastSeaCliffGeometry(), rockMat);
  eastCliffMesh.name = 'RockyCoast:EastSeaCliff';
  eastCliffMesh.castShadow = true;
  eastCliffMesh.receiveShadow = true;
  nearGroup.add(eastCliffMesh);
  ctx.worldMeshes.push(eastCliffMesh);

  // 3. Southern Promenade Bastion, Villa-to-Overlook Bridge Terrace & Scenic Roundabout Island
  const wbBastion = new WorldBuilder(ctx, 'RockyCoastBastion', nearGroup);
  const bwTex = getBoardwalkTextures();
  const bwDeckMat = createWallMaterial({ map: bwTex.map, roughness: 0.95 });
  const parapetMat = getSolidMaterial(0xdccbb8, 0.78);
  const oliveTrunkMat = getSolidMaterial(0x5c4938, 0.9, 0.02);
  const oliveLeafMat = getSolidMaterial(0x4f6d46, 0.85, 0.02);
  const soilMat = getSolidMaterial(0x3a2a1d, 0.95);
  const charcoalMat = getSolidMaterial(0x1f242d, 0.38, 0.74);
  const lanternGlowMat = createNeonMaterial(0xffcf86, 1.55);

  wbBastion.placeBoxOn(16.0, BOARDWALK_HEIGHT + 0.35, 9.8, 134.0, -0.35, 247.0, bwDeckMat, {
    cameraBlock: true,
    tag: 'south-promenade-bastion',
  });
  wbBastion.placeBoxOn(16.0, 0.72, 0.52, 134.0, BOARDWALK_HEIGHT, 251.64, parapetMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'bastion-south-parapet',
  });
  wbBastion.placeBoxOn(0.52, 0.72, 9.2, 141.74, BOARDWALK_HEIGHT, 246.7, parapetMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'bastion-east-parapet',
  });

  // Solid Stone Coastal Terrace Pocket bridging Villa Forecourt/Deck (z = 548..553) into the Overlook!
  wbBastion.placeBoxOn(
    13.2,
    6.4,
    5.4,
    120.4,
    VILLA_ROAD_Y - 6.38,
    550.75,
    concreteMat,
    { cameraBlock: true, receiveShadow: false, tag: 'villa-overlook-bridge-terrace' }
  );
  // Decorative planter box on the transition corner (x = 123.6, z = 550.2)
  wbBastion.placeBoxOn(4.6, 0.62, 3.2, 123.8, VILLA_ROAD_Y + 0.08, 550.1, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    receiveShadow: false,
    tag: 'villa-south-corner-planter',
  });
  wbBastion.placeBoxOn(4.0, 0.08, 2.6, 123.8, VILLA_ROAD_Y + 0.72, 550.1, soilMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // Planted Roundabout Island in the Center of the Cape Overlook Turnaround (x = 111.0, z = 570.0)
  const islX = CAPE_OVERLOOK_CENTER_X;
  const islZ = CAPE_OVERLOOK_CENTER_Z - 1.0;
  const islR = 3.6;
  wbBastion.addStaticGeometry(
    new THREE.CylinderGeometry(islR, islR + 0.12, 0.34, 20),
    concreteMat,
    islX,
    VILLA_ROAD_Y + 0.25,
    islZ,
    { receiveShadow: false, cameraBlock: true, tag: 'cape-roundabout-curb' }
  );
  wbBastion.addStaticGeometry(
    new THREE.CylinderGeometry(islR - 0.32, islR - 0.32, 0.08, 18),
    soilMat,
    islX,
    VILLA_ROAD_Y + 0.46,
    islZ,
    { castShadow: false, receiveShadow: false, tag: 'cape-roundabout-soil' }
  );
  // Sculpted Coastal Olive / Cypress Tree + Warm Lantern on the Roundabout Island
  wbBastion.addStaticGeometry(
    new THREE.CylinderGeometry(0.16, 0.24, 2.35, 8),
    oliveTrunkMat,
    islX - 0.35,
    VILLA_ROAD_Y + 1.6,
    islZ,
    { rotZ: -0.08, tag: 'cape-roundabout-trunk' }
  );
  for (const [ox, oy, oz, rad] of [
    [-0.25, 3.05, 0.0, 1.45],
    [0.55, 2.72, 0.45, 1.05],
    [-0.95, 2.68, -0.4, 1.1],
  ] as const) {
    wbBastion.addStaticGeometry(
      new THREE.DodecahedronGeometry(rad, 1),
      oliveLeafMat,
      islX + ox,
      VILLA_ROAD_Y + oy,
      islZ + oz,
      { castShadow: true, tag: 'cape-roundabout-canopy' }
    );
  }
  wbBastion.placeBoxOn(0.22, 1.15, 0.22, islX + 1.45, VILLA_ROAD_Y + 0.44, islZ - 1.2, charcoalMat, {
    tier: 'detail',
    receiveShadow: false,
  });
  wbBastion.addBox(0.26, 0.14, 0.26, islX + 1.45, VILLA_ROAD_Y + 1.66, islZ - 1.2, lanternGlowMat, {
    castShadow: false,
  });

  const islandCollider: AABB = {
    minX: islX - islR + 0.25,
    maxX: islX + islR - 0.25,
    minY: VILLA_ROAD_Y,
    maxY: VILLA_ROAD_Y + 1.5,
    minZ: islZ - islR + 0.25,
    maxZ: islZ + islR - 0.25,
    tag: 'cape-roundabout-island',
  };
  ctx.colliders.push(islandCollider);
  ctx.solidVehicleColliders.push(islandCollider);

  // Scenic Viewing Stone Bench on the Seaward Rim of the Cape Overlook (x = 122.2, z = 577.5)
  const benchX = 122.0;
  const benchZ = 577.5;
  wbBastion.placeBoxOn(
    0.72,
    0.48,
    2.5,
    benchX,
    VILLA_ROAD_Y + 0.09,
    benchZ,
    concreteMat,
    {
      collidePlayer: true,
      collideVehicle: true,
      receiveShadow: false,
      tag: 'cape-overlook-bench',
    }
  );
  ctx.interactables.push({
    id: 'cape-overlook-bench',
    label: '[F] Hinsetzen — Kap-Aussichtspunkt Felsküste',
    position: new THREE.Vector3(benchX - 0.4, VILLA_ROAD_Y + 0.55, benchZ),
    radius: 2.3,
    seat: {
      seatPosition: new THREE.Vector3(benchX, VILLA_ROAD_Y + 0.09, benchZ),
      facingYaw: Math.PI * 0.5, // Facing East (+X) out over the Atlantic horizon!
      lateralHalfWidth: 0.75,
      exitPosition: new THREE.Vector3(benchX - 1.15, VILLA_ROAD_Y, benchZ),
    },
  });
  wbBastion.flush();

  // 4. Highway Center Dashes + Circular Roundabout Lane Dashes + Steel W-Beam Guardrails
  const yellowDashMat = new THREE.MeshStandardMaterial({
    color: 0xe6b64c,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const dashGeo = new THREE.PlaneGeometry(0.22, 2.6);
  dashGeo.rotateX(-Math.PI * 0.5);

  const dashMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (let z = COAST_START_Z + 3.0; z <= CAPE_OVERLOOK_NECK_Z + 6.0; z += 5.5) {
    const cx = getCoastalRoadCenterX(z);
    const czNext = z + 1.0;
    const dx = getCoastalRoadCenterX(czNext) - cx;
    const dy = getCoastalRoadElevation(czNext) - getCoastalRoadElevation(z);
    const y = getCoastalRoadElevation(z) + 0.022;
    dummy.position.set(cx, y, z);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(-Math.atan2(dy, 1.0), Math.atan2(dx, 1.0), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashMatrices.push(dummy.matrix.clone());
  }
  // Curved guide dashes around the Roundabout Island
  const loopR = 9.4;
  const loopSegs = 14;
  for (let s = 0; s < loopSegs; s++) {
    const ang = -Math.PI * 0.76 + (s / (loopSegs - 1)) * (Math.PI * 1.52);
    const lx = islX + Math.sin(ang) * loopR;
    const lz = islZ + Math.cos(ang) * loopR;
    dummy.position.set(lx, VILLA_ROAD_Y + 0.022, lz);
    dummy.rotation.set(0, ang + Math.PI * 0.5, 0);
    dummy.scale.set(0.85, 1, 0.72);
    dummy.updateMatrix();
    dashMatrices.push(dummy.matrix.clone());
  }
  dummy.scale.set(1, 1, 1);

  const dashInst = new THREE.InstancedMesh(dashGeo, yellowDashMat, dashMatrices.length);
  dashInst.name = 'RockyCoast:HighwayDashes';
  dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
  dashInst.instanceMatrix.needsUpdate = true;
  nearGroup.add(dashInst);

  // Steel Guardrails + Solid Safety Colliders along East Cliff Drop-off & Continuous Overlook Rim
  const railSteelMat = getSolidMaterial(0xb4bcc8, 0.38, 0.72);
  const postMat = getSolidMaterial(0x475569, 0.55, 0.6);
  const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);
  const beamGeo = new THREE.BoxGeometry(0.09, 0.28, 1.0);

  const postMats: THREE.Matrix4[] = [];
  const beamMats: THREE.Matrix4[] = [];

  const addGuardrailSegment = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    tag: string
  ): void => {
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    if (segLen < 0.25) return;
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const pitch = -Math.atan2(y1 - y0, segLen);

    dummy.position.set(x0, y0 + 0.39, z0);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postMats.push(dummy.matrix.clone());

    dummy.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.62, (z0 + z1) * 0.5);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(pitch, yaw, 0);
    dummy.scale.set(1, 1, segLen + 0.08);
    dummy.updateMatrix();
    beamMats.push(dummy.matrix.clone());
    dummy.scale.set(1, 1, 1);

    const guardBox: AABB = {
      minX: Math.min(x0, x1) - 0.35,
      maxX: Math.max(x0, x1) + 0.35,
      minY: Math.min(y0, y1) - 0.4,
      maxY: Math.max(y0, y1) + 1.2,
      minZ: Math.min(z0, z1) - 0.35,
      maxZ: Math.max(z0, z1) + 0.35,
      tag,
    };
    ctx.colliders.push(guardBox);
    ctx.solidVehicleColliders.push(guardBox);
  };

  // 4a. East highway guardrail north of Villa (z = 254..486)
  for (let z = 254.0; z <= VILLA_FORECOURT_MIN_Z - 2.5; z += 4.0) {
    const zNext = Math.min(VILLA_FORECOURT_MIN_Z - 1.2, z + 4.0);
    const rx0 = getCoastalRoadCenterX(z) + getCoastalRoadHalfWidth(z) - 0.22;
    const rx1 = getCoastalRoadCenterX(zNext) + getCoastalRoadHalfWidth(zNext) - 0.22;
    addGuardrailSegment(
      rx0,
      getCoastalRoadElevation(z),
      z,
      rx1,
      getCoastalRoadElevation(zNext),
      zNext,
      'coastal-guardrail-east'
    );
  }

  // 4b. Continuous Perimeter Guardrail around the entire Cape Overlook Turnaround!
  // Builds an ordered polyline along the East curve (z = 552.5 -> 588.0) and back up the West curve (588.0 -> 552.0)
  const rimPts: Array<[number, number]> = [];
  const eastRimSteps = 16;
  for (let i = 0; i <= eastRimSteps; i++) {
    const z = 552.5 + ((CAPE_OVERLOOK_TIP_Z - 0.15 - 552.5) * i) / eastRimSteps;
    const rx = getCoastalRoadCenterX(z) + getCoastalRoadHalfWidth(z) - 0.28;
    rimPts.push([rx, z]);
  }
  const westRimSteps = 14;
  for (let i = 0; i <= westRimSteps; i++) {
    const z = CAPE_OVERLOOK_TIP_Z - 0.15 - ((CAPE_OVERLOOK_TIP_Z - 0.15 - 550.0) * i) / westRimSteps;
    const lx = getCoastalRoadCenterX(z) - getCoastalRoadHalfWidth(z) + 0.28;
    rimPts.push([lx, z]);
  }
  for (let i = 0; i < rimPts.length - 1; i++) {
    const [x0, z0] = rimPts[i];
    const [x1, z1] = rimPts[i + 1];
    addGuardrailSegment(x0, VILLA_ROAD_Y, z0, x1, VILLA_ROAD_Y, z1, 'cape-overlook-guardrail');
  }

  // 4c. West Rock-Cut Cliff Barrier Colliders along main highway (z = 242..550)
  for (let z = COAST_START_Z; z <= 550.0; z += 6.0) {
    const zNext = Math.min(552.0, z + 6.0);
    const wx0 = getCoastalRoadCenterX(z) - getCoastalRoadHalfWidth(z) - 0.25;
    const wx1 = getCoastalRoadCenterX(zNext) - getCoastalRoadHalfWidth(zNext) - 0.25;
    const wy = getCoastalRoadElevation(z);
    const cliffWallBox: AABB = {
      minX: Math.min(wx0, wx1) - 2.4,
      maxX: Math.max(wx0, wx1),
      minY: wy - 0.5,
      maxY: wy + 8.0,
      minZ: z,
      maxZ: zNext,
      tag: 'coastal-west-cliff-wall',
    };
    ctx.colliders.push(cliffWallBox);
    ctx.solidVehicleColliders.push(cliffWallBox);
  }

  const postInst = new THREE.InstancedMesh(postGeo, postMat, postMats.length);
  postInst.name = 'RockyCoast:GuardrailPosts';
  postInst.castShadow = true;
  postMats.forEach((m, i) => postInst.setMatrixAt(i, m));
  postInst.instanceMatrix.needsUpdate = true;

  const beamInst = new THREE.InstancedMesh(beamGeo, railSteelMat, beamMats.length);
  beamInst.name = 'RockyCoast:GuardrailBeams';
  beamInst.castShadow = true;
  beamMats.forEach((m, i) => beamInst.setMatrixAt(i, m));
  beamInst.instanceMatrix.needsUpdate = true;
  nearGroup.add(postInst, beamInst);

  // 5. Sea-Stack Surf Boulders, Cliff Agaves & Chaparral Scrub (Detail-LOD gated)
  const floraGroup = new THREE.Group();
  floraGroup.name = 'RockyCoast:FloraAndBoulders';
  nearGroup.add(floraGroup);

  const rand = createSeededRandom(860599);
  const boulderGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const boulderMats: THREE.Matrix4[] = [];

  for (let z = 290.0; z <= 614.0; z += 7.5) {
    const wl = getSouthernCoastWaterlineX(z);
    const count = rand() > 0.45 ? 2 : 1;
    for (let c = 0; c < count; c++) {
      const bx = wl - 2.5 + rand() * 11.5;
      const bz = z + (rand() - 0.5) * 5.0;
      // Keep the private Villa Boat Pier & Yacht berth fairway completely clear of surf rocks
      if (bz >= 520.0 && bz <= 563.0 && bx >= 165.0) continue;
      const sx = 1.4 + rand() * 3.2;
      const sy = 1.0 + rand() * 2.6;
      const sz = 1.4 + rand() * 3.0;
      const by = WATER_Y - 0.55 + sy * 0.24;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      boulderMats.push(dummy.matrix.clone());
    }
  }
  for (let i = 0; i < 24; i++) {
    const bz = VILLA_FORECOURT_MIN_Z + rand() * (VILLA_DECK_MAX_Z - VILLA_FORECOURT_MIN_Z + 4);
    const wl = getSouthernCoastWaterlineX(bz);
    const bx = 153.2 + rand() * Math.max(3.0, wl - 153.2);
    // Keep Cliffside Staircase corridor (z = 550.0..559.0) clear of boulders
    if (bz >= 550.0) continue;
    const cliffY = getEastSeaCliffSurfaceY(bx, bz);
    const s = 1.1 + rand() * 2.0;
    // Sink boulder center into the actual visual East cliff slope so zero rocks ever float!
    dummy.position.set(bx, cliffY - s * 0.16, bz);
    dummy.rotation.set(rand() * 0.45, rand() * Math.PI * 2, rand() * 0.45);
    dummy.scale.set(s * 1.22, s * 0.82, s);
    dummy.updateMatrix();
    boulderMats.push(dummy.matrix.clone());
  }

  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderMats.length);
  boulderInst.name = 'RockyCoast:SurfBoulders';
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  boulderMats.forEach((m, i) => boulderInst.setMatrixAt(i, m));
  boulderInst.instanceMatrix.needsUpdate = true;
  nearGroup.add(boulderInst);

  const shrubGeo = new THREE.DodecahedronGeometry(0.85, 1);
  const shrubMat = getSolidMaterial(0x556b3d, 0.88, 0.02);
  const agaveBladeGeo = new THREE.ConeGeometry(0.18, 1.25, 4);
  agaveBladeGeo.translate(0, 0.62, 0);
  const agaveMat = getSolidMaterial(0x4b7363, 0.78, 0.04);

  const shrubMats: THREE.Matrix4[] = [];
  const agaveMats: THREE.Matrix4[] = [];

  for (let i = 0; i < 95; i++) {
    const z = 268.0 + rand() * 340.0;
    const clampedZ = Math.min(z, CAPE_OVERLOOK_TIP_Z);
    const roadCx = getCoastalRoadCenterX(clampedZ);
    const roadHw = getCoastalRoadHalfWidth(clampedZ);
    const onWest = rand() > 0.36;
    let x: number;
    let surfaceY: number;
    if (onWest) {
      x = roadCx - roadHw - 2.8 - rand() * 26.0;
      surfaceY = getCliffCoastGroundHeight(x, z);
    } else {
      const inVillaSpan = z >= VILLA_FORECOURT_MIN_Z - 3 && z <= VILLA_DECK_MAX_Z + 8;
      if (z >= 550.0 && z <= 559.0) continue; // Keep cliffside staircase clean
      const minEast = inVillaSpan ? 153.6 : roadCx + roadHw + 2.2;
      const maxEast = getSouthernCoastWaterlineX(z) - 2.5;
      if (maxEast <= minEast + 1.0) continue;
      x = minEast + rand() * (maxEast - minEast);
      surfaceY = getEastSeaCliffSurfaceY(x, z);
    }

    if (surfaceY < WATER_Y + 0.85) continue;

    const s = 0.75 + rand() * 1.15;
    dummy.position.set(x, surfaceY + s * 0.14, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s * 1.25, s * 0.72, s * 1.2);
    dummy.updateMatrix();
    shrubMats.push(dummy.matrix.clone());

    if (i % 2 === 0) {
      const ax = x + (rand() - 0.5) * 1.8;
      const az = z + (rand() - 0.5) * 1.8;
        const ay = onWest ? getCliffCoastGroundHeight(ax, az) : getEastSeaCliffSurfaceY(ax, az);
        if (ay > WATER_Y + 0.8) {
          const blades = 6;
          const as = 0.7 + rand() * 0.55;
          for (let b = 0; b < blades; b++) {
            const yaw = (b / blades) * Math.PI * 2 + rand() * 0.25;
            dummy.position.set(ax, ay - 0.08, az);
            dummy.rotation.order = 'YXZ';
            dummy.rotation.set(0.42 + (b % 2) * 0.22, yaw, 0);
            dummy.scale.set(as, as, as);
            dummy.updateMatrix();
            agaveMats.push(dummy.matrix.clone());
          }
        }
      }
    }

    const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubMats.length);
    shrubInst.castShadow = false;
    shrubInst.receiveShadow = true;
    shrubMats.forEach((m, i) => shrubInst.setMatrixAt(i, m));
    shrubInst.instanceMatrix.needsUpdate = true;

    const agaveInst = new THREE.InstancedMesh(agaveBladeGeo, agaveMat, agaveMats.length);
    agaveInst.castShadow = false;
    agaveInst.receiveShadow = true;
    agaveMats.forEach((m, i) => agaveInst.setMatrixAt(i, m));
    agaveInst.instanceMatrix.needsUpdate = true;

    floraGroup.add(shrubInst, agaveInst);
    registerDetailLodGroup(
      floraGroup,
      { minX: 60, maxX: 170, minZ: 268, maxZ: 612 },
      1.25,
      nearGroup
    );

    let forceDetail = false;
    let nearActive = true;

    const syncVisibility = (showNear: boolean): void => {
      if (nearActive === showNear && nearGroup.visible === showNear) return;
      nearActive = showNear;
      nearGroup.visible = showNear;
      farSilhouetteGroup.visible = !showNear;
    };

    return {
      nearGroup,
      farSilhouetteGroup,
      setForceDetail(force: boolean): void {
        forceDetail = force;
        if (force) {
          nearGroup.visible = true;
          farSilhouetteGroup.visible = false;
          nearActive = true;
        }
      },
      updateLod(playerPos: THREE.Vector3): void {
        if (forceDetail) return;
        const thresh = nearActive ? COAST_LOD_NEAR_Z - 10 : COAST_LOD_NEAR_Z;
        syncVisibility(playerPos.z >= thresh);
      },
    };
  }
