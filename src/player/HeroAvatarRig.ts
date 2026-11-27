import * as THREE from 'three';
import type { CharacterAppearance } from './PlayerLoadout';
import {
  getHairBumpMap,
  getHairTexture,
  getInnerTeeTexture,
  getLeatherBumpMap,
  getLinenBumpMap,
  getOuterwearTexture,
  getPantsTexture,
  getSneakerTexture,
  getSunglassesLensTexture,
  getTwillBumpMap,
} from './HeroAvatarTextures';

export interface HeroCharacterRig {
  readonly root: THREE.Group;
  readonly pelvis: THREE.Group;
  readonly torso: THREE.Group;
  readonly blazerTail: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly leftForearm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly rightForearm: THREE.Group;
  readonly rightHand: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly leftShin: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly rightShin: THREE.Group;
  dispose(): void;
}

function shadeHex(hex: number, factor: number): number {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return c.getHex();
}

function mixHex(hexA: number, hexB: number, t: number): number {
  const c = new THREE.Color(hexA);
  c.lerp(new THREE.Color(hexB), t);
  return c.getHex();
}

/**
 * Builds a high-detail, 100% procedural 1980s Miami Hero Character Rig (~1.78m tall,
 * sneakers resting flush at y = 0) with multi-joint limbs (knees, elbows, pelvis/torso
 * twist), tailored open blazer or Cuban camp shirt, sculpted sneakers, layered 80s
 * hairstyles, facial features, and reflective sunglasses.
 */
export function buildHeroCharacterRig(appearance: CharacterAppearance): HeroCharacterRig {
  const disposables: Array<{ dispose(): void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Cached procedural CanvasTextures (never disposed per-rig; managed by HeroAvatarTextures)
  const linenBump = getLinenBumpMap();
  const twillBump = getTwillBumpMap();
  const hairBump = getHairBumpMap();
  const leatherBump = getLeatherBumpMap();
  const isDirty = appearance.fabricPattern === 'dirty';
  const outerMap = getOuterwearTexture(
    appearance.shirtHex,
    appearance.innerTeeHex,
    appearance.fabricPattern
  );
  const innerTeeMap = getInnerTeeTexture(appearance.innerTeeHex, appearance.shirtHex);
  const pantsMap = isDirty
    ? getOuterwearTexture(appearance.pantsHex, 0x261f18, 'dirty')
    : getPantsTexture(appearance.pantsHex);
  const hairMap = getHairTexture(appearance.hairHex);
  const sneakerMap = isDirty
    ? getOuterwearTexture(appearance.shoeHex, 0x241d16, 'dirty')
    : getSneakerTexture(appearance.shoeHex, appearance.innerTeeHex);

  // Materials (strictly within AGENTS.md bloom budget: emissiveIntensity <= 0.35)
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: outerMap,
      bumpMap: linenBump,
      bumpScale: 0.006,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const shirtTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: shadeHex(appearance.shirtHex, 0.88),
      bumpMap: linenBump,
      bumpScale: 0.005,
      roughness: 0.8,
      metalness: 0.02,
    })
  );
  const innerTeeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: innerTeeMap,
      bumpMap: linenBump,
      bumpScale: 0.004,
      roughness: 0.74,
      metalness: 0.02,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pantsMap,
      bumpMap: twillBump,
      bumpScale: 0.006,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const pantsCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: shadeHex(appearance.pantsHex, 0.86),
      bumpMap: twillBump,
      bumpScale: 0.005,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: appearance.skinHex,
      roughness: 0.64,
      metalness: 0.02,
    })
  );
  const isFemale = appearance.bodyType === 'female';
  const hipX = isFemale ? 0.102 : 0.105;
  const shoulderX = isFemale ? 0.206 : 0.245;
  const torsoScaleX = isFemale ? 1.02 : 1.16;
  const torsoScaleZ = isFemale ? 0.68 : 0.65;
  const limbScale = isFemale ? 0.87 : 1.0;

  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale
        ? mixHex(appearance.skinHex, 0xc83e5b, 0.52)
        : mixHex(appearance.skinHex, 0x8f4c44, 0.42),
      roughness: isFemale ? 0.36 : 0.58,
      metalness: 0.04,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hairMap,
      bumpMap: hairBump,
      bumpScale: 0.007,
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  const stubbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mixHex(appearance.skinHex, appearance.hairHex, 0.46),
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sneakerMap,
      bumpMap: leatherBump,
      bumpScale: 0.005,
      roughness: 0.52,
      metalness: 0.05,
    })
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: appearance.shoeHex === 0xf0ece6 || appearance.shoeHex === 0xfaf7f2 ? 0xd9d2c5 : 0xeae6de,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: appearance.innerTeeHex,
      roughness: 0.55,
      metalness: 0.04,
    })
  );
  const beltLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241915,
      bumpMap: leatherBump,
      bumpScale: 0.005,
      roughness: 0.54,
      metalness: 0.08,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6be63,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const frameBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13151a,
      roughness: 0.26,
      metalness: 0.35,
    })
  );
  const lensReflectMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: getSunglassesLensTexture(appearance.glassesStyle === 'aviator' ? 'aviator' : 'wayfarer'),
      roughness: 0.08,
      metalness: 0.88,
    })
  );

  const root = new THREE.Group();

  // =========================================================================
  // 1. MULTI-JOINT LEGS (Hip -> Thigh -> Knee -> Shin -> Sculpted 80s Sneaker)
  // =========================================================================
  const makeLeg = (sx: number): { hip: THREE.Group; shin: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.9, 0);

    const hipCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.082 * limbScale, 12, 10)),
      pantsMat
    );
    hipCap.scale.set(1.0, 0.9, 1.0);
    hipCap.position.y = -0.02;
    hip.add(hipCap);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.083 * limbScale, 0.067 * limbScale, 0.4, 14)),
      pantsMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    // Knee pivot at world y = 0.49
    const shin = new THREE.Group();
    shin.position.set(0, -0.41, 0);
    hip.add(shin);

    const kneeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.066 * limbScale, 12, 10)),
      pantsMat
    );
    shin.add(kneeCap);

    const calf = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.066 * limbScale, 0.052 * limbScale, 0.38, 14)),
      pantsMat
    );
    calf.position.y = -0.19;
    calf.castShadow = true;
    shin.add(calf);

    // Subtle trouser hem cuff
    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.058 * limbScale, 0.06 * limbScale, 0.048, 14)),
      pantsCuffMat
    );
    cuff.position.y = -0.365;
    shin.add(cuff);

    // Ankle sock/skin bridge
    const ankle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.043 * limbScale, 0.041 * limbScale, 0.065, 10)),
      skinMat
    );
    ankle.position.y = -0.405;
    shin.add(ankle);

    // Sculpted 80s Retro Sneaker (sole bottom sits flush at local y = -0.49 => world y = 0.00)
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.43, 0);
    if (isFemale) {
      shoe.scale.set(0.9, 0.96, 0.92);
    }
    shin.add(shoe);

    // Outsole (height 0.026, center at -0.047 => bottom = -0.060 => world y = 0.00)
    const outsole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.026, 0.255)), soleMat);
    outsole.position.set(0, -0.047, 0.042);
    outsole.castShadow = true;
    shoe.add(outsole);

    // Midsole accent trim
    const midsole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.121, 0.01, 0.248)), shoeAccentMat);
    midsole.position.set(0, -0.03, 0.042);
    shoe.add(midsole);

    // Sneaker upper body
    const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.108, 0.066, 0.188)), shoeMat);
    upper.position.set(0, 0.006, 0.012);
    upper.castShadow = true;
    shoe.add(upper);

    // Rounded toe box
    const toe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 12, 8)), shoeMat);
    toe.scale.set(1.0, 0.62, 1.32);
    toe.position.set(0, -0.003, 0.102);
    shoe.add(toe);

    // Tongue & heel tab
    const tongue = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.045, 0.026)), soleMat);
    tongue.position.set(0, 0.036, 0.058);
    tongue.rotation.x = -0.38;
    shoe.add(tongue);

    const heelTab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.076, 0.036, 0.018)), shoeAccentMat);
    heelTab.position.set(0, 0.03, -0.082);
    shoe.add(heelTab);

    // Side retro chevron/stripes
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.018, 0.095)), shoeAccentMat);
      stripe.position.set(side * 0.055, 0.005, 0.025);
      stripe.rotation.x = -0.18;
      shoe.add(stripe);
    }

    return { hip, shin };
  };

  const leftLegParts = makeLeg(-hipX);
  const rightLegParts = makeLeg(hipX);
  root.add(leftLegParts.hip, rightLegParts.hip);

  // =========================================================================
  // 2. PELVIS & BELT (Pivoted at y = 0.90 for natural hip twist & weight shift)
  // =========================================================================
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.9, 0);
  root.add(pelvis);

  const hipsMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.146 : 0.166, isFemale ? 0.178 : 0.176, 0.15, 16)),
    pantsMat
  );
  hipsMesh.scale.set(isFemale ? 1.24 : 1.22, 1, isFemale ? 0.78 : 0.72);
  hipsMesh.position.y = -0.025;
  hipsMesh.castShadow = true;
  pelvis.add(hipsMesh);

  // Leather belt + metallic buckle
  const belt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.15 : 0.171, isFemale ? 0.154 : 0.171, isFemale ? 0.036 : 0.042, 18)),
    beltLeatherMat
  );
  belt.scale.set(isFemale ? 1.18 : 1.23, 1, isFemale ? 0.76 : 0.74);
  belt.position.y = 0.052;
  pelvis.add(belt);

  const buckle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(isFemale ? 0.048 : 0.058, isFemale ? 0.038 : 0.046, 0.018)),
    goldMat
  );
  buckle.position.set(0, 0.052, isFemale ? 0.118 : 0.128);
  pelvis.add(buckle);

  // =========================================================================
  // 3. ATHLETIC TORSO & 80s BLAZER / CUBAN SHIRT (Male V-Taper / Female Hourglass)
  // =========================================================================
  const torso = new THREE.Group();
  torso.position.set(0, 0.055, 0); // World y = 0.955
  pelvis.add(torso);

  const torsoProfile: THREE.Vector2[] = isFemale
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.142, 0.0),
        new THREE.Vector2(0.132, 0.11),
        new THREE.Vector2(0.154, 0.23),
        new THREE.Vector2(0.176, 0.34),
        new THREE.Vector2(0.166, 0.42),
        new THREE.Vector2(0.106, 0.455),
        new THREE.Vector2(0.0, 0.455),
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.158, 0.0),
        new THREE.Vector2(0.164, 0.09),
        new THREE.Vector2(0.184, 0.22),
        new THREE.Vector2(0.204, 0.35),
        new THREE.Vector2(0.194, 0.43),
        new THREE.Vector2(0.125, 0.47),
        new THREE.Vector2(0.0, 0.47),
      ];
  const innerTorsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 18));
  const coreMat = appearance.outfitStyle === 'blazer' ? innerTeeMat : shirtMat;
  const innerTorso = new THREE.Mesh(innerTorsoGeo, coreMat);
  innerTorso.scale.set(torsoScaleX, 1, torsoScaleZ);
  innerTorso.castShadow = true;
  torso.add(innerTorso);

  // Subtle sculpted bust contour for female body type
  if (isFemale) {
    const bust = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.092, 14, 10)), coreMat);
    bust.scale.set(1.42, 0.72, 0.72);
    bust.position.set(0, 0.31, 0.072);
    torso.add(bust);
  }

  // Crew-neck collar rim (inner tee)
  const teeRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(isFemale ? 0.064 : 0.072, 0.011, 8, 16)),
    appearance.outfitStyle === 'blazer' ? innerTeeMat : shirtTrimMat
  );
  teeRim.rotation.x = Math.PI * 0.5 + 0.18;
  teeRim.position.set(0, isFemale ? 0.448 : 0.462, 0.016);
  torso.add(teeRim);

  // Secondary-motion pivot for jacket tails / shirt hem
  const blazerTail = new THREE.Group();
  blazerTail.position.set(0, 0.04, 0);
  torso.add(blazerTail);

  if (appearance.outfitStyle === 'blazer') {
    // Open-front tailored 80s blazer wrapping back & sides (gap in front for inner tee!)
    const blazerShellProfile: THREE.Vector2[] = isFemale
      ? [
          new THREE.Vector2(0.156, -0.02),
          new THREE.Vector2(0.145, 0.11),
          new THREE.Vector2(0.168, 0.24),
          new THREE.Vector2(0.188, 0.35),
          new THREE.Vector2(0.178, 0.43),
          new THREE.Vector2(0.125, 0.462),
        ]
      : [
          new THREE.Vector2(0.172, -0.02),
          new THREE.Vector2(0.176, 0.1),
          new THREE.Vector2(0.196, 0.24),
          new THREE.Vector2(0.214, 0.37),
          new THREE.Vector2(0.204, 0.45),
          new THREE.Vector2(0.145, 0.478),
        ];
    // theta = 0 is +Z (front); leave open front gap of ~0.88 rad centered at +Z
    const blazerShellGeo = trackGeo(
      new THREE.LatheGeometry(blazerShellProfile, 20, 0.44, Math.PI * 2 - 0.88)
    );
    const blazerShell = new THREE.Mesh(blazerShellGeo, shirtMat);
    blazerShell.scale.set(isFemale ? 1.06 : 1.18, 1, isFemale ? 0.72 : 0.69);
    blazerShell.castShadow = true;
    torso.add(blazerShell);

    // Subtle back center seam accent (reads cleanly in 3rd-person!)
    const backSeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.4, 0.012)), shirtTrimMat);
    backSeam.position.set(0, 0.23, isFemale ? -0.126 : -0.142);
    torso.add(backSeam);

    // Extruded beveled lapels framing the open blazer front
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(0.068, 0.04);
    lapelShape.lineTo(0.085, 0.22);
    lapelShape.lineTo(0.045, 0.36);
    lapelShape.lineTo(-0.008, 0.34);
    lapelShape.lineTo(0.014, 0.16);
    lapelShape.closePath();

    const lapelGeo = trackGeo(
      new THREE.ExtrudeGeometry(lapelShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2,
      })
    );

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, shirtTrimMat);
      lapel.scale.set(side * (isFemale ? 0.86 : 1), isFemale ? 0.94 : 1, 1);
      lapel.position.set(side * (isFemale ? 0.062 : 0.072), 0.1, isFemale ? 0.122 : 0.128);
      lapel.rotation.y = -side * 0.22;
      torso.add(lapel);
    }

    // Upturned 80s blazer collar around back & sides of neck
    const collarGeo = trackGeo(
      new THREE.CylinderGeometry(isFemale ? 0.086 : 0.098, isFemale ? 0.098 : 0.112, 0.074, 16, 1, true, 0.55, Math.PI * 2 - 1.1)
    );
    const collar = new THREE.Mesh(collarGeo, shirtTrimMat);
    collar.scale.set(1.06, 1, 0.92);
    collar.position.set(0, isFemale ? 0.475 : 0.492, -0.008);
    torso.add(collar);

    // Structured 80s shoulder pads
    const padX = isFemale ? 0.19 : 0.225;
    for (const sx of [-padX, padX]) {
      const pad = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(isFemale ? 0.074 : 0.088, 12, 10)), shirtMat);
      pad.scale.set(1.12, 0.78, 0.92);
      pad.position.set(sx, isFemale ? 0.415 : 0.428, -0.004);
      pad.castShadow = true;
      torso.add(pad);
    }

    // Chest pocket + contrasting pocket square
    const pocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.013, 0.014)), shirtTrimMat);
    pocket.position.set(isFemale ? -0.096 : -0.112, 0.315, isFemale ? 0.126 : 0.132);
    pocket.rotation.y = -0.22;
    torso.add(pocket);

    const pocketSquare = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.02, 0.01)), innerTeeMat);
    pocketSquare.position.set(isFemale ? -0.096 : -0.112, 0.33, isFemale ? 0.124 : 0.13);
    pocketSquare.rotation.y = -0.22;
    pocketSquare.rotation.z = 0.08;
    torso.add(pocketSquare);

    // Tailored blazer tails (left & right flaps with clean center back vent)
    const tailProfile: THREE.Vector2[] = isFemale
      ? [
          new THREE.Vector2(0.194, -0.16),
          new THREE.Vector2(0.178, -0.08),
          new THREE.Vector2(0.158, 0.01),
        ]
      : [
          new THREE.Vector2(0.194, -0.17),
          new THREE.Vector2(0.184, -0.08),
          new THREE.Vector2(0.176, 0.01),
        ];
    const leftTailGeo = trackGeo(new THREE.LatheGeometry(tailProfile, 10, 0.42, Math.PI - 0.49));
    const rightTailGeo = trackGeo(
      new THREE.LatheGeometry(tailProfile, 10, Math.PI + 0.07, Math.PI - 0.49)
    );
    const leftTail = new THREE.Mesh(leftTailGeo, shirtMat);
    leftTail.scale.set(isFemale ? 1.1 : 1.18, 1, isFemale ? 0.76 : 0.72);
    leftTail.castShadow = true;
    const rightTail = new THREE.Mesh(rightTailGeo, shirtMat);
    rightTail.scale.set(isFemale ? 1.1 : 1.18, 1, isFemale ? 0.76 : 0.72);
    rightTail.castShadow = true;
    blazerTail.add(leftTail, rightTail);
  } else {
    // Casual 80s Cuban / Camp Beach Shirt
    const vChest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.092, 0.15, 0.028)), innerTeeMat);
    vChest.position.set(0, isFemale ? 0.365 : 0.38, isFemale ? 0.115 : 0.125);
    torso.add(vChest);

    // Camp collar wings
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.085, 0.018)), shirtTrimMat);
      wing.position.set(side * (isFemale ? 0.06 : 0.068), isFemale ? 0.42 : 0.435, isFemale ? 0.098 : 0.105);
      wing.rotation.z = side * 0.42;
      wing.rotation.y = -side * 0.32;
      torso.add(wing);
    }

    // Back collar roll
    const backCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.082 : 0.09, isFemale ? 0.09 : 0.1, 0.052, 14, 1, true, 0.75, Math.PI * 2 - 1.5)),
      shirtTrimMat
    );
    backCollar.position.set(0, isFemale ? 0.465 : 0.48, -0.008);
    torso.add(backCollar);

    // Center button placket + 4 subtle buttons
    const placket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.29, 0.016)), shirtTrimMat);
    placket.position.set(0, 0.155, isFemale ? 0.114 : 0.128);
    torso.add(placket);

    for (let i = 0; i < 4; i++) {
      const btn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 8)), soleMat);
      btn.rotation.x = Math.PI * 0.5;
      btn.position.set(0, 0.055 + i * 0.068, isFemale ? 0.124 : 0.138);
      torso.add(btn);
    }

    // Relaxed rounded shoulders
    const shX = isFemale ? 0.185 : 0.218;
    for (const sx of [-shX, shX]) {
      const sh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(isFemale ? 0.066 : 0.078, 10, 8)), shirtMat);
      sh.position.set(sx, isFemale ? 0.405 : 0.42, 0);
      torso.add(sh);
    }

    // Untucked shirt hem on secondary-motion pivot
    const hemGeo = trackGeo(
      new THREE.CylinderGeometry(isFemale ? 0.156 : 0.175, isFemale ? 0.175 : 0.188, 0.11, 18)
    );
    const hem = new THREE.Mesh(hemGeo, shirtMat);
    hem.scale.set(isFemale ? 1.12 : 1.18, 1, isFemale ? 0.74 : 0.7);
    hem.position.y = -0.045;
    blazerTail.add(hem);
  }

  // =========================================================================
  // 4. MULTI-JOINT ARMS (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  // =========================================================================
  const makeArm = (
    sx: number,
    isWatchSide: boolean
  ): { shoulder: THREE.Group; forearm: THREE.Group; hand: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx, isFemale ? 0.402 : 0.415, 0);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062 * limbScale, 0.052 * limbScale, 0.25, 12)),
      shirtMat
    );
    upperArm.position.y = -0.125;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    if (appearance.outfitStyle === 'shirt') {
      // Short-sleeve cuff trim
      const shortCuff = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.054 * limbScale, 0.011 * limbScale, 8, 14)),
        shirtTrimMat
      );
      shortCuff.rotation.x = Math.PI * 0.5;
      shortCuff.position.y = -0.21;
      shoulder.add(shortCuff);
    }

    // Elbow pivot
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.255, 0);
    shoulder.add(forearm);

    const elbowCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.048 * limbScale, 10, 8)),
      appearance.outfitStyle === 'blazer' ? shirtMat : skinMat
    );
    forearm.add(elbowCap);

    if (appearance.outfitStyle === 'blazer') {
      // Iconic 80s Miami Vice pushed-up blazer sleeve cuff right below elbow!
      const pushedSleeve = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.053 * limbScale, 0.05 * limbScale, 0.065, 12)),
        shirtMat
      );
      pushedSleeve.position.y = -0.025;
      forearm.add(pushedSleeve);

      const cuffRoll = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.052 * limbScale, 0.014 * limbScale, 8, 14)),
        shirtTrimMat
      );
      cuffRoll.rotation.x = Math.PI * 0.5;
      cuffRoll.position.y = -0.058;
      forearm.add(cuffRoll);
    }

    const forearmSkin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046 * limbScale, 0.036 * limbScale, 0.22, 12)),
      skinMat
    );
    forearmSkin.position.y = -0.12;
    forearmSkin.castShadow = true;
    forearm.add(forearmSkin);

    // Simplified 80s Gold Wristwatch band on left wrist (single lightweight mesh)
    if (isWatchSide && appearance.hasWatch) {
      const watchBand = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.041 * limbScale, 0.041 * limbScale, 0.024, 10)),
        goldMat
      );
      watchBand.position.y = -0.2;
      forearm.add(watchBand);
    }

    // Sculpted Hand (palm + curled fingers + thumb)
    const hand = new THREE.Group();
    hand.position.set(0, -0.24, 0);
    if (isFemale) {
      hand.scale.setScalar(0.88);
    }
    forearm.add(hand);

    const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.068, 0.056)), skinMat);
    palm.position.set(0, -0.032, 0.006);
    hand.add(palm);

    const fingers = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.042, 0.048)), skinMat);
    fingers.position.set(0, -0.072, 0.012);
    fingers.rotation.x = -0.24;
    hand.add(fingers);

    const thumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.012, 0.026, 4, 6)), skinMat);
    thumb.position.set(sx < 0 ? 0.022 : -0.022, -0.036, 0.03);
    thumb.rotation.x = -0.45;
    hand.add(thumb);

    return { shoulder, forearm, hand };
  };

  const leftArmParts = makeArm(-shoulderX, true);
  const rightArmParts = makeArm(shoulderX, false);
  torso.add(leftArmParts.shoulder, rightArmParts.shoulder);

  // =========================================================================
  // 5. NECK, SCULPTED HEAD, LAYERED 80s HAIR, BEARD & EYEWEAR
  // =========================================================================
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.046 : 0.054, isFemale ? 0.054 : 0.064, 0.11, 12)),
    skinMat
  );
  neck.position.y = isFemale ? 0.485 : 0.5;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, isFemale ? 0.54 : 0.555, 0);
  if (isFemale) {
    head.scale.set(0.95, 0.96, 0.96);
  }
  torso.add(head);

  // Upper cranium + sculpted jawline/chin
  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 18, 14)), skinMat);
  skull.scale.set(0.9, 1.06, 0.96);
  skull.position.y = 0.125;
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(isFemale ? 0.078 : 0.086, 14, 10)), skinMat);
  jaw.scale.set(isFemale ? 0.8 : 0.86, 0.86, 0.92);
  jaw.position.set(0, 0.066, 0.024);
  head.add(jaw);

  // Ears (+ 80s gold hoop earrings for female body type)
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 8, 8)), skinMat);
    ear.scale.set(0.45, 1.15, 0.82);
    ear.position.set(side * 0.108, 0.118, -0.006);
    head.add(ear);

    if (isFemale) {
      const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.017, 0.0032, 6, 14)), goldMat);
      hoop.rotation.y = Math.PI * 0.5;
      hoop.position.set(side * 0.114, 0.092, -0.004);
      head.add(hoop);
    }
  }

  // Nose, eyebrows & subtle mouth
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.017, 0.044, 6)), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.11, 0.116);
  head.add(nose);

  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.009, 0.012)), hairMat);
    brow.position.set(side * 0.038, 0.156, 0.105);
    brow.rotation.z = -side * 0.08;
    head.add(brow);
  }

  const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.008, 0.01)), lipMat);
  mouth.position.set(0, 0.066, 0.104);
  head.add(mouth);

  // Layered 80s Hairstyles (high back-view detail!)
  const hairGroup = new THREE.Group();
  head.add(hairGroup);

  const hairBase = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hairBase.scale.set(0.94, 1.05, 1.0);
  hairBase.position.set(0, 0.132, -0.01);
  hairGroup.add(hairBase);

  // Sideburns
  for (const side of [-1, 1]) {
    const sideburn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.065, 0.036)), hairMat);
    sideburn.position.set(side * 0.101, 0.122, 0.022);
    hairGroup.add(sideburn);
  }

  if (appearance.hairStyle === 'swept80s') {
    // Classic feathered Miami Vice / Crockett volume wave + back layers
    const topWave = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 12, 10)), hairMat);
    topWave.scale.set(1.12, 0.62, 1.32);
    topWave.position.set(0.012, 0.228, 0.012);
    topWave.rotation.x = -0.18;
    hairGroup.add(topWave);

    for (const side of [-1, 1]) {
      const feather = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.032, 0.08, 4, 8)), hairMat);
      feather.position.set(side * 0.094, 0.165, -0.045);
      feather.rotation.x = 0.42;
      feather.rotation.z = side * 0.22;
      hairGroup.add(feather);
    }

    const napeVolume = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.092, 12, 10)), hairMat);
    napeVolume.scale.set(1.06, 0.85, 0.72);
    napeVolume.position.set(0, 0.105, -0.088);
    hairGroup.add(napeVolume);
  } else if (appearance.hairStyle === 'mullet') {
    // Iconic 80s Mullet: high textured crown + layered flowing nape locks
    const crown = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.098, 12, 10)), hairMat);
    crown.scale.set(1.14, 0.68, 1.24);
    crown.position.set(0, 0.232, 0.016);
    hairGroup.add(crown);

    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.026, 0.135, 4, 8)), hairMat);
      lock.position.set(i * 0.038, 0.055 - Math.abs(i) * 0.008, -0.098 + Math.abs(i) * 0.01);
      lock.rotation.x = 0.14;
      hairGroup.add(lock);
    }
  } else if (appearance.hairStyle === 'slickback') {
    // Sleek 80s Wall Street / Club slicked-back hair
    const slickTop = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.092, 14, 10)), hairMat);
    slickTop.scale.set(1.06, 0.52, 1.38);
    slickTop.position.set(0, 0.218, -0.014);
    slickTop.rotation.x = -0.14;
    hairGroup.add(slickTop);

    const slickBack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.072, 0.09, 12)), hairMat);
    slickBack.scale.set(1.06, 1, 0.76);
    slickBack.position.set(0, 0.108, -0.054);
    hairGroup.add(slickBack);
  } else if (appearance.hairStyle === 'longWaves') {
    // Voluminous 1980s shoulder-length layered waves (great 3rd-person back silhouette!)
    const crownWave = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.108, 14, 10)), hairMat);
    crownWave.scale.set(1.16, 0.68, 1.2);
    crownWave.position.set(0, 0.228, -0.005);
    hairGroup.add(crownWave);

    // Side face-framing waves
    for (const side of [-1, 1]) {
      const sideWave = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.04, 0.19, 6, 10)), hairMat);
      sideWave.position.set(side * 0.105, 0.075, -0.018);
      sideWave.rotation.z = side * 0.12;
      hairGroup.add(sideWave);
    }

    // Layered flowing back locks cascading onto upper back
    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.036, 0.22, 6, 10)), hairMat);
      lock.position.set(i * 0.044, 0.025 - Math.abs(i) * 0.01, -0.102 + Math.abs(i) * 0.014);
      lock.rotation.x = 0.16;
      hairGroup.add(lock);
    }
  } else if (appearance.hairStyle === 'ponytail') {
    // Sleek pulled-back crown + 80s neon scrunchie + high swinging ponytail
    const pulledBack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.118, 14, 10)), hairMat);
    pulledBack.scale.set(0.96, 0.88, 1.06);
    pulledBack.position.set(0, 0.158, -0.026);
    hairGroup.add(pulledBack);

    const scrunchie = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.034, 0.013, 8, 14)),
      shoeAccentMat
    );
    scrunchie.rotation.x = Math.PI * 0.25;
    scrunchie.position.set(0, 0.175, -0.126);
    hairGroup.add(scrunchie);

    const tailUpper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.044, 0.13, 6, 10)), hairMat);
    tailUpper.position.set(0, 0.11, -0.165);
    tailUpper.rotation.x = 0.48;
    hairGroup.add(tailUpper);

    const tailLower = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.034, 0.14, 6, 10)), hairMat);
    tailLower.position.set(0, -0.015, -0.185);
    tailLower.rotation.x = 0.12;
    hairGroup.add(tailLower);
  } else if (appearance.hairStyle === 'bob80s') {
    // Chic 1980s Art Deco chin-length layered bob
    const bobTop = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.112, 14, 10)), hairMat);
    bobTop.scale.set(1.12, 0.65, 1.16);
    bobTop.position.set(0, 0.222, -0.008);
    hairGroup.add(bobTop);

    const bobCurtain = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.122, 0.132, 0.16, 16, 1, false, 0.55, Math.PI * 2 - 1.1)),
      hairMat
    );
    bobCurtain.scale.set(1.04, 1, 1.02);
    bobCurtain.position.set(0, 0.102, -0.014);
    hairGroup.add(bobCurtain);
  } else if (appearance.hairStyle === 'messy') {
    // Wild, tangled, disheveled tufts sticking out around crown, temples & nape
    const messyBase = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.118, 12, 10)), hairMat);
    messyBase.scale.set(1.08, 0.78, 1.12);
    messyBase.position.set(0, 0.21, -0.015);
    hairGroup.add(messyBase);

    const tufts: Array<[number, number, number, number, number, number, number]> = [
      // [x, y, z, rotX, rotY, rotZ, len]
      [-0.08, 0.255, 0.04, 0.45, 0.2, 0.55, 0.095],
      [0.075, 0.26, 0.03, 0.35, -0.3, -0.62, 0.1],
      [0.01, 0.275, -0.02, -0.25, 0.1, 0.28, 0.11],
      [-0.11, 0.185, 0.02, 0.2, 0.4, 0.85, 0.09],
      [0.11, 0.19, -0.01, -0.15, -0.3, -0.82, 0.095],
      [-0.07, 0.145, -0.105, -0.55, 0.2, 0.35, 0.12],
      [0.0, 0.125, -0.12, -0.45, 0, -0.12, 0.135],
      [0.075, 0.14, -0.105, -0.5, -0.25, -0.38, 0.12],
      [-0.035, 0.215, 0.095, 0.95, 0.15, 0.25, 0.08],
      [0.045, 0.21, 0.092, 0.88, -0.2, -0.3, 0.075],
    ];
    for (const [tx, ty, tz, rx, ry, rz, len] of tufts) {
      const tuft = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, len, 6)), hairMat);
      tuft.position.set(tx, ty, tz);
      tuft.rotation.set(rx, ry, rz);
      hairGroup.add(tuft);
    }
  } else {
    // Athletic short crop
    const backCrop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.078, 0.065, 12)), hairMat);
    backCrop.scale.set(1.02, 1, 0.8);
    backCrop.position.set(0, 0.115, -0.042);
    hairGroup.add(backCrop);
  }

  // Subtle cheek/forehead grime smudges when wearing dirty street clothes
  if (isDirty) {
    const grimeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4d3a2c,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.55,
      })
    );
    const smudges: Array<[number, number, number, number]> = [
      [-0.052, 0.108, 0.106, 0.022],
      [0.048, 0.168, 0.102, 0.019],
      [0.056, 0.098, 0.102, 0.017],
    ];
    for (const [sx, sy, sz, sr] of smudges) {
      const sm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(sr, 7, 6)), grimeMat);
      sm.scale.set(1.2, 0.7, 0.35);
      sm.position.set(sx, sy, sz);
      head.add(sm);
    }
  }

  // Beard / Facial Hair
  if (appearance.beardStyle === 'stubble') {
    const stubble = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.09, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.46)),
      stubbleMat
    );
    stubble.scale.set(0.89, 0.89, 0.96);
    stubble.position.set(0, 0.07, 0.025);
    head.add(stubble);
  } else if (appearance.beardStyle === 'mustache') {
    for (const side of [-1, 1]) {
      const stache = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.011, 0.026, 4, 6)), hairMat);
      stache.rotation.z = Math.PI * 0.5 - side * 0.22;
      stache.position.set(side * 0.019, 0.08, 0.108);
      head.add(stache);
    }
  } else if (appearance.beardStyle === 'full') {
    const fullBeard = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.096, 14, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52)),
      hairMat
    );
    fullBeard.scale.set(0.92, 0.96, 1.0);
    fullBeard.position.set(0, 0.072, 0.028);
    head.add(fullBeard);

    const stacheBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.016, 0.02)), hairMat);
    stacheBar.position.set(0, 0.082, 0.106);
    head.add(stacheBar);
  }

  // Eyewear (Wayfarer, Aviator, or Detailed Eyes)
  if (appearance.glassesStyle === 'wayfarer') {
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.135, 0.106);
    head.add(glasses);

    // Top brow bar + bridge
    const browBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.188, 0.012, 0.016)), frameBlackMat);
    browBar.position.set(0, 0.02, 0.008);
    glasses.add(browBar);

    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.012, 0.016)), frameBlackMat);
    bridge.position.set(0, 0.012, 0.01);
    glasses.add(bridge);

    for (const side of [-1, 1]) {
      // Rim + reflective dark lens
      const rim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.048, 0.014)), frameBlackMat);
      rim.position.set(side * 0.048, 0.002, 0.006);
      glasses.add(rim);

      const lens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.036, 0.016)), lensReflectMat);
      lens.position.set(side * 0.048, 0.001, 0.007);
      glasses.add(lens);

      // Temple arm reaching back to ear
      const temple = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.009, 0.011, 0.125)), frameBlackMat);
      temple.position.set(side * 0.094, 0.014, -0.054);
      glasses.add(temple);
    }
  } else if (appearance.glassesStyle === 'aviator') {
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.134, 0.108);
    head.add(glasses);

    // Double gold bridge
    const topBridge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.15, 6)), goldMat);
    topBridge.rotation.z = Math.PI * 0.5;
    topBridge.position.set(0, 0.022, 0.008);
    glasses.add(topBridge);

    const midBridge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 6)), goldMat);
    midBridge.rotation.z = Math.PI * 0.5;
    midBridge.position.set(0, 0.01, 0.01);
    glasses.add(midBridge);

    for (const side of [-1, 1]) {
      const wireRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.031, 0.0035, 6, 16)), goldMat);
      wireRim.scale.set(1.08, 0.92, 1);
      wireRim.position.set(side * 0.045, 0.0, 0.008);
      glasses.add(wireRim);

      const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.029, 14)), lensReflectMat);
      lens.scale.set(1.08, 0.92, 1);
      lens.position.set(side * 0.045, 0.0, 0.01);
      glasses.add(lens);

      const temple = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.125, 6)), goldMat);
      temple.rotation.x = Math.PI * 0.5;
      temple.position.set(side * 0.092, 0.012, -0.054);
      glasses.add(temple);
    }
  } else {
    const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.3 }));
    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 8, 8)), whiteMat);
      sclera.position.set(side * 0.038, 0.135, 0.104);
      head.add(sclera);

      const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 8, 8)), frameBlackMat);
      iris.position.set(side * 0.038, 0.135, 0.114);
      head.add(iris);
    }
  }

  // Optional 80s Basecap
  if (appearance.hasCap) {
    const capMat = trackMat(
      new THREE.MeshStandardMaterial({ color: appearance.capHex, roughness: 0.64, metalness: 0.02 })
    );
    const capTrimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: shadeHex(appearance.capHex, 0.8), roughness: 0.68, metalness: 0.02 })
    );

    const capGroup = new THREE.Group();
    capGroup.position.set(0, 0.155, -0.005);
    head.add(capGroup);

    const crown = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.134, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      capMat
    );
    crown.scale.set(0.95, 0.96, 1.02);
    capGroup.add(crown);

    const topBtn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 8, 6)), capTrimMat);
    topBtn.position.y = 0.13;
    capGroup.add(topBtn);

    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.124, 0.128, 0.016, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9)),
      capTrimMat
    );
    brim.position.set(0, 0.02, 0.09);
    brim.rotation.x = 0.14;
    capGroup.add(brim);
  }

  return {
    root,
    pelvis,
    torso,
    blazerTail,
    head,
    leftArm: leftArmParts.shoulder,
    leftForearm: leftArmParts.forearm,
    rightArm: rightArmParts.shoulder,
    rightForearm: rightArmParts.forearm,
    rightHand: rightArmParts.hand,
    leftLeg: leftLegParts.hip,
    leftShin: leftLegParts.shin,
    rightLeg: rightLegParts.hip,
    rightShin: rightLegParts.shin,
    dispose(): void {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
