import * as THREE from 'three';
import { createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import type { FishingCatchDef } from './FishingCatalog';

export interface FishingRodRig {
  readonly root: THREE.Group;
  readonly segments: readonly THREE.Group[];
  readonly tipAnchor: THREE.Object3D;
  readonly reelCrank: THREE.Group;
  /** Applies smooth parabolic rod bend in [0, 1] (0 = straight, 1 = heavy load). */
  setBend(bend01: number, wobbleRad?: number): void;
}

export interface FishingBobberRig {
  readonly root: THREE.Group;
  readonly lineAnchor: THREE.Object3D;
  readonly glowMat: THREE.MeshStandardMaterial;
}

export interface RipplePool {
  readonly group: THREE.Group;
  spawn(x: number, y: number, z: number, maxScale?: number): void;
  update(dt: number): void;
  clear(): void;
}

interface RippleEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

/**
 * Procedural 4-segment bending 1980s coastal spinning rod with cork grip,
 * spinning reel + animated crank, line guides, and glowing tip anchor.
 */
export function buildFishingRodRig(): FishingRodRig {
  const root = new THREE.Group();
  root.name = 'PalmPierFishing:RodRig';

  const corkMat = getSolidMaterial(0xb98d62, 0.86, 0.02);
  const darkMetalMat = getSolidMaterial(0x1f2430, 0.38, 0.72);
  const chromeMat = getSolidMaterial(0xdbe4f0, 0.25, 0.85);
  const blankMat = getSolidMaterial(0x14b8a6, 0.36, 0.25);
  const wrapMat = getSolidMaterial(0xff3e9d, 0.42, 0.15);

  // Rod extends along local -Z (forward away from player hand) and slightly up (+Y)
  // Cork handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.34, 8), corkMat);
  handle.rotation.x = Math.PI * 0.5;
  handle.position.set(0, 0, 0.04);
  root.add(handle);

  // Reel seat + spinning reel body beneath the handle
  const reelSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 8), darkMetalMat);
  reelSeat.rotation.x = Math.PI * 0.5;
  reelSeat.position.set(0, 0, -0.05);
  root.add(reelSeat);

  const reelStem = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.03), darkMetalMat);
  reelStem.position.set(0, -0.045, -0.06);
  root.add(reelStem);

  const reelSpool = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.065, 10), chromeMat);
  reelSpool.rotation.x = Math.PI * 0.5;
  reelSpool.position.set(0, -0.085, -0.08);
  root.add(reelSpool);

  const reelCrank = new THREE.Group();
  reelCrank.position.set(0.036, -0.082, -0.065);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.055, 0.012), chromeMat);
  crankArm.position.set(0.01, 0.022, 0);
  const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6), darkMetalMat);
  crankKnob.rotation.z = Math.PI * 0.5;
  crankKnob.position.set(0.024, 0.046, 0);
  reelCrank.add(crankArm, crankKnob);
  root.add(reelCrank);

  // 4 hierarchical rod blank segments extending along -Z so rotating each bends the rod naturally
  const segSpecs: ReadonlyArray<{ len: number; rBot: number; rTop: number; hasRing: boolean }> = [
    { len: 0.62, rBot: 0.015, rTop: 0.012, hasRing: true },
    { len: 0.58, rBot: 0.012, rTop: 0.009, hasRing: true },
    { len: 0.54, rBot: 0.009, rTop: 0.006, hasRing: true },
    { len: 0.48, rBot: 0.006, rTop: 0.0035, hasRing: true },
  ];

  const segments: THREE.Group[] = [];
  let parent: THREE.Object3D = root;
  let attachZ = -0.12;

  for (let i = 0; i < segSpecs.length; i++) {
    const spec = segSpecs[i];
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, attachZ);
    parent.add(segGroup);

    const blank = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.rTop, spec.rBot, spec.len, 7),
      i === 3 ? wrapMat : blankMat
    );
    blank.rotation.x = -Math.PI * 0.5;
    blank.position.set(0, 0, -spec.len * 0.5);
    segGroup.add(blank);

    if (spec.hasRing) {
      const guide = new THREE.Mesh(new THREE.TorusGeometry(0.014 - i * 0.002, 0.0025, 5, 10), chromeMat);
      guide.position.set(0, -0.018 + i * 0.002, -spec.len + 0.03);
      segGroup.add(guide);
    }

    segments.push(segGroup);
    parent = segGroup;
    attachZ = -spec.len;
  }

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0, 0, attachZ);
  parent.add(tipAnchor);

  const bendWeights = [0.12, 0.24, 0.36, 0.48];

  return {
    root,
    segments,
    tipAnchor,
    reelCrank,
    setBend(bend01: number, wobbleRad = 0): void {
      const clamped = Math.max(-0.25, Math.min(1.25, bend01));
      for (let i = 0; i < segments.length; i++) {
        segments[i].rotation.x = -clamped * bendWeights[i];
        segments[i].rotation.y = wobbleRad * (0.25 + i * 0.25);
      }
    },
  };
}

/**
 * Classic red/white coastal float bobber with a thin neon glow tip (visible at dusk/night).
 */
export function buildBobberRig(): FishingBobberRig {
  const root = new THREE.Group();
  root.name = 'PalmPierFishing:Bobber';

  const redMat = getSolidMaterial(0xe11d48, 0.32, 0.08);
  const whiteMat = getSolidMaterial(0xf8fafc, 0.35, 0.05);
  const glowMat = createNeonMaterial(0xffd166, 1.45);

  const topHalf = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    redMat
  );
  const botHalf = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    whiteMat
  );
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 6), whiteMat);
  stem.position.y = 0.06;

  // Thin glowing tip bead (permitted bloom > 1.0)
  const tipBulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), glowMat);
  tipBulb.position.y = 0.2;

  const lineAnchor = new THREE.Object3D();
  lineAnchor.position.set(0, 0.17, 0);

  root.add(topHalf, botHalf, stem, tipBulb, lineAnchor);
  return { root, lineAnchor, glowMat };
}

/**
 * Zero-allocation expanding water-surface ripple ring pool for cast splashes & fish bites.
 */
export function createRipplePool(poolSize = 8): RipplePool {
  const group = new THREE.Group();
  group.name = 'PalmPierFishing:Ripples';

  const ringGeo = new THREE.RingGeometry(0.14, 0.22, 20);
  ringGeo.rotateX(-Math.PI * 0.5);

  const entries: RippleEntry[] = [];
  for (let i = 0; i < poolSize; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    entries.push({
      mesh,
      mat,
      active: false,
      age: 0,
      maxAge: 0.95,
      maxScale: 4.5,
    });
  }

  let cursor = 0;

  return {
    group,
    spawn(x: number, y: number, z: number, maxScale = 4.5): void {
      const slot = entries[cursor % entries.length];
      cursor++;
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.85 + Math.random() * 0.25;
      slot.maxScale = maxScale;
      slot.mesh.position.set(x, y + 0.04, z);
      slot.mesh.scale.set(0.5, 1, 0.5);
      slot.mat.opacity = 0.78;
      slot.mesh.visible = true;
    },
    update(dt: number): void {
      for (let i = 0; i < entries.length; i++) {
        const slot = entries[i];
        if (!slot.active) continue;
        slot.age += dt;
        const t = slot.age / slot.maxAge;
        if (t >= 1) {
          slot.active = false;
          slot.mesh.visible = false;
          slot.mat.opacity = 0;
          continue;
        }
        const s = 0.5 + (slot.maxScale - 0.5) * (1 - (1 - t) * (1 - t));
        slot.mesh.scale.set(s, 1, s);
        slot.mat.opacity = (1 - t) * 0.72;
      }
    },
    clear(): void {
      for (let i = 0; i < entries.length; i++) {
        entries[i].active = false;
        entries[i].mesh.visible = false;
        entries[i].mat.opacity = 0;
      }
    },
  };
}

/**
 * Builds a stylized procedural 3D preview mesh for any fish or 80s Easter-Egg catch.
 */
export function buildCatchPreviewMesh(def: FishingCatchDef): THREE.Group {
  const g = new THREE.Group();
  const primaryMat = getSolidMaterial(def.primaryHex, 0.34, def.category === 'easter_egg' ? 0.45 : 0.12);
  const accentMat = getSolidMaterial(def.accentHex, 0.36, 0.18);
  const eyeMat = getSolidMaterial(0x0f172a, 0.15, 0.4);

  if (def.category === 'fish') {
    const isMarlin = def.id === 'king_marlin_86';
    const isLong = def.id === 'neon_barracuda' || isMarlin;
    const scale = isMarlin ? 1.45 : def.id === 'golden_mahi' ? 1.15 : def.id === 'palm_sardine' ? 0.62 : 0.88;

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), primaryMat);
    body.scale.set(isLong ? 2.5 : 1.75, 0.82, 0.46);
    g.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), accentMat);
    belly.scale.set(isLong ? 2.1 : 1.45, 0.45, 0.48);
    belly.position.set(0.02, -0.055, 0);
    g.add(belly);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 4), accentMat);
    tail.rotation.z = -Math.PI * 0.5;
    tail.scale.set(1, 1, 0.22);
    tail.position.set(isLong ? -0.44 : -0.32, 0, 0);
    g.add(tail);

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 4), accentMat);
    dorsal.scale.set(1.6, 1, 0.18);
    dorsal.position.set(-0.02, 0.14, 0);
    dorsal.rotation.z = 0.28;
    g.add(dorsal);

    if (isMarlin) {
      const bill = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.42, 6), primaryMat);
      bill.rotation.z = -Math.PI * 0.5;
      bill.position.set(0.54, 0.01, 0);
      g.add(bill);
    }

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      eye.position.set(isLong ? 0.25 : 0.17, 0.03, side * 0.062);
      g.add(eye);
    }

    g.scale.setScalar(scale);
    return g;
  }

  // Easter-Egg 3D Props
  if (def.id === 'neon_sneaker') {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.13), accentMat);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.115), primaryMat);
    upper.position.set(-0.02, 0.08, 0);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), primaryMat);
    toe.scale.set(1.2, 0.72, 0.92);
    toe.position.set(0.11, 0.055, 0);
    g.add(sole, upper, toe);
    return g;
  }

  if (def.id === 'vhs_vice_cop') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.17), primaryMat);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.08), accentMat);
    label.position.set(0, 0.002, 0.01);
    g.add(shell, label);
    return g;
  }

  if (def.id === 'pcpd_radio') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.07), primaryMat);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.074), accentMat);
    screen.position.y = 0.05;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6), primaryMat);
    antenna.position.set(0.032, 0.22, 0);
    g.add(body, screen, antenna);
    return g;
  }

  if (def.id === 'kitt_scanner') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.11), primaryMat);
    const ledMat = createNeonMaterial(def.emissiveHex ?? 0xff1e27, 1.65);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.026, 0.116), ledMat);
    g.add(bar, led);
    return g;
  }

  if (def.id === 'golden_rolex') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 16), primaryMat);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.024, 14), accentMat);
    face.rotation.x = Math.PI * 0.5;
    face.position.set(0, 0.085, 0);
    g.add(band, face);
    return g;
  }

  // Versunkener Flux-Kondensator
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.14), primaryMat);
  const glowMat = createNeonMaterial(def.emissiveHex ?? 0x38e8ff, 1.6);
  const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.022), glowMat);
  arm1.position.set(-0.045, 0.045, 0.075);
  arm1.rotation.z = 0.62;
  const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.022), glowMat);
  arm2.position.set(0.045, 0.045, 0.075);
  arm2.rotation.z = -0.62;
  const arm3 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.022), glowMat);
  arm3.position.set(0, -0.055, 0.075);
  g.add(box, arm1, arm2, arm3);
  return g;
}
