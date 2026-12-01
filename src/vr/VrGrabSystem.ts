import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import type { AABB, GrabbableProp, World } from '../types';
import type { MovingVehicleHitbox } from '../engine/RagdollSystem';

interface HandGrabSlot {
  readonly hand: 'left' | 'right';
  heldProp: GrabbableProp | null;
  prevWorldPos: THREE.Vector3;
  worldVelocity: THREE.Vector3;
  prevGripPressed: boolean;
  localOffsetPos: THREE.Vector3;
  localOffsetQuat: THREE.Quaternion;
  hasPrevPos: boolean;
}

interface ThrownPropMeta {
  hand: 'left' | 'right' | 'desktop';
  thrownAt: number;
  lastImpactAt: number;
}

export interface VrGrabCallbacks {
  onGrab?: (prop: GrabbableProp, mode: 'vr' | 'desktop', hand?: 'left' | 'right') => void;
  onRelease?: (
    prop: GrabbableProp,
    mode: 'vr' | 'desktop',
    thrown: boolean,
    hand?: 'left' | 'right',
    throwSpeed?: number
  ) => void;
  onImpact?: (
    prop: GrabbableProp,
    impactSpeed: number,
    surface: 'ground' | 'wall',
    hand: 'left' | 'right' | 'desktop' | null
  ) => void;
}

const GRAVITY = -9.81;
const GRAB_REACH_PAD = 0.22;
const THROW_VELOCITY_BOOST = 1.18;
const DESKTOP_GRAB_RANGE = 2.45;
const DESKTOP_CLOSE_RANGE = 1.35;

/**
 * Physical grabbing, holding & throwing system for `World.grabbables`.
 * Supports both two-handed WebXR VR controllers and unarmed desktop mode (1st & 3rd person).
 * Zero hot-loop allocations (all scratch vectors/quaternions are pre-allocated).
 */
export class VrGrabSystem {
  private readonly leftSlot: HandGrabSlot = this.createSlot('left');
  private readonly rightSlot: HandGrabSlot = this.createSlot('right');
  private desktopHeldProp: GrabbableProp | null = null;
  private desktopTargetProp: GrabbableProp | null = null;
  private readonly callbacks: VrGrabCallbacks;
  private readonly thrownMeta = new WeakMap<GrabbableProp, ThrownPropMeta>();
  private currentElapsed = 0;

  // Pulsing cyan hover ring shown around the nearest reachable grabbable prop
  private readonly hoverRing: THREE.Mesh;

  // Scratch math objects (0 per-frame allocations)
  private readonly handPosTmp = new THREE.Vector3();
  private readonly handQuatTmp = new THREE.Quaternion();
  private readonly invHandQuatTmp = new THREE.Quaternion();
  private readonly propPosTmp = new THREE.Vector3();
  private readonly propQuatTmp = new THREE.Quaternion();
  private readonly propCenterTmp = new THREE.Vector3();
  private readonly deltaPosTmp = new THREE.Vector3();
  private readonly worldOffsetTmp = new THREE.Vector3();
  private readonly eulerTmp = new THREE.Euler();
  private readonly camPosTmp = new THREE.Vector3();
  private readonly camDirTmp = new THREE.Vector3();
  private readonly camUpTmp = new THREE.Vector3();
  private readonly playerChestTmp = new THREE.Vector3();
  private readonly toPropTmp = new THREE.Vector3();
  private readonly targetHoldPosTmp = new THREE.Vector3();
  private readonly wallScratch: AABB[] = [];

  constructor(scene: THREE.Scene, callbacks: VrGrabCallbacks = {}) {
    this.callbacks = callbacks;

    const ringGeo = new THREE.TorusGeometry(0.24, 0.012, 8, 24);
    ringGeo.rotateX(Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2cf6ff,
      transparent: true,
      opacity: 0.85,
    });
    this.hoverRing = new THREE.Mesh(ringGeo, ringMat);
    this.hoverRing.visible = false;
    scene.add(this.hoverRing);
  }

  public isHoldingAny(): boolean {
    return (
      this.leftSlot.heldProp !== null ||
      this.rightSlot.heldProp !== null ||
      this.desktopHeldProp !== null
    );
  }

  public isLeftHandHolding(): boolean {
    return this.leftSlot.heldProp !== null;
  }

  public isRightHandHolding(): boolean {
    return this.rightSlot.heldProp !== null;
  }

  public getLeftHeldProp(): GrabbableProp | null {
    return this.leftSlot.heldProp;
  }

  public getRightHeldProp(): GrabbableProp | null {
    return this.rightSlot.heldProp;
  }

  public forceReleaseProp(prop: GrabbableProp): void {
    if (this.leftSlot.heldProp === prop) {
      this.releaseSlot(this.leftSlot, false);
    } else if (this.rightSlot.heldProp === prop) {
      this.releaseSlot(this.rightSlot, false);
    } else if (this.desktopHeldProp === prop) {
      this.releaseDesktop(false);
    }
  }

  public isDesktopHolding(): boolean {
    return this.desktopHeldProp !== null;
  }

  public getDesktopHeldProp(): GrabbableProp | null {
    return this.desktopHeldProp;
  }

  public getDesktopTarget(): GrabbableProp | null {
    return this.desktopTargetProp;
  }

  public releaseAll(): void {
    this.releaseSlot(this.leftSlot, false);
    this.releaseSlot(this.rightSlot, false);
    this.releaseDesktop(false);
    this.desktopTargetProp = null;
    this.hoverRing.visible = false;
  }

  /** Grabs the currently highlighted desktop target prop (when unarmed). */
  public grabDesktopTarget(): boolean {
    if (this.desktopHeldProp || !this.desktopTargetProp || this.desktopTargetProp.held) {
      return false;
    }
    const prop = this.desktopTargetProp;
    prop.held = true;
    prop.sleeping = false;
    prop.velocity.set(0, 0, 0);
    prop.angularVelocity.set(0, 0, 0);
    this.desktopHeldProp = prop;
    this.desktopTargetProp = null;
    this.hoverRing.visible = false;
    this.callbacks.onGrab?.(prop, 'desktop');
    return true;
  }

  /** Throws the currently held desktop prop along the camera's look direction. */
  public throwDesktop(camera: THREE.Camera, playerVx: number, playerVz: number): boolean {
    const prop = this.desktopHeldProp;
    if (!prop) return false;

    camera.getWorldDirection(this.camDirTmp);
    this.camDirTmp.y += 0.18;
    this.camDirTmp.normalize();

    const baseSpeed =
      prop.grabRadius > 0.5 ? 8.8 : (prop.bounciness ?? 0.34) >= 0.6 ? 13.5 : 11.4;
    prop.velocity.copy(this.camDirTmp).multiplyScalar(baseSpeed);
    prop.velocity.x += playerVx * 0.4;
    prop.velocity.z += playerVz * 0.4;

    const speed = prop.velocity.length();
    prop.angularVelocity.set(speed * 0.42, speed * 0.24, -speed * 0.34);

    prop.held = false;
    prop.sleeping = false;
    this.desktopHeldProp = null;
    this.recordThrownProp(prop, 'desktop');
    this.callbacks.onRelease?.(prop, 'desktop', true, undefined, speed);
    return true;
  }

  /** Gently drops the currently held desktop prop onto the ground. */
  public releaseDesktop(thrown = false): boolean {
    const prop = this.desktopHeldProp;
    if (!prop) return false;

    prop.held = false;
    prop.sleeping = false;
    if (!thrown) {
      prop.velocity.set(0, 0, 0);
      prop.angularVelocity.set(0, 0, 0);
    }
    this.desktopHeldProp = null;
    this.callbacks.onRelease?.(prop, 'desktop', thrown);
    return true;
  }

  /**
   * Desktop unarmed grab, carry, hover-highlight & physics update (1st & 3rd person).
   */
  public updateDesktop(
    dt: number,
    elapsed: number,
    world: World,
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    avatarYaw: number,
    cameraMode: 'first' | 'third',
    allowGrab: boolean
  ): void {
    this.currentElapsed = elapsed;
    const grabbables = world.grabbables;
    if (grabbables.length === 0) {
      this.desktopTargetProp = null;
      this.hoverRing.visible = false;
      return;
    }

    if (this.desktopHeldProp) {
      if (!allowGrab) {
        this.releaseDesktop(false);
      } else {
        this.updateDesktopHeldTransform(
          dt,
          world,
          camera,
          playerPos,
          avatarYaw,
          cameraMode,
          this.desktopHeldProp
        );
      }
      this.desktopTargetProp = null;
      this.hoverRing.visible = false;
    } else if (allowGrab) {
      this.desktopTargetProp = this.findDesktopTarget(grabbables, camera, playerPos);
      this.updateHoverRing(this.desktopTargetProp, elapsed);
    } else {
      this.desktopTargetProp = null;
      this.hoverRing.visible = false;
    }

    this.simulatePhysics(dt, world);
  }

  public update(
    dt: number,
    elapsed: number,
    world: World,
    leftGripSpace: THREE.Object3D,
    rightGripSpace: THREE.Object3D,
    leftGripDown: boolean,
    rightGripDown: boolean,
    allowGrab: boolean,
    allowLeftGrab = true,
    allowRightGrab = true
  ): void {
    this.currentElapsed = elapsed;
    const grabbables = world.grabbables;
    if (grabbables.length === 0) {
      this.hoverRing.visible = false;
      return;
    }

    // Update both hands (grab, carry, throw)
    const hoverL = this.updateHand(
      dt,
      this.leftSlot,
      leftGripSpace,
      leftGripDown,
      grabbables,
      allowGrab && allowLeftGrab
    );
    const hoverR = this.updateHand(
      dt,
      this.rightSlot,
      rightGripSpace,
      rightGripDown,
      grabbables,
      allowGrab && allowRightGrab
    );

    // Highlight nearest grabbable prop when a free hand is within reach
    const hoverProp = allowGrab ? (hoverR ?? hoverL) : null;
    this.updateHoverRing(hoverProp, elapsed);

    this.simulatePhysics(dt, world);
  }

  private updateHoverRing(hoverProp: GrabbableProp | null, elapsed: number): void {
    if (hoverProp) {
      hoverProp.mesh.getWorldPosition(this.propPosTmp);
      this.hoverRing.position.set(
        this.propPosTmp.x,
        this.propPosTmp.y + 0.05,
        this.propPosTmp.z
      );
      const pulse = 1 + Math.sin(elapsed * 6.5) * 0.08;
      this.hoverRing.scale.setScalar(pulse);
      this.hoverRing.visible = true;
    } else {
      this.hoverRing.visible = false;
    }
  }

  private findDesktopTarget(
    grabbables: readonly GrabbableProp[],
    camera: THREE.Camera,
    playerPos: THREE.Vector3
  ): GrabbableProp | null {
    camera.getWorldPosition(this.camPosTmp);
    camera.getWorldDirection(this.camDirTmp);
    this.playerChestTmp.set(playerPos.x, playerPos.y + 1.0, playerPos.z);

    let best: GrabbableProp | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < grabbables.length; i++) {
      const p = grabbables[i];
      if (p.held || !p.mesh.visible) continue;

      p.mesh.getWorldPosition(this.propPosTmp);
      this.propCenterTmp.set(
        this.propPosTmp.x,
        this.propPosTmp.y + p.centerOffsetY,
        this.propPosTmp.z
      );

      const playerDist = this.playerChestTmp.distanceTo(this.propCenterTmp);
      const maxReach = DESKTOP_GRAB_RANGE + p.grabRadius;
      if (playerDist > maxReach) continue;

      this.toPropTmp.subVectors(this.propCenterTmp, this.camPosTmp);
      const camDist = this.toPropTmp.length();
      if (camDist < 1e-4) continue;
      const aimDot = this.toPropTmp.dot(this.camDirTmp) / camDist;

      // Require looking roughly toward the prop (generous tolerance in tight 3rd-person interiors)
      const minDot = playerDist <= DESKTOP_CLOSE_RANGE + p.grabRadius ? 0.25 : 0.74;
      if (aimDot < minDot) continue;

      const score = (1 - aimDot) * 4.5 + playerDist * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }

    return best;
  }

  private updateDesktopHeldTransform(
    dt: number,
    world: World,
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    avatarYaw: number,
    cameraMode: 'first' | 'third',
    prop: GrabbableProp
  ): void {
    let targetYaw: number;
    if (cameraMode === 'first') {
      camera.getWorldPosition(this.camPosTmp);
      camera.getWorldDirection(this.camDirTmp);
      this.camUpTmp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

      const holdDist = 1.05 + prop.grabRadius * 0.65;
      this.targetHoldPosTmp
        .copy(this.camPosTmp)
        .addScaledVector(this.camDirTmp, holdDist)
        .addScaledVector(this.camUpTmp, -0.24 - prop.centerOffsetY * 0.55);
      targetYaw = Math.atan2(this.camDirTmp.x, this.camDirTmp.z);
    } else {
      const fwdX = Math.sin(avatarYaw);
      const fwdZ = Math.cos(avatarYaw);
      const holdDist = 0.58 + prop.grabRadius * 0.45;
      this.targetHoldPosTmp.set(
        playerPos.x + fwdX * holdDist,
        playerPos.y + 1.08 - prop.centerOffsetY * 0.65,
        playerPos.z + fwdZ * holdDist
      );
      targetYaw = avatarYaw;
    }

    let minHoldY = world.getGroundHeight(this.targetHoldPosTmp.x, this.targetHoldPosTmp.z) + 0.04;
    const holdWalls = world.queryColliders(
      this.targetHoldPosTmp.x - 0.14,
      this.targetHoldPosTmp.x + 0.14,
      this.targetHoldPosTmp.z - 0.14,
      this.targetHoldPosTmp.z + 0.14,
      this.wallScratch
    );
    for (let w = 0; w < holdWalls.length; w++) {
      const b = holdWalls[w];
      // Prevent holding a prop down inside a counter, table, or elevated floor slab
      if (
        b.maxY <= playerPos.y + 1.45 &&
        this.targetHoldPosTmp.x + 0.08 > b.minX &&
        this.targetHoldPosTmp.x - 0.08 < b.maxX &&
        this.targetHoldPosTmp.z + 0.08 > b.minZ &&
        this.targetHoldPosTmp.z - 0.08 < b.maxZ
      ) {
        const surfY = b.maxY + 0.02;
        if (surfY > minHoldY) {
          minHoldY = surfY;
        }
      }
    }
    if (this.targetHoldPosTmp.y < minHoldY) {
      this.targetHoldPosTmp.y = minHoldY;
    }

    const follow = Math.min(1, dt * 16);
    prop.mesh.position.lerp(this.targetHoldPosTmp, follow);
    prop.mesh.rotation.x = THREE.MathUtils.lerp(prop.mesh.rotation.x, 0, follow);
    prop.mesh.rotation.z = THREE.MathUtils.lerp(prop.mesh.rotation.z, 0, follow);

    prop.mesh.rotation.y += wrapAngle(targetYaw - prop.mesh.rotation.y) * follow;
  }

  /**
   * Pushes and flings dynamic `world.grabbables` props when struck by moving vehicles.
   * Returns the number of props struck this frame (zero per-frame allocations).
   */
  public applyVehicleImpacts(world: World, vehicles: readonly MovingVehicleHitbox[]): number {
    const grabbables = world.grabbables;
    if (grabbables.length === 0 || vehicles.length === 0) return 0;

    let hitCount = 0;

    for (let i = 0; i < grabbables.length; i++) {
      const p = grabbables[i];
      if (p.held || !p.mesh.visible) continue;

      p.mesh.getWorldPosition(this.propPosTmp);
      const px = this.propPosTmp.x;
      const py = this.propPosTmp.y + p.centerOffsetY;
      const pz = this.propPosTmp.z;

      for (let j = 0; j < vehicles.length; j++) {
        const v = vehicles[j];
        const absSpeed = Math.abs(v.speed);
        if (absSpeed < 0.6) continue;
        if (Math.abs(py - (v.y + 0.7)) > 2.0) continue;

        const broad = v.halfLength + v.halfWidth + p.grabRadius + 0.35;
        if (Math.abs(px - v.x) > broad || Math.abs(pz - v.z) > broad) continue;

        const fwdX = Math.sin(v.yaw);
        const fwdZ = Math.cos(v.yaw);
        const rightX = fwdZ;
        const rightZ = -fwdX;

        const dx = px - v.x;
        const dz = pz - v.z;
        const localX = dx * rightX + dz * rightZ;
        const localZ = dx * fwdX + dz * fwdZ;

        const limX = v.halfWidth + p.grabRadius * 0.85;
        const limZ = v.halfLength + p.grabRadius * 0.85;

        if (Math.abs(localX) <= limX && Math.abs(localZ) <= limZ) {
          const dirSign = v.speed >= 0 ? 1 : -1;
          const sideSign = localX >= 0 ? 1 : -1;
          const edgeFactor = Math.min(1, Math.abs(localX) / Math.max(0.4, v.halfWidth));
          const isLight = p.grabRadius <= 0.42;
          const weightScale = isLight ? 1.18 : 0.84;

          // Push prop cleanly outside the car's bumper/fender so it never sticks inside
          const penX = limX - Math.abs(localX);
          const penZ = limZ - Math.abs(localZ);
          if (penX < penZ) {
            const push = penX + 0.08;
            p.mesh.position.x += rightX * sideSign * push;
            p.mesh.position.z += rightZ * sideSign * push;
          } else {
            const push = penZ + 0.08;
            const zSign = localZ >= 0 ? 1 : -1;
            p.mesh.position.x += fwdX * zSign * push;
            p.mesh.position.z += fwdZ * zSign * push;
          }

          const fwdImpulse = Math.min(19.0, (absSpeed * 1.15 + 1.4) * weightScale);
          const sideImpulse = sideSign * (1.2 + edgeFactor * (2.6 + absSpeed * 0.35)) * weightScale;
          const upImpulse =
            absSpeed < 4.2
              ? 0.7 + absSpeed * 0.25
              : Math.min(7.2, (1.4 + absSpeed * 0.32) * weightScale);

          p.velocity.set(
            fwdX * dirSign * fwdImpulse + rightX * sideImpulse,
            Math.max(p.velocity.y, upImpulse),
            fwdZ * dirSign * fwdImpulse + rightZ * sideImpulse
          );

          const spin = Math.min(11.0, (2.2 + absSpeed * 0.45) * weightScale);
          p.angularVelocity.set(
            -dirSign * spin * 0.75,
            sideSign * spin * 0.6,
            -sideSign * spin * 0.85
          );
          p.sleeping = false;
          hitCount++;
          break;
        }
      }
    }

    return hitCount;
  }

  private simulatePhysics(dt: number, world: World): void {
    const grabbables = world.grabbables;
    for (let i = 0; i < grabbables.length; i++) {
      const p = grabbables[i];
      if (p.held || p.sleeping || !p.mesh.visible) continue;

      const prevY = p.mesh.position.y;
      p.velocity.y += GRAVITY * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);

      // Gentle tumbling while airborne
      p.mesh.rotation.x += p.angularVelocity.x * dt;
      p.mesh.rotation.y += p.angularVelocity.y * dt;
      p.mesh.rotation.z += p.angularVelocity.z * dt;

      // Resolve top-surface landing (counters, tables, elevated interior floor slabs) & side wall bounces
      const r = Math.min(0.45, p.grabRadius * 0.75);
      const supportR = Math.min(0.14, r * 0.55);
      let supportY = world.getGroundHeight(p.mesh.position.x, p.mesh.position.z);
      const walls = world.queryColliders(
        p.mesh.position.x - r - 0.2,
        p.mesh.position.x + r + 0.2,
        p.mesh.position.z - r - 0.2,
        p.mesh.position.z + r + 0.2,
        this.wallScratch
      );
      for (let w = 0; w < walls.length; w++) {
        const b = walls[w];
        // 1. Top-surface support check: prop was at, above, or slightly dipped into a counter/table/floor top
        //    (generous 0.36m catch tolerance for gently placing items on counters in VR & Desktop!)
        const topTolerance = p.velocity.y <= 0.5 && Math.hypot(p.velocity.x, p.velocity.z) < 2.2 ? 0.36 : 0.22;
        if (
          b.maxY <= prevY + topTolerance &&
          p.mesh.position.x + supportR > b.minX &&
          p.mesh.position.x - supportR < b.maxX &&
          p.mesh.position.z + supportR > b.minZ &&
          p.mesh.position.z - supportR < b.maxZ
        ) {
          if (b.maxY > supportY) {
            supportY = b.maxY;
          }
          continue;
        }
        // 2. Side wall collision check
        if (b.maxY <= p.mesh.position.y + 0.05 || b.minY >= p.mesh.position.y + p.centerOffsetY * 2 + 0.2) {
          continue;
        }
        if (
          p.mesh.position.x + r > b.minX &&
          p.mesh.position.x - r < b.maxX &&
          p.mesh.position.z + r > b.minZ &&
          p.mesh.position.z - r < b.maxZ
        ) {
          const penL = p.mesh.position.x + r - b.minX;
          const penR = b.maxX - (p.mesh.position.x - r);
          const penB = p.mesh.position.z + r - b.minZ;
          const penF = b.maxZ - (p.mesh.position.z - r);
          const minP = Math.min(penL, penR, penB, penF);
          let impactSpeed = 0;
          if (minP === penL) {
            impactSpeed = Math.abs(p.velocity.x);
            p.mesh.position.x = b.minX - r;
            p.velocity.x = -impactSpeed * 0.5;
          } else if (minP === penR) {
            impactSpeed = Math.abs(p.velocity.x);
            p.mesh.position.x = b.maxX + r;
            p.velocity.x = impactSpeed * 0.5;
          } else if (minP === penB) {
            impactSpeed = Math.abs(p.velocity.z);
            p.mesh.position.z = b.minZ - r;
            p.velocity.z = -impactSpeed * 0.5;
          } else {
            impactSpeed = Math.abs(p.velocity.z);
            p.mesh.position.z = b.maxZ + r;
            p.velocity.z = impactSpeed * 0.5;
          }
          if (impactSpeed > 1.35) {
            this.notifyPropImpact(p, impactSpeed, 'wall');
          }
        }
      }

      if (p.mesh.position.y <= supportY) {
        p.mesh.position.y = supportY;
        const bounce = p.bounciness ?? 0.34;
        const verticalSpeed = Math.abs(p.velocity.y);
        if (verticalSpeed > 1.05) {
          if (verticalSpeed > 1.45) {
            this.notifyPropImpact(p, verticalSpeed, 'ground');
          }
          p.velocity.y = -p.velocity.y * bounce;
          p.velocity.x *= 0.72;
          p.velocity.z *= 0.72;
          p.angularVelocity.multiplyScalar(0.6);
        } else {
          p.velocity.y = 0;
          p.velocity.x *= Math.max(0, 1 - dt * 8.5);
          p.velocity.z *= Math.max(0, 1 - dt * 8.5);
          p.angularVelocity.multiplyScalar(Math.max(0, 1 - dt * 10));

          // Gently right the prop upright when it settles on the ground
          p.mesh.rotation.x = THREE.MathUtils.lerp(p.mesh.rotation.x, 0, Math.min(1, dt * 8));
          p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, Math.min(1, dt * 8));

          const horizSpeed = Math.hypot(p.velocity.x, p.velocity.z);
          if (
            horizSpeed < 0.08 &&
            Math.abs(p.mesh.rotation.x) < 0.04 &&
            Math.abs(p.mesh.rotation.z) < 0.04
          ) {
            p.velocity.set(0, 0, 0);
            p.angularVelocity.set(0, 0, 0);
            p.mesh.rotation.x = 0;
            p.mesh.rotation.z = 0;
            p.sleeping = true;
          }
        }
      }
    }
  }

  private updateHand(
    dt: number,
    slot: HandGrabSlot,
    gripSpace: THREE.Object3D,
    gripDown: boolean,
    grabbables: readonly GrabbableProp[],
    allowGrab: boolean
  ): GrabbableProp | null {
    gripSpace.updateMatrixWorld(true);
    gripSpace.getWorldPosition(this.handPosTmp);
    gripSpace.getWorldQuaternion(this.handQuatTmp);

    // Track smoothed hand world velocity for natural throwing
    if (slot.hasPrevPos && dt > 1e-4) {
      this.deltaPosTmp.subVectors(this.handPosTmp, slot.prevWorldPos).divideScalar(dt);
      slot.worldVelocity.lerp(this.deltaPosTmp, Math.min(1, dt * 18));
    } else {
      slot.worldVelocity.set(0, 0, 0);
      slot.hasPrevPos = true;
    }
    slot.prevWorldPos.copy(this.handPosTmp);

    if (slot.heldProp) {
      if (!gripDown || !allowGrab) {
        this.releaseSlot(slot, allowGrab);
      } else {
        // Carry prop smoothly locked to hand's grip transform
        this.worldOffsetTmp.copy(slot.localOffsetPos).applyQuaternion(this.handQuatTmp);
        slot.heldProp.mesh.position.copy(this.handPosTmp).add(this.worldOffsetTmp);
        slot.heldProp.mesh.quaternion.copy(this.handQuatTmp).multiply(slot.localOffsetQuat);
      }
      slot.prevGripPressed = gripDown;
      return null;
    }

    // Find closest grabbable prop within reach of this hand
    let nearest: GrabbableProp | null = null;
    let bestDist = Infinity;
    if (allowGrab) {
      for (let i = 0; i < grabbables.length; i++) {
        const p = grabbables[i];
        if (p.held) continue;
        p.mesh.getWorldPosition(this.propPosTmp);
        this.propCenterTmp.set(
          this.propPosTmp.x,
          this.propPosTmp.y + p.centerOffsetY,
          this.propPosTmp.z
        );
        const dist = this.handPosTmp.distanceTo(this.propCenterTmp);
        if (dist <= p.grabRadius + GRAB_REACH_PAD && dist < bestDist) {
          bestDist = dist;
          nearest = p;
        }
      }
    }

    // Grab on rising edge of Grip button
    if (allowGrab && gripDown && !slot.prevGripPressed && nearest) {
      nearest.held = true;
      nearest.sleeping = false;
      nearest.velocity.set(0, 0, 0);
      nearest.angularVelocity.set(0, 0, 0);

      // Compute relative offset so the prop stays naturally positioned where you grabbed it
      nearest.mesh.getWorldPosition(this.propPosTmp);
      nearest.mesh.getWorldQuaternion(this.propQuatTmp);
      this.invHandQuatTmp.copy(this.handQuatTmp).invert();

      slot.localOffsetPos
        .subVectors(this.propPosTmp, this.handPosTmp)
        .applyQuaternion(this.invHandQuatTmp);
      // Clamp offset slightly so distant edge-grabs still sit comfortably in the hand
      if (slot.localOffsetPos.length() > 0.34) {
        slot.localOffsetPos.setLength(0.22);
      }
      slot.localOffsetQuat.copy(this.invHandQuatTmp).multiply(this.propQuatTmp);
      slot.heldProp = nearest;

      this.callbacks.onGrab?.(nearest, 'vr', slot.hand);
    }

    slot.prevGripPressed = gripDown;
    return nearest;
  }

  private releaseSlot(slot: HandGrabSlot, applyThrowVelocity: boolean): void {
    const prop = slot.heldProp;
    if (!prop) return;

    prop.held = false;
    prop.sleeping = false;
    let speed = 0;
    if (applyThrowVelocity) {
      prop.velocity.copy(slot.worldVelocity).multiplyScalar(THROW_VELOCITY_BOOST);
      // Clamp extreme tracking spikes
      if (prop.velocity.length() > 16) {
        prop.velocity.setLength(16);
      }
      speed = prop.velocity.length();
      this.eulerTmp.set(speed * 0.45, speed * 0.25, -speed * 0.35);
      prop.angularVelocity.set(this.eulerTmp.x, this.eulerTmp.y, this.eulerTmp.z);
      this.recordThrownProp(prop, slot.hand);
    } else {
      prop.velocity.set(0, 0, 0);
      prop.angularVelocity.set(0, 0, 0);
    }
    slot.heldProp = null;
    this.callbacks.onRelease?.(prop, 'vr', applyThrowVelocity, slot.hand, speed);
  }

  private recordThrownProp(prop: GrabbableProp, hand: 'left' | 'right' | 'desktop'): void {
    const existing = this.thrownMeta.get(prop);
    if (existing) {
      existing.hand = hand;
      existing.thrownAt = this.currentElapsed;
      existing.lastImpactAt = -10;
    } else {
      this.thrownMeta.set(prop, {
        hand,
        thrownAt: this.currentElapsed,
        lastImpactAt: -10,
      });
    }
  }

  private notifyPropImpact(
    prop: GrabbableProp,
    impactSpeed: number,
    surface: 'ground' | 'wall'
  ): void {
    const meta = this.thrownMeta.get(prop);
    if (!meta) return;
    if (this.currentElapsed - meta.thrownAt > 5.5) return;
    if (this.currentElapsed - meta.lastImpactAt < 0.14) return;
    meta.lastImpactAt = this.currentElapsed;
    this.callbacks.onImpact?.(prop, impactSpeed, surface, meta.hand);
  }

  private createSlot(hand: 'left' | 'right'): HandGrabSlot {
    return {
      hand,
      heldProp: null,
      prevWorldPos: new THREE.Vector3(),
      worldVelocity: new THREE.Vector3(),
      prevGripPressed: false,
      localOffsetPos: new THREE.Vector3(),
      localOffsetQuat: new THREE.Quaternion(),
      hasPrevPos: false,
    };
  }
}
