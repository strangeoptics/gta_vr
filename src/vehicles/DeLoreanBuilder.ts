import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuiltCar } from './CarBuilder';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

const WHEEL_RADIUS = 0.34;
const WHEEL_WIDTH = 0.26;

interface CachedWheelGeometries {
  tireGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
}

let cachedTurbineWheel: CachedWheelGeometries | null = null;

/**
 * Normalizes a geometry before merging so attributes and indexing always match.
 */
export function prepareForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  // Ensure consistent attribute set (position, normal, uv)
  const posCount = nonIndexed.getAttribute('position').count;
  if (!nonIndexed.getAttribute('uv')) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  geo.dispose();
  return nonIndexed;
}

/**
 * Extrudes a 2D (z, y) side profile centered on X with local +Z as forward.
 */
export function buildProfileExtrusion(
  points: ReadonlyArray<readonly [number, number]>,
  width: number,
  mat: THREE.Material,
  bevel: number
): THREE.Mesh {
  const shape = new THREE.Shape();
  if (points.length > 0) {
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i][0], points[i][1]);
    }
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });

  // Center depth along Z, then rotate -90 deg around Y so profile +X becomes local +Z (forward)
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds and caches the 2 merged geometries (tire + 8-spoke turbine rim) for the DeLorean wheels.
 */
function getTurbineWheelGeometries(): CachedWheelGeometries {
  if (cachedTurbineWheel) {
    return cachedTurbineWheel;
  }

  // --- Tire: rounded TorusGeometry + inner CylinderGeometry ---
  const tireParts: THREE.BufferGeometry[] = [];

  const tubeRadius = 0.105;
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
    throw new Error('DeLorean-Reifengeometrie konnte nicht gemergt werden.');
  }

  // --- 8-Spoke Turbine Rim: 2 outer rim lips + 8 rotated spokes + central hub ---
  const rimParts: THREE.BufferGeometry[] = [];
  const lipRadius = 0.21;
  const lipOffset = WHEEL_WIDTH * 0.5 - 0.015;

  for (const side of [-1, 1]) {
    const lipGeo = new THREE.TorusGeometry(lipRadius, 0.018, 8, 24);
    lipGeo.rotateY(Math.PI * 0.5);
    lipGeo.translate(side * lipOffset, 0, 0);
    rimParts.push(prepareForMerge(lipGeo));
  }

  // 8 turbine spokes radiating around the X axle
  const spokeCount = 8;
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spokeGeo = new THREE.BoxGeometry(WHEEL_WIDTH * 0.86, 0.165, 0.024);
    // Slight turbine blade pitch before placing radially around the X axis
    spokeGeo.rotateY(0.18);
    spokeGeo.translate(0, 0.115, 0);
    spokeGeo.rotateX(angle);
    rimParts.push(prepareForMerge(spokeGeo));
  }

  // Central wheel hub
  const hubGeo = new THREE.CylinderGeometry(0.062, 0.062, WHEEL_WIDTH * 0.98, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  rimParts.push(prepareForMerge(hubGeo));

  const mergedRim = mergeGeometries(rimParts, false);
  for (const part of rimParts) part.dispose();
  if (!mergedRim) {
    throw new Error('DeLorean-Felgengeometrie konnte nicht gemergt werden.');
  }

  cachedTurbineWheel = {
    tireGeo: mergedTire,
    rimGeo: mergedRim,
  };
  return cachedTurbineWheel;
}

/**
 * Procedural DeLorean DMC-12 ("Back to the Future" inspired, 100% code).
 * Local coordinate system: +Z = forward, +Y = up, X = width (centered on 0).
 */
export function buildDeLorean(): BuiltCar {
  const root = new THREE.Group();
  root.name = 'Car-DeLorean-DMC-12';

  // --- Materials ---
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#c8d0d8',
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.35,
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
    envMapIntensity: 1.6,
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

  const fluxMat = new THREE.MeshStandardMaterial({
    color: '#36f1e6',
    emissive: '#36f1e6',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#36f1e6',
    emissive: '#36f1e6',
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: '#141219',
    roughness: 0.88,
    metalness: 0.06,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#cfd6de',
    roughness: 0.26,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });

  // 1. Giugiaro wedge stainless steel body with recessed hollow cockpit tub (y = 0.36..0.86)
  //    so the full dashboard, steering wheel & interior sit naturally inside the cabin without clipping!
  const lowerBodyProfile: ReadonlyArray<readonly [number, number]> = [
    [-2.14, 0.30],
    [2.16, 0.28],
    [2.24, 0.56],
    [2.14, 0.72],  // flat nose
    [1.02, 0.86],  // long wedge hood
    [0.84, 0.86],  // firewall cowl edge
    [0.80, 0.36],  // recessed front footwell wall
    [-0.72, 0.36], // cabin floor pan
    [-0.76, 0.84], // rear bulkhead behind seats
    [-2.06, 0.84], // rear deck
    [-2.18, 0.56],
  ];
  const chassis = buildProfileExtrusion(lowerBodyProfile, 1.92, bodyMat, 0.02);
  root.add(chassis);

  // Outer stainless-steel lower door sills closing the left/right sides of the recessed cockpit tub
  const doorWallGeo = new THREE.BoxGeometry(0.08, 0.49, 1.66);
  for (const sx of [-0.92, 0.92]) {
    const doorWall = new THREE.Mesh(doorWallGeo, bodyMat);
    doorWall.position.set(sx, 0.605, 0.05);
    doorWall.castShadow = true;
    doorWall.receiveShadow = true;
    root.add(doorWall);
  }

  const upperCabinProfile: ReadonlyArray<readonly [number, number]> = [
    [1.00, 0.85],  // windshield base
    [0.24, 1.24],  // low raked windshield
    [-0.78, 1.24], // flat gullwing roof
    [-2.04, 0.84], // fastback rear
  ];
  const upperCabin = buildProfileExtrusion(upperCabinProfile, 1.88, bodyMat, 0.018);
  root.add(upperCabin);

  // 1b. Realistic 1980s DeLorean DMC-12 Interior (full-width dash, center console, shifter,
  //     grey bucket seats, door cards, slim A-pillars & glowing Y-Flux Capacitor behind the seats!)
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'DeLorean-Interior';
  root.add(interiorGroup);

  const vinylMat = new THREE.MeshStandardMaterial({
    color: '#1f2026',
    roughness: 0.78,
    metalness: 0.08,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#525660',
    roughness: 0.72,
    metalness: 0.05,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    color: '#14151a',
    roughness: 0.94,
    metalness: 0.02,
  });
  const fluxBootMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    roughness: 0.55,
    metalness: 0.12,
  });
  const fluxBoxMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.35,
    metalness: 0.72,
  });

  // Cabin floor carpet
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.02, 1.48), carpetMat);
  carpet.position.set(0, 0.38, 0.04);
  interiorGroup.add(carpet);

  // Full-width 80s black vinyl dashboard + lower fascia + passenger trim + driver binnacle
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.07, 0.32), vinylMat);
  dashUpper.position.set(0, 0.79, 0.70);
  interiorGroup.add(dashUpper);

  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 0.18), vinylMat);
  dashLower.position.set(0, 0.69, 0.74);
  interiorGroup.add(dashLower);

  const gloveTrim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.02), rimMat);
  gloveTrim.position.set(-0.42, 0.72, 0.64);
  interiorGroup.add(gloveTrim);

  // Center console tunnel + 5-speed shifter + Time-Circuit silver T-handle
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 1.24), vinylMat);
  centerConsole.position.set(0, 0.51, 0.08);
  interiorGroup.add(centerConsole);

  const shifterBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.06, 8), carpetMat);
  shifterBoot.position.set(0.03, 0.66, 0.34);
  const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), rimMat);
  shifterStick.position.set(0.03, 0.73, 0.33);
  shifterStick.rotation.x = -0.15;
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), vinylMat);
  shifterKnob.position.set(0.03, 0.80, 0.32);
  interiorGroup.add(shifterBoot, shifterStick, shifterKnob);

  // Iconic Time-Machine silver T-handle next to shifter
  const timeHandleBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.12), darkTrimMat);
  timeHandleBase.position.set(-0.05, 0.65, 0.48);
  const timeHandleBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.022), rimMat);
  timeHandleBar.position.set(-0.05, 0.73, 0.48);
  interiorGroup.add(timeHandleBase, timeHandleBar);

  // Interior door cards + armrests + slim windshield A-pillars
  const doorCardGeo = new THREE.BoxGeometry(0.03, 0.42, 1.48);
  const armrestGeo = new THREE.BoxGeometry(0.07, 0.05, 0.58);
  const aPillarGeo = new THREE.BoxGeometry(0.048, 0.048, 0.90);
  for (const sx of [-1, 1]) {
    const card = new THREE.Mesh(doorCardGeo, vinylMat);
    card.position.set(sx * 0.865, 0.60, 0.05);
    const armrest = new THREE.Mesh(armrestGeo, leatherMat);
    armrest.position.set(sx * 0.835, 0.58, 0.10);
    const aPillar = new THREE.Mesh(aPillarGeo, darkTrimMat);
    aPillar.position.set(sx * 0.85, 1.05, 0.62);
    aPillar.rotation.x = 0.453;
    aPillar.rotation.z = sx * 0.08;
    interiorGroup.add(card, armrest, aPillar);
  }

  // Two classic grey DeLorean leather bucket seats (driver headrest hidden in VR for rear glances)
  const seatCushionGeo = new THREE.BoxGeometry(0.46, 0.10, 0.48);
  const seatBackGeo = new THREE.BoxGeometry(0.44, 0.54, 0.09);
  const headrestGeo = new THREE.BoxGeometry(0.24, 0.13, 0.08);
  let driverHeadrest: THREE.Mesh | null = null;
  for (const sx of [-0.42, 0.42]) {
    const cushion = new THREE.Mesh(seatCushionGeo, leatherMat);
    cushion.position.set(sx, 0.43, -0.06);
    const backrest = new THREE.Mesh(seatBackGeo, leatherMat);
    backrest.position.set(sx, 0.71, -0.32);
    backrest.rotation.x = -0.22;
    const headrest = new THREE.Mesh(headrestGeo, leatherMat);
    headrest.position.set(sx, 1.02, -0.40);
    interiorGroup.add(cushion, backrest, headrest);
    if (sx > 0) driverHeadrest = headrest;
  }

  // Iconic Y-shaped Flux Capacitor mounted on the rear bulkhead right behind the seats!
  // Uses `fluxMat` so it automatically pulses & flashes brighter as you approach 88 MPH!
  const fluxGroup = new THREE.Group();
  fluxGroup.position.set(0, 0.88, -0.68);
  interiorGroup.add(fluxGroup);

  const fluxCase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.09), fluxBoxMat);
  const fluxInterior = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.02), carpetMat);
  fluxInterior.position.z = 0.042;
  fluxGroup.add(fluxCase, fluxInterior);

  const fluxTubeSpecs: ReadonlyArray<{ x: number; y: number; rotZ: number; len: number }> = [
    { x: -0.042, y: 0.046, rotZ: 0.62, len: 0.11 },  // upper-left Y arm
    { x: 0.042, y: 0.046, rotZ: -0.62, len: 0.11 },  // upper-right Y arm
    { x: 0, y: -0.056, rotZ: 0, len: 0.115 },        // lower Y stem
  ];
  for (const arm of fluxTubeSpecs) {
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.018, arm.len, 0.018), fluxMat);
    tube.position.set(arm.x, arm.y, 0.056);
    tube.rotation.z = arm.rotZ;
    fluxGroup.add(tube);
  }
  const bootGeo = new THREE.BoxGeometry(0.032, 0.032, 0.028);
  for (const [bx, by] of [[-0.075, 0.09], [0.075, 0.09], [0, -0.11]]) {
    const boot = new THREE.Mesh(bootGeo, fluxBootMat);
    boot.position.set(bx, by, 0.054);
    fluxGroup.add(boot);
  }

  // 2. Bumpers, side moldings, side windows & mirrors
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.22, 0.22), darkTrimMat);
  frontBumper.position.set(0, 0.44, 2.20);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 0.22), darkTrimMat);
  rearBumper.position.set(0, 0.46, -2.14);
  rearBumper.castShadow = true;
  root.add(rearBumper);

  const sideTrimGeo = new THREE.BoxGeometry(0.05, 0.08, 3.60);
  const sideWinGeo = new THREE.BoxGeometry(0.05, 0.32, 1.32);
  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.08, 0.12);

  const vrCockpitHidden: THREE.Object3D[] = driverHeadrest
    ? [upperCabin, driverHeadrest]
    : [upperCabin];
  for (const sx of [-0.99, 0.99]) {
    const molding = new THREE.Mesh(sideTrimGeo, darkTrimMat);
    molding.position.set(sx, 0.58, 0);
    root.add(molding);

    const sideWin = new THREE.Mesh(sideWinGeo, glassMat);
    sideWin.position.set(sx, 1.04, -0.20);
    root.add(sideWin);
    vrCockpitHidden.push(sideWin);

    const mirror = new THREE.Mesh(mirrorGeo, darkTrimMat);
    mirror.position.set(sx * 1.06, 0.94, 0.65);
    mirror.castShadow = true;
    root.add(mirror);
  }

  // 3. Windshield (aligned with bodyProfile slope and offset cleanly proud of bevel)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.05, 0.86), glassMat);
  windshield.position.set(0, 1.072, 0.642);
  windshield.rotation.x = 0.453;
  root.add(windshield);
  vrCockpitHidden.push(windshield);

  // 4. Rear window louvers (6 horizontal slats)
  const louverGeo = new THREE.BoxGeometry(1.48, 0.04, 0.14);
  for (let l = 0; l < 6; l++) {
    const louver = new THREE.Mesh(louverGeo, darkTrimMat);
    louver.position.set(0, 1.19 - l * 0.06, -0.92 - l * 0.18);
    louver.rotation.x = 0.12;
    louver.castShadow = true;
    root.add(louver);
  }

  // 5. Dual rear thruster vents + cyan flux strips
  const thrusterGeo = new THREE.BoxGeometry(0.38, 0.24, 0.44);
  const fluxStripGeo = new THREE.BoxGeometry(0.28, 0.06, 0.06);
  for (const sx of [-0.46, 0.46]) {
    const thruster = new THREE.Mesh(thrusterGeo, darkTrimMat);
    thruster.position.set(sx, 1.06, -1.72);
    thruster.rotation.x = -0.28;
    thruster.castShadow = true;
    root.add(thruster);

    const fluxStrip = new THREE.Mesh(fluxStripGeo, fluxMat);
    fluxStrip.position.set(sx, 1.04, -1.94);
    root.add(fluxStrip);
  }

  // 6. Front grille & 4 rectangular 80s headlights
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.20, 0.08), darkTrimMat);
  frontGrille.position.set(0, 0.62, 2.22);
  root.add(frontGrille);

  const headlightGeo = new THREE.BoxGeometry(0.20, 0.12, 0.06);
  for (const hx of [-0.72, -0.46, 0.46, 0.72]) {
    const hl = new THREE.Mesh(headlightGeo, headMat);
    hl.position.set(hx, 0.62, 2.25);
    root.add(hl);
  }

  // 7. Taillight bar & 2 reverse lights
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.18, 0.07), tailMat);
  tailBar.position.set(0, 0.68, -2.18);
  root.add(tailBar);

  const reverseGeo = new THREE.BoxGeometry(0.22, 0.10, 0.08);
  for (const sx of [-0.52, 0.52]) {
    const rev = new THREE.Mesh(reverseGeo, reverseMat);
    rev.position.set(sx, 0.68, -2.19);
    root.add(rev);
  }

  // 8. Underbody cyan neon
  const underglow = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.035, 3.20), glowMat);
  underglow.position.set(0, 0.22, 0);
  root.add(underglow);

  // 9. 4 Turbine Wheels (radius = 0.34, width = 0.26, cached merged geometries)
  const { tireGeo, rimGeo } = getTurbineWheelGeometries();
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -0.98, z: 1.32, front: true },
    { x: 0.98, z: 1.32, front: true },
    { x: -0.98, z: -1.32, front: false },
    { x: 0.98, z: -1.32, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, WHEEL_RADIUS, (spinGroup) => {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);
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
    fluxMat,
    underglowMat: glowMat,
    vrCockpitHidden,
    vrCockpitOffset: { fwd: 0.44, left: 0.40, y: 0.85 },
  };
}
