import * as THREE from 'three';
import { lerpAngle } from '../../engine/mathUtils';
import { createNeonMaterial, getSolidMaterial } from './MaterialLibrary';
import {
  createCatRig,
  createDogRig,
  createIguanaRig,
  createPigeonRig,
  createRatRig,
  createRoachRig,
  type CatRig,
  type DogRig,
  type IguanaRig,
  type PigeonRig,
  type RatRig,
  type RoachRig,
} from '../wildlife/WildlifeModels';
import {
  createCrabRig,
  createDolphinRig,
  createPelicanRig,
  createSeaTurtleRig,
  createSharkFinRig,
  type CrabRig,
  type DolphinRig,
  type PelicanRig,
  type SeaTurtleRig,
  type SharkFinRig,
} from '../wildlife/CoastalWildlifeModels';

/**
 * Shared unit geometries reused across all procedural animal rigs
 * to minimize GPU buffer duplication and memory overhead.
 */
export const ANIMAL_GEOS = {
  sphere: new THREE.SphereGeometry(1, 9, 7),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 7),
  cone: new THREE.ConeGeometry(1, 1, 6),
  box: new THREE.BoxGeometry(1, 1, 1),
} as const;

export interface AnimatedAnimal {
  root: THREE.Group;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

export interface GremlinRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

export type AnimalSpecies =
  | 'rat'
  | 'roach'
  | 'cat'
  | 'pigeon'
  | 'iguana'
  | 'dog'
  | 'crab'
  | 'pelican'
  | 'seaTurtle'
  | 'sharkFin'
  | 'dolphin'
  | 'gremlin';

export function clampValue(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export { lerpAngle };

export function isWithinRangeSq(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  maxDistSq: number
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz <= maxDistSq;
}

/**
 * Builds a procedural 1980s mischievous Gremlin crouched facing +Z, grounded at y = 0.
 * Features scaly green skin, iconic oversized bat-like ears, white tuft crest,
 * glowing amber eyes, and clawed articulated arms.
 */
export function createGremlinRig(scale = 1.0): GremlinRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const body = new THREE.Group();
  root.add(body);

  const skinMat = getSolidMaterial(0x3a5a2c, 0.72);
  const darkSkinMat = getSolidMaterial(0x243b1b, 0.78);
  const bellyMat = getSolidMaterial(0x7c8f4b, 0.76);
  const earInnerMat = getSolidMaterial(0x5f4638, 0.8);
  const tuftMat = getSolidMaterial(0xeae6d8, 0.88);
  const fangMat = getSolidMaterial(0xf5f2e8, 0.45);
  const eyeGlowMat = createNeonMaterial(0xffaa1d, 1.35);

  // Hunched scaly torso + pale belly
  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  torso.scale.set(0.095, 0.125, 0.088);
  torso.position.set(0, 0.175, 0);
  torso.rotation.x = 0.18;
  body.add(torso);

  const belly = new THREE.Mesh(ANIMAL_GEOS.sphere, bellyMat);
  belly.scale.set(0.068, 0.09, 0.055);
  belly.position.set(0, 0.165, 0.055);
  body.add(belly);

  // Crouched reptilian legs & clawed feet
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(ANIMAL_GEOS.cyl, darkSkinMat);
    leg.scale.set(0.028, 0.115, 0.028);
    leg.position.set(side * 0.062, 0.065, 0.015);
    leg.rotation.x = 0.35;
    leg.rotation.z = side * -0.18;
    body.add(leg);

    const foot = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
    foot.scale.set(0.032, 0.018, 0.052);
    foot.position.set(side * 0.072, 0.018, 0.052);
    body.add(foot);
  }

  // Articulated clawed arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.095, 0.245, 0.015);
    const upper = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
    upper.scale.set(0.022, 0.135, 0.022);
    upper.position.set(side * 0.018, -0.055, 0.035);
    upper.rotation.x = -0.58;
    upper.rotation.z = side * 0.22;
    const hand = new THREE.Mesh(ANIMAL_GEOS.sphere, darkSkinMat);
    hand.scale.set(0.024, 0.018, 0.032);
    hand.position.set(side * 0.032, -0.11, 0.088);
    pivot.add(upper, hand);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(ANIMAL_GEOS.cone, fangMat);
      claw.scale.set(0.005, 0.022, 0.005);
      claw.rotation.x = Math.PI * 0.55;
      claw.position.set(side * 0.032 + c * 0.01, -0.112, 0.118);
      pivot.add(claw);
    }
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Expressive wide Gremlin head
  const head = new THREE.Group();
  head.position.set(0, 0.315, 0.03);
  body.add(head);

  const skull = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  skull.scale.set(0.088, 0.074, 0.082);
  head.add(skull);

  // White jagged Mohawk crest tuft (classic 80s Gremlin silhouette!)
  const tuft = new THREE.Mesh(ANIMAL_GEOS.cone, tuftMat);
  tuft.scale.set(0.024, 0.075, 0.055);
  tuft.position.set(0, 0.09, -0.005);
  tuft.rotation.x = -0.22;
  head.add(tuft);

  // Snout + wide mischievous toothy grin
  const jaw = new THREE.Mesh(ANIMAL_GEOS.box, darkSkinMat);
  jaw.scale.set(0.105, 0.032, 0.055);
  jaw.position.set(0, -0.026, 0.062);
  head.add(jaw);

  for (const fx of [-0.032, -0.011, 0.011, 0.032]) {
    const fang = new THREE.Mesh(ANIMAL_GEOS.cone, fangMat);
    fang.scale.set(0.007, 0.018, 0.007);
    fang.rotation.x = Math.PI;
    fang.position.set(fx, -0.018, 0.088);
    head.add(fang);
  }

  // Furrowed brows & glowing mischievous amber eyes
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(ANIMAL_GEOS.box, darkSkinMat);
    brow.scale.set(0.044, 0.015, 0.024);
    brow.position.set(side * 0.034, 0.032, 0.072);
    brow.rotation.z = side * -0.32;
    head.add(brow);

    const eye = new THREE.Mesh(ANIMAL_GEOS.sphere, eyeGlowMat);
    eye.scale.set(0.015, 0.013, 0.012);
    eye.position.set(side * 0.034, 0.012, 0.076);
    head.add(eye);
  }

  // Giant iconic bat-like flared ears!
  const makeEar = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.075, 0.018, -0.005);
    const outer = new THREE.Mesh(ANIMAL_GEOS.cone, skinMat);
    outer.scale.set(0.042, 0.195, 0.018);
    outer.rotation.z = side * -1.28;
    outer.rotation.y = side * -0.25;
    outer.position.set(side * 0.085, 0.025, -0.01);
    const inner = new THREE.Mesh(ANIMAL_GEOS.cone, earInnerMat);
    inner.scale.set(0.026, 0.145, 0.01);
    inner.rotation.z = side * -1.28;
    inner.rotation.y = side * -0.25;
    inner.position.set(side * 0.082, 0.024, 0.004);
    pivot.add(outer, inner);
    return pivot;
  };
  const leftEar = makeEar(-1);
  const rightEar = makeEar(1);
  head.add(leftEar, rightEar);

  return { root, body, head, leftEar, rightEar, leftArm, rightArm };
}

export {
  createCatRig,
  createCrabRig,
  createDogRig,
  createDolphinRig,
  createIguanaRig,
  createPelicanRig,
  createPigeonRig,
  createRatRig,
  createRoachRig,
  createSeaTurtleRig,
  createSharkFinRig,
};

export type {
  CatRig,
  CrabRig,
  DogRig,
  DolphinRig,
  IguanaRig,
  PelicanRig,
  PigeonRig,
  RatRig,
  RoachRig,
  SeaTurtleRig,
  SharkFinRig,
};
