import * as THREE from 'three';
import type { BuiltCar } from './CarBuilder';
import { attachWheelSet, type WheelSpec } from './VehicleKit';

function createBrushedSteelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Cold-rolled 30X stainless steel base tone
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#cfd5dc');
  grad.addColorStop(0.5, '#bcc3cc');
  grad.addColorStop(1, '#aeb6c0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Fine horizontal brushed grain streaks
  for (let y = 0; y < 256; y += 2) {
    const bright = (y * 17) % 5 === 0;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.09)' : 'rgba(30,36,44,0.06)';
    ctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 256;
    const w = 18 + (i % 64);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(24,28,34,0.05)';
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-detail procedural Tesla Cybertruck (~5.68m long, ~2.12m wide, ~1.79m peak height).
 * Features brushed stainless-steel exoskeleton, razor-sharp triangular roofline,
 * ribbed tonneau bed cover, trapezoidal off-road wheel arches, full-width front & rear
 * LED lightbars, Giga-wiper, visible minimalist interior with center touchscreen & yoke,
 * underbody HV battery pack, and 35" angular aero-cover off-road wheels.
 */
export function buildCybertruck(): BuiltCar {
  const root = new THREE.Group();
  root.name = 'Car-TeslaCybertruck';

  const steelTex = createBrushedSteelTexture();
  const steelMat = new THREE.MeshStandardMaterial({
    map: steelTex,
    color: 0xd4dae2,
    roughness: 0.24,
    metalness: 0.9,
    envMapIntensity: 1.75,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7b838e,
    roughness: 0.36,
    metalness: 0.82,
  });

  const armorTrimMat = new THREE.MeshStandardMaterial({
    color: 0x181a1f,
    roughness: 0.82,
    metalness: 0.14,
  });

  const tonneauMat = new THREE.MeshStandardMaterial({
    color: 0x20232a,
    roughness: 0.72,
    metalness: 0.28,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x101520,
    roughness: 0.07,
    metalness: 0.86,
    envMapIntensity: 2.0,
    transparent: true,
    opacity: 0.84,
  });

  const interiorDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e24,
    roughness: 0.85,
    metalness: 0.05,
  });

  const interiorWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.6,
    metalness: 0.05,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16171b,
    roughness: 0.92,
    metalness: 0.04,
  });

  const aeroCapMat = new THREE.MeshStandardMaterial({
    color: 0x23262e,
    roughness: 0.48,
    metalness: 0.55,
  });

  // Full-width LED lightbars (> 1.0 emissive for crisp bloom)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4faff,
    emissive: 0xdbf0ff,
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2238,
    emissive: 0xff162e,
    emissiveIntensity: 1.65,
    roughness: 0.16,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2f2ff,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.34, // Keep interior surface <= 0.35
    roughness: 0.2,
  });

  // 1. Main Razor-Sharp Stainless Steel Exoskeleton with recessed hollow cockpit tub (y = 0.62..1.18)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.82, 0.54); // Rear lower bumper edge
  bodyShape.lineTo(2.8, 0.5);    // Front lower skid edge
  bodyShape.lineTo(2.84, 0.94);  // Sharp front nose corner (lightbar)
  bodyShape.lineTo(1.76, 1.18);  // Flat sloped hood / frunk
  bodyShape.lineTo(1.22, 1.18);  // Firewall cowl edge
  bodyShape.lineTo(1.18, 0.64);  // Front footwell wall
  bodyShape.lineTo(-0.62, 0.64); // Cabin floor pan
  bodyShape.lineTo(-0.68, 1.18); // Rear cab bulkhead
  bodyShape.lineTo(-2.84, 1.18); // Rear tailgate top lip (red lightbar)
  bodyShape.closePath();

  const bodyW = 2.02;
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 1,
  });
  bodyGeo.translate(0, 0, -bodyW * 0.5);
  bodyGeo.rotateY(-Math.PI * 0.5);

  const chassis = new THREE.Mesh(bodyGeo, steelMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Outer brushed-steel door sills closing left/right sides of the recessed Cybertruck cabin
  const ctDoorWallGeo = new THREE.BoxGeometry(0.08, 0.56, 1.92);
  for (const sx of [-0.97, 0.97]) {
    const doorWall = new THREE.Mesh(ctDoorWallGeo, steelMat);
    doorWall.position.set(sx, 0.90, 0.28);
    doorWall.castShadow = true;
    doorWall.receiveShadow = true;
    root.add(doorWall);
  }

  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(1.74, 1.17);  // Front windshield base
  cabinShape.lineTo(0.24, 1.8);   // Iconic triangular roof apex
  cabinShape.lineTo(-2.76, 1.3);  // Straight descending fastback/tonneau roofline
  cabinShape.lineTo(-2.76, 1.17); // Beltline closure
  cabinShape.closePath();

  const cabinW = 1.98;
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 1,
  });
  cabinGeo.translate(0, 0, -cabinW * 0.5);
  cabinGeo.rotateY(-Math.PI * 0.5);

  const upperCabin = new THREE.Mesh(cabinGeo, steelMat);
  upperCabin.castShadow = true;
  upperCabin.receiveShadow = true;
  root.add(upperCabin);

  // 2. Heavy Matte-Black Lower Bumpers, Rocker Panels & Underbody HV Battery Pack
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.32), armorTrimMat);
  frontBumper.position.set(0, 0.56, 2.74);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.32), armorTrimMat);
  rearBumper.position.set(0, 0.58, -2.74);
  rearBumper.castShadow = true;
  root.add(rearBumper);

  // Lower rocker skirts & armored underbody HV battery pack (between front & rear axles)
  const batteryPack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 2.75), armorTrimMat);
  batteryPack.position.set(0, 0.42, 0.0);
  batteryPack.castShadow = true;
  root.add(batteryPack);

  const hvStripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
  for (const sx of [-0.9, 0.9]) {
    const hvTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 2.1), hvStripeMat);
    hvTrim.position.set(sx, 0.43, 0.0);
    root.add(hvTrim);
  }

  for (const sx of [-1.02, 1.02]) {
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 2.24), armorTrimMat);
    rocker.position.set(sx, 0.53, 0.0);
    root.add(rocker);
  }

  // 3. Signature Trapezoidal Matte-Black Wheel Arch Flares (non-coplanar widths to prevent Z-fighting)
  const buildWheelArch = (sx: number, wz: number): void => {
    const archGroup = new THREE.Group();
    archGroup.position.set(sx, 0.44, wz);
    // Top flat lip (slightly wider than angled legs so corner junctions never Z-fight)
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.72), armorTrimMat);
    topLip.position.set(0, 0.58, 0);
    // Angled front & rear trapezoidal legs
    const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.56, 0.1), armorTrimMat);
    frontLeg.position.set(0, 0.32, 0.46);
    frontLeg.rotation.x = -0.44;
    const rearLeg = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.56, 0.1), armorTrimMat);
    rearLeg.position.set(0, 0.32, -0.46);
    rearLeg.rotation.x = 0.44;
    // Recessed dark wheel well backing (proud of chassis side at ±1.038)
    const well = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.54, 0.94), interiorDarkMat);
    well.position.set(sx > 0 ? 0.04 : -0.04, 0.26, 0);
    archGroup.add(topLip, frontLeg, rearLeg, well);
    root.add(archGroup);
  };

  for (const sx of [-1.01, 1.01]) {
    buildWheelArch(sx, 1.72);
    buildWheelArch(sx, -1.72);
  }

  // 4. Giant Flat Raked Windshield, Panoramic Roof Glass & Triangular Side Windows
  const vrCockpitHidden: THREE.Object3D[] = [upperCabin];
  const wsLen = Math.hypot(1.76 - 0.24, 1.8 - 1.18); // ~1.64m
  const wsAngle = Math.atan2(1.8 - 1.18, 1.76 - 0.24);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.05, wsLen - 0.06), glassMat);
  windshield.position.set(0, 1.532, 1.012);
  windshield.rotation.x = wsAngle;
  root.add(windshield);
  vrCockpitHidden.push(windshield);

  // Iconic single giant "Giga-Wiper" resting on left A-pillar (proud of windshield glass)
  const gigaWiper = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 1.32), armorTrimMat);
  gigaWiper.position.set(-0.76, 1.575, 1.045);
  gigaWiper.rotation.x = wsAngle;
  root.add(gigaWiper);
  vrCockpitHidden.push(gigaWiper);

  // Angular side window greenhouse (offset cleanly >= 24mm outside chassis side at ±1.038)
  const sideWinShape = new THREE.Shape();
  sideWinShape.moveTo(1.42, 1.18);
  sideWinShape.lineTo(0.24, 1.74);
  sideWinShape.lineTo(-0.88, 1.54);
  sideWinShape.lineTo(-0.88, 1.16);
  sideWinShape.closePath();

  const sideWinGeo = new THREE.ShapeGeometry(sideWinShape);
  sideWinGeo.rotateY(-Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const winMesh = new THREE.Mesh(sideWinGeo, glassMat);
    winMesh.position.set(side * (bodyW * 0.5 + 0.052), 0, 0);
    if (side < 0) {
      winMesh.rotation.y = Math.PI;
      winMesh.position.x = -(bodyW * 0.5 + 0.052);
    }
    root.add(winMesh);
    vrCockpitHidden.push(winMesh);

    // Black B-pillar divider & door panel seam lines (proud of glass & chassis)
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.56, 0.08), armorTrimMat);
    bPillar.position.set(side * (bodyW * 0.5 + 0.062), 1.44, 0.18);
    root.add(bPillar);

    for (const seamZ of [1.18, 0.16, -0.88]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.62, 0.015), darkSteelMat);
      seam.position.set(side * (bodyW * 0.5 + 0.048), 0.88, seamZ);
      root.add(seam);
    }

    // Angular triangular side mirrors
    const mirror = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), armorTrimMat);
    mirror.rotation.z = side * Math.PI * 0.5;
    mirror.position.set(side * 1.14, 1.18, 0.96);
    root.add(mirror);
  }

  // 5. Ribbed Retractable Tonneau Cover (raised cleanly above rear exoskeleton slope)
  const bedLen = Math.hypot(-0.82 - -2.74, 1.62 - 1.3);
  const bedAngle = Math.atan2(1.62 - 1.3, -0.82 - -2.74);
  const tonneauBase = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, bedLen), tonneauMat);
  tonneauBase.position.set(0, 1.512, -1.78);
  tonneauBase.rotation.x = -bedAngle;
  root.add(tonneauBase);

  for (let r = 0; r < 9; r++) {
    const t = (r + 0.5) / 9;
    const rz = -0.88 - t * 1.82;
    const ry = 1.675 - t * 0.305;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.025, 0.06), armorTrimMat);
    slat.position.set(0, ry, rz);
    slat.rotation.x = -bedAngle;
    root.add(slat);
  }

  // 6. Visible Minimalist Cabin Interior (stays visible inside the hollow VR cockpit!)
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'Cybertruck-Interior';
  root.add(interiorGroup);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 0.42), interiorWhiteMat);
  dash.position.set(0, 1.12, 1.00);
  interiorGroup.add(dash);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 1.38), interiorDarkMat);
  centerConsole.position.set(0, 0.81, 0.28);
  interiorGroup.add(centerConsole);

  const centerScreen = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.025), screenMat);
  centerScreen.position.set(0, 1.24, 0.84);
  interiorGroup.add(centerScreen);

  // Static exterior yoke (hidden in VR because interactive VR steering wheel replaces it)
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.04), interiorDarkMat);
  yoke.position.set(0.44, 1.20, 0.68);
  interiorGroup.add(yoke);
  vrCockpitHidden.push(yoke);

  for (const sx of [-0.46, 0.46]) {
    const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.50), interiorDarkMat);
    seatCushion.position.set(sx, 0.72, 0.20);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.11), interiorDarkMat);
    seatBack.position.set(sx, 1.06, -0.06);
    seatBack.rotation.x = -0.18;
    interiorGroup.add(seatCushion, seatBack);
  }

  // Slim angular Cybertruck A-pillars framing the raked windshield
  for (const sx of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, wsLen - 0.08), armorTrimMat);
    aPillar.position.set(sx * 0.90, 1.49, 0.99);
    aPillar.rotation.x = wsAngle;
    interiorGroup.add(aPillar);
  }

  // 7. Signature Full-Width Front White LED Lightbar & Recessed Headlight Pods
  const frontLightbar = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.065, 0.07), headlightMat);
  frontLightbar.position.set(0, 0.93, 2.865);
  root.add(frontLightbar);

  for (const sx of [-0.74, 0.74]) {
    const lowBeam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.06), headlightMat);
    lowBeam.position.set(sx, 0.64, 2.885);
    root.add(lowBeam);
  }

  // 8. Signature Full-Width Rear Red LED Tailbar + Reverse Light Strip
  const rearLightbar = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.075, 0.07), taillightMat);
  rearLightbar.position.set(0, 1.19, -2.865);
  root.add(rearLightbar);

  const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.06), reverseLightMat);
  revStrip.position.set(0, 0.66, -2.885);
  root.add(revStrip);

  // 9. Four Massive 35" Angular Off-Road Wheels with Cybertruck Aero Hubcaps
  const wheelRadius = 0.44;
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.32, 18);
  tireGeo.rotateZ(Math.PI * 0.5);
  const aeroGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.34, 7); // Iconic 7-sided geometric aero cover!
  aeroGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.36, 7);
  hubGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = new THREE.BoxGeometry(0.35, 0.035, 0.24);

  const wheelSpecs: readonly WheelSpec[] = [
    { x: -0.98, z: 1.72, front: true },
    { x: 0.98, z: 1.72, front: true },
    { x: -0.98, z: -1.72, front: false },
    { x: 0.98, z: -1.72, front: false },
  ];

  const { wheels, frontWheelPivots } = attachWheelSet(root, wheelSpecs, wheelRadius, (spinGroup) => {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const aeroCap = new THREE.Mesh(aeroGeo, aeroCapMat);
    const hub = new THREE.Mesh(hubGeo, darkSteelMat);
    spinGroup.add(tire, aeroCap, hub);

    // 7 geometric radial ribs on the aero cover
    for (let s = 0; s < 7; s++) {
      const ang = (s / 7) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, armorTrimMat);
      spoke.position.set(0, Math.sin(ang) * 0.14, Math.cos(ang) * 0.14);
      spoke.rotation.x = -ang;
      spinGroup.add(spoke);
    }
  });

  return {
    root,
    wheels,
    frontWheelPivots,
    headlightMat,
    taillightMat,
    primaryPaintMat: steelMat,
    secondaryPaintMat: darkSteelMat,
    reverseLightMat,
    vrCockpitHidden,
    vrCockpitOffset: { fwd: 0.66, left: 0.44, y: 1.20 },
  };
}
