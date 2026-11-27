import * as THREE from 'three';
import type { AABB, MinimapDinoMarker } from '../../types';
import { lerpAngle } from '../../engine/mathUtils';
import { createTrexRig, type TrexRig } from './DinosaurModels';
import {
  getPrehistoricGroundHeight,
  getWaterholeNormDist,
  PREHISTORIC_VEHICLE_BOUNDS,
  WATERHOLE_RADIUS_X,
  WATERHOLE_RADIUS_Z,
  WATERHOLE_X,
  WATERHOLE_Z,
} from './PrehistoricLayout';

export type TrexPhase =
  | 'lurking'
  | 'roaring_intro'
  | 'hunting'
  | 'walking_to_water'
  | 'drinking'
  | 'roaring_resume';

export interface TrexRuntimeEvents {
  onBreakoutRoar: () => void;
  onLoseInterest: () => void;
  onResumeHunt: () => void;
  onRoar: (distance: number) => void;
  onFootstep: (distance: number) => void;
  onBitePlayer: (damage: number, dirX: number, dirZ: number) => void;
  onBiteVehicle: (damage: number, dirX: number, dirZ: number) => void;
}

export interface TrexEncounterHandle {
  resetOnArrival(): void;
  pushBackFromPlayer(focusPos: THREE.Vector3): void;
  setRuntimeEvents(events: TrexRuntimeEvents | null): void;
  getMinimapMarker(): MinimapDinoMarker | null;
  update(
    elapsed: number,
    dt: number,
    focusPos: THREE.Vector3,
    playerInVehicle: boolean,
    deloreanPos?: { x: number; z: number } | null
  ): void;
}

const LURK_DELAY_SEC = 30.0;        // 30s after arriving in the dinosaur era
const HUNT_DURATION_SEC = 120.0;    // 2 minutes of relentless pursuit
const DRINK_PAUSE_SEC = 60.0;       // 1 minute drinking break at the watering hole
const ROAR_ANIM_SEC = 1.55;

const HUNT_SPEED = 8.6;             // Fast apex sprint (forces driving or nimble dodging!)
const WALK_TO_WATER_SPEED = 5.0;
const ATTACK_COOLDOWN_SEC = 1.55;
const BITE_ANIM_SEC = 0.52;
const PLAYER_BITE_RANGE = 3.9;
const VEHICLE_BITE_RANGE = 4.9;
const PLAYER_BITE_DAMAGE = 28;
const VEHICLE_BITE_DAMAGE = 24;

/**
 * Controls the apex Tyrannosaurus Rex encounter in the Cretaceous Era:
 * 1) Lurks unseen in the dense jungle for 30s after the player lands.
 * 2) Bursts out of the jungle roaring and hunts the player/DeLorean for 2 minutes (120s).
 * 3) Loses interest, walks to the watering hole, and drinks peacefully for 1 minute (60s).
 * 4) Roars and resumes the 2-minute hunt cycle!
 */
export function buildTrexEncounter(
  parent: THREE.Group,
  colliders: AABB[],
  solidVehicleColliders: AABB[]
): TrexEncounterHandle {
  const rig: TrexRig = createTrexRig(1.05);
  // Keep rig.root visible & unculled at all times (parked underground while lurking) so
  // `renderer.compile()` pre-compiles all T-Rex PBR + shadow shaders at startup with 0ms spawn hitch!
  rig.root.visible = true;
  rig.root.position.set(92.0, -28.0, -22.0);
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.frustumCulled = false;
    }
  });
  parent.add(rig.root);

  // Live-updated body collider so player/car collide solidly with the T-Rex
  const bodyCollider: AABB = {
    minX: 9999,
    maxX: 10000,
    minY: -100,
    maxY: -99,
    minZ: 9999,
    maxZ: 10000,
    tag: 'dino-trex',
  };
  colliders.push(bodyCollider);
  solidVehicleColliders.push(bodyCollider);

  let phase: TrexPhase = 'lurking';
  let phaseTimer = LURK_DELAY_SEC;
  let x = 92.0;
  let z = -22.0;
  let yaw = -Math.PI * 0.5;
  let drinkSpotX = WATERHOLE_X - 2.0;
  let drinkSpotZ = WATERHOLE_Z - WATERHOLE_RADIUS_Z * 1.12;
  let stridePhase = 0;
  let prevStepHalf = 0;
  let attackCooldown = 0;
  let biteAnimTimer = 0;
  let ambientRoarTimer = 18.0;
  let runtimeEvents: TrexRuntimeEvents | null = null;

  const minimapMarker: MinimapDinoMarker = {
    x: 0,
    z: 0,
    large: true,
    predator: true,
    hunting: false,
  };

  function syncTransformAndCollider(active: boolean): void {
    if (!active) {
      rig.root.position.set(92.0, -28.0, -22.0);
      bodyCollider.minX = 9999;
      bodyCollider.maxX = 10000;
      bodyCollider.minY = -100;
      bodyCollider.maxY = -99;
      bodyCollider.minZ = 9999;
      bodyCollider.maxZ = 10000;
      return;
    }
    const y = getPrehistoricGroundHeight(x, z);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;

    const r = 1.55;
    bodyCollider.minX = x - r;
    bodyCollider.maxX = x + r;
    bodyCollider.minY = y - 0.3;
    bodyCollider.maxY = y + 4.5;
    bodyCollider.minZ = z - r;
    bodyCollider.maxZ = z + r;
  }

  function pickJungleBreakoutSpot(focusPos: THREE.Vector3): void {
    // Choose an eastern/northern dense jungle treeline spot at a dramatic distance (32..95 m)
    const candidates: ReadonlyArray<[number, number]> = [
      [74.0, -18.0],
      [72.0, 28.0],
      [56.0, -76.0],
      [82.0, 62.0],
    ];
    let bestX = candidates[0][0];
    let bestZ = candidates[0][1];
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const [cx, cz] = candidates[i];
      const d = Math.hypot(cx - focusPos.x, cz - focusPos.z);
      // Prefer ~55 m away, never right on top of the player (< 24 m)
      const score = d < 24 ? 1000 + (24 - d) * 50 : Math.abs(d - 55);
      if (score < bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
    }
    x = bestX;
    z = bestZ;
    yaw = Math.atan2(focusPos.x - x, focusPos.z - z);
  }

  function advanceLocomotion(
    targetX: number,
    targetZ: number,
    moveSpeed: number,
    dt: number,
    focusPos: THREE.Vector3
  ): number {
    let tx = targetX;
    let tz = targetZ;

    // Skirt cleanly around deep waterhole center
    const whNorm = getWaterholeNormDist(tx, tz);
    if (whNorm < 0.88) {
      const push = 0.92 / Math.max(0.15, whNorm);
      tx = WATERHOLE_X + (tx - WATERHOLE_X) * push;
      tz = WATERHOLE_Z + (tz - WATERHOLE_Z) * push;
    }

    const dx = tx - x;
    const dz = tz - z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.25) {
      const desiredYaw = Math.atan2(dx, dz);
      yaw = lerpAngle(yaw, desiredYaw, Math.min(1, dt * 4.8));

      const step = Math.min(dist, moveSpeed * dt);
      let nx = x + Math.sin(yaw) * step;
      let nz = z + Math.cos(yaw) * step;

      // Also prevent stepping directly into deep water mid-path
      const nextWh = getWaterholeNormDist(nx, nz);
      if (nextWh < 0.92 && nextWh > 0.05) {
        const pushOut = 0.94 / nextWh;
        nx = WATERHOLE_X + (nx - WATERHOLE_X) * pushOut;
        nz = WATERHOLE_Z + (nz - WATERHOLE_Z) * pushOut;
      }

      x = THREE.MathUtils.clamp(nx, PREHISTORIC_VEHICLE_BOUNDS.minX, PREHISTORIC_VEHICLE_BOUNDS.maxX);
      z = THREE.MathUtils.clamp(nz, PREHISTORIC_VEHICLE_BOUNDS.minZ, PREHISTORIC_VEHICLE_BOUNDS.maxZ);

      // Heavy bipedal stride & footfall thud detection
      const prevPhase = stridePhase;
      stridePhase += dt * (moveSpeed * 0.88);
      const curHalf = Math.floor(stridePhase / Math.PI);
      if (curHalf !== prevStepHalf && prevPhase > 0) {
        prevStepHalf = curHalf;
        const playerDist = Math.hypot(focusPos.x - x, focusPos.z - z);
        if (playerDist < 85) {
          runtimeEvents?.onFootstep(playerDist);
        }
      }
    }

    const s = Math.sin(stridePhase);
    const c = Math.cos(stridePhase);
    rig.leftLeg.rotation.x = s * 0.62;
    rig.rightLeg.rotation.x = -s * 0.62;
    rig.pelvis.position.y = Math.abs(c) * 0.18;
    rig.tail.rotation.y = s * 0.24;
    rig.leftArm.rotation.x = 0.2 + s * 0.25;
    rig.rightArm.rotation.x = 0.2 - s * 0.25;

    return dist;
  }

  function animateRoarPose(elapsed: number, progress01: number): void {
    const arch = Math.sin(progress01 * Math.PI);
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.pelvis.position.y = 0;
    rig.upperBody.rotation.x = -0.26 * arch;
    rig.neck.rotation.x = 0.24 - 0.32 * arch;
    rig.head.rotation.z = Math.sin(elapsed * 18.0) * 0.08 * arch;
    rig.jaw.rotation.x = 0.68 * arch;
    rig.tail.rotation.y = Math.sin(elapsed * 4.0) * 0.22;
  }

  return {
    resetOnArrival(): void {
      phase = 'lurking';
      phaseTimer = LURK_DELAY_SEC;
      x = 92.0;
      z = -22.0;
      yaw = -Math.PI * 0.5;
      stridePhase = 0;
      prevStepHalf = 0;
      attackCooldown = 0;
      biteAnimTimer = 0;
      ambientRoarTimer = 16.0;
      syncTransformAndCollider(false);
    },

    pushBackFromPlayer(focusPos: THREE.Vector3): void {
      if (phase === 'lurking') return;
      pickJungleBreakoutSpot(focusPos);
      attackCooldown = 3.0;
      syncTransformAndCollider(true);
    },

    setRuntimeEvents(events: TrexRuntimeEvents | null): void {
      runtimeEvents = events;
    },

    getMinimapMarker(): MinimapDinoMarker | null {
      if (phase === 'lurking') return null;
      minimapMarker.x = x;
      minimapMarker.z = z;
      minimapMarker.hunting =
        phase === 'roaring_intro' || phase === 'hunting' || phase === 'roaring_resume';
      return minimapMarker;
    },

    update(
      elapsed: number,
      dt: number,
      focusPos: THREE.Vector3,
      playerInVehicle: boolean,
      deloreanPos?: { x: number; z: number } | null
    ): void {
      const stepDt = Math.min(dt, 0.05);
      if (attackCooldown > 0) attackCooldown = Math.max(0, attackCooldown - stepDt);
      if (biteAnimTimer > 0) biteAnimTimer = Math.max(0, biteAnimTimer - stepDt);

      if (phase === 'lurking') {
        phaseTimer -= stepDt;
        if (phaseTimer <= 0) {
          pickJungleBreakoutSpot(focusPos);
          phase = 'roaring_intro';
          phaseTimer = ROAR_ANIM_SEC;
          syncTransformAndCollider(true);
          runtimeEvents?.onBreakoutRoar();
        }
        return;
      }

      if (phase === 'roaring_intro') {
        phaseTimer -= stepDt;
        yaw = lerpAngle(yaw, Math.atan2(focusPos.x - x, focusPos.z - z), Math.min(1, stepDt * 5));
        animateRoarPose(elapsed, 1 - Math.max(0, phaseTimer) / ROAR_ANIM_SEC);
        syncTransformAndCollider(true);
        if (phaseTimer <= 0) {
          phase = 'hunting';
          phaseTimer = HUNT_DURATION_SEC;
          ambientRoarTimer = 16.0;
          rig.head.rotation.z = 0;
        }
        return;
      }

      if (phase === 'hunting') {
        phaseTimer -= stepDt;
        if (phaseTimer <= 0) {
          // Pick the closest shoreline point on the watering hole so he doesn't cross through deep water
          const bankAng = Math.atan2(z - WATERHOLE_Z, x - WATERHOLE_X);
          drinkSpotX = WATERHOLE_X + Math.cos(bankAng) * WATERHOLE_RADIUS_X * 1.12;
          drinkSpotZ = WATERHOLE_Z + Math.sin(bankAng) * WATERHOLE_RADIUS_Z * 1.12;
          phase = 'walking_to_water';
          biteAnimTimer = 0;
          runtimeEvents?.onLoseInterest();
          return;
        }

        // Occasional menacing chase roar
        ambientRoarTimer -= stepDt;
        if (ambientRoarTimer <= 0) {
          ambientRoarTimer = 15.0 + ((elapsed * 7.3) % 8.0);
          runtimeEvents?.onRoar(Math.hypot(focusPos.x - x, focusPos.z - z));
        }

        // Keep slight standoff when biting so T-Rex jaws frame right onto the target
        const dxP = focusPos.x - x;
        const dzP = focusPos.z - z;
        const distToFocus = Math.hypot(dxP, dzP);
        const stopDist = playerInVehicle ? 3.8 : 2.9;

        if (distToFocus > stopDist) {
          advanceLocomotion(focusPos.x, focusPos.z, HUNT_SPEED, stepDt, focusPos);
        } else {
          yaw = lerpAngle(yaw, Math.atan2(dxP, dzP), Math.min(1, stepDt * 8));
          rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, stepDt * 8);
          rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, stepDt * 8);
        }

        // Check bite / ram attack against active vehicle, parked DeLorean in path, or on-foot player
        if (attackCooldown <= 0) {
          if (playerInVehicle && distToFocus <= VEHICLE_BITE_RANGE) {
            attackCooldown = ATTACK_COOLDOWN_SEC;
            biteAnimTimer = BITE_ANIM_SEC;
            const inv = distToFocus > 0.01 ? 1 / distToFocus : 1;
            runtimeEvents?.onBiteVehicle(VEHICLE_BITE_DAMAGE, dxP * inv, dzP * inv);
          } else if (!playerInVehicle && distToFocus <= PLAYER_BITE_RANGE) {
            attackCooldown = ATTACK_COOLDOWN_SEC;
            biteAnimTimer = BITE_ANIM_SEC;
            const inv = distToFocus > 0.01 ? 1 / distToFocus : 1;
            runtimeEvents?.onBitePlayer(PLAYER_BITE_DAMAGE, dxP * inv, dzP * inv);
          } else if (!playerInVehicle && deloreanPos) {
            const dxC = deloreanPos.x - x;
            const dzC = deloreanPos.z - z;
            const distCar = Math.hypot(dxC, dzC);
            if (distCar <= VEHICLE_BITE_RANGE * 0.92) {
              attackCooldown = ATTACK_COOLDOWN_SEC;
              biteAnimTimer = BITE_ANIM_SEC;
              const inv = distCar > 0.01 ? 1 / distCar : 1;
              runtimeEvents?.onBiteVehicle(VEHICLE_BITE_DAMAGE, dxC * inv, dzC * inv);
            }
          }
        }

        // Upper-body stalk & lunge-bite animation
        if (biteAnimTimer > 0) {
          const u = 1 - biteAnimTimer / BITE_ANIM_SEC;
          const snap = Math.sin(u * Math.PI);
          rig.upperBody.rotation.x = 0.44 * snap;
          rig.neck.rotation.x = 0.36 * snap;
          rig.jaw.rotation.x = u < 0.45 ? 0.65 : 0.06;
        } else {
          rig.upperBody.rotation.x = THREE.MathUtils.lerp(rig.upperBody.rotation.x, 0.14, stepDt * 6);
          rig.neck.rotation.x = THREE.MathUtils.lerp(rig.neck.rotation.x, 0.24, stepDt * 6);
          rig.jaw.rotation.x = 0.16 + Math.sin(elapsed * 4.5) * 0.08;
        }

        syncTransformAndCollider(true);
        return;
      }

      if (phase === 'walking_to_water') {
        const distBank = advanceLocomotion(
          drinkSpotX,
          drinkSpotZ,
          WALK_TO_WATER_SPEED,
          stepDt,
          focusPos
        );
        rig.upperBody.rotation.x = THREE.MathUtils.lerp(rig.upperBody.rotation.x, 0.08, stepDt * 5);
        rig.neck.rotation.x = THREE.MathUtils.lerp(rig.neck.rotation.x, 0.2, stepDt * 5);
        rig.jaw.rotation.x = THREE.MathUtils.lerp(rig.jaw.rotation.x, 0.05, stepDt * 5);
        syncTransformAndCollider(true);

        if (distBank <= 2.2) {
          phase = 'drinking';
          phaseTimer = DRINK_PAUSE_SEC;
        }
        return;
      }

      if (phase === 'drinking') {
        phaseTimer -= stepDt;
        const toWaterYaw = Math.atan2(WATERHOLE_X - x, WATERHOLE_Z - z);
        yaw = lerpAngle(yaw, toWaterYaw, Math.min(1, stepDt * 4));

        // Stand planted on muddy shore and bend down periodically to lap water
        rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, stepDt * 6);
        rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, stepDt * 6);
        rig.pelvis.position.y = Math.sin(elapsed * 1.2) * 0.03;

        const drinkWave = ((elapsed * 0.11) % 1 + 1) % 1;
        const dip = drinkWave < 0.68 ? Math.min(1, Math.sin((drinkWave / 0.68) * Math.PI) * 1.35) : 0;
        rig.upperBody.rotation.x = THREE.MathUtils.lerp(
          rig.upperBody.rotation.x,
          0.56 * dip,
          Math.min(1, stepDt * 4)
        );
        rig.neck.rotation.x = THREE.MathUtils.lerp(
          rig.neck.rotation.x,
          0.22 + 0.34 * dip,
          Math.min(1, stepDt * 4)
        );
        // Gentle jaw lapping while snout is at the water surface
        rig.jaw.rotation.x = dip > 0.75 ? 0.12 + Math.abs(Math.sin(elapsed * 6.5)) * 0.18 : 0.04;
        rig.tail.rotation.y = Math.sin(elapsed * 0.8) * 0.16;

        syncTransformAndCollider(true);

        if (phaseTimer <= 0) {
          phase = 'roaring_resume';
          phaseTimer = ROAR_ANIM_SEC;
          runtimeEvents?.onResumeHunt();
        }
        return;
      }

      if (phase === 'roaring_resume') {
        phaseTimer -= stepDt;
        yaw = lerpAngle(yaw, Math.atan2(focusPos.x - x, focusPos.z - z), Math.min(1, stepDt * 5));
        animateRoarPose(elapsed, 1 - Math.max(0, phaseTimer) / ROAR_ANIM_SEC);
        syncTransformAndCollider(true);
        if (phaseTimer <= 0) {
          phase = 'hunting';
          phaseTimer = HUNT_DURATION_SEC;
          ambientRoarTimer = 16.0;
          rig.head.rotation.z = 0;
        }
      }
    }
  };
}
