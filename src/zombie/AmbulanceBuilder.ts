import * as THREE from 'three';
import { createCanvas, getCachedTexture } from '../world/kit/MaterialLibrary';
import type { BuiltCar } from '../vehicles/CarBuilder';
import { attachWheelSet, type WheelSpec } from '../vehicles/VehicleKit';

let cachedAmbWheelGeos: { wheelGeo: THREE.CylinderGeometry; hubGeo: THREE.CylinderGeometry } | null = null;

function getAmbulanceWheelGeos(): { wheelGeo: THREE.CylinderGeometry; hubGeo: THREE.CylinderGeometry } {
  if (!cachedAmbWheelGeos) {
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10);
    hubGeo.rotateZ(Math.PI * 0.5);
    cachedAmbWheelGeos = { wheelGeo, hubGeo };
  }
  return cachedAmbWheelGeos;
}

function getAmbulanceSideTexture(unitNumber: string): THREE.CanvasTexture {
  return getCachedTexture(`pcfd-ambulance-${unitNumber}`, () => {
    const [canvas, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#f4f6f9';
    ctx.fillRect(0, 0, 256, 128);

    // Classic 1980s Miami Rescue crimson/orange stripe
    ctx.fillStyle = '#d62839';
    ctx.fillRect(0, 74, 256, 20);
    ctx.fillStyle = '#ff9f1c';
    ctx.fillRect(0, 96, 256, 6);

    // Red Cross emblem
    ctx.fillStyle = '#d62839';
    ctx.fillRect(30, 18, 14, 42);
    ctx.fillRect(16, 32, 42, 14);

    // PCFD RESCUE '86 lettering
    ctx.fillStyle = '#1b263b';
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RESCUE', 76, 34);

    ctx.fillStyle = '#d62839';
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    ctx.fillText(`PALM CITY EMS · ${unitNumber}`, 76, 56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Builds a 100% procedural 1980s boxy American Ambulance ("PCFD Rescue '86").
 * Uses emissive-only red/white emergency lightbars (emissiveIntensity > 1.0 for bloom,
 * zero extra Three.js lights).
 */
export function buildAmbulance(unitNumber = 'EMS-01'): BuiltCar {
  const root = new THREE.Group();
  root.name = `Ambulance-${unitNumber}`;

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.28,
    metalness: 0.28,
  });
  const redStripeMat = new THREE.MeshStandardMaterial({
    color: 0xd62839,
    roughness: 0.34,
    metalness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    roughness: 0.78,
    metalness: 0.22,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x152033,
    roughness: 0.12,
    metalness: 0.8,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16161b,
    roughness: 0.9,
    metalness: 0.04,
  });
  const sideDecalMat = new THREE.MeshStandardMaterial({
    map: getAmbulanceSideTexture(unitNumber),
    roughness: 0.32,
    metalness: 0.18,
  });

  // Emissive bloom lights (thin elements only)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4a8,
    emissiveIntensity: 1.6,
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
    emissive: 0xff1a36,
    emissiveIntensity: 0.2,
    roughness: 0.15,
  });
  const whiteFlashMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xd8f4ff,
    emissiveIntensity: 0.2,
    roughness: 0.15,
  });

  // Rear boxy patient module (z = -2.4..+0.45, y = 0.42..2.22)
  const patientBox = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.76, 2.88), whiteMat);
  patientBox.position.set(0, 1.34, -0.96);
  patientBox.castShadow = true;
  patientBox.receiveShadow = true;
  root.add(patientBox);

  // Side decal panels (+X / -X) with >= 0.02 m offset to avoid Z-fighting
  const decalGeo = new THREE.PlaneGeometry(2.62, 1.32);
  const rightDecal = new THREE.Mesh(decalGeo, sideDecalMat);
  rightDecal.position.set(1.09, 1.34, -0.96);
  rightDecal.rotation.y = Math.PI * 0.5;
  root.add(rightDecal);

  const leftDecal = new THREE.Mesh(decalGeo, sideDecalMat);
  leftDecal.position.set(-1.09, 1.34, -0.96);
  leftDecal.rotation.y = -Math.PI * 0.5;
  root.add(leftDecal);

  // Front cab & hood (z = +0.48..+2.42)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.32, 1.2), whiteMat);
  cabBody.position.set(0, 1.12, 1.06);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  root.add(cabBody);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 0.86), whiteMat);
  hood.position.set(0, 0.78, 2.04);
  hood.castShadow = true;
  hood.receiveShadow = true;
  root.add(hood);

  const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 1.98), redStripeMat);
  cabStripe.position.set(0, 0.86, 1.44);
  root.add(cabStripe);

  // Windshield & side cab windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.54, 0.08), glassMat);
  windshield.position.set(0, 1.42, 1.66);
  windshield.rotation.x = -0.18;
  root.add(windshield);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.06), chromeMat);
  grille.position.set(0, 0.78, 2.48);
  root.add(grille);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.16), chromeMat);
  frontBumper.position.set(0, 0.44, 2.52);
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.22, 0.18), chromeMat);
  rearBumper.position.set(0, 0.44, -2.44);
  root.add(rearBumper);

  // Headlights & taillights
  const headGeo = new THREE.BoxGeometry(0.32, 0.18, 0.06);
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(headGeo, headlightMat);
    hl.position.set(side * 0.74, 0.8, 2.48);
    root.add(hl);

    const tl = new THREE.Mesh(headGeo, taillightMat);
    tl.position.set(side * 0.84, 0.84, -2.41);
    root.add(tl);
  }

  // Emergency roof lightbar (front of patient module + cab roof)
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.28), darkMat);
  barBase.position.set(0, 2.26, 0.38);
  root.add(barBase);

  const podGeo = new THREE.BoxGeometry(0.38, 0.14, 0.24);
  const redPodL = new THREE.Mesh(podGeo, redLightMat);
  redPodL.position.set(-0.56, 2.34, 0.38);
  const whitePod = new THREE.Mesh(podGeo, whiteFlashMat);
  whitePod.position.set(0, 2.34, 0.38);
  const redPodR = new THREE.Mesh(podGeo, redLightMat);
  redPodR.position.set(0.56, 2.34, 0.38);
  root.add(redPodL, whitePod, redPodR);

  // Rear upper flasher pods
  const rearFlashL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), redLightMat);
  rearFlashL.position.set(-0.78, 2.04, -2.42);
  const rearFlashR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), whiteFlashMat);
  rearFlashR.position.set(0.78, 2.04, -2.42);
  root.add(rearFlashL, rearFlashR);

  // Wheels
  const { wheelGeo, hubGeo } = getAmbulanceWheelGeos();
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -0.96, z: 1.56, front: true },
    { x: 0.96, z: 1.56, front: true },
    { x: -0.98, z: -1.32, front: false },
    { x: 0.98, z: -1.32, front: false },
  ];
  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, 0.38, (spinGroup) => {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(tire, hub);
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    headlightMat,
    taillightMat,
    redLightMat,
    blueLightMat: whiteFlashMat,
  };
}
