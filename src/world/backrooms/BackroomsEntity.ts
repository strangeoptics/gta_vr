import * as THREE from 'three';

export interface BackroomsEntityConfig {
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly floorY: number;
  readonly cell: number;
  readonly halfGrid: number;
  readonly gridN: number;
  readonly isCarved: (ix: number, iz: number) => boolean;
  readonly onPeekSound?: (x: number, y: number, z: number) => void;
  readonly onRetreatSound?: (x: number, y: number, z: number) => void;
  readonly onChaseRoar?: (x: number, y: number, z: number) => void;
  readonly onChaseStep?: (x: number, y: number, z: number) => void;
}

export interface BackroomsEntityHandle {
  readonly group: THREE.Group;
  reset(): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void;
}

interface PeekSpot {
  readonly hiddenX: number;
  readonly hiddenZ: number;
  readonly peekX: number;
  readonly peekZ: number;
  /** Unit vector pointing from behind the wall out past the corner edge */
  readonly peekDirX: number;
  readonly peekDirZ: number;
  /** Unit vector pointing outward perpendicular to the hiding wall face */
  readonly wallOutX: number;
  readonly wallOutZ: number;
  /** World corner position (used for exact wall-occlusion checks) */
  readonly cornerX: number;
  readonly cornerZ: number;
}

type EntityState = 'idle' | 'peeking_in' | 'watching' | 'chasing' | 'retreating';

function addTubeSegment(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  rBottom: number,
  rTop: number
): THREE.Mesh {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, 6, 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds the tall, spindly, wire-like "Bacteria" silhouette inspired by Backrooms Level 0.
 * Purely procedural, matte charcoal-black, low-poly (~450 triangles), zero emissive.
 */
function buildBacteriaRig(): {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
} {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0d0c0a,
    roughness: 0.92,
    metalness: 0.08,
  });

  const root = new THREE.Group();
  root.name = 'BackroomsCornerEntity';
  root.visible = false;

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Crooked, spindly, slightly insectoid legs (y = 0 .. 1.18m)
  // Left leg
  addTubeSegment(bodyPivot, mat, -0.24, 0.0, 0.04, -0.28, 0.52, -0.06, 0.024, 0.032);
  addTubeSegment(bodyPivot, mat, -0.28, 0.52, -0.06, -0.14, 1.16, 0.02, 0.03, 0.038);
  // Extra tangled knee tendril on left leg
  addTubeSegment(bodyPivot, mat, -0.26, 0.44, -0.04, -0.38, 0.16, 0.08, 0.012, 0.016);
  // Right leg (asymmetric bend)
  addTubeSegment(bodyPivot, mat, 0.22, 0.0, -0.05, 0.3, 0.48, 0.08, 0.022, 0.03);
  addTubeSegment(bodyPivot, mat, 0.3, 0.48, 0.08, 0.12, 1.16, -0.02, 0.032, 0.038);
  addTubeSegment(bodyPivot, mat, 0.26, 0.58, 0.05, 0.36, 0.28, -0.09, 0.012, 0.015);
  // Splayed root-like foot wires
  addTubeSegment(bodyPivot, mat, -0.24, 0.02, 0.04, -0.36, 0.0, 0.16, 0.01, 0.014);
  addTubeSegment(bodyPivot, mat, -0.24, 0.02, 0.04, -0.14, 0.0, 0.14, 0.01, 0.014);
  addTubeSegment(bodyPivot, mat, 0.22, 0.02, -0.05, 0.34, 0.0, 0.12, 0.01, 0.014);

  // Pelvis knot + Torso pivot (y = 1.16m)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.16, 0);
  bodyPivot.add(torsoPivot);

  const pelvisKnot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mat);
  pelvisKnot.scale.set(1.25, 0.72, 0.85);
  pelvisKnot.castShadow = false;
  pelvisKnot.receiveShadow = false;
  torsoPivot.add(pelvisKnot);

  // Thin twisted S-curve spine (y = 0 .. 1.02m local -> 1.16 .. 2.18m world)
  addTubeSegment(torsoPivot, mat, 0.0, 0.0, 0.0, -0.07, 0.34, 0.04, 0.034, 0.028);
  addTubeSegment(torsoPivot, mat, -0.07, 0.34, 0.04, 0.06, 0.68, -0.03, 0.028, 0.032);
  addTubeSegment(torsoPivot, mat, 0.06, 0.68, -0.03, 0.0, 1.0, 0.02, 0.032, 0.038);

  // Hanging wire-like rib strands flanking the spine
  addTubeSegment(torsoPivot, mat, -0.05, 0.92, 0.03, -0.16, 0.42, 0.07, 0.012, 0.015);
  addTubeSegment(torsoPivot, mat, 0.08, 0.94, -0.02, 0.17, 0.38, 0.04, 0.012, 0.015);
  addTubeSegment(torsoPivot, mat, -0.14, 0.66, 0.05, 0.14, 0.56, -0.04, 0.013, 0.013);

  // Wide, hunched wire shoulder bar (local y = 0.98m -> world 2.14m)
  addTubeSegment(torsoPivot, mat, -0.46, 0.94, 0.02, 0.0, 1.02, 0.02, 0.034, 0.042);
  addTubeSegment(torsoPivot, mat, 0.0, 1.02, 0.02, 0.48, 0.96, -0.02, 0.042, 0.034);
  const shoulderLoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 5, 12), mat);
  shoulderLoop.position.set(0.0, 1.03, 0.0);
  shoulderLoop.rotation.set(Math.PI * 0.46, 0.14, 0.08);
  shoulderLoop.scale.set(1.45, 0.55, 0.8);
  shoulderLoop.castShadow = false;
  shoulderLoop.receiveShadow = false;
  torsoPivot.add(shoulderLoop);

  // Tangled bulbous dark head cluster (local y = 1.18..1.54m -> world ~2.34..2.70m)
  const headPivot = new THREE.Group();
  headPivot.position.set(0.0, 1.14, 0.02);
  torsoPivot.add(headPivot);

  addTubeSegment(headPivot, mat, 0.0, -0.12, 0.0, 0.02, 0.14, 0.02, 0.034, 0.028);
  const headCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 1), mat);
  headCore.position.set(0.01, 0.24, 0.02);
  headCore.scale.set(0.95, 1.15, 1.05);
  headCore.castShadow = false;
  headCore.receiveShadow = false;
  headPivot.add(headCore);

  // Asymmetric tangled wire halo/loops around the head (signature Bacteria silhouette)
  const headLoopA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 5, 12), mat);
  headLoopA.position.set(0.02, 0.2, 0.02);
  headLoopA.rotation.set(Math.PI * 0.42, 0.25, -0.2);
  headLoopA.scale.set(1.25, 0.78, 1.0);
  headPivot.add(headLoopA);

  const headLoopB = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 5, 10), mat);
  headLoopB.position.set(-0.04, 0.3, -0.02);
  headLoopB.rotation.set(0.35, Math.PI * 0.35, 0.4);
  headPivot.add(headLoopB);

  // Spindly, overlong arms reaching almost to the floor
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.45, 0.95, 0.0);
    torsoPivot.add(pivot);

    // Upper arm -> elbow -> long forearm -> splayed wire fingers
    addTubeSegment(pivot, mat, 0, 0, 0, side * 0.08, -0.78, 0.06, 0.028, 0.022);
    addTubeSegment(pivot, mat, side * 0.08, -0.78, 0.06, side * 0.16, -1.62, 0.1, 0.022, 0.016);
    // Secondary thin wire strand along arm
    addTubeSegment(pivot, mat, side * 0.02, -0.08, -0.03, side * 0.12, -1.18, 0.04, 0.01, 0.012);
    // 3 thin splayed fingers
    addTubeSegment(pivot, mat, side * 0.16, -1.62, 0.1, side * 0.25, -1.86, 0.18, 0.011, 0.007);
    addTubeSegment(pivot, mat, side * 0.16, -1.62, 0.1, side * 0.14, -1.9, 0.14, 0.011, 0.007);
    addTubeSegment(pivot, mat, side * 0.16, -1.62, 0.1, side * 0.06, -1.84, 0.04, 0.011, 0.007);
    return pivot;
  };

  const armLPivot = buildArm(-1);
  const armRPivot = buildArm(1);

  return { root, bodyPivot, torsoPivot, headPivot, armLPivot, armRPivot };
}

/**
 * Collects all open 90° exterior wall corners in the Backrooms labyrinth where
 * the entity can hide behind one wall face and lean half-way out around the corner.
 */
function collectPeekSpots(cfg: BackroomsEntityConfig): PeekSpot[] {
  const { anchorX, anchorZ, cell, halfGrid, gridN, isCarved } = cfg;
  const halfCell = cell * 0.5;
  const spots: PeekSpot[] = [];

  for (let iz = 1; iz < gridN - 1; iz++) {
    for (let ix = 1; ix < gridN - 1; ix++) {
      if (isCarved(ix, iz)) continue; // Must be a solid wall block

      const wx = anchorX + (ix - halfGrid) * cell;
      const wz = anchorZ + (iz - halfGrid) * cell;

      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          if (!isCarved(ix + sx, iz) || !isCarved(ix, iz + sz) || !isCarved(ix + sx, iz + sz)) {
            continue;
          }
          const cornerX = wx + sx * halfCell;
          const cornerZ = wz + sz * halfCell;

          // Orientation A: Hide deeply behind the X-face, peek out along Z (toward sz)
          spots.push({
            hiddenX: cornerX + sx * 0.46,
            hiddenZ: cornerZ - sz * 2.25,
            peekX: cornerX + sx * 0.46,
            peekZ: cornerZ + sz * 0.06,
            peekDirX: 0,
            peekDirZ: sz,
            wallOutX: sx,
            wallOutZ: 0,
            cornerX,
            cornerZ,
          });

          // Orientation B: Hide deeply behind the Z-face, peek out along X (toward sx)
          spots.push({
            hiddenX: cornerX - sx * 2.25,
            hiddenZ: cornerZ + sz * 0.46,
            peekX: cornerX + sx * 0.06,
            peekZ: cornerZ + sz * 0.46,
            peekDirX: sx,
            peekDirZ: 0,
            wallOutX: 0,
            wallOutZ: sz,
            cornerX,
            cornerZ,
          });
        }
      }
    }
  }

  return spots;
}

/**
 * Creates the atmospheric corner-peeking Backrooms entity controller.
 */
export function createBackroomsEntity(cfg: BackroomsEntityConfig): BackroomsEntityHandle {
  const rig = buildBacteriaRig();
  const spots = collectPeekSpots(cfg);

  let state: EntityState = 'idle';
  let stateTimer = 0;
  let cooldown = 9.0; // First sighting arrives ~9-14s after entering the labyrinth
  let activeSpot: PeekSpot | null = null;
  let lastSpotIndex = -1;
  let lookedAtTime = 0;
  let peekProgress = 0;
  /** Per-sighting random exposure: -0.48m (just head/shoulder/arm) up to +0.12m (half body) */
  let activePeekOffset = 0.06;
  let activeLeanScale = 1.0;
  let activeLookRetreatDelay = 1.65;
  let activeMaxWatchTime = 6.2;
  let chaseX = 0;
  let chaseZ = 0;
  let chaseDuration = 4.2;
  let chaseStepTimer = 0;
  let chaseRoarTimer = 0;
  let chaseLostLosTimer = 0;
  let rngState = 1986091;

  const nextRand = (): number => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0x100000000;
  };

  const hasLineOfSight = (px: number, pz: number, tx: number, tz: number): boolean => {
    const dx = tx - px;
    const dz = tz - pz;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(dist / 1.1));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = px + dx * t;
      const sz = pz + dz * t;
      const ix = Math.round((sx - cfg.anchorX) / cfg.cell) + cfg.halfGrid;
      const iz = Math.round((sz - cfg.anchorZ) / cfg.cell) + cfg.halfGrid;
      if (!cfg.isCarved(ix, iz)) return false;
    }
    return true;
  };

  /**
   * Returns true iff the entire hidden creature pose (including its outward shoulder/arm margin)
   * is strictly occluded behind the corner's solid 5m wall block from the player's position.
   */
  const isHiddenPoseOccluded = (px: number, pz: number, s: PeekSpot): boolean => {
    // Player must be on the open viewing side along peekDir AND on the wall side along wallOut
    const alongPeek = (px - s.cornerX) * s.peekDirX + (pz - s.cornerZ) * s.peekDirZ;
    const alongWallOut = (px - s.cornerX) * s.wallOutX + (pz - s.cornerZ) * s.wallOutZ;
    if (alongPeek < 2.5 || alongWallOut > -0.8) return false;

    // Check the outermost exposed shoulder/arm edge of the hidden creature pose
    const edgeX = s.hiddenX + s.wallOutX * 0.56 + s.peekDirX * 0.52;
    const edgeZ = s.hiddenZ + s.wallOutZ * 0.56 + s.peekDirZ * 0.52;
    const edgeAlongPeek = (edgeX - s.cornerX) * s.peekDirX + (edgeZ - s.cornerZ) * s.peekDirZ;
    const edgeAlongWallOut = (edgeX - s.cornerX) * s.wallOutX + (edgeZ - s.cornerZ) * s.wallOutZ;

    // Ray parameter where ray (player -> outer hidden edge) crosses the corner's peek-plane (alongPeek = 0)
    const denom = alongPeek - edgeAlongPeek;
    if (denom <= 0.1) return false;
    const t = alongPeek / denom;
    const crossWallOut = alongWallOut + (edgeAlongWallOut - alongWallOut) * t;

    // Strictly behind the 5m wall block with >= 0.20m occlusion margin
    return crossWallOut < -0.2 && crossWallOut > -(cfg.cell - 0.1);
  };

  const pickPeekSpot = (playerPos: THREE.Vector3, viewForward?: THREE.Vector3): PeekSpot | null => {
    if (spots.length === 0) return null;

    let fwdX = 0;
    let fwdZ = 0;
    let hasForward = false;
    if (viewForward) {
      const len = Math.hypot(viewForward.x, viewForward.z);
      if (len > 0.05) {
        fwdX = viewForward.x / len;
        fwdZ = viewForward.z / len;
        hasForward = true;
      }
    }

    let bestIdx = -1;
    let bestScore = Infinity;

    for (let i = 0; i < spots.length; i++) {
      if (i === lastSpotIndex) continue;
      const s = spots[i];
      const dx = s.peekX - playerPos.x;
      const dz = s.peekZ - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 11.5 || dist > 30.0) continue;

      // Guarantee the creature spawns & disappears 100% occluded behind the wall corner!
      if (!isHiddenPoseOccluded(playerPos.x, playerPos.z, s)) continue;

      const invDist = 1 / dist;
      const dirX = dx * invDist;
      const dirZ = dz * invDist;

      // Prefer corners ahead in the player's field of view
      let viewPenalty = 0;
      if (hasForward) {
        const dot = fwdX * dirX + fwdZ * dirZ;
        if (dot < 0.42) continue;
        viewPenalty = (1.0 - dot) * 14.0;
      }

      if (!hasLineOfSight(playerPos.x, playerPos.z, s.peekX, s.peekZ)) continue;

      // Ideal eerie distance ~18m with slight randomness so sightings vary naturally
      const score = Math.abs(dist - 18.0) + viewPenalty + nextRand() * 4.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx < 0) return null;
    lastSpotIndex = bestIdx;
    return spots[bestIdx];
  };

  const applyPose = (spot: PeekSpot, p: number, elapsed: number, playerPos: THREE.Vector3): void => {
    // Heavy, lumbering cubic ease-in-out for deliberate weight transfer around the corner
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const movingWeight = Math.sin(p * Math.PI); // 0 at rest, 1 mid-stride

    const targetX = spot.cornerX + spot.wallOutX * 0.46 + spot.peekDirX * activePeekOffset;
    const targetZ = spot.cornerZ + spot.wallOutZ * 0.46 + spot.peekDirZ * activePeekOffset;
    const wx = spot.hiddenX + (targetX - spot.hiddenX) * eased;
    const wz = spot.hiddenZ + (targetZ - spot.hiddenZ) * eased;

    // Slow, heavy vertical weight-drop during stride + subtle breathing slump
    const stepBob = -Math.abs(Math.sin(p * Math.PI * 2.0)) * 0.11 * movingWeight;
    const idleSlump = Math.sin(elapsed * 1.45) * 0.025;
    rig.root.position.set(wx, cfg.floorY + stepBob + idleSlump, wz);

    // Face roughly toward the player
    const yawToPlayer = Math.atan2(playerPos.x - wx, playerPos.z - wz);
    rig.root.rotation.y = yawToPlayer;

    // Always lean outward away from the wall face (never into the solid wall!)
    const localRightDotOut = Math.cos(yawToPlayer) * spot.wallOutX - Math.sin(yawToPlayer) * spot.wallOutZ;
    const leanSign = localRightDotOut >= 0 ? -1 : 1;

    // Heavy body roll as it shifts its weight step by step
    rig.bodyPivot.rotation.z = Math.sin(p * Math.PI * 2.0) * 0.075 * movingWeight;

    // Slow, lumbering torso lean + sluggish low-frequency sway (no fast twitching)
    const slowSway = Math.sin(elapsed * 1.65) * 0.032 + Math.sin(elapsed * 0.85) * 0.018;
    const torsoProgress = Math.max(0, Math.min(1, eased * 1.08 - 0.08));
    rig.torsoPivot.rotation.z = leanSign * torsoProgress * 0.27 * activeLeanScale + slowSway;
    rig.torsoPivot.rotation.x = 0.06 + torsoProgress * 0.11 * activeLeanScale + movingWeight * 0.05;

    // Delayed, heavy head tilt that settles slowly after the torso moves
    const headProgress = Math.max(0, Math.min(1, eased * 1.18 - 0.18));
    rig.headPivot.rotation.z = leanSign * headProgress * 0.25 * activeLeanScale + Math.sin(elapsed * 1.2) * 0.055 * eased;
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.95) * 0.09 * eased;
    rig.headPivot.rotation.x = 0.05 + Math.sin(elapsed * 1.45) * 0.04;

    // Heavy pendulum drag on the overlong arms during movement
    const armDrag = (state === 'retreating' ? 1 : -1) * movingWeight * 0.18;
    const armSwing = Math.sin(elapsed * 1.35) * 0.04;
    rig.armLPivot.rotation.z = 0.08 + eased * 0.14 + armDrag * 0.45;
    rig.armLPivot.rotation.x = -0.04 - eased * 0.16 + armDrag + armSwing;
    rig.armRPivot.rotation.z = -0.08 - eased * 0.14 + armDrag * 0.45;
    rig.armRPivot.rotation.x = -0.02 - eased * 0.12 - armDrag * 0.7 - armSwing;
  };

  return {
    group: rig.root,
    reset(): void {
      state = 'idle';
      stateTimer = 0;
      cooldown = 8.0 + nextRand() * 6.0;
      activeSpot = null;
      lastSpotIndex = -1;
      lookedAtTime = 0;
      peekProgress = 0;
      rig.root.visible = false;
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void {
      if (state === 'idle') {
        cooldown -= dt;
        if (cooldown > 0) return;

        const spot = pickPeekSpot(playerPos, viewForward);
        if (!spot) {
          // Retry shortly when player turns into a new corridor
          cooldown = 1.4;
          return;
        }
        activeSpot = spot;
        // Randomize how much of the creature peeks out: subtle head/shoulder (-0.48m) up to half-body (+0.12m)
        const exposureRoll = nextRand();
        activePeekOffset = -0.48 + exposureRoll * 0.6;
        activeLeanScale = 0.78 + exposureRoll * 0.34;
        activeLookRetreatDelay = 1.35 + nextRand() * 0.85; // 1.35..2.20s stare before darting back
        activeMaxWatchTime = 5.5 + nextRand() * 2.5;       // 5.5..8.0s max watch time
        state = 'peeking_in';
        stateTimer = 0;
        lookedAtTime = 0;
        peekProgress = 0;
        rig.root.visible = true;
        applyPose(spot, 0, elapsed, playerPos);
        cfg.onPeekSound?.(spot.peekX, cfg.floorY + 1.1, spot.peekZ);
        return;
      }

      if (!activeSpot) {
        state = 'idle';
        rig.root.visible = false;
        return;
      }

      stateTimer += dt;

      if (state === 'peeking_in') {
        peekProgress = Math.min(1, stateTimer / 1.25);
        applyPose(activeSpot, peekProgress, elapsed, playerPos);
        if (peekProgress >= 1) {
          state = 'watching';
          stateTimer = 0;
        }
        return;
      }

      if (state === 'watching') {
        applyPose(activeSpot, 1, elapsed, playerPos);

        const dx = activeSpot.peekX - playerPos.x;
        const dz = activeSpot.peekZ - playerPos.z;
        const dist = Math.hypot(dx, dz);

        if (viewForward && dist > 0.1) {
          const flen = Math.hypot(viewForward.x, viewForward.z);
          if (flen > 0.05) {
            const dot = (viewForward.x * dx + viewForward.z * dz) / (flen * dist);
            if (dot > 0.84) {
              lookedAtTime += dt;
            }
          }
        }

        // Trigger chase (with loud mechanical shriek/roar) if player gets close or on ~40% of eye-contact sightings!
        const shouldChase =
          dist < 10.5 || (lookedAtTime >= activeLookRetreatDelay && nextRand() < 0.42);
        if (shouldChase && isHiddenPoseOccluded(playerPos.x, playerPos.z, activeSpot)) {
          state = 'chasing';
          stateTimer = 0;
          chaseX = rig.root.position.x;
          chaseZ = rig.root.position.z;
          chaseDuration = 3.8 + nextRand() * 1.8;
          chaseStepTimer = 0.25;
          chaseRoarTimer = 1.9 + nextRand() * 0.9;
          chaseLostLosTimer = 0;
          cfg.onChaseRoar?.(chaseX, cfg.floorY + 2.1, chaseZ);
          return;
        }

        // Otherwise retreat heavily back behind the wall corner
        if (
          lookedAtTime >= activeLookRetreatDelay ||
          !isHiddenPoseOccluded(playerPos.x, playerPos.z, activeSpot) ||
          stateTimer >= activeMaxWatchTime
        ) {
          state = 'retreating';
          stateTimer = 0;
          cfg.onRetreatSound?.(activeSpot.peekX, cfg.floorY + 1.2, activeSpot.peekZ);
        }
        return;
      }

      if (state === 'chasing') {
        const dx = playerPos.x - chaseX;
        const dz = playerPos.z - chaseZ;
        const dist = Math.hypot(dx, dz);

        // Lumber aggressively toward the player while staying strictly inside carved corridor cells
        if (dist > 2.6) {
          const speed = 3.35;
          const stepX = (dx / dist) * speed * dt;
          const stepZ = (dz / dist) * speed * dt;
          const candX = chaseX + stepX;
          const candZ = chaseZ + stepZ;
          const ixX = Math.round((candX - cfg.anchorX) / cfg.cell) + cfg.halfGrid;
          const izCur = Math.round((chaseZ - cfg.anchorZ) / cfg.cell) + cfg.halfGrid;
          if (cfg.isCarved(ixX, izCur)) {
            chaseX = candX;
          }
          const ixCur = Math.round((chaseX - cfg.anchorX) / cfg.cell) + cfg.halfGrid;
          const izZ = Math.round((candZ - cfg.anchorZ) / cfg.cell) + cfg.halfGrid;
          if (cfg.isCarved(ixCur, izZ)) {
            chaseZ = candZ;
          }
        }

        // Heavy, erratic lumbering chase posture (hunched forward, thrashing head & reaching arms)
        const stride = elapsed * 5.2;
        const stepBob = -Math.abs(Math.sin(stride)) * 0.16;
        rig.root.position.set(chaseX, cfg.floorY + stepBob, chaseZ);
        rig.root.rotation.y = Math.atan2(dx, dz);
        rig.bodyPivot.rotation.z = Math.sin(stride) * 0.14;
        rig.torsoPivot.rotation.x = 0.24 + Math.sin(stride * 2.0) * 0.06;
        rig.torsoPivot.rotation.z = -Math.sin(stride) * 0.1;
        rig.headPivot.rotation.z = Math.sin(elapsed * 13.0) * 0.16;
        rig.headPivot.rotation.x = -0.14 + Math.sin(elapsed * 9.5) * 0.08;
        rig.headPivot.rotation.y = Math.sin(elapsed * 11.0) * 0.12;
        rig.armLPivot.rotation.x = -0.62 + Math.sin(stride) * 0.45;
        rig.armLPivot.rotation.z = 0.22;
        rig.armRPivot.rotation.x = -0.62 - Math.sin(stride) * 0.45;
        rig.armRPivot.rotation.z = -0.22;

        chaseStepTimer -= dt;
        if (chaseStepTimer <= 0) {
          cfg.onChaseStep?.(chaseX, cfg.floorY + 0.4, chaseZ);
          chaseStepTimer = 0.44 + nextRand() * 0.12;
        }

        chaseRoarTimer -= dt;
        if (chaseRoarTimer <= 0) {
          cfg.onChaseRoar?.(chaseX, cfg.floorY + 2.1, chaseZ);
          chaseRoarTimer = 2.1 + nextRand() * 1.0;
        }

        const canSeePlayer = hasLineOfSight(playerPos.x, playerPos.z, chaseX, chaseZ);
        if (!canSeePlayer) {
          chaseLostLosTimer += dt;
        } else {
          chaseLostLosTimer = 0;
        }

        // Break off chase once player breaks line of sight behind a wall, or after chase timeout
        if (chaseLostLosTimer >= 0.85 || stateTimer >= chaseDuration) {
          // Only hide cleanly once out of line-of-sight, or fade out after extra grace time
          if (!canSeePlayer || stateTimer >= chaseDuration + 1.2) {
            rig.root.visible = false;
            activeSpot = null;
            state = 'idle';
            stateTimer = 0;
            cooldown = 18.0 + nextRand() * 12.0;
          }
        }
        return;
      }

      // Heavy, deliberate retreat back behind the wall corner (~1.05s) before hiding
      peekProgress = Math.max(0, 1 - stateTimer / 1.05);
      applyPose(activeSpot, peekProgress, elapsed, playerPos);
      if (peekProgress <= 0) {
        rig.root.visible = false;
        activeSpot = null;
        state = 'idle';
        stateTimer = 0;
        cooldown = 15.0 + nextRand() * 11.0;
      }
    },
  };
}
