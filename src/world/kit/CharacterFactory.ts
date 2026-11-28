import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { CylinderObstacle } from '../../engine/Physics';
import { getSolidMaterial } from './MaterialLibrary';

export type CharacterBehavior = 'idleCounter' | 'idleStanding';
export type NpcBodyBuild = 'slim' | 'average' | 'heavy';
export type NpcBodyType = 'male' | 'female';
export type NpcHairStyle = 'short' | 'wavy' | 'ponytail' | 'long';
export type NpcLodTier = 0 | 1 | 2;

export interface CharacterRigSpec {
  shirtHex: number;
  accentHex?: number;
  innerTeeHex?: number;
  pantsHex: number;
  skinHex: number;
  hairHex: number;
  shoeHex?: number;
  capHex?: number;
  hasApron?: boolean;
  apronHex?: number;
  hasGlasses?: boolean;
  hasBeard?: boolean;
  counterArmPose?: boolean;
  bodyBuild?: NpcBodyBuild;
  bodyType?: NpcBodyType;
  hairStyle?: NpcHairStyle;
}

export interface CharacterSpec extends CharacterRigSpec {
  x: number;
  /** Ground surface Y where the character's shoes rest flush */
  y: number;
  z: number;
  yaw: number;
  behavior?: CharacterBehavior;
  phase?: number;
}

export interface CharacterRig {
  readonly root: THREE.Group;
  readonly torso: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly leftForearm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly rightForearm: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly leftShin: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly rightShin: THREE.Group;
  /** Managed centrally by `updateAllNpcLods`: 0 = full rig, 1 = low-poly proxy, 2 = culled */
  lodTier: NpcLodTier;
  /** Managed centrally: true when limb joints should step this frame (throttled by distance) */
  shouldAnimateJoints: boolean;
}

export interface AnimatedCharacter {
  readonly root: THREE.Group;
  readonly rig?: CharacterRig;
  update(elapsed: number): void;
}

export interface NpcLodStats {
  full: number;
  proxy: number;
  culled: number;
  total: number;
}

interface RegisteredNpcEntry {
  rig: CharacterRig;
  root: THREE.Group;
  detailGroup: THREE.Group;
  proxyGroup: THREE.Group;
  proxyLegsMesh: THREE.Mesh;
  standingLegsGeo: THREE.BufferGeometry;
  seatedLegsGeo: THREE.BufferGeometry;
  proxySeatedApplied: boolean;
  radius: number;
  height: number;
}

const registeredNpcs: RegisteredNpcEntry[] = [];
const npcObstaclePool: CylinderObstacle[] = [];
const npcWorldPosScratch = new THREE.Vector3();
const lodStatsOut: NpcLodStats = { full: 0, proxy: 0, culled: 0, total: 0 };

let lodFrameTick = 0;
let forceAllNpcVisible = false;

function isAncestorHidden(root: THREE.Object3D): boolean {
  let ancestor: THREE.Object3D | null = root.parent;
  if (!ancestor) return true;
  while (ancestor) {
    if (!ancestor.visible) return true;
    ancestor = ancestor.parent;
  }
  return false;
}

/**
 * Collects upright, visible NPCs near the player into a reusable obstacle array
 * so the player smoothly collides with and slides around all static & walking NPCs.
 * Zero per-frame allocations.
 */
export function collectNearbyNpcObstacles(
  px: number,
  py: number,
  pz: number,
  maxRange: number,
  out: CylinderObstacle[]
): readonly CylinderObstacle[] {
  out.length = 0;
  let poolIdx = 0;

    for (let i = 0; i < registeredNpcs.length; i++) {
      const entry = registeredNpcs[i];
      const root = entry.root;
      if (!root.visible || isAncestorHidden(root)) continue;

      root.getWorldPosition(npcWorldPosScratch);
      // Skip downed / ragdolled NPCs whose local up-axis is tilted horizontal
      if (root.matrixWorld.elements[5] < 0.65) continue;

      if (
        Math.abs(npcWorldPosScratch.x - px) > maxRange ||
        Math.abs(npcWorldPosScratch.z - pz) > maxRange ||
        Math.abs(npcWorldPosScratch.y - py) > 2.4
      ) {
        continue;
      }

      let obs = npcObstaclePool[poolIdx];
      if (!obs) {
        obs = { x: 0, y: 0, z: 0, radius: entry.radius, height: entry.height };
        npcObstaclePool.push(obs);
      }
      obs.x = npcWorldPosScratch.x;
      obs.y = npcWorldPosScratch.y;
      obs.z = npcWorldPosScratch.z;
      obs.radius = entry.radius;
      obs.height = entry.height;
      out.push(obs);
      poolIdx++;
    }

    return out;
  }

/**
 * Forces both LOD 0 (`detailGroup`) and LOD 1 (`proxyGroup`) visible during `renderer.compile()`
 * so WebGL pre-compiles shaders and uploads VAO buffers with zero runtime LOD-switch hitching.
 */
export function setForceAllNpcsVisible(force: boolean): void {
    if (forceAllNpcVisible === force) return;
    forceAllNpcVisible = force;
    if (force) {
      for (let i = 0; i < registeredNpcs.length; i++) {
        const e = registeredNpcs[i];
        e.detailGroup.visible = true;
        e.proxyGroup.visible = true;
        e.rig.lodTier = 0;
        e.rig.shouldAnimateJoints = true;
      }
    } else {
      for (let i = 0; i < registeredNpcs.length; i++) {
        const e = registeredNpcs[i];
        e.proxyGroup.visible = false;
      }
    }
  }

  /**
   * Centrally updates 3-tier distance LOD (`0` = full rig, `1` = 4-mesh proxy without shadow,
   * `2` = culled) and staggered joint-animation throttling across all registered NPCs.
   * Zero per-frame allocations.
   */
  export function updateAllNpcLods(playerPos: THREE.Vector3, vrActive: boolean): void {
    if (forceAllNpcVisible) return;
    lodFrameTick = (lodFrameTick + 1) % 6000;

  // Tighter distances in stereo WebXR to keep Quest / PCVR draw-calls & shadow passes low
  const fullRateSq = vrActive ? 15 * 15 : 22 * 22;
    const lod0EnterSq = vrActive ? 24.5 * 24.5 : 33 * 33;
    const lod0ExitSq = vrActive ? 27.5 * 27.5 : 37 * 37;
    const lod1EnterSq = vrActive ? 74 * 74 : 102 * 102;
    const lod1ExitSq = vrActive ? 79 * 79 : 108 * 108;

    const px = playerPos.x;
    const py = playerPos.y;
    const pz = playerPos.z;

    let fullCount = 0;
    let proxyCount = 0;
    let culledCount = 0;

    for (let i = 0; i < registeredNpcs.length; i++) {
      const entry = registeredNpcs[i];
      const root = entry.root;
      const rig = entry.rig;

      // Fast-skip pooled inactive officers or NPCs inside portal-culled building interiors
      if (!root.visible || isAncestorHidden(root)) {
        rig.lodTier = 2;
        rig.shouldAnimateJoints = false;
        culledCount++;
        continue;
      }

      // Fast world-position readout (uses parent matrixWorld + local position without full subtree traversal)
      const parent = root.parent;
      let wx = root.position.x;
      let wy = root.position.y;
      let wz = root.position.z;
      if (parent && parent.matrixWorld) {
        const me = parent.matrixWorld.elements;
        const lx = wx;
        const ly = wy;
        const lz = wz;
        wx = me[0] * lx + me[4] * ly + me[8] * lz + me[12];
        wy = me[1] * lx + me[5] * ly + me[9] * lz + me[13];
        wz = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      }

      const dx = wx - px;
      const dy = (wy - py) * 1.35; // Slightly weight vertical floor separation
      const dz = wz - pz;
      const distSq = dx * dx + dy * dy + dz * dz;

      const prevTier = rig.lodTier;
      let nextTier: NpcLodTier;

      if (prevTier === 0) {
        nextTier = distSq <= lod0ExitSq ? 0 : distSq <= lod1ExitSq ? 1 : 2;
      } else if (prevTier === 1) {
        nextTier = distSq <= lod0EnterSq ? 0 : distSq <= lod1ExitSq ? 1 : 2;
      } else {
        nextTier = distSq <= lod0EnterSq ? 0 : distSq <= lod1EnterSq ? 1 : 2;
      }

      // Keep articulated limbs visible for active ragdolls / downed officers within LOD 1 range
      if (nextTier === 1 && root.matrixWorld.elements[5] < 0.65) {
        nextTier = 0;
      }

      if (nextTier !== prevTier) {
        rig.lodTier = nextTier;
        if (nextTier === 0) {
          entry.detailGroup.visible = true;
          entry.proxyGroup.visible = false;
        } else if (nextTier === 1) {
          // Match seated vs. standing leg silhouette on the low-poly proxy
          const isSeated = rig.leftLeg.rotation.x < -0.85;
          if (isSeated !== entry.proxySeatedApplied) {
            entry.proxySeatedApplied = isSeated;
            entry.proxyLegsMesh.geometry = isSeated ? entry.seatedLegsGeo : entry.standingLegsGeo;
          }
          entry.detailGroup.visible = false;
          entry.proxyGroup.visible = true;
        } else {
          entry.detailGroup.visible = false;
          entry.proxyGroup.visible = false;
        }
      } else if (nextTier === 0 && !entry.detailGroup.visible) {
        entry.detailGroup.visible = true;
        entry.proxyGroup.visible = false;
      }

      if (nextTier === 0) {
        fullCount++;
        rig.shouldAnimateJoints =
          distSq <= fullRateSq || (i + lodFrameTick) % 3 === 0;
      } else if (nextTier === 1) {
        proxyCount++;
        rig.shouldAnimateJoints = false;
      } else {
        culledCount++;
        rig.shouldAnimateJoints = false;
      }
    }

    lodStatsOut.full = fullCount;
    lodStatsOut.proxy = proxyCount;
    lodStatsOut.culled = culledCount;
    lodStatsOut.total = registeredNpcs.length;
  }

export function getNpcLodStats(): NpcLodStats {
    return lodStatsOut;
  }

// ============================================================================
// Shared & Pre-Merged Cached NPC Geometries (minimizes Draw-Calls per NPC!)
// ============================================================================

interface SharedBaseNpcGeometries {
    thigh: THREE.CapsuleGeometry;
    shin: THREE.CapsuleGeometry;
    shoeUpper: THREE.BoxGeometry;
    shoeSole: THREE.BoxGeometry;
    pelvis: THREE.CylinderGeometry;
    chest: THREE.CylinderGeometry;
    belly: THREE.SphereGeometry;
    shoulder: THREE.SphereGeometry;
    collar: THREE.TorusGeometry;
    teeStrip: THREE.BoxGeometry;
    accentStripe: THREE.CylinderGeometry;
    apron: THREE.BoxGeometry;
    nameTag: THREE.BoxGeometry;
    neck: THREE.CylinderGeometry;
    skull: THREE.SphereGeometry;
    nose: THREE.SphereGeometry;
    hairCap: THREE.SphereGeometry;
    hairWavy: THREE.SphereGeometry;
    hairPonytail: THREE.CapsuleGeometry;
    hairLongBack: THREE.BoxGeometry;
    beard: THREE.SphereGeometry;
    glasses: THREE.BoxGeometry;
    eye: THREE.SphereGeometry;
    capCrown: THREE.SphereGeometry;
    capBrim: THREE.CylinderGeometry;
    upperArm: THREE.CapsuleGeometry;
    forearm: THREE.CapsuleGeometry;
    hand: THREE.SphereGeometry;
    proxyHead: THREE.SphereGeometry;
    proxyTop: THREE.SphereGeometry;
  }

  let cachedBaseGeos: SharedBaseNpcGeometries | null = null;
  const mergedGeoCache = new Map<string, THREE.BufferGeometry>();

      function getBaseGeos(): SharedBaseNpcGeometries {
      if (cachedBaseGeos) return cachedBaseGeos;
      cachedBaseGeos = {
        thigh: new THREE.CapsuleGeometry(0.078, 0.28, 4, 8),
        shin: new THREE.CapsuleGeometry(0.062, 0.28, 4, 8),
        shoeUpper: new THREE.BoxGeometry(0.145, 0.068, 0.25),
        shoeSole: new THREE.BoxGeometry(0.152, 0.028, 0.26),
        pelvis: new THREE.CylinderGeometry(0.17, 0.165, 0.15, 10),
        chest: new THREE.CylinderGeometry(0.21, 0.175, 0.5, 10),
        belly: new THREE.SphereGeometry(0.22, 10, 8),
        shoulder: new THREE.SphereGeometry(0.088, 8, 8),
        collar: new THREE.TorusGeometry(0.082, 0.022, 6, 12),
        teeStrip: new THREE.BoxGeometry(0.155, 0.44, 0.04),
        accentStripe: new THREE.CylinderGeometry(0.214, 0.206, 0.085, 10),
        apron: new THREE.BoxGeometry(0.35, 0.55, 0.04),
        nameTag: new THREE.BoxGeometry(0.095, 0.045, 0.014),
        neck: new THREE.CylinderGeometry(0.056, 0.064, 0.1, 8),
        skull: new THREE.SphereGeometry(0.128, 12, 10),
        nose: new THREE.SphereGeometry(0.019, 6, 6),
        hairCap: new THREE.SphereGeometry(0.133, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairWavy: new THREE.SphereGeometry(0.146, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.68),
        hairPonytail: new THREE.CapsuleGeometry(0.044, 0.15, 4, 6),
        hairLongBack: new THREE.BoxGeometry(0.24, 0.26, 0.095),
        beard: new THREE.SphereGeometry(0.118, 10, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45),
        glasses: new THREE.BoxGeometry(0.2, 0.05, 0.036),
        eye: new THREE.SphereGeometry(0.015, 6, 6),
        capCrown: new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
        capBrim: new THREE.CylinderGeometry(0.125, 0.13, 0.018, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        upperArm: new THREE.CapsuleGeometry(0.058, 0.18, 4, 8),
        forearm: new THREE.CapsuleGeometry(0.046, 0.18, 4, 8),
        hand: new THREE.SphereGeometry(0.046, 6, 6),
        proxyHead: new THREE.SphereGeometry(0.13, 6, 5),
        proxyTop: new THREE.SphereGeometry(0.138, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.58),
      };
      return cachedBaseGeos;
    }

    function prepPart(
      raw: THREE.BufferGeometry,
      opts?: {
        x?: number;
        y?: number;
        z?: number;
        sx?: number;
        sy?: number;
        sz?: number;
        rx?: number;
      }
    ): THREE.BufferGeometry {
      const g = raw.index ? raw.toNonIndexed() : raw.clone();
      if (opts?.sx !== undefined || opts?.sy !== undefined || opts?.sz !== undefined) {
        g.scale(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
      }
      if (opts?.rx) {
        g.rotateX(opts.rx);
      }
      if (opts?.x || opts?.y || opts?.z) {
        g.translate(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          g.deleteAttribute(attr);
        }
      }
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }
      return g;
    }

    function getCachedMerged(key: string, buildParts: () => THREE.BufferGeometry[]): THREE.BufferGeometry {
      let cached = mergedGeoCache.get(key);
      if (cached) return cached;
      const parts = buildParts();
      const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
      if (parts.length > 1) {
        for (let i = 0; i < parts.length; i++) parts[i].dispose();
      }
      cached = merged ?? parts[0];
      mergedGeoCache.set(key, cached);
      return cached;
    }

    function getMergedTorsoGeo(
      build: NpcBodyBuild,
      isFemale: boolean,
      chestScaleX: number,
      chestScaleZ: number,
      armOffsetX: number
    ): THREE.BufferGeometry {
      const key = `torso:${build}:${isFemale ? 'f' : 'm'}`;
      return getCachedMerged(key, () => {
        const geo = getBaseGeos();
        const isHeavy = build === 'heavy';
        const shScale = isHeavy ? 1.18 : isFemale ? 0.88 : 1.0;
        const colScale = isHeavy ? 1.15 : 1.0;
        const parts: THREE.BufferGeometry[] = [
          prepPart(geo.chest, { y: 0.25, sx: chestScaleX, sz: chestScaleZ }),
          prepPart(geo.shoulder, {
            x: -(armOffsetX - 0.03),
            y: 0.45,
            sx: shScale,
            sy: shScale,
            sz: shScale,
          }),
          prepPart(geo.shoulder, {
            x: armOffsetX - 0.03,
            y: 0.45,
            sx: shScale,
            sy: shScale,
            sz: shScale,
          }),
          prepPart(geo.collar, {
            y: 0.505,
            z: 0.01,
            rx: Math.PI * 0.5,
            sx: colScale,
            sy: colScale,
          }),
        ];
        if (isHeavy) {
          parts.push(prepPart(geo.belly, { y: 0.14, z: 0.085, sx: 1.24, sy: 0.94, sz: 0.92 }));
        }
        return parts;
      });
    }

    function getMergedHeadSkinGeo(isHeavy: boolean): THREE.BufferGeometry {
      return getCachedMerged(`headSkin:${isHeavy ? 1 : 0}`, () => {
        const geo = getBaseGeos();
        return [
          prepPart(geo.neck, { y: -0.06, sx: isHeavy ? 1.2 : 1, sz: isHeavy ? 1.18 : 1 }),
          prepPart(geo.skull, {
            y: 0.12,
            sx: isHeavy ? 1.04 : 0.92,
            sy: 1.06,
            sz: isHeavy ? 1.02 : 0.96,
          }),
          prepPart(geo.nose, { y: 0.115, z: isHeavy ? 0.132 : 0.122 }),
        ];
      });
    }

    function getMergedHairGeo(
      hairStyle: NpcHairStyle,
      hasBeard: boolean,
      isHeavy: boolean
    ): THREE.BufferGeometry {
      return getCachedMerged(`hair:${hairStyle}:${hasBeard ? 1 : 0}:${isHeavy ? 1 : 0}`, () => {
        const geo = getBaseGeos();
        const parts: THREE.BufferGeometry[] = [];
        if (hairStyle === 'wavy') {
          parts.push(
            prepPart(geo.hairWavy, {
              y: 0.135,
              z: -0.015,
              sx: isHeavy ? 1.04 : 0.96,
              sy: 1.02,
              sz: 1.02,
            })
          );
        } else {
          parts.push(
            prepPart(geo.hairCap, {
              y: 0.13,
              z: -0.01,
              sx: isHeavy ? 1.06 : 0.95,
              sy: 1.05,
              sz: isHeavy ? 1.04 : 1.0,
            })
          );
          if (hairStyle === 'ponytail') {
            parts.push(prepPart(geo.hairPonytail, { y: 0.085, z: -0.145, rx: 0.32 }));
          } else if (hairStyle === 'long') {
            parts.push(prepPart(geo.hairLongBack, { y: 0.035, z: -0.095 }));
          }
        }
        if (hasBeard) {
          parts.push(
            prepPart(geo.beard, {
              y: 0.1,
              z: 0.014,
              sx: isHeavy ? 1.04 : 0.92,
              sy: 0.95,
              sz: isHeavy ? 1.04 : 0.98,
            })
          );
        }
        return parts;
      });
    }

    function getMergedEyesGeo(isHeavy: boolean): THREE.BufferGeometry {
      return getCachedMerged(`eyes:${isHeavy ? 1 : 0}`, () => {
        const geo = getBaseGeos();
        const faceZ = isHeavy ? 0.124 : 0.115;
        return [
          prepPart(geo.eye, { x: -0.044, y: 0.14, z: faceZ }),
          prepPart(geo.eye, { x: 0.044, y: 0.14, z: faceZ }),
        ];
      });
    }

    function getMergedCapGeo(isHeavy: boolean): THREE.BufferGeometry {
      return getCachedMerged(`cap:${isHeavy ? 1 : 0}`, () => {
        const geo = getBaseGeos();
        return [
          prepPart(geo.capCrown, { y: 0.145, sx: isHeavy ? 1.06 : 1, sz: isHeavy ? 1.05 : 1 }),
          prepPart(geo.capBrim, { y: 0.175, z: 0.088, rx: 0.14 }),
        ];
      });
    }

    function getMergedLowerArmGeo(build: NpcBodyBuild, isFemale: boolean): THREE.BufferGeometry {
      const key = `lowerArm:${build}:${isFemale ? 'f' : 'm'}`;
      return getCachedMerged(key, () => {
        const geo = getBaseGeos();
        const isHeavy = build === 'heavy';
        const isSlim = build === 'slim';
        const limbScale = isHeavy ? 1.24 : isSlim ? 0.88 : isFemale ? 0.9 : 1.0;
        const handScale = isFemale ? 0.9 : isHeavy ? 1.08 : 1.0;
        return [
          prepPart(geo.forearm, { y: -0.11, sx: limbScale, sz: limbScale }),
          prepPart(geo.hand, { y: -0.23, sx: handScale, sy: handScale, sz: handScale }),
        ];
      });
    }

    function getProxyTorsoGeo(
      build: NpcBodyBuild,
      isFemale: boolean,
      chestScaleX: number,
      chestScaleZ: number,
      armOffsetX: number
    ): THREE.BufferGeometry {
      const key = `proxyTorso:${build}:${isFemale ? 'f' : 'm'}`;
      return getCachedMerged(key, () => {
        const body = new THREE.CylinderGeometry(0.2 * chestScaleX, 0.17 * chestScaleX, 0.56, 6);
        body.scale(1, 1, chestScaleZ / Math.max(0.5, chestScaleX));
        const armL = new THREE.BoxGeometry(0.11, 0.52, 0.12);
        const armR = new THREE.BoxGeometry(0.11, 0.52, 0.12);
        const parts = [
          prepPart(body, { y: 1.18 }),
          prepPart(armL, { x: -armOffsetX, y: 1.12 }),
          prepPart(armR, { x: armOffsetX, y: 1.12 }),
        ];
        body.dispose();
        armL.dispose();
        armR.dispose();
        return parts;
      });
    }

    function getProxyLegsGeo(
      build: NpcBodyBuild,
      isFemale: boolean,
      pelvisScaleX: number,
      pelvisScaleZ: number,
      legOffsetX: number,
      seated: boolean
    ): THREE.BufferGeometry {
      const key = `proxyLegs:${build}:${isFemale ? 'f' : 'm'}:${seated ? 'sit' : 'std'}`;
      return getCachedMerged(key, () => {
        const pelv = new THREE.BoxGeometry(0.32 * pelvisScaleX, 0.16, 0.26 * pelvisScaleZ);
        const legW = build === 'heavy' ? 0.16 : 0.135;
        if (seated) {
          const lapL = new THREE.BoxGeometry(legW, 0.14, 0.42);
          const lapR = new THREE.BoxGeometry(legW, 0.14, 0.42);
          const shinL = new THREE.BoxGeometry(legW * 0.9, 0.44, 0.14);
          const shinR = new THREE.BoxGeometry(legW * 0.9, 0.44, 0.14);
          const parts = [
            prepPart(pelv, { y: 0.84 }),
            prepPart(lapL, { x: -legOffsetX, y: 0.82, z: 0.18 }),
            prepPart(lapR, { x: legOffsetX, y: 0.82, z: 0.18 }),
            prepPart(shinL, { x: -legOffsetX, y: 0.58, z: 0.36 }),
            prepPart(shinR, { x: legOffsetX, y: 0.58, z: 0.36 }),
          ];
          pelv.dispose();
          lapL.dispose();
          lapR.dispose();
          shinL.dispose();
          shinR.dispose();
          return parts;
        }
        const legL = new THREE.BoxGeometry(legW, 0.84, legW);
        const legR = new THREE.BoxGeometry(legW, 0.84, legW);
        const parts = [
          prepPart(pelv, { y: 0.86 }),
          prepPart(legL, { x: -legOffsetX, y: 0.42 }),
          prepPart(legR, { x: legOffsetX, y: 0.42 }),
        ];
        pelv.dispose();
        legL.dispose();
        legR.dispose();
        return parts;
      });
    }

    /**
     * Builds an optimized procedural 3D humanoid rig with:
     * - Pre-merged co-material sub-parts (~45% fewer draw-calls even up close at LOD 0)
     * - Lean 4-part shadow caster budget (`torso`, `head`, `thighs` -> 64% fewer shadow draw-calls)
     * - Automatic 3-tier distance LOD (`LOD 0` articulated rig, `LOD 1` 4-mesh unshadowed proxy, `LOD 2` culled)
     */
    export function buildCharacterRig(spec: CharacterRigSpec): CharacterRig {
      const geo = getBaseGeos();
      const root = new THREE.Group();
      markAuditSkip(root);

      const detailGroup = new THREE.Group();
      root.add(detailGroup);

      const proxyGroup = new THREE.Group();
      proxyGroup.visible = false;
      root.add(proxyGroup);

      const build: NpcBodyBuild = spec.bodyBuild ?? 'average';
      const isFemale = spec.bodyType === 'female';
      const isHeavy = build === 'heavy';
      const isSlim = build === 'slim';

      const chestScaleX = isHeavy ? 1.36 : isSlim ? 0.9 : isFemale ? 0.94 : 1.12;
      const chestScaleZ = isHeavy ? 1.02 : isSlim ? 0.58 : isFemale ? 0.62 : 0.66;
      const pelvisScaleX = isHeavy ? 1.48 : isSlim ? 1.06 : isFemale ? 1.24 : 1.22;
      const pelvisScaleZ = isHeavy ? 1.04 : isSlim ? 0.64 : isFemale ? 0.74 : 0.72;
      const limbScale = isHeavy ? 1.24 : isSlim ? 0.88 : isFemale ? 0.9 : 1.0;
      const legOffsetX = isHeavy ? 0.138 : isFemale ? 0.105 : 0.11;
      const armOffsetX = isHeavy ? 0.325 : isSlim ? 0.24 : isFemale ? 0.235 : 0.27;
      const frontZOffset = isHeavy ? 0.065 : 0;

      const shirtMat = getSolidMaterial(spec.shirtHex, 0.72, 0.02);
      const pantsMat = getSolidMaterial(spec.pantsHex, 0.8, 0.02);
      const skinMat = getSolidMaterial(spec.skinHex, 0.68, 0.02);
      const hairMat = getSolidMaterial(spec.hairHex, 0.82, 0.02);
      const shoeMat = getSolidMaterial(spec.shoeHex ?? 0x1e2024, 0.58, 0.05);
      const soleMat = getSolidMaterial(0xf1f5f9, 0.72, 0.02);

      // Articulated legs: hip pivot (y = 0.90) -> knee pivot `shin` (y = -0.44) -> shoe flush at y = 0
      const makeLeg = (sx: number): { hip: THREE.Group; shin: THREE.Group } => {
        const hip = new THREE.Group();
        hip.position.set(sx, 0.9, 0);

        const thigh = new THREE.Mesh(geo.thigh, pantsMat);
        thigh.position.y = -0.21;
        thigh.scale.set(limbScale, 1, limbScale);
        thigh.castShadow = true;
        hip.add(thigh);

        const shin = new THREE.Group();
        shin.position.set(0, -0.44, 0);
        hip.add(shin);

        const calf = new THREE.Mesh(geo.shin, pantsMat);
        calf.position.y = -0.2;
        calf.scale.set(limbScale, 1, limbScale);
        shin.add(calf);

        const shoe = new THREE.Mesh(geo.shoeUpper, shoeMat);
        shoe.position.set(0, -0.408, 0.038);
        shin.add(shoe);

        const sole = new THREE.Mesh(geo.shoeSole, soleMat);
        sole.position.set(0, -0.446, 0.038);
        shin.add(sole);

        return { hip, shin };
      };

      const leftL = makeLeg(-legOffsetX);
      const rightL = makeLeg(legOffsetX);
      detailGroup.add(leftL.hip, rightL.hip);

      // Pelvis / Belt
      const pelvis = new THREE.Mesh(geo.pelvis, pantsMat);
      pelvis.scale.set(pelvisScaleX, 1, pelvisScaleZ);
      pelvis.position.y = 0.86;
      detailGroup.add(pelvis);

      // Torso pivot at hip height (y = 0.90) — single merged mesh for chest + shoulders + collar (+ belly)
      const torso = new THREE.Group();
      torso.position.y = 0.9;
      detailGroup.add(torso);

      const torsoBody = new THREE.Mesh(
        getMergedTorsoGeo(build, isFemale, chestScaleX, chestScaleZ, armOffsetX),
        shirtMat
      );
      torsoBody.castShadow = true;
      torso.add(torsoBody);

      // Optional inner tee strip (80s Miami open blazer look)
      if (spec.innerTeeHex !== undefined) {
        const teeMat = getSolidMaterial(spec.innerTeeHex, 0.68, 0.02);
        const tee = new THREE.Mesh(geo.teeStrip, teeMat);
        tee.position.set(0, 0.26, 0.13 + frontZOffset);
        torso.add(tee);
      }

      // Optional uniform horizontal accent stripe
      if (spec.accentHex !== undefined) {
        const accMat = getSolidMaterial(spec.accentHex, 0.58, 0.04);
        const stripe = new THREE.Mesh(geo.accentStripe, accMat);
        stripe.scale.set(chestScaleX * 1.01, 1, chestScaleZ * 1.02);
        stripe.position.y = 0.36;
        torso.add(stripe);
      }

      // Optional shop apron / vest with name badge
      if (spec.hasApron) {
        const apronMat = getSolidMaterial(spec.apronHex ?? 0x15803d, 0.68, 0.02);
        const apronFront = new THREE.Mesh(geo.apron, apronMat);
        apronFront.position.set(0, 0.16, 0.14 + frontZOffset);
        torso.add(apronFront);

        const nameTag = new THREE.Mesh(geo.nameTag, soleMat);
        nameTag.position.set(0.09, 0.35, 0.165 + frontZOffset);
        torso.add(nameTag);
      }

      // Sculpted Head — single merged skin mesh (neck + skull + nose) + single merged hair/beard mesh
      const head = new THREE.Group();
      head.position.y = 0.6;
      torso.add(head);

      const headSkin = new THREE.Mesh(getMergedHeadSkinGeo(isHeavy), skinMat);
      headSkin.castShadow = true;
      head.add(headSkin);

      const hairStyle: NpcHairStyle = spec.hairStyle ?? (isFemale ? 'ponytail' : 'short');
        const hairMesh = new THREE.Mesh(
          getMergedHairGeo(hairStyle, Boolean(spec.hasBeard), isHeavy),
          hairMat
        );
        head.add(hairMesh);

      const darkMat = getSolidMaterial(0x111318, 0.2, 0.65);
      const faceZ = isHeavy ? 0.124 : 0.115;
      if (spec.hasGlasses) {
        const frames = new THREE.Mesh(geo.glasses, darkMat);
        frames.position.set(0, 0.135, faceZ);
        head.add(frames);
      } else {
        const eyes = new THREE.Mesh(getMergedEyesGeo(isHeavy), darkMat);
        head.add(eyes);
      }

      let capMat: THREE.Material | null = null;
      if (spec.capHex !== undefined) {
        capMat = getSolidMaterial(spec.capHex, 0.62, 0.02);
        const capMesh = new THREE.Mesh(getMergedCapGeo(isHeavy), capMat);
        head.add(capMesh);
      }

      // Articulated arms: shoulder pivot (y = 0.45) -> elbow pivot `forearm` (merged forearm + hand)
      const isCounter = spec.counterArmPose ?? false;
      const lowerArmGeo = getMergedLowerArmGeo(build, isFemale);

      const makeArm = (sx: number): { upper: THREE.Group; forearm: THREE.Group } => {
        const upper = new THREE.Group();
        upper.position.set(sx, 0.45, 0);

        const upperMesh = new THREE.Mesh(geo.upperArm, shirtMat);
        upperMesh.position.y = -0.13;
        upperMesh.scale.set(limbScale, 1, limbScale);
        upper.add(upperMesh);

        const forearm = new THREE.Group();
        forearm.position.set(0, -0.25, 0);
        forearm.rotation.x = isCounter ? -0.78 : -0.16;
        upper.add(forearm);

        const lowerMesh = new THREE.Mesh(lowerArmGeo, skinMat);
        forearm.add(lowerMesh);

        return { upper, forearm };
      };

      const leftA = makeArm(-armOffsetX);
      const rightA = makeArm(armOffsetX);
      torso.add(leftA.upper, rightA.upper);

      // ==========================================================================
      // LOD 1 Low-Poly Proxy (4 flat-hierarchy meshes, 0 shadows, ~136 triangles)
      // ==========================================================================
      const standingLegsGeo = getProxyLegsGeo(
        build,
        isFemale,
        pelvisScaleX,
        pelvisScaleZ,
        legOffsetX,
        false
      );
      const seatedLegsGeo = getProxyLegsGeo(
        build,
        isFemale,
        pelvisScaleX,
        pelvisScaleZ,
        legOffsetX,
        true
      );

      const proxyLegsMesh = new THREE.Mesh(standingLegsGeo, pantsMat);
      proxyLegsMesh.castShadow = false;
      proxyLegsMesh.receiveShadow = false;

      const proxyTorsoMesh = new THREE.Mesh(
        getProxyTorsoGeo(build, isFemale, chestScaleX, chestScaleZ, armOffsetX),
        shirtMat
      );
      proxyTorsoMesh.castShadow = false;
      proxyTorsoMesh.receiveShadow = false;

      const proxyHeadMesh = new THREE.Mesh(geo.proxyHead, skinMat);
      proxyHeadMesh.position.set(0, 1.61, 0);
      proxyHeadMesh.castShadow = false;
      proxyHeadMesh.receiveShadow = false;

      const proxyTopMesh = new THREE.Mesh(geo.proxyTop, capMat ?? hairMat);
      proxyTopMesh.position.set(0, 1.63, -0.01);
      proxyTopMesh.castShadow = false;
      proxyTopMesh.receiveShadow = false;

      proxyGroup.add(proxyLegsMesh, proxyTorsoMesh, proxyHeadMesh, proxyTopMesh);

      const rigRadius = isHeavy ? 0.36 : isSlim ? 0.27 : 0.31;
        const rig: CharacterRig = {
          root,
          torso,
          head,
          leftArm: leftA.upper,
          leftForearm: leftA.forearm,
          rightArm: rightA.upper,
          rightForearm: rightA.forearm,
          leftLeg: leftL.hip,
          leftShin: leftL.shin,
          rightLeg: rightL.hip,
          rightShin: rightL.shin,
          lodTier: 0,
          shouldAnimateJoints: true,
        };

        registeredNpcs.push({
          rig,
          root,
          detailGroup,
          proxyGroup,
          proxyLegsMesh,
          standingLegsGeo,
          seatedLegsGeo,
          proxySeatedApplied: false,
          radius: rigRadius,
          height: 1.75,
        });

        return rig;
      }

      /**
       * Spawns an animated procedural NPC placed flush on ground surface `spec.y`.
       */
      export function createCharacter(parent: THREE.Object3D, spec: CharacterSpec): AnimatedCharacter {
        const rig = buildCharacterRig({
          ...spec,
          counterArmPose: (spec.behavior ?? 'idleCounter') === 'idleCounter',
        });
        rig.root.position.set(spec.x, spec.y, spec.z);
        rig.root.rotation.y = spec.yaw;
        parent.add(rig.root);

        const phase = spec.phase ?? 0;

        return {
          root: rig.root,
          rig,
          update(elapsed: number): void {
            if (!rig.shouldAnimateJoints) return;
            const t = elapsed + phase;
            rig.head.rotation.y = Math.sin(t * 0.85) * 0.26;
            rig.head.rotation.x = Math.sin(t * 1.3) * 0.055;
            rig.torso.position.y = 0.9 + Math.sin(t * 2.1) * 0.012;
            rig.leftArm.rotation.x = Math.sin(t * 1.4) * 0.08;
            rig.rightArm.rotation.x = -Math.sin(t * 1.4 + 0.8) * 0.12;
          },
        };
      }
