import * as THREE from 'three';
import { buildPoliceStation, type PoliceStationHandle } from './PoliceStation';
import { buildArcadeHall, type ArcadeHallHandle } from './arcade/ArcadeHall';
import { buildVideoStore, type VideoStoreHandle } from './videostore/VideoStoreBuilder';
import { VIDEO_CENTER_X, VIDEO_CENTER_Z } from './videostore/VideoStoreLayout';
import { buildMuscleBeachGym, type MuscleBeachHandle } from './gym/MuscleBeachGym';
import { buildPalmPierFishing, type PalmPierFishingHandle } from './fishing/PalmPierFishing';
import { buildPayNSprayGarage, type PayNSprayHandle } from './paynspray/PayNSprayGarage';
import {
  buildParkingGarage,
  type ParkingGarageHandle,
} from './parking/ParkingGarageBuilder';
import {
  getParkingGarageSurfaceHeight,
  PARK_CENTER_X,
  PARK_CENTER_Z,
} from './parking/ParkingLayout';
import type {
  AABB,
  BlockConfig,
  CameraZoneVolume,
  CityBuildConfig,
  GrabbableProp,
  MinimapDinoMarker,
  PredatorRuntimeHooks,
  RagdollNpc,
  TimeEra,
  UpdatableWorldSubsystem,
  World,
  WorldBounds,
  WorldInteractable,
  WorldZoneVolume,
} from '../types';
import {
  BEACH_START_X,
  BLOCK_SIZE,
  BOARDWALK_HEIGHT,
  BOARDWALK_MAX_X,
  BOARDWALK_MIN_X,
  CITY_MAX_X,
  CITY_MAX_Z,
  CITY_MIN_X,
  CITY_MIN_Z,
  DEFAULT_BLOCKS,
  HARBOR_MAX_Z,
  HARBOR_QUAY_X,
  OCEAN_MAX_X,
  PLAYER_BOUNDS,
  ROAD_CENTERS_X,
  ROAD_CENTERS_Z,
  ROAD_WIDTH,
  SEAWALL_OPENINGS_Z,
  SEAWALL_OPENING_HALF_WIDTH,
  SIDEWALK_HEIGHT,
  SIDEWALK_WIDTH,
  SOUTH_EXT_MAX_Z,
  SOUTH_EXT_MIN_X,
  VEHICLE_BOUNDS,
  WATERLINE_X,
  WATER_Y,
  createSeededRandom,
  getBaseZoneName,
  getBeachSandHeight,
  getTerrainHeight,
} from './CityLayout';
import {
  getAsphaltTextures,
  getBoardwalkTextures,
  getFacadeTextures,
  getNeonSignTexture,
  getSandTextures,
  getSidewalkTextures,
} from './Textures';
import { buildBeachProps } from './BeachProps';
import { buildHederaHotel, type HederaHotelHandle } from './ArtDecoHotel';
import { buildGeorgianHotel, type GeorgianHotelHandle } from './georgian/GeorgianHotel';
import { buildStorefrontBlock, type StorefrontBlockHandle } from './StorefrontBlock';
import { buildEncampmentBlock } from './EncampmentBlock';
import type { PlayerTentHandle } from './tent/PlayerTent';
import { buildRuinedHotel } from './ruinedhotel/RuinedHotel';
import { buildJobBoard } from './JobBoard';
import { BazookaCookingService } from './bazooka/BazookaCookingService';
import { buildBoardwalkLife } from './BoardwalkLife';
import { buildPlacedProps } from './editor/PropRegistry';
import { buildCoastalWildlife } from './wildlife/CoastalWildlife';
import { buildUrbanWildlife } from './wildlife/UrbanWildlife';
import {
  buildSurfRental,
  SURF_RENTAL_CLEAR_MAX_Z,
  SURF_RENTAL_CLEAR_MIN_Z,
} from './SurfRental';
import { buildCashPickups } from './CashPickups';
import { buildHarborDistrict } from './harbor/HarborDistrict';
import { buildNightclubDistrict } from './nightclub/NightclubDistrict';
import type { ClubDynamicLightHint } from './nightclub/NightclubLighting';
import { buildCliffCoastDistrict } from './cliffcoast/CliffCoastDistrict';
import {
  COAST_START_Z,
  getCliffCoastGroundHeight,
  getCliffCoastWaterSurfaceY,
} from './cliffcoast/CliffCoastLayout';
import { buildPrehistoricWorld } from './prehistoric/PrehistoricWorld';
import { buildBackroomsWorld } from './backrooms/BackroomsWorld';
import { buildSpaceElevatorBase } from './space/SpaceElevatorBase';
import { buildSpaceStationWorld } from './space/SpaceStationWorld';
import { STATION_FLOOR_Y } from './space/SpaceElevatorLayout';
import { PortalCuller } from './PortalCulling';
import {
  AtmosphereWeatherSystem,
  type AtmosphereLightingOutput,
} from './AtmosphereWeatherSystem';
import { SpatialAABBGrid, SpatialMeshGrid } from '../engine/SpatialGrid';
import { markWorldRoot } from '../engine/GeometryProvenance';
import {
  registerDetailLodGroup,
  setForceAllDetailsVisible,
  updateAllDetailLods,
} from './kit/BuildKit';
import { setForceAllNpcsVisible, updateAllNpcLods } from './kit/CharacterFactory';
import { populateHandsOnWorldProps } from './kit/ConsumableProps';
import { validateColliders } from './kit/WorldValidator';

const SUN_DIRECTION = new THREE.Vector3(0.58, 0.13, -0.80).normalize();

function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uZenithColor: { value: new THREE.Color('#131136') },
      uMidColor: { value: new THREE.Color('#6f2c6c') },
      uHorizonColor: { value: new THREE.Color('#ff7b4d') },
      uSunColor: { value: new THREE.Color('#ffd38a') },
      uStarVisibility: { value: 0.08 },
      uCloudDarkness: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
      uLightningDir: { value: new THREE.Vector3(-0.6, 0.25, -0.75).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStarVisibility;
      uniform float uCloudDarkness;
      uniform float uLightningFlash;
      uniform vec3 uLightningDir;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.1, 1.0);

        // Smooth dynamic Miami sky gradient (Afternoon -> Golden Hour -> Neon-Nacht)
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenithColor, smoothstep(0.24, 0.85, h));

        // Subtle lower-horizon haze
        if (h < 0.0) {
          col = mix(uHorizonColor * 0.72, vec3(0.06, 0.05, 0.12), smoothstep(0.0, -0.1, h));
        }

        // Warm sunset / daylight solar glow + crisp disc (fades cleanly under heavy clouds or night)
        float sunClear = (1.0 - uCloudDarkness * 0.85) * (1.0 - uStarVisibility * 0.65);
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 6.0) * 0.34 * sunClear;
        col += uSunColor * pow(sunAmt, 48.0) * 0.68 * sunClear;
        col += vec3(1.0, 0.94, 0.84) * smoothstep(0.9982, 0.9994, sunAmt) * 0.95 * sunClear;

        // Subtle moon disc at night (when uStarVisibility > 0.35 and sky is clear)
        if (uStarVisibility > 0.2 && uCloudDarkness < 0.75) {
          float moonMask = smoothstep(0.9975, 0.9992, sunAmt) * uStarVisibility * (1.0 - uCloudDarkness);
          float moonHalo = pow(sunAmt, 24.0) * 0.22 * uStarVisibility * (1.0 - uCloudDarkness);
          col += vec3(0.75, 0.86, 1.0) * (moonHalo + moonMask * 0.75);
        }

        // Procedural twinkling starfield for Neon-Nacht
        if (uStarVisibility > 0.04 && h > 0.05) {
          vec3 starCell = floor(dir * 190.0);
          float starSeed = hash31(starCell);
          if (starSeed > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + fract(starSeed * 91.7) * 3.0) + starSeed * 62.8);
            float elevFade = smoothstep(0.05, 0.32, h);
            col += vec3(0.78, 0.86, 1.0) * twinkle * elevFade * uStarVisibility * 0.78;
          }
        }

        // Distant Miami thunderstorm sheet-lightning horizon glow
        if (uLightningFlash > 0.01 && h > -0.05) {
          float boltProx = max(dot(dir, normalize(uLightningDir)), 0.0);
          float sheetGlow = (0.18 + pow(boltProx, 4.0) * 0.82) * smoothstep(-0.04, 0.22, h);
          col += vec3(0.62, 0.78, 1.0) * sheetGlow * uLightningFlash * 0.72;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uWaterlineX: { value: WATERLINE_X },
      uDeepColor: { value: new THREE.Color('#0c1f3a') },
      uShallowColor: { value: new THREE.Color('#1d5e72') },
      uSkyReflectColor: { value: new THREE.Color('#c85a7c') },
      uSunColor: { value: new THREE.Color('#ffae5c') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaterlineX;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float waveHeight(vec2 p, float t) {
        float w1 = sin(p.x * 0.18 - t * 1.25 + p.y * 0.06) * 0.14;
        float w2 = sin(p.x * 0.36 + p.y * 0.25 - t * 1.65) * 0.065;
        float w3 = cos(p.y * 0.14 - t * 0.9) * 0.045;
        return w1 + w2 + w3;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float inHarbor = 1.0 - smoothstep(-132.0, -125.0, wp.z);
        float inSouthCliffs = smoothstep(242.0, 308.0, wp.z);
        float localWaterlineX = mix(uWaterlineX, 142.0, inHarbor);
        localWaterlineX = mix(localWaterlineX, 160.0, inSouthCliffs);
        float harborCalm = mix(1.0, 0.32, inHarbor * (1.0 - smoothstep(260.0, 328.0, wp.x)));
        float shoreFade = smoothstep(localWaterlineX - 5.0, localWaterlineX + 14.0, wp.x);
        float distFade = 1.0 - smoothstep(135.0, 230.0, length(cameraPosition - wp.xyz));
        float h = waveHeight(wp.xz, uTime) * (0.25 + 0.75 * shoreFade) * harborCalm * distFade;
        wp.y += h;
        vWaveH = h;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uWaterlineX;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyReflectColor;
      uniform vec3 uSunColor;

      varying vec3 vWorldPos;
      varying float vWaveH;

      float wave(vec2 p, float t) {
        return sin(p.x * 0.22 - t * 1.25 + p.y * 0.08) * 0.11
             + sin(p.x * 0.41 + p.y * 0.31 - t * 1.65) * 0.055
             + sin(p.x * 0.95 - p.y * 0.72 + t * 2.1) * 0.02;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 V = toCam / max(camDist, 0.001);

        // Distance-LOD: skip 4x3 trigonometric finite-difference wave samples beyond 145m
        vec3 N = vec3(0.0, 1.0, 0.0);
        if (camDist < 145.0) {
          float eps = 0.25;
          float hL = wave(p - vec2(eps, 0.0), uTime);
          float hR = wave(p + vec2(eps, 0.0), uTime);
          float hD = wave(p - vec2(0.0, eps), uTime);
          float hU = wave(p + vec2(0.0, eps), uTime);
          vec3 waveN = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
          N = normalize(mix(waveN, vec3(0.0, 1.0, 0.0), smoothstep(55.0, 145.0, camDist)));
        }

        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float inHarbor = 1.0 - smoothstep(-132.0, -125.0, p.y);
        float inSouthCliffs = smoothstep(242.0, 308.0, p.y);
        float localWaterlineX = mix(uWaterlineX, 142.0, inHarbor);
        localWaterlineX = mix(localWaterlineX, 160.0, inSouthCliffs);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        float depthT = smoothstep(localWaterlineX - 1.0, localWaterlineX + 18.0, vWorldPos.x);
        vec3 waterBase = mix(uShallowColor, uDeepColor, depthT);

        // Sky reflection + sunset specular path (kept below bloom threshold <= 0.85)
        vec3 col = mix(waterBase, uSkyReflectColor, clamp(fresnel * 0.72, 0.0, 0.72));
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float broadSpec = pow(max(dot(N, H), 0.0), 14.0);
        col += uSunColor * (spec * 0.55 + broadSpec * 0.20);

        // Gentle animated shoreline foam (skipped away from the waterline & far horizon)
        if (abs(vWorldPos.x - localWaterlineX) < 3.6 && camDist < 165.0) {
          float shoreDist = abs(vWorldPos.x - (localWaterlineX + sin(p.y * 0.22 + uTime * 0.9) * 0.65));
          float foam = (1.0 - smoothstep(0.0, 2.1, shoreDist)) * (0.55 + 0.45 * sin(p.y * 0.6 - uTime * 2.2));
          col = mix(col, vec3(0.76, 0.72, 0.78), clamp(foam * 0.55, 0.0, 0.55));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Optimized building BoxGeometry with UV scaling matching real-world meters
 * and separate wall vs. roof material groups.
 */
function createBuildingBoxGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const uv = geo.attributes.uv;
  const tileSize = 8.0;

  // Three.js BoxGeometry face order: +X, -X, +Y (roof), -Y, +Z, -Z
  const faceScales: Array<[number, number]> = [
    [depth / tileSize, height / tileSize], // +X
    [depth / tileSize, height / tileSize], // -X
    [width / tileSize, depth / tileSize],  // +Y
    [width / tileSize, depth / tileSize],  // -Y
    [width / tileSize, height / tileSize], // +Z
    [width / tileSize, height / tileSize], // -Z
  ];

  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceScales[f];
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function buildSkyAndEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer | null
): { skyMesh: THREE.Mesh; skyMat: THREE.ShaderMaterial; fog: THREE.FogExp2 } {
  const skyGeo = new THREE.SphereGeometry(760, 32, 20);
  const skyMat = createSkyMaterial();
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SkyDome';
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  if (renderer && typeof renderer.compile === 'function') {
    // Generate PMREM Environment Map directly from the Golden Hour sky shader
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMat.clone()));
    const envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }

  // Warm twilight coastal fog scaled for GTA 6 Vice Beach view distances
  const fog = new THREE.FogExp2(0x3a2042, 0.0017);
  scene.fog = fog;
  return { skyMesh, skyMat, fog };
}

interface SunShadowRig {
  setEra(era: TimeEra): void;
  setVrMode(enabled: boolean, playerPos?: THREE.Vector3): void;
  applyAtmosphere(atmo: AtmosphereLightingOutput, clubActive: boolean): void;
  update(playerPos: THREE.Vector3): void;
  updateBackroomsLights(playerPos: THREE.Vector3, ceilY: number): void;
  updateClubLights(hint: ClubDynamicLightHint): void;
}

const SHADOW_MAP_RES = 2048;
const VR_SHADOW_HALF_EXTENT = 64;
const DESKTOP_SHADOW_HALF_EXTENT = 190;

function buildFixedLights(scene: THREE.Scene): SunShadowRig {
  // Fixed light count: never add/remove or toggle .visible at runtime
  const hemi = new THREE.HemisphereLight(0xffa987, 0x261f47, 0.88);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffb16e, 1.9);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(225);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_RES, SHADOW_MAP_RES);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 560;
  sun.shadow.camera.left = -185;
  sun.shadow.camera.right = 195;
  sun.shadow.camera.top = 185;
  sun.shadow.camera.bottom = -185;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.08;
  scene.add(sun);
  scene.add(sun.target);

  const rim = new THREE.DirectionalLight(0x6b7de0, 0.48);
  rim.position.set(-140, 65, 110);
  scene.add(rim);

  // 4 fixed atmospheric accent lights along Ocean Drive & central intersection
  const accentConfigs: Array<{ pos: [number, number, number]; color: number; intensity: number }> = [
    { pos: [117, 11.0, -58], color: 0xff5fa2, intensity: 68 },
    { pos: [117, 11.0, 58], color: 0x3cf0ff, intensity: 68 },
    { pos: [0, 12.0, 0], color: 0xffb35c, intensity: 58 },
    { pos: [134, 9.5, 0], color: 0xffa652, intensity: 62 },
  ];

  const accentLights: Array<{
    light: THREE.PointLight;
    baseIntensity: number;
    baseColor: number;
    basePos: [number, number, number];
  }> = [];
  for (const cfg of accentConfigs) {
    const pt = new THREE.PointLight(cfg.color, cfg.intensity, 88, 2);
    pt.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    scene.add(pt);
    accentLights.push({
      light: pt,
      baseIntensity: cfg.intensity,
      baseColor: cfg.color,
      basePos: cfg.pos,
    });
  }

  // Orthonormal light-space basis for shimmer-free texel-snapped VR shadow tracking
  const worldUp = new THREE.Vector3(0, 1, 0);
  const currentSunDir = SUN_DIRECTION.clone();
  const lightRight = new THREE.Vector3().crossVectors(worldUp, currentSunDir).normalize();
  const lightUp = new THREE.Vector3().crossVectors(currentSunDir, lightRight).normalize();
  const focusScratch = new THREE.Vector3();
  const snappedTarget = new THREE.Vector3();

  let vrShadowActive = false;
  let lastSnapU = Number.NaN;
  let lastSnapV = Number.NaN;
  let lastSnapW = Number.NaN;

  const updateSunDirectionBasis = (dir: THREE.Vector3): void => {
    if (dir.dot(currentSunDir) > 0.99985) return;
    currentSunDir.copy(dir).normalize();
    if (Math.abs(currentSunDir.y) > 0.98) {
      lightRight.set(1, 0, 0);
    } else {
      lightRight.crossVectors(worldUp, currentSunDir).normalize();
    }
    lightUp.crossVectors(currentSunDir, lightRight).normalize();
    lastSnapU = Number.NaN;
  };

  const updateShadowFocus = (playerPos: THREE.Vector3, halfExtent: number, sunDist: number): void => {
    const texelSize = (halfExtent * 2) / SHADOW_MAP_RES;
    focusScratch.set(playerPos.x, 0, playerPos.z);

    const u = Math.round(focusScratch.dot(lightRight) / texelSize) * texelSize;
    const v = Math.round(focusScratch.dot(lightUp) / texelSize) * texelSize;
    const w = Math.round(focusScratch.dot(currentSunDir) * 0.5) * 2.0;

    if (u === lastSnapU && v === lastSnapV && w === lastSnapW) return;
    lastSnapU = u;
    lastSnapV = v;
    lastSnapW = w;

    snappedTarget
      .set(0, 0, 0)
      .addScaledVector(lightRight, u)
      .addScaledVector(lightUp, v)
      .addScaledVector(currentSunDir, w);

    sun.target.position.copy(snappedTarget);
    sun.target.updateMatrixWorld();
    sun.position.copy(snappedTarget).addScaledVector(currentSunDir, sunDist);
    sun.updateMatrixWorld();
  };

  return {
    setEra(era: TimeEra): void {
      if (era === 'backrooms') {
        // Stable, calm Backrooms lighting: directional wall contrast + smooth overhead fill (zero shader recompile!)
        hemi.color.setHex(0xf2e6a2);
        hemi.groundColor.setHex(0x28220e);
        hemi.intensity = 0.64;
        sun.color.setHex(0xfff0b8);
        sun.intensity = 0.62;
        rim.color.setHex(0xd4c474);
        rim.intensity = 0.28;
        for (let i = 0; i < accentLights.length; i++) {
          const entry = accentLights[i];
          entry.light.color.setHex(0xfff3c4);
          entry.light.distance = 34;
          entry.light.decay = 1.5;
          entry.light.intensity = i === 0 ? 14 : 0;
        }
      } else if (era === 'cretaceous') {
        hemi.color.setHex(0xffe3a8);
        hemi.groundColor.setHex(0x384222);
        hemi.intensity = 1.04;
        sun.color.setHex(0xffd28a);
        sun.intensity = 2.05;
        sun.castShadow = true;
        rim.color.setHex(0x78a674);
        rim.intensity = 0.44;
        for (let i = 0; i < accentLights.length; i++) {
          accentLights[i].light.intensity = 0;
        }
      } else if (era === 'orbit') {
        // Crisp orbital sunlight + soft Earthshine blue bounce + calm station interior fill
        hemi.color.setHex(0xd8e8ff);
        hemi.groundColor.setHex(0x1b3c6e);
        hemi.intensity = 0.72;
        sun.color.setHex(0xfffaf0);
        sun.intensity = 2.15;
        sun.castShadow = false;
        rim.color.setHex(0x52a6ff);
        rim.intensity = 0.55;
        for (let i = 0; i < accentLights.length; i++) {
          const entry = accentLights[i];
          entry.light.color.setHex(0xeaf4ff);
          entry.light.distance = 36;
          entry.light.decay = 1.4;
          entry.light.position.set(i === 0 ? 0 : i === 1 ? 14 : -14, 3.8, 0);
          entry.light.intensity = i <= 2 ? 18 : 0;
        }
      } else {
        updateSunDirectionBasis(SUN_DIRECTION);
        hemi.color.setHex(0xffa987);
        hemi.groundColor.setHex(0x261f47);
        hemi.intensity = 0.88;
        sun.color.setHex(0xffb16e);
        sun.intensity = 1.9;
        sun.castShadow = true;
        rim.color.setHex(0x6b7de0);
        rim.intensity = 0.48;
        for (let i = 0; i < accentLights.length; i++) {
          const entry = accentLights[i];
          entry.light.color.setHex(entry.baseColor);
          entry.light.distance = 88;
          entry.light.decay = 2;
          entry.light.position.set(entry.basePos[0], entry.basePos[1], entry.basePos[2]);
          entry.light.intensity = entry.baseIntensity;
        }
      }
    },
    applyAtmosphere(atmo: AtmosphereLightingOutput, clubActive: boolean): void {
      updateSunDirectionBasis(atmo.sunDir);
      hemi.color.copy(atmo.hemiSkyColor);
      hemi.groundColor.copy(atmo.hemiGroundColor);
      hemi.intensity = atmo.hemiIntensity;
      sun.color.copy(atmo.sunColor);
      sun.intensity = atmo.sunIntensity;
      rim.color.copy(atmo.rimColor);
      rim.intensity = atmo.rimIntensity;

      const startIdx = clubActive ? 2 : 0;
      for (let i = startIdx; i < accentLights.length; i++) {
        const entry = accentLights[i];
        entry.light.intensity = entry.baseIntensity * atmo.accentScale;
      }
    },
    updateBackroomsLights(playerPos: THREE.Vector3, ceilY: number): void {
      // Smooth continuous overhead fill light (no discrete 5m grid snapping -> 100% steady lighting!)
      if (accentLights.length > 0) {
        accentLights[0].light.position.set(playerPos.x, ceilY - 0.55, playerPos.z);
      }
    },
    updateClubLights(hint: ClubDynamicLightHint): void {
      if (accentLights.length < 2) return;
      if (hint.active) {
        accentLights[0].light.color.setHex(hint.colorA);
        accentLights[0].light.position.set(hint.posA[0], hint.posA[1], hint.posA[2]);
        accentLights[0].light.distance = 36;
        accentLights[0].light.intensity = hint.intensityA;

        accentLights[1].light.color.setHex(hint.colorB);
        accentLights[1].light.position.set(hint.posB[0], hint.posB[1], hint.posB[2]);
        accentLights[1].light.distance = 36;
        accentLights[1].light.intensity = hint.intensityB;
      } else {
        for (let i = 0; i < 2; i++) {
          const entry = accentLights[i];
          entry.light.color.setHex(entry.baseColor);
          entry.light.distance = 88;
          entry.light.position.set(entry.basePos[0], entry.basePos[1], entry.basePos[2]);
          entry.light.intensity = entry.baseIntensity;
        }
      }
    },
    setVrMode(enabled: boolean, playerPos?: THREE.Vector3): void {
      if (vrShadowActive === enabled) return;
      vrShadowActive = enabled;
      lastSnapU = Number.NaN;
      lastSnapV = Number.NaN;
      lastSnapW = Number.NaN;

      if (enabled) {
        sun.shadow.camera.left = -VR_SHADOW_HALF_EXTENT;
        sun.shadow.camera.right = VR_SHADOW_HALF_EXTENT;
        sun.shadow.camera.top = VR_SHADOW_HALF_EXTENT;
        sun.shadow.camera.bottom = -VR_SHADOW_HALF_EXTENT;
        sun.shadow.camera.near = 20;
        sun.shadow.camera.far = 340;
        sun.shadow.bias = -0.00045;
        sun.shadow.camera.updateProjectionMatrix();
        if (playerPos) {
          updateShadowFocus(playerPos, VR_SHADOW_HALF_EXTENT, 180);
        }
      } else {
        sun.shadow.camera.left = -DESKTOP_SHADOW_HALF_EXTENT;
        sun.shadow.camera.right = DESKTOP_SHADOW_HALF_EXTENT;
        sun.shadow.camera.top = DESKTOP_SHADOW_HALF_EXTENT;
        sun.shadow.camera.bottom = -DESKTOP_SHADOW_HALF_EXTENT;
        sun.shadow.camera.near = 20;
        sun.shadow.camera.far = 560;
        sun.shadow.bias = -0.0006;
        sun.shadow.camera.updateProjectionMatrix();
        if (playerPos) {
          updateShadowFocus(playerPos, DESKTOP_SHADOW_HALF_EXTENT, 225);
        } else {
          sun.target.position.set(0, 0, 0);
          sun.target.updateMatrixWorld();
          sun.position.copy(SUN_DIRECTION).multiplyScalar(225);
          sun.updateMatrixWorld();
        }
      }
    },
    update(playerPos: THREE.Vector3): void {
      if (vrShadowActive) {
        updateShadowFocus(playerPos, VR_SHADOW_HALF_EXTENT, 180);
      } else {
        updateShadowFocus(playerPos, DESKTOP_SHADOW_HALF_EXTENT, 225);
      }
    },
  };
}

function buildRoadsAndCrosswalks(
  scene: THREE.Scene,
  worldMeshes: THREE.Object3D[],
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): void {
  const asphalt = getAsphaltTextures();
  const roadW = CITY_MAX_X - CITY_MIN_X;
  const roadD = CITY_MAX_Z - CITY_MIN_Z;

  const roadMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });

  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(roadW, roadD), roadMat);
  roadMesh.name = 'CityRoads:asphalt';
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(0, 0, 0);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);
  worldMeshes.push(roadMesh);

  // Seamless southern road extension for the Nightclub District (x ∈ [-10, 126], z ∈ [126, 242])
  const extW = CITY_MAX_X - SOUTH_EXT_MIN_X;
  const extD = SOUTH_EXT_MAX_Z - CITY_MAX_Z;
  const extMap = asphalt.map.clone();
  extMap.repeat.set((22 * extW) / roadW, (22 * extD) / roadD);
  extMap.needsUpdate = true;
  const extRoadMat = new THREE.MeshStandardMaterial({
    map: extMap,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });
  const extRoadMesh = new THREE.Mesh(new THREE.PlaneGeometry(extW, extD), extRoadMat);
  extRoadMesh.name = 'CityRoads:asphalt-south-ext';
  extRoadMesh.rotation.x = -Math.PI * 0.5;
  extRoadMesh.position.set(
    (SOUTH_EXT_MIN_X + CITY_MAX_X) * 0.5,
    0,
    (CITY_MAX_Z + SOUTH_EXT_MAX_Z) * 0.5
  );
  extRoadMesh.receiveShadow = true;
  scene.add(extRoadMesh);
  worldMeshes.push(extRoadMesh);

  // Clean concrete west perimeter curb/wall along x = -10 for the southern extension (z ∈ [126, 242])
  const westGuardMat = new THREE.MeshStandardMaterial({ color: 0x5c5866, roughness: 0.85 });
  const westGuard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.95, extD), westGuardMat);
  westGuard.name = 'CityRoads:south-ext-west-curb';
  westGuard.position.set(SOUTH_EXT_MIN_X - 0.3, 0.475, (CITY_MAX_Z + SOUTH_EXT_MAX_Z) * 0.5);
  westGuard.castShadow = true;
  westGuard.receiveShadow = true;
  scene.add(westGuard);
  worldMeshes.push(westGuard);
  const westGuardBox: AABB = {
    minX: SOUTH_EXT_MIN_X - 0.65,
    maxX: SOUTH_EXT_MIN_X + 0.05,
    minY: 0,
    maxY: 2.2,
    minZ: CITY_MAX_Z,
    maxZ: SOUTH_EXT_MAX_Z,
    tag: 'south-ext-west-curb',
  };
  colliders.push(westGuardBox);
  solidVehicleColliders.push(westGuardBox);

  // Road markings (dashed yellow centerlines + white crosswalks)
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xe6b64c,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xe2dde6,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const dashMatrices: THREE.Matrix4[] = [];
  const stripeMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // Dashes along N-S and E-W roads derived directly from ROAD_WIDTH & BLOCK_SIZE
  const halfRoad = ROAD_WIDTH * 0.5;
  const segStart = halfRoad + 1.5;
  const segEnd = halfRoad + BLOCK_SIZE - 1.5;
  const extSegStart = CITY_MAX_Z + 1.5;
  const extSegEnd = SOUTH_EXT_MAX_Z - ROAD_WIDTH - 1.5;
  const segmentRanges: Array<[number, number]> = [
    [-segEnd, -segStart],
    [segStart, segEnd],
  ];
  for (const rx of ROAD_CENTERS_X) {
    const zRanges: Array<[number, number]> =
      rx >= 0 ? [...segmentRanges, [extSegStart, extSegEnd]] : segmentRanges;
    for (const [z0, z1] of zRanges) {
      for (let z = z0 + 1.5; z <= z1 - 1.5; z += 5.0) {
        dummy.position.set(rx, 0.012, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.22, 1, 2.6);
        dummy.updateMatrix();
        dashMatrices.push(dummy.matrix.clone());
      }
    }
  }

  for (const rz of ROAD_CENTERS_Z) {
    const xRanges: Array<[number, number]> = rz > CITY_MAX_Z ? [[segStart, segEnd]] : segmentRanges;
    for (const [x0, x1] of xRanges) {
      for (let x = x0 + 1.5; x <= x1 - 1.5; x += 5.0) {
        dummy.position.set(x, 0.012, rz);
        dummy.rotation.set(0, Math.PI * 0.5, 0);
        dummy.scale.set(0.22, 1, 2.6);
        dummy.updateMatrix();
        dashMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // Crosswalks (Zebrastreifen) at all intersections (including new Nightclub District intersections)
  const stripeLimit = halfRoad - 2.0;
  for (const ix of ROAD_CENTERS_X) {
    for (const iz of ROAD_CENTERS_Z) {
      if (iz > CITY_MAX_Z && ix < 0) continue;
      const localMaxZ = ix >= 0 ? SOUTH_EXT_MAX_Z : CITY_MAX_Z;
      const localMinX = iz > CITY_MAX_Z ? SOUTH_EXT_MIN_X : CITY_MIN_X;
      for (const s of [-1, 1]) {
        const cz = iz + s * (halfRoad + 1.6);
        if (cz > CITY_MIN_Z + 1 && cz < localMaxZ - 1) {
          for (let off = -stripeLimit; off <= stripeLimit; off += 1.5) {
            dummy.position.set(ix + off, 0.014, cz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(0.62, 1, 2.6);
            dummy.updateMatrix();
            stripeMatrices.push(dummy.matrix.clone());
          }
        }
        const cx = ix + s * (halfRoad + 1.6);
        if (cx > localMinX + 1 && cx < CITY_MAX_X - 1) {
          for (let off = -stripeLimit; off <= stripeLimit; off += 1.5) {
            dummy.position.set(cx, 0.014, iz + off);
            dummy.rotation.set(0, Math.PI * 0.5, 0);
            dummy.scale.set(0.62, 1, 2.6);
            dummy.updateMatrix();
            stripeMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }
  }

  const unitPlane = new THREE.PlaneGeometry(1, 1);
  unitPlane.rotateX(-Math.PI * 0.5);

  const dashes = new THREE.InstancedMesh(unitPlane, yellowMat, dashMatrices.length);
  dashes.name = 'CityRoads:yellow-dashes';
  dashMatrices.forEach((m, i) => dashes.setMatrixAt(i, m));
  dashes.instanceMatrix.needsUpdate = true;
  scene.add(dashes);

  const stripes = new THREE.InstancedMesh(unitPlane, whiteMat, stripeMatrices.length);
  stripes.name = 'CityRoads:crosswalks';
  stripeMatrices.forEach((m, i) => stripes.setMatrixAt(i, m));
  stripes.instanceMatrix.needsUpdate = true;
  scene.add(stripes);
}

interface BuildingSpec {
  localX: number;
  localZ: number;
  w: number;
  d: number;
  h: number;
  baseHex: string;
  trimHex: string;
  neonHex: number;
  signTitle?: string;
  signSub?: string;
  signFace?: 'east' | 'south' | 'north' | 'west';
}

function buildCityBlocks(
  scene: THREE.Scene,
  blocks: readonly BlockConfig[],
  colliders: AABB[],
  solidVehicleColliders: AABB[],
  worldMeshes: THREE.Object3D[],
  neonSignMaterials: THREE.MeshStandardMaterial[]
): void {
  const sidewalkTex = getSidewalkTextures();
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex.map,
    roughnessMap: sidewalkTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xa79c92,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x453b4a,
    roughness: 0.88,
    metalness: 0.05,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  // 4 curated GTA 6-scale Art Deco block layouts (86m x 86m inner pad, ~36-44m buildings + ~5m alleys)
  const blockLayouts: BuildingSpec[][] = [
    // Block (0,0) Sunset Plaza (NW)
    [
      // NW corner of Block (0, 0) is reserved for the procedural 4-level Sunset Parkhaus '86 (54 m x 44.5 m)
      {
        localX: 27.0, localZ: -21.0, w: 28.0, d: 40.0, h: 21.0,
        baseHex: '#a3dfd5', trimHex: '#e8faf7', neonHex: 0x2cf6ff,
      },
      // SW corner of Block (0, 0) is reserved for the procedural Pay 'n' Spray Autoshop Garage
      {
        localX: 22.0, localZ: 22.0, w: 38.5, d: 38.5, h: 24.5,
        baseHex: '#d9b4e8', trimHex: '#f7ecfc', neonHex: 0xff4fb8,
        signTitle: 'NEON BAY', signSub: 'COCKTAIL BAR', signFace: 'east',
      },
    ],
    // Block (1,0) Hotel Palmera (NE, facing Ocean Drive)
    [
      {
        localX: -22.0, localZ: -22.0, w: 38.5, d: 38.5, h: 22.5,
        baseHex: '#9ed9e8', trimHex: '#e6f8fc', neonHex: 0x2cf6ff,
      },
      // NE corner of Block (1, 0) is reserved for the procedural "The Georgian Hotel" Hero Landmark
      // SW corner of Block (1, 0) is reserved for the walkable "Sunset Video" 80s VHS Store on Sunset Blvd
      // SE corner of Block (1, 0) is reserved for the procedural Hedera Art Deco Hero Hotel
    ],
    // Block (0,1) Coral Suites (SW)
    [
      {
        localX: -21.5, localZ: -21.8, w: 40.0, d: 38.5, h: 23.0,
        baseHex: '#f2c1b0', trimHex: '#fff0eb', neonHex: 0xff7b54,
        signTitle: 'CORAL SUITES', signSub: 'BOUTIQUE HOTEL', signFace: 'north',
      },
      // NE corner of Block (0, 1) is reserved for the procedural PCPD Police Station Hero Building
      {
        localX: -22.0, localZ: 22.2, w: 38.5, d: 38.0, h: 18.0,
        baseHex: '#e6c5eb', trimHex: '#faf0fc', neonHex: 0xff47a3,
      },
      // SE corner of Block (0, 1) is reserved for the procedural Pixel Palace '86 Neon Arcade Hall
    ],
    // Block (1,1) Ocean Club (SE, facing Ocean Drive)
    [
      {
        localX: -22.0, localZ: -21.8, w: 38.5, d: 39.0, h: 21.5,
        baseHex: '#a9d8eb', trimHex: '#ebf8fd', neonHex: 0x3cf0ff,
      },
      // NE corner of Block (1, 1) is reserved for the procedural Ocean Drive Storefront Block
      // (Bazooka Corner Imbiss, Smoke on the Water Dispensary, 24/7 Supermarket)
      {
        localX: -21.8, localZ: 22.2, w: 39.0, d: 38.0, h: 24.0,
        baseHex: '#f4b8c8', trimHex: '#fff0f4', neonHex: 0xff3e9d,
      },
      // SE corner of Block (1, 1) is reserved for the burned-out Ruined Hotel behind Skid Row
    ],
  ];

  const neonMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getNeonMat = (hex: number): THREE.MeshStandardMaterial => {
    let mat = neonMatCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 1.65, // Thin neon tubes > 1.0 for crisp bloom
        roughness: 0.25,
      });
      neonMatCache.set(hex, mat);
    }
    return mat;
  };

  blocks.forEach((block, blockIdx) => {
    // Sidewalk slab (y = 0 .. SIDEWALK_HEIGHT)
    const swMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_SIZE, SIDEWALK_HEIGHT, BLOCK_SIZE),
      [curbMat, curbMat, sidewalkMat, curbMat, curbMat, curbMat]
    );
    swMesh.name = `Sidewalk:${block.name}`;
    swMesh.position.set(block.centerX, SIDEWALK_HEIGHT * 0.5, block.centerZ);
    swMesh.receiveShadow = true;
    scene.add(swMesh);
    worldMeshes.push(swMesh);

    // If a block is marked reserved in config, keep it empty for future interiors/districts
    if (block.reserved) return;

    const specs = blockLayouts[blockIdx % blockLayouts.length];
    specs.forEach((b, bIdx) => {
      const wx = block.centerX + b.localX;
      const wz = block.centerZ + b.localZ;

      // Ensure building stays neatly inside sidewalk margin
      const halfInner = BLOCK_SIZE * 0.5 - SIDEWALK_WIDTH + 0.4;
      const clampedW = Math.min(b.w, halfInner * 2);
      const clampedD = Math.min(b.d, halfInner * 2);

      const facade = getFacadeTextures(blockIdx * 10 + bIdx, b.baseHex, b.trimHex);
      const wallMat = new THREE.MeshStandardMaterial({
        map: facade.map,
        emissive: 0xffffff,
        emissiveMap: facade.emissiveMap,
        emissiveIntensity: 0.34, // Strictly <= 0.35 for large surfaces
        roughness: 0.72,
        metalness: 0.04,
      });

      const bodyGeo = createBuildingBoxGeometry(clampedW, b.h, clampedD);
      const bodyMesh = new THREE.Mesh(bodyGeo, [
        wallMat,
        wallMat,
        roofMat,
        roofMat,
        wallMat,
        wallMat,
      ]);
      bodyMesh.position.set(wx, SIDEWALK_HEIGHT + b.h * 0.5, wz);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      scene.add(bodyMesh);
      worldMeshes.push(bodyMesh);

      // Stepped Art Deco parapet / ziggurat roof crown
      const trimMat = new THREE.MeshStandardMaterial({
        color: b.trimHex,
        roughness: 0.68,
      });
      const step1H = 1.1;
      const step1 = new THREE.Mesh(
        new THREE.BoxGeometry(clampedW * 0.86, step1H, clampedD * 0.86),
        [trimMat, trimMat, roofMat, roofMat, trimMat, trimMat]
      );
      step1.position.set(wx, SIDEWALK_HEIGHT + b.h + step1H * 0.5, wz);
      step1.castShadow = true;
      step1.receiveShadow = true;
      scene.add(step1);

      const step2H = 0.9;
      const step2 = new THREE.Mesh(
        new THREE.BoxGeometry(clampedW * 0.56, step2H, clampedD * 0.56),
        [trimMat, trimMat, roofMat, roofMat, trimMat, trimMat]
      );
      step2.position.set(wx, SIDEWALK_HEIGHT + b.h + step1H + step2H * 0.5, wz);
      step2.castShadow = true;
      scene.add(step2);

      // Thin horizontal neon roof-edge trim tubes
      const neonMat = getNeonMat(b.neonHex);
      const tubeY = SIDEWALK_HEIGHT + b.h - 0.15;
      const tubeThick = 0.11;

      const tubeN = new THREE.Mesh(new THREE.BoxGeometry(clampedW + 0.14, tubeThick, tubeThick), neonMat);
      tubeN.position.set(wx, tubeY, wz - clampedD * 0.5 - 0.04);
      const tubeS = tubeN.clone();
      tubeS.position.z = wz + clampedD * 0.5 + 0.04;

      const tubeE = new THREE.Mesh(new THREE.BoxGeometry(tubeThick, tubeThick, clampedD + 0.14), neonMat);
      tubeE.position.set(wx + clampedW * 0.5 + 0.04, tubeY, wz);
      const tubeW = tubeE.clone();
      tubeW.position.x = wx - clampedW * 0.5 - 0.04;

      scene.add(tubeN, tubeS, tubeE, tubeW);

      // Optional glowing 80s Hotel / Club Neon Sign
      if (b.signTitle && b.signSub && b.signFace) {
        const primaryHex = '#' + b.neonHex.toString(16).padStart(6, '0');
        const accentHex = b.neonHex === 0xff3e9d ? '#2cf6ff' : '#ff3e9d';
        const signTex = getNeonSignTexture(b.signTitle, b.signSub, primaryHex, accentHex);
        const signMat = new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: 0xffffff,
          emissiveMap: signTex,
          emissiveIntensity: 1.45, // Thin neon sign > 1.0 for bloom
          roughness: 0.3,
        });
        neonSignMaterials.push(signMat);

        const signW = 12.0;
        const signH = 3.6;
        const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.26), signMat);
        const signY = SIDEWALK_HEIGHT + Math.min(b.h - 3.2, 10.5);

        if (b.signFace === 'east') {
          signMesh.position.set(wx + clampedW * 0.5 + 0.14, signY, wz);
          signMesh.rotation.y = Math.PI * 0.5;
        } else if (b.signFace === 'west') {
          signMesh.position.set(wx - clampedW * 0.5 - 0.14, signY, wz);
          signMesh.rotation.y = -Math.PI * 0.5;
        } else if (b.signFace === 'south') {
          signMesh.position.set(wx, signY, wz + clampedD * 0.5 + 0.14);
        } else {
          signMesh.position.set(wx, signY, wz - clampedD * 0.5 - 0.14);
          signMesh.rotation.y = Math.PI;
        }
        scene.add(signMesh);
      }

      // Closed AABB collider for both player and vehicles
      const box: AABB = {
        minX: wx - clampedW * 0.5,
        maxX: wx + clampedW * 0.5,
        minY: SIDEWALK_HEIGHT,
        maxY: SIDEWALK_HEIGHT + b.h + 2.0,
        minZ: wz - clampedD * 0.5,
        maxZ: wz + clampedD * 0.5,
        tag: `building-${block.name}`,
      };
      colliders.push(box);
      solidVehicleColliders.push(box);
    });
  });
}

function buildBoardwalkAndProps(
  scene: THREE.Scene,
  colliders: AABB[],
  solidVehicleColliders: AABB[],
  worldMeshes: THREE.Object3D[],
  interactables: WorldInteractable[]
): void {
  const bwTex = getBoardwalkTextures();
  const bwMat = new THREE.MeshStandardMaterial({
    map: bwTex.map,
    roughnessMap: bwTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xdccbb8,
    roughness: 0.78,
  });

  const bwWidth = BOARDWALK_MAX_X - BOARDWALK_MIN_X;
  const bwLen = SOUTH_EXT_MAX_Z - CITY_MIN_Z;
  const bwCenterX = (BOARDWALK_MIN_X + BOARDWALK_MAX_X) * 0.5;
  const bwCenterZ = (CITY_MIN_Z + SOUTH_EXT_MAX_Z) * 0.5;

  // Match boardwalk tile repeat proportionally to extended length (no texture stretching)
  const bwLenRatio = bwLen / (CITY_MAX_Z - CITY_MIN_Z);
  bwTex.map.repeat.set(bwTex.map.repeat.x, 38 * bwLenRatio);
  bwTex.roughnessMap.repeat.set(bwTex.roughnessMap.repeat.x, 38 * bwLenRatio);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(bwWidth, BOARDWALK_HEIGHT + 0.4, bwLen),
    [wallMat, wallMat, bwMat, wallMat, wallMat, wallMat]
  );
  deck.position.set(bwCenterX, BOARDWALK_HEIGHT - (BOARDWALK_HEIGHT + 0.4) * 0.5, bwCenterZ);
  deck.receiveShadow = true;
  scene.add(deck);
  worldMeshes.push(deck);

  // Seawall along east edge of boardwalk with wide openings to Palm Beach (solid for both players & vehicles)
  const wallHeight = 0.68;
  const wallThick = 0.52;
  const sortedOpenings = [...SEAWALL_OPENINGS_Z].sort((a, b) => a - b);
  let cursorZ = CITY_MIN_Z;

  const addSeawallSegment = (z0: number, z1: number): void => {
    const segLen = z1 - z0;
    if (segLen <= 0.2) return;
    const cz = (z0 + z1) * 0.5;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, segLen), wallMat);
    wall.position.set(BOARDWALK_MAX_X - wallThick * 0.5, BOARDWALK_HEIGHT + wallHeight * 0.5, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    worldMeshes.push(wall);

    const seawallBox: AABB = {
      minX: BOARDWALK_MAX_X - wallThick,
      maxX: BOARDWALK_MAX_X + 0.05,
      minY: BOARDWALK_HEIGHT,
      maxY: BOARDWALK_HEIGHT + wallHeight,
      minZ: z0,
      maxZ: z1,
      tag: 'seawall',
    };
    colliders.push(seawallBox);
    solidVehicleColliders.push(seawallBox);
  };

  for (const openZ of sortedOpenings) {
    addSeawallSegment(cursorZ, openZ - SEAWALL_OPENING_HALF_WIDTH);
    cursorZ = openZ + SEAWALL_OPENING_HALF_WIDTH;
  }
  addSeawallSegment(cursorZ, SOUTH_EXT_MAX_Z);

  // Instanced Palm Trees along the extended 368m boardwalk
  const palmPositions: Array<{ x: number; z: number; yaw: number; scale: number }> = [];
  const rand = createSeededRandom(198608);
  for (let z = CITY_MIN_Z + 6; z <= SOUTH_EXT_MAX_Z - 6; z += 11.5) {
    const nearOpening = SEAWALL_OPENINGS_Z.some((oz) => Math.abs(z - oz) < SEAWALL_OPENING_HALF_WIDTH + 1.0);
    if (nearOpening) continue;
    // Keep clear of the Sunwave Surf Rental container & patio on the boardwalk
    if (z >= SURF_RENTAL_CLEAR_MIN_Z && z <= SURF_RENTAL_CLEAR_MAX_Z) continue;
    palmPositions.push({
      x: BOARDWALK_MAX_X - 2.8 + (rand() - 0.5) * 1.0,
      z: z + (rand() - 0.5) * 1.1,
      yaw: rand() * Math.PI * 2,
      scale: 1.0 + rand() * 0.36,
    });
  }

  buildInstancedPalms(scene, palmPositions, colliders, solidVehicleColliders);
  buildInstancedLampsAndBenches(scene, colliders, solidVehicleColliders, interactables);
}

function buildInstancedPalms(
  scene: THREE.Scene,
  positions: Array<{ x: number; z: number; yaw: number; scale: number }>,
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): void {
  const segments = 6;
  const frondsPerPalm = 7;

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.23, 1.35, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b5b43, roughness: 0.92 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length * segments);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  // Tapered frond geometry
  const frondGeo = new THREE.ConeGeometry(0.36, 3.3, 4);
  frondGeo.rotateX(Math.PI * 0.5);
  frondGeo.scale(1, 0.22, 1);
  frondGeo.translate(0, 0, 1.55);

  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x3a6e41,
    roughness: 0.82,
    metalness: 0.02,
  });
  const frondMesh = new THREE.InstancedMesh(frondGeo, frondMat, positions.length * frondsPerPalm);
  frondMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  let tIdx = 0;
  let fIdx = 0;

  for (const p of positions) {
    const leanX = Math.cos(p.yaw) * 0.24;
    const leanZ = Math.sin(p.yaw) * 0.24;
    let cx = p.x;
    let cy = BOARDWALK_HEIGHT;
    let cz = p.z;

    for (let s = 0; s < segments; s++) {
      const segH = 1.22 * p.scale;
      const t = s / segments;
      const taper = (1 - t * 0.38) * p.scale;
      dummy.position.set(cx, cy + segH * 0.5, cz);
      dummy.rotation.set(leanZ * (0.6 + t), 0, -leanX * (0.6 + t));
      dummy.scale.set(taper, p.scale, taper);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(tIdx++, dummy.matrix);

      cx += leanX * (0.5 + t) * 0.75 * p.scale;
      cy += segH * 0.94;
      cz += leanZ * (0.5 + t) * 0.75 * p.scale;
    }

    // Palm crown fronds (varied 4-tier crown stagger avoids coplanar neighbor fronds)
    for (let f = 0; f < frondsPerPalm; f++) {
      const angle = p.yaw + (f / frondsPerPalm) * Math.PI * 2;
      dummy.position.set(cx, cy + 0.08 + (f % 4) * 0.05, cz);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0.26 + (f % 4) * 0.11, angle, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      frondMesh.setMatrixAt(fIdx++, dummy.matrix);
    }

    const palmBox: AABB = {
      minX: p.x - 0.28,
      maxX: p.x + 0.28,
      minY: BOARDWALK_HEIGHT,
      maxY: BOARDWALK_HEIGHT + 3.0,
      minZ: p.z - 0.28,
      maxZ: p.z + 0.28,
      tag: 'palm-trunk',
    };
    colliders.push(palmBox);
    solidVehicleColliders.push(palmBox);
  }

  trunkMesh.instanceMatrix.needsUpdate = true;
  frondMesh.instanceMatrix.needsUpdate = true;
  scene.add(trunkMesh, frondMesh);
}

function buildInstancedLampsAndBenches(
  scene: THREE.Scene,
  colliders: AABB[],
  solidVehicleColliders: AABB[],
  interactables: WorldInteractable[]
): void {
  const lampZs: number[] = [];
  for (let z = CITY_MIN_Z + 10; z <= SOUTH_EXT_MAX_Z - 10; z += 18) {
    lampZs.push(z);
  }
  const benchZs: number[] = [];
  for (let z = CITY_MIN_Z + 18; z <= SOUTH_EXT_MAX_Z - 18; z += 28) {
    benchZs.push(z);
  }

  const poleGeo = new THREE.CylinderGeometry(0.07, 0.11, 4.4, 8);
  const globeGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x222030,
    roughness: 0.45,
    metalness: 0.7,
  });
  // Thin glowing streetlamp globe > 1.0 for subtle warm bloom halo
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: 0xffb357,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampZs.length);
  const globes = new THREE.InstancedMesh(globeGeo, globeMat, lampZs.length);
  poles.castShadow = true;

  const dummy = new THREE.Object3D();
  lampZs.forEach((z, i) => {
    const x = BOARDWALK_MIN_X + 1.25;
    dummy.position.set(x, BOARDWALK_HEIGHT + 2.2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, BOARDWALK_HEIGHT + 4.5, z);
    dummy.updateMatrix();
    globes.setMatrixAt(i, dummy.matrix);

    const lampBox: AABB = {
      minX: x - 0.18,
      maxX: x + 0.18,
      minY: BOARDWALK_HEIGHT,
      maxY: BOARDWALK_HEIGHT + 4.2,
      minZ: z - 0.18,
      maxZ: z + 0.18,
      tag: 'street-lamp',
    };
    colliders.push(lampBox);
    solidVehicleColliders.push(lampBox);
  });

  poles.instanceMatrix.needsUpdate = true;
  globes.instanceMatrix.needsUpdate = true;
  scene.add(poles, globes);

  // Detailed instanced Miami promenade benches (grounded cast-iron frames + slatted seat & backrest)
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    roughness: 0.42,
    metalness: 0.75,
  });
  const slatMat = new THREE.MeshStandardMaterial({
    color: 0x4dbeb5,
    roughness: 0.58,
    metalness: 0.06,
  });

  const nBenches = benchZs.length;
  const footGeo = new THREE.BoxGeometry(0.14, 0.04, 0.09);
  const legGeo = new THREE.BoxGeometry(0.055, 0.41, 0.055);
  const braceGeo = new THREE.BoxGeometry(0.46, 0.04, 0.04);
  const cradleGeo = new THREE.BoxGeometry(0.54, 0.045, 0.055);
  const stanchionGeo = new THREE.BoxGeometry(0.045, 0.54, 0.05);
  const armPostGeo = new THREE.BoxGeometry(0.045, 0.2, 0.045);
  const armRailGeo = new THREE.BoxGeometry(0.56, 0.045, 0.065);
  const seatSlatGeo = new THREE.BoxGeometry(0.1, 0.036, 2.02);
  const backSlatGeo = new THREE.BoxGeometry(0.036, 0.11, 2.02);

  // Per bench: 3 frames (outer left/right + center), 6 feet, 6 legs, 3 braces, 3 cradles, 3 stanchions, 2 armrests, 4 seat slats, 3 back slats
  const feet = new THREE.InstancedMesh(footGeo, ironMat, nBenches * 6);
  const legs = new THREE.InstancedMesh(legGeo, ironMat, nBenches * 6);
  const braces = new THREE.InstancedMesh(braceGeo, ironMat, nBenches * 3);
  const cradles = new THREE.InstancedMesh(cradleGeo, ironMat, nBenches * 3);
  const stanchions = new THREE.InstancedMesh(stanchionGeo, ironMat, nBenches * 3);
  const armPosts = new THREE.InstancedMesh(armPostGeo, ironMat, nBenches * 2);
  const armRails = new THREE.InstancedMesh(armRailGeo, ironMat, nBenches * 2);
  const seatSlats = new THREE.InstancedMesh(seatSlatGeo, slatMat, nBenches * 4);
  const backSlats = new THREE.InstancedMesh(backSlatGeo, slatMat, nBenches * 3);

  for (const m of [legs, stanchions, armRails, seatSlats, backSlats]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }

  let footI = 0;
  let legI = 0;
  let braceI = 0;
  let cradleI = 0;
  let stanchionI = 0;
  let armPostI = 0;
  let armRailI = 0;
  let seatSlatI = 0;
  let backSlatI = 0;

  const y0 = BOARDWALK_HEIGHT;
  const backTilt = 0.2;
  const sinT = Math.sin(backTilt);
  const cosT = Math.cos(backTilt);
  const frameZOffsets = [-0.86, 0, 0.86];
  const seatXOffsets = [-0.18, -0.06, 0.06, 0.19];
  const backSOffsets = [0.16, 0.31, 0.46];

  const placeInstance = (
    mesh: THREE.InstancedMesh,
    index: number,
    px: number,
    py: number,
    pz: number,
    rotZ = 0
  ): void => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, 0, rotZ);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };

  benchZs.forEach((z, benchIdx) => {
    const x = BOARDWALK_MIN_X + 2.8;

    for (const fz of frameZOffsets) {
      const wz = z + fz;
      // Grounded bolted feet flush on BOARDWALK_HEIGHT
      placeInstance(feet, footI++, x + 0.24, y0 + 0.02, wz);
      placeInstance(feet, footI++, x - 0.24, y0 + 0.02, wz);
      // Front & rear legs rising from feet to seat cradle
      placeInstance(legs, legI++, x + 0.23, y0 + 0.245, wz);
      placeInstance(legs, legI++, x - 0.23, y0 + 0.245, wz);
      // Lower cross-brace & under-seat cradle bar
      placeInstance(braces, braceI++, x, y0 + 0.16, wz);
      placeInstance(cradles, cradleI++, x, y0 + 0.42, wz);
      // Angled rear backrest stanchion
      placeInstance(stanchions, stanchionI++, x - 0.23 - 0.26 * sinT, y0 + 0.42 + 0.26 * cosT, wz, backTilt);

      // Outer end armrests
      if (fz !== 0) {
        placeInstance(armPosts, armPostI++, x + 0.23, y0 + 0.54, wz);
        placeInstance(armRails, armRailI++, x - 0.02, y0 + 0.64, wz);
      }
    }

    // 4 individual wooden seat slats
    seatXOffsets.forEach((sx, sIdx) => {
      const frontLipTilt = sIdx === seatXOffsets.length - 1 ? -0.18 : 0;
      placeInstance(seatSlats, seatSlatI++, x + sx, y0 + 0.455, z, frontLipTilt);
    });

    // 3 individual angled wooden backrest slats
    for (const s of backSOffsets) {
      placeInstance(
        backSlats,
        backSlatI++,
        x - 0.23 - s * sinT + 0.035,
        y0 + 0.42 + s * cosT,
        z,
        backTilt
      );
    }

    const benchBox: AABB = {
      minX: x - 0.36,
      maxX: x + 0.34,
      minY: BOARDWALK_HEIGHT,
      maxY: BOARDWALK_HEIGHT + 0.94,
      minZ: z - 1.04,
      maxZ: z + 1.04,
      tag: 'bench',
    };
    colliders.push(benchBox);
    solidVehicleColliders.push(benchBox);

    interactables.push({
      id: `promenade-bench-${benchIdx}`,
      label: '[F] Hinsetzen — Promenadenbank',
      position: new THREE.Vector3(x + 0.35, y0 + 0.65, z),
      radius: 2.1,
      seat: {
        seatPosition: new THREE.Vector3(x - 0.04, y0, z),
        facingYaw: Math.PI * 0.5, // Facing +X (East toward beach & ocean)
        lateralHalfWidth: 0.52,
        exitPosition: new THREE.Vector3(x + 0.92, y0, z),
      },
    });
  });

  const benchDetailGroup = new THREE.Group();
  benchDetailGroup.name = 'Boardwalk:bench-detail';
  scene.add(benchDetailGroup);
  for (const m of [feet, legs, braces, cradles, stanchions, armPosts, armRails, seatSlats, backSlats]) {
    m.instanceMatrix.needsUpdate = true;
    benchDetailGroup.add(m);
  }
  registerDetailLodGroup(
    benchDetailGroup,
    {
      minX: BOARDWALK_MIN_X,
      maxX: BOARDWALK_MIN_X + 4.0,
      minZ: CITY_MIN_Z + 16,
      maxZ: SOUTH_EXT_MAX_Z - 16,
    },
    1.0,
    scene
  );
}

function buildBeachAndOcean(
  scene: THREE.Scene,
  worldMeshes: THREE.Object3D[]
): { oceanMat: THREE.ShaderMaterial; oceanMesh: THREE.Mesh } {
  // Sloping sand beach + deeper seabed mesh driven directly by getBeachSandHeight(x, z)
  // Trimmed cleanly at z = HARBOR_MAX_Z - 2.5 (-128.5) right beneath the Southern Hook Breakwater!
  const sandMinX = BEACH_START_X - 0.5;
  const sandMaxX = PLAYER_BOUNDS.maxX + 40;
  const sandMinZ = HARBOR_MAX_Z - 2.5;
  const sandMaxZ = SOUTH_EXT_MAX_Z;
  const sandLenZ = sandMaxZ - sandMinZ;
  const segX = 68;
  const segZ = 84;

  const beachGeo = new THREE.PlaneGeometry(sandMaxX - sandMinX, sandLenZ, segX, segZ);
  beachGeo.rotateX(-Math.PI * 0.5);

  const pos = beachGeo.attributes.position;
  const centerX = (sandMinX + sandMaxX) * 0.5;
  const centerZ = (sandMinZ + sandMaxZ) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + centerX;
    const wz = pos.getZ(i) + centerZ;
    pos.setX(i, wx);
    pos.setZ(i, wz);
    pos.setY(i, getBeachSandHeight(wx, wz));
  }
  beachGeo.computeVertexNormals();

  const sandTex = getSandTextures();
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex.map,
    roughness: 0.92,
    metalness: 0.02,
  });

  const beachMesh = new THREE.Mesh(beachGeo, sandMat);
  beachMesh.receiveShadow = true;
  scene.add(beachMesh);
  worldMeshes.push(beachMesh);

  // Single unified animated evening ocean covering both Palm Beach and the 340m Northern Harbor basin
  const oceanMinX = HARBOR_QUAY_X - 4;
  const oceanWidth = OCEAN_MAX_X - oceanMinX;
  const oceanMinZ = -660;
  const oceanMaxZ = 780;
  const oceanLenZ = oceanMaxZ - oceanMinZ;
  const oceanGeo = new THREE.PlaneGeometry(oceanWidth, oceanLenZ, 84, 112);
  oceanGeo.rotateX(-Math.PI * 0.5);

  const oceanMat = createOceanMaterial();
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(oceanMinX + oceanWidth * 0.5, WATER_Y, (oceanMinZ + oceanMaxZ) * 0.5);
  scene.add(oceanMesh);

  return { oceanMat, oceanMesh };
}

export function buildWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer | null,
  config: CityBuildConfig = {}
): World {
  const blocks = config.blocks ?? DEFAULT_BLOCKS;
  const colliders: AABB[] = [];
  const solidVehicleColliders: AABB[] = [];
  const worldMeshes: THREE.Object3D[] = [];
  const interactables: WorldInteractable[] = [];
  const grabbables: GrabbableProp[] = [];
  const ragdollNpcs: RagdollNpc[] = [];
  const cameraZones: CameraZoneVolume[] = [];
  const zoneVolumes: WorldZoneVolume[] = [];
  const subsystems: UpdatableWorldSubsystem[] = [];
  const neonSignMaterials: THREE.MeshStandardMaterial[] = [];

  const { skyMesh, skyMat, fog } = buildSkyAndEnvironment(scene, renderer);
  const sunShadow = buildFixedLights(scene);
  const sharedRootCount = scene.children.length;
  buildRoadsAndCrosswalks(scene, worldMeshes, colliders, solidVehicleColliders);
  buildCityBlocks(scene, blocks, colliders, solidVehicleColliders, worldMeshes, neonSignMaterials);
  buildBoardwalkAndProps(scene, colliders, solidVehicleColliders, worldMeshes, interactables);
  const { oceanMat, oceanMesh } = buildBeachAndOcean(scene, worldMeshes);

  // Hero Art Deco "HEDERA" Hotel on Ocean Drive facing the Promenade (Block 1,0 SE corner)
  let hederaHotel: HederaHotelHandle | null = null;
  let georgianHotel: GeorgianHotelHandle | null = null;
  let videoStore: VideoStoreHandle | null = null;
  const blockNE = blocks.find((b) => b.col === 1 && b.row === 0);
  if (blockNE && !blockNE.reserved) {
    hederaHotel = buildHederaHotel(
      {
        scene,
        colliders,
        solidVehicleColliders,
        worldMeshes,
        interactables,
        zoneVolumes,
        safeSpaceHooks: config.safeSpaceHooks,
      },
      {
        x: blockNE.centerX + 20.2, // 78.2 -> terrace & palms sit cleanly along Ocean Drive sidewalk
        z: blockNE.centerZ + 26.5, // -31.5 -> directly across from Ocean Drive & Boardwalk
        depthX: 34.0,
        widthZ: 26.0,
      }
    );
    subsystems.push(hederaHotel);

    // Hero Art Deco "The Georgian Hotel" on Ocean Drive (Block 1,0 NE corner, x ≈ 100, z ≈ -74)
    georgianHotel = buildGeorgianHotel(
      {
        scene,
        colliders,
        solidVehicleColliders,
        worldMeshes,
        interactables,
        cameraZones,
        zoneVolumes,
      },
      {
        x: blockNE.centerX + 21.5, // 79.5 -> front facade at x = 96.5, veranda & planters along Ocean Drive
        z: blockNE.centerZ - 18.5, // -76.5 -> directly across from x = 100, z = -74 on Ocean Drive
        depthX: 34.0,
        widthZ: 30.0,
      }
    );
    subsystems.push(georgianHotel);

    // Walkable 80s VHS Video Rental Store ("Sunset Video") on Sunset Blvd (Block 1,0 SW corner)
    videoStore = buildVideoStore({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      interactables,
      cameraZones,
      zoneVolumes,
      shopHooks: config.shopHooks,
    });
    subsystems.push(videoStore);
  }

  // Pay 'n' Spray Autoshop Garage (SW corner) & 4-level Sunset Parkhaus '86 (NW corner) in Block NW
  let payNSpray: PayNSprayHandle | null = null;
  let parkingGarage: ParkingGarageHandle | null = null;
  const blockNW = blocks.find((b) => b.col === 0 && b.row === 0);
  if (blockNW && !blockNW.reserved) {
    payNSpray = buildPayNSprayGarage({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      cameraZones,
      zoneVolumes,
    });

    parkingGarage = buildParkingGarage({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      interactables,
      cameraZones,
      zoneVolumes,
      shopHooks: config.shopHooks,
    });
    subsystems.push({
      update: (elapsed, dt, playerPos) => parkingGarage?.update(elapsed, dt, playerPos),
    });
  }

  // PCPD Police Station Hero Precinct (Block 0,1 NE corner) & Pixel Palace '86 Neon Arcade (SE corner)
  let policeStation: PoliceStationHandle | null = null;
  let arcadeHall: ArcadeHallHandle | null = null;
  const blockSW = blocks.find((b) => b.col === 0 && b.row === 1);
  if (blockSW && !blockSW.reserved) {
    const station = buildPoliceStation({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      interactables,
      cameraZones,
      zoneVolumes,
      policeStationHooks: config.policeStationHooks,
    });
    policeStation = station;
    subsystems.push({ update: (elapsed, dt) => station.update(elapsed, dt) });

    const arcade = buildArcadeHall({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      interactables,
      cameraZones,
      zoneVolumes,
      arcadeHooks: config.arcadeHooks,
    });
    arcadeHall = arcade;
    subsystems.push({
      update: (elapsed, dt, playerPos) => arcade.update(elapsed, dt, playerPos),
    });
  }

  // Muscle Beach '86 Open-Air Gym along Palm Beach east of the Strandpromenade
  const muscleBeachGym: MuscleBeachHandle = buildMuscleBeachGym({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    grabbables,
    zoneVolumes,
    gymHooks: config.gymHooks,
  });

  // Palm Pier Fishing Station & Ocean-Facing Fishing Spots
  const palmPierFishing: PalmPierFishingHandle = buildPalmPierFishing({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    fishingHooks: config.fishingHooks,
  });

  // Ocean Drive Storefront Block (Block 1,1 NE corner: Bazooka Imbiss, Smoke on the Water, 24/7 Supermarket)
  let bazookaCooking: BazookaCookingService | null = null;
  let playerTent: PlayerTentHandle | null = null;
  let storefrontBlock: StorefrontBlockHandle | null = null;
  const blockSE = blocks.find((b) => b.col === 1 && b.row === 1);
  if (blockSE && !blockSE.reserved) {
    bazookaCooking = new BazookaCookingService();
    const builtStorefronts = buildStorefrontBlock(
      {
        scene,
        colliders,
        solidVehicleColliders,
        worldMeshes,
        interactables,
        grabbables,
        ragdollNpcs,
        cameraZones,
        zoneVolumes,
        shopHooks: config.shopHooks,
        bazookaCooking,
        fishingHooks: config.fishingHooks,
      },
      {
        minX: blockSE.centerX + 4.0,   // 62.0 (leaves 6.75m alley to NW building)
        frontX: blockSE.centerX + 41.5, // 99.5 (leaves 6.5m Ocean Drive sidewalk)
        minZ: blockSE.centerZ - 42.0,  // 16.0 (leaves 6.0m Sunset Blvd corner sidewalk)
        maxZ: blockSE.centerZ + 2.0,   // 60.0 (leaves 4.0m alley to Miami Star)
      }
    );
    storefrontBlock = builtStorefronts;
    subsystems.push({
      update: (elapsed, dt, playerPos) => builtStorefronts.update(elapsed, dt, playerPos),
    });

    // Burned-out Ruined Hotel directly behind the Skid Row tents (Block 1,1 SE corner)
    const ruinedHotel = buildRuinedHotel(
      {
        scene,
        colliders,
        solidVehicleColliders,
        worldMeshes,
        zoneVolumes,
      },
      {
        minX: blockSE.centerX + 2.3,   // 60.3 (leaves alley to SW building)
        frontX: blockSE.centerX + 41.3, // 99.3 (flush behind Skid Row tents & JobBoard)
        minZ: blockSE.centerZ + 6.0,   // 64.0 (leaves 4.0m alley to Storefront Block)
        maxZ: blockSE.centerZ + 41.0,  // 99.0 (flush with southern sidewalk edge)
      }
    );
    subsystems.push({ update: (elapsed) => ruinedHotel.update(elapsed) });

    // Skid Row sidewalk encampment along the East facade of the Ruined Hotel (x = 99.3, z = 64.5..98.5)
    const encampmentBlock = buildEncampmentBlock(
      {
        scene,
        colliders,
        solidVehicleColliders,
        worldMeshes,
        interactables,
        grabbables,
        ragdollNpcs,
        zoneVolumes,
        shopHooks: config.shopHooks,
        safeSpaceHooks: config.safeSpaceHooks,
      },
      {
        wallX: blockSE.centerX + 41.3, // 99.3 (flush against Miami Star east wall)
        minZ: blockSE.centerZ + 6.5,   // 64.5
        maxZ: blockSE.centerZ + 40.5,  // 98.5
      }
    );
    playerTent = encampmentBlock.playerTent;
    subsystems.push({
      update: (elapsed, dt, playerPos) => encampmentBlock.update(elapsed, dt, playerPos),
    });

    // Wall-mounted Job Bulletin Board at x ≈ 99.4..100, z ≈ 64 offering a shift at Bazooka Imbiss
    const jobBoard = buildJobBoard({
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      interactables,
      shopHooks: config.shopHooks,
      bazookaCooking,
    });
    subsystems.push({ update: (elapsed, dt) => jobBoard.update(elapsed, dt) });
  }

  const beachProps = buildBeachProps({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    grabbables,
  });
  subsystems.push({ update: (elapsed) => beachProps.update(elapsed) });

  const boardwalkLife = buildBoardwalkLife({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    ragdollNpcs,
    shopHooks: config.shopHooks,
  });
  subsystems.push({ update: (elapsed, _dt, playerPos) => boardwalkLife.update(elapsed, playerPos) });

  buildPlacedProps({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
  });

  const surfRental = buildSurfRental({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    grabbables,
    zoneVolumes,
    shopHooks: config.shopHooks,
  });
  subsystems.push({ update: (elapsed, dt) => surfRental.update(elapsed, dt) });

  // Space Elevator Ground Anchor Complex ("PALM ORBITAL") at western end of Sunset Blvd
  const spaceBase = buildSpaceElevatorBase(
    {
      scene,
      colliders,
      solidVehicleColliders,
      worldMeshes,
      cameraZones,
      zoneVolumes,
    },
    interactables,
    () => config.spaceElevatorHooks?.onLaunchToOrbit()
  );
  subsystems.push({ update: (elapsed, dt) => spaceBase.update(elapsed, dt) });

  // 240m Northern Coastal Harbor ("Palm Harbor": Marina + Superyacht + Sailboats + Cargo Port + Car Export)
  const harborDistrict = buildHarborDistrict({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    ragdollNpcs,
    zoneVolumes,
    shopHooks: config.shopHooks,
    fishingHooks: config.fishingHooks,
  });
  subsystems.push(harborDistrict);

  // Southern Nightclub District ("Club Eclipse" on Block 1,2 south of Skid Row)
  const nightclub = buildNightclubDistrict({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    ragdollNpcs,
    cameraZones,
    zoneVolumes,
    nightclubHooks: config.nightclubHooks,
  });
  subsystems.push(nightclub);

  // Southern Rocky Cliff Coast, Coastal Highway & Cliffside Luxury Villa (~300m south of Club)
  const cliffCoast = buildCliffCoastDistrict({
    scene,
    colliders,
    solidVehicleColliders,
    worldMeshes,
    interactables,
    cameraZones,
    zoneVolumes,
    safeSpaceHooks: config.safeSpaceHooks,
    shopHooks: config.shopHooks,
  });
  subsystems.push(cliffCoast);

  // Tag all static architectural & prop roots built up to this point for GeometryAuditor
  for (let i = 0; i < scene.children.length; i++) {
    markWorldRoot(scene.children[i]);
  }

  const urbanWildlife = buildUrbanWildlife({
    scene,
    interactables,
    shopHooks: config.shopHooks,
  });
  subsystems.push(urbanWildlife);

  const coastalWildlife = buildCoastalWildlife({ scene });
  subsystems.push(coastalWildlife);

  const cashPickups = buildCashPickups(
    scene,
    (x, z) => (z > COAST_START_Z ? getCliffCoastGroundHeight(x, z) : getTerrainHeight(x, z, blocks)),
    config.shopHooks?.onCollectCash,
    colliders
  );
  subsystems.push({ update: (elapsed, _dt, playerPos) => cashPickups.update(elapsed, playerPos) });

  // Reparent all 1986 Palm City scene objects into a single wrapper Group so era switching
  // toggles only `cityEraRoot.visible` and never overwrites individual children's `.visible = false`
  // (e.g. quest/job markers, VFX pools, or initially hidden props).
  const cityEraRoot = new THREE.Group();
  cityEraRoot.name = 'CityEra1986Root';
  const initialCityChildren = scene.children.slice(sharedRootCount);
  for (let i = 0; i < initialCityChildren.length; i++) {
    cityEraRoot.add(initialCityChildren[i]);
  }
  populateHandsOnWorldProps(cityEraRoot, grabbables);
  const atmosphere = new AtmosphereWeatherSystem(cityEraRoot);
  if (config.weatherHooks) {
    atmosphere.bindCallbacks(config.weatherHooks);
  }
  markWorldRoot(cityEraRoot);
  scene.add(cityEraRoot);

  // Configure Portal & Interior Culling for VR / Desktop draw-call & shadow-pass reduction
  const portalCuller = new PortalCuller();
  const cityExteriorRoots: THREE.Object3D[] = [];
  for (let i = 0; i < cityEraRoot.children.length; i++) {
    const child = cityEraRoot.children[i];
    if (
      child !== nightclub.exteriorGroup &&
      child !== nightclub.interiorGroup &&
      child !== georgianHotel?.floor2InteriorGroup
    ) {
      cityExteriorRoots.push(child);
    }
  }
  portalCuller.setCityExteriorRoots(cityExteriorRoots);

  portalCuller.registerZone({
    id: 'club-interior',
    group: nightclub.interiorGroup,
    culledBackdrop: nightclub.culledPortalGroup,
    shouldShow: (p) => nightclub.shouldShowInterior(p),
  });

  if (hederaHotel) {
    const hRef = hederaHotel;
    portalCuller.registerZone({
      id: 'hedera-lobby',
      group: hRef.lobbyInteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 86.0;
        const dz = p.z - -31.5;
        return dx * dx + dz * dz <= 56 * 56;
      },
    });
    portalCuller.registerZone({
      id: 'hedera-floor3',
      group: hRef.floor3InteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 82.0;
        const dz = p.z - -31.5;
        const d2 = dx * dx + dz * dz;
        return d2 <= 36 * 36 || (p.y >= SIDEWALK_HEIGHT + 8.0 && d2 <= 56 * 56);
      },
    });
  }

  if (georgianHotel) {
    const gRef = georgianHotel;
    portalCuller.registerZone({
      id: 'georgian-lobby',
      group: gRef.lobbyInteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 86.0;
        const dz = p.z - -76.5;
        return dx * dx + dz * dz <= 56 * 56;
      },
    });
    portalCuller.registerZone({
      id: 'georgian-floor2',
      group: gRef.floor2InteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 82.0;
        const dz = p.z - -76.5;
        const d2 = dx * dx + dz * dz;
        return d2 <= 38 * 38 || (p.y >= SIDEWALK_HEIGHT + 5.0 && d2 <= 56 * 56);
      },
    });
  }

  if (policeStation) {
    const pRef = policeStation;
    portalCuller.registerZone({
      id: 'pcpd-ground',
      group: pRef.groundInteriorGroup,
      shouldShow: (p) => {
        if (pRef.isJailed()) return true;
        const dx = p.x - -32.0;
        const dz = p.z - 36.5;
        return dx * dx + dz * dz <= 54 * 54;
      },
    });
    portalCuller.registerZone({
      id: 'pcpd-evidence',
      group: pRef.evidenceInteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - -36.5;
        const dz = p.z - 36.5;
        const d2 = dx * dx + dz * dz;
        return d2 <= 32 * 32 || (p.y >= SIDEWALK_HEIGHT + 3.8 && d2 <= 52 * 52);
      },
    });
  }

  if (arcadeHall) {
    portalCuller.registerZone({
      id: 'arcade-interior',
      group: arcadeHall.interiorGroup,
      shouldShow: (p) => {
        const dx = p.x - -36.0;
        const dz = p.z - 80.0;
        return dx * dx + dz * dz <= 44 * 44;
      },
    });
  }

  if (videoStore) {
    portalCuller.registerZone({
      id: 'sunset-video-building',
      group: videoStore.buildingGroup,
      shouldShow: (p) => p.z < 360,
    });
    portalCuller.registerZone({
      id: 'sunset-video-interior',
      group: videoStore.interiorGroup,
      shouldShow: (p) => {
        const dx = p.x - VIDEO_CENTER_X;
        const dz = p.z - VIDEO_CENTER_Z;
        return dx * dx + dz * dz <= 46 * 46;
      },
    });
  }

  if (parkingGarage) {
    portalCuller.registerZone({
      id: 'parking-garage-building',
      group: parkingGarage.buildingGroup,
      shouldShow: (p) => p.z < 360,
    });
    portalCuller.registerZone({
      id: 'parking-garage-interior',
      group: parkingGarage.interiorGroup,
      shouldShow: (p) => {
        const dx = p.x - PARK_CENTER_X;
        const dz = p.z - PARK_CENTER_Z;
        return dx * dx + dz * dz <= 86 * 86;
      },
    });
  }

  if (storefrontBlock?.bazookaBackroomGroup) {
    portalCuller.registerZone({
      id: 'bazooka-backroom',
      group: storefrontBlock.bazookaBackroomGroup,
      shouldShow: (p) => {
        const dx = p.x - 91.5;
        const dz = p.z - 23.0;
        return dx * dx + dz * dz <= 36 * 36;
      },
    });
  }

  if (storefrontBlock?.petShopInteriorGroup) {
    portalCuller.registerZone({
      id: 'ny-petshop',
      group: storefrontBlock.petShopInteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 78.6;
        const dz = p.z - 18.3;
        return dx * dx + dz * dz <= 46 * 46;
      },
    });
  }

  if (storefrontBlock?.supermarketInteriorGroup) {
    portalCuller.registerZone({
      id: 'supermarket-247',
      group: storefrontBlock.supermarketInteriorGroup,
      shouldShow: (p) => {
        const dx = p.x - 93.0;
        const dz = p.z - 52.5;
        return dx * dx + dz * dz <= 52 * 52;
      },
    });
  }

  portalCuller.registerZone({
    id: 'cliff-villa-ground',
    group: cliffCoast.villaGroundInteriorGroup,
    shouldShow: (p) => cliffCoast.shouldShowVillaGround(p),
  });
  portalCuller.registerZone({
    id: 'cliff-villa-upper',
    group: cliffCoast.villaUpperInteriorGroup,
    shouldShow: (p) => cliffCoast.shouldShowVillaUpper(p),
  });
  portalCuller.registerZone({
    id: 'space-base-building',
    group: spaceBase.buildingGroup,
    shouldShow: (p) => spaceBase.shouldShowBuilding(p),
  });
  portalCuller.registerZone({
    id: 'space-base-interior',
    group: spaceBase.interiorGroup,
    shouldShow: (p) => spaceBase.shouldShowInterior(p),
  });

  const portalStatsScratch = { culled: 0, total: portalCuller.getTotalCount() };
  let vrModeEnabled = false;
  let shadowAutoPaused = false;
  const setShadowPassPaused = (paused: boolean): void => {
    if (!renderer || shadowAutoPaused === paused) return;
    shadowAutoPaused = paused;
    renderer.shadowMap.autoUpdate = !paused;
    if (!paused) {
      renderer.shadowMap.needsUpdate = true;
    }
  };

  // Build the Cretaceous dinosaur realm (hidden until 88-MPH DeLorean time jump)
  const prehistoricWorld = buildPrehistoricWorld(scene);

  // Build the seamless Backrooms Level 0 realm aligned millimeter-for-millimeter with the
  // Georgian Hotel 2nd-floor South L-corner (anchorX = 79.5, anchorZ = -64.0, floorY = 9.53, ceilY = 13.45)
  const georgianCornerX = 79.5;
  const georgianCornerZ = -64.0;
  const georgianF2FloorY = SIDEWALK_HEIGHT + 5.5 + 0.14 + 3.55 + 0.16; // 9.53
  const georgianF2CeilY = georgianF2FloorY + 3.92;                    // 13.45
  let currentEra: TimeEra = '1986';
  let georgianF2LightingActive = false;

  const applyEraAtmosphere = (era: TimeEra): void => {
    const is1986 = era === '1986';
    const isCretaceous = era === 'cretaceous';
    const isBackrooms = era === 'backrooms';
    const isOrbit = era === 'orbit';
    georgianF2LightingActive = false;

    cityEraRoot.visible = is1986;
    prehistoricWorld.root.visible = isCretaceous;
    backroomsWorld.root.visible = isBackrooms;
    spaceStationWorld.root.visible = isOrbit;
    skyMesh.visible = !isBackrooms && !isOrbit;
    if (!is1986) {
      portalCuller.setForceAllVisible(true);
      portalCuller.setForceAllVisible(false);
      setShadowPassPaused(false);
    }
    sunShadow.setEra(era);

    if (isOrbit) {
      fog.color.setHex(0x02040a);
      fog.density = 0.0;
    } else if (isBackrooms) {
      // Moody shadowed depth in distant Backrooms hallways (matching the reference photos)
      fog.color.setHex(0x231e0d);
      fog.density = 0.019;
    } else if (is1986) {
      const atmo = atmosphere.output;
      (skyMat.uniforms.uSunDir.value as THREE.Vector3).copy(atmo.sunDir);
      (skyMat.uniforms.uZenithColor.value as THREE.Color).copy(atmo.skyZenith);
      (skyMat.uniforms.uMidColor.value as THREE.Color).copy(atmo.skyMid);
      (skyMat.uniforms.uHorizonColor.value as THREE.Color).copy(atmo.skyHorizon);
      (skyMat.uniforms.uSunColor.value as THREE.Color).copy(atmo.skySunColor);
      skyMat.uniforms.uStarVisibility.value = atmo.starVisibility;
      skyMat.uniforms.uCloudDarkness.value = atmo.cloudDarkness;
      skyMat.uniforms.uLightningFlash.value = atmo.lightningFlash;
      fog.color.copy(atmo.fogColor);
      fog.density = atmo.fogDensity;
      sunShadow.applyAtmosphere(atmo, false);
    } else {
      (skyMat.uniforms.uSunDir.value as THREE.Vector3).copy(SUN_DIRECTION);
      (skyMat.uniforms.uZenithColor.value as THREE.Color).set('#1b374f');
      (skyMat.uniforms.uMidColor.value as THREE.Color).set('#6e6b43');
      (skyMat.uniforms.uHorizonColor.value as THREE.Color).set('#f0a854');
      (skyMat.uniforms.uSunColor.value as THREE.Color).set('#ffe5a3');
      skyMat.uniforms.uStarVisibility.value = 0.0;
      skyMat.uniforms.uCloudDarkness.value = 0.0;
      skyMat.uniforms.uLightningFlash.value = 0.0;
      fog.color.setHex(0x63553a);
      fog.density = 0.00155;
    }
  };

  const backroomsWorld = buildBackroomsWorld(scene, {
    anchorX: georgianCornerX,
    anchorZ: georgianCornerZ,
    floorY: georgianF2FloorY,
    ceilY: georgianF2CeilY,
    lobbyReturnPos: new THREE.Vector3(79.5 + 17.0 - 13.0, SIDEWALK_HEIGHT + 0.9, -76.5 - 11.2 + 2.0),
    lobbyReturnYaw: Math.PI,
    onReturnToLobby: () => {
      currentEra = '1986';
      applyEraAtmosphere('1986');
    },
    onAmbientSound: (kind, x, y, z, gainScale) => {
      config.backroomsHooks?.onAmbientSound(kind, x, y, z, gainScale);
    },
  });

  const spaceStationWorld = buildSpaceStationWorld(scene, {
    onReturnToEarth: () => config.spaceElevatorHooks?.onReturnToEarth(),
    onToggleSpacesuit: () => config.spaceElevatorHooks?.onToggleSpacesuit(),
    hasSpacesuit: () => config.spaceElevatorHooks?.hasSpacesuit() ?? false,
    onAirlockNotice: (msg) => config.spaceElevatorHooks?.onAirlockNotice(msg),
    onAirlockHiss: () => config.spaceElevatorHooks?.onAirlockHiss(),
    onAirlockWarning: () => config.spaceElevatorHooks?.onAirlockWarning(),
    onAirlockCycleTriggered: (targetVacuum) =>
      config.spaceElevatorHooks?.onAirlockCycleTriggered?.(targetVacuum),
  });

  const backroomsCameraZone: CameraZoneVolume = {
    id: 'backrooms-level-0',
    minX: -999,
    maxX: 999,
    minZ: -999,
    maxZ: 999,
    maxPlayerY: georgianF2CeilY + 1.0,
    distance: 3.0,
    height: 1.48,
    maxCamY: georgianF2CeilY - 0.34,
    yLift: 0.2,
    blendSpeed: 7.5,
    minClipDist: 0.95,
    clipPad: 0.26,
  };

  const emptyInteractables: WorldInteractable[] = [];
  const emptyGrabbables: GrabbableProp[] = [];
  const emptyRagdolls: RagdollNpc[] = [];
  const orbitCamCheckTmp = new THREE.Vector3();
  const cretCalmZenith = new THREE.Color('#1b374f');
  const cretEruptZenith = new THREE.Color('#221114');
  const cretCalmMid = new THREE.Color('#6e6b43');
  const cretEruptMid = new THREE.Color('#662614');
  const cretCalmHorizon = new THREE.Color('#f0a854');
  const cretEruptHorizon = new THREE.Color('#ff5e1a');
  const cretCalmFog = new THREE.Color(0x63553a);
  const cretEruptFog = new THREE.Color(0x4a2012);

  // Higher-priority interior zones (e.g. Pet Shop inside Storefront Block) evaluate first
  zoneVolumes.sort((a, b) => b.priority - a.priority);

  // Validate static collider bounds once at world startup
  validateColliders(colliders, 'colliders');
  validateColliders(solidVehicleColliders, 'solidVehicleColliders');

  // Build O(1) 2D spatial hash grids for static colliders & 3rd-person camera raycast meshes
  scene.updateMatrixWorld(true);
  const colliderGrid = new SpatialAABBGrid(colliders, 16);
  const vehicleColliderGrid = new SpatialAABBGrid(solidVehicleColliders, 16);
  const cameraMeshGrid = new SpatialMeshGrid(worldMeshes, 16);
  atmosphere.setShelterSource({
    cameraZones,
    queryColliders: (minX, maxX, minZ, maxZ, out) => colliderGrid.query(minX, maxX, minZ, maxZ, out),
  });

  return {
    get colliders(): AABB[] {
      if (currentEra === 'orbit') return spaceStationWorld.colliders;
      if (currentEra === 'backrooms') return backroomsWorld.colliders;
      return currentEra === 'cretaceous' ? prehistoricWorld.colliders : colliders;
    },
    get solidVehicleColliders(): AABB[] {
      if (currentEra === 'orbit') return spaceStationWorld.solidVehicleColliders;
      if (currentEra === 'backrooms') return backroomsWorld.solidVehicleColliders;
      return currentEra === 'cretaceous'
        ? prehistoricWorld.solidVehicleColliders
        : solidVehicleColliders;
    },
    get worldMeshes(): THREE.Object3D[] {
      if (currentEra === 'orbit') return spaceStationWorld.worldMeshes;
      if (currentEra === 'backrooms') return backroomsWorld.worldMeshes;
      return currentEra === 'cretaceous' ? prehistoricWorld.worldMeshes : worldMeshes;
    },
    get interactables(): WorldInteractable[] {
      if (currentEra === 'orbit') return spaceStationWorld.interactables;
      if (currentEra === 'backrooms') return backroomsWorld.interactables;
      return currentEra === 'cretaceous' ? emptyInteractables : interactables;
    },
    get grabbables(): GrabbableProp[] {
      return currentEra === '1986' ? grabbables : emptyGrabbables;
    },
    get ragdollNpcs(): RagdollNpc[] {
      return currentEra === '1986' ? ragdollNpcs : emptyRagdolls;
    },
    safeSpace: hederaHotel?.safeSpace ?? null,
    cliffVilla: cliffCoast.villaSafeSpace,
    playerTent,
    georgianPiano: georgianHotel?.piano ?? null,
    harborVessels: [...harborDistrict.vessels, ...cliffCoast.vessels],
    policeStation,
    payNSpray,
    parkingGarage,
    nightclub,
    arcade: arcadeHall,
    gym: muscleBeachGym,
    fishing: palmPierFishing,
    bazookaCooking,
    bazookaStaffDoor: storefrontBlock?.bazookaStaffDoor ?? null,
    bazookaBackroom: storefrontBlock?.bazookaBackroom ?? null,
    hederaElevatorButtons: hederaHotel?.elevatorButtons ?? [],
    cliffVillaSafe: cliffCoast.wallSafe,
    petShopInteractive: storefrontBlock?.petShopInteractive ?? null,
    supermarketCheckout: storefrontBlock?.supermarketCheckout ?? null,
    spaceBaseClimber: spaceBase.climberCabin,
    setVillaFirePitLit: cliffCoast.setFirePitLit,
    applyRemoteSpaceAirlock: spaceStationWorld.applyRemoteAirlockState,
    cashPickups,
    get bounds(): WorldBounds {
      if (currentEra === 'orbit') return spaceStationWorld.bounds;
      if (currentEra === 'backrooms') return backroomsWorld.bounds;
      return currentEra === 'cretaceous' ? prehistoricWorld.bounds : PLAYER_BOUNDS;
    },
    get vehicleBounds(): WorldBounds {
      if (currentEra === 'orbit') return spaceStationWorld.bounds;
      if (currentEra === 'backrooms') return backroomsWorld.bounds;
      return currentEra === 'cretaceous' ? prehistoricWorld.vehicleBounds : VEHICLE_BOUNDS;
    },
    getEra(): TimeEra {
      return currentEra;
    },
    setEra(era: TimeEra): void {
      if (currentEra === era) return;
      currentEra = era;
      applyEraAtmosphere(era);
      if (era === 'cretaceous') {
        prehistoricWorld.onPlayerArrived();
      } else if (era === 'orbit') {
        spaceStationWorld.onEntered();
      }
    },
    setBothErasVisibleForCompile(enabled: boolean): void {
      portalCuller.setForceAllVisible(enabled);
      cliffCoast.setForceAllVisible(enabled);
      setForceAllNpcsVisible(enabled);
      setForceAllDetailsVisible(enabled);
      if (enabled) {
        cityEraRoot.visible = true;
        prehistoricWorld.root.visible = true;
        spaceStationWorld.root.visible = true;
      } else {
        applyEraAtmosphere(currentEra);
      }
    },
    setForceAllVisible(enabled: boolean): void {
      portalCuller.setForceAllVisible(enabled);
      cliffCoast.setForceAllVisible(enabled);
      setForceAllNpcsVisible(enabled);
      setForceAllDetailsVisible(enabled);
      if (enabled && currentEra === '1986') {
        skyMesh.visible = true;
        setShadowPassPaused(false);
      }
    },
    getPortalCullingStats(): { culled: number; total: number } {
      portalStatsScratch.culled = currentEra === '1986' ? portalCuller.getCulledCount() : 0;
      portalStatsScratch.total = currentEra === '1986' ? portalCuller.getTotalCount() : 0;
      return portalStatsScratch;
    },
    getDinoMinimapMarkers(): readonly MinimapDinoMarker[] {
      return prehistoricWorld.getMinimapBlips();
    },
    bindPredatorHooks(hooks: PredatorRuntimeHooks): void {
      prehistoricWorld.bindPredatorHooks(hooks);
    },
    setPredatorTargetContext(inVehicle: boolean, deloreanX: number, deloreanZ: number): void {
      prehistoricWorld.setPredatorTargetContext(inVehicle, deloreanX, deloreanZ);
    },
    pushBackPredator(focusPos: THREE.Vector3): void {
      prehistoricWorld.pushBackPredator(focusPos);
    },
    queryColliders(minX, maxX, minZ, maxZ, out) {
      if (currentEra === 'orbit') {
        return spaceStationWorld.queryColliders(minX, maxX, minZ, maxZ, out);
      }
      if (currentEra === 'backrooms') {
        return backroomsWorld.queryColliders(minX, maxX, minZ, maxZ, out);
      }
      if (currentEra === 'cretaceous') {
        return prehistoricWorld.queryColliders(minX, maxX, minZ, maxZ, out);
      }
      return colliderGrid.query(minX, maxX, minZ, maxZ, out);
    },
    queryVehicleColliders(minX, maxX, minZ, maxZ, out) {
      if (currentEra === 'orbit') {
        if (out) {
          out.length = 0;
          return out;
        }
        return spaceStationWorld.solidVehicleColliders;
      }
      if (currentEra === 'backrooms') {
        if (out) {
          out.length = 0;
          return out;
        }
        return backroomsWorld.solidVehicleColliders;
      }
      if (currentEra === 'cretaceous') {
        return prehistoricWorld.queryVehicleColliders(minX, maxX, minZ, maxZ, out);
      }
      return vehicleColliderGrid.query(minX, maxX, minZ, maxZ, out);
    },
    queryCameraMeshes(p0, p1, out) {
      if (currentEra === 'orbit') {
        return spaceStationWorld.queryCameraMeshes(p0, p1, out);
      }
      if (currentEra === 'backrooms') {
        return backroomsWorld.queryCameraMeshes(p0, p1, out);
      }
      if (currentEra === 'cretaceous') {
        return prehistoricWorld.queryCameraMeshes(p0, p1, out);
      }
      return cameraMeshGrid.querySegment(p0, p1, 1.0, out);
    },
    getGroundHeight(x: number, z: number, currentY?: number): number {
      if (currentEra === 'orbit') {
        return STATION_FLOOR_Y;
      }
      if (currentEra === 'backrooms') {
        return backroomsWorld.floorY;
      }
      if (currentEra === 'cretaceous') {
        return prehistoricWorld.getGroundHeight(x, z);
      }
      if (z > COAST_START_Z) {
        return getCliffCoastGroundHeight(x, z);
      }
      if (parkingGarage) {
        const parkY = getParkingGarageSurfaceHeight(x, z, currentY);
        if (parkY !== null) {
          return parkY;
        }
      }
      return getTerrainHeight(x, z, blocks);
    },
    getWaterSurfaceY(x: number, z: number): number {
      if (currentEra !== '1986') return WATER_Y;
      return getCliffCoastWaterSurfaceY(x, z);
    },
    getZoneName(x: number, y: number, z: number): string {
      if (currentEra === 'orbit') {
        return spaceStationWorld.getZoneName(x, y, z);
      }
      if (currentEra === 'backrooms') {
        return 'The Backrooms — Level 0';
      }
      if (currentEra === 'cretaceous') {
        return prehistoricWorld.getZoneName(x, z);
      }
      for (let i = 0; i < zoneVolumes.length; i++) {
        const zv = zoneVolumes[i];
        if (x >= zv.minX && x <= zv.maxX && z >= zv.minZ && z <= zv.maxZ) {
          return zv.resolveName(x, y, z);
        }
      }
      return getBaseZoneName(x, z);
    },
    getCameraZone(x: number, y: number, z: number): CameraZoneVolume | null {
      if (currentEra === 'orbit') {
        orbitCamCheckTmp.set(x, y, z);
        return spaceStationWorld.isPlayerInZeroG(orbitCamCheckTmp)
          ? null
          : spaceStationWorld.cameraZone;
      }
      if (currentEra === 'backrooms') {
        return backroomsCameraZone;
      }
      if (currentEra === 'cretaceous') {
        return null;
      }
      for (let i = 0; i < cameraZones.length; i++) {
        const cz = cameraZones[i];
        if (
          x >= cz.minX &&
          x <= cz.maxX &&
          z >= cz.minZ &&
          z <= cz.maxZ &&
          y < cz.maxPlayerY
        ) {
          return cz;
        }
      }
      return null;
    },
    isPlayerInZeroG(playerPos: THREE.Vector3): boolean {
      return currentEra === 'orbit' && spaceStationWorld.isPlayerInZeroG(playerPos);
    },
    setOceanVisible(visible: boolean): void {
      oceanMesh.visible = visible;
    },
    setVrMode(enabled: boolean, playerPos?: THREE.Vector3): void {
      vrModeEnabled = enabled;
      sunShadow.setVrMode(enabled, playerPos);
    },
    getAtmosphereSnapshot() {
      return atmosphere.getSnapshot();
    },
    setTimeOfDayPreset(preset) {
      atmosphere.setTimePreset(preset);
    },
    setWeatherMode(mode) {
      atmosphere.setWeatherMode(mode);
    },
    syncAtmosphere(timeOfDay, timePreset, weatherMode, rainIntensity, stormIntensity) {
      atmosphere.syncRemoteState(timeOfDay, timePreset, weatherMode, rainIntensity, stormIntensity);
    },
    triggerLightningNow() {
      atmosphere.triggerLightningNow();
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void {
      if (currentEra === 'orbit') {
        setShadowPassPaused(true);
        spaceStationWorld.update(elapsed, dt, playerPos);
        return;
      }
      if (currentEra === 'backrooms') {
        setShadowPassPaused(true);
        sunShadow.updateBackroomsLights(playerPos, georgianF2CeilY);
        backroomsWorld.update(elapsed, dt, playerPos, viewForward);
        return;
      }
      if (currentEra === 'cretaceous') {
        setShadowPassPaused(false);
        skyMesh.position.set(playerPos.x, 0, playerPos.z);
        sunShadow.update(playerPos);
        prehistoricWorld.update(elapsed, dt, playerPos);
        const er = prehistoricWorld.getVolcanoEruptionIntensity();
        if (er > 0.001) {
          (skyMat.uniforms.uZenithColor.value as THREE.Color).copy(cretCalmZenith).lerp(cretEruptZenith, er);
          (skyMat.uniforms.uMidColor.value as THREE.Color).copy(cretCalmMid).lerp(cretEruptMid, er);
          (skyMat.uniforms.uHorizonColor.value as THREE.Color).copy(cretCalmHorizon).lerp(cretEruptHorizon, er);
          skyMat.uniforms.uCloudDarkness.value = er * 0.72;
          fog.color.copy(cretCalmFog).lerp(cretEruptFog, er);
          fog.density = 0.00155 + er * 0.00165;
        }
        return;
      }
      // Seamless non-Euclidean transition into the Backrooms as the player approaches the Georgian 2. Stock L-corner!
      if (
        playerPos.y >= georgianF2FloorY - 0.6 &&
        playerPos.y <= georgianF2CeilY + 0.5 &&
        playerPos.z > georgianCornerZ - 3.6 &&
        playerPos.z <= georgianCornerZ + 3.0 &&
        playerPos.x >= georgianCornerX - 16.5 &&
        playerPos.x <= georgianCornerX + 3.0
      ) {
        currentEra = 'backrooms';
        backroomsWorld.onEntered();
        applyEraAtmosphere('backrooms');
        return;
      }

      // Match Backrooms fluorescent lighting & fog inside the enclosed Georgian 2. Stock corridor
      // so the L-corner transition into Backrooms Level 0 has zero lighting or color pop!
      const inGeorgianF2 =
        playerPos.y >= georgianF2FloorY - 0.6 &&
        playerPos.y <= georgianF2CeilY + 0.5 &&
        playerPos.x >= 62.5 &&
        playerPos.x <= 96.5 &&
        playerPos.z >= -91.5 &&
        playerPos.z <= -61.5;
      if (inGeorgianF2 !== georgianF2LightingActive) {
        georgianF2LightingActive = inGeorgianF2;
        if (inGeorgianF2) {
          sunShadow.setEra('backrooms');
          fog.color.setHex(0x231e0d);
          fog.density = 0.019;
        } else {
          sunShadow.setEra('1986');
          fog.color.setHex(0x3a2042);
          fog.density = 0.0017;
        }
      }

      // Evaluate interior & reverse exterior occlusion (Club Eclipse OR enclosed Georgian 2. Stock corridor!)
      const clubOccludesExterior = nightclub.occludesCityExterior(playerPos);
      const occludeExterior = clubOccludesExterior || inGeorgianF2;
      portalCuller.update(playerPos, occludeExterior, inGeorgianF2 ? 'georgian-floor2' : 'club-interior');
      updateAllDetailLods(playerPos, vrModeEnabled);
      updateAllNpcLods(playerPos, vrModeEnabled);
      const exteriorHidden = portalCuller.isExteriorOccluded();
      skyMesh.visible = !exteriorHidden;
      setShadowPassPaused(exteriorHidden);

      const clubLightHint = nightclub.getDynamicLightHint(elapsed, playerPos);
      if (georgianF2LightingActive) {
        atmosphere.setRainVisible(false);
        sunShadow.updateBackroomsLights(playerPos, georgianF2CeilY);
      } else {
        atmosphere.update(dt, playerPos, !exteriorHidden, vrModeEnabled);
        const atmo = atmosphere.output;
        sunShadow.updateClubLights(clubLightHint);
        sunShadow.applyAtmosphere(atmo, clubLightHint.active);
        fog.color.copy(atmo.fogColor);
        fog.density = atmo.fogDensity;

        skyMat.uniforms.uTime.value = elapsed;
        (skyMat.uniforms.uSunDir.value as THREE.Vector3).copy(atmo.sunDir);
        (skyMat.uniforms.uZenithColor.value as THREE.Color).copy(atmo.skyZenith);
        (skyMat.uniforms.uMidColor.value as THREE.Color).copy(atmo.skyMid);
        (skyMat.uniforms.uHorizonColor.value as THREE.Color).copy(atmo.skyHorizon);
        (skyMat.uniforms.uSunColor.value as THREE.Color).copy(atmo.skySunColor);
        skyMat.uniforms.uStarVisibility.value = atmo.starVisibility;
        skyMat.uniforms.uCloudDarkness.value = atmo.cloudDarkness;
        skyMat.uniforms.uLightningFlash.value = atmo.lightningFlash;
        (skyMat.uniforms.uLightningDir.value as THREE.Vector3).copy(atmo.lightningDir);

        (oceanMat.uniforms.uSunDir.value as THREE.Vector3).copy(atmo.sunDir);
        (oceanMat.uniforms.uDeepColor.value as THREE.Color).copy(atmo.oceanDeep);
        (oceanMat.uniforms.uShallowColor.value as THREE.Color).copy(atmo.oceanShallow);
        (oceanMat.uniforms.uSkyReflectColor.value as THREE.Color).copy(atmo.oceanSkyReflect);
        (oceanMat.uniforms.uSunColor.value as THREE.Color).copy(atmo.oceanSunColor);
      }
      if (exteriorHidden) {
        // Inside windowless Club Eclipse or Georgian 2. Stock corridor: skip ocean shader, shadow pass & outdoor districts!
        if (!inGeorgianF2) {
          nightclub.update(elapsed, dt, playerPos);
          cashPickups.update(elapsed, playerPos);
        }
        return;
      }

      skyMesh.position.set(playerPos.x, 0, playerPos.z);
      sunShadow.update(playerPos);
      oceanMat.uniforms.uTime.value = elapsed;
      for (let i = 0; i < subsystems.length; i++) {
        subsystems[i].update(elapsed, dt, playerPos);
      }

      // Subtle deterministic neon hum on hotel signs (brighter during Neon-Nacht)
      const neonScale = atmosphere.output.neonPulseScale;
      for (let i = 0; i < neonSignMaterials.length; i++) {
        const pulse = (1.42 + Math.sin(elapsed * 2.4 + i * 1.7) * 0.08) * neonScale;
        neonSignMaterials[i].emissiveIntensity = pulse;
      }
    },
  };
}
