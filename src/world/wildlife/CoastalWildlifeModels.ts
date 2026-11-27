import * as THREE from 'three';
import { ANIMAL_GEOS } from '../kit/AnimalFactory';
import { getSolidMaterial } from '../kit/MaterialLibrary';

const getGeos = () => ANIMAL_GEOS;

export interface CrabRig {
  root: THREE.Group;
  leftClaw: THREE.Group;
  rightClaw: THREE.Group;
  legs: THREE.Mesh[];
}

export interface PelicanRig {
  root: THREE.Group;
  head: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
}

export interface SeaTurtleRig {
  root: THREE.Group;
  head: THREE.Group;
  frontLeftFlipper: THREE.Group;
  frontRightFlipper: THREE.Group;
  rearLeftFlipper: THREE.Group;
  rearRightFlipper: THREE.Group;
}

export interface SharkFinRig {
  root: THREE.Group;
  body: THREE.Group;
  wake: THREE.Mesh;
}

export interface DolphinRig {
  root: THREE.Group;
  tail: THREE.Group;
}

/**
 * Builds a procedural coastal sand crab facing +Z (scuttles sideways along local ±X), grounded at y = 0.
 */
export function createCrabRig(shellHex: number): CrabRig {
  const { sphere: sphereGeo, cyl: cylGeo } = getGeos();
  const root = new THREE.Group();
  const shellMat = getSolidMaterial(shellHex, 0.55, 0.08);
  const legMat = getSolidMaterial(0xd97745, 0.68);
  const eyeMat = getSolidMaterial(0x111111, 0.15);

  // Flattened wide carapace
  const carapace = new THREE.Mesh(sphereGeo, shellMat);
  carapace.scale.set(0.088, 0.036, 0.068);
  carapace.position.set(0, 0.048, 0);
  root.add(carapace);

  // Stalk eyes
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(cylGeo, legMat);
    stalk.scale.set(0.005, 0.028, 0.005);
    stalk.position.set(side * 0.028, 0.072, 0.056);
    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.008, 0.008, 0.008);
    eye.position.set(side * 0.028, 0.088, 0.058);
    root.add(stalk, eye);
  }

  // Two front pincer claws
  const makeClaw = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.068, 0.048, 0.052);
    const arm = new THREE.Mesh(cylGeo, legMat);
    arm.rotation.x = Math.PI * 0.5;
    arm.rotation.z = side * -0.45;
    arm.scale.set(0.011, 0.065, 0.011);
    arm.position.set(side * 0.02, 0, 0.025);
    const pincer = new THREE.Mesh(sphereGeo, shellMat);
    pincer.scale.set(0.022, 0.016, 0.032);
    pincer.position.set(side * 0.032, 0.004, 0.062);
    pivot.add(arm, pincer);
    return pivot;
  };
  const leftClaw = makeClaw(-1);
  const rightClaw = makeClaw(1);
  root.add(leftClaw, rightClaw);

  // 6 articulated walking legs (3 per side)
  const legs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const leg = new THREE.Mesh(cylGeo, legMat);
      leg.scale.set(0.007, 0.078, 0.007);
      leg.position.set(side * 0.098, 0.03, 0.025 - j * 0.03);
      leg.rotation.z = side * 0.85;
      root.add(leg);
      legs.push(leg);
    }
  }

  return { root, leftClaw, rightClaw, legs };
}

/**
 * Builds a perched Florida brown/white coastal pelican facing +Z, grounded at y = 0.
 */
export function createPelicanRig(): PelicanRig {
  const { sphere: sphereGeo, cyl: cylGeo, cone: coneGeo, box: boxGeo } = getGeos();
  const root = new THREE.Group();
  const bodyMat = getSolidMaterial(0xdcd8cf, 0.78);
  const wingMat = getSolidMaterial(0x6d6860, 0.82);
  const neckMat = getSolidMaterial(0xf3efe6, 0.76);
  const crownMat = getSolidMaterial(0xe5c458, 0.72);
  const beakMat = getSolidMaterial(0xd99b38, 0.52);
  const pouchMat = getSolidMaterial(0x8e725c, 0.74);
  const footMat = getSolidMaterial(0x5a5248, 0.8);
  const eyeMat = getSolidMaterial(0x141414, 0.2);

  // Webbed feet & short legs perched on railing
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(cylGeo, footMat);
    leg.scale.set(0.018, 0.14, 0.018);
    leg.position.set(side * 0.055, 0.07, 0);
    const foot = new THREE.Mesh(boxGeo, footMat);
    foot.scale.set(0.06, 0.015, 0.085);
    foot.position.set(side * 0.055, 0.008, 0.02);
    root.add(leg, foot);
  }

  // Plump perched body
  const torso = new THREE.Mesh(sphereGeo, bodyMat);
  torso.scale.set(0.145, 0.165, 0.24);
  torso.position.set(0, 0.27, -0.02);
  torso.rotation.x = -0.28;
  root.add(torso);

  // Tail feathers
  const tail = new THREE.Mesh(boxGeo, wingMat);
  tail.scale.set(0.12, 0.028, 0.16);
  tail.position.set(0, 0.2, -0.25);
  tail.rotation.x = -0.45;
  root.add(tail);

  // Articulated folded wings (can stretch out occasionally)
  const makeWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.13, 0.31, 0.01);
    const blade = new THREE.Mesh(sphereGeo, wingMat);
    blade.scale.set(0.045, 0.12, 0.24);
    blade.position.set(side * 0.02, -0.04, -0.06);
    blade.rotation.x = -0.25;
    pivot.add(blade);
    return pivot;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  root.add(leftWing, rightWing);

  // Curved neck, head, long bill & iconic gular throat pouch
  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.11);

  const neck = new THREE.Mesh(cylGeo, neckMat);
  neck.scale.set(0.048, 0.2, 0.052);
  neck.position.set(0, 0.06, -0.015);
  neck.rotation.x = 0.22;
  head.add(neck);

  const skull = new THREE.Mesh(sphereGeo, crownMat);
  skull.scale.set(0.064, 0.058, 0.074);
  skull.position.set(0, 0.175, 0.01);
  head.add(skull);

  const upperBill = new THREE.Mesh(coneGeo, beakMat);
  upperBill.rotation.x = Math.PI * 0.56;
  upperBill.scale.set(0.026, 0.32, 0.02);
  upperBill.position.set(0, 0.155, 0.21);
  head.add(upperBill);

  const pouch = new THREE.Mesh(sphereGeo, pouchMat);
  pouch.scale.set(0.032, 0.052, 0.145);
  pouch.position.set(0, 0.112, 0.165);
  pouch.rotation.x = 0.2;
  head.add(pouch);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.011, 0.011, 0.011);
    eye.position.set(side * 0.054, 0.185, 0.036);
    head.add(eye);
  }

  root.add(head);
  return { root, head, leftWing, rightWing };
}

/**
 * Builds a coastal sea turtle facing +Z, grounded at y = 0.
 */
export function createSeaTurtleRig(): SeaTurtleRig {
  const { sphere: sphereGeo, cyl: cylGeo } = getGeos();
  const root = new THREE.Group();
  const shellMat = getSolidMaterial(0x3a4d2c, 0.72);
  const ridgeMat = getSolidMaterial(0x55693c, 0.78);
  const skinMat = getSolidMaterial(0x6e7b4b, 0.76);
  const eyeMat = getSolidMaterial(0x111111, 0.2);

  // Domed carapace
  const shell = new THREE.Mesh(sphereGeo, shellMat);
  shell.scale.set(0.32, 0.14, 0.42);
  shell.position.set(0, 0.14, 0);
  root.add(shell);

  const crest = new THREE.Mesh(sphereGeo, ridgeMat);
  crest.scale.set(0.22, 0.09, 0.31);
  crest.position.set(0, 0.19, 0);
  root.add(crest);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.12, 0.42);
  const neck = new THREE.Mesh(cylGeo, skinMat);
  neck.rotation.x = Math.PI * 0.46;
  neck.scale.set(0.058, 0.14, 0.052);
  neck.position.set(0, 0, 0.05);
  const skull = new THREE.Mesh(sphereGeo, skinMat);
  skull.scale.set(0.072, 0.058, 0.092);
  skull.position.set(0, 0.015, 0.14);
  head.add(neck, skull);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(sphereGeo, eyeMat);
    eye.scale.set(0.014, 0.014, 0.014);
    eye.position.set(side * 0.06, 0.028, 0.175);
    head.add(eye);
  }
  root.add(head);

  // 4 Paddle flippers
  const makeFlipper = (side: -1 | 1, isFront: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (isFront ? 0.28 : 0.2), 0.08, isFront ? 0.22 : -0.32);
    const paddle = new THREE.Mesh(sphereGeo, skinMat);
    const len = isFront ? 0.26 : 0.16;
    const wid = isFront ? 0.085 : 0.065;
    paddle.scale.set(len, 0.025, wid);
    paddle.position.set(side * (len * 0.72), -0.02, isFront ? 0.04 : -0.06);
    paddle.rotation.y = side * (isFront ? -0.35 : 0.5);
    pivot.add(paddle);
    return pivot;
  };
  const frontLeftFlipper = makeFlipper(-1, true);
  const frontRightFlipper = makeFlipper(1, true);
  const rearLeftFlipper = makeFlipper(-1, false);
  const rearRightFlipper = makeFlipper(1, false);
  root.add(frontLeftFlipper, frontRightFlipper, rearLeftFlipper, rearRightFlipper);

  return { root, head, frontLeftFlipper, frontRightFlipper, rearLeftFlipper, rearRightFlipper };
}

/**
 * Builds a menacing coastal shark dorsal fin + tail fin tip + subtle surface wake ring, facing +Z.
 */
export function createSharkFinRig(scale = 1.0): SharkFinRig {
  const { sphere: sphereGeo, cone: coneGeo } = getGeos();
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const body = new THREE.Group();
  root.add(body);

  const finMat = getSolidMaterial(0x36414d, 0.35, 0.18);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xd8f1f8,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  // Swept-back triangular dorsal fin
  const dorsal = new THREE.Mesh(coneGeo, finMat);
  dorsal.scale.set(0.065, 0.68, 0.34);
  dorsal.rotation.x = -0.32;
  dorsal.position.set(0, 0.26, 0.15);
  body.add(dorsal);

  // Subtle dark submerged back ridge just under the waterline
  const backRidge = new THREE.Mesh(sphereGeo, finMat);
  backRidge.scale.set(0.22, 0.16, 1.05);
  backRidge.position.set(0, -0.08, 0);
  body.add(backRidge);

  // Upper caudal tail tip trailing behind
  const tailTip = new THREE.Mesh(coneGeo, finMat);
  tailTip.scale.set(0.04, 0.42, 0.2);
  tailTip.rotation.x = -0.45;
  tailTip.position.set(0, 0.12, -1.25);
  body.add(tailTip);

  // Subtle whitewater wake oval slightly above water surface (no Z-fighting)
  const wake = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.42, 16), wakeMat);
  wake.rotation.x = -Math.PI * 0.5;
  wake.scale.set(0.65, 2.2, 1);
  wake.position.set(0, 0.04, -0.2);
  root.add(wake);

  return { root, body, wake };
}

/**
 * Builds a sleek Atlantic bottlenose dolphin facing +Z for ocean leaping arcs.
 */
export function createDolphinRig(scale = 1.0): DolphinRig {
  const { sphere: sphereGeo, cone: coneGeo, box: boxGeo } = getGeos();
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const backMat = getSolidMaterial(0x526b82, 0.28, 0.15);
  const bellyMat = getSolidMaterial(0xbcd0de, 0.32, 0.1);

  // Streamlined fuselage torso
  const torso = new THREE.Mesh(sphereGeo, backMat);
  torso.scale.set(0.26, 0.28, 1.05);
  root.add(torso);

  const belly = new THREE.Mesh(sphereGeo, bellyMat);
  belly.scale.set(0.21, 0.16, 0.86);
  belly.position.set(0, -0.11, 0.08);
  root.add(belly);

  // Bottlenose rostrum
  const snout = new THREE.Mesh(coneGeo, backMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.scale.set(0.11, 0.48, 0.09);
  snout.position.set(0, -0.03, 1.12);
  root.add(snout);

  // Curved dorsal fin
  const dorsal = new THREE.Mesh(coneGeo, backMat);
  dorsal.scale.set(0.055, 0.36, 0.22);
  dorsal.rotation.x = -0.42;
  dorsal.position.set(0, 0.34, -0.08);
  root.add(dorsal);

  // Pectoral flippers
  for (const side of [-1, 1]) {
    const flipper = new THREE.Mesh(boxGeo, backMat);
    flipper.scale.set(0.42, 0.04, 0.18);
    flipper.position.set(side * 0.32, -0.1, 0.22);
    flipper.rotation.z = side * -0.45;
    flipper.rotation.y = side * -0.35;
    root.add(flipper);
  }

  // Articulated tail peduncle + horizontal fluke
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.92);
  const peduncle = new THREE.Mesh(coneGeo, backMat);
  peduncle.rotation.x = -Math.PI * 0.5;
  peduncle.scale.set(0.16, 0.72, 0.15);
  peduncle.position.set(0, 0, -0.32);
  const fluke = new THREE.Mesh(boxGeo, backMat);
  fluke.scale.set(0.68, 0.04, 0.26);
  fluke.position.set(0, 0, -0.66);
  tail.add(peduncle, fluke);
  root.add(tail);

  return { root, tail };
}
