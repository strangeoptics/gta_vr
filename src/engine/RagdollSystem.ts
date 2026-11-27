import * as THREE from 'three';
import type { AABB, RagdollNpc, World } from '../types';

export interface MovingVehicleHitbox {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  halfWidth: number;
  halfLength: number;
  isPlayer: boolean;
}

export interface RagdollCallbacks {
  onPedestrianHit?: (npc: RagdollNpc, impactSpeed: number, byPlayer: boolean) => void;
}

const GRAVITY = -28.5;
const COM_HEIGHT = 0.9; // Pelvis height above rig origin (shoes)
const HEAD_LOCAL_Y = 0.78; // Head offset above COM
const FEET_LOCAL_Y = -0.84; // Feet offset below COM
const BODY_THICKNESS = 0.115;
const MIN_HIT_SPEED = 1.8;
const NPC_RADIUS = 0.36;

// Limb velocity array indices (14 floats per NPC, zero per-frame allocations)
const L_ARM_X = 0;
const L_ARM_Z = 1;
const L_FOREARM_X = 2;
const R_ARM_X = 3;
const R_ARM_Z = 4;
const R_FOREARM_X = 5;
const L_LEG_X = 6;
const L_LEG_Z = 7;
const L_SHIN_X = 8;
const R_LEG_X = 9;
const R_LEG_Z = 10;
const R_SHIN_X = 11;
const TORSO_X = 12;
const HEAD_X = 13;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Physically grounded articulated ragdoll system for all outdoor `World.ragdollNpcs`.
 *
 * Key realism features:
 * - True Center-of-Mass (pelvis) quaternion rotation (no ankle-hinge spinning, no gimbal lock)
 * - 3-point ground contact (pelvis + head + feet) with natural impact torque & zero floor clipping
 * - Speed-scaled bumper/hood-roll impacts (low-speed stumble, mid-speed hood roll, high-speed launch)
 * - Gravity-aware spring-damper limb physics with anatomical joint limits (knees/elbows never hyperextend)
 * - Secondary re-hit pushing when a car drives into a downed ragdoll
 * - Zero per-frame allocations
 */
export class RagdollSystem {
  private readonly callbacks: RagdollCallbacks;
  private readonly colliderScratch: AABB[] = [];

  // Reusable scratch math objects (0 allocations in update loop)
  private readonly npcWorldPos = new THREE.Vector3();
  private readonly comQuat = new THREE.Quaternion();
  private readonly invQuat = new THREE.Quaternion();
  private readonly deltaQuat = new THREE.Quaternion();
  private readonly axisTmp = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();
  private readonly localDown = new THREE.Vector3();
  private readonly comOffsetWorld = new THREE.Vector3();
  private readonly headWorld = new THREE.Vector3();
  private readonly feetWorld = new THREE.Vector3();
  private readonly torqueAxis = new THREE.Vector3();
  private readonly armVec = new THREE.Vector3();
  private readonly impulseVec = new THREE.Vector3();

  constructor(callbacks: RagdollCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public update(
    dt: number,
    world: World,
    vehicles: readonly MovingVehicleHitbox[]
  ): void {
    const npcs = world.ragdollNpcs;
    if (npcs.length === 0) return;

    const stepDt = Math.min(dt, 0.04);

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];

      if (npc.hitCooldown > 0) {
        npc.hitCooldown = Math.max(0, npc.hitCooldown - stepDt);
      }

      if (npc.hitCooldown <= 0) {
        this.checkVehicleHit(npc, vehicles);
      }

      if (npc.ragdollActive) {
        this.stepRagdollPhysics(npc, stepDt, world);
      }
    }
  }

  /**
   * Triggers a physically grounded melee knockback/ragdoll on an NPC from a VR punch,
   * open-hand shove, or baseball bat strike. Returns true if the NPC was struck.
   */
  public applyMeleeImpulse(
    npc: RagdollNpc,
    dirX: number,
    dirZ: number,
    strength: number,
    isShove: boolean
  ): boolean {
    if (npc.hitCooldown > 0) return false;

    const len = Math.hypot(dirX, dirZ);
    const nx = len > 1e-4 ? dirX / len : 0;
    const nz = len > 1e-4 ? dirZ / len : 1;

    if (!npc.ragdollActive) {
      npc.homeX = npc.rig.root.position.x;
      npc.homeY = npc.rig.root.position.y;
      npc.homeZ = npc.rig.root.position.z;
      npc.homeYaw = npc.rig.root.rotation.y;

      npc.comX = npc.homeX;
      npc.comY = npc.homeY + COM_HEIGHT;
      npc.comZ = npc.homeZ;
      this.comQuat.setFromAxisAngle(this.axisTmp.set(0, 1, 0), npc.homeYaw);
      npc.qx = this.comQuat.x;
      npc.qy = this.comQuat.y;
      npc.qz = this.comQuat.z;
      npc.qw = this.comQuat.w;
      npc.limbVel.fill(0);

      const seed = Math.abs(Math.sin(npc.comX * 12.9898 + npc.comZ * 78.233 + strength * 5.7));
      npc.sprawlSeed[0] = (seed * 2 - 1) * 0.45;
      npc.sprawlSeed[1] = (((seed * 7.3) % 1) * 2 - 1) * 0.45;
      npc.sprawlSeed[2] = (((seed * 13.7) % 1) * 2 - 1) * 0.35;
      npc.sprawlSeed[3] = (((seed * 23.1) % 1) * 2 - 1) * 0.35;
    }

    const clamped = clamp(strength, 2.2, 9.5);
    const pushSpeed = isShove ? clamped * 0.72 : clamped * 0.85;
    const upPop = isShove ? 0.55 + clamped * 0.08 : 0.85 + clamped * 0.14;

    npc.velX = nx * pushSpeed;
    npc.velY = Math.max(npc.velY, upPop);
    npc.velZ = nz * pushSpeed;

    const torque = (isShove ? 1.8 : 2.8) + clamped * 0.22;
    npc.angVelX = -nz * torque;
    npc.angVelZ = nx * torque;
    npc.angVelY = (isShove ? 0.8 : 1.9) * (npc.sprawlSeed[0] >= 0 ? 1 : -1);

    const kick = clamp(clamped * 0.65, 1.8, 6.2);
    npc.limbVel[L_ARM_X] -= kick * 0.7;
    npc.limbVel[R_ARM_X] -= kick * 0.65;
    npc.limbVel[L_FOREARM_X] -= kick * 0.55;
    npc.limbVel[R_FOREARM_X] -= kick * 0.55;
    npc.limbVel[TORSO_X] -= kick * 0.45;
    npc.limbVel[HEAD_X] -= kick * (isShove ? 0.45 : 0.9);

    npc.ragdollActive = true;
    npc.ragdollSettled = false;
    npc.ragdollTimer = 0;
    npc.hitCooldown = 0.42;
    npc.onHit?.();
    return true;
  }

  private checkVehicleHit(npc: RagdollNpc, vehicles: readonly MovingVehicleHitbox[]): void {
    if (vehicles.length === 0) return;

    let px: number;
    let py: number;
    let pz: number;
    if (npc.ragdollActive) {
      px = npc.comX;
      py = npc.comY;
      pz = npc.comZ;
    } else {
      npc.rig.root.getWorldPosition(this.npcWorldPos);
      px = this.npcWorldPos.x;
      py = this.npcWorldPos.y + COM_HEIGHT;
      pz = this.npcWorldPos.z;
    }

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const absSpeed = Math.abs(v.speed);
      if (absSpeed < MIN_HIT_SPEED) continue;
      if (Math.abs(py - (v.y + 0.7)) > 1.8) continue;

      const broad = v.halfLength + v.halfWidth + NPC_RADIUS + 0.4;
      if (Math.abs(px - v.x) > broad || Math.abs(pz - v.z) > broad) continue;

      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const rightX = fwdZ;
      const rightZ = -fwdX;

      const dx = px - v.x;
      const dz = pz - v.z;
      const localX = dx * rightX + dz * rightZ;
      const localZ = dx * fwdX + dz * fwdZ;

      if (
        Math.abs(localX) <= v.halfWidth + NPC_RADIUS &&
        Math.abs(localZ) <= v.halfLength + NPC_RADIUS
      ) {
        const wasAlreadyDown = npc.ragdollActive;
        this.applyVehicleImpact(npc, v, fwdX, fwdZ, rightX, rightZ, localX, localZ, absSpeed);
        if (!wasAlreadyDown) {
          this.callbacks.onPedestrianHit?.(npc, absSpeed, v.isPlayer);
        }
        return;
      }
    }
  }

  private applyVehicleImpact(
    npc: RagdollNpc,
    v: MovingVehicleHitbox,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    localX: number,
    localZ: number,
    absSpeed: number
  ): void {
    const dirSign = v.speed >= 0 ? 1 : -1;
    const hitDirX = fwdX * dirSign;
    const hitDirZ = fwdZ * dirSign;

    // Lateral glancing factor: center hits roll over hood, corner hits deflect sideways
    const normSide = clamp(localX / Math.max(0.4, v.halfWidth), -1, 1);
    const sideSign = normSide >= 0 ? 1 : -1;
    const edgeFactor = Math.abs(normSide);

    if (!npc.ragdollActive) {
      // Save upright home transform for recovery
      npc.homeX = npc.rig.root.position.x;
      npc.homeY = npc.rig.root.position.y;
      npc.homeZ = npc.rig.root.position.z;
      npc.homeYaw = npc.rig.root.rotation.y;

      // Initialize Center-of-Mass at pelvis height with current facing orientation
      npc.comX = npc.homeX;
      npc.comY = npc.homeY + COM_HEIGHT;
      npc.comZ = npc.homeZ;
      this.comQuat.setFromAxisAngle(this.axisTmp.set(0, 1, 0), npc.homeYaw);
      npc.qx = this.comQuat.x;
      npc.qy = this.comQuat.y;
      npc.qz = this.comQuat.z;
      npc.qw = this.comQuat.w;
      npc.limbVel.fill(0);

      // Deterministic-looking unique sprawl variation per hit
      const seed = Math.abs(Math.sin(npc.comX * 12.9898 + npc.comZ * 78.233 + absSpeed * 3.1));
      npc.sprawlSeed[0] = (seed * 2 - 1) * 0.45;
      npc.sprawlSeed[1] = (((seed * 7.3) % 1) * 2 - 1) * 0.45;
      npc.sprawlSeed[2] = (((seed * 13.7) % 1) * 2 - 1) * 0.35;
      npc.sprawlSeed[3] = (((seed * 23.1) % 1) * 2 - 1) * 0.35;
    } else {
      // Push downed ragdoll slightly clear of the car bumper
      npc.comY = Math.max(npc.comY, v.y + 0.35);
    }

    // Heavy human body (~80 kg) impact physics:
    // - Low speed (1.8..6 m/s): heavy knockback / fold over bumper, drops straight to pavement
    // - Medium speed (6..15 m/s): bumper sweeps legs, heavy hood-roll, slams onto asphalt
    // - High speed (>15 m/s): strong forward momentum, low-arc heavy tumble (no floaty moon-jump)
    const speedT = clamp((absSpeed - MIN_HIT_SPEED) / 20.0, 0, 1);
    const forwardLaunch = Math.min(16.5, absSpeed * (0.72 + speedT * 0.24) + 1.1);
    const sideLaunch = sideSign * (0.65 + edgeFactor * (1.8 + absSpeed * 0.24));
    const upwardPop =
      absSpeed < 6.0
        ? 0.35 + (absSpeed - MIN_HIT_SPEED) * 0.16
        : Math.min(4.4, 1.05 + (absSpeed - 6.0) * 0.2 * (1 - edgeFactor * 0.35));

    npc.velX = hitDirX * forwardLaunch + rightX * sideLaunch;
    npc.velY = Math.max(npc.velY, upwardPop);
    npc.velZ = hitDirZ * forwardLaunch + rightZ * sideLaunch;

    // Controlled, heavy bumper torque (~0.5 to 1.5 tumbles, never helicopter spinning)
    const pitchTorque = (2.1 + Math.min(4.6, absSpeed * 0.26)) * (localZ * dirSign >= 0 ? 1 : 0.7);
    npc.angVelX = -hitDirZ * pitchTorque;
    npc.angVelZ = hitDirX * pitchTorque;
    npc.angVelY = sideSign * (0.8 + edgeFactor * (2.2 + absSpeed * 0.14));

    // Heavy inertia whip on limbs (limp, weighted response)
    const kick = clamp(absSpeed * 0.52, 1.8, 7.5);
    npc.limbVel[L_ARM_X] -= kick * (0.65 + edgeFactor * 0.35);
    npc.limbVel[R_ARM_X] -= kick * (0.75 - edgeFactor * 0.2);
    npc.limbVel[L_ARM_Z] += kick * 0.45;
    npc.limbVel[R_ARM_Z] -= kick * 0.45;
    npc.limbVel[L_FOREARM_X] -= kick * 0.7;
    npc.limbVel[R_FOREARM_X] -= kick * 0.65;
    npc.limbVel[L_LEG_X] += kick * 0.55;
    npc.limbVel[R_LEG_X] += kick * 0.35;
    npc.limbVel[L_SHIN_X] += kick * 0.8;
    npc.limbVel[R_SHIN_X] += kick * 0.65;
    npc.limbVel[TORSO_X] -= kick * 0.38;
    npc.limbVel[HEAD_X] -= kick * 0.7;

    npc.ragdollActive = true;
    npc.ragdollSettled = false;
    npc.ragdollTimer = 0;
    npc.hitCooldown = 0.35;
    npc.onHit?.();
  }

  private stepRagdollPhysics(npc: RagdollNpc, dt: number, world: World): void {
    npc.ragdollTimer += dt;

    this.comQuat.set(npc.qx, npc.qy, npc.qz, npc.qw);

    if (!npc.ragdollSettled) {
      // 1. Integrate linear velocity (gravity + subtle air resistance)
      npc.velY += GRAVITY * dt;
      const airDrag = Math.max(0, 1 - dt * 0.35);
      npc.velX *= airDrag;
      npc.velZ *= airDrag;

      npc.comX += npc.velX * dt;
      npc.comY += npc.velY * dt;
      npc.comZ += npc.velZ * dt;

      // Clamp to playable world bounds
      npc.comX = clamp(npc.comX, world.bounds.minX + 0.6, world.bounds.maxX - 0.6);
      npc.comZ = clamp(npc.comZ, world.bounds.minZ + 0.6, world.bounds.maxZ - 0.6);

      // 2. Integrate COM orientation quaternion via world-space angular velocity
      const angSpeed = Math.hypot(npc.angVelX, npc.angVelY, npc.angVelZ);
      if (angSpeed > 1e-4) {
        this.axisTmp.set(npc.angVelX / angSpeed, npc.angVelY / angSpeed, npc.angVelZ / angSpeed);
        this.deltaQuat.setFromAxisAngle(this.axisTmp, angSpeed * dt);
        this.comQuat.premultiply(this.deltaQuat).normalize();
      }

      // 3. Static building/wall bounce
      this.resolveWallContacts(npc, world);

      // 4. Three-point ground contact (Pelvis, Head, Feet) — prevents clipping & generates real flop torque!
      const groundContact = this.resolveThreePointGroundContacts(npc, dt, world);

      // 5. Settle check once kinetic & rotational energy dissipate on the ground
      const linSpeed = Math.hypot(npc.velX, npc.velY, npc.velZ);
      const rotSpeed = Math.hypot(npc.angVelX, npc.angVelY, npc.angVelZ);
      this.upVec.set(0, 1, 0).applyQuaternion(this.comQuat);
      const isFlat = Math.abs(this.upVec.y) < 0.28;

      if (groundContact && isFlat && linSpeed < 0.14 && rotSpeed < 0.25 && npc.ragdollTimer > 0.65) {
        npc.velX = 0;
        npc.velY = 0;
        npc.velZ = 0;
        npc.angVelX = 0;
        npc.angVelY = 0;
        npc.angVelZ = 0;
        npc.ragdollSettled = true;
      }

      // Write back quaternion
      npc.qx = this.comQuat.x;
      npc.qy = this.comQuat.y;
      npc.qz = this.comQuat.z;
      npc.qw = this.comQuat.w;

      // Apply COM transform to rig.root (root is at shoes, 0.90m below COM in local -Y)
      this.comOffsetWorld.set(0, COM_HEIGHT, 0).applyQuaternion(this.comQuat);
      npc.rig.root.position.set(
        npc.comX - this.comOffsetWorld.x,
        npc.comY - this.comOffsetWorld.y,
        npc.comZ - this.comOffsetWorld.z
      );
      npc.rig.root.quaternion.copy(this.comQuat);

      // 6. Step spring-damper articulated limbs (gravity-pulled toward ground & damped)
      this.stepSpringDamperLimbs(npc, dt, !groundContact);
    } else if (npc.ragdollTimer < 4.5) {
      // Finish settling limbs heavily into rest pose, then freeze at 0 CPU cost
      this.stepSpringDamperLimbs(npc, dt, false);
    }
  }

  private resolveWallContacts(npc: RagdollNpc, world: World): void {
    const localWalls = world.queryColliders(
      npc.comX - 0.75,
      npc.comX + 0.75,
      npc.comZ - 0.75,
      npc.comZ + 0.75,
      this.colliderScratch
    );
    const r = 0.36;
    for (let i = 0; i < localWalls.length; i++) {
      const b = localWalls[i];
      if (b.maxY <= npc.comY - 0.2 || b.minY >= npc.comY + 0.45) continue;
      if (
        npc.comX + r > b.minX &&
        npc.comX - r < b.maxX &&
        npc.comZ + r > b.minZ &&
        npc.comZ - r < b.maxZ
      ) {
        const penL = npc.comX + r - b.minX;
        const penR = b.maxX - (npc.comX - r);
        const penB = npc.comZ + r - b.minZ;
        const penF = b.maxZ - (npc.comZ - r);
        const minP = Math.min(penL, penR, penB, penF);
        if (minP === penL) {
          npc.comX = b.minX - r;
          npc.velX = -Math.abs(npc.velX) * 0.35;
        } else if (minP === penR) {
          npc.comX = b.maxX + r;
          npc.velX = Math.abs(npc.velX) * 0.35;
        } else if (minP === penB) {
          npc.comZ = b.minZ - r;
          npc.velZ = -Math.abs(npc.velZ) * 0.35;
        } else {
          npc.comZ = b.maxZ + r;
          npc.velZ = Math.abs(npc.velZ) * 0.35;
        }
        npc.angVelX *= 0.6;
        npc.angVelY *= 0.6;
        npc.angVelZ *= 0.6;
        this.kickLimbsOnImpact(npc, 3.2);
      }
    }
  }

  private resolveThreePointGroundContacts(npc: RagdollNpc, dt: number, world: World): boolean {
    let anyContact = false;
    let deepestPen = 0;
    let contactArmX = 0;
    let contactArmZ = 0;
    let contactCount = 0;

    // Compute world positions of Pelvis (COM), Head, and Feet
    this.headWorld.set(0, HEAD_LOCAL_Y, 0).applyQuaternion(this.comQuat);
    this.feetWorld.set(0, FEET_LOCAL_Y, 0).applyQuaternion(this.comQuat);

    // 1) Pelvis contact
    const pelvisFloor = world.getGroundHeight(npc.comX, npc.comZ) + BODY_THICKNESS + 0.02;
    const pelvisPen = pelvisFloor - npc.comY;
    if (pelvisPen > 0) {
      anyContact = true;
      deepestPen = Math.max(deepestPen, pelvisPen);
      contactCount++;
    }

    // 2) Head contact
    const hx = npc.comX + this.headWorld.x;
    const hy = npc.comY + this.headWorld.y;
    const hz = npc.comZ + this.headWorld.z;
    const headFloor = world.getGroundHeight(hx, hz) + BODY_THICKNESS;
    const headPen = headFloor - hy;
    if (headPen > 0) {
      anyContact = true;
      deepestPen = Math.max(deepestPen, headPen);
      contactArmX += this.headWorld.x;
      contactArmZ += this.headWorld.z;
      contactCount++;
    }

    // 3) Feet contact
    const fx = npc.comX + this.feetWorld.x;
    const fy = npc.comY + this.feetWorld.y;
    const fz = npc.comZ + this.feetWorld.z;
    const feetFloor = world.getGroundHeight(fx, fz) + BODY_THICKNESS * 0.85;
    const feetPen = feetFloor - fy;
    if (feetPen > 0) {
      anyContact = true;
      deepestPen = Math.max(deepestPen, feetPen);
      contactArmX += this.feetWorld.x;
      contactArmZ += this.feetWorld.z;
      contactCount++;
    }

    if (!anyContact) return false;

    // Lift COM out of ground penetration
    npc.comY += deepestPen;

    // Ground impact: heavy dead-weight thud (minimal rubbery bounce, strong asphalt friction)
    const impactDownSpeed = -npc.velY;
    if (impactDownSpeed > 2.6) {
      npc.velY = impactDownSpeed * 0.06;
      npc.velX *= 0.52;
      npc.velZ *= 0.52;
      npc.angVelX *= 0.45;
      npc.angVelY *= 0.45;
      npc.angVelZ *= 0.45;
      this.kickLimbsOnImpact(npc, Math.min(6.5, impactDownSpeed * 0.55));
    } else {
      if (npc.velY < 0) npc.velY = 0;
      const slideFriction = Math.max(0, 1 - dt * 9.5);
      npc.velX *= slideFriction;
      npc.velZ *= slideFriction;
    }

    // Torque from off-center ground contact (e.g. feet or head hitting first flips body flat!)
    if (contactCount > 0 && (Math.abs(contactArmX) > 0.05 || Math.abs(contactArmZ) > 0.05)) {
      this.armVec.set(contactArmX / contactCount, 0, contactArmZ / contactCount);
      this.impulseVec.set(0, Math.min(8.5, 2.6 + deepestPen * 16.0), 0);
      this.torqueAxis.crossVectors(this.armVec, this.impulseVec);
      npc.angVelX += this.torqueAxis.x * dt * 3.0;
      npc.angVelZ += this.torqueAxis.z * dt * 3.0;
    }

    // Gravity-settling torque when resting on ground so body collapses flat under its own weight
    this.upVec.set(0, 1, 0).applyQuaternion(this.comQuat);
    if (Math.abs(this.upVec.y) > 0.06) {
      const tipX = -this.upVec.z * this.upVec.y;
      const tipZ = this.upVec.x * this.upVec.y;
      const tipMag = Math.hypot(tipX, tipZ);
      if (tipMag > 0.02) {
        npc.angVelX += (tipX / tipMag) * Math.abs(this.upVec.y) * dt * 18.0;
        npc.angVelZ += (tipZ / tipMag) * Math.abs(this.upVec.y) * dt * 18.0;
      } else {
        npc.angVelX += dt * 12.0;
      }
    }

    // Heavy rotational damping on ground so the body stops tumbling solidly
    const rotDamp = Math.max(0, 1 - dt * 7.5);
    npc.angVelX *= rotDamp;
    npc.angVelY *= rotDamp;
    npc.angVelZ *= rotDamp;

    return true;
  }

  private kickLimbsOnImpact(npc: RagdollNpc, strength: number): void {
    const lv = npc.limbVel;
    const s0 = npc.sprawlSeed[0];
    const s1 = npc.sprawlSeed[1];
    lv[L_ARM_X] += (s0 > 0 ? 1 : -1) * strength * 0.9;
    lv[R_ARM_X] += (s1 > 0 ? -1 : 1) * strength * 0.85;
    lv[L_FOREARM_X] -= strength * 0.75;
    lv[R_FOREARM_X] -= strength * 0.7;
    lv[L_LEG_X] += (s1 > 0 ? 0.6 : -0.5) * strength;
    lv[R_LEG_X] += (s0 > 0 ? -0.5 : 0.6) * strength;
    lv[L_SHIN_X] += strength * 0.85;
    lv[R_SHIN_X] += strength * 0.75;
    lv[HEAD_X] += (s0 > 0 ? 0.8 : -0.8) * strength;
  }

  /**
   * Spring-damper articulated limb simulation with gravity awareness and anatomical limits.
   * Limbs react to impacts/spin in mid-air and naturally drape onto the ground when lying down.
   */
  private stepSpringDamperLimbs(npc: RagdollNpc, dt: number, airborne: boolean): void {
    const {
      torso,
      head,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
    } = npc.rig;
    const lv = npc.limbVel;
    const s0 = npc.sprawlSeed[0];
    const s1 = npc.sprawlSeed[1];
    const s2 = npc.sprawlSeed[2];
    const s3 = npc.sprawlSeed[3];

    // Transform world-down (0, -1, 0) into body local space so limbs drape toward the ground!
    this.invQuat.copy(this.comQuat).invert();
    this.localDown.set(0, -1, 0).applyQuaternion(this.invQuat);
    const faceDown = this.localDown.z > 0;

    // Limp, weighted limb response (low stiffness = dead weight, high damping = heavy rest)
    const stiffness = airborne ? 3.8 : 13.5;
    const damping = airborne ? 2.8 : 7.6;

    // Ground-conforming limb targets: arms & legs drape flat onto the asphalt instead of sticking up
    const tgtLArmX = airborne ? -1.1 + s0 : (faceDown ? 0.08 : 0.14) + s0 * 0.35;
    const tgtLArmZ = airborne ? 0.8 + s2 : 1.18 + s2 * 0.45;
    const tgtLForeX = airborne ? -0.75 : (faceDown ? -0.25 : -0.35) - Math.abs(s0) * 0.4;

    const tgtRArmX = airborne ? -0.95 + s1 : (faceDown ? -0.05 : 0.12) + s1 * 0.35;
    const tgtRArmZ = airborne ? -0.8 + s3 : -1.15 + s3 * 0.45;
    const tgtRForeX = airborne ? -0.65 : (faceDown ? -0.3 : -0.42) - Math.abs(s1) * 0.4;

    const tgtLLegX = airborne ? 0.25 + s1 * 0.5 : (faceDown ? 0.04 : -0.1) + s1 * 0.18;
    const tgtLLegZ = 0.22 + Math.abs(s2) * 0.2;
    const tgtLShinX = airborne ? 0.72 : (faceDown ? 0.18 : 0.32) + Math.abs(s0) * 0.35;

    const tgtRLegX = airborne ? -0.2 + s0 * 0.5 : (faceDown ? 0.02 : -0.06) + s0 * 0.18;
    const tgtRLegZ = -0.2 - Math.abs(s3) * 0.2;
    const tgtRShinX = airborne ? 0.58 : (faceDown ? 0.12 : 0.22) + Math.abs(s1) * 0.3;

    const tgtTorsoX = airborne ? -0.14 : 0.02;
    const tgtHeadX = airborne ? -0.2 : faceDown ? -0.12 : 0.12;

    const stepJoint = (
      current: number,
      target: number,
      velIdx: number,
      minLim: number,
      maxLim: number
    ): number => {
      let v = lv[velIdx];
      const accel = (target - current) * stiffness - v * damping;
      v += accel * dt;
      let next = current + v * dt;
      if (next < minLim) {
        next = minLim;
        v = Math.abs(v) * 0.25;
      } else if (next > maxLim) {
        next = maxLim;
        v = -Math.abs(v) * 0.25;
      }
      lv[velIdx] = v;
      return next;
    };

    leftArm.rotation.x = stepJoint(leftArm.rotation.x, tgtLArmX, L_ARM_X, -2.7, 1.1);
    leftArm.rotation.z = stepJoint(leftArm.rotation.z, tgtLArmZ, L_ARM_Z, -0.2, 1.85);
    leftForearm.rotation.x = stepJoint(leftForearm.rotation.x, tgtLForeX, L_FOREARM_X, -2.15, -0.05);

    rightArm.rotation.x = stepJoint(rightArm.rotation.x, tgtRArmX, R_ARM_X, -2.7, 1.1);
    rightArm.rotation.z = stepJoint(rightArm.rotation.z, tgtRArmZ, R_ARM_Z, -1.85, 0.2);
    rightForearm.rotation.x = stepJoint(rightForearm.rotation.x, tgtRForeX, R_FOREARM_X, -2.15, -0.05);

    leftLeg.rotation.x = stepJoint(leftLeg.rotation.x, tgtLLegX, L_LEG_X, -1.35, 0.95);
    leftLeg.rotation.z = stepJoint(leftLeg.rotation.z, tgtLLegZ, L_LEG_Z, -0.1, 0.65);
    leftShin.rotation.x = stepJoint(leftShin.rotation.x, tgtLShinX, L_SHIN_X, 0.04, 2.05);

    rightLeg.rotation.x = stepJoint(rightLeg.rotation.x, tgtRLegX, R_LEG_X, -1.35, 0.95);
    rightLeg.rotation.z = stepJoint(rightLeg.rotation.z, tgtRLegZ, R_LEG_Z, -0.65, 0.1);
    rightShin.rotation.x = stepJoint(rightShin.rotation.x, tgtRShinX, R_SHIN_X, 0.04, 2.05);

    torso.rotation.x = stepJoint(torso.rotation.x, tgtTorsoX, TORSO_X, -0.55, 0.65);
    head.rotation.x = stepJoint(head.rotation.x, tgtHeadX, HEAD_X, -0.6, 0.55);
    head.rotation.y = THREE.MathUtils.lerp(
      head.rotation.y,
      (s0 >= 0 ? 0.55 : -0.55) + s2 * 0.35,
      Math.min(1, dt * 6)
    );
  }
}

/** Factory helper to create a clean RagdollNpc entry with pre-allocated typed arrays. */
export function createRagdollNpc(rig: RagdollNpc['rig'], onHit?: () => void): RagdollNpc {
  return {
    rig,
    ragdollActive: false,
    ragdollTimer: 0,
    ragdollSettled: false,
    comX: rig.root.position.x,
    comY: rig.root.position.y + COM_HEIGHT,
    comZ: rig.root.position.z,
    velX: 0,
    velY: 0,
    velZ: 0,
    angVelX: 0,
    angVelY: 0,
    angVelZ: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    hitCooldown: 0,
    limbVel: new Float32Array(14),
    sprawlSeed: new Float32Array(4),
    homeX: rig.root.position.x,
    homeY: rig.root.position.y,
    homeZ: rig.root.position.z,
    homeYaw: rig.root.rotation.y,
    onHit,
  };
}
