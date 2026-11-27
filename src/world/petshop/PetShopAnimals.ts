import * as THREE from 'three';
import {
  createNeonMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  getAquariumBackdropTexture,
  getTerrariumBackdropTexture,
  getWireMeshTexture,
} from './PetShopTextures';

export interface AnimatedPetShopLife {
  update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void;
  triggerMonkeyGreet(): void;
}

interface BudgieAnim {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Mesh;
  baseY: number;
  baseYaw: number;
  phase: number;
  speed: number;
}

interface FishAnim {
  root: THREE.Group;
  tail: THREE.Mesh;
  centerX: number;
  centerY: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  ampY: number;
  speed: number;
  phase: number;
}

interface BubbleAnim {
  mesh: THREE.Mesh;
  baseY: number;
  height: number;
  speed: number;
  phase: number;
}

interface ReptileAnim {
  head: THREE.Group;
  baseYaw: number;
  phase: number;
}

interface HangingToyAnim {
  pivot: THREE.Group;
  phase: number;
}

export interface PetShopAnimalBuilder {
  addMonkeyCage(x: number, baseY: number, z: number): {
    doorPivot: THREE.Group;
    monkeyWorldPos: THREE.Vector3;
  };
  addBirdCage(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    trayHex: number;
    archedTop?: boolean;
    budgieColors: number[];
    phaseOffset: number;
  }): void;
  addAquarium(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    facing: '+Z' | '-Z';
    phaseOffset: number;
  }): void;
  addTerrarium(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    facing: '+Z' | '-Z';
    occupant: 'turtle' | 'lizard';
    phaseOffset: number;
  }): void;
  finish(): AnimatedPetShopLife;
}

export function createPetShopAnimalBuilder(parent: THREE.Group): PetShopAnimalBuilder {
  const budgies: BudgieAnim[] = [];
  const fishes: FishAnim[] = [];
  const bubbles: BubbleAnim[] = [];
  const reptiles: ReptileAnim[] = [];
  const hangingToys: HangingToyAnim[] = [];

  // Monkey state
  let monkeyRoot: THREE.Group | null = null;
  let monkeyHead: THREE.Group | null = null;
  let monkeyLeftArm: THREE.Group | null = null;
  let monkeyRightArm: THREE.Group | null = null;
  let monkeyTail: THREE.Group | null = null;
  let monkeyBaseY = 0;
  let monkeyWorldPos = new THREE.Vector3();
  let monkeyExcitedTimer = 0;

  // Shared materials & geometries for high detail without redundant allocations
  const wireTex = getWireMeshTexture();
  const wireMat = new THREE.MeshStandardMaterial({
    map: wireTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.42,
    metalness: 0.65,
  });
  const glassTankMat = new THREE.MeshStandardMaterial({
    color: 0xd8eef5,
    transparent: true,
    opacity: 0.22,
    roughness: 0.12,
    metalness: 0.15,
    depthWrite: false,
  });
  const waterGlowMat = new THREE.MeshStandardMaterial({
    map: getAquariumBackdropTexture(),
    emissive: 0x3ec8e0,
    emissiveMap: getAquariumBackdropTexture(),
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });
  const terraGlowMat = new THREE.MeshStandardMaterial({
    map: getTerrariumBackdropTexture(),
    emissive: 0xff6b26,
    emissiveMap: getTerrariumBackdropTexture(),
    emissiveIntensity: 0.68,
    roughness: 0.55,
  });
  const aquaLedMat = createNeonMaterial(0x70f2ff, 1.55);
  const heatBulbMat = createNeonMaterial(0xff5a1f, 1.85);
  const blackFrameMat = getSolidMaterial(0x1b1e22, 0.52, 0.55);
  const chromeMat = getSolidMaterial(0xbcc4cc, 0.3, 0.8);
  const perchWoodMat = getSolidMaterial(0x9e7a4d, 0.85, 0.02);
  const newspaperMat = getSolidMaterial(0xd5cfc0, 0.9, 0.01);
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xe6fbff,
    emissive: 0x8beeff,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.65,
    roughness: 0.1,
  });

  // Shared micro-geometries
  const sphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
  const coneGeo = new THREE.ConeGeometry(1, 1, 6);
  const torusGeo = new THREE.TorusGeometry(1, 0.28, 6, 12);

  function addWireCageShell(
    target: THREE.Group,
    w: number,
    h: number,
    d: number,
    skipFrontFace = false,
    skipTopFace = false
  ): void {
    // 4 corner metal posts + non-overlapping top horizontal frames
    const postT = 0.016;
    const postH = Math.max(0.02, h - postT);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(postT, postH, postT), blackFrameMat);
        post.position.set(sx * (w * 0.5), postH * 0.5, sz * (d * 0.5));
        target.add(post);
      }
    }
    const topFront = new THREE.Mesh(new THREE.BoxGeometry(w + postT, postT, postT), blackFrameMat);
    topFront.position.set(0, h - postT * 0.5, -d * 0.5);
    const topBack = topFront.clone();
    topBack.position.z = d * 0.5;
    const sideBarD = Math.max(0.02, d - postT);
    const topL = new THREE.Mesh(new THREE.BoxGeometry(postT, postT, sideBarD), blackFrameMat);
    topL.position.set(-w * 0.5, h - postT * 0.5, 0);
    const topR = topL.clone();
    topR.position.x = w * 0.5;
    target.add(topFront, topBack, topL, topR);

    // Wire mesh panels inset slightly inside the frame posts so they never Z-fight with frame bars
    const innerW = Math.max(0.02, w - postT);
    const innerH = Math.max(0.02, h - postT);
    const innerD = Math.max(0.02, d - postT);

    const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), wireMat);
    backPanel.position.set(0, innerH * 0.5, d * 0.5 - 0.002);
    target.add(backPanel);

    if (!skipFrontFace) {
      const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), wireMat);
      frontPanel.position.set(0, innerH * 0.5, -d * 0.5 + 0.002);
      target.add(frontPanel);
    }

    const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(innerD, innerH), wireMat);
    leftPanel.rotation.y = Math.PI * 0.5;
    leftPanel.position.set(-w * 0.5 + 0.002, innerH * 0.5, 0);
    target.add(leftPanel);

    const rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(innerD, innerH), wireMat);
    rightPanel.rotation.y = Math.PI * 0.5;
    rightPanel.position.set(w * 0.5 - 0.002, innerH * 0.5, 0);
    target.add(rightPanel);

    if (!skipTopFace) {
      const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerD), wireMat);
      topPanel.rotation.x = Math.PI * 0.5;
      topPanel.position.set(0, h - postT * 0.5, 0);
      target.add(topPanel);
    }
  }

  function addHangingBeadToy(target: THREE.Group, lx: number, topY: number, lz: number, phase: number): void {
    const pivot = new THREE.Group();
    pivot.position.set(lx, topY, lz);
    target.add(pivot);

    const rope = new THREE.Mesh(cylGeo, getSolidMaterial(0xcab68c, 0.9));
    rope.scale.set(0.008, 0.34, 0.008);
    rope.position.y = -0.17;
    pivot.add(rope);

    const toyColors = [0xdc2626, 0xfacc15, 0x16a34a, 0x2563eb, 0xf97316, 0xec4899];
    for (let i = 0; i < 6; i++) {
      const mat = getSolidMaterial(toyColors[i % toyColors.length], 0.45);
      const bead = new THREE.Mesh(i % 2 === 0 ? torusGeo : sphereGeo, mat);
      const s = i % 2 === 0 ? 0.032 : 0.026;
      bead.scale.set(s, s, s);
      bead.position.set(0, -0.055 - i * 0.048, 0);
      if (i % 2 === 0) bead.rotation.x = Math.PI * 0.45;
      pivot.add(bead);
    }

    // Little brass bell at bottom
    const bell = new THREE.Mesh(coneGeo, getSolidMaterial(0xd4a63a, 0.32, 0.72));
    bell.scale.set(0.022, 0.034, 0.022);
    bell.position.y = -0.355;
    pivot.add(bell);

    hangingToys.push({ pivot, phase });
  }

  function addMonkeyCage(x: number, baseY: number, z: number): {
    doorPivot: THREE.Group;
    monkeyWorldPos: THREE.Vector3;
  } {
    const cageGroup = new THREE.Group();
    cageGroup.position.set(x, baseY, z);
    parent.add(cageGroup);

    const w = 0.78;
    const h = 0.80;
    const d = 0.70;

    // Dark brown plastic bottom tray with newspaper & wood shavings
    const tray = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.08, d + 0.03), getSolidMaterial(0x2e231c, 0.65));
    tray.position.y = 0.04;
    cageGroup.add(tray);

    const liner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.015, d - 0.04), newspaperMat);
    liner.position.y = 0.085;
    cageGroup.add(liner);

    // Wire cage shell (front face has hinged interactive door!)
    addWireCageShell(cageGroup, w, h, d, true);

    // Front side strips flanking the central hinged door
    const doorW = 0.44;
    const sideW = (w - doorW) * 0.5;
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(sideW, h), wireMat);
      strip.position.set(sx * (doorW * 0.5 + sideW * 0.5), h * 0.5, -d * 0.5);
      cageGroup.add(strip);
    }

    // Hinged front door on the -Z face (offset slightly forward to avoid Z-fighting with side strips)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorW * 0.5, 0.08, -d * 0.5 - 0.012);
    cageGroup.add(doorPivot);

    const doorH = h - 0.14;
    const rimT = 0.014;
    const doorPanel = new THREE.Mesh(new THREE.PlaneGeometry(doorW - rimT, doorH - rimT), wireMat);
    doorPanel.position.set(doorW * 0.5, doorH * 0.5, 0);
    doorPivot.add(doorPanel);

    // Door metal rim (non-overlapping corners) & chrome latch
    const topRim = new THREE.Mesh(new THREE.BoxGeometry(doorW + rimT, rimT, rimT), blackFrameMat);
    topRim.position.set(doorW * 0.5, doorH, 0);
    const botRim = topRim.clone();
    botRim.position.y = 0;
    const leftRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, doorH - rimT, rimT), blackFrameMat);
    leftRim.position.set(0, doorH * 0.5, 0);
    const rightRim = leftRim.clone();
    rightRim.position.x = doorW;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.025), chromeMat);
    latch.position.set(doorW - 0.01, doorH * 0.5, -0.012);
    doorPivot.add(topRim, botRim, leftRim, rightRim, latch);

    // Wooden perch & stainless food bowl inside
    const perch = new THREE.Mesh(cylGeo, perchWoodMat);
    perch.rotation.z = Math.PI * 0.5;
    perch.scale.set(0.018, w - 0.04, 0.018);
    perch.position.set(0, 0.24, 0.08);
    cageGroup.add(perch);

    const bowl = new THREE.Mesh(cylGeo, chromeMat);
    bowl.scale.set(0.065, 0.045, 0.065);
    bowl.position.set(-0.22, 0.11, -0.16);
    cageGroup.add(bowl);

    // Colorful hanging bead toys flanking the monkey (matching the photo!)
    addHangingBeadToy(cageGroup, 0.24, h - 0.02, -0.06, 0.5);
    addHangingBeadToy(cageGroup, 0.18, h - 0.02, 0.14, 1.9);
    addHangingBeadToy(cageGroup, -0.24, h - 0.02, 0.12, 3.1);

    // Sculpted Capuchin Monkey (Kapuzineräffchen)
    const darkFur = getSolidMaterial(0x281e18, 0.88);
    const creamFur = getSolidMaterial(0xe2d0b4, 0.82);
    const faceSkin = getSolidMaterial(0xdcb498, 0.72);
    const eyeMat = getSolidMaterial(0x0b0a0a, 0.12, 0.2);

    const mRoot = new THREE.Group();
    mRoot.position.set(-0.02, 0.12, -0.04);
    mRoot.rotation.y = Math.PI; // Facing -Z (into the aisle toward player)
    cageGroup.add(mRoot);

    // Torso & cream chest bib
    const torso = new THREE.Mesh(sphereGeo, darkFur);
    torso.scale.set(0.085, 0.125, 0.075);
    torso.position.set(0, 0.16, 0);
    mRoot.add(torso);

    const chestBib = new THREE.Mesh(sphereGeo, creamFur);
    chestBib.scale.set(0.068, 0.085, 0.055);
    chestBib.position.set(0, 0.19, 0.036);
    mRoot.add(chestBib);

    // Seated legs & feet
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(cylGeo, darkFur);
      thigh.scale.set(0.026, 0.11, 0.026);
      thigh.position.set(side * 0.048, 0.06, 0.02);
      thigh.rotation.x = 0.45;
      mRoot.add(thigh);

      const foot = new THREE.Mesh(sphereGeo, darkFur);
      foot.scale.set(0.024, 0.015, 0.038);
      foot.position.set(side * 0.052, 0.015, 0.055);
      mRoot.add(foot);
    }

    // Articulated Arms (reaching forward playfully)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.082, 0.24, 0.01);
    const lUpper = new THREE.Mesh(cylGeo, darkFur);
    lUpper.scale.set(0.022, 0.13, 0.022);
    lUpper.position.set(0, -0.055, 0.03);
    lUpper.rotation.x = -0.45;
    const lHand = new THREE.Mesh(sphereGeo, faceSkin);
    lHand.scale.set(0.02, 0.018, 0.022);
    lHand.position.set(0, -0.11, 0.065);
    leftArm.add(lUpper, lHand);
    mRoot.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.082, 0.24, 0.01);
    const rUpper = lUpper.clone();
    const rHand = lHand.clone();
    rightArm.add(rUpper, rHand);
    mRoot.add(rightArm);

    // Curled prehensile tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.07, -0.065);
    for (let s = 0; s < 5; s++) {
      const seg = new THREE.Mesh(cylGeo, darkFur);
      seg.scale.set(0.015 - s * 0.0014, 0.065, 0.015 - s * 0.0014);
      const ang = s * 0.38;
      seg.position.set(Math.sin(ang) * 0.035, s * 0.042, -0.025 - Math.cos(ang) * 0.028);
      seg.rotation.x = -0.35 - s * 0.12;
      tailGroup.add(seg);
    }
    mRoot.add(tailGroup);

    // Expressive Capuchin Head (cream face surround, dark crown cap, bright eyes)
    const head = new THREE.Group();
    head.position.set(0, 0.315, 0.015);
    mRoot.add(head);

    const skull = new THREE.Mesh(sphereGeo, creamFur);
    skull.scale.set(0.076, 0.078, 0.072);
    head.add(skull);

    const crownCap = new THREE.Mesh(sphereGeo, darkFur);
    crownCap.scale.set(0.068, 0.044, 0.066);
    crownCap.position.set(0, 0.042, -0.008);
    head.add(crownCap);

    const faceMask = new THREE.Mesh(sphereGeo, faceSkin);
    faceMask.scale.set(0.056, 0.055, 0.036);
    faceMask.position.set(0, -0.006, 0.052);
    head.add(faceMask);

    const snout = new THREE.Mesh(sphereGeo, faceSkin);
    snout.scale.set(0.03, 0.022, 0.024);
    snout.position.set(0, -0.022, 0.074);
    head.add(snout);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(sphereGeo, faceSkin);
      ear.scale.set(0.018, 0.026, 0.012);
      ear.position.set(side * 0.074, 0.005, 0.0);
      head.add(ear);

      const eye = new THREE.Mesh(sphereGeo, eyeMat);
      eye.scale.set(0.011, 0.011, 0.01);
      eye.position.set(side * 0.022, 0.006, 0.076);
      head.add(eye);
    }

    monkeyRoot = mRoot;
    monkeyHead = head;
    monkeyLeftArm = leftArm;
    monkeyRightArm = rightArm;
    monkeyTail = tailGroup;
    monkeyBaseY = mRoot.position.y;
    monkeyWorldPos = new THREE.Vector3(x, baseY + 0.44, z);

    return { doorPivot, monkeyWorldPos: monkeyWorldPos.clone() };
  }

  function addBirdCage(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    trayHex: number;
    archedTop?: boolean;
    budgieColors: number[];
    phaseOffset: number;
  }): void {
    const g = new THREE.Group();
    g.position.set(opts.x, opts.baseY, opts.z);
    parent.add(g);

    const trayH = 0.085;
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(opts.w + 0.025, trayH, opts.d + 0.025),
      getSolidMaterial(opts.trayHex, 0.55)
    );
    tray.position.y = trayH * 0.5;
    g.add(tray);

    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(opts.w - 0.03, 0.01, opts.d - 0.03),
      newspaperMat
    );
    paper.position.y = trayH + 0.008;
    g.add(paper);

    const bodyH = opts.h - trayH;
    const wireGroup = new THREE.Group();
    wireGroup.position.y = trayH;
    g.add(wireGroup);
    addWireCageShell(wireGroup, opts.w, bodyH, opts.d, false, Boolean(opts.archedTop));

    if (opts.archedTop) {
      const arch = new THREE.Mesh(
        new THREE.CylinderGeometry(opts.d * 0.46, opts.d * 0.46, opts.w - 0.02, 8, 1, true, 0, Math.PI),
        wireMat
      );
      arch.rotation.z = Math.PI * 0.5;
      arch.rotation.y = Math.PI * 0.5;
      arch.position.set(0, bodyH, 0);
      wireGroup.add(arch);
    }

    // Wooden perches & hanging swing ring
    const perchY = trayH + bodyH * 0.46;
    const perch = new THREE.Mesh(cylGeo, perchWoodMat);
    perch.rotation.z = Math.PI * 0.5;
    perch.scale.set(0.01, opts.w - 0.04, 0.01);
    perch.position.set(0, perchY, 0);
    g.add(perch);

    const swingRing = new THREE.Mesh(torusGeo, getSolidMaterial(0xfacc15, 0.4));
    swingRing.scale.set(0.045, 0.045, 0.045);
    swingRing.position.set(opts.w * 0.24, trayH + bodyH * 0.72, 0.02);
    g.add(swingRing);

    // Sculpted colorful budgies (Wellensittiche)
    const count = opts.budgieColors.length;
    const beakMat = getSolidMaterial(0xeab308, 0.45);
    const eyeMat = getSolidMaterial(0x111111, 0.2);

    for (let i = 0; i < count; i++) {
      const bx = count === 1 ? 0 : -opts.w * 0.26 + (i / (count - 1)) * (opts.w * 0.52);
      const bRoot = new THREE.Group();
      bRoot.position.set(bx, perchY + 0.045, (i % 2 === 0 ? -0.01 : 0.02));
      const baseYaw = (i % 2 === 0 ? 0.35 : -0.45) + opts.phaseOffset * 0.1;
      bRoot.rotation.y = baseYaw;
      g.add(bRoot);

      const featherMat = getSolidMaterial(opts.budgieColors[i], 0.65);
      const wingMat = getSolidMaterial(opts.budgieColors[i] === 0x84cc16 ? 0x3f6212 : 0xfef08a, 0.7);

      const body = new THREE.Mesh(sphereGeo, featherMat);
      body.scale.set(0.026, 0.036, 0.042);
      body.rotation.x = -0.35;
      bRoot.add(body);

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(sphereGeo, wingMat);
        wing.scale.set(0.008, 0.026, 0.036);
        wing.position.set(side * 0.024, -0.002, -0.004);
        wing.rotation.x = -0.3;
        bRoot.add(wing);
      }

      const tail = new THREE.Mesh(coneGeo, featherMat);
      tail.scale.set(0.01, 0.072, 0.01);
      tail.rotation.x = -Math.PI * 0.72;
      tail.position.set(0, -0.032, -0.048);
      bRoot.add(tail);

      const head = new THREE.Group();
      head.position.set(0, 0.036, 0.024);
      const headBall = new THREE.Mesh(sphereGeo, featherMat);
      headBall.scale.set(0.02, 0.021, 0.022);
      const beak = new THREE.Mesh(coneGeo, beakMat);
      beak.scale.set(0.008, 0.018, 0.008);
      beak.rotation.x = Math.PI * 0.58;
      beak.position.set(0, -0.003, 0.024);
      head.add(headBall, beak);

      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(sphereGeo, eyeMat);
        eye.scale.set(0.004, 0.004, 0.004);
        eye.position.set(side * 0.016, 0.004, 0.01);
        head.add(eye);
      }
      bRoot.add(head);

      budgies.push({
        root: bRoot,
        head,
        tail,
        baseY: bRoot.position.y,
        baseYaw,
        phase: opts.phaseOffset + i * 2.1,
        speed: 2.2 + (i % 3) * 0.55,
      });
    }
  }

  function addAquarium(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    facing: '+Z' | '-Z';
    phaseOffset: number;
  }): void {
    const g = new THREE.Group();
    g.position.set(opts.x, opts.baseY, opts.z);
    if (opts.facing === '-Z') {
      g.rotation.y = Math.PI;
    }
    parent.add(g);

    const { w, h, d } = opts;

    // Black trim base & top hood
    const baseRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.035, d + 0.02), blackFrameMat);
    baseRim.position.y = 0.018;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.05, d + 0.02), blackFrameMat);
    hood.position.y = h - 0.025;
    g.add(baseRim, hood);

    // Thin glowing cyan-blue LED aquarium light strip inside hood
    const led = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.018, 0.045), aquaLedMat);
    led.position.set(0, h - 0.055, 0);
    g.add(led);

    // Glowing aqua backdrop at -Z (inside back of tank)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.08), waterGlowMat);
    back.position.set(0, h * 0.5, -d * 0.5 + 0.015);
    g.add(back);

    // Gravel bed + 3D aquatic plants + driftwood rock
    const gravel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.055, d - 0.03), getSolidMaterial(0x7c6a4a, 0.92));
    gravel.position.y = 0.055;
    g.add(gravel);

    const plantMat = getSolidMaterial(0x1f7a3e, 0.72);
    for (let p = 0; p < 5; p++) {
      const px = -w * 0.36 + p * (w * 0.18);
      const bladeH = 0.14 + (p % 3) * 0.055;
      const blade = new THREE.Mesh(coneGeo, plantMat);
      blade.scale.set(0.026, bladeH, 0.014);
      blade.position.set(px, 0.08 + bladeH * 0.5, -d * 0.22 + (p % 2) * 0.09);
      blade.rotation.z = (p % 2 === 0 ? 1 : -1) * 0.12;
      g.add(blade);
    }

    const rock = new THREE.Mesh(sphereGeo, getSolidMaterial(0x524c44, 0.88));
    rock.scale.set(0.09, 0.05, 0.065);
    rock.position.set(-w * 0.16, 0.09, -0.02);
    g.add(rock);

    // Front & side glass panels
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.08), glassTankMat);
    frontGlass.position.set(0, h * 0.5, d * 0.5);
    g.add(frontGlass);

    // Animated Goldfish & Tropical Fish
    const fishPalette = [0xf97316, 0xfb923c, 0xfacc15, 0xef4444, 0x38bdf8, 0xf472b6];
    const fishCount = 6;
    for (let f = 0; f < fishCount; f++) {
      const fRoot = new THREE.Group();
      const fMat = getSolidMaterial(fishPalette[f % fishPalette.length], 0.32, 0.12);
      const body = new THREE.Mesh(sphereGeo, fMat);
      body.scale.set(0.036, 0.02, 0.013);
      const tail = new THREE.Mesh(coneGeo, fMat);
      tail.scale.set(0.016, 0.03, 0.008);
      tail.rotation.z = Math.PI * 0.5;
      tail.position.x = -0.04;
      fRoot.add(body, tail);
      g.add(fRoot);

      fishes.push({
        root: fRoot,
        tail,
        centerX: (f % 2 === 0 ? -0.05 : 0.05),
        centerY: 0.15 + (f / fishCount) * (h - 0.28),
        centerZ: 0.02,
        radiusX: Math.max(0.12, w * 0.34 - (f % 3) * 0.04),
        radiusZ: Math.max(0.04, d * 0.22),
        ampY: 0.018 + (f % 2) * 0.012,
        speed: 0.65 + (f % 4) * 0.22,
        phase: opts.phaseOffset + f * 1.35,
      });
    }

    // Rising air bubbles column
    for (let b = 0; b < 5; b++) {
      const bub = new THREE.Mesh(sphereGeo, bubbleMat);
      const r = 0.007 + (b % 3) * 0.003;
      bub.scale.set(r, r, r);
      bub.position.set(w * 0.34 + (b % 2) * 0.02, 0.1, -d * 0.18);
      g.add(bub);
      bubbles.push({
        mesh: bub,
        baseY: 0.1,
        height: h - 0.18,
        speed: 0.22 + (b % 3) * 0.06,
        phase: opts.phaseOffset + b * 0.2,
      });
    }
  }

  function addTerrarium(opts: {
    x: number;
    baseY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    facing: '+Z' | '-Z';
    occupant: 'turtle' | 'lizard';
    phaseOffset: number;
  }): void {
    const g = new THREE.Group();
    g.position.set(opts.x, opts.baseY, opts.z);
    if (opts.facing === '-Z') {
      g.rotation.y = Math.PI;
    }
    parent.add(g);

    const { w, h, d } = opts;

    const baseRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.035, d + 0.02), blackFrameMat);
    baseRim.position.y = 0.018;
    const topRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.03, d + 0.02), blackFrameMat);
    topRim.position.y = h - 0.015;
    g.add(baseRim, topRim);

    // Metallic dome heat-lamp reflector + warm orange-red glowing bulb
    const lampX = -w * 0.18;
    const dome = new THREE.Mesh(coneGeo, chromeMat);
    dome.scale.set(0.085, 0.1, 0.085);
    dome.position.set(lampX, h + 0.045, 0);
    const bulb = new THREE.Mesh(sphereGeo, heatBulbMat);
    bulb.scale.set(0.036, 0.036, 0.036);
    bulb.position.set(lampX, h - 0.025, 0);
    g.add(dome, bulb);

    // Warm heat-lit backdrop
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.06), terraGlowMat);
    back.position.set(0, h * 0.5, -d * 0.5 + 0.015);
    g.add(back);

    // Wood-chip & sand bedding + basking rock + water dish
    const bedding = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.065, d - 0.03), getSolidMaterial(0x8c5b2f, 0.94));
    bedding.position.y = 0.062;
    g.add(bedding);

    const rock = new THREE.Mesh(sphereGeo, getSolidMaterial(0x6b5c4d, 0.9));
    rock.scale.set(0.11, 0.045, 0.085);
    rock.position.set(w * 0.22, 0.1, -0.03);
    g.add(rock);

    const dish = new THREE.Mesh(cylGeo, getSolidMaterial(0x3a6a7d, 0.4));
    dish.scale.set(0.065, 0.02, 0.055);
    dish.position.set(-w * 0.28, 0.102, 0.04);
    g.add(dish);

    // Front glass panel
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.06), glassTankMat);
    frontGlass.position.set(0, h * 0.5, d * 0.5);
    g.add(frontGlass);

    // Sculpted 3D Turtle or Lizard occupant
    if (opts.occupant === 'turtle') {
      const turtle = new THREE.Group();
      turtle.position.set(0.02, 0.095, 0.02);
      turtle.rotation.y = 0.28;
      g.add(turtle);

      const shellMat = getSolidMaterial(0x4a3d22, 0.72);
      const ridgeMat = getSolidMaterial(0x6e5c34, 0.78);
      const skinMat = getSolidMaterial(0x4c6137, 0.78);

      const carapace = new THREE.Mesh(sphereGeo, shellMat);
      carapace.scale.set(0.105, 0.068, 0.13);
      carapace.position.y = 0.042;
      turtle.add(carapace);

      const ridge = new THREE.Mesh(sphereGeo, ridgeMat);
      ridge.scale.set(0.075, 0.045, 0.095);
      ridge.position.y = 0.062;
      turtle.add(ridge);

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(cylGeo, skinMat);
          leg.scale.set(0.02, 0.04, 0.02);
          leg.position.set(sx * 0.085, 0.018, sz * 0.075);
          leg.rotation.z = -sx * 0.35;
          turtle.add(leg);
        }
      }

      const tHead = new THREE.Group();
      tHead.position.set(0, 0.042, 0.13);
      const neck = new THREE.Mesh(cylGeo, skinMat);
      neck.rotation.x = Math.PI * 0.42;
      neck.scale.set(0.018, 0.055, 0.018);
      neck.position.set(0, 0.008, 0.02);
      const headBall = new THREE.Mesh(sphereGeo, skinMat);
      headBall.scale.set(0.026, 0.022, 0.032);
      headBall.position.set(0, 0.018, 0.052);
      tHead.add(neck, headBall);
      turtle.add(tHead);

      reptiles.push({ head: tHead, baseYaw: 0, phase: opts.phaseOffset });
    } else {
      const lizard = new THREE.Group();
      lizard.position.set(0.0, 0.11, 0.0);
      lizard.rotation.y = -0.32;
      g.add(lizard);

      const lizMat = getSolidMaterial(0x5a7d32, 0.72);
      const body = new THREE.Mesh(sphereGeo, lizMat);
      body.scale.set(0.035, 0.024, 0.1);
      lizard.add(body);

      const tail = new THREE.Mesh(coneGeo, lizMat);
      tail.scale.set(0.018, 0.16, 0.016);
      tail.rotation.x = -Math.PI * 0.5;
      tail.position.set(0, -0.004, -0.15);
      lizard.add(tail);

      const lHead = new THREE.Group();
      lHead.position.set(0, 0.016, 0.105);
      const hMesh = new THREE.Mesh(sphereGeo, lizMat);
      hMesh.scale.set(0.024, 0.02, 0.038);
      lHead.add(hMesh);
      lizard.add(lHead);

      reptiles.push({ head: lHead, baseYaw: 0, phase: opts.phaseOffset + 1.4 });
    }
  }

  return {
    addMonkeyCage,
    addBirdCage,
    addAquarium,
    addTerrarium,
    finish(): AnimatedPetShopLife {
      return {
        triggerMonkeyGreet(): void {
          monkeyExcitedTimer = 2.2;
        },
        update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void {
          // 1. Reactive Capuchin Monkey
          if (monkeyRoot && monkeyHead && monkeyLeftArm && monkeyRightArm && monkeyTail) {
            if (monkeyExcitedTimer > 0) {
              monkeyExcitedTimer = Math.max(0, monkeyExcitedTimer - dt);
              const hop = Math.abs(Math.sin(elapsed * 14.0)) * 0.045;
              monkeyRoot.position.y = monkeyBaseY + hop;
              monkeyLeftArm.rotation.x = -0.75 + Math.sin(elapsed * 16.0) * 0.45;
              monkeyRightArm.rotation.x = -0.75 - Math.sin(elapsed * 16.0) * 0.45;
            } else {
              monkeyRoot.position.y = monkeyBaseY + Math.sin(elapsed * 2.4) * 0.005;
              monkeyLeftArm.rotation.x = Math.sin(elapsed * 1.7) * 0.08;
              monkeyRightArm.rotation.x = Math.sin(elapsed * 1.9 + 1.2) * 0.08;
            }

            monkeyTail.rotation.y = Math.sin(elapsed * 1.6) * 0.22;

            // Head tracking toward player when nearby
            if (playerPos) {
              const dx = playerPos.x - monkeyWorldPos.x;
              const dz = playerPos.z - monkeyWorldPos.z;
              const distSq = dx * dx + dz * dz;
              if (distSq < 36.0) {
                // Monkey faces -Z (local +Z is world -Z because mRoot.rotation.y = PI)
                const desiredYaw = Math.atan2(-dx, -dz);
                const clampedYaw = Math.max(-0.95, Math.min(0.95, desiredYaw));
                monkeyHead.rotation.y += (clampedYaw - monkeyHead.rotation.y) * Math.min(1, dt * 5.0);
                monkeyHead.rotation.z = Math.sin(elapsed * 1.3) * 0.08;
              } else {
                monkeyHead.rotation.y = Math.sin(elapsed * 0.9) * 0.35;
              }
            }
          }

          // 2. Hanging monkey toys sway
          for (let i = 0; i < hangingToys.length; i++) {
            const t = hangingToys[i];
            t.pivot.rotation.z = Math.sin(elapsed * 1.4 + t.phase) * 0.07;
            t.pivot.rotation.x = Math.cos(elapsed * 1.1 + t.phase) * 0.04;
          }

          // 3. Animated Budgies hopping & head-bobbing
          for (let i = 0; i < budgies.length; i++) {
            const b = budgies[i];
            const hopWave = Math.max(0, Math.sin(elapsed * b.speed + b.phase));
            b.root.position.y = b.baseY + Math.pow(hopWave, 6) * 0.024;
            b.head.rotation.y = Math.sin(elapsed * (b.speed * 1.3) + b.phase) * 0.45;
            b.head.rotation.x = Math.sin(elapsed * (b.speed * 2.1) + b.phase) * 0.16;
            b.tail.rotation.x = -Math.PI * 0.72 + Math.sin(elapsed * 4.2 + b.phase) * 0.08;
          }

          // 4. Swimming Goldfish & Tropical Fish
          for (let i = 0; i < fishes.length; i++) {
            const f = fishes[i];
            const ang = elapsed * f.speed + f.phase;
            const nx = f.centerX + Math.cos(ang) * f.radiusX;
            const nz = f.centerZ + Math.sin(ang * 2.0) * f.radiusZ * 0.55;
            const ny = f.centerY + Math.sin(ang * 1.5) * f.ampY;
            const vx = -Math.sin(ang) * f.radiusX;
            const vz = Math.cos(ang * 2.0) * f.radiusZ * 1.1;
            f.root.position.set(nx, ny, nz);
            f.root.rotation.y = Math.atan2(-vz, vx);
            f.tail.rotation.y = Math.sin(elapsed * 14.0 + f.phase) * 0.38;
          }

          // 5. Rising Aquarium Bubbles
          for (let i = 0; i < bubbles.length; i++) {
            const b = bubbles[i];
            const progress = (elapsed * b.speed + b.phase) % 1.0;
            b.mesh.position.y = b.baseY + progress * b.height;
          }

          // 6. Slow Reptile / Turtle head movement
          for (let i = 0; i < reptiles.length; i++) {
            const r = reptiles[i];
            r.head.rotation.y = r.baseYaw + Math.sin(elapsed * 0.55 + r.phase) * 0.25;
            r.head.rotation.x = Math.sin(elapsed * 0.4 + r.phase) * 0.08;
          }
        },
      };
    },
  };
}
