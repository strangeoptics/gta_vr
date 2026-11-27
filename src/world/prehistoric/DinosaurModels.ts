import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import { ANIMAL_GEOS } from '../kit/AnimalFactory';
import { getSolidMaterial } from '../kit/MaterialLibrary';

export interface BrachiosaurusRig {
  root: THREE.Group;
  body: THREE.Group;
  neckBase: THREE.Group;
  neckUpper: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
}

export interface QuadrupedDinoRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
}

export interface BipedalDinoRig {
  root: THREE.Group;
  body: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface TrexRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  upperBody: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  tail: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

function makeColumnLeg(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  skinMat: THREE.Material,
  footMat: THREE.Material
): THREE.Group {
  const pivot = new THREE.Group();
  const limb = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  limb.scale.set(radiusTop, height, radiusTop * 1.05);
  limb.position.set(0, -height * 0.5, 0);
  limb.castShadow = true;

  const foot = new THREE.Mesh(ANIMAL_GEOS.cyl, footMat);
  foot.scale.set(radiusBottom * 1.18, 0.22, radiusBottom * 1.28);
  foot.position.set(0, -height + 0.11, 0.06);
  foot.castShadow = true;

  pivot.add(limb, foot);
  return pivot;
}

/**
 * Procedural towering Brachiosaurus (~10 m tall at scale = 1, grounded at y = 0, facing +Z).
 * Features higher front shoulders, two-stage articulated drinking neck, nasal crest, and long tail.
 */
export function createBrachiosaurusRig(scale = 1.0): BrachiosaurusRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  markAuditSkip(root);

  const body = new THREE.Group();
  root.add(body);

  const skinMat = getSolidMaterial(0x6e785c, 0.85);
  const darkBackMat = getSolidMaterial(0x4d5840, 0.88);
  const bellyMat = getSolidMaterial(0x9ba084, 0.86);
  const eyeMat = getSolidMaterial(0x181614, 0.35);

  // Sloped sauropod torso (front shoulders higher than rear hips)
  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  torso.scale.set(1.38, 1.52, 2.45);
  torso.position.set(0, 3.85, 0.15);
  torso.rotation.x = -0.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  const backRidge = new THREE.Mesh(ANIMAL_GEOS.sphere, darkBackMat);
  backRidge.scale.set(1.05, 0.65, 2.15);
  backRidge.position.set(0, 4.78, 0.2);
  backRidge.rotation.x = -0.18;
  body.add(backRidge);

  const belly = new THREE.Mesh(ANIMAL_GEOS.sphere, bellyMat);
  belly.scale.set(1.18, 0.95, 2.05);
  belly.position.set(0, 3.15, 0.15);
  body.add(belly);

  // 4 heavy columnar legs (front pair taller than rear pair)
  const fl = makeColumnLeg(0.42, 0.46, 3.75, skinMat, darkBackMat);
  fl.position.set(-0.88, 3.75, 1.35);
  const fr = makeColumnLeg(0.42, 0.46, 3.75, skinMat, darkBackMat);
  fr.position.set(0.88, 3.75, 1.35);
  const rl = makeColumnLeg(0.44, 0.48, 3.25, skinMat, darkBackMat);
  rl.position.set(-0.86, 3.25, -1.25);
  const rr = makeColumnLeg(0.44, 0.48, 3.25, skinMat, darkBackMat);
  rr.position.set(0.86, 3.25, -1.25);
  body.add(fl, fr, rl, rr);

  // Two-stage articulated neck so it can bend smoothly down to DINO_WATER_Y to drink
  const neckBase = new THREE.Group();
  neckBase.position.set(0, 4.65, 1.78);
  neckBase.rotation.x = 0.42; // Default stately upward-forward tilt
  body.add(neckBase);

  const lowerNeckMesh = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  lowerNeckMesh.scale.set(0.42, 2.85, 0.48);
  lowerNeckMesh.position.set(0, 1.32, 0);
  lowerNeckMesh.castShadow = true;
  neckBase.add(lowerNeckMesh);

  const neckUpper = new THREE.Group();
  neckUpper.position.set(0, 2.62, 0);
  neckUpper.rotation.x = 0.18;
  neckBase.add(neckUpper);

  const upperNeckMesh = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  upperNeckMesh.scale.set(0.30, 2.65, 0.34);
  upperNeckMesh.position.set(0, 1.25, 0);
  upperNeckMesh.castShadow = true;
  neckUpper.add(upperNeckMesh);

  const head = new THREE.Group();
  head.position.set(0, 2.52, 0.05);
  head.rotation.x = -0.52; // Keeps snout level when neck is upright
  neckUpper.add(head);

  const skull = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  skull.scale.set(0.32, 0.28, 0.52);
  skull.position.set(0, 0.06, 0.24);
  skull.castShadow = true;
  head.add(skull);

  // Iconic Brachiosaurus arched nasal crest
  const crest = new THREE.Mesh(ANIMAL_GEOS.sphere, darkBackMat);
  crest.scale.set(0.18, 0.26, 0.28);
  crest.position.set(0, 0.28, 0.14);
  head.add(crest);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(ANIMAL_GEOS.sphere, eyeMat);
    eye.scale.setScalar(0.055);
    eye.position.set(side * 0.26, 0.12, 0.26);
    head.add(eye);
  }

  // Long counter-balancing tail
  const tail = new THREE.Group();
  tail.position.set(0, 3.45, -1.95);
  body.add(tail);

  const tailSeg1 = new THREE.Mesh(ANIMAL_GEOS.cone, skinMat);
  tailSeg1.scale.set(0.56, 4.6, 0.56);
  tailSeg1.rotation.x = -Math.PI * 0.42;
  tailSeg1.position.set(0, -0.55, -2.15);
  tailSeg1.castShadow = true;
  tail.add(tailSeg1);

  return {
    root,
    body,
    neckBase,
    neckUpper,
    head,
    tail,
    legs: [fl, fr, rl, rr],
  };
}

/**
 * Procedural armored Triceratops (~2.6 m tall, ~5.6 m long, grounded at y = 0, facing +Z).
 */
export function createTriceratopsRig(scale = 1.0): QuadrupedDinoRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  markAuditSkip(root);

  const body = new THREE.Group();
  root.add(body);

  const hideMat = getSolidMaterial(0x7c6a52, 0.86);
  const frillMat = getSolidMaterial(0x8f5b3c, 0.82);
  const hornMat = getSolidMaterial(0xeae2ce, 0.52);
  const bellyMat = getSolidMaterial(0xa39278, 0.88);
  const eyeMat = getSolidMaterial(0x181512, 0.35);

  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, hideMat);
  torso.scale.set(1.05, 1.08, 1.85);
  torso.position.set(0, 1.58, -0.1);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  const belly = new THREE.Mesh(ANIMAL_GEOS.sphere, bellyMat);
  belly.scale.set(0.88, 0.65, 1.52);
  belly.position.set(0, 1.12, -0.08);
  body.add(belly);

  const fl = makeColumnLeg(0.26, 0.3, 1.28, hideMat, frillMat);
  fl.position.set(-0.68, 1.28, 0.88);
  const fr = makeColumnLeg(0.26, 0.3, 1.28, hideMat, frillMat);
  fr.position.set(0.68, 1.28, 0.88);
  const rl = makeColumnLeg(0.3, 0.34, 1.42, hideMat, frillMat);
  rl.position.set(-0.72, 1.42, -1.05);
  const rr = makeColumnLeg(0.3, 0.34, 1.42, hideMat, frillMat);
  rr.position.set(0.72, 1.42, -1.05);
  body.add(fl, fr, rl, rr);

  // Articulated horned head + scalloped bony frill
  const head = new THREE.Group();
  head.position.set(0, 1.55, 1.52);
  body.add(head);

  const skull = new THREE.Mesh(ANIMAL_GEOS.sphere, hideMat);
  skull.scale.set(0.58, 0.52, 0.88);
  skull.position.set(0, -0.08, 0.52);
  skull.castShadow = true;
  head.add(skull);

  const beak = new THREE.Mesh(ANIMAL_GEOS.cone, hornMat);
  beak.scale.set(0.28, 0.55, 0.32);
  beak.rotation.x = Math.PI * 0.56;
  beak.position.set(0, -0.2, 1.25);
  head.add(beak);

  // Scalloped neck shield (frill)
  const frill = new THREE.Mesh(ANIMAL_GEOS.cyl, frillMat);
  frill.scale.set(1.12, 0.14, 0.98);
  frill.rotation.x = Math.PI * 0.36;
  frill.position.set(0, 0.48, 0.08);
  frill.castShadow = true;
  head.add(frill);

  // 2 long brow horns + 1 nose horn
  for (const side of [-1, 1]) {
    const browHorn = new THREE.Mesh(ANIMAL_GEOS.cone, hornMat);
    browHorn.scale.set(0.095, 1.18, 0.095);
    browHorn.rotation.x = Math.PI * 0.38;
    browHorn.rotation.z = -side * 0.14;
    browHorn.position.set(side * 0.36, 0.36, 0.92);
    browHorn.castShadow = true;
    head.add(browHorn);

    const eye = new THREE.Mesh(ANIMAL_GEOS.sphere, eyeMat);
    eye.scale.setScalar(0.055);
    eye.position.set(side * 0.48, 0.05, 0.58);
    head.add(eye);
  }

  const noseHorn = new THREE.Mesh(ANIMAL_GEOS.cone, hornMat);
  noseHorn.scale.set(0.08, 0.38, 0.08);
  noseHorn.rotation.x = Math.PI * 0.16;
  noseHorn.position.set(0, 0.14, 1.18);
  head.add(noseHorn);

  const tail = new THREE.Group();
  tail.position.set(0, 1.48, -1.72);
  body.add(tail);

  const tailCone = new THREE.Mesh(ANIMAL_GEOS.cone, hideMat);
  tailCone.scale.set(0.42, 2.35, 0.42);
  tailCone.rotation.x = -Math.PI * 0.46;
  tailCone.position.set(0, -0.18, -1.1);
  tailCone.castShadow = true;
  tail.add(tailCone);

  return { root, body, head, tail, legs: [fl, fr, rl, rr] };
}

/**
 * Procedural plated Stegosaurus (~2.7 m tall, grounded at y = 0, facing +Z)
 * with double staggered dorsal plates and 4-spiked thagomizer tail.
 */
export function createStegosaurusRig(scale = 1.0): QuadrupedDinoRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  markAuditSkip(root);

  const body = new THREE.Group();
  root.add(body);

  const skinMat = getSolidMaterial(0x556b48, 0.86);
  const plateMat = getSolidMaterial(0xb35d37, 0.76);
  const spikeMat = getSolidMaterial(0xebe3cf, 0.5);

  // High-arched torso
  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  torso.scale.set(0.95, 1.25, 1.85);
  torso.position.set(0, 1.65, -0.05);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Double staggered row of kite-shaped dorsal plates along the arched spine
  const plateOffsets: Array<[number, number, number]> = [
    [1.15, 2.42, 0.46],
    [0.65, 2.78, 0.66],
    [0.05, 2.96, 0.78],
    [-0.58, 2.84, 0.72],
    [-1.18, 2.52, 0.56],
  ];
  plateOffsets.forEach(([pz, py, pScale], idx) => {
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(ANIMAL_GEOS.cone, plateMat);
      plate.scale.set(0.08, pScale * 0.95, pScale * 0.65);
      plate.position.set(side * 0.18, py, pz + (side > 0 ? 0.14 : -0.14));
      plate.rotation.z = -side * 0.14;
      plate.rotation.x = (idx - 2) * -0.08;
      plate.castShadow = true;
      body.add(plate);
    }
  });

  // Shorter front legs, taller hind legs
  const fl = makeColumnLeg(0.22, 0.26, 1.12, skinMat, plateMat);
  fl.position.set(-0.62, 1.12, 0.95);
  const fr = makeColumnLeg(0.22, 0.26, 1.12, skinMat, plateMat);
  fr.position.set(0.62, 1.12, 0.95);
  const rl = makeColumnLeg(0.28, 0.32, 1.52, skinMat, plateMat);
  rl.position.set(-0.68, 1.52, -0.95);
  const rr = makeColumnLeg(0.28, 0.32, 1.52, skinMat, plateMat);
  rr.position.set(0.68, 1.52, -0.95);
  body.add(fl, fr, rl, rr);

  // Low narrow grazing head
  const head = new THREE.Group();
  head.position.set(0, 1.25, 1.58);
  body.add(head);

  const neck = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  neck.scale.set(0.22, 0.78, 0.26);
  neck.rotation.x = Math.PI * 0.42;
  neck.position.set(0, -0.08, 0.32);
  head.add(neck);

  const snout = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  snout.scale.set(0.2, 0.18, 0.42);
  snout.position.set(0, -0.16, 0.78);
  head.add(snout);

  // Spiked thagomizer tail
  const tail = new THREE.Group();
  tail.position.set(0, 1.58, -1.68);
  body.add(tail);

  const tailMesh = new THREE.Mesh(ANIMAL_GEOS.cone, skinMat);
  tailMesh.scale.set(0.38, 2.45, 0.38);
  tailMesh.rotation.x = -Math.PI * 0.48;
  tailMesh.position.set(0, -0.08, -1.18);
  tailMesh.castShadow = true;
  tail.add(tailMesh);

  for (const side of [-1, 1]) {
    for (const tz of [-1.85, -2.18]) {
      const spike = new THREE.Mesh(ANIMAL_GEOS.cone, spikeMat);
      spike.scale.set(0.055, 0.62, 0.055);
      spike.rotation.z = -side * Math.PI * 0.38;
      spike.position.set(side * 0.28, 0.05, tz);
      tail.add(spike);
    }
  }

  return { root, body, head, tail, legs: [fl, fr, rl, rr] };
}

/**
 * Procedural agile bipedal Steppe Runner (`'gallimimus'` or crested `'parasaurolophus'`),
 * grounded at y = 0 and facing +Z for dynamic savanna herd sprints.
 */
export function createSteppeRunnerRig(
  species: 'gallimimus' | 'parasaurolophus',
  scale = 1.0
): BipedalDinoRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  markAuditSkip(root);

  const isPara = species === 'parasaurolophus';
  const skinMat = getSolidMaterial(isPara ? 0x5d7a4c : 0xb38446, 0.82);
  const accentMat = getSolidMaterial(isPara ? 0xc27a38 : 0x6e4a28, 0.78);
  const bellyMat = getSolidMaterial(isPara ? 0x9cb07d : 0xd9bf8c, 0.86);
  const eyeMat = getSolidMaterial(0x161412, 0.35);

  const hipHeight = isPara ? 1.52 : 1.28;
  const body = new THREE.Group();
  root.add(body);

  // Horizontal counter-balanced runner torso
  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  torso.scale.set(isPara ? 0.52 : 0.36, isPara ? 0.56 : 0.4, isPara ? 1.08 : 0.82);
  torso.position.set(0, hipHeight + 0.1, 0.08);
  torso.rotation.x = -0.08;
  torso.castShadow = true;
  body.add(torso);

  const belly = new THREE.Mesh(ANIMAL_GEOS.sphere, bellyMat);
  belly.scale.set(isPara ? 0.42 : 0.28, isPara ? 0.34 : 0.24, isPara ? 0.86 : 0.65);
  belly.position.set(0, hipHeight - 0.12, 0.1);
  body.add(belly);

  // Small tucked forelimbs
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
    arm.scale.set(0.065, 0.42, 0.065);
    arm.position.set(side * (isPara ? 0.38 : 0.26), hipHeight - 0.12, isPara ? 0.62 : 0.48);
    arm.rotation.x = 0.52;
    body.add(arm);
  }

  // Articulated running hind legs (hip pivot at y = hipHeight, foot flush at y = 0)
  const makeRunnerLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * (isPara ? 0.38 : 0.28), hipHeight, -0.08);

    const thigh = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
    thigh.scale.set(isPara ? 0.22 : 0.16, hipHeight * 0.36, isPara ? 0.3 : 0.22);
    thigh.position.set(0, -hipHeight * 0.26, 0.06);
    thigh.rotation.x = 0.28;
    thigh.castShadow = true;

    const shin = new THREE.Mesh(ANIMAL_GEOS.cyl, accentMat);
    shin.scale.set(0.085, hipHeight * 0.58, 0.095);
    shin.position.set(0, -hipHeight * 0.68, -0.06);
    shin.rotation.x = -0.18;
    shin.castShadow = true;

    const foot = new THREE.Mesh(ANIMAL_GEOS.box, accentMat);
    foot.scale.set(0.2, 0.1, 0.38);
    foot.position.set(0, -hipHeight + 0.05, 0.08);

    hip.add(thigh, shin, foot);
    return hip;
  };

  const leftLeg = makeRunnerLeg(-1);
  const rightLeg = makeRunnerLeg(1);
  body.add(leftLeg, rightLeg);

  // S-curved neck + crested/beaked head
  const neck = new THREE.Group();
  neck.position.set(0, hipHeight + 0.24, isPara ? 0.85 : 0.68);
  neck.rotation.x = 0.32;
  body.add(neck);

  const neckCyl = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  const neckLen = isPara ? 0.88 : 0.96;
  neckCyl.scale.set(isPara ? 0.17 : 0.11, neckLen, isPara ? 0.2 : 0.13);
  neckCyl.position.set(0, neckLen * 0.46, 0);
  neckCyl.castShadow = true;
  neck.add(neckCyl);

  const head = new THREE.Group();
  head.position.set(0, neckLen * 0.92, 0.04);
  head.rotation.x = -0.32;
  neck.add(head);

  const skull = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  skull.scale.set(isPara ? 0.18 : 0.13, isPara ? 0.18 : 0.13, isPara ? 0.38 : 0.3);
  skull.position.set(0, 0.04, 0.18);
  head.add(skull);

  if (isPara) {
    // Sweeping backward Parasaurolophus cranial crest
    const crest = new THREE.Mesh(ANIMAL_GEOS.cone, accentMat);
    crest.scale.set(0.09, 1.05, 0.12);
    crest.rotation.x = -Math.PI * 0.34;
    crest.position.set(0, 0.34, -0.26);
    crest.castShadow = true;
    head.add(crest);
  } else {
    const beak = new THREE.Mesh(ANIMAL_GEOS.cone, accentMat);
    beak.scale.set(0.08, 0.26, 0.1);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.02, 0.44);
    head.add(beak);
  }

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(ANIMAL_GEOS.sphere, eyeMat);
    eye.scale.setScalar(0.036);
    eye.position.set(side * (isPara ? 0.15 : 0.11), 0.08, 0.18);
    head.add(eye);
  }

  // Horizontal counter-balance tail
  const tail = new THREE.Group();
  tail.position.set(0, hipHeight + 0.12, isPara ? -0.88 : -0.68);
  body.add(tail);

  const tailLen = isPara ? 2.15 : 1.85;
  const tailMesh = new THREE.Mesh(ANIMAL_GEOS.cone, skinMat);
  tailMesh.scale.set(isPara ? 0.26 : 0.16, tailLen, isPara ? 0.26 : 0.16);
  tailMesh.rotation.x = -Math.PI * 0.5;
  tailMesh.position.set(0, 0, -tailLen * 0.48);
  tailMesh.castShadow = true;
  tail.add(tailMesh);

  return { root, body, neck, head, tail, leftLeg, rightLeg };
}

/**
 * Procedural apex predator Tyrannosaurus Rex (~4.8 m tall, ~10.5 m long, grounded at y = 0, facing +Z).
 * Separates `pelvis` (grounded legs) from `upperBody` (pitching torso/jaws/tail) so the T-Rex
 * can bend down to drink at the watering hole or lunge-bite cars while keeping its feet planted.
 */
export function createTrexRig(scale = 1.0): TrexRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  markAuditSkip(root);

  const skinMat = getSolidMaterial(0x4a4132, 0.84);
  const darkStripeMat = getSolidMaterial(0x2b241c, 0.88);
  const bellyMat = getSolidMaterial(0x87795c, 0.86);
  const mouthMat = getSolidMaterial(0x6e2c2c, 0.75);
  const toothMat = getSolidMaterial(0xf4efe0, 0.42);
  const eyeMat = getSolidMaterial(0xf59e0b, 0.3);

  const hipHeight = 2.48;
  const pelvis = new THREE.Group();
  root.add(pelvis);

  // Powerful muscular hind legs anchored to pelvis so feet stay grounded during torso pitch
  const makeTrexLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.74, hipHeight, -0.18);

    const thigh = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
    thigh.scale.set(0.46, 0.98, 0.66);
    thigh.position.set(0, -0.64, 0.12);
    thigh.rotation.x = 0.26;
    thigh.castShadow = true;

    const shin = new THREE.Mesh(ANIMAL_GEOS.cyl, darkStripeMat);
    shin.scale.set(0.24, 1.32, 0.28);
    shin.position.set(0, -1.66, -0.12);
    shin.rotation.x = -0.18;
    shin.castShadow = true;

    const foot = new THREE.Mesh(ANIMAL_GEOS.box, darkStripeMat);
    foot.scale.set(0.52, 0.22, 0.86);
    foot.position.set(0, -hipHeight + 0.11, 0.18);
    foot.castShadow = true;

    hip.add(thigh, shin, foot);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(ANIMAL_GEOS.cone, toothMat);
      claw.scale.set(0.065, 0.28, 0.065);
      claw.rotation.x = Math.PI * 0.5;
      claw.position.set(c * 0.16, -hipHeight + 0.08, 0.68);
      hip.add(claw);
    }
    return hip;
  };

  const leftLeg = makeTrexLeg(-1);
  const rightLeg = makeTrexLeg(1);
  pelvis.add(leftLeg, rightLeg);

  // Upper body pivots at hip joint (0, hipHeight, -0.18) for roaring, lunging & drinking
  const upperBody = new THREE.Group();
  upperBody.position.set(0, hipHeight, -0.18);
  pelvis.add(upperBody);

  const torso = new THREE.Mesh(ANIMAL_GEOS.sphere, skinMat);
  torso.scale.set(1.05, 1.18, 2.25);
  torso.position.set(0, 0.32, 0.52);
  torso.rotation.x = -0.12;
  torso.castShadow = true;
  torso.receiveShadow = true;
  upperBody.add(torso);

  const backRidge = new THREE.Mesh(ANIMAL_GEOS.sphere, darkStripeMat);
  backRidge.scale.set(0.72, 0.48, 1.98);
  backRidge.position.set(0, 1.18, 0.48);
  backRidge.rotation.x = -0.12;
  upperBody.add(backRidge);

  const belly = new THREE.Mesh(ANIMAL_GEOS.sphere, bellyMat);
  belly.scale.set(0.86, 0.72, 1.82);
  belly.position.set(0, -0.22, 0.58);
  upperBody.add(belly);

  // Iconic tiny 2-clawed forelimbs
  const makeTinyArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.78, 0.05, 1.85);
    const arm = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
    arm.scale.set(0.09, 0.52, 0.09);
    arm.rotation.x = 0.72;
    arm.position.set(0, -0.18, 0.18);
    pivot.add(arm);
    for (const c of [-0.04, 0.04]) {
      const claw = new THREE.Mesh(ANIMAL_GEOS.cone, toothMat);
      claw.scale.set(0.025, 0.14, 0.025);
      claw.rotation.x = Math.PI * 0.65;
      claw.position.set(c, -0.34, 0.38);
      pivot.add(claw);
    }
    return pivot;
  };
  const leftArm = makeTinyArm(-1);
  const rightArm = makeTinyArm(1);
  upperBody.add(leftArm, rightArm);

  // Thick muscular neck + massive boxy Tyrannosaurus skull & articulated snapping jaw
  const neck = new THREE.Group();
  neck.position.set(0, 0.72, 2.15);
  neck.rotation.x = 0.24;
  upperBody.add(neck);

  const neckMesh = new THREE.Mesh(ANIMAL_GEOS.cyl, skinMat);
  neckMesh.scale.set(0.58, 1.25, 0.68);
  neckMesh.position.set(0, 0.48, 0.18);
  neckMesh.rotation.x = 0.35;
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.98, 0.45);
  head.rotation.x = -0.24;
  neck.add(head);

  // Upper cranium & broad snout
  const cranium = new THREE.Mesh(ANIMAL_GEOS.box, skinMat);
  cranium.scale.set(0.86, 0.68, 1.05);
  cranium.position.set(0, 0.24, 0.35);
  cranium.castShadow = true;
  head.add(cranium);

  const snout = new THREE.Mesh(ANIMAL_GEOS.box, skinMat);
  snout.scale.set(0.68, 0.56, 1.15);
  snout.position.set(0, 0.18, 1.28);
  snout.castShadow = true;
  head.add(snout);

  const palate = new THREE.Mesh(ANIMAL_GEOS.box, mouthMat);
  palate.scale.set(0.58, 0.08, 1.55);
  palate.position.set(0, -0.06, 1.02);
  head.add(palate);

  // Fierce brow ridges + amber predator eyes + upper serrated teeth
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(ANIMAL_GEOS.box, darkStripeMat);
    brow.scale.set(0.18, 0.16, 0.42);
    brow.position.set(side * 0.42, 0.54, 0.46);
    brow.rotation.z = side * -0.22;
    head.add(brow);

    const eye = new THREE.Mesh(ANIMAL_GEOS.sphere, eyeMat);
    eye.scale.setScalar(0.075);
    eye.position.set(side * 0.44, 0.38, 0.52);
    head.add(eye);

    for (let t = 0; t < 5; t++) {
      const tooth = new THREE.Mesh(ANIMAL_GEOS.cone, toothMat);
      tooth.scale.set(0.042, 0.22, 0.042);
      tooth.rotation.x = Math.PI;
      tooth.position.set(side * 0.28, -0.14, 0.68 + t * 0.26);
      head.add(tooth);
    }
  }

  // Articulated lower jaw (pivots at back of skull)
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.08, 0.18);
  head.add(jaw);

  const lowerJawMesh = new THREE.Mesh(ANIMAL_GEOS.box, bellyMat);
  lowerJawMesh.scale.set(0.58, 0.28, 1.58);
  lowerJawMesh.position.set(0, -0.14, 0.85);
  lowerJawMesh.castShadow = true;
  jaw.add(lowerJawMesh);

  const tongue = new THREE.Mesh(ANIMAL_GEOS.box, mouthMat);
  tongue.scale.set(0.42, 0.1, 1.25);
  tongue.position.set(0, 0.02, 0.82);
  jaw.add(tongue);

  for (const side of [-1, 1]) {
    for (let t = 0; t < 4; t++) {
      const tooth = new THREE.Mesh(ANIMAL_GEOS.cone, toothMat);
      tooth.scale.set(0.036, 0.17, 0.036);
      tooth.position.set(side * 0.24, 0.06, 0.58 + t * 0.28);
      jaw.add(tooth);
    }
  }

  // Heavy horizontal counter-balancing tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.28, -1.55);
  upperBody.add(tail);

  const tailCone = new THREE.Mesh(ANIMAL_GEOS.cone, skinMat);
  tailCone.scale.set(0.76, 4.9, 0.82);
  tailCone.rotation.x = -Math.PI * 0.49;
  tailCone.position.set(0, -0.06, -2.35);
  tailCone.castShadow = true;
  tail.add(tailCone);

  return {
    root,
    pelvis,
    upperBody,
    neck,
    head,
    jaw,
    tail,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
}
