import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuiltCar } from './CarBuilder';
import { buildProfileExtrusion, prepareForMerge } from './DeLoreanBuilder';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

const WHEEL_RADIUS = 0.35;
const WHEEL_WIDTH = 0.28;

interface CachedAeroWheelGeometries {
  tireGeo: THREE.BufferGeometry;
  capGeo: THREE.BufferGeometry;
}

let cachedAeroWheel: CachedAeroWheelGeometries | null = null;

/**
 * Builds and caches the 2 merged geometries (tire + dark 7-sided aero hubcap)
 * for K.I.T.T.'s 1982 Pontiac Firebird Trans Am turbo-cast aero wheels.
 */
function getAeroWheelGeometries(): CachedAeroWheelGeometries {
  if (cachedAeroWheel) {
    return cachedAeroWheel;
  }

  // --- Tire: TorusGeometry + inner CylinderGeometry ---
  const tireParts: THREE.BufferGeometry[] = [];
  const tubeRadius = 0.11;
  const torusGeo = new THREE.TorusGeometry(WHEEL_RADIUS - tubeRadius, tubeRadius, 12, 24);
  torusGeo.rotateY(Math.PI * 0.5);
  torusGeo.scale(WHEEL_WIDTH / (tubeRadius * 2), 1, 1);
  tireParts.push(prepareForMerge(torusGeo));

  const innerCyl = new THREE.CylinderGeometry(
    WHEEL_RADIUS - tubeRadius * 0.55,
    WHEEL_RADIUS - tubeRadius * 0.55,
    WHEEL_WIDTH * 0.92,
    20
  );
  innerCyl.rotateZ(Math.PI * 0.5);
  tireParts.push(prepareForMerge(innerCyl));

  const mergedTire = mergeGeometries(tireParts, false);
  for (const part of tireParts) part.dispose();
  if (!mergedTire) {
    throw new Error('K.I.T.T.-Reifengeometrie konnte nicht gemergt werden.');
  }

  // --- Dark Aero Hubcap: 7-sided CylinderGeometry + outer rim lips + central wheel hub ---
  const capParts: THREE.BufferGeometry[] = [];
  const discRadius = 0.225;
  const lipOffset = WHEEL_WIDTH * 0.5 - 0.014;

  const aeroDisc = new THREE.CylinderGeometry(discRadius, discRadius, WHEEL_WIDTH * 0.90, 7);
  aeroDisc.rotateZ(Math.PI * 0.5);
  capParts.push(prepareForMerge(aeroDisc));

  for (const side of [-1, 1]) {
    const lipGeo = new THREE.TorusGeometry(discRadius, 0.018, 8, 24);
    lipGeo.rotateY(Math.PI * 0.5);
    lipGeo.translate(side * lipOffset, 0, 0);
    capParts.push(prepareForMerge(lipGeo));
  }

  const hubGeo = new THREE.CylinderGeometry(0.068, 0.068, WHEEL_WIDTH * 1.02, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  capParts.push(prepareForMerge(hubGeo));

  const mergedCap = mergeGeometries(capParts, false);
  for (const part of capParts) part.dispose();
  if (!mergedCap) {
    throw new Error('K.I.T.T.-Radkappengeometrie konnte nicht gemergt werden.');
  }

  cachedAeroWheel = {
    tireGeo: mergedTire,
    capGeo: mergedCap,
  };
  return cachedAeroWheel;
}

/**
 * Procedural K.I.T.T. (1982 Pontiac Firebird Trans Am, 100% code).
 * Local coordinate system: +Z = forward, +Y = up, X = width (centered on 0).
 */
export function buildKitt(): BuiltCar {
  const root = new THREE.Group();
  root.name = 'Car-KITT-1982-TransAm';

  // --- Materials ---
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#101118',
    roughness: 0.12,
    metalness: 0.78,
    envMapIntensity: 1.55,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#181620',
    roughness: 0.52,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#111828',
    roughness: 0.08,
    metalness: 0.88,
    envMapIntensity: 1.65,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: '#fff6dc',
    emissive: '#ffe4a8',
    emissiveIntensity: 3.1,
    roughness: 0.15,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ff244e',
    emissive: '#ff1a44',
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const reverseMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e8f6ff',
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#ff1e38',
    emissive: '#ff1e38',
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: '#15141b',
    roughness: 0.88,
    metalness: 0.06,
  });

  const aeroCapMat = new THREE.MeshStandardMaterial({
    color: '#1b1a24',
    roughness: 0.34,
    metalness: 0.68,
    envMapIntensity: 1.15,
  });

  // 1. Ultra-flat aero wedge body with recessed hollow cockpit tub (y = 0.36..0.84)
  //    so K.I.T.T.'s gullwing yoke & Knight 2000 dashboard sit naturally inside the cabin!
  const lowerBodyProfile: ReadonlyArray<readonly [number, number]> = [
    [-2.32, 0.28],
    [2.36, 0.26],
    [2.44, 0.56],  // pointed aero nose
    [1.10, 0.84],  // long hood
    [0.86, 0.84],  // firewall cowl edge
    [0.82, 0.36],  // recessed front footwell wall
    [-0.74, 0.36], // cabin floor pan
    [-0.78, 0.84], // rear bulkhead behind seats
    [-2.20, 0.84], // beltline to rear deck
    [-2.34, 0.62],
  ];
  const chassis = buildProfileExtrusion(lowerBodyProfile, 1.96, bodyMat, 0.025);
  root.add(chassis);

  // Outer glossy black lower door sills closing left/right sides of the recessed tub
  const doorWallGeo = new THREE.BoxGeometry(0.08, 0.48, 1.68);
  for (const sx of [-0.94, 0.94]) {
    const doorWall = new THREE.Mesh(doorWallGeo, bodyMat);
    doorWall.position.set(sx, 0.60, 0.04);
    doorWall.castShadow = true;
    doorWall.receiveShadow = true;
    root.add(doorWall);
  }

  const upperCabinProfile: ReadonlyArray<readonly [number, number]> = [
    [1.08, 0.83],  // windshield base
    [0.18, 1.24],  // sleek windshield
    [-0.78, 1.24], // T-Top roof
    [-2.18, 0.88], // fastback hatch
    [-2.18, 0.83],
  ];
  const upperCabin = buildProfileExtrusion(upperCabinProfile, 1.92, bodyMat, 0.02);
  root.add(upperCabin);

  // 1b. Authentic 1982 Knight 2000 Tan & Black Interior
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'KITT-Interior';
  root.add(interiorGroup);

  const tanMat = new THREE.MeshStandardMaterial({
    color: '#9e7850',
    roughness: 0.78,
    metalness: 0.04,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: '#121218',
    roughness: 0.72,
    metalness: 0.14,
  });
  const monitorMat = new THREE.MeshStandardMaterial({
    color: '#10b981',
    emissive: '#059669',
    emissiveIntensity: 0.32,
    roughness: 0.25,
  });
  const modeLedMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#f59e0b',
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.02, 1.50), tanMat);
  carpet.position.set(0, 0.375, 0.04);
  interiorGroup.add(carpet);

  // Full-width futuristic Knight 2000 black dashboard + passenger CRT monitor pods
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 0.32), dashMat);
  dashUpper.position.set(0, 0.78, 0.70);
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.14, 0.18), dashMat);
  dashLower.position.set(0, 0.68, 0.74);
  interiorGroup.add(dashUpper, dashLower);

  // Twin recessed CRT telemetry monitors on passenger side
  for (const mx of [-0.52, -0.26]) {
    const crt = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.11, 0.025), monitorMat);
    crt.position.set(mx, 0.72, 0.64);
    interiorGroup.add(crt);
  }

  // Center console + T-bar automatic shifter + glowing Normal/Auto/Pursuit LED strip
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.25, 1.24), dashMat);
  consoleBox.position.set(0, 0.50, 0.08);
  const modeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.16), modeLedMat);
  modeStrip.position.set(0, 0.635, 0.44);
  const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), darkTrimMat);
  shifterStick.position.set(0, 0.69, 0.30);
  const shifterBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.028), dashMat);
  shifterBar.position.set(0, 0.755, 0.30);
  interiorGroup.add(consoleBox, modeStrip, shifterStick, shifterBar);

  // Tan door cards + armrests + slim black A-pillars
  const doorCardGeo = new THREE.BoxGeometry(0.03, 0.42, 1.50);
  const armrestGeo = new THREE.BoxGeometry(0.07, 0.05, 0.58);
  const aPillarGeo = new THREE.BoxGeometry(0.048, 0.048, 0.96);
  for (const sx of [-1, 1]) {
    const card = new THREE.Mesh(doorCardGeo, tanMat);
    card.position.set(sx * 0.885, 0.60, 0.04);
    const arm = new THREE.Mesh(armrestGeo, dashMat);
    arm.position.set(sx * 0.855, 0.58, 0.10);
    const aPillar = new THREE.Mesh(aPillarGeo, darkTrimMat);
    aPillar.position.set(sx * 0.87, 1.05, 0.63);
    aPillar.rotation.x = 0.41;
    aPillar.rotation.z = sx * 0.08;
    interiorGroup.add(card, arm, aPillar);
  }

  // Iconic tan PMD bucket seats (driver headrest hidden in VR)
  const seatCushionGeo = new THREE.BoxGeometry(0.46, 0.10, 0.48);
  const seatBackGeo = new THREE.BoxGeometry(0.44, 0.54, 0.09);
  const headrestGeo = new THREE.BoxGeometry(0.24, 0.14, 0.08);
  let driverHeadrest: THREE.Mesh | null = null;
  for (const sx of [-0.42, 0.42]) {
    const cushion = new THREE.Mesh(seatCushionGeo, tanMat);
    cushion.position.set(sx, 0.43, -0.06);
    const backrest = new THREE.Mesh(seatBackGeo, tanMat);
    backrest.position.set(sx, 0.71, -0.32);
    backrest.rotation.x = -0.22;
    const headrest = new THREE.Mesh(headrestGeo, tanMat);
    headrest.position.set(sx, 1.02, -0.40);
    interiorGroup.add(cushion, backrest, headrest);
    if (sx > 0) driverHeadrest = headrest;
  }

  // 2. Asymmetric turbo power bulge on the hood
  const powerBulge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 1.05), bodyMat);
  powerBulge.position.set(-0.22, 0.84, 1.48);
  powerBulge.rotation.x = 0.16;
  powerBulge.castShadow = true;
  powerBulge.receiveShadow = true;
  root.add(powerBulge);

  // 3. Glazing & T-Top roof (aligned with bodyProfile slopes & proud of chassis bevel)
  const vrCockpitHidden: THREE.Object3D[] = driverHeadrest
    ? [upperCabin, driverHeadrest]
    : [upperCabin];
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.05, 0.98), glassMat);
  windshield.position.set(0, 1.072, 0.652);
  windshield.rotation.x = 0.41;
  root.add(windshield);
  vrCockpitHidden.push(windshield);

  const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.05, 1.38), glassMat);
  rearWindow.position.set(0, 1.098, -1.50);
  rearWindow.rotation.x = -0.248;
  root.add(rearWindow);
  vrCockpitHidden.push(rearWindow);

  const tTopGeo = new THREE.BoxGeometry(0.74, 0.04, 0.84);
  for (const sx of [-0.46, 0.46]) {
    const tTopPanel = new THREE.Mesh(tTopGeo, glassMat);
    tTopPanel.position.set(sx, 1.272, -0.30);
    root.add(tTopPanel);
    vrCockpitHidden.push(tTopPanel);
  }

  const sideWinGeo = new THREE.BoxGeometry(0.05, 0.30, 1.28);
  const fenderVentGeo = new THREE.BoxGeometry(0.05, 0.16, 0.34);
  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.08, 0.12);

  // 3d + 4. Side windows, fender air vents & aero mirrors
  for (const sx of [-1.0, 1.0]) {
    const sideWin = new THREE.Mesh(sideWinGeo, glassMat);
    sideWin.position.set(sx, 1.04, -0.25);
    root.add(sideWin);
    vrCockpitHidden.push(sideWin);

    const fenderVent = new THREE.Mesh(fenderVentGeo, darkTrimMat);
    fenderVent.position.set(sx * 1.005, 0.56, 0.92);
    root.add(fenderVent);

    const mirror = new THREE.Mesh(mirrorGeo, bodyMat);
    mirror.position.set(sx * 1.05, 0.94, 0.56);
    mirror.castShadow = true;
    root.add(mirror);
  }

  // 5. Black wraparound rear spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.09, 0.28), darkTrimMat);
  spoiler.position.set(0, 0.96, -2.24);
  spoiler.rotation.x = 0.16;
  spoiler.castShadow = true;
  root.add(spoiler);

  // 6. Animated red K.I.T.T. front scanner bar (proud of chassis front bevel at z = 2.465)
  const scannerHousing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.11, 0.08), darkTrimMat);
  scannerHousing.position.set(0, 0.58, 2.455);
  root.add(scannerHousing);

  const scannerLedGeo = new THREE.BoxGeometry(0.13, 0.065, 0.05);
  const scannerLeds: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ff1a2a',
      emissive: '#ff0e22',
      emissiveIntensity: 0.25,
      roughness: 0.18,
    });
    const led = new THREE.Mesh(scannerLedGeo, ledMat);
    led.position.set(-0.35 + i * 0.14, 0.58, 2.485);
    root.add(led);
    scannerLeds.push(led);
  }

  // 7. Front fog lights & blackout rear
  const fogLightGeo = new THREE.BoxGeometry(0.26, 0.09, 0.06);
  for (const fx of [-0.72, 0.72]) {
    const fogLight = new THREE.Mesh(fogLightGeo, headMat);
    fogLight.position.set(fx, 0.44, 2.435);
    root.add(fogLight);
  }

  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.07), darkTrimMat);
  rearPanel.position.set(0, 0.72, -2.35);
  root.add(rearPanel);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.11, 0.05), tailMat);
  tailBar.position.set(0, 0.72, -2.38);
  root.add(tailBar);

  const reverseGeo = new THREE.BoxGeometry(0.22, 0.08, 0.06);
  for (const sx of [-0.54, 0.54]) {
    const revLight = new THREE.Mesh(reverseGeo, reverseMat);
    revLight.position.set(sx, 0.58, -2.37);
    root.add(revLight);
  }

  // 8. Red underbody glow
  const underglow = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.03, 3.40), glowMat);
  underglow.position.set(0, 0.20, 0);
  root.add(underglow);

  // 9. 4 Aero-Disc Wheels (radius = 0.35, width = 0.28)
  const { tireGeo, capGeo } = getAeroWheelGeometries();
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -1.0, z: 1.44, front: true },
    { x: 1.0, z: 1.44, front: true },
    { x: -1.0, z: -1.38, front: false },
    { x: 1.0, z: -1.38, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, WHEEL_RADIUS, (spinGroup) => {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const aeroCap = new THREE.Mesh(capGeo, aeroCapMat);
    spinGroup.add(tire, aeroCap);
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    headlightMat: headMat,
    taillightMat: tailMat,
    primaryPaintMat: bodyMat,
    secondaryPaintMat: darkTrimMat,
    reverseLightMat: reverseMat,
    underglowMat: glowMat,
    scannerLeds,
    vrCockpitHidden,
    vrCockpitOffset: { fwd: 0.44, left: 0.40, y: 0.85 },
  };
}
