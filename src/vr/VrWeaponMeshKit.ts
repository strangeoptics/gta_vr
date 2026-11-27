import * as THREE from 'three';
import type { WeaponId } from '../player/PlayerLoadout';
import { createCanvas } from '../world/kit/MaterialLibrary';

export interface VrHeldWeaponRig {
  readonly weaponId: WeaponId;
  readonly root: THREE.Group;
  readonly muzzleLocal: THREE.Vector3;
  readonly foregripLocal: THREE.Vector3 | null;
  readonly magwellLocal: THREE.Vector3 | null;
  readonly pumpMesh: THREE.Mesh | null;
  readonly pumpForwardZ: number;
  readonly pumpBackZ: number;
  readonly insertedMagMesh: THREE.Mesh | null;
  readonly foregripRing: THREE.Mesh | null;
  readonly foregripRingMat: THREE.MeshBasicMaterial | null;
  readonly magwellRing: THREE.Mesh | null;
  readonly magwellRingMat: THREE.MeshBasicMaterial | null;
  readonly supportsTwoHand: boolean;
  readonly isPumpShotgun: boolean;
  readonly magCapacity: number;
}

export interface VrHolsterVisual {
  readonly root: THREE.Group;
  readonly ringMesh: THREE.Mesh;
  readonly ringMat: THREE.MeshBasicMaterial;
  readonly badgeMat: THREE.MeshBasicMaterial;
  readonly weaponMiniGroup: THREE.Group;
}

/**
 * Shared procedural material palette for VR-held weapons and belt magazines
 * (zero external assets, zero lights, bloom-safe emissive values).
 */
interface WeaponMaterialSet {
  readonly gunmetal: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly grip: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly neonPink: THREE.MeshStandardMaterial;
  readonly brass: THREE.MeshStandardMaterial;
  readonly shellRed: THREE.MeshStandardMaterial;
}

let cachedMaterials: WeaponMaterialSet | null = null;

function getWeaponMaterials(): WeaponMaterialSet {
  if (cachedMaterials) return cachedMaterials;
  cachedMaterials = {
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x262a33,
      roughness: 0.36,
      metalness: 0.8,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xcbd3dc,
      roughness: 0.22,
      metalness: 0.9,
    }),
    grip: new THREE.MeshStandardMaterial({
      color: 0x19171e,
      roughness: 0.84,
      metalness: 0.06,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x6f4024,
      roughness: 0.72,
      metalness: 0.05,
    }),
    neonPink: new THREE.MeshStandardMaterial({
      color: 0xff3e9d,
      emissive: 0xff2e88,
      emissiveIntensity: 0.34,
      roughness: 0.48,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd9a841,
      roughness: 0.3,
      metalness: 0.85,
    }),
    shellRed: new THREE.MeshStandardMaterial({
      color: 0xc62828,
      roughness: 0.45,
      metalness: 0.12,
    }),
  };
  return cachedMaterials;
}

function createGuideRing(radius: number, colorHex: number): {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
} {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0045, 6, 18), mat);
  mesh.visible = false;
  return { mesh, mat };
}

/**
 * Builds a VR-hand-oriented 3D weapon rig (barrel along -Z, rear grip at origin)
 * with explicit muzzle, foregrip, magwell, and animated pump/magazine sub-meshes.
 */
export function buildVrHeldWeaponRig(weaponId: WeaponId): VrHeldWeaponRig {
  const m = getWeaponMaterials();
  const root = new THREE.Group();
  root.name = `vr-weapon-${weaponId}`;

  const muzzleLocal = new THREE.Vector3(0, 0.055, -0.25);
  let foregripLocal: THREE.Vector3 | null = null;
  let magwellLocal: THREE.Vector3 | null = null;
  let pumpMesh: THREE.Mesh | null = null;
  let pumpForwardZ = -0.34;
  let pumpBackZ = -0.22;
  let insertedMagMesh: THREE.Mesh | null = null;
  let supportsTwoHand = false;
  let isPumpShotgun = false;
  let magCapacity = 0;

  if (weaponId === 'pistol') {
    magCapacity = 12;
    muzzleLocal.set(0, 0.068, -0.23);
    magwellLocal = new THREE.Vector3(0, -0.075, 0.02);

    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.23), m.chrome);
    slide.position.set(0, 0.068, -0.075);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.2), m.gunmetal);
    frame.position.set(0, 0.033, -0.065);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.052), m.grip);
    grip.position.set(0, -0.022, 0.01);
    grip.rotation.x = -0.24;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.048, 8), m.gunmetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.068, -0.205);
    insertedMagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.04), m.chrome);
    insertedMagMesh.position.set(0, -0.08, 0.024);
    insertedMagMesh.rotation.x = -0.24;

    root.add(slide, frame, grip, barrel, insertedMagMesh);
  } else if (weaponId === 'smg') {
    magCapacity = 30;
    muzzleLocal.set(0, 0.074, -0.34);
    magwellLocal = new THREE.Vector3(0, -0.1, -0.01);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.082, 0.28), m.gunmetal);
    body.position.set(0, 0.066, -0.075);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), m.gunmetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.074, -0.265);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.05), m.grip);
    grip.position.set(0, -0.02, -0.005);
    grip.rotation.x = -0.14;
    insertedMagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.21, 0.04), m.gunmetal);
    insertedMagMesh.position.set(0, -0.105, -0.01);
    insertedMagMesh.rotation.x = -0.14;

    root.add(body, barrel, grip, insertedMagMesh);
  } else if (weaponId === 'shotgun') {
    magCapacity = 6;
    supportsTwoHand = true;
    isPumpShotgun = true;
    muzzleLocal.set(0, 0.078, -0.74);
    pumpForwardZ = -0.36;
    pumpBackZ = -0.23;
    foregripLocal = new THREE.Vector3(0, 0.042, pumpForwardZ);
    magwellLocal = new THREE.Vector3(0, 0.025, -0.08);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.074, 0.26), m.gunmetal);
    receiver.position.set(0, 0.06, -0.05);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.58, 8), m.gunmetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.078, -0.44);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), m.chrome);
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, 0.044, -0.37);
    pumpMesh = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.054, 0.2), m.wood);
    pumpMesh.position.set(0, 0.042, pumpForwardZ);
    const gripNeck = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.058, 0.14), m.wood);
    gripNeck.position.set(0, 0.018, 0.055);
    gripNeck.rotation.x = 0.32;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.28), m.wood);
    stock.position.set(0, -0.015, 0.21);
    stock.rotation.x = 0.16;

    root.add(receiver, barrel, tube, pumpMesh, gripNeck, stock);
  } else if (weaponId === 'rifle') {
    magCapacity = 30;
    supportsTwoHand = true;
    muzzleLocal.set(0, 0.074, -0.66);
    foregripLocal = new THREE.Vector3(0, 0.062, -0.34);
    magwellLocal = new THREE.Vector3(0, -0.05, -0.14);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.32), m.gunmetal);
    receiver.position.set(0, 0.068, -0.07);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.26), m.grip);
    handguard.position.set(0, 0.07, -0.34);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 8), m.gunmetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.074, -0.55);
    const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.046, 0.2), m.gunmetal);
    carryHandle.position.set(0, 0.126, -0.08);
    insertedMagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.064), m.gunmetal);
    insertedMagMesh.position.set(0, -0.052, -0.14);
    insertedMagMesh.rotation.x = 0.18;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.1, 0.046), m.grip);
    grip.position.set(0, -0.018, 0.01);
    grip.rotation.x = -0.25;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.098, 0.26), m.grip);
    stock.position.set(0, 0.05, 0.2);

    root.add(receiver, handguard, barrel, carryHandle, insertedMagMesh, grip, stock);
  } else if (weaponId === 'bat') {
    muzzleLocal.set(0, 0.58, -0.14);
    const batGroup = new THREE.Group();
    // Extend naturally upward & slightly forward out of the closed VR fist
    batGroup.rotation.x = -0.22;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.25, 10), m.neonPink);
    handle.position.set(0, 0.08, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.017, 0.56, 10), m.chrome);
    barrel.position.set(0, 0.47, 0);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 10), m.grip);
    knob.position.set(0, -0.055, 0);
    batGroup.add(handle, barrel, knob);
    root.add(batGroup);
  }

  let foregripRing: THREE.Mesh | null = null;
  let foregripRingMat: THREE.MeshBasicMaterial | null = null;
  if (foregripLocal) {
    const fg = createGuideRing(0.055, 0x2cf6ff);
    fg.mesh.position.copy(foregripLocal);
    root.add(fg.mesh);
    foregripRing = fg.mesh;
    foregripRingMat = fg.mat;
  }

  let magwellRing: THREE.Mesh | null = null;
  let magwellRingMat: THREE.MeshBasicMaterial | null = null;
  if (magwellLocal) {
    const mw = createGuideRing(0.048, 0xffd166);
    mw.mesh.position.copy(magwellLocal);
    mw.mesh.rotation.x = Math.PI * 0.5;
    root.add(mw.mesh);
    magwellRing = mw.mesh;
    magwellRingMat = mw.mat;
  }

  return {
    weaponId,
    root,
    muzzleLocal,
    foregripLocal,
    magwellLocal,
    pumpMesh,
    pumpForwardZ,
    pumpBackZ,
    insertedMagMesh,
    foregripRing,
    foregripRingMat,
    magwellRing,
    magwellRingMat,
    supportsTwoHand,
    isPumpShotgun,
    magCapacity,
  };
}

/**
 * Builds a compact 3D magazine or shotgun shell bundle held in the left VR hand during physical reload.
 */
export function buildVrHeldMagazine(weaponId: WeaponId): THREE.Group {
  const m = getWeaponMaterials();
  const group = new THREE.Group();
  group.name = `vr-mag-${weaponId}`;

  if (weaponId === 'pistol') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.036), m.chrome);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.03), m.brass);
    tip.position.y = 0.06;
    group.add(body, tip);
  } else if (weaponId === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.2, 0.038), m.gunmetal);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.03), m.brass);
    tip.position.y = 0.105;
    group.add(body, tip);
  } else if (weaponId === 'rifle') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.062), m.gunmetal);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.05), m.brass);
    tip.position.y = 0.092;
    group.add(body, tip);
  } else if (weaponId === 'shotgun') {
    // Pair of 12-gauge red/brass shells pinched in the left hand
    for (let i = -1; i <= 1; i += 2) {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.056, 8), m.shellRed);
      hull.rotation.x = Math.PI * 0.5;
      hull.position.set(i * 0.013, 0, -0.01);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.016, 8), m.brass);
      base.rotation.x = Math.PI * 0.5;
      base.position.set(i * 0.013, 0, 0.024);
      group.add(hull, base);
    }
  }

  return group;
}

/**
 * Builds a translucent neon body-holster indicator ring + German label badge + tiny silhouette.
 */
export function buildVrHolsterVisual(
  label: string,
  accentHex: number,
  weaponId: WeaponId | 'ammo'
): VrHolsterVisual {
  const m = getWeaponMaterials();
  const root = new THREE.Group();
  root.name = `vr-holster-${weaponId}`;

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 20), ringMat);
  ringMesh.rotation.x = Math.PI * 0.5;
  root.add(ringMesh);

  // Compact German label badge above ring (only visible when hand hovers nearby)
  const [canvas, ctx] = createCanvas(256, 64);
  ctx.fillStyle = 'rgba(13, 12, 26, 0.88)';
  ctx.fillRect(2, 2, 252, 60);
  ctx.strokeStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const badgeTex = new THREE.CanvasTexture(canvas);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  badgeTex.minFilter = THREE.LinearFilter;
  const badgeMat = new THREE.MeshBasicMaterial({
    map: badgeTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.045), badgeMat);
  badgeMesh.position.set(0, 0.085, 0);
  root.add(badgeMesh);

  // Tiny weapon/pouch silhouette inside the holster ring
  const weaponMiniGroup = new THREE.Group();
  if (weaponId === 'ammo') {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.078, 0.036), m.grip);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.014, 0.04), m.brass);
    stripe.position.y = 0.018;
    weaponMiniGroup.add(pouch, stripe);
  } else if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.11), m.chrome);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.065, 0.03), m.grip);
    grip.position.set(0, -0.038, 0.032);
    weaponMiniGroup.add(slide, grip);
  } else if (weaponId === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.13), m.gunmetal);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.095, 0.024), m.gunmetal);
    mag.position.set(0, -0.055, 0.01);
    weaponMiniGroup.add(body, mag);
  } else if (weaponId === 'shotgun') {
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.22), m.gunmetal);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.042, 0.1), m.wood);
    stock.position.set(0, -0.01, 0.12);
    weaponMiniGroup.add(barrel, stock);
  } else if (weaponId === 'rifle') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.034, 0.24), m.gunmetal);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 0.034), m.gunmetal);
    mag.position.set(0, -0.042, -0.02);
    weaponMiniGroup.add(body, mag);
  } else if (weaponId === 'bat') {
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.008, 0.24, 8), m.chrome);
    bat.rotation.z = 0.35;
    weaponMiniGroup.add(bat);
  }
  root.add(weaponMiniGroup);

  return {
    root,
    ringMesh,
    ringMat,
    badgeMat,
    weaponMiniGroup,
  };
}
