import * as THREE from 'three';
import type { AABB } from '../../types';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, getSolidMaterial, makeCanvasTexture } from '../kit/MaterialLibrary';
import {
  DINO_WATER_Y,
  getJungleWeight,
  getPrehistoricGroundHeight,
  getSteppeRunwayFactor,
  getWaterholeNormDist,
  WATERHOLE_RADIUS_X,
  WATERHOLE_RADIUS_Z,
  WATERHOLE_X,
  WATERHOLE_Z,
} from './PrehistoricLayout';

import { buildVolcanoEruption, type VolcanoEruptionHandle } from './VolcanoEruption';

export interface PrehistoricTerrainHandle {
  readonly volcano: VolcanoEruptionHandle;
  update(elapsed: number, dt: number, focusPos: THREE.Vector3): void;
}

function getPrehistoricGroundTexture(): THREE.CanvasTexture {
  return getCachedTexture('prehistoric-ground-grain-v1', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(660001);
    ctx.fillStyle = '#d8d2c2';
    ctx.fillRect(0, 0, 256, 256);

    // Organic soil speckles, pebbles & dry grass fibers (neutral luminance modulated by vertexColors)
    for (let i = 0; i < 3400; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const shade = rand();
      ctx.fillStyle =
        shade > 0.62
          ? 'rgba(255, 248, 228, 0.14)'
          : shade > 0.28
            ? 'rgba(72, 58, 38, 0.13)'
            : 'rgba(34, 42, 24, 0.15)';
      ctx.fillRect(x, y, 1.5 + rand() * 3.0, 1.5 + rand() * 2.5);
    }

    ctx.strokeStyle = 'rgba(245, 236, 198, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 420; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 6, y - 3 - rand() * 5);
      ctx.stroke();
    }

    return makeCanvasTexture(c, 42, 42);
  });
}

function createWaterholeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#2c786c') },
      uDeepColor: { value: new THREE.Color('#123b3e') },
      uSkyReflectColor: { value: new THREE.Color('#d4955a') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vLocalUv;
      varying vec3 vWorldPos;

      void main() {
        vLocalUv = uv * 2.0 - 1.0;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float ripple = sin(wp.x * 0.55 + uTime * 1.4) * cos(wp.z * 0.55 - uTime * 1.1) * 0.022;
        wp.y += ripple * (1.0 - smoothstep(0.65, 1.0, length(vLocalUv)));
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyReflectColor;
      varying vec2 vLocalUv;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalUv);
        if (r > 1.0) discard;

        // Concentric drinking ripples + gentle breeze shimmer (strictly <= 0.80 below bloom threshold)
        float ring1 = sin(r * 26.0 - uTime * 2.2) * 0.5 + 0.5;
        float ring2 = sin(length(vLocalUv - vec2(-0.35, 0.25)) * 32.0 - uTime * 2.6) * 0.5 + 0.5;
        float depthFactor = 1.0 - smoothstep(0.0, 0.92, r);

        vec3 baseCol = mix(uShallowColor, uDeepColor, depthFactor);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(V.y, 0.0), 2.8);
        vec3 col = mix(baseCol, uSkyReflectColor, clamp(fresnel * 0.48, 0.0, 0.48));

        float shimmer = (ring1 * 0.05 + ring2 * 0.045) * (1.0 - r * 0.6);
        col += vec3(0.85, 0.78, 0.62) * shimmer;

        // Soft muddy shoreline edge blend
        float shoreRing = smoothstep(0.84, 0.98, r);
        col = mix(col, vec3(0.42, 0.36, 0.26), shoreRing * 0.45);
        float alpha = 1.0 - smoothstep(0.94, 1.0, r);

        gl_FragColor = vec4(min(col, vec3(0.80)), alpha);
      }
    `,
  });
}

function buildTerrainAndWaterhole(
  parent: THREE.Group,
  colliders: AABB[],
  solidVehicleColliders: AABB[],
  worldMeshes: THREE.Object3D[]
): THREE.ShaderMaterial {
  const size = 396;
  const segs = 116;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const steppeDry = new THREE.Color('#b69d56');
  const steppeLush = new THREE.Color('#838c42');
  const runwayDirt = new THREE.Color('#bfa168');
  const jungleFloor = new THREE.Color('#2c5228');
  const deepJungle = new THREE.Color('#1d3b1e');
  const mudBank = new THREE.Color('#5c4936');
  const wetSilt = new THREE.Color('#3f3529');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    const wy = getPrehistoricGroundHeight(wx, wz);
    pos.setY(i, wy);

    const jungle = getJungleWeight(wx, wz);
    const runway = getSteppeRunwayFactor(wx, wz);
    const whDist = getWaterholeNormDist(wx, wz);

    // Base steppe grass variation
    const patch = Math.sin(wx * 0.065) * Math.cos(wz * 0.058) * 0.5 + 0.5;
    tmpCol.copy(steppeDry).lerp(steppeLush, patch * 0.58);

    // Blend packed sandy savanna trail on the landing/acceleration corridor
    if (runway > 0.01) {
      tmpCol.lerp(runwayDirt, runway * 0.55);
    }

    // Transition smoothly into mossy emerald primeval jungle floor
    if (jungle > 0.01) {
      tmpCol.lerp(jungleFloor, Math.min(1, jungle * 1.15));
      if (jungle > 0.55) {
        tmpCol.lerp(deepJungle, (jungle - 0.55) / 0.45);
      }
    }

    // Muddy trampled dinosaur bank around the watering hole
    if (whDist < 1.38) {
      const mudT = 1.0 - Math.max(0, (whDist - 0.92) / 0.46);
      tmpCol.lerp(mudBank, Math.min(1, Math.max(0, mudT) * 0.88));
      if (whDist < 1.02) {
        tmpCol.lerp(wetSilt, Math.min(1, (1.02 - whDist) * 1.8));
      }
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: getPrehistoricGroundTexture(),
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });

  const terrainMesh = new THREE.Mesh(geo, groundMat);
  terrainMesh.name = 'PrehistoricTerrain:steppe-jungle';
  terrainMesh.receiveShadow = true;
  parent.add(terrainMesh);
  worldMeshes.push(terrainMesh);

  // Watering hole surface disc fitted neatly to the depressed oasis basin
  const waterGeo = new THREE.PlaneGeometry(
    WATERHOLE_RADIUS_X * 2.12,
    WATERHOLE_RADIUS_Z * 2.12,
    32,
    32
  );
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMat = createWaterholeMaterial();
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'PrehistoricWaterhole';
  waterMesh.position.set(WATERHOLE_X, DINO_WATER_Y, WATERHOLE_Z);
  markAuditSkip(waterMesh);
  parent.add(waterMesh);

  // Deep-water safety collider in the center of the watering hole (allows wading at the shore)
  const deepWaterBox: AABB = {
    minX: WATERHOLE_X - WATERHOLE_RADIUS_X * 0.62,
    maxX: WATERHOLE_X + WATERHOLE_RADIUS_X * 0.62,
    minY: -3.0,
    maxY: 2.2,
    minZ: WATERHOLE_Z - WATERHOLE_RADIUS_Z * 0.62,
    maxZ: WATERHOLE_Z + WATERHOLE_RADIUS_Z * 0.62,
    tag: 'dino-waterhole-deep',
  };
  colliders.push(deepWaterBox);
  solidVehicleColliders.push(deepWaterBox);

  return waterMat;
}

function buildInstancedVegetationAndRocks(
  parent: THREE.Group,
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): void {
  const rand = createSeededRandom(660202);
  const dummy = new THREE.Object3D();

  // 1. Steppe savanna grass tufts & waterhole reeds (crossed planes / tapered blades)
  const grassSpots: Array<{ x: number; y: number; z: number; yaw: number; sx: number; sy: number }> = [];
  for (let i = 0; i < 620; i++) {
    const x = (rand() - 0.5) * 326;
    const z = (rand() - 0.5) * 326;
    const whDist = getWaterholeNormDist(x, z);
    if (whDist < 0.98) continue;
    // Keep center of steppe runway lightly grazed so tire tracks stand out
    if (getSteppeRunwayFactor(x, z) > 0.65 && rand() < 0.7) continue;

    const jungle = getJungleWeight(x, z);
    const isShoreReed = whDist >= 0.98 && whDist <= 1.26;
    const sy = isShoreReed ? 1.25 + rand() * 0.75 : 0.42 + rand() * 0.45 + jungle * 0.35;
    const sx = isShoreReed ? 0.55 + rand() * 0.25 : 0.65 + rand() * 0.5;
    grassSpots.push({
      x,
      y: getPrehistoricGroundHeight(x, z),
      z,
      yaw: rand() * Math.PI * 2,
      sx,
      sy,
    });
  }

  const bladeGeo = new THREE.ConeGeometry(0.18, 1.0, 4);
  bladeGeo.translate(0, 0.48, 0);
  const grassMat = getSolidMaterial(0x888b3d, 0.88);
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassSpots.length * 3);
  grassInst.name = 'PrehistoricFlora:grass-tufts';
  let gIdx = 0;
  for (const g of grassSpots) {
    for (let b = 0; b < 3; b++) {
      const ang = g.yaw + b * 2.09;
      dummy.position.set(g.x + Math.cos(ang) * 0.14, g.y - 0.03, g.z + Math.sin(ang) * 0.14);
      dummy.rotation.set(0.18, ang, 0);
      dummy.scale.set(g.sx, g.sy, g.sx);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gIdx++, dummy.matrix);
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  parent.add(grassInst);

  // 2. Prehistoric Cycads & Giant Ferns (transition belt + jungle undergrowth + oasis edge)
  const cycadSpots: Array<{ x: number; y: number; z: number; yaw: number; scale: number }> = [];
  for (let i = 0; i < 240; i++) {
    const x = (rand() - 0.5) * 332;
    const z = (rand() - 0.5) * 332;
    const whDist = getWaterholeNormDist(x, z);
    if (whDist < 1.06) continue;
    if (getSteppeRunwayFactor(x, z) > 0.25) continue;

    const jungle = getJungleWeight(x, z);
    const nearOasis = whDist < 1.48 ? 0.55 : 0;
    const prob = Math.max(nearOasis, jungle * 0.92 + 0.05);
    if (rand() > prob) continue;

    cycadSpots.push({
      x,
      y: getPrehistoricGroundHeight(x, z),
      z,
      yaw: rand() * Math.PI * 2,
      scale: 0.75 + rand() * 0.85 + jungle * 0.45,
    });
  }

  const cycadStemGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.85, 7);
  cycadStemGeo.translate(0, 0.4, 0);
  const cycadStemMat = getSolidMaterial(0x5c432e, 0.92);
  const cycadFrondGeo = new THREE.ConeGeometry(0.28, 2.25, 4);
  cycadFrondGeo.rotateX(Math.PI * 0.5);
  cycadFrondGeo.scale(1, 0.18, 1);
  cycadFrondGeo.translate(0, 0, 1.05);
  const cycadFrondMat = getSolidMaterial(0x3b7234, 0.8);

  const frondsPerCycad = 6;
  const cycadStems = new THREE.InstancedMesh(cycadStemGeo, cycadStemMat, cycadSpots.length);
  const cycadFronds = new THREE.InstancedMesh(
    cycadFrondGeo,
    cycadFrondMat,
    cycadSpots.length * frondsPerCycad
  );
  cycadStems.castShadow = true;
  cycadFronds.castShadow = true;

  let cfIdx = 0;
  cycadSpots.forEach((c, idx) => {
    dummy.position.set(c.x, c.y - 0.04, c.z);
    dummy.rotation.set(0, c.yaw, 0);
    dummy.scale.setScalar(c.scale);
    dummy.updateMatrix();
    cycadStems.setMatrixAt(idx, dummy.matrix);

    const crownY = c.y + 0.74 * c.scale;
    for (let f = 0; f < frondsPerCycad; f++) {
      const a = c.yaw + (f / frondsPerCycad) * Math.PI * 2;
      dummy.position.set(c.x, crownY + (f % 2) * 0.04, c.z);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0.32 + (f % 3) * 0.09, a, 0);
      dummy.scale.setScalar(c.scale);
      dummy.updateMatrix();
      cycadFronds.setMatrixAt(cfIdx++, dummy.matrix);
    }
  });
  cycadStems.instanceMatrix.needsUpdate = true;
  cycadFronds.instanceMatrix.needsUpdate = true;
  parent.add(cycadStems, cycadFronds);

  // 3. Towering Primeval Jungle Trees + Scattered Steppe Araucarias (Instanced trunks + 3-tier canopies)
  interface TreeSpec {
    x: number;
    y: number;
    z: number;
    h: number;
    r: number;
    canopyR: number;
    yaw: number;
  }
  const trees: TreeSpec[] = [];

  // 3a. Dense jungle trees in East & North
  for (let i = 0; i < 380; i++) {
    const x = (rand() - 0.5) * 348;
    const z = (rand() - 0.5) * 348;
    const jungle = getJungleWeight(x, z);
    if (jungle < 0.24) continue;
    if (rand() > jungle * jungle * 1.15) continue;
    if (getWaterholeNormDist(x, z) < 1.25) continue;

    // Prevent overlapping trunks
    const minSep = jungle > 0.7 ? 5.2 : 7.8;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < minSep)) continue;

    const h = 9.5 + jungle * 9.0 + rand() * 5.5;
    const r = 0.36 + jungle * 0.28 + rand() * 0.16;
    trees.push({
      x,
      y: getPrehistoricGroundHeight(x, z),
      z,
      h,
      r,
      canopyR: 3.4 + jungle * 2.6 + rand() * 1.6,
      yaw: rand() * Math.PI * 2,
    });
  }

  // 3b. Sparse iconic Steppe Araucaria / Acacia landmark trees on open plains (clear of runway)
  for (let i = 0; i < 20; i++) {
    const x = -152 + rand() * 180;
    const z = -65 + rand() * 220;
    if (getJungleWeight(x, z) >= 0.24) continue;
    if (getSteppeRunwayFactor(x, z) > 0.08) continue;
    if (getWaterholeNormDist(x, z) < 1.55) continue;
    // Also keep clear of dinosaur running track center (-105..10, -35..75)
    if (x > -105 && x < 5 && z > -25 && z < 65 && rand() < 0.75) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 16.0)) continue;

    trees.push({
      x,
      y: getPrehistoricGroundHeight(x, z),
      z,
      h: 7.5 + rand() * 3.8,
      r: 0.34 + rand() * 0.12,
      canopyR: 3.8 + rand() * 1.4,
      yaw: rand() * Math.PI * 2,
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.68, 1.0, 1.0, 8);
  trunkGeo.translate(0, 0.5, 0);
  const trunkMat = getSolidMaterial(0x4f3828, 0.93);

  const canopyGeo = new THREE.DodecahedronGeometry(1.0, 1);
  canopyGeo.scale(1.0, 0.42, 1.0);
  const canopyMatDark = getSolidMaterial(0x234c26, 0.86);
  const canopyMatLight = getSolidMaterial(0x396b30, 0.84);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const canopyLowerInst = new THREE.InstancedMesh(canopyGeo, canopyMatDark, trees.length * 2);
  const canopyTopInst = new THREE.InstancedMesh(canopyGeo, canopyMatLight, trees.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  canopyLowerInst.castShadow = true;
  canopyTopInst.castShadow = true;

  let clIdx = 0;
  trees.forEach((t, idx) => {
    dummy.position.set(t.x, t.y - 0.15, t.z);
    dummy.rotation.set((rand() - 0.5) * 0.06, t.yaw, (rand() - 0.5) * 0.06);
    dummy.scale.set(t.r, t.h + 0.2, t.r);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    // 2 lower wide canopy tiers + 1 sunlit upper crown tier
    for (let layer = 0; layer < 2; layer++) {
      const offAngle = t.yaw + layer * 2.4;
      const spread = layer === 0 ? 0.45 : 0.75;
      dummy.position.set(
        t.x + Math.cos(offAngle) * spread,
        t.y + t.h * (0.74 + layer * 0.12),
        t.z + Math.sin(offAngle) * spread
      );
      dummy.rotation.set(0, offAngle, 0);
      const rad = t.canopyR * (layer === 0 ? 1.05 : 0.88);
      dummy.scale.set(rad, rad * 0.85, rad);
      dummy.updateMatrix();
      canopyLowerInst.setMatrixAt(clIdx++, dummy.matrix);
    }

    dummy.position.set(t.x, t.y + t.h * 0.98, t.z);
    dummy.rotation.set(0, t.yaw + 0.8, 0);
    dummy.scale.set(t.canopyR * 0.72, t.canopyR * 0.68, t.canopyR * 0.72);
    dummy.updateMatrix();
    canopyTopInst.setMatrixAt(idx, dummy.matrix);

    // Solid trunk AABB collider inside playable area
    if (Math.abs(t.x) < 168 && Math.abs(t.z) < 168) {
      const pad = Math.max(0.32, t.r * 0.78);
      const box: AABB = {
        minX: t.x - pad,
        maxX: t.x + pad,
        minY: t.y - 0.5,
        maxY: t.y + t.h * 0.85,
        minZ: t.z - pad,
        maxZ: t.z + pad,
        tag: 'prehistoric-tree',
      };
      colliders.push(box);
      solidVehicleColliders.push(box);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyLowerInst.instanceMatrix.needsUpdate = true;
  canopyTopInst.instanceMatrix.needsUpdate = true;
  parent.add(trunkInst, canopyLowerInst, canopyTopInst);

  // 4. Weathered Prehistoric Basalt Boulders (oasis bank & steppe outcrops)
  const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }> = [];
  for (let i = 0; i < 58; i++) {
    const nearWater = i < 18;
    let x = 0;
    let z = 0;
    if (nearWater) {
      const ang = (i / 18) * Math.PI * 2 + rand() * 0.25;
      const dist = 1.06 + rand() * 0.26;
      x = WATERHOLE_X + Math.cos(ang) * WATERHOLE_RADIUS_X * dist;
      z = WATERHOLE_Z + Math.sin(ang) * WATERHOLE_RADIUS_Z * dist;
    } else {
      x = (rand() - 0.5) * 320;
      z = (rand() - 0.5) * 320;
      if (getSteppeRunwayFactor(x, z) > 0.08) continue;
      if (getWaterholeNormDist(x, z) < 1.35) continue;
    }
    const base = nearWater ? 0.65 + rand() * 0.85 : 0.9 + rand() * 1.65;
    rocks.push({
      x,
      y: getPrehistoricGroundHeight(x, z),
      z,
      sx: base * (0.9 + rand() * 0.4),
      sy: base * (0.52 + rand() * 0.36),
      sz: base * (0.9 + rand() * 0.4),
      yaw: rand() * Math.PI * 2,
    });
  }

  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = getSolidMaterial(0x5e5850, 0.92);
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  rocks.forEach((rk, idx) => {
    dummy.position.set(rk.x, rk.y + rk.sy * 0.32, rk.z);
    dummy.rotation.set(0.12, rk.yaw, -0.08);
    dummy.scale.set(rk.sx, rk.sy, rk.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);

    if (rk.sy >= 0.65) {
      const rx = rk.sx * 0.72;
      const rz = rk.sz * 0.72;
      const box: AABB = {
        minX: rk.x - rx,
        maxX: rk.x + rx,
        minY: rk.y - 0.3,
        maxY: rk.y + rk.sy * 1.05,
        minZ: rk.z - rz,
        maxZ: rk.z + rz,
        tag: 'prehistoric-boulder',
      };
      colliders.push(box);
      solidVehicleColliders.push(box);
    }
  });
  rockInst.instanceMatrix.needsUpdate = true;
  parent.add(rockInst);
}

function buildVolcanicHorizonBackdrop(parent: THREE.Group): {
  smokePuffs: THREE.Mesh[];
  smokeMat: THREE.MeshStandardMaterial;
  craterGlowMat: THREE.MeshStandardMaterial;
} {
  const backdrop = new THREE.Group();
  backdrop.name = 'PrehistoricBackdrop';
  markAuditSkip(backdrop);
  parent.add(backdrop);

  const ridgeMat = getSolidMaterial(0x3e3540, 0.96);
  const peakCount = 16;
  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  coneGeo.translate(0, 0.5, 0);

  const ridgeInst = new THREE.InstancedMesh(coneGeo, ridgeMat, peakCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < peakCount; i++) {
    const ang = (i / peakCount) * Math.PI * 2 + 0.15;
    // Skip hero volcano slot in the NE so the smoking volcano stands out cleanly
    if (Math.abs(ang - (-Math.PI * 0.24)) < 0.22) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      ridgeInst.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const dist = 232 + (i % 3) * 18;
    const h = 28 + (i % 4) * 11;
    const r = 46 + (i % 3) * 14;
    dummy.position.set(Math.cos(ang) * dist, -2.0, Math.sin(ang) * dist);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(r, h, r * 0.85);
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.instanceMatrix.needsUpdate = true;
  backdrop.add(ridgeInst);

  // Iconic distant smoking Cretaceous volcano in the Northeast beyond the jungle
  const vx = 188;
  const vz = -182;
  const volcanoMat = getSolidMaterial(0x342a32, 0.95);
  const volcanoCone = new THREE.Mesh(new THREE.CylinderGeometry(14, 68, 76, 12), volcanoMat);
  volcanoCone.position.set(vx, 36, vz);
  backdrop.add(volcanoCone);

  // Subtle warm lava glow rim inside crater (strictly <= 0.35 bloom limit for large surfaces)
  const craterGlowMat = new THREE.MeshStandardMaterial({
    color: 0xd94e1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.34,
    roughness: 0.65,
  });
  const craterRim = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.5, 3.2, 12), craterGlowMat);
  craterRim.position.set(vx, 73.2, vz);
  backdrop.add(craterRim);

  // Rising volcanic smoke puffs (animated in update, zero allocations)
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0x5c5258,
    roughness: 0.96,
    transparent: true,
    opacity: 0.42,
  });
  const puffGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const smokePuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(puffGeo, smokeMat);
    puff.position.set(vx, 78 + i * 9, vz);
    backdrop.add(puff);
    smokePuffs.push(puff);
  }

  return { smokePuffs, smokeMat, craterGlowMat };
}

export function buildPrehistoricTerrain(
  parent: THREE.Group,
  colliders: AABB[],
  solidVehicleColliders: AABB[],
  worldMeshes: THREE.Object3D[]
): PrehistoricTerrainHandle {
  const waterMat = buildTerrainAndWaterhole(parent, colliders, solidVehicleColliders, worldMeshes);
  buildInstancedVegetationAndRocks(parent, colliders, solidVehicleColliders);
  const { smokePuffs, smokeMat, craterGlowMat } = buildVolcanicHorizonBackdrop(parent);
  const volcano = buildVolcanoEruption(parent, smokePuffs, smokeMat, craterGlowMat);

  return {
    volcano,
    update(elapsed: number, dt: number, focusPos: THREE.Vector3): void {
      waterMat.uniforms.uTime.value = elapsed;
      volcano.update(elapsed, dt, focusPos);
    },
  };
}
