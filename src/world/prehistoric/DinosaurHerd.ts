import * as THREE from 'three';
import type { AABB } from '../../types';
import { lerpAngle, wrapAngle } from '../../engine/mathUtils';
import { createSeededRandom } from '../CityLayout';
import {
  createBrachiosaurusRig,
  createStegosaurusRig,
  createSteppeRunnerRig,
  createTriceratopsRig,
  type BipedalDinoRig,
  type BrachiosaurusRig,
  type QuadrupedDinoRig,
} from './DinosaurModels';
import {
  getPrehistoricGroundHeight,
  getWaterholeNormDist,
  WATERHOLE_RADIUS_X,
  WATERHOLE_RADIUS_Z,
  WATERHOLE_X,
  WATERHOLE_Z,
} from './PrehistoricLayout';

export interface DinoMinimapBlip {
  x: number;
  z: number;
  large: boolean;
}

export interface DinosaurHerdHandle {
  update(elapsed: number, dt: number, focusPos: THREE.Vector3): void;
  getMinimapBlips(): readonly DinoMinimapBlip[];
}

interface BrachioAgent {
  rig: BrachiosaurusRig;
  x: number;
  z: number;
  baseYaw: number;
  phase: number;
}

interface QuadrupedAgent {
  rig: QuadrupedDinoRig;
  x: number;
  z: number;
  baseYaw: number;
  phase: number;
  isStego: boolean;
}

interface RunnerAgent {
  rig: BipedalDinoRig;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  orbitAngle: number;
  angularSpeed: number;
  dir: 1 | -1;
  lateralOffset: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  sprintBoost: number;
  stridePhase: number;
}

function registerFootprintCollider(
  x: number,
  y: number,
  z: number,
  halfExtent: number,
  height: number,
  tag: string,
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): void {
  const box: AABB = {
    minX: x - halfExtent,
    maxX: x + halfExtent,
    minY: y - 0.3,
    maxY: y + height,
    minZ: z - halfExtent,
    maxZ: z + halfExtent,
    tag,
  };
  colliders.push(box);
  solidVehicleColliders.push(box);
}

/**
 * Populates the Cretaceous basin with:
 * - Watering-hole dinosaurs (3 towering Brachiosaurus drinking, 3 Triceratops, 2 Stegosaurus)
 * - 2 dynamic herds of bipedal Steppe Runners (6 Gallimimus + 4 Parasaurolophus) coursing across the steppe
 */
export function buildDinosaurHerd(
  parent: THREE.Group,
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): DinosaurHerdHandle {
  const rand = createSeededRandom(660888);
  const herdGroup = new THREE.Group();
  herdGroup.name = 'DinosaurHerd';
  parent.add(herdGroup);

  const brachios: BrachioAgent[] = [];
  const quadrupeds: QuadrupedAgent[] = [];
  const runners: RunnerAgent[] = [];
  const minimapBlips: DinoMinimapBlip[] = [];

  // ==========================================================================
  // 1. WATERING HOLE GIANTS: BRACHIOSAURUS, TRICERATOPS & STEGOSAURUS
  // ==========================================================================

  // 3 Brachiosaurus standing along the shoreline facing the water to drink & survey the steppe
  const brachioAngles = [-0.72, 0.55, 2.38];
  const brachioScales = [1.08, 0.96, 1.02];
  for (let i = 0; i < brachioAngles.length; i++) {
    const ang = brachioAngles[i];
    const dist = 1.06;
    const x = WATERHOLE_X + Math.cos(ang) * WATERHOLE_RADIUS_X * dist;
    const z = WATERHOLE_Z + Math.sin(ang) * WATERHOLE_RADIUS_Z * dist;
    const y = getPrehistoricGroundHeight(x, z);
    // Face inward toward the watering hole center
    const toWaterYaw = Math.atan2(WATERHOLE_X - x, WATERHOLE_Z - z);

    const rig = createBrachiosaurusRig(brachioScales[i]);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = toWaterYaw;
    herdGroup.add(rig.root);

    registerFootprintCollider(
      x,
      y,
      z,
      1.85 * brachioScales[i],
      5.5,
      'dino-brachiosaurus',
      colliders,
      solidVehicleColliders
    );

    brachios.push({
      rig,
      x,
      z,
      baseYaw: toWaterYaw,
      phase: i * 2.15,
    });
    minimapBlips.push({ x, z, large: true });
  }

  // 3 Triceratops gathered on the western/southern muddy shore of the watering hole
  const trikeSpecs: Array<{ ang: number; dist: number; yawOff: number; scale: number }> = [
    { ang: Math.PI * 0.84, dist: 1.09, yawOff: 0.12, scale: 1.04 },
    { ang: Math.PI * 1.04, dist: 1.16, yawOff: -0.35, scale: 0.92 },
    { ang: Math.PI * 0.62, dist: 1.14, yawOff: 0.45, scale: 0.98 },
  ];
  trikeSpecs.forEach((sp, idx) => {
    const x = WATERHOLE_X + Math.cos(sp.ang) * WATERHOLE_RADIUS_X * sp.dist;
    const z = WATERHOLE_Z + Math.sin(sp.ang) * WATERHOLE_RADIUS_Z * sp.dist;
    const y = getPrehistoricGroundHeight(x, z);
    const yaw = Math.atan2(WATERHOLE_X - x, WATERHOLE_Z - z) + sp.yawOff;

    const rig = createTriceratopsRig(sp.scale);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    herdGroup.add(rig.root);

    registerFootprintCollider(
      x,
      y,
      z,
      1.45 * sp.scale,
      2.6,
      'dino-triceratops',
      colliders,
      solidVehicleColliders
    );

    quadrupeds.push({
      rig,
      x,
      z,
      baseYaw: yaw,
      phase: idx * 1.7,
      isStego: false,
    });
    minimapBlips.push({ x, z, large: true });
  });

  // 2 Stegosaurus browsing giant ferns along the eastern/northeastern jungle-oasis transition
  const stegoSpecs: Array<{ x: number; z: number; yaw: number; scale: number }> = [
    { x: WATERHOLE_X + 26.5, z: WATERHOLE_Z - 14.0, yaw: -1.15, scale: 1.05 },
    { x: WATERHOLE_X + 22.0, z: WATERHOLE_Z + 17.5, yaw: -2.1, scale: 0.95 },
  ];
  stegoSpecs.forEach((sp, idx) => {
    const y = getPrehistoricGroundHeight(sp.x, sp.z);
    const rig = createStegosaurusRig(sp.scale);
    rig.root.position.set(sp.x, y, sp.z);
    rig.root.rotation.y = sp.yaw;
    herdGroup.add(rig.root);

    registerFootprintCollider(
      sp.x,
      y,
      sp.z,
      1.45 * sp.scale,
      2.8,
      'dino-stegosaurus',
      colliders,
      solidVehicleColliders
    );

    quadrupeds.push({
      rig,
      x: sp.x,
      z: sp.z,
      baseYaw: sp.yaw,
      phase: 3.1 + idx * 2.2,
      isStego: true,
    });
    minimapBlips.push({ x: sp.x, z: sp.z, large: true });
  });

  // ==========================================================================
  // 2. STEPPE RUNNERS: GALLIMIMUS FLOCK & PARASAUROLOPHUS HERD
  // ==========================================================================

  // Herd A: 6 swift Gallimimus coursing in a wide loop across the central/western savanna
  for (let i = 0; i < 6; i++) {
    const scale = 0.9 + rand() * 0.22;
    const rig = createSteppeRunnerRig('gallimimus', scale);
    const startAngle = (i / 6) * 0.52 + 0.3; // Clustered as a cohesive running pack!
    const lateralOffset = (i % 2 === 0 ? 1 : -1) * (2.2 + (i >> 1) * 2.1);
    const cx = -74.0;
    const cz = 18.0;
    const rx = 52.0;
    const rz = 68.0;
    const x = cx + Math.cos(startAngle) * (rx + lateralOffset);
    const z = cz + Math.sin(startAngle) * (rz + lateralOffset);
    rig.root.position.set(x, getPrehistoricGroundHeight(x, z), z);
    herdGroup.add(rig.root);

    runners.push({
      rig,
      centerX: cx,
      centerZ: cz,
      radiusX: rx,
      radiusZ: rz,
      orbitAngle: startAngle,
      angularSpeed: 0.145 + (rand() - 0.5) * 0.008,
      dir: 1,
      lateralOffset,
      x,
      z,
      yaw: 0,
      speed: 8.5,
      sprintBoost: 0,
      stridePhase: rand() * Math.PI * 2,
    });
    minimapBlips.push({ x, z, large: false });
  }

  // Herd B: 4 crested Parasaurolophus trotting across the southern/central steppe vista
  for (let i = 0; i < 4; i++) {
    const scale = 0.96 + rand() * 0.18;
    const rig = createSteppeRunnerRig('parasaurolophus', scale);
    const startAngle = 2.4 + i * 0.16;
    const lateralOffset = (i - 1.5) * 3.4;
    const cx = -18.0;
    const cz = 66.0;
    const rx = 48.0;
    const rz = 42.0;
    const x = cx + Math.cos(startAngle) * (rx + lateralOffset);
    const z = cz + Math.sin(startAngle) * (rz + lateralOffset);
    rig.root.position.set(x, getPrehistoricGroundHeight(x, z), z);
    herdGroup.add(rig.root);

    runners.push({
      rig,
      centerX: cx,
      centerZ: cz,
      radiusX: rx,
      radiusZ: rz,
      orbitAngle: startAngle,
      angularSpeed: 0.115 + (rand() - 0.5) * 0.006,
      dir: -1,
      lateralOffset,
      x,
      z,
      yaw: 0,
      speed: 6.4,
      sprintBoost: 0,
      stridePhase: rand() * Math.PI * 2,
    });
    minimapBlips.push({ x, z, large: false });
  }

  // ==========================================================================
  // PER-FRAME PHASE HELPERS (0 allocations)
  // ==========================================================================

  function updateBrachios(elapsed: number): void {
    for (let i = 0; i < brachios.length; i++) {
      const b = brachios[i];
      // 18-second graceful cycle: upright majestic scan -> dip neck to drink -> lift head
      const cycle = ((elapsed * 0.055 + b.phase * 0.18) % 1 + 1) % 1;
      let drinkBlend = 0;
      if (cycle > 0.25 && cycle < 0.72) {
        // Smooth raised-cosine dip & hold at water surface
        const u = (cycle - 0.25) / 0.47;
        drinkBlend = Math.sin(u * Math.PI);
        drinkBlend = Math.min(1, drinkBlend * 1.25);
      }

      b.rig.neckBase.rotation.x = 0.42 + drinkBlend * 1.18;
      b.rig.neckUpper.rotation.x = 0.18 + drinkBlend * 0.68;
      b.rig.head.rotation.x =
        -0.52 - drinkBlend * 0.42 + (drinkBlend > 0.85 ? Math.sin(elapsed * 5.5 + b.phase) * 0.06 : 0);

      // Gentle lateral neck look when upright
      const scanYaw = (1 - drinkBlend) * Math.sin(elapsed * 0.42 + b.phase) * 0.28;
      b.rig.neckBase.rotation.y = scanYaw;
      b.rig.head.rotation.y = scanYaw * 0.6;

      // Counter-balancing tail sway + subtle breathing
      b.rig.tail.rotation.y = Math.sin(elapsed * 0.68 + b.phase) * 0.18;
      b.rig.body.position.y = Math.sin(elapsed * 1.1 + b.phase) * 0.04;
    }
  }

  function updateQuadrupeds(elapsed: number, dt: number, focusPos: THREE.Vector3): void {
    for (let i = 0; i < quadrupeds.length; i++) {
      const q = quadrupeds[i];
      const dx = focusPos.x - q.x;
      const dz = focusPos.z - q.z;
      const distSq = dx * dx + dz * dz;

      if (!q.isStego && distSq < 625) {
        // Triceratops turns its horned frill watchfully toward nearby player/DeLorean
        const toPlayer = Math.atan2(dx, dz);
        const relYaw = THREE.MathUtils.clamp(wrapAngle(toPlayer - q.baseYaw), -0.55, 0.55);
        q.rig.head.rotation.y = THREE.MathUtils.lerp(q.rig.head.rotation.y, relYaw, Math.min(1, dt * 3.5));
        q.rig.head.rotation.x = THREE.MathUtils.lerp(
          q.rig.head.rotation.x,
          0.08 + Math.sin(elapsed * 2.4 + q.phase) * 0.06,
          Math.min(1, dt * 4)
        );
      } else {
        // Peaceful drinking / fern-grazing cycle
        const graze = Math.sin(elapsed * 0.55 + q.phase);
        const dip = graze > 0.15 ? (graze - 0.15) * 0.42 : 0;
        q.rig.head.rotation.x = THREE.MathUtils.lerp(q.rig.head.rotation.x, dip, Math.min(1, dt * 3));
        q.rig.head.rotation.y = THREE.MathUtils.lerp(
          q.rig.head.rotation.y,
          Math.sin(elapsed * 0.48 + q.phase) * 0.22,
          Math.min(1, dt * 3)
        );
      }

      // Stegosaurus sweeps its spiked thagomizer tail more prominently
      const tailAmp = q.isStego ? 0.32 : 0.18;
      q.rig.tail.rotation.y = Math.sin(elapsed * (q.isStego ? 1.25 : 0.95) + q.phase) * tailAmp;
      q.rig.body.position.y = Math.sin(elapsed * 1.4 + q.phase) * 0.025;
    }
  }

  const fixedBlipCount = brachios.length + quadrupeds.length;

  function updateSteppeRunners(elapsed: number, dt: number, focusPos: THREE.Vector3): void {
    for (let i = 0; i < runners.length; i++) {
      const r = runners[i];

      // Startle sprint boost if player / DeLorean roars close by (< 22 m)
      const dxP = r.x - focusPos.x;
      const dzP = r.z - focusPos.z;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP < 484) {
        r.sprintBoost = Math.min(1.0, r.sprintBoost + dt * 2.8);
      } else {
        r.sprintBoost = Math.max(0.0, r.sprintBoost - dt * 0.65);
      }

      const rateMult = 1.0 + r.sprintBoost * 0.68;
      r.orbitAngle += r.angularSpeed * rateMult * r.dir * dt;

      // Target point along sweeping steppe circuit + subtle organic flock weave
      const weave = Math.sin(elapsed * 0.9 + i * 1.3) * 2.4;
      let targetX = r.centerX + Math.cos(r.orbitAngle) * (r.radiusX + r.lateralOffset + weave);
      let targetZ = r.centerZ + Math.sin(r.orbitAngle) * (r.radiusZ + r.lateralOffset);

      // Skirt cleanly around the watering hole shoreline if orbit passes near it
      const whNorm = getWaterholeNormDist(targetX, targetZ);
      if (whNorm < 1.25) {
        const pushScale = 1.28 / Math.max(0.2, whNorm);
        targetX = WATERHOLE_X + (targetX - WATERHOLE_X) * pushScale;
        targetZ = WATERHOLE_Z + (targetZ - WATERHOLE_Z) * pushScale;
      }

      // Lateral scatter away from player/DeLorean when startled
      if (distSqP < 324 && distSqP > 0.25) {
        const distP = Math.sqrt(distPClamp(distSqP));
        const fleeStrength = (1.0 - distP / 18.0) * 9.5;
        targetX += (dxP / distP) * fleeStrength;
        targetZ += (dzP / distP) * fleeStrength;
      }

      const stepDx = targetX - r.x;
      const stepDz = targetZ - r.z;
      const moveDist = Math.hypot(stepDx, stepDz);
      if (moveDist > 0.001) {
        const desiredYaw = Math.atan2(stepDx, stepDz);
        r.yaw = lerpAngle(r.yaw, desiredYaw, Math.min(1, dt * 6.5));
        r.speed = Math.min(17.5, moveDist / Math.max(0.008, dt));
      }

      r.x = THREE.MathUtils.lerp(r.x, targetX, Math.min(1, dt * 4.2));
      r.z = THREE.MathUtils.lerp(r.z, targetZ, Math.min(1, dt * 4.2));

      const groundY = getPrehistoricGroundHeight(r.x, r.z);
      r.rig.root.position.set(r.x, groundY, r.z);
      r.rig.root.rotation.y = r.yaw;

      // Crisp bipedal running animation: alternating leg pump, body stride bounce, tail & neck balance
      r.stridePhase += dt * (5.8 + r.speed * 0.58);
      const s = Math.sin(r.stridePhase);
      const c = Math.cos(r.stridePhase);

      r.rig.leftLeg.rotation.x = s * 0.68;
      r.rig.rightLeg.rotation.x = -s * 0.68;
      // Double-frequency vertical stride bounce (peaks twice per full leg cycle)
      r.rig.body.position.y = Math.abs(c) * 0.14;
      r.rig.body.rotation.x = 0.06 + Math.sin(r.stridePhase * 2) * 0.04;
      r.rig.neck.rotation.x = 0.34 + Math.cos(r.stridePhase * 2) * 0.08;
      r.rig.tail.rotation.y = s * 0.22;

      const blip = minimapBlips[fixedBlipCount + i];
      if (blip) {
        blip.x = r.x;
        blip.z = r.z;
      }
    }
  }

  return {
    update(elapsed: number, dt: number, focusPos: THREE.Vector3): void {
      const clampedDt = Math.min(dt, 0.05);
      updateBrachios(elapsed);
      updateQuadrupeds(elapsed, clampedDt, focusPos);
      updateSteppeRunners(elapsed, clampedDt, focusPos);
    },
    getMinimapBlips(): readonly DinoMinimapBlip[] {
      return minimapBlips;
    },
  };
}

function distPClamp(dSq: number): number {
  return dSq < 0.01 ? 0.01 : dSq;
}
