import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  geo.dispose();
  return g;
}

export interface CarStyle {
  name: string;
  bodyColor: number;
  accentColor: number;
  interiorColor: number;
}

export interface BuiltCar {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  primaryPaintMat?: THREE.MeshStandardMaterial;
  secondaryPaintMat?: THREE.MeshStandardMaterial;
  reverseLightMat?: THREE.MeshStandardMaterial;
  fluxMat?: THREE.MeshStandardMaterial;
  underglowMat?: THREE.MeshStandardMaterial;
  scannerLeds?: THREE.Mesh[];
  redLightMat?: THREE.MeshStandardMaterial;
  blueLightMat?: THREE.MeshStandardMaterial;
  crankPivot?: THREE.Object3D;
  pedalPivots?: THREE.Object3D[];
  kickstandPivot?: THREE.Object3D;
  /** Exterior cabin/glass/roof meshes hidden while driving this vehicle in VR so sightlines stay 100% clear. */
  vrCockpitHidden?: THREE.Object3D[];
  /** Exact steering-wheel center in car-local space (+Z = forward, +X = driver left, +Y = height above ground). Driver eye position is derived directly from this cockpit anchor. */
  vrCockpitOffset?: { fwd: number; left: number; y: number };
}

interface SharedRetroCarAssets {
  darkMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  extrudeGeo: THREE.ExtrudeGeometry;
  cabinExtrudeGeo: THREE.ExtrudeGeometry;
  doorSillsGeo: THREE.BufferGeometry;
  interiorTrimGeo: THREE.BufferGeometry;
  interiorSeatsGeo: THREE.BufferGeometry;
  skirtGeo: THREE.BoxGeometry;
  windshieldGeo: THREE.BoxGeometry;
  sideWindowsGeo: THREE.BoxGeometry;
  strakeGeo: THREE.BoxGeometry;
  rearGrilleGeo: THREE.BoxGeometry;
  wingBladeGeo: THREE.BoxGeometry;
  strutGeo: THREE.BoxGeometry;
  headlightGeo: THREE.BoxGeometry;
  tailBarGeo: THREE.BoxGeometry;
  exhaustGeo: THREE.CylinderGeometry;
  wheelGeo: THREE.CylinderGeometry;
  rimGeo: THREE.CylinderGeometry;
}

let cachedRetroCarAssets: SharedRetroCarAssets | null = null;

function getRetroCarSharedAssets(): SharedRetroCarAssets {
  if (cachedRetroCarAssets) return cachedRetroCarAssets;

  // Lower 80s wedge body with recessed hollow cockpit tub (y = 0.34..0.74)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-2.2, 0.30);  // rear lower bumper
  sideShape.lineTo(2.22, 0.28);  // front chin splitter
  sideShape.lineTo(2.25, 0.52);  // low wedge nose
  sideShape.lineTo(1.25, 0.74);  // hood slope
  sideShape.lineTo(0.88, 0.74);  // firewall cowl edge
  sideShape.lineTo(0.84, 0.34);  // front footwell wall
  sideShape.lineTo(-0.74, 0.34); // cabin floor pan
  sideShape.lineTo(-0.78, 0.76); // rear engine bulkhead
  sideShape.lineTo(-1.82, 0.78); // rear deck
  sideShape.lineTo(-2.22, 0.78); // rear deck tail
  sideShape.closePath();

  const bodyWidth = 1.92;
  const extrudeGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  // Rotate so shape's +X maps to +Z (car forward) and extrude depth centers along X
  extrudeGeo.translate(0, 0, -bodyWidth * 0.5);
  extrudeGeo.rotateY(-Math.PI * 0.5);

  // Merged left/right painted outer door sills closing the recessed cockpit tub (1 draw call!)
  const sillParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.94, 0.94]) {
    const sill = new THREE.BoxGeometry(0.10, 0.44, 1.72);
    sill.translate(sx, 0.56, 0.05);
    sillParts.push(normalizeForMerge(sill));
  }
  const doorSillsGeo = mergeGeometries(sillParts, false)!;
  for (const p of sillParts) p.dispose();

  // Merged dark interior trim (full-width dash, center console, shifter, door cards & slim A-pillars)
  const trimParts: THREE.BufferGeometry[] = [];
  const addTrimBox = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): void => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx !== 0) g.rotateX(rx);
    if (rz !== 0) g.rotateZ(rz);
    g.translate(x, y, z);
    trimParts.push(normalizeForMerge(g));
  };
  addTrimBox(1.70, 0.07, 0.30, 0, 0.72, 0.72); // Upper dashboard
  addTrimBox(1.66, 0.14, 0.18, 0, 0.62, 0.76); // Lower dashboard
  addTrimBox(0.24, 0.24, 1.24, 0, 0.46, 0.08); // Center console tunnel
  addTrimBox(0.025, 0.12, 0.025, 0.02, 0.64, 0.34, -0.15); // Gated shifter lever
  for (const sx of [-1, 1]) {
    addTrimBox(0.03, 0.38, 1.50, sx * 0.865, 0.54, 0.05); // Interior door card
    addTrimBox(0.045, 0.045, 0.92, sx * 0.84, 0.98, 0.80, 0.487, sx * 0.08); // Slim A-pillar
  }
  const interiorTrimGeo = mergeGeometries(trimParts, false)!;
  for (const p of trimParts) p.dispose();

  // Merged 80s bucket seats (tinted per car via `style.interiorColor`)
  const seatParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.41, 0.41]) {
    const cush = new THREE.BoxGeometry(0.44, 0.09, 0.46);
    cush.translate(sx, 0.40, -0.06);
    seatParts.push(normalizeForMerge(cush));
    const back = new THREE.BoxGeometry(0.42, 0.50, 0.09);
    back.rotateX(-0.22);
    back.translate(sx, 0.66, -0.32);
    seatParts.push(normalizeForMerge(back));
  }
  const interiorSeatsGeo = mergeGeometries(seatParts, false)!;
  for (const p of seatParts) p.dispose();

  // Upper greenhouse/roof profile (hidden while driving this car in VR so wheel & sightlines stay 100% clear)
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(1.22, 0.73);  // windshield base
  cabinShape.lineTo(0.42, 1.18);  // steeply raked windshield
  cabinShape.lineTo(-0.78, 1.18); // roof line
  cabinShape.lineTo(-1.82, 0.86); // louvered fastback rear deck
  cabinShape.lineTo(-1.82, 0.73); // beltline closure
  cabinShape.closePath();

  const cabinWidth = 1.88;
  const cabinExtrudeGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinWidth,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  cabinExtrudeGeo.translate(0, 0, -cabinWidth * 0.5);
  cabinExtrudeGeo.rotateY(-Math.PI * 0.5);

  const exhaustGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8);
  exhaustGeo.rotateX(Math.PI * 0.5);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 16);
  wheelGeo.rotateZ(Math.PI * 0.5);

  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.30, 10);
  rimGeo.rotateZ(Math.PI * 0.5);

  cachedRetroCarAssets = {
    darkMat: new THREE.MeshStandardMaterial({
      color: 0x16141e,
      roughness: 0.65,
      metalness: 0.25,
    }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0x1a1e33,
      roughness: 0.08,
      metalness: 0.85,
      envMapIntensity: 1.8,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xe6e8f0,
      roughness: 0.15,
      metalness: 0.92,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x18181d,
      roughness: 0.88,
      metalness: 0.05,
    }),
    extrudeGeo,
    cabinExtrudeGeo,
    doorSillsGeo,
    interiorTrimGeo,
    interiorSeatsGeo,
    skirtGeo: new THREE.BoxGeometry(1.96, 0.16, 4.35),
    windshieldGeo: new THREE.BoxGeometry(1.62, 0.06, 0.92),
    sideWindowsGeo: new THREE.BoxGeometry(2.07, 0.24, 1.24),
    strakeGeo: new THREE.BoxGeometry(0.06, 0.04, 1.25),
    rearGrilleGeo: new THREE.BoxGeometry(1.78, 0.22, 0.08),
    wingBladeGeo: new THREE.BoxGeometry(1.98, 0.07, 0.34),
    strutGeo: new THREE.BoxGeometry(0.08, 0.28, 0.22),
    headlightGeo: new THREE.BoxGeometry(0.42, 0.11, 0.08),
    tailBarGeo: new THREE.BoxGeometry(1.72, 0.12, 0.08),
    exhaustGeo,
    wheelGeo,
    rimGeo,
  };

  return cachedRetroCarAssets;
}

/**
 * Procedural 1980s wedge supercar (Miami Testarossa / Countach inspired)
 * built from cached shared geometries & trim materials with per-instance paint & lights.
 */
export function buildRetroCar(style: CarStyle): BuiltCar {
  const shared = getRetroCarSharedAssets();
  const root = new THREE.Group();
  root.name = `Car-${style.name}`;

  const paintMat = new THREE.MeshStandardMaterial({
    color: style.bodyColor,
    roughness: 0.16,
    metalness: 0.62,
    envMapIntensity: 1.5,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: style.accentColor,
    roughness: 0.45,
    metalness: 0.35,
  });

  // Headlights & taillights allowed > 1.0 emissive for crisp bloom (per-car for brake/headlight state)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4a8,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xff1e42,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  const chassis = new THREE.Mesh(shared.extrudeGeo, paintMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  const doorSills = new THREE.Mesh(shared.doorSillsGeo, paintMat);
  doorSills.castShadow = true;
  doorSills.receiveShadow = true;
  root.add(doorSills);

  const interiorTrim = new THREE.Mesh(shared.interiorTrimGeo, shared.darkMat);
  const seatMat = new THREE.MeshStandardMaterial({
    color: style.interiorColor,
    roughness: 0.78,
    metalness: 0.06,
  });
  const interiorSeats = new THREE.Mesh(shared.interiorSeatsGeo, seatMat);
  root.add(interiorTrim, interiorSeats);

  const upperCabin = new THREE.Mesh(shared.cabinExtrudeGeo, paintMat);
  upperCabin.castShadow = true;
  upperCabin.receiveShadow = true;
  root.add(upperCabin);

  // Lower dark rocker skirt / diffuser
  const skirt = new THREE.Mesh(shared.skirtGeo, shared.darkMat);
  skirt.position.set(0, 0.26, 0.0);
  skirt.castShadow = true;
  root.add(skirt);

  // Cabin glass greenhouse (offset cleanly proud of beveled chassis to prevent Z-fighting)
  const windshield = new THREE.Mesh(shared.windshieldGeo, shared.glassMat);
  windshield.position.set(0, 1.01, 0.86);
  windshield.rotation.x = 0.487;
  root.add(windshield);

  const sideWindows = new THREE.Mesh(shared.sideWindowsGeo, shared.glassMat);
  sideWindows.position.set(0, 0.98, -0.22);
  root.add(sideWindows);

  // Iconic 80s side air-intake strakes (Testarossa ribs)
  for (const side of [-1, 1]) {
    for (let r = 0; r < 3; r++) {
      const strake = new THREE.Mesh(shared.strakeGeo, trimMat);
      strake.position.set(side * 1.025, 0.46 + r * 0.09, -0.35);
      root.add(strake);
    }
  }

  // Rear 80s louvered engine grille + wing spoiler (proud of chassis rear bevel at z = -2.27)
  const rearGrille = new THREE.Mesh(shared.rearGrilleGeo, shared.darkMat);
  rearGrille.position.set(0, 0.62, -2.26);
  root.add(rearGrille);

  const wingBlade = new THREE.Mesh(shared.wingBladeGeo, paintMat);
  wingBlade.position.set(0, 1.08, -2.02);
  wingBlade.castShadow = true;
  root.add(wingBlade);

  for (const sx of [-0.76, 0.76]) {
    const strut = new THREE.Mesh(shared.strutGeo, trimMat);
    strut.position.set(sx, 0.92, -2.02);
    root.add(strut);
  }

  // Glowing front headlights (proud of chassis front bevel at z = 2.30)
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(shared.headlightGeo, headlightMat);
    hl.position.set(sx, 0.48, 2.29);
    root.add(hl);
  }

  // Glowing rear taillight bar (proud of rearGrille back face at z = -2.30)
  const tailBar = new THREE.Mesh(shared.tailBarGeo, taillightMat);
  tailBar.position.set(0, 0.66, -2.285);
  root.add(tailBar);

  // Dual chrome exhaust tips
  for (const sx of [-0.55, 0.55]) {
    const ex = new THREE.Mesh(shared.exhaustGeo, shared.chromeMat);
    ex.position.set(sx, 0.24, -2.26);
    root.add(ex);
  }

  // 4 Wheels (front pair inside steering pivots)
  const wheelSpecs: readonly WheelSpec[] = [
    { x: -0.94, z: 1.32, front: true },
    { x: 0.94, z: 1.32, front: true },
    { x: -0.96, z: -1.32, front: false },
    { x: 0.96, z: -1.32, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, 0.34, (spinGroup) => {
    const tire = new THREE.Mesh(shared.wheelGeo, shared.tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(shared.rimGeo, shared.chromeMat);
    spinGroup.add(tire, rim);
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    headlightMat,
    taillightMat,
    primaryPaintMat: paintMat,
    secondaryPaintMat: trimMat,
    vrCockpitHidden: [upperCabin, windshield, sideWindows],
    vrCockpitOffset: { fwd: 0.46, left: 0.40, y: 0.79 },
  };
}
