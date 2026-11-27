import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuiltCar } from './CarBuilder';
import { getBounderTextures } from './BounderTextures';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

const WHEEL_RADIUS = 0.44;
const FRONT_WHEEL_WIDTH = 0.30;
const REAR_DUALLY_WIDTH = 0.46;

interface CachedRvWheelSet {
  frontTireGeo: THREE.BufferGeometry;
  frontRimGeo: THREE.BufferGeometry;
  rearTireGeo: THREE.BufferGeometry;
  rearRimGeo: THREE.BufferGeometry;
}

let cachedRvWheels: CachedRvWheelSet | null = null;

function prepareForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  const posCount = nonIndexed.getAttribute('position').count;
  if (!nonIndexed.getAttribute('uv')) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  geo.dispose();
  return nonIndexed;
}

function buildSingleWheelPair(width: number, isDually: boolean): {
  tireGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
} {
  const tireParts: THREE.BufferGeometry[] = [];
  const tubeRadius = 0.135;

  if (isDually) {
    // Twin rear tires mounted side-by-side (classic Class-A motorhome dually axle)
    const singleW = width * 0.46;
    for (const offset of [-width * 0.26, width * 0.26]) {
      const torus = new THREE.TorusGeometry(WHEEL_RADIUS - tubeRadius, tubeRadius, 12, 24);
      torus.rotateY(Math.PI * 0.5);
      torus.scale(singleW / (tubeRadius * 2), 1, 1);
      torus.translate(offset, 0, 0);
      tireParts.push(prepareForMerge(torus));
    }
    const innerCyl = new THREE.CylinderGeometry(
      WHEEL_RADIUS - tubeRadius * 0.55,
      WHEEL_RADIUS - tubeRadius * 0.55,
      width * 0.94,
      20
    );
    innerCyl.rotateZ(Math.PI * 0.5);
    tireParts.push(prepareForMerge(innerCyl));
  } else {
    const torus = new THREE.TorusGeometry(WHEEL_RADIUS - tubeRadius, tubeRadius, 12, 24);
    torus.rotateY(Math.PI * 0.5);
    torus.scale(width / (tubeRadius * 2), 1, 1);
    tireParts.push(prepareForMerge(torus));

    const innerCyl = new THREE.CylinderGeometry(
      WHEEL_RADIUS - tubeRadius * 0.55,
      WHEEL_RADIUS - tubeRadius * 0.55,
      width * 0.9,
      20
    );
    innerCyl.rotateZ(Math.PI * 0.5);
    tireParts.push(prepareForMerge(innerCyl));
  }

  const mergedTire = mergeGeometries(tireParts, false);
  for (const p of tireParts) p.dispose();
  if (!mergedTire) {
    throw new Error('Fleetwood-Bounder-Reifengeometrie konnte nicht gemergt werden.');
  }

  // Heavy steel RV wheel rim + chrome simulator hubcap + 8 lug bolts
  const rimParts: THREE.BufferGeometry[] = [];
  const rimRadius = 0.245;
  const faceOffset = width * 0.5 - 0.015;

  const rimDrum = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.92, 18);
  rimDrum.rotateZ(Math.PI * 0.5);
  rimParts.push(prepareForMerge(rimDrum));

  for (const side of [-1, 1]) {
    const lip = new THREE.TorusGeometry(rimRadius, 0.022, 8, 22);
    lip.rotateY(Math.PI * 0.5);
    lip.translate(side * faceOffset, 0, 0);
    rimParts.push(prepareForMerge(lip));

    const centerDome = new THREE.CylinderGeometry(0.085, 0.11, 0.06, 12);
    centerDome.rotateZ(Math.PI * 0.5);
    centerDome.translate(side * (faceOffset + 0.01), 0, 0);
    rimParts.push(prepareForMerge(centerDome));

    // 8 lug nuts arranged around the hub
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lug = new THREE.CylinderGeometry(0.015, 0.015, 0.04, 6);
      lug.rotateZ(Math.PI * 0.5);
      lug.translate(side * (faceOffset + 0.012), Math.cos(a) * 0.145, Math.sin(a) * 0.145);
      rimParts.push(prepareForMerge(lug));
    }
  }

  const mergedRim = mergeGeometries(rimParts, false);
  for (const p of rimParts) p.dispose();
  if (!mergedRim) {
    throw new Error('Fleetwood-Bounder-Felgengeometrie konnte nicht gemergt werden.');
  }

  return { tireGeo: mergedTire, rimGeo: mergedRim };
}

function getRvWheelGeometries(): CachedRvWheelSet {
  if (!cachedRvWheels) {
    const front = buildSingleWheelPair(FRONT_WHEEL_WIDTH, false);
    const rear = buildSingleWheelPair(REAR_DUALLY_WIDTH, true);
    cachedRvWheels = {
      frontTireGeo: front.tireGeo,
      frontRimGeo: front.rimGeo,
      rearTireGeo: rear.tireGeo,
      rearRimGeo: rear.rimGeo,
    };
  }
  return cachedRvWheels;
}

interface BounderMaterials {
  lowerHullMats: THREE.MeshStandardMaterial[];
  upperHullMats: THREE.MeshStandardMaterial[];
  creamMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  blindsMat: THREE.MeshStandardMaterial;
  doorMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  awningMat: THREE.MeshStandardMaterial;
  interiorVinylMat: THREE.MeshStandardMaterial;
  interiorSeatMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  amberMarkerMat: THREE.MeshStandardMaterial;
  redMarkerMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  galvanizedMat: THREE.MeshStandardMaterial;
}

function createBounderMaterials(): BounderMaterials {
  const tex = getBounderTextures();

  const lowerSideMat = new THREE.MeshStandardMaterial({
    map: tex.lowerStripeTex,
    roughness: 0.56,
    metalness: 0.18,
    envMapIntensity: 0.65,
  });
  const upperSideMat = new THREE.MeshStandardMaterial({
    map: tex.upperSidingTex,
    roughness: 0.56,
    metalness: 0.18,
    envMapIntensity: 0.65,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#d8cfb8',
    roughness: 0.78,
    metalness: 0.08,
  });
  const underbodyMat = new THREE.MeshStandardMaterial({
    color: '#1b1a1e',
    roughness: 0.92,
    metalness: 0.15,
  });

  return {
    // BoxGeometry material order: +X (left), -X (right), +Y (top), -Y (bottom), +Z (front), -Z (rear)
    lowerHullMats: [lowerSideMat, lowerSideMat, roofMat, underbodyMat, lowerSideMat, lowerSideMat],
    upperHullMats: [upperSideMat, upperSideMat, roofMat, underbodyMat, upperSideMat, upperSideMat],
    creamMat: new THREE.MeshStandardMaterial({
      color: '#e2d7be',
      roughness: 0.58,
      metalness: 0.16,
    }),
    roofMat,
    chromeMat: new THREE.MeshStandardMaterial({
      color: '#e4e8ee',
      roughness: 0.18,
      metalness: 0.92,
      envMapIntensity: 1.5,
    }),
    darkMetalMat: new THREE.MeshStandardMaterial({
      color: '#26282e',
      roughness: 0.65,
      metalness: 0.42,
    }),
    rubberMat: new THREE.MeshStandardMaterial({
      color: '#18181c',
      roughness: 0.9,
      metalness: 0.05,
    }),
    glassMat: new THREE.MeshStandardMaterial({
      color: '#182433',
      roughness: 0.09,
      metalness: 0.78,
      envMapIntensity: 1.6,
      transparent: true,
      opacity: 0.72,
    }),
    blindsMat: new THREE.MeshStandardMaterial({
      map: tex.blindsTex,
      roughness: 0.75,
      metalness: 0.05,
    }),
    doorMat: new THREE.MeshStandardMaterial({
      map: tex.doorTex,
      roughness: 0.56,
      metalness: 0.18,
    }),
    plateMat: new THREE.MeshStandardMaterial({
      map: tex.plateTex,
      roughness: 0.42,
      metalness: 0.25,
    }),
    awningMat: new THREE.MeshStandardMaterial({
      map: tex.awningTex,
      roughness: 0.82,
      metalness: 0.02,
    }),
    interiorVinylMat: new THREE.MeshStandardMaterial({
      color: '#5a3d28',
      roughness: 0.78,
      metalness: 0.04,
    }),
    interiorSeatMat: new THREE.MeshStandardMaterial({
      color: '#7a5234',
      roughness: 0.84,
      metalness: 0.02,
    }),
    // Thin vehicle lights allowed > 1.0 emissive for crisp bloom
    headlightMat: new THREE.MeshStandardMaterial({
      color: '#fff6de',
      emissive: '#ffe0a0',
      emissiveIntensity: 2.3,
      roughness: 0.14,
    }),
    taillightMat: new THREE.MeshStandardMaterial({
      color: '#ff2838',
      emissive: '#ff1828',
      emissiveIntensity: 2.0,
      roughness: 0.18,
    }),
    reverseLightMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e8f4ff',
      emissiveIntensity: 0.65,
      roughness: 0.18,
    }),
    amberMarkerMat: new THREE.MeshStandardMaterial({
      color: '#ffae24',
      emissive: '#ff9600',
      emissiveIntensity: 1.75,
      roughness: 0.2,
    }),
    redMarkerMat: new THREE.MeshStandardMaterial({
      color: '#ff2b3a',
      emissive: '#ff1624',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: '#17171b',
      roughness: 0.92,
      metalness: 0.04,
    }),
    galvanizedMat: new THREE.MeshStandardMaterial({
      color: '#aeb5be',
      roughness: 0.44,
      metalness: 0.76,
    }),
  };
}

function addFrontFaceDetails(
  root: THREE.Group,
  m: BounderMaterials,
  vrCockpitHidden: THREE.Object3D[]
): void {
  // Panoramic split 2-piece Class-A windshield + rubber gasket + center pillar
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.96, 0.06), m.rubberMat);
  wsFrame.position.set(0, 2.08, 4.02);
  wsFrame.rotation.x = -0.11;
  root.add(wsFrame);
  vrCockpitHidden.push(wsFrame);

  const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.86, 0.07), m.glassMat);
  wsGlass.position.set(0, 2.08, 4.03);
  wsGlass.rotation.x = -0.11;
  root.add(wsGlass);
  vrCockpitHidden.push(wsGlass);

  const centerPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.09), m.rubberMat);
  centerPillar.position.set(0, 2.08, 4.04);
  centerPillar.rotation.x = -0.11;
  root.add(centerPillar);
  vrCockpitHidden.push(centerPillar);

  // Dual windshield wipers
  for (const wx of [-0.52, 0.48]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.03), m.darkMetalMat);
    wiper.position.set(wx, 1.74, 4.09);
    wiper.rotation.z = 0.12;
    root.add(wiper);
    vrCockpitHidden.push(wiper);
  }

  // Upper cab brow overhang + 5 amber clearance marker lights
  const brow = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.14), m.creamMat);
  brow.position.set(0, 2.74, 3.96);
  brow.rotation.x = -0.22;
  brow.castShadow = true;
  root.add(brow);
  vrCockpitHidden.push(brow);

  const markerGeo = new THREE.BoxGeometry(0.09, 0.045, 0.05);
  for (const mx of [-0.94, -0.34, 0, 0.34, 0.94]) {
    const marker = new THREE.Mesh(markerGeo, m.amberMarkerMat);
    marker.position.set(mx, 2.86, 3.99);
    root.add(marker);
    vrCockpitHidden.push(marker);
  }

  // Classic 1986 Fleetwood chrome slatted radiator grille
  const grilleBacking = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.06), m.darkMetalMat);
  grilleBacking.position.set(0, 1.06, 4.07);
  root.add(grilleBacking);

  const slatGeo = new THREE.BoxGeometry(1.16, 0.025, 0.04);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(slatGeo, m.chromeMat);
    slat.position.set(0, 0.90 + i * 0.064, 4.10);
    root.add(slat);
  }

  // Quad rectangular 80s headlights + chrome bezels + amber turn signals
  const bezelGeo = new THREE.BoxGeometry(0.46, 0.24, 0.06);
  const lampGeo = new THREE.BoxGeometry(0.18, 0.14, 0.05);
  const turnGeo = new THREE.BoxGeometry(0.32, 0.08, 0.05);
  for (const side of [-1, 1]) {
    const bezel = new THREE.Mesh(bezelGeo, m.chromeMat);
    bezel.position.set(side * 0.88, 1.06, 4.07);
    root.add(bezel);

    for (const innerOff of [-0.105, 0.105]) {
      const lamp = new THREE.Mesh(lampGeo, m.headlightMat);
      lamp.position.set(side * 0.88 + innerOff, 1.06, 4.10);
      root.add(lamp);
    }

    const turn = new THREE.Mesh(turnGeo, m.amberMarkerMat);
    turn.position.set(side * 0.88, 0.86, 4.09);
    root.add(turn);
  }

  // Heavy chrome front bumper + rubber guards + New Mexico plate
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 0.20), m.chromeMat);
  frontBumper.position.set(0, 0.62, 4.12);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const guardGeo = new THREE.BoxGeometry(0.08, 0.24, 0.08);
  for (const gx of [-0.52, 0.52]) {
    const guard = new THREE.Mesh(guardGeo, m.rubberMat);
    guard.position.set(gx, 0.62, 4.21);
    root.add(guard);
  }

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.02), m.plateMat);
  frontPlate.position.set(0, 0.62, 4.235);
  root.add(frontPlate);

  // West-Coast RV side mirrors on chrome tubular brackets
  const armGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6);
  armGeo.rotateZ(Math.PI * 0.5);
  const mirrorHeadGeo = new THREE.BoxGeometry(0.08, 0.34, 0.16);
  for (const side of [-1, 1]) {
    const topArm = new THREE.Mesh(armGeo, m.chromeMat);
    topArm.position.set(side * 1.32, 2.26, 3.68);
    const botArm = new THREE.Mesh(armGeo, m.chromeMat);
    botArm.position.set(side * 1.32, 1.88, 3.68);
    const head = new THREE.Mesh(mirrorHeadGeo, m.chromeMat);
    head.position.set(side * 1.44, 2.07, 3.70);
    head.castShadow = true;
    root.add(topArm, botArm, head);
  }
}

function addCockpitInterior(
  root: THREE.Group,
  m: BounderMaterials,
  vrCockpitHidden: THREE.Object3D[]
): void {
  // Recessed dark interior cab box visible behind the semi-transparent windshield
  const cabWall = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.15, 0.12), m.interiorVinylMat);
  cabWall.position.set(0, 1.96, 2.65);
  root.add(cabWall);

  // 1980s brown vinyl dashboard
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.26, 0.56), m.interiorVinylMat);
  dash.position.set(0, 1.56, 3.66);
  root.add(dash);

  // Steering column & large RV steering wheel (driver side = +X)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8), m.darkMetalMat);
  col.position.set(0.58, 1.66, 3.44);
  col.rotation.x = 0.72;
  root.add(col);
  vrCockpitHidden.push(col);

  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 8, 18), m.rubberMat);
  wheel.position.set(0.58, 1.80, 3.28);
  wheel.rotation.x = -0.68;
  root.add(wheel);
  vrCockpitHidden.push(wheel);

  // Dual plush captain's chairs (driver + passenger)
  const seatBackGeo = new THREE.BoxGeometry(0.52, 0.72, 0.14);
  const headrestGeo = new THREE.BoxGeometry(0.30, 0.18, 0.12);
  for (const sx of [-0.58, 0.58]) {
    const back = new THREE.Mesh(seatBackGeo, m.interiorSeatMat);
    back.position.set(sx, 1.82, 2.98);
    back.rotation.x = -0.12;
    const head = new THREE.Mesh(headrestGeo, m.interiorSeatMat);
    head.position.set(sx, 2.24, 2.94);
    root.add(back, head);
    if (sx > 0) {
      vrCockpitHidden.push(back, head);
    }
  }
}

function addSideDetails(root: THREE.Group, m: BounderMaterials): void {
  // Helper for aluminum-framed camper window (stepped >= 14mm layers to prevent Z-fighting)
  const addWindow = (
    side: -1 | 1,
    z: number,
    len: number,
    height: number,
    y: number,
    withBlinds = true
  ): void => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, height + 0.07, len + 0.07), m.chromeMat);
    frame.position.set(side * 1.21, y, z);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.02, height, len), m.glassMat);
    glass.position.set(side * 1.248, y, z);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.02, height + 0.01, 0.035), m.darkMetalMat);
    mullion.position.set(side * 1.264, y, z);
    if (withBlinds) {
      const blinds = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, height - 0.02, len - 0.02),
        m.blindsMat
      );
      blinds.position.set(side * 1.232, y, z);
      root.add(frame, blinds, glass, mullion);
    } else {
      root.add(frame, glass, mullion);
    }
  };

  // --- Passenger / Curb Side (side = -1 -> -X) ---
  // Front passenger cockpit window (see-through into cab interior)
  addWindow(-1, 3.34, 1.12, 0.80, 2.12, false);
  // Living room panoramic camper window
  addWindow(-1, 0.25, 1.56, 0.74, 2.08);
  // Rear bedroom window
  addWindow(-1, -2.42, 1.18, 0.66, 2.10);

  // Entry door (with iconic Breaking Bad masking-tape bullet holes!)
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.86, 0.84), m.doorMat);
  entryDoor.position.set(-1.22, 1.56, 1.86);
  root.add(entryDoor);

  // Chrome vertical entry assist handle beside door
  const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), m.chromeMat);
  grabBar.position.set(-1.28, 1.62, 1.36);
  root.add(grabBar);

  // Fold-out metal entry step under the door
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.74), m.darkMetalMat);
  step.position.set(-1.28, 0.42, 1.86);
  root.add(step);

  // Rolled-up retro striped RV awning along the curbside roofline + aluminum support arms
  const awningRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 4.85, 12), m.awningMat);
  awningRoll.rotation.x = Math.PI * 0.5;
  awningRoll.position.set(-1.29, 2.84, -0.35);
  awningRoll.castShadow = true;
  root.add(awningRoll);

  const awningArmGeo = new THREE.BoxGeometry(0.04, 1.85, 0.055);
  for (const az of [2.04, -2.74]) {
    const arm = new THREE.Mesh(awningArmGeo, m.chromeMat);
    arm.position.set(-1.25, 1.88, az);
    root.add(arm);
  }

  // --- Driver Side (side = +1 -> +X) ---
  // Driver cockpit window (see-through into cab interior)
  addWindow(1, 3.34, 1.12, 0.80, 2.12, false);
  // Dinette window
  addWindow(1, 1.15, 1.44, 0.74, 2.08);
  // Kitchenette window
  addWindow(1, -0.82, 0.98, 0.56, 2.16);
  // Rear bedroom window
  addWindow(1, -2.55, 1.18, 0.66, 2.10);

  // Refrigerator & water-heater louvered service grilles on driver side
  const ventFrameGeo = new THREE.BoxGeometry(0.05, 0.44, 0.56);
  for (const [vz, vy] of [
    [-0.82, 1.24],
    [-1.68, 1.02],
  ] as const) {
    const vent = new THREE.Mesh(ventFrameGeo, m.creamMat);
    vent.position.set(1.23, vy, vz);
    const slats = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.48), m.darkMetalMat);
    slats.position.set(1.242, vy, vz);
    root.add(vent, slats);
  }

  // Side amber & red lower clearance markers along both sides
  const sideMarkerGeo = new THREE.BoxGeometry(0.04, 0.055, 0.11);
  for (const side of [-1, 1]) {
    const frontAmber = new THREE.Mesh(sideMarkerGeo, m.amberMarkerMat);
    frontAmber.position.set(side * 1.23, 0.88, 3.55);
    const midAmber = new THREE.Mesh(sideMarkerGeo, m.amberMarkerMat);
    midAmber.position.set(side * 1.23, 0.88, 0.0);
    const rearRed = new THREE.Mesh(sideMarkerGeo, m.redMarkerMat);
    rearRed.position.set(side * 1.23, 0.88, -3.58);
    root.add(frontAmber, midAmber, rearRed);

    // Wheel-well rubber fender flares & dark recess (offset cleanly proud of ±1.20 hull)
    for (const wz of [2.42, -1.86]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 1.16), m.rubberMat);
      flare.position.set(side * 1.22, 1.02, wz);
      root.add(flare);

      // Dark wheel well recess
      const well = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, 1.08), m.rubberMat);
      well.position.set(side * 1.135, 0.72, wz);
      root.add(well);
    }

    // Rear heavy rubber mudflaps
    const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 0.03), m.rubberMat);
    mudflap.position.set(side * 0.96, 0.38, -2.52);
    root.add(mudflap);
  }
}

function addRoofDetails(root: THREE.Group, m: BounderMaterials): void {
  // 1. Boxy Coleman Mach rooftop A/C shroud
  const acBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.12), m.rubberMat);
  acBase.position.set(0, 3.01, 0.45);
  const acShroud = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.28, 1.04), m.creamMat);
  acShroud.position.set(0, 3.18, 0.45);
  acShroud.castShadow = true;
  const acGrille = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.06), m.darkMetalMat);
  acGrille.position.set(0, 3.18, -0.08);
  root.add(acBase, acShroud, acGrille);

  // 2. Two pop-up roof skylight / vent domes
  const ventBaseGeo = new THREE.BoxGeometry(0.46, 0.08, 0.46);
  const ventLidGeo = new THREE.BoxGeometry(0.50, 0.06, 0.50);
  for (const vz of [2.45, -1.35]) {
    const vBase = new THREE.Mesh(ventBaseGeo, m.darkMetalMat);
    vBase.position.set(0, 3.01, vz);
    const vLid = new THREE.Mesh(ventLidGeo, m.creamMat);
    vLid.position.set(0, 3.11, vz - 0.03);
    vLid.rotation.x = 0.24;
    root.add(vBase, vLid);
  }

  // 3. Breaking Bad Lab Fume-Hood Exhaust Pipe (galvanized chimney + angled hood elbow!)
  const chimneyBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), m.darkMetalMat);
  chimneyBase.position.set(-0.34, 3.01, -2.45);
  const chimneyPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.52, 10),
    m.galvanizedMat
  );
  chimneyPipe.position.set(-0.34, 3.28, -2.45);
  chimneyPipe.castShadow = true;
  const chimneyElbow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.28, 10),
    m.galvanizedMat
  );
  chimneyElbow.position.set(-0.34, 3.50, -2.56);
  chimneyElbow.rotation.x = Math.PI * 0.42;
  root.add(chimneyBase, chimneyPipe, chimneyElbow);

  // 4. Classic folded RV "batwing" TV antenna
  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6), m.chromeMat);
  antMast.position.set(0.55, 3.09, 2.05);
  const antWing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.22), m.creamMat);
  antWing.position.set(0.55, 3.20, 2.05);
  root.add(antMast, antWing);

  // 5. Rear aluminum roof luggage rails
  const sideRailGeo = new THREE.CylinderGeometry(0.018, 0.018, 2.1, 6);
  sideRailGeo.rotateX(Math.PI * 0.5);
  for (const rx of [-1.06, 1.06]) {
    const rail = new THREE.Mesh(sideRailGeo, m.chromeMat);
    rail.position.set(rx, 3.12, -2.85);
    root.add(rail);
  }
  const crossRailGeo = new THREE.CylinderGeometry(0.018, 0.018, 2.14, 6);
  crossRailGeo.rotateZ(Math.PI * 0.5);
  const rearCross = new THREE.Mesh(crossRailGeo, m.chromeMat);
  rearCross.position.set(0, 3.12, -3.88);
  root.add(rearCross);
}

function addRearFaceDetails(root: THREE.Group, m: BounderMaterials): void {
  // Rear bedroom window (stepped non-coplanar layers to prevent Z-fighting)
  const rwFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 0.04), m.chromeMat);
  rwFrame.position.set(0.08, 2.12, -4.06);
  const rwBlinds = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.60, 0.02), m.blindsMat);
  rwBlinds.position.set(0.08, 2.12, -4.082);
  const rwGlass = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.64, 0.02), m.glassMat);
  rwGlass.position.set(0.08, 2.12, -4.098);
  root.add(rwFrame, rwBlinds, rwGlass);

  // 5 upper red roof clearance lights
  const redMarkerGeo = new THREE.BoxGeometry(0.09, 0.045, 0.05);
  for (const mx of [-0.94, -0.34, 0, 0.34, 0.94]) {
    const marker = new THREE.Mesh(redMarkerGeo, m.redMarkerMat);
    marker.position.set(mx, 2.86, -4.06);
    root.add(marker);
  }

  // Vertical chrome roof-access ladder on rear left (+X side)
  const ladderRailGeo = new THREE.CylinderGeometry(0.016, 0.016, 2.38, 6);
  for (const lx of [0.76, 1.06]) {
    const rail = new THREE.Mesh(ladderRailGeo, m.chromeMat);
    rail.position.set(lx, 1.92, -4.16);
    root.add(rail);
  }
  const rungGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6);
  rungGeo.rotateZ(Math.PI * 0.5);
  for (let i = 0; i < 7; i++) {
    const rung = new THREE.Mesh(rungGeo, m.chromeMat);
    rung.position.set(0.91, 0.92 + i * 0.32, -4.16);
    root.add(rung);
  }

  // Rear-mounted spare tire on steel carrier bracket
  const spareTire = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.125, 10, 20), m.tireMat);
  spareTire.position.set(-0.22, 1.18, -4.22);
  spareTire.castShadow = true;
  const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.22, 14), m.darkMetalMat);
  spareHub.rotation.x = Math.PI * 0.5;
  spareHub.position.set(-0.22, 1.18, -4.22);
  root.add(spareTire, spareHub);

  // Dual stacked rectangular taillights & reverse lights
  const tailGeo = new THREE.BoxGeometry(0.32, 0.14, 0.06);
  const revGeo = new THREE.BoxGeometry(0.24, 0.09, 0.06);
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(tailGeo, m.taillightMat);
    tail.position.set(side * 0.96, 1.02, -4.07);
    const rev = new THREE.Mesh(revGeo, m.reverseLightMat);
    rev.position.set(side * 0.96, 0.86, -4.07);
    root.add(tail, rev);
  }

  // Heavy chrome rear bumper + tow hitch + New Mexico license plate + exhaust tailpipe
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 0.22), m.chromeMat);
  rearBumper.position.set(0, 0.62, -4.14);
  rearBumper.castShadow = true;
  root.add(rearBumper);

  const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), m.darkMetalMat);
  hitch.position.set(0, 0.48, -4.22);
  root.add(hitch);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.02), m.plateMat);
  rearPlate.position.set(0.38, 1.02, -4.072);
  root.add(rearPlate);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.52, 8), m.galvanizedMat);
  exhaust.rotation.x = Math.PI * 0.5;
  exhaust.position.set(0.76, 0.44, -4.12);
  root.add(exhaust);
}

/**
 * High-detail procedural 1986 Fleetwood Bounder Class-A Motorhome ("The Krystal Ship"
 * from Breaking Bad, 100% code, zero external assets).
 * Local coordinate system: +Z = forward, +Y = up, X = width (centered on 0).
 * Dimensions: ~8.2 m long, ~2.44 m wide, ~3.15 m tall.
 */
export function buildFleetwoodBounder(): BuiltCar {
  const root = new THREE.Group();
  root.name = 'Car-FleetwoodBounder-1986';

  const m = createBounderMaterials();

  // 1. Main boxy 1986 Class-A aluminum body shell with genuinely open front cab greenhouse:
  //    a) Continuous full-length lower hull belt (y = 0.56..1.68) with 4-band Bounder stripes
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.40, 1.12, 8.10), m.lowerHullMats);
  lowerHull.position.set(0, 1.12, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  root.add(lowerHull);

  //    b) Upper rear living cabin (y = 1.68..2.98, z = -4.05..2.65)
  const rearUpperHull = new THREE.Mesh(new THREE.BoxGeometry(2.40, 1.30, 6.70), m.upperHullMats);
  rearUpperHull.position.set(0, 2.33, -0.70);
  rearUpperHull.castShadow = true;
  rearUpperHull.receiveShadow = true;
  root.add(rearUpperHull);

  //    c) Upper front cab roof cap (y = 2.60..2.98, z = 2.65..4.05) + A-pillars framing windshield
  const cabRoofCap = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.38, 1.40), m.creamMat);
  cabRoofCap.position.set(0, 2.79, 3.35);
  cabRoofCap.castShadow = true;
  cabRoofCap.receiveShadow = true;
  root.add(cabRoofCap);

  const aPillarGeo = new THREE.BoxGeometry(0.12, 0.96, 0.14);
  for (const px of [-1.13, 1.13]) {
    const pillar = new THREE.Mesh(aPillarGeo, m.creamMat);
    pillar.position.set(px, 2.14, 3.96);
    pillar.rotation.x = -0.11;
    pillar.castShadow = true;
    root.add(pillar);
  }

  // Dark steel chassis frame & underbody generator/tanks between axles
  const frameRail = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.20, 7.20), m.darkMetalMat);
  frameRail.position.set(0, 0.48, 0);
  root.add(frameRail);

  // Chrome aluminum rub-rails along upper roof edges
  const roofTrimGeo = new THREE.BoxGeometry(0.05, 0.07, 8.14);
  for (const sx of [-1.205, 1.205]) {
    const trim = new THREE.Mesh(roofTrimGeo, m.chromeMat);
    trim.position.set(sx, 2.96, 0);
    root.add(trim);
  }

  // 2. Detailed assemblies
  const vrCockpitHidden: THREE.Object3D[] = [cabRoofCap];
  addFrontFaceDetails(root, m, vrCockpitHidden);
  addCockpitInterior(root, m, vrCockpitHidden);
  addSideDetails(root, m);
  addRoofDetails(root, m);
  addRearFaceDetails(root, m);

  // 3. Heavy-duty RV wheels (steerable front single tires + wider dual-tire "dually" rear axle)
  const wheelGeos = getRvWheelGeometries();
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -1.08, z: 2.42, front: true },
    { x: 1.08, z: 2.42, front: true },
    { x: -1.00, z: -1.86, front: false },
    { x: 1.00, z: -1.86, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, WHEEL_RADIUS, (spinGroup, ws) => {
    const tire = new THREE.Mesh(
      ws.front ? wheelGeos.frontTireGeo : wheelGeos.rearTireGeo,
      m.tireMat
    );
    tire.castShadow = true;
    const rim = new THREE.Mesh(
      ws.front ? wheelGeos.frontRimGeo : wheelGeos.rearRimGeo,
      m.chromeMat
    );
    spinGroup.add(tire, rim);
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    headlightMat: m.headlightMat,
    taillightMat: m.taillightMat,
    primaryPaintMat: m.creamMat,
    secondaryPaintMat: m.roofMat,
    reverseLightMat: m.reverseLightMat,
    vrCockpitHidden,
    vrCockpitOffset: { fwd: 3.66, left: 0.56, y: 1.74 },
  };
}
