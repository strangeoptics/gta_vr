import * as THREE from 'three';
import { createCanvas, getCachedTexture } from '../world/kit/MaterialLibrary';
import type { BuiltCar } from './CarBuilder';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

let cachedPoliceWheelGeos: { wheelGeo: THREE.CylinderGeometry; hubGeo: THREE.CylinderGeometry } | null = null;

function getPoliceWheelGeometries(): { wheelGeo: THREE.CylinderGeometry; hubGeo: THREE.CylinderGeometry } {
  if (!cachedPoliceWheelGeos) {
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.26, 10);
    hubGeo.rotateZ(Math.PI * 0.5);
    cachedPoliceWheelGeos = { wheelGeo, hubGeo };
  }
  return cachedPoliceWheelGeos;
}

function getDoorDecalTexture(unitNumber: string): THREE.CanvasTexture {
  return getCachedTexture(`pcpd-door-${unitNumber}`, () => {
    const [canvas, ctx] = createCanvas(256, 96);
    // Crisp 80s Miami white door base
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 256, 96);

    // Classic 80s turquoise & navy side patrol stripes
    ctx.fillStyle = '#1b2b48';
    ctx.fillRect(0, 14, 256, 12);
    ctx.fillStyle = '#16c9b8';
    ctx.fillRect(0, 28, 256, 7);

    // PCPD badge text
    ctx.fillStyle = '#14213d';
    ctx.font = 'bold 28px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PCPD', 128, 56);

    ctx.fillStyle = '#1b2b48';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.fillText(`PALM CITY POLICE · ${unitNumber}`, 128, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Builds a 100% procedural 1980s American police cruiser ("PCPD Cruiser '86").
 * Uses emissive-only red/blue roof lightbar (emissiveIntensity > 1.0 for bloom,
 * zero extra Three.js lights).
 */
export function buildPoliceCruiser(unitNumber = '86-01'): BuiltCar {
  const root = new THREE.Group();
  root.name = `PoliceCruiser-${unitNumber}`;

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.24,
    metalness: 0.35,
    envMapIntensity: 1.2,
  });

  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x182640,
    roughness: 0.3,
    metalness: 0.42,
    envMapIntensity: 1.1,
  });

  const tealStripeMat = new THREE.MeshStandardMaterial({
    color: 0x16c9b8,
    roughness: 0.32,
    metalness: 0.25,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161820,
    roughness: 0.72,
    metalness: 0.25,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.9,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x151e30,
    roughness: 0.1,
    metalness: 0.82,
    envMapIntensity: 1.5,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16161b,
    roughness: 0.9,
    metalness: 0.04,
  });

  const doorDecalMat = new THREE.MeshStandardMaterial({
    map: getDoorDecalTexture(unitNumber),
    roughness: 0.28,
    metalness: 0.25,
  });

  // Bloom-enabled thin light sources (> 1.0 emissiveIntensity)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4a8,
    emissiveIntensity: 1.65,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xff1e42,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  const redLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2442,
    emissive: 0xff1838,
    emissiveIntensity: 0.2,
    roughness: 0.15,
  });

  const blueLightMat = new THREE.MeshStandardMaterial({
    color: 0x2692ff,
    emissive: 0x1a82ff,
    emissiveIntensity: 0.2,
    roughness: 0.15,
  });

  // Lower boxy 80s sedan chassis with recessed hollow patrol cabin (z = -0.80..+0.84, y = 0.36..0.84)
  const frontBay = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 1.48), whiteMat);
  frontBay.position.set(0, 0.56, 1.585);
  frontBay.castShadow = true;
  frontBay.receiveShadow = true;
  root.add(frontBay);

  const rearTrunk = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 1.52), whiteMat);
  rearTrunk.position.set(0, 0.56, -1.565);
  rearTrunk.castShadow = true;
  rearTrunk.receiveShadow = true;
  root.add(rearTrunk);

  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.10, 1.68), darkMat);
  cabinFloor.position.set(0, 0.33, 0.02);
  root.add(cabinFloor);

  for (const side of [-1, 1]) {
    const doorWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 1.68), whiteMat);
    doorWall.position.set(side * 0.91, 0.60, 0.02);
    doorWall.castShadow = true;
    doorWall.receiveShadow = true;
    root.add(doorWall);
  }

  // Realistic 1986 PCPD Patrol Interior (dash, CB radio/radar, vinyl seats, prisoner cage & slim A-pillars)
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'PCPD-Interior';
  root.add(interiorGroup);

  const dispatchScreenMat = new THREE.MeshStandardMaterial({
    color: 0x16c9b8,
    emissive: 0x0d9488,
    emissiveIntensity: 0.32,
    roughness: 0.3,
  });
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.08, 0.30), darkMat);
  dashUpper.position.set(0, 0.80, 0.72);
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 0.18), darkMat);
  dashLower.position.set(0, 0.69, 0.76);
  const patrolConsole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.86), darkMat);
  patrolConsole.position.set(0, 0.51, 0.28);
  const cbRadio = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.16), navyMat);
  cbRadio.position.set(0, 0.69, 0.46);
  const mdtScreen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.02), dispatchScreenMat);
  mdtScreen.position.set(-0.08, 0.79, 0.58);
  mdtScreen.rotation.y = 0.28;
  interiorGroup.add(dashUpper, dashLower, patrolConsole, cbRadio, mdtScreen);

  // Patrol bucket seats + slim windshield A-pillars + rear prisoner partition bars
  for (const sx of [-0.42, 0.42]) {
    const cush = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.46), navyMat);
    cush.position.set(sx, 0.43, -0.06);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.10), navyMat);
    back.position.set(sx, 0.70, -0.32);
    back.rotation.x = -0.18;
    interiorGroup.add(cush, back);
  }
  for (const sx of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.06), navyMat);
    aPillar.position.set(sx * 0.84, 1.09, 0.86);
    aPillar.rotation.x = 0.24;
    interiorGroup.add(aPillar);
  }
  // Classic metal prisoner partition divider behind front seats
  const cageRail = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.04, 0.04), darkMat);
  cageRail.position.set(0, 0.86, -0.58);
  interiorGroup.add(cageRail);
  for (let b = -3; b <= 3; b++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.46, 6), chromeMat);
    bar.position.set(b * 0.22, 1.09, -0.58);
    interiorGroup.add(bar);
  }

  // Dark underbody rocker skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 4.56), darkMat);
  skirt.position.set(0, 0.24, 0);
  root.add(skirt);

  // Navy hood & trunk center accents (classic 80s patrol two-tone)
  const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.04, 1.42), navyMat);
  hoodPanel.position.set(0, 0.85, 1.52);
  root.add(hoodPanel);

  const trunkPanel = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.04, 1.05), navyMat);
  trunkPanel.position.set(0, 0.85, -1.72);
  root.add(trunkPanel);

  // Side PCPD door panels (offset 0.022m outside lowerBody to prevent Z-fighting at distance)
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.46), doorDecalMat);
    decal.position.set(side * 0.982, 0.57, 0.02);
    decal.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    root.add(decal);

    // Front/rear teal accent strip continuing along fenders
    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 1.25), tealStripeMat);
    frontStrip.position.set(side * 0.972, 0.64, 1.62);
    root.add(frontStrip);

    const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 1.25), tealStripeMat);
    rearStrip.position.set(side * 0.972, 0.64, -1.62);
    root.add(rearStrip);
  }

  // Boxy 80s cabin greenhouse + navy roof
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.52, 2.08), glassMat);
  cabin.position.set(0, 1.1, -0.15);
  cabin.castShadow = true;
  root.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 2.12), navyMat);
  roof.position.set(0, 1.38, -0.15);
  roof.castShadow = true;
  root.add(roof);

  // Roof lightbar assembly (classic 1980s rectangular AeroDynic bar)
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.28), darkMat);
  barBase.position.set(0, 1.45, -0.05);
  root.add(barBase);

  const barCenter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.26), chromeMat);
  barCenter.position.set(0, 1.52, -0.05);
  root.add(barCenter);

  const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.25), redLightMat);
  redPod.position.set(-0.39, 1.52, -0.05);
  root.add(redPod);

  const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.25), blueLightMat);
  bluePod.position.set(0.39, 1.52, -0.05);
  root.add(bluePod);

  // Chrome bumpers & front steel push-bar (ram bar)
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.14, 0.16), chromeMat);
  frontBumper.position.set(0, 0.36, 2.36);
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.14, 0.16), chromeMat);
  rearBumper.position.set(0, 0.36, -2.36);
  root.add(rearBumper);

  for (const sx of [-0.46, 0.46]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.12), darkMat);
    upright.position.set(sx, 0.56, 2.42);
    root.add(upright);
  }
  const pushCross = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.07, 0.08), darkMat);
  pushCross.position.set(0, 0.68, 2.45);
  root.add(pushCross);

  // Front grille + headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.06), chromeMat);
  grille.position.set(0, 0.58, 2.34);
  root.add(grille);

  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), headlightMat);
    hl.position.set(sx, 0.58, 2.34);
    root.add(hl);
  }

  // Rear taillight bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.06), taillightMat);
  tailBar.position.set(0, 0.6, -2.34);
  root.add(tailBar);

  // 4 steelie police wheels with chrome hubcaps
  const { wheelGeo, hubGeo } = getPoliceWheelGeometries();
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -0.92, z: 1.46, front: true },
    { x: 0.92, z: 1.46, front: true },
    { x: -0.92, z: -1.42, front: false },
    { x: 0.92, z: -1.42, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, 0.35, (spinGroup) => {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(tire, hub);
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    redLightMat,
    blueLightMat,
    headlightMat,
    taillightMat,
    primaryPaintMat: whiteMat,
    secondaryPaintMat: navyMat,
    vrCockpitHidden: [cabin, roof, barBase, barCenter, redPod, bluePod],
    vrCockpitOffset: { fwd: 0.46, left: 0.42, y: 0.86 },
  };
}
