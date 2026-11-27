import * as THREE from 'three';
import { ANIMAL_GEOS } from '../kit/AnimalFactory';
import { getSolidMaterial } from '../kit/MaterialLibrary';

const getGeos = () => ANIMAL_GEOS;

export interface RatRig {
  root: THREE.Group;
  body: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Mesh[];
}

export interface RoachRig {
  root: THREE.Group;
}

export interface CatRig {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Mesh[];
}

export interface PigeonRig {
  root: THREE.Group;
  head: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
}

export interface IguanaRig {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Mesh[];
}

export interface DogRig {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Mesh[];
}

/**
 * Builds a procedural urban rat facing +Z, grounded at y = 0.
 */
export function createRatRig(furHex: number): RatRig {
  const { sphere: sphereGeo, cyl: cylGeo, cone: coneGeo } = getGeos();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = getSolidMaterial(furHex, 0.88);
  const darkFurMat = getSolidMaterial(0x2b2623, 0.9);
  const pinkMat = getSolidMaterial(0xd49b95, 0.78);
  const eyeMat = getSolidMaterial(0x111111, 0.2);

  // Hunched rodent torso
  const torso = new THREE.Mesh(sphereGeo, furMat);
  torso.scale.set(0.055, 0.048, 0.115);
  torso.position.set(0, 0.052, 0);
  body.add(torso);

  // Pointed head & snout
  const head = new THREE.Mesh(coneGeo, furMat);
  head.rotation.x = Math.PI * 0.5;
  head.scale.set(0.036, 0.09, 0.032);
  head.position.set(0, 0.056, 0.125);
  body.add(head);

  const nose = new THREE.Mesh(sphereGeo, pinkMat);
  nose.scale.set(0.011, 0.01, 0.011);
  nose.position.set(0, 0.056, 0.17);
  body.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(sphereGeo, pinkMat);
    ear.scale.set(0.018, 0.022, 0.008);
    ear.position.set(side * 0.028, 0.082, 0.088);
    body.add(ear);

    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.007, 0.007, 0.007);
    eye.position.set(side * 0.022, 0.068, 0.122);
    body.add(eye);
  }

  // 4 short legs
  const legs: THREE.Mesh[] = [];
  for (const sz of [0.055, -0.055]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(cylGeo, darkFurMat);
      leg.scale.set(0.012, 0.036, 0.012);
      leg.position.set(sx * 0.034, 0.018, sz);
      body.add(leg);
      legs.push(leg);
    }
  }

  // Long tapered pink-grey tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.04, -0.105);
  const tailMesh = new THREE.Mesh(coneGeo, pinkMat);
  tailMesh.rotation.x = -Math.PI * 0.52;
  tailMesh.scale.set(0.011, 0.19, 0.011);
  tailMesh.position.set(0, -0.008, -0.095);
  tail.add(tailMesh);
  body.add(tail);

  return { root, body, tail, legs };
}

/**
 * Builds a small, glossy dark-brown cockroach/beetle facing +Z, grounded at y = 0.01.
 */
export function createRoachRig(): RoachRig {
  const { sphere: sphereGeo, cyl: cylGeo } = getGeos();
  const root = new THREE.Group();
  const shellMat = getSolidMaterial(0x2d1a0f, 0.35, 0.15);
  const legMat = getSolidMaterial(0x1b1009, 0.65);

  const shell = new THREE.Mesh(sphereGeo, shellMat);
  shell.scale.set(0.024, 0.011, 0.046);
  shell.position.set(0, 0.014, 0);
  root.add(shell);

  for (const side of [-1, 1]) {
    const ant = new THREE.Mesh(cylGeo, legMat);
    ant.scale.set(0.0025, 0.045, 0.0025);
    ant.rotation.x = Math.PI * 0.44;
    ant.rotation.z = side * 0.35;
    ant.position.set(side * 0.014, 0.018, 0.052);
    root.add(ant);
  }

  return { root };
}

/**
 * Builds a procedural stray cat (seated or standing/prowling) facing +Z, grounded at y = 0.
 */
export function createCatRig(coatHex: number, accentHex: number, seated: boolean): CatRig {
  const { sphere: sphereGeo, cyl: cylGeo, cone: coneGeo } = getGeos();
  const root = new THREE.Group();
  const coatMat = getSolidMaterial(coatHex, 0.84);
  const accentMat = getSolidMaterial(accentHex, 0.86);
  const eyeMat = getSolidMaterial(0xd9f99d, 0.25);
  const noseMat = getSolidMaterial(0xd48b84, 0.65);

  const legs: THREE.Mesh[] = [];
  const head = new THREE.Group();
  const tail = new THREE.Group();

  if (seated) {
    // Seated upright cat silhouette
    const haunch = new THREE.Mesh(sphereGeo, coatMat);
    haunch.scale.set(0.115, 0.14, 0.13);
    haunch.position.set(0, 0.13, -0.04);
    root.add(haunch);

    const chest = new THREE.Mesh(sphereGeo, accentMat);
    chest.scale.set(0.095, 0.15, 0.105);
    chest.position.set(0, 0.23, 0.03);
    chest.rotation.x = 0.18;
    root.add(chest);

    for (const sx of [-1, 1]) {
      const fLeg = new THREE.Mesh(cylGeo, accentMat);
      fLeg.scale.set(0.026, 0.21, 0.026);
      fLeg.position.set(sx * 0.048, 0.105, 0.09);
      root.add(fLeg);
      legs.push(fLeg);
    }

    head.position.set(0, 0.38, 0.075);
    tail.position.set(0, 0.07, -0.14);
    const tailSeg = new THREE.Mesh(cylGeo, coatMat);
    tailSeg.rotation.x = Math.PI * 0.42;
    tailSeg.rotation.z = 0.38;
    tailSeg.scale.set(0.022, 0.26, 0.022);
    tailSeg.position.set(0.055, 0.03, -0.1);
    tail.add(tailSeg);
  } else {
    // Standing/prowling cat
    const torso = new THREE.Mesh(sphereGeo, coatMat);
    torso.scale.set(0.095, 0.095, 0.22);
    torso.position.set(0, 0.24, 0);
    root.add(torso);

    const belly = new THREE.Mesh(sphereGeo, accentMat);
    belly.scale.set(0.075, 0.06, 0.15);
    belly.position.set(0, 0.205, 0.03);
    root.add(belly);

    for (const sz of [0.13, -0.13]) {
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(cylGeo, sz > 0 ? accentMat : coatMat);
        leg.scale.set(0.024, 0.21, 0.024);
        leg.position.set(sx * 0.058, 0.105, sz);
        root.add(leg);
        legs.push(leg);
      }
    }

    head.position.set(0, 0.31, 0.21);
    tail.position.set(0, 0.27, -0.19);
    const tailSeg = new THREE.Mesh(cylGeo, coatMat);
    tailSeg.rotation.x = -0.55;
    tailSeg.scale.set(0.02, 0.28, 0.02);
    tailSeg.position.set(0, 0.11, -0.09);
    tail.add(tailSeg);
  }

  // Sculpted feline head
  const skull = new THREE.Mesh(sphereGeo, coatMat);
  skull.scale.set(0.078, 0.072, 0.078);
  head.add(skull);

  const muzzle = new THREE.Mesh(sphereGeo, accentMat);
  muzzle.scale.set(0.042, 0.03, 0.04);
  muzzle.position.set(0, -0.018, 0.064);
  head.add(muzzle);

  const nose = new THREE.Mesh(sphereGeo, noseMat);
  nose.scale.set(0.013, 0.01, 0.01);
  nose.position.set(0, -0.008, 0.098);
  head.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(coneGeo, coatMat);
    ear.scale.set(0.028, 0.062, 0.022);
    ear.position.set(side * 0.048, 0.075, 0.005);
    ear.rotation.z = side * -0.18;
    head.add(ear);

    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.013, 0.014, 0.01);
    eye.position.set(side * 0.032, 0.014, 0.068);
    head.add(eye);
  }

  root.add(head, tail);
  return { root, head, tail, legs };
}

/**
 * Builds a city pigeon with articulated flapping wings & bobbing head, facing +Z.
 */
export function createPigeonRig(variant: number): PigeonRig {
  const { sphere: sphereGeo, cyl: cylGeo, cone: coneGeo, box: boxGeo } = getGeos();
  const root = new THREE.Group();
  const bodyHex = variant % 3 === 0 ? 0x6f7a85 : variant % 3 === 1 ? 0x848c94 : 0x56606b;
  const wingHex = variant % 2 === 0 ? 0x4b5563 : 0x3f4752;
  const bodyMat = getSolidMaterial(bodyHex, 0.78);
  const wingMat = getSolidMaterial(wingHex, 0.76);
  const neckMat = getSolidMaterial(0x2f6e5c, 0.52, 0.25); // Iridescent green-teal neck
  const beakMat = getSolidMaterial(0xd4a64a, 0.5);
  const footMat = getSolidMaterial(0xc96256, 0.72);

  // Plump pigeon body
  const torso = new THREE.Mesh(sphereGeo, bodyMat);
  torso.scale.set(0.068, 0.065, 0.115);
  torso.position.set(0, 0.115, 0);
  torso.rotation.x = -0.22;
  root.add(torso);

  // Tail feathers
  const tail = new THREE.Mesh(boxGeo, wingMat);
  tail.scale.set(0.065, 0.016, 0.11);
  tail.position.set(0, 0.088, -0.125);
  tail.rotation.x = -0.25;
  root.add(tail);

  // Two thin red-pink legs
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(cylGeo, footMat);
    leg.scale.set(0.008, 0.075, 0.008);
    leg.position.set(sx * 0.026, 0.038, 0.005);
    root.add(leg);
  }

  // Articulated wings (folded against body on ground, spread out during flight)
  const makeWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.058, 0.135, 0.015);
    const blade = new THREE.Mesh(boxGeo, wingMat);
    blade.scale.set(0.18, 0.014, 0.12);
    blade.position.set(side * 0.085, 0, -0.025);
    pivot.add(blade);
    return pivot;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  root.add(leftWing, rightWing);

  // Bobbing head + iridescent neck + beak
  const head = new THREE.Group();
  head.position.set(0, 0.165, 0.085);
  const neck = new THREE.Mesh(cylGeo, neckMat);
  neck.scale.set(0.032, 0.055, 0.032);
  neck.position.set(0, 0.015, 0);
  const skull = new THREE.Mesh(sphereGeo, bodyMat);
  skull.scale.set(0.032, 0.032, 0.036);
  skull.position.set(0, 0.05, 0.008);
  const beak = new THREE.Mesh(coneGeo, beakMat);
  beak.rotation.x = Math.PI * 0.5;
  beak.scale.set(0.012, 0.036, 0.011);
  beak.position.set(0, 0.045, 0.048);
  head.add(neck, skull, beak);
  root.add(head);

  return { root, head, leftWing, rightWing };
}

/**
 * Builds a Miami Green Iguana with dorsal crest and long tapered tail, facing +Z, grounded at y = 0.
 */
export function createIguanaRig(scale = 1.0): IguanaRig {
  const { sphere: sphereGeo, cyl: cylGeo, cone: coneGeo, box: boxGeo } = getGeos();
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const skinMat = getSolidMaterial(0x3f8f29, 0.72);
  const bellyMat = getSolidMaterial(0x6ea844, 0.78);
  const crestMat = getSolidMaterial(0x285c1b, 0.8);
  const eyeMat = getSolidMaterial(0x141414, 0.2);

  // Reptile torso
  const torso = new THREE.Mesh(sphereGeo, skinMat);
  torso.scale.set(0.072, 0.055, 0.22);
  torso.position.set(0, 0.075, 0);
  root.add(torso);

  // Dorsal spiny crest ridge along back
  const crest = new THREE.Mesh(boxGeo, crestMat);
  crest.scale.set(0.014, 0.032, 0.34);
  crest.position.set(0, 0.125, -0.02);
  root.add(crest);

  // 4 splayed lizard legs
  const legs: THREE.Mesh[] = [];
  for (const sz of [0.13, -0.13]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(cylGeo, bellyMat);
      leg.scale.set(0.018, 0.088, 0.018);
      leg.position.set(sx * 0.082, 0.04, sz);
      leg.rotation.z = sx * 0.52;
      root.add(leg);
      legs.push(leg);
    }
  }

  // Head + dewlap throat flap
  const head = new THREE.Group();
  head.position.set(0, 0.095, 0.22);
  const snout = new THREE.Mesh(coneGeo, skinMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.scale.set(0.048, 0.13, 0.038);
  snout.position.set(0, 0, 0.055);
  const dewlap = new THREE.Mesh(sphereGeo, bellyMat);
  dewlap.scale.set(0.016, 0.044, 0.046);
  dewlap.position.set(0, -0.042, 0.022);
  head.add(snout, dewlap);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.009, 0.009, 0.009);
    eye.position.set(side * 0.032, 0.015, 0.048);
    head.add(eye);
  }
  root.add(head);

  // Long sweeping green-banded tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.068, -0.2);
  const tailMesh = new THREE.Mesh(coneGeo, skinMat);
  tailMesh.rotation.x = -Math.PI * 0.5;
  tailMesh.scale.set(0.044, 0.54, 0.038);
  tailMesh.position.set(0, -0.012, -0.27);
  tail.add(tailMesh);
  root.add(tail);

  return { root, head, tail, legs };
}

/**
 * Builds a friendly scruffy coastal stray dog facing +Z, grounded at y = 0.
 */
export function createDogRig(coatHex: number, collarHex: number, lyingDown: boolean): DogRig {
  const { sphere: sphereGeo, cyl: cylGeo, box: boxGeo } = getGeos();
  const root = new THREE.Group();
  const coatMat = getSolidMaterial(coatHex, 0.86);
  const earMat = getSolidMaterial(0x4a311e, 0.88);
  const collarMat = getSolidMaterial(collarHex, 0.55);
  const noseMat = getSolidMaterial(0x161414, 0.35);

  const legs: THREE.Mesh[] = [];
  const head = new THREE.Group();
  const tail = new THREE.Group();

  if (lyingDown) {
    const torso = new THREE.Mesh(sphereGeo, coatMat);
    torso.scale.set(0.18, 0.145, 0.34);
    torso.position.set(0, 0.145, 0);
    root.add(torso);

    for (const sx of [-1, 1]) {
      const paw = new THREE.Mesh(cylGeo, coatMat);
      paw.rotation.x = Math.PI * 0.5;
      paw.scale.set(0.042, 0.24, 0.042);
      paw.position.set(sx * 0.11, 0.045, 0.28);
      root.add(paw);
      legs.push(paw);
    }

    head.position.set(0, 0.27, 0.29);
    tail.position.set(0, 0.12, -0.32);
    const tailMesh = new THREE.Mesh(cylGeo, coatMat);
    tailMesh.rotation.x = Math.PI * 0.44;
    tailMesh.scale.set(0.03, 0.28, 0.03);
    tailMesh.position.set(0, 0.02, -0.13);
    tail.add(tailMesh);
  } else {
    const torso = new THREE.Mesh(sphereGeo, coatMat);
    torso.scale.set(0.16, 0.165, 0.35);
    torso.position.set(0, 0.43, 0);
    root.add(torso);

    const collar = new THREE.Mesh(cylGeo, collarMat);
    collar.rotation.x = 0.45;
    collar.scale.set(0.115, 0.055, 0.115);
    collar.position.set(0, 0.51, 0.27);
    root.add(collar);

    for (const sz of [0.21, -0.21]) {
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(cylGeo, coatMat);
        leg.scale.set(0.042, 0.35, 0.042);
        leg.position.set(sx * 0.095, 0.175, sz);
        root.add(leg);
        legs.push(leg);
      }
    }

    head.position.set(0, 0.56, 0.34);
    tail.position.set(0, 0.49, -0.32);
    const tailMesh = new THREE.Mesh(cylGeo, coatMat);
    tailMesh.rotation.x = -0.68;
    tailMesh.scale.set(0.03, 0.29, 0.03);
    tailMesh.position.set(0, 0.11, -0.09);
    tail.add(tailMesh);
  }

  // Dog head with muzzle, nose & floppy ears
  const skull = new THREE.Mesh(sphereGeo, coatMat);
  skull.scale.set(0.11, 0.105, 0.125);
  head.add(skull);

  const snout = new THREE.Mesh(boxGeo, coatMat);
  snout.scale.set(0.095, 0.075, 0.135);
  snout.position.set(0, -0.022, 0.12);
  head.add(snout);

  const nose = new THREE.Mesh(sphereGeo, noseMat);
  nose.scale.set(0.026, 0.02, 0.02);
  nose.position.set(0, 0.002, 0.19);
  head.add(nose);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(boxGeo, earMat);
    ear.scale.set(0.032, 0.115, 0.075);
    ear.position.set(side * 0.108, -0.008, -0.01);
    ear.rotation.z = side * 0.22;
    head.add(ear);

    const eye = new THREE.Mesh(sphereGeo, noseMat);
    eye.scale.set(0.015, 0.015, 0.012);
    eye.position.set(side * 0.052, 0.028, 0.095);
    head.add(eye);
  }

  root.add(head, tail);
  return { root, head, tail, legs };
}
