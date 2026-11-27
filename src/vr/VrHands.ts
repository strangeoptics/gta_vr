import * as THREE from 'three';

export interface VrHandRig {
  readonly root: THREE.Group;
  readonly skinMat: THREE.MeshStandardMaterial;
  readonly indexPivot: THREE.Group;
  readonly gripFingersPivot: THREE.Group;
  readonly thumbPivot: THREE.Group;
  setPose(triggerValue: number, gripValue: number): void;
  setSkinColor(hex: number): void;
}

/**
 * Builds a stylized procedural 3D VR hand (left or right) with articulated finger curl pivots
 * driven by Quest 3 Trigger (index finger) and Grip (middle/ring/pinky + thumb) analog values.
 * Zero external assets, zero lights.
 */
export function buildVrHand(handedness: 'left' | 'right', skinHex = 0xdca583): VrHandRig {
  const side = handedness === 'right' ? 1 : -1;
  const accentHex = handedness === 'right' ? 0xff3e9d : 0x2cf6ff;

  const root = new THREE.Group();
  root.name = `vr-hand-${handedness}`;
  // Rotate around Z so palms face naturally inward (and thumbs point upward) matching Quest 3 Touch grip posture
  root.rotation.z = -side * THREE.MathUtils.degToRad(80);

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.62,
    metalness: 0.04,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x1a182b,
    roughness: 0.72,
    metalness: 0.15,
  });
  const neonTrimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });

  // Palm (aligned with WebXR grip space: -Z points forward along fingers, +Y is back of hand)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.026, 0.088), skinMat);
  palm.position.set(0, 0, -0.015);
  root.add(palm);

  // Wrist & retro 80s neon wristband cuff
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.055, 10), cuffMat);
  wrist.rotation.x = Math.PI * 0.5;
  wrist.position.set(0, -0.002, 0.052);
  root.add(wrist);

  const neonBand = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0035, 6, 16), neonTrimMat);
  neonBand.position.set(0, -0.002, 0.034);
  root.add(neonBand);

  // Index finger (driven by trigger)
  const indexPivot = new THREE.Group();
  indexPivot.position.set(-side * 0.027, 0.002, -0.058);
  const indexProx = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.042), skinMat);
  indexProx.position.set(0, 0, -0.021);
  const indexTip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.032), skinMat);
  indexTip.position.set(0, -0.006, -0.054);
  indexTip.rotation.x = -0.22;
  indexPivot.add(indexProx, indexTip);
  root.add(indexPivot);

  // Middle, Ring & Pinky fingers (driven by grip)
  const gripFingersPivot = new THREE.Group();
  gripFingersPivot.position.set(0, 0.002, -0.058);
  const fingerSpecs: Array<{ x: number; len: number; w: number }> = [
    { x: -side * 0.007, len: 0.078, w: 0.016 }, // Middle
    { x: side * 0.013, len: 0.072, w: 0.015 },  // Ring
    { x: side * 0.031, len: 0.058, w: 0.013 },  // Pinky
  ];
  for (const f of fingerSpecs) {
    const proxLen = f.len * 0.56;
    const tipLen = f.len * 0.44;
    const prox = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.w, proxLen), skinMat);
    prox.position.set(f.x, 0, -proxLen * 0.5);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(f.w * 0.9, f.w * 0.9, tipLen), skinMat);
    tip.position.set(f.x, -0.008, -proxLen - tipLen * 0.42);
    tip.rotation.x = -0.28;
    gripFingersPivot.add(prox, tip);
  }
  root.add(gripFingersPivot);

  // Thumb (opposed on inner side of palm, curls with grip)
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(-side * 0.041, -0.004, -0.012);
  thumbPivot.rotation.set(0, side * 0.55, side * 0.25);
  const thumbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.052), skinMat);
  thumbMesh.position.set(0, 0, -0.026);
  thumbPivot.add(thumbMesh);
  root.add(thumbPivot);

  return {
    root,
    skinMat,
    indexPivot,
    gripFingersPivot,
    thumbPivot,
    setPose(triggerValue: number, gripValue: number): void {
      const t = THREE.MathUtils.clamp(triggerValue, 0, 1);
      const g = THREE.MathUtils.clamp(gripValue, 0, 1);
      // Slight relaxed natural curve at rest, full fist when squeezed
      indexPivot.rotation.x = -(0.14 + Math.max(t, g * 0.85) * 1.18);
      gripFingersPivot.rotation.x = -(0.18 + g * 1.28);
      thumbPivot.rotation.z = side * (0.25 + g * 0.62);
      thumbPivot.rotation.y = side * (0.55 - g * 0.32);
    },
    setSkinColor(hex: number): void {
      skinMat.color.setHex(hex);
    },
  };
}
