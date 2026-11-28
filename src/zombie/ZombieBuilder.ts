import * as THREE from 'three';
import {
  buildCharacterRig,
  type CharacterRig,
  type CharacterRigSpec,
} from '../world/kit/CharacterFactory';
import { getSolidMaterial } from '../world/kit/MaterialLibrary';
import { ZOMBIE_ARCHETYPES, type ZombieArchetypeId } from './ZombieTypes';

export interface AcidProjectile {
  mesh: THREE.Mesh;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface AcidPuddle {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
}

const SKIN_PALETTES: Readonly<Record<ZombieArchetypeId, readonly number[]>> = {
  walker: [0x6e7f63, 0x7b8568, 0x62705c, 0x767d6a],
  runner: [0x829173, 0x6f7e65, 0x8a8f74],
  brute: [0x586652, 0x4f5c4a, 0x636f5a],
  spitter: [0x5e8a52, 0x4f7d46, 0x689658],
  screamer: [0x8f9789, 0x7f8a7c, 0x999e90],
};

const SHIRT_PALETTES: Readonly<Record<ZombieArchetypeId, readonly number[]>> = {
  walker: [0x4c6268, 0x6c4c56, 0x5d5a48, 0x3b4d5e, 0x6b564a],
  runner: [0x7d3a4b, 0x38666a, 0x6e5e32, 0x4b425e],
  brute: [0x262d38, 0x3b3328, 0x2a3c34],
  spitter: [0x2c4734, 0x344d2a, 0x263b30],
  screamer: [0x5c2e3e, 0x3e324a, 0x52454e],
};

const PANTS_PALETTES: readonly number[] = [0x23262e, 0x2d2a26, 0x1e2936, 0x302b28];
const HAIR_PALETTES: readonly number[] = [0x1c1917, 0x2e231c, 0x3b3228, 0x18181b];

let sharedAcidEyeMat: THREE.MeshStandardMaterial | null = null;
let sharedScreamerEyeMat: THREE.MeshStandardMaterial | null = null;
let sharedWalkerEyeMat: THREE.MeshStandardMaterial | null = null;
let sharedBruteArmorMat: THREE.MeshStandardMaterial | null = null;
let sharedPustuleGeo: THREE.SphereGeometry | null = null;
let sharedPadGeo: THREE.BoxGeometry | null = null;
let sharedEyeGeo: THREE.BoxGeometry | null = null;

function ensureSharedZombieParts(): void {
  if (!sharedAcidEyeMat) {
    sharedAcidEyeMat = new THREE.MeshStandardMaterial({
      color: 0x7dff42,
      emissive: 0x52ff1a,
      emissiveIntensity: 1.55, // Thin glowing pustules/eyes only (bloom-safe)
      roughness: 0.25,
    });
  }
  if (!sharedScreamerEyeMat) {
    sharedScreamerEyeMat = new THREE.MeshStandardMaterial({
      color: 0xff4060,
      emissive: 0xff2248,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });
  }
  if (!sharedWalkerEyeMat) {
    sharedWalkerEyeMat = new THREE.MeshStandardMaterial({
      color: 0xe8ff7a,
      emissive: 0xb8ff38,
      emissiveIntensity: 1.35, // Thin glowing eyes so infected stand out at dusk/night
      roughness: 0.25,
    });
  }
  if (!sharedBruteArmorMat) {
    sharedBruteArmorMat = getSolidMaterial(0x1f242c, 0.72, 0.35);
  }
  if (!sharedPustuleGeo) {
    sharedPustuleGeo = new THREE.SphereGeometry(0.055, 6, 5);
  }
  if (!sharedPadGeo) {
    sharedPadGeo = new THREE.BoxGeometry(0.18, 0.14, 0.22);
  }
  if (!sharedEyeGeo) {
    sharedEyeGeo = new THREE.BoxGeometry(0.036, 0.022, 0.02);
  }
}

/**
 * Builds a 100% procedural zombie rig using `CharacterFactory.ts` (3-tier NPC LOD included)
 * with archetype-specific silhouette & emissive cues.
 */
export function buildZombieRig(archetype: ZombieArchetypeId, variantIndex: number): CharacterRig {
  ensureSharedZombieParts();
  const spec = ZOMBIE_ARCHETYPES[archetype];
  const skins = SKIN_PALETTES[archetype];
  const shirts = SHIRT_PALETTES[archetype];

  const rigSpec: CharacterRigSpec = {
    shirtHex: shirts[variantIndex % shirts.length],
    pantsHex: PANTS_PALETTES[variantIndex % PANTS_PALETTES.length],
    skinHex: skins[variantIndex % skins.length],
    hairHex: HAIR_PALETTES[variantIndex % HAIR_PALETTES.length],
    shoeHex: 0x1a1816,
    bodyBuild:
      archetype === 'brute' ? 'heavy' : archetype === 'runner' || archetype === 'screamer' ? 'slim' : 'average',
    bodyType: archetype === 'screamer' && variantIndex % 2 === 0 ? 'female' : variantIndex % 3 === 0 ? 'female' : 'male',
    hairStyle: variantIndex % 2 === 0 ? 'short' : 'wavy',
  };

  const rig = buildCharacterRig(rigSpec);
  rig.root.scale.setScalar(spec.scale);

  // Archetype-specific visual cues attached to torso/head
  if (archetype === 'spitter' && sharedPustuleGeo && sharedAcidEyeMat && sharedEyeGeo) {
    const p1 = new THREE.Mesh(sharedPustuleGeo, sharedAcidEyeMat);
    p1.position.set(0.14, 0.24, 0.12);
    const p2 = new THREE.Mesh(sharedPustuleGeo, sharedAcidEyeMat);
    p2.position.set(-0.12, 0.14, 0.13);
    const p3 = new THREE.Mesh(sharedPustuleGeo, sharedAcidEyeMat);
    p3.position.set(0.04, 0.28, -0.12);
    rig.torso.add(p1, p2, p3);

    const eyeL = new THREE.Mesh(sharedEyeGeo, sharedAcidEyeMat);
    eyeL.position.set(-0.045, 0.04, 0.11);
    const eyeR = new THREE.Mesh(sharedEyeGeo, sharedAcidEyeMat);
    eyeR.position.set(0.045, 0.04, 0.11);
    rig.head.add(eyeL, eyeR);
  } else if (archetype === 'screamer' && sharedEyeGeo && sharedScreamerEyeMat) {
    const eyeL = new THREE.Mesh(sharedEyeGeo, sharedScreamerEyeMat);
    eyeL.position.set(-0.045, 0.04, 0.11);
    const eyeR = new THREE.Mesh(sharedEyeGeo, sharedScreamerEyeMat);
    eyeR.position.set(0.045, 0.04, 0.11);
    rig.head.add(eyeL, eyeR);
  } else if (archetype === 'brute' && sharedPadGeo && sharedBruteArmorMat) {
    const padL = new THREE.Mesh(sharedPadGeo, sharedBruteArmorMat);
    padL.position.set(-0.26, 0.3, 0);
    const padR = new THREE.Mesh(sharedPadGeo, sharedBruteArmorMat);
    padR.position.set(0.26, 0.3, 0);
    rig.torso.add(padL, padR);
    if (sharedEyeGeo && sharedScreamerEyeMat) {
      const eyeL = new THREE.Mesh(sharedEyeGeo, sharedScreamerEyeMat);
      eyeL.position.set(-0.048, 0.04, 0.122);
      const eyeR = new THREE.Mesh(sharedEyeGeo, sharedScreamerEyeMat);
      eyeR.position.set(0.048, 0.04, 0.122);
      rig.head.add(eyeL, eyeR);
    }
  } else if (sharedEyeGeo && sharedWalkerEyeMat) {
    const eyeL = new THREE.Mesh(sharedEyeGeo, sharedWalkerEyeMat);
    eyeL.position.set(-0.045, 0.04, 0.115);
    const eyeR = new THREE.Mesh(sharedEyeGeo, sharedWalkerEyeMat);
    eyeR.position.set(0.045, 0.04, 0.115);
    rig.head.add(eyeL, eyeR);
  }

  return rig;
}

/**
 * Animates zombie gait & posture according to archetype and AI state.
 * Caller MUST guard with `if (!rig.shouldAnimateJoints) return;`.
 */
export function animateZombieRig(
  rig: CharacterRig,
  archetype: ZombieArchetypeId,
  walkPhase: number,
  speedNorm: number,
  attackAnim: number,
  staggerAnim: number,
  screamAnim: number
): void {
  const stride = Math.sin(walkPhase) * Math.min(1, speedNorm);
  const counterStride = Math.sin(walkPhase + Math.PI) * Math.min(1, speedNorm);

  if (archetype === 'runner') {
    rig.torso.rotation.x = 0.28 + Math.abs(stride) * 0.08;
    rig.head.rotation.x = -0.18;
    rig.leftArm.rotation.x = -1.15 + counterStride * 0.75;
    rig.rightArm.rotation.x = -1.15 + stride * 0.75;
    rig.leftForearm.rotation.x = -0.55;
    rig.rightForearm.rotation.x = -0.55;
    rig.leftLeg.rotation.x = stride * 0.85;
    rig.rightLeg.rotation.x = counterStride * 0.85;
  } else if (archetype === 'brute') {
    rig.torso.rotation.x = 0.12;
    rig.torso.rotation.z = stride * 0.1;
    rig.head.rotation.x = 0.08;
    rig.leftArm.rotation.x = -0.75 + counterStride * 0.32;
    rig.rightArm.rotation.x = -0.75 + stride * 0.32;
    rig.leftArm.rotation.z = 0.18;
    rig.rightArm.rotation.z = -0.18;
    rig.leftLeg.rotation.x = stride * 0.45;
    rig.rightLeg.rotation.x = counterStride * 0.45;
  } else {
    // Classic shambling walker / spitter / screamer
    rig.torso.rotation.x = 0.16 + Math.abs(stride) * 0.05;
    rig.torso.rotation.z = Math.sin(walkPhase * 0.5) * 0.07;
    rig.head.rotation.z = Math.sin(walkPhase * 0.7 + 1.1) * 0.14;
    rig.head.rotation.x = 0.06;
    rig.leftArm.rotation.x = -1.32 + counterStride * 0.25;
    rig.rightArm.rotation.x = -1.26 + stride * 0.25;
    rig.leftForearm.rotation.x = -0.25;
    rig.rightForearm.rotation.x = -0.28;
    rig.leftLeg.rotation.x = stride * 0.52;
    rig.rightLeg.rotation.x = counterStride * 0.52;
  }

  if (attackAnim > 0) {
    const swipe = Math.sin(attackAnim * Math.PI);
    rig.rightArm.rotation.x = -1.9 + swipe * 1.1;
    rig.leftArm.rotation.x = -1.6 + swipe * 0.7;
    rig.torso.rotation.x += swipe * 0.18;
  }

  if (staggerAnim > 0) {
    rig.torso.rotation.x = -0.35 * staggerAnim;
    rig.head.rotation.x = -0.25 * staggerAnim;
  }

  if (screamAnim > 0) {
    rig.torso.rotation.x = -0.22 * screamAnim;
    rig.head.rotation.x = -0.55 * screamAnim;
    rig.leftArm.rotation.x = -2.2 * screamAnim;
    rig.rightArm.rotation.x = -2.2 * screamAnim;
  }
}

export function createAcidProjectilePool(parent: THREE.Group, count = 8): AcidProjectile[] {
  const geo = new THREE.SphereGeometry(0.11, 7, 6);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x7dff42,
    emissive: 0x48ff14,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const pool: AcidProjectile[] = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    parent.add(mesh);
    pool.push({
      mesh,
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    });
  }
  return pool;
}

export function createAcidPuddlePool(parent: THREE.Group, count = 6): AcidPuddle[] {
  const geo = new THREE.CircleGeometry(1.45, 14);
  geo.rotateX(-Math.PI * 0.5);
  const pool: AcidPuddle[] = [];
  for (let i = 0; i < count; i++) {
    // Large floor surface stays <= 0.35 emissiveIntensity (bloom discipline)
    const mat = new THREE.MeshStandardMaterial({
      color: 0x45b828,
      emissive: 0x35a81c,
      emissiveIntensity: 0.32,
      roughness: 0.25,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    parent.add(mesh);
    pool.push({
      mesh,
      mat,
      active: false,
      x: 0,
      y: 0,
      z: 0,
      radius: 1.45,
      life: 0,
      maxLife: 6.0,
    });
  }
  return pool;
}
