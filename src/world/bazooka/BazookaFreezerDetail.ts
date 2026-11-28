import * as THREE from 'three';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

export interface BazookaFreezerDetailDeps {
  wb: WorldBuilder;
  interiorGroup: THREE.Group;
  minX: number; // 86.2
  maxX: number; // 93.2
  minZ: number; // 16.0
  freezerSplitZ: number; // 21.4
  baseY: number;
  floorY: number;
  lowerH: number;
  fDoorMinX: number;
  fDoorW: number;
  fDoorH: number;
}

export interface BazookaFreezerDetailHandle {
  update(elapsed: number, dt: number): void;
}

function getThermometerTexture(): THREE.CanvasTexture {
  return getCachedTexture('bazooka-freezer-thermo', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#0e1520';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('COLD ROOM TEMP', 18, 30);

    ctx.fillStyle = '#070b12';
    ctx.fillRect(16, 44, 224, 66);
    ctx.fillStyle = '#ff384c';
    ctx.font = '900 46px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('-18.4°C', 128, 79);

    return makeCanvasTexture(c);
  });
}

function getCryoCartonTexture(key: string, title: string, accentHex: string): THREE.CanvasTexture {
  return getCachedTexture(`bazooka-cryo-${key}`, () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#e8f1f8';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 256, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAZOOKA FROZEN FOODS', 128, 21);

    ctx.fillStyle = '#142030';
    ctx.font = '900 26px Impact, Arial, sans-serif';
    ctx.fillText(title, 128, 74);

    ctx.fillStyle = '#0284c7';
    ctx.font = '700 14px monospace';
    ctx.fillText('KEEP FROZEN -18°C · 10 KG', 128, 108);
    return makeCanvasTexture(c);
  });
}

function getPorkMarblingTexture(): THREE.CanvasTexture {
  return getCachedTexture('bazooka-pork-side-tex', () => {
    const [c, ctx] = createCanvas(256, 256);
    // Pale rosy pork skin/fat base with inner meat marbling gradient
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#f2d8ce');
    grad.addColorStop(0.42, '#e6b8ac');
    grad.addColorStop(0.55, '#b84a48');
    grad.addColorStop(0.82, '#9e3434');
    grad.addColorStop(1, '#d99b8c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle fat marbling & rib striations
    ctx.strokeStyle = 'rgba(255, 238, 230, 0.45)';
    ctx.lineWidth = 4;
    for (let y = 38; y < 220; y += 22) {
      ctx.beginPath();
      ctx.moveTo(126, y);
      ctx.quadraticCurveTo(180, y - 6, 234, y + 4);
      ctx.stroke();
    }
    return makeCanvasTexture(c);
  });
}

function buildHangingPorkSide(
  hookMat: THREE.Material,
  porkMat: THREE.Material,
  meatDeepMat: THREE.Material,
  boneMat: THREE.Material
): THREE.Group {
  const pivot = new THREE.Group();

  // Stainless S-hook & short hanger rod
  const hangerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 6), hookMat);
  hangerRod.position.y = -0.24;
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 10), hookMat);
  hookRing.position.y = -0.5;
  pivot.add(hangerRod, hookRing);

  // Upper hind-leg shank (bone + hock hanging from hook)
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 0.34, 8), boneMat);
  shank.position.set(0, -0.68, 0);
  pivot.add(shank);

  // Sculpted upper ham / thigh bulge
  const ham = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), porkMat);
  ham.scale.set(0.72, 1.35, 1.05);
  ham.position.set(0.02, -1.04, 0.02);
  pivot.add(ham);

  // Main curved torso / ribcage half (flat cut face on one side, rounded rind on the other)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.19, 0.72, 10), porkMat);
  torso.scale.set(0.62, 1.0, 1.15);
  torso.position.set(0.01, -1.56, 0.03);
  torso.rotation.z = 0.06;
  pivot.add(torso);

  // Inner exposed red meat cavity / rib section
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.66, 0.34), meatDeepMat);
  cavity.position.set(-0.11, -1.56, 0.02);
  cavity.rotation.z = 0.06;
  pivot.add(cavity);

  // Lower shoulder & foreleg taper
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), porkMat);
  shoulder.scale.set(0.68, 1.15, 0.96);
  shoulder.position.set(-0.02, -2.02, -0.02);
  pivot.add(shoulder);

  const foreShank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.28, 7), boneMat);
  foreShank.position.set(-0.04, -2.28, -0.04);
  foreShank.rotation.z = -0.15;
  pivot.add(foreShank);

  return pivot;
}

function buildHangingHamAndSausage(
  hookMat: THREE.Material,
  smokedMat: THREE.Material,
  twineMat: THREE.Material,
  sausageMat: THREE.Material
): THREE.Group {
  const pivot = new THREE.Group();

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6), hookMat);
  rod.position.y = -0.28;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 10), hookMat);
  hook.position.y = -0.58;
  pivot.add(rod, hook);

  // Large cured ham / beef primal roast with butcher twine rings
  const roast = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.52, 6, 10), smokedMat);
  roast.scale.set(0.88, 1.0, 0.78);
  roast.position.y = -1.04;
  pivot.add(roast);

  for (const ty of [-0.82, -0.98, -1.14, -1.28]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.008, 5, 12), twineMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.scale.set(0.92, 0.82, 1);
    ring.position.y = ty;
    pivot.add(ring);
  }

  // Pair of smoked sausages dangling slightly beside the primal cut
  for (const sx of [-0.14, 0.14]) {
    const link = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 5, 8), sausageMat);
    link.position.set(sx, -1.56, 0.02);
    link.rotation.z = sx * 0.6;
    pivot.add(link);
  }

  return pivot;
}

/**
 * Populates the walkable Bazooka Imbiss Walk-in Freezer with high-detail cold-room equipment:
 * - Overhead stainless meat rail with gently swaying hanging pork side ("Schweinehälfte") & cured ham
 * - Dual-fan ceiling evaporator with spinning blades, frost pipes & digital -18.4°C LED thermometer
 * - Translucent PVC cold-strip curtain behind the freezer door
 * - Open wire racks on wooden pallets stocked with labeled cryo-cartons & patty trays
 * - Aluminum kickboards, floor drain grate & subtle drifting cold mist wisps
 */
export function buildBazookaFreezerDetail(
  deps: BazookaFreezerDetailDeps
): BazookaFreezerDetailHandle {
  const {
    wb,
    interiorGroup,
    minX,
    maxX,
    minZ,
    freezerSplitZ,
    baseY,
    floorY,
    lowerH,
    fDoorMinX,
    fDoorW,
    fDoorH,
  } = deps;

  const mats = getSharedMaterials();
  const xMid = (minX + maxX) * 0.5;
  const freezerMidZ = (minZ + freezerSplitZ) * 0.5;

  const steelMat = getSolidMaterial(0xcbd5e1, 0.28, 0.82);
  const darkSteelMat = getSolidMaterial(0x334155, 0.45, 0.72);
  const copperFrostMat = getSolidMaterial(0xb48a78, 0.45, 0.65);
  const kickboardMat = getSolidMaterial(0x94a3b8, 0.36, 0.76);
  const palletWoodMat = getSolidMaterial(0x8c6742, 0.9, 0.04);
  const porkMat = new THREE.MeshStandardMaterial({
    map: getPorkMarblingTexture(),
    roughness: 0.52,
    metalness: 0.04,
  });
  const meatDeepMat = getSolidMaterial(0x8b2628, 0.58, 0.05);
  const boneMat = getSolidMaterial(0xeae0cf, 0.68, 0.04);
  const smokedMat = getSolidMaterial(0x8f3f34, 0.54, 0.06);
  const sausageMat = getSolidMaterial(0x6e2420, 0.48, 0.08);
  const twineMat = getSolidMaterial(0xe7dec8, 0.92, 0.02);

  const pattyCartonMat = new THREE.MeshStandardMaterial({
    map: getCryoCartonTexture('patties', 'BEEF PATTIES', '#b91c1c'),
    roughness: 0.62,
  });
  const friesCartonMat = new THREE.MeshStandardMaterial({
    map: getCryoCartonTexture('fries', 'CRISPY FRIES', '#ca8a04'),
    roughness: 0.62,
  });

  // 1. Aluminum Kickboards along lower freezer walls + Center Floor Drain Grate
  const kbH = 0.78;
  wb.placeBoxOn(0.04, kbH, freezerSplitZ - minZ - 0.8, minX + 0.44, floorY, freezerMidZ, kickboardMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(0.04, kbH, freezerSplitZ - minZ - 0.8, maxX - 0.21, floorY, freezerMidZ, kickboardMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(maxX - minX - 0.9, kbH, 0.04, xMid, floorY, minZ + 0.54, kickboardMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Floor drain grate (+0.02 m above floor to prevent Z-fighting)
  wb.addBox(0.46, 0.02, 0.46, xMid, floorY + 0.015, freezerMidZ + 0.2, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  // 2. Caged Vapor-Tight Cold-Room Ceiling Lights (2 icy-blue fluorescent tubes)
  const coldNeonMat = createNeonMaterial(0xbef0ff, 1.38);
  for (const lz of [minZ + 1.85, minZ + 3.75]) {
    wb.addBox(2.6, 0.07, 0.16, xMid, baseY + lowerH - 0.22, lz, coldNeonMat, { castShadow: false });
    wb.addBox(2.72, 0.1, 0.22, xMid, baseY + lowerH - 0.17, lz, darkSteelMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // 3. PVC Cold-Strip Curtain directly inside the freezer doorway (z = freezerSplitZ - 0.24)
  const pvcMat = new THREE.MeshStandardMaterial({
    color: 0xd8f4ff,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stripCount = 7;
  const stripW = (fDoorW - 0.14) / stripCount;
  const stripH = fDoorH - 0.32;
  const curtainBarY = floorY + stripH + 0.04;
  wb.addBox(fDoorW, 0.08, 0.06, fDoorMinX + fDoorW * 0.5, curtainBarY, freezerSplitZ - 0.22, steelMat, {
    castShadow: false,
    tier: 'detail',
  });
  for (let s = 0; s < stripCount; s++) {
    const sx = fDoorMinX + 0.07 + (s + 0.5) * stripW;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(stripW * 0.92, stripH), pvcMat);
    strip.position.set(sx, floorY + stripH * 0.5 + 0.04, freezerSplitZ - 0.22);
    interiorGroup.add(strip);
  }

  // 4. Digital -18.4°C LED Thermometer Display mounted beside the door (inside & outside)
  const thermoTex = getThermometerTexture();
  const thermoMat = new THREE.MeshStandardMaterial({
    map: thermoTex,
    emissive: 0xffffff,
    emissiveMap: thermoTex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  wb.addBox(0.46, 0.24, 0.05, fDoorMinX - 0.42, floorY + 1.68, freezerSplitZ + 0.19, thermoMat, {
    castShadow: false,
    tier: 'detail',
  });

  // 5. Dual-Fan Overhead Evaporator Unit + Animated Spinning Fan Blades + Copper Frost Pipes
  const evapY = baseY + lowerH - 0.72;
  const evapZ = minZ + 0.88;
  wb.addBox(2.45, 0.56, 0.54, xMid, evapY, evapZ, steelMat, { castShadow: false, tier: 'detail' });
  wb.addBox(2.55, 0.06, 0.62, xMid, evapY - 0.32, evapZ, darkSteelMat, { castShadow: false, tier: 'detail' });
  // Insulated copper refrigerant pipes running into North wall
  for (const py of [evapY + 0.12, evapY - 0.06]) {
    wb.addBox(0.95, 0.05, 0.05, xMid + 1.65, py, evapZ - 0.12, copperFrostMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  const fanBlades: THREE.Group[] = [];
  const bladeGeo = new THREE.BoxGeometry(0.32, 0.05, 0.015);
  for (const fx of [xMid - 0.64, xMid + 0.64]) {
    const grille = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.016, 6, 14), darkSteelMat);
    grille.position.set(fx, evapY, evapZ + 0.28);
    interiorGroup.add(grille);

    const fanGroup = new THREE.Group();
    fanGroup.position.set(fx, evapY, evapZ + 0.26);
    const b1 = new THREE.Mesh(bladeGeo, darkSteelMat);
    const b2 = new THREE.Mesh(bladeGeo, darkSteelMat);
    b2.rotation.z = Math.PI * 0.5;
    fanGroup.add(b1, b2);
    interiorGroup.add(fanGroup);
    fanBlades.push(fanGroup);
  }

  // 6. Overhead Stainless Meat Rail + 2 Gently Swaying Hanging Items (Schweinehälfte & Schinkenkeule)
  const railY = baseY + 3.56;
  const railZ = freezerMidZ - 0.35;
  wb.addBox(4.2, 0.05, 0.05, xMid, railY, railZ, steelMat, { castShadow: false, tier: 'detail' });
  for (const bx of [xMid - 1.8, xMid, xMid + 1.8]) {
    wb.addBox(0.05, 0.6, 0.05, bx, railY + 0.3, railZ, darkSteelMat, { castShadow: false, tier: 'detail' });
  }

  const hangingPork = buildHangingPorkSide(mats.chrome, porkMat, meatDeepMat, boneMat);
  hangingPork.position.set(xMid - 0.85, railY, railZ);
  interiorGroup.add(hangingPork);

  const hangingHam = buildHangingHamAndSausage(mats.chrome, smokedMat, twineMat, sausageMat);
  hangingHam.position.set(xMid + 0.95, railY, railZ + 0.04);
  interiorGroup.add(hangingHam);

  // 7. Open Stainless Wire Racks on Wooden Pallets along West & East Freezer Walls
  const buildWireRack = (rx: number, rz: number): void => {
    const rackW = 0.72;
    const rackD = 3.2;
    const rackH = 2.05;
    // Collision volume for the rack
    wb.addCollider({
      minX: rx - rackW * 0.5,
      maxX: rx + rackW * 0.5,
      minY: floorY,
      maxY: floorY + rackH,
      minZ: rz - rackD * 0.5,
      maxZ: rz + rackD * 0.5,
      tag: 'bazooka-freezer-rack',
    });
    // Wooden duckboard pallet base
    wb.placeBoxOn(rackW + 0.04, 0.09, rackD, rx, floorY, rz, palletWoodMat, {
      castShadow: false,
      tier: 'detail',
    });
    // 4 corner posts
    for (const [px, pz] of [
      [-rackW * 0.46, -rackD * 0.48],
      [rackW * 0.46, -rackD * 0.48],
      [-rackW * 0.46, rackD * 0.48],
      [rackW * 0.46, rackD * 0.48],
    ]) {
      wb.placeBoxOn(0.045, rackH, 0.045, rx + px, floorY + 0.09, rz + pz, steelMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
    // 3 open stainless shelves
    for (const sy of [0.55, 1.25, 1.95]) {
      wb.placeBoxOn(rackW, 0.04, rackD, rx, floorY + sy, rz, steelMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
    // Stocked labeled cryo-cartons & gastronorm patty trays
    wb.placeBoxOn(0.52, 0.36, 0.78, rx, floorY + 0.59, rz - 0.85, pattyCartonMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.52, 0.36, 0.78, rx, floorY + 0.59, rz + 0.1, friesCartonMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.52, 0.36, 0.78, rx, floorY + 1.29, rz - 0.45, friesCartonMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.52, 0.36, 0.78, rx, floorY + 1.29, rz + 0.72, pattyCartonMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Stainless gastronorm tray on top shelf
    wb.placeBoxOn(0.48, 0.14, 0.66, rx, floorY + 1.99, rz - 0.3, mats.chrome, {
      castShadow: false,
      tier: 'detail',
    });
  };

  buildWireRack(minX + 0.92, freezerMidZ);
  buildWireRack(maxX - 0.72, freezerMidZ);

  // 8. Subtle Drifting Cold-Vapor Mist Planes beneath the Evaporator
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdcf4ff,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistPlanes: THREE.Mesh[] = [];
  const mistGeo = new THREE.PlaneGeometry(1.9, 0.75);
  for (let m = 0; m < 3; m++) {
    const p = new THREE.Mesh(mistGeo, mistMat);
    p.position.set(xMid + (m - 1) * 0.85, evapY - 0.55 - m * 0.25, evapZ + 0.45 + m * 0.35);
    interiorGroup.add(p);
    mistPlanes.push(p);
  }

  return {
    update(elapsed: number, dt: number): void {
      // Spin evaporator cooling fans
      const spin = dt * 11.5;
      for (let i = 0; i < fanBlades.length; i++) {
        fanBlades[i].rotation.z += spin;
      }

      // Gentle draft sway on hanging pork side & cured ham
      hangingPork.rotation.z = Math.sin(elapsed * 1.15) * 0.032;
      hangingPork.rotation.x = Math.cos(elapsed * 0.85) * 0.022;
      hangingHam.rotation.z = Math.sin(elapsed * 1.32 + 1.4) * 0.04;
      hangingHam.rotation.x = Math.cos(elapsed * 0.95 + 0.7) * 0.025;

      // Subtle cold mist drift
      for (let i = 0; i < mistPlanes.length; i++) {
        const mp = mistPlanes[i];
        mp.position.z = evapZ + 0.45 + ((elapsed * 0.22 + i * 0.6) % 1.8);
        mp.position.y = evapY - 0.45 - ((elapsed * 0.18 + i * 0.4) % 1.2);
      }
    },
  };
}
