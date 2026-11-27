import * as THREE from 'three';

export interface BackroomsEntityConfig {
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly floorY: number;
  readonly cell: number;
  readonly halfGrid: number;
  readonly gridN: number;
  readonly isCarved: (ix: number, iz: number) => boolean;
  readonly onRetreatSound?: (x: number, y: number, z: number) => void;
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
  /** Unit vector pointing from behind the wall out around the corner */
  readonly peekDirX: number;
  readonly peekDirZ: number;
  /** World corner position (used to verify player is on the viewing side of the wall) */
  readonly cornerX: number;
  readonly cornerZ: number;
  /** +1 or -1 lean side in local space */
  readonly leanSign: number;
}

type EntityState = 'idle' | 'peeking_in' | 'watching' | 'retreating';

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

          // Orientation A: Hide behind the X-face, peek out along Z (toward sz)
          spots.push({
            hiddenX: cornerX + sx * 0.42,
            hiddenZ: cornerZ - sz * 1.18,
            peekX: cornerX + sx * 0.42,
            peekZ: cornerZ - sz * 0.14,
            peekDirX: 0,
            peekDirZ: sz,
            cornerX,
            cornerZ,
            leanSign: sx * sz > 0 ? 1 : -1,
          });

          // Orientation B: Hide behind the Z-face, peek out along X (toward sx)
          spots.push({
            hiddenX: cornerX - sx * 1.18,
            hiddenZ: cornerZ + sz * 0.42,
            peekX: cornerX - sx * 0.14,
            peekZ: cornerZ + sz * 0.42,
            peekDirX: sx,
            peekDirZ: 0,
            cornerX,
            cornerZ,
            leanSign: sx * sz > 0 ? -1 : 1,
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

      // Player must be on the open side of the corner so the wall hides half the creature!
      const sideDot = (playerPos.x - s.cornerX) * s.peekDirX + (playerPos.z - s.cornerZ) * s.peekDirZ;
      if (sideDot < 2.2) continue;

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
    // Smooth ease for slide position between hidden behind wall and half-exposed at corner
    const eased = p * p * (3 - 2 * p);
    const wx = spot.hiddenX + (spot.peekX - spot.hiddenX) * eased;
    const wz = spot.hiddenZ + (spot.peekZ - spot.hiddenZ) * eased;
    rig.root.position.set(wx, cfg.floorY, wz);

    // Face roughly toward the player
    const yawToPlayer = Math.atan2(playerPos.x - wx, playerPos.z - wz);
    rig.root.rotation.y = yawToPlayer;

    // Lean torso sideways around the corner edge + subtle uncanny tremor while watching
    const jitter = state === 'watching' ? Math.sin(elapsed * 23.0) * 0.022 + Math.sin(elapsed * 37.0) * 0.014 : 0;
    rig.torsoPivot.rotation.z = spot.leanSign * eased * 0.24 + jitter;
    rig.torsoPivot.rotation.x = eased * 0.08;

    // Slight eerie head tilt & twitch
    rig.headPivot.rotation.z = spot.leanSign * eased * 0.22 + Math.sin(elapsed * 19.0) * 0.045 * eased;
    rig.headPivot.rotation.y = Math.sin(elapsed * 5.7) * 0.08 * eased;

    // One long arm subtly braces toward the corner edge while the other hangs crooked
    rig.armLPivot.rotation.z = 0.08 + eased * 0.14;
    rig.armLPivot.rotation.x = -0.06 - eased * 0.18;
    rig.armRPivot.rotation.z = -0.08 - eased * 0.14;
    rig.armRPivot.rotation.x = -0.04 - eased * 0.12;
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
        state = 'peeking_in';
        stateTimer = 0;
        lookedAtTime = 0;
        peekProgress = 0;
        rig.root.visible = true;
        applyPose(spot, 0, elapsed, playerPos);
        return;
      }

      if (!activeSpot) {
        state = 'idle';
        rig.root.visible = false;
        return;
      }

      stateTimer += dt;

      if (state === 'peeking_in') {
        peekProgress = Math.min(1, stateTimer / 0.38);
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

        // Retreat quickly once the player catches a clear glimpse, approaches, or after timeout
        if (lookedAtTime >= 0.55 || dist < 10.5 || stateTimer >= 3.6) {
          state = 'retreating';
          stateTimer = 0;
          cfg.onRetreatSound?.(activeSpot.peekX, cfg.floorY + 1.2, activeSpot.peekZ);
        }
        return;
      }

      // Fast retreat back behind the wall corner (~0.26s)
      peekProgress = Math.max(0, 1 - stateTimer / 0.26);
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
