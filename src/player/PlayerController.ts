import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import {
  movePlayerCylinder,
  type CylinderBody,
  type CylinderObstacle,
  type VehicleObstacle,
} from '../engine/Physics';
import type { AABB, CameraMode, InputState, SeatTarget, World } from '../types';
import { WATER_Y } from '../world/CityLayout';
import { collectNearbyNpcObstacles } from '../world/kit/CharacterFactory';
import { PlayerAvatar } from './PlayerAvatar';

const WALK_SPEED = 5.6;
const SPRINT_SPEED = 9.4;
const EVA_THRUST_ACCEL = 4.2;
const EVA_MAX_SPEED = 5.8;
const EVA_DRIFT_DAMP = 0.28;
const EVA_PUSH_OFF_SPEED = 3.1;
const EVA_PUSH_OFF_REACH = 0.58;
const EVA_MAX_RADIUS = 102;

export interface ZeroGCallbacks {
  onThrusterPulse?: (strength: number) => void;
  onPushOff?: (strength: number) => void;
}
const SWIM_SPEED = 3.6;
const SWIM_SPRINT_SPEED = 5.6;
const SWIM_ENTER_DEPTH = 1.15;
const SWIM_EXIT_DEPTH = 0.96;
const SWIM_SURFACE_OFFSET = 1.08;
const SWIM_EYE_HEIGHT = 1.42;
const SWIM_THIRD_PERSON_HEIGHT = 1.38;
const JUMP_VELOCITY = 7.6;
const EYE_HEIGHT = 1.62;
const SEATED_EYE_HEIGHT = 1.24;
const THIRD_PERSON_DISTANCE = 4.4;
const SEATED_THIRD_PERSON_DISTANCE = 3.6;
const THIRD_PERSON_HEIGHT = 1.95;
const SEATED_THIRD_PERSON_HEIGHT = 1.48;
const FIXED_VR_STEP = 1 / 120;
const MAX_VR_SUBSTEPS = 8;

export class PlayerController {
  public readonly body: CylinderBody;
  public readonly avatar: PlayerAvatar;
  public readonly position = new THREE.Vector3();

  public cameraMode: CameraMode = 'third';
  public yaw = -Math.PI * 0.5; // Facing east toward boardwalk & ocean initially
  public pitch = -0.06;

  private avatarYaw = -Math.PI * 0.5;
  private active = true;
  private seated = false;
  private swimming = false;
  private zeroGravity = false;
  private prevJumpInput = false;
  private evaPushOffCooldown = 0;
  private evaThrusterPulseCooldown = 0;
  private zeroGCallbacks: ZeroGCallbacks = {};
  private readonly evaSurfaceNormal = new THREE.Vector3();
  private swimTime = 0;
  private drunkness = 0;
  private drunkTime = 0;
  private fitnessStamina = 0;
  private currentCamDist = THIRD_PERSON_DISTANCE;
  private currentCamHeight = THIRD_PERSON_HEIGHT;
  private readonly seatExitPos = new THREE.Vector3();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pivotPos = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly nearbyColliders: AABB[] = [];
  private readonly nearbyNpcObstacles: CylinderObstacle[] = [];
  private readonly nearbyCamMeshes: THREE.Object3D[] = [];

  // Fixed-timestep & interpolation state for judder-free VR locomotion
  private vrStepAccumulator = 0;
  private vrPrevX = 0;
  private vrPrevY = 0;
  private vrPrevZ = 0;
  private vrSmoothY = 0;
  private vrSmoothLocoYaw = 0;
  private vrStateInitialized = false;

  public setFitnessStamina(value: number): void {
    this.fitnessStamina = Math.max(0, Math.min(100, value));
  }

  constructor(scene: THREE.Scene, startX: number, startY: number, startZ: number) {
    this.body = {
      x: startX,
      y: startY,
      z: startZ,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.38,
      height: 1.78,
      grounded: true,
    };

    this.avatar = new PlayerAvatar();
    this.avatar.root.position.set(startX, startY, startZ);
    this.avatar.root.rotation.y = this.avatarYaw;
    scene.add(this.avatar.root);

    this.position.set(startX, startY, startZ);
    this.resetVrInterpolation(startX, startY, startZ);
  }

  public resetVrInterpolation(x = this.body.x, y = this.body.y, z = this.body.z): void {
    this.vrStepAccumulator = 0;
    this.vrPrevX = x;
    this.vrPrevY = y;
    this.vrPrevZ = z;
    this.vrSmoothY = y;
    this.vrStateInitialized = false;
  }

  public notifySnapTurn(deltaYaw: number): void {
    this.vrSmoothLocoYaw += deltaYaw;
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.seated = false;
      this.swimming = false;
      this.body.vx = 0;
      this.body.vy = 0;
      this.body.vz = 0;
    } else {
      this.avatar.root.rotation.set(0, this.avatarYaw, 0);
      this.resetVrInterpolation();
    }
    this.avatar.setVisible(active && this.cameraMode === 'third');
  }

  public isSeated(): boolean {
    return this.seated;
  }

  public isSwimming(): boolean {
    return this.swimming;
  }

  public setZeroGravity(enabled: boolean): void {
    if (this.zeroGravity === enabled) return;
    this.zeroGravity = enabled;
    this.prevJumpInput = false;
    this.evaPushOffCooldown = 0;
    this.evaThrusterPulseCooldown = 0;
    if (enabled) {
      this.swimming = false;
      this.body.grounded = false;
    }
  }

  public isZeroGravity(): boolean {
    return this.zeroGravity;
  }

  public setSpacesuit(enabled: boolean): void {
    this.avatar.setSpacesuit(enabled);
  }

  public hasSpacesuit(): boolean {
    return this.avatar.hasSpacesuit();
  }

  public setZeroGCallbacks(callbacks: ZeroGCallbacks): void {
    this.zeroGCallbacks = callbacks;
  }

  /** Applies a physical Zero-G push-off impulse (e.g. VR hand pushing off station hull). */
  public applyZeroGPushOff(impulseX: number, impulseY: number, impulseZ: number): void {
    if (!this.zeroGravity) return;
    this.body.vx += impulseX;
    this.body.vy += impulseY;
    this.body.vz += impulseZ;
    const speed = Math.hypot(this.body.vx, this.body.vy, this.body.vz);
    if (speed > EVA_MAX_SPEED) {
      const s = EVA_MAX_SPEED / speed;
      this.body.vx *= s;
      this.body.vy *= s;
      this.body.vz *= s;
    }
    this.avatar.triggerZeroGPushOff();
  }

  /**
   * Detects the outward normal of the closest solid surface within push-off reach
   * around the player's EVA cylinder (hull, airlock walls, solar trusses, floor/ceiling).
   */
  private detectNearbySurfaceNormal(local: readonly AABB[], outNormal: THREE.Vector3): boolean {
    const r = this.body.radius;
    const h = this.body.height;
    const cx = this.body.x;
    const cy = this.body.y + h * 0.5;
    const cz = this.body.z;

    let bestDist = EVA_PUSH_OFF_REACH;
    let found = false;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < local.length; i++) {
      const b = local[i];
      // Closest point on AABB to cylinder center
      const qx = THREE.MathUtils.clamp(cx, b.minX, b.maxX);
      const qy = THREE.MathUtils.clamp(cy, b.minY, b.maxY);
      const qz = THREE.MathUtils.clamp(cz, b.minZ, b.maxZ);

      const dx = cx - qx;
      const dy = cy - qy;
      const dz = cz - qz;
      // Subtract cylinder radius horizontally and half-height vertically
      const hDist = Math.max(0, Math.hypot(dx, dz) - r);
      const vDist = Math.max(0, Math.abs(dy) - h * 0.5);
      const surfaceDist = Math.hypot(hDist, vDist);

      if (surfaceDist < bestDist) {
        const len = Math.hypot(dx, dy, dz);
        if (len > 1e-4) {
          bestDist = surfaceDist;
          nx = dx / len;
          ny = dy / len;
          nz = dz / len;
          found = true;
        }
      }
    }

    if (found) {
      outNormal.set(nx, ny, nz);
    }
    return found;
  }

  private stepZeroGravity(
    dt: number,
    thrustX: number,
    thrustY: number,
    thrustZ: number,
    world: World,
    jumpPressed: boolean,
    lookX: number,
    lookY: number,
    lookZ: number
  ): void {
    this.evaPushOffCooldown = Math.max(0, this.evaPushOffCooldown - dt);
    this.evaThrusterPulseCooldown = Math.max(0, this.evaThrusterPulseCooldown - dt);

    const r = this.body.radius;
    const h = this.body.height;
    const pad = r + 1.8;
    const local = world.queryColliders(
      this.body.x - pad,
      this.body.x + pad,
      this.body.z - pad,
      this.body.z + pad,
      this.nearbyColliders
    );

    // 1. Surface push-off ("Abstoßen"): fresh jump press near any solid hull/wall kicks off cleanly
    if (
      jumpPressed &&
      this.evaPushOffCooldown <= 0 &&
      this.detectNearbySurfaceNormal(local, this.evaSurfaceNormal)
    ) {
      // Blend outward surface normal (75%) with look direction if looking away from the surface (25%)
      const lookDot =
        lookX * this.evaSurfaceNormal.x +
        lookY * this.evaSurfaceNormal.y +
        lookZ * this.evaSurfaceNormal.z;
      let px = this.evaSurfaceNormal.x;
      let py = this.evaSurfaceNormal.y;
      let pz = this.evaSurfaceNormal.z;
      if (lookDot > 0.05) {
        px = px * 0.75 + lookX * 0.25;
        py = py * 0.75 + lookY * 0.25;
        pz = pz * 0.75 + lookZ * 0.25;
        const pLen = Math.hypot(px, py, pz) || 1;
        px /= pLen;
        py /= pLen;
        pz /= pLen;
      }
      this.body.vx += px * EVA_PUSH_OFF_SPEED;
      this.body.vy += py * EVA_PUSH_OFF_SPEED;
      this.body.vz += pz * EVA_PUSH_OFF_SPEED;
      this.evaPushOffCooldown = 0.42;
      this.avatar.triggerZeroGPushOff();
      this.zeroGCallbacks.onPushOff?.(0.85);
    }

    // 2. Small cold-gas RCS micro-thrusters: gentle impulse acceleration + realistic low-drag momentum glide
    const tLen = Math.hypot(thrustX, thrustY, thrustZ);
    if (tLen > 1e-4) {
      const invLen = 1 / tLen;
      const throttle = Math.min(1, tLen);
      const accel = EVA_THRUST_ACCEL * throttle;
      this.body.vx += thrustX * invLen * accel * dt;
      this.body.vy += thrustY * invLen * accel * dt;
      this.body.vz += thrustZ * invLen * accel * dt;

      if (this.evaThrusterPulseCooldown <= 0) {
        this.evaThrusterPulseCooldown = 0.19;
        this.zeroGCallbacks.onThrusterPulse?.(throttle);
      }
    }

    // Very light SAS stabilization drag so the player glides with momentum in microgravity
    const decay = Math.exp(-EVA_DRIFT_DAMP * dt);
    this.body.vx *= decay;
    this.body.vy *= decay;
    this.body.vz *= decay;

    // Clamp max EVA speed
    const speed = Math.hypot(this.body.vx, this.body.vy, this.body.vz);
    if (speed > EVA_MAX_SPEED) {
      const s = EVA_MAX_SPEED / speed;
      this.body.vx *= s;
      this.body.vy *= s;
      this.body.vz *= s;
    }

    // Axis-separated 3D AABB collision resolution against station hull & solar wings
    this.body.x += this.body.vx * dt;
    for (let i = 0; i < local.length; i++) {
      const b = local[i];
      if (this.body.y + h <= b.minY || this.body.y >= b.maxY) continue;
      if (this.body.z + r <= b.minZ || this.body.z - r >= b.maxZ) continue;
      if (this.body.x + r > b.minX && this.body.x - r < b.maxX) {
        if (this.body.vx > 0) this.body.x = b.minX - r;
        else if (this.body.vx < 0) this.body.x = b.maxX + r;
        this.body.vx = 0;
      }
    }

    this.body.z += this.body.vz * dt;
    for (let i = 0; i < local.length; i++) {
      const b = local[i];
      if (this.body.y + h <= b.minY || this.body.y >= b.maxY) continue;
      if (this.body.x + r <= b.minX || this.body.x - r >= b.maxX) continue;
      if (this.body.z + r > b.minZ && this.body.z - r < b.maxZ) {
        if (this.body.vz > 0) this.body.z = b.minZ - r;
        else if (this.body.vz < 0) this.body.z = b.maxZ + r;
        this.body.vz = 0;
      }
    }

    this.body.y += this.body.vy * dt;
    for (let i = 0; i < local.length; i++) {
      const b = local[i];
      if (this.body.x + r <= b.minX || this.body.x - r >= b.maxX) continue;
      if (this.body.z + r <= b.minZ || this.body.z - r >= b.maxZ) continue;
      if (this.body.y + h > b.minY && this.body.y < b.maxY) {
        if (this.body.vy > 0) this.body.y = b.minY - h;
        else if (this.body.vy < 0) this.body.y = b.maxY;
        this.body.vy = 0;
      }
    }

    // Soft orbital safety leash so the player cannot drift infinitely away from the station
    const dist = Math.hypot(this.body.x, this.body.y, this.body.z);
    if (dist > EVA_MAX_RADIUS) {
      const scale = EVA_MAX_RADIUS / dist;
      this.body.x *= scale;
      this.body.y *= scale;
      this.body.z *= scale;
      this.body.vx *= 0.25;
      this.body.vy *= 0.25;
      this.body.vz *= 0.25;
    }

    this.body.grounded = false;
    this.position.set(this.body.x, this.body.y, this.body.z);
  }

  public setDrunkness(level: number): void {
    this.drunkness = THREE.MathUtils.clamp(level, 0, 1);
  }

  private resolveSwimTargetY(world: World, dt: number, jumpPressed: boolean): number | undefined {
    if (world.getEra() !== '1986') {
      this.swimming = false;
      return undefined;
    }

    const groundY = world.getGroundHeight(this.body.x, this.body.z);
    const waterY = world.getWaterSurfaceY
      ? world.getWaterSurfaceY(this.body.x, this.body.z)
      : WATER_Y;
    if (!this.swimming) {
        if (this.body.y <= waterY - SWIM_ENTER_DEPTH && groundY <= waterY - SWIM_ENTER_DEPTH) {
          this.swimming = true;
          this.body.grounded = false;
        }
      } else if (groundY >= waterY - SWIM_EXIT_DEPTH) {
        this.swimming = false;
        if (this.body.y < groundY) {
          this.body.y = groundY;
          this.body.vy = 0;
        }
        this.body.grounded = true;
      }

      if (!this.swimming) {
        return undefined;
      }

      // Allow climbing out of the ocean onto any low pier, pontoon, or yacht swim platform!
      if (jumpPressed) {
        const bx = this.body.x;
        const bz = this.body.z;
        const pad = this.body.radius + 0.65;
        const local = world.queryColliders(
          bx - pad,
          bx + pad,
          bz - pad,
          bz + pad,
          this.nearbyColliders
        );
        for (let i = 0; i < local.length; i++) {
          const box = local[i];
          if (box.maxY < waterY - 0.08 || box.maxY > waterY + 0.95) continue;
          if (box.maxX - box.minX < 1.0 || box.maxZ - box.minZ < 1.0) continue;

          const clampedX = THREE.MathUtils.clamp(bx, box.minX, box.maxX);
          const clampedZ = THREE.MathUtils.clamp(bz, box.minZ, box.maxZ);
          const dx = bx - clampedX;
          const dz = bz - clampedZ;
          if (dx * dx + dz * dz > pad * pad) continue;

          const inset = 0.48;
          const landX = THREE.MathUtils.clamp(
            clampedX + (clampedX <= box.minX + 0.05 ? inset : clampedX >= box.maxX - 0.05 ? -inset : 0),
            box.minX + 0.35,
            box.maxX - 0.35
          );
          const landZ = THREE.MathUtils.clamp(
            clampedZ + (clampedZ <= box.minZ + 0.05 ? inset : clampedZ >= box.maxZ - 0.05 ? -inset : 0),
            box.minZ + 0.35,
            box.maxZ - 0.35
          );

          // Ensure no solid wall or piling occupies the landing spot above the deck
          let blocked = false;
          for (let j = 0; j < local.length; j++) {
            const obs = local[j];
            if (obs === box) continue;
            if (obs.maxY <= box.maxY + 0.12 || obs.minY >= box.maxY + this.body.height) continue;
            if (
              landX + this.body.radius > obs.minX &&
              landX - this.body.radius < obs.maxX &&
              landZ + this.body.radius > obs.minZ &&
              landZ - this.body.radius < obs.maxZ
            ) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          this.swimming = false;
          this.body.x = landX;
          this.body.z = landZ;
          this.body.y = box.maxY + 0.02;
          this.body.vx = 0;
          this.body.vy = 0;
          this.body.vz = 0;
          this.body.grounded = true;
          return undefined;
        }
      }

      this.swimTime += dt;
      const waveBob = Math.sin(this.swimTime * 2.2) * 0.045;
      const surfaceLift = jumpPressed ? 0.16 : 0;
      return waterY - SWIM_SURFACE_OFFSET + waveBob + surfaceLift;
    }

  /** Returns a safe standing position (in front of the bench if currently seated). */
  public getSafePosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.seated ? this.seatExitPos : this.position);
  }

  /** Places the player into a relaxed seated pose on a bench or seat target. */
  public sitOn(seat: SeatTarget): void {
    const fwdX = Math.sin(seat.facingYaw);
    const fwdZ = Math.cos(seat.facingYaw);
    const rightX = fwdZ;
    const rightZ = -fwdX;

    let lateralOffset = 0;
    if (seat.lateralHalfWidth && seat.lateralHalfWidth > 0) {
      const dx = this.position.x - seat.seatPosition.x;
      const dz = this.position.z - seat.seatPosition.z;
      lateralOffset = THREE.MathUtils.clamp(
        dx * rightX + dz * rightZ,
        -seat.lateralHalfWidth,
        seat.lateralHalfWidth
      );
    }

    const sx = seat.seatPosition.x + rightX * lateralOffset;
    const sy = seat.seatPosition.y;
    const sz = seat.seatPosition.z + rightZ * lateralOffset;

    this.seated = true;
    this.swimming = false;
    this.body.x = sx;
    this.body.y = sy;
    this.body.z = sz;
    this.body.vx = 0;
    this.body.vy = 0;
    this.body.vz = 0;
    this.body.grounded = true;

    this.seatExitPos.set(
      seat.exitPosition.x + rightX * lateralOffset,
      seat.exitPosition.y,
      seat.exitPosition.z + rightZ * lateralOffset
    );

    this.avatarYaw = seat.facingYaw;
    this.yaw = Math.atan2(-fwdX, -fwdZ);
    this.pitch = -0.04;

    this.position.set(sx, sy, sz);
    this.avatar.root.position.copy(this.position);
    this.avatar.root.rotation.y = this.avatarYaw;
    this.resetVrInterpolation(sx, sy, sz);
  }

  /** Stands up cleanly from a bench onto the stored front exit spot. */
  public standUp(): void {
    if (!this.seated) return;
    this.seated = false;
    this.body.x = this.seatExitPos.x;
    this.body.y = this.seatExitPos.y;
    this.body.z = this.seatExitPos.z;
    this.body.vx = 0;
    this.body.vy = 0;
    this.body.vz = 0;
    this.body.grounded = true;
    this.position.copy(this.seatExitPos);
    this.avatar.root.position.copy(this.position);
    this.resetVrInterpolation(this.seatExitPos.x, this.seatExitPos.y, this.seatExitPos.z);
  }

  public teleport(x: number, y: number, z: number, facingYaw?: number): void {
    this.seated = false;
    this.swimming = false;
    this.body.x = x;
    this.body.y = y;
    this.body.z = z;
    this.body.vx = 0;
    this.body.vy = 0;
    this.body.vz = 0;
    this.body.grounded = false;
    if (facingYaw !== undefined) {
      this.yaw = facingYaw;
      this.avatarYaw = facingYaw;
    }
    this.position.set(x, y, z);
    this.avatar.root.position.copy(this.position);
    this.avatar.root.rotation.set(0, this.avatarYaw, 0);
    this.resetVrInterpolation(x, y, z);
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.avatar.setVisible(this.active && this.cameraMode === 'third');
    return this.cameraMode;
  }

  /** Places and reveals the avatar at a curated Safe Space showcase spot (e.g., in front of the mirror). */
  public setShowcasePose(pos: THREE.Vector3, avatarYaw: number): void {
    this.avatar.root.position.copy(pos);
    this.avatar.root.rotation.y = avatarYaw;
    this.avatar.setVisible(true);
  }

  /** Rotates the avatar while inspecting outfits in front of the Safe Space mirror. */
  public rotateShowcaseAvatar(deltaYaw: number): void {
    this.avatar.root.rotation.y += deltaYaw;
  }

  /** Restores avatar transform and visibility after exiting a Safe Space interactive menu. */
  public restoreFromShowcase(): void {
    this.avatar.root.position.copy(this.position);
    this.avatar.root.rotation.y = this.avatarYaw;
    this.avatar.setVisible(this.active && this.cameraMode === 'third');
  }

  public onMouseMove(deltaX: number, deltaY: number): void {
    const sensitivity = 0.0022;
    this.yaw -= deltaX * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch - deltaY * sensitivity, -1.46, 1.2);
  }

  public update(
    dt: number,
    input: InputState,
    world: World,
    camera: THREE.PerspectiveCamera,
    vehicleObstacles?: readonly VehicleObstacle[]
  ): void {
    if (!this.active) return;

    if (this.seated) {
      this.body.vx = 0;
      this.body.vy = 0;
      this.body.vz = 0;
      this.avatar.root.position.copy(this.position);
      this.avatar.root.rotation.y = this.avatarYaw;
      this.avatar.setVisible(this.cameraMode === 'third');
      this.avatar.update(dt, 0, true, 0, true);
      this.updateCamera(dt, camera, world);
      return;
    }

    if (this.zeroGravity) {
      const cosPitch = Math.cos(this.pitch);
      const fwd3X = -Math.sin(this.yaw) * cosPitch;
      const fwd3Y = Math.sin(this.pitch);
      const fwd3Z = -Math.cos(this.yaw) * cosPitch;
      const rgtX = Math.cos(this.yaw);
      const rgtZ = -Math.sin(this.yaw);

      let tx = 0;
      let ty = 0;
      let tz = 0;
      if (input.forward) {
        tx += fwd3X;
        ty += fwd3Y;
        tz += fwd3Z;
      }
      if (input.backward) {
        tx -= fwd3X;
        ty -= fwd3Y;
        tz -= fwd3Z;
      }
      if (input.right) {
        tx += rgtX;
        tz += rgtZ;
      }
      if (input.left) {
        tx -= rgtX;
        tz -= rgtZ;
      }
      if (input.jump) ty += 1.0;
      if (input.sprint) ty -= 1.0;

      const jumpPressed = input.jump && !this.prevJumpInput;
      this.prevJumpInput = input.jump;

      this.stepZeroGravity(dt, tx, ty, tz, world, jumpPressed, fwd3X, fwd3Y, fwd3Z);
      // Avatar local +Z is forward, so face away from camera (+PI relative to camera yaw)
      const desiredYaw = wrapAngle(this.yaw + Math.PI);
      const diff = wrapAngle(desiredYaw - this.avatarYaw);
      const stepYaw = diff * Math.min(1, dt * 6.0);
      this.avatarYaw = wrapAngle(this.avatarYaw + stepYaw);
      this.avatar.root.position.copy(this.position);
      this.avatar.root.rotation.set(0, this.avatarYaw, 0);
      this.avatar.setVisible(this.cameraMode === 'third');

      // Project world thrust onto avatar-local axes for cold-gas RCS plumes & microgravity lean
      const localFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
      const localRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const localUp = (input.jump ? 1 : 0) - (input.sprint ? 1 : 0);
      this.avatar.updateZeroG(dt, localRight, localUp, localFwd, stepYaw / Math.max(dt, 0.001));
      this.updateCamera(dt, camera, world);
      return;
    }

    // Movement vector in camera horizontal plane
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moveX = 0;
    let moveZ = 0;
    if (input.forward) {
      moveX += forwardX;
      moveZ += forwardZ;
    }
    if (input.backward) {
      moveX -= forwardX;
      moveZ -= forwardZ;
    }
    if (input.right) {
      moveX += rightX;
      moveZ += rightZ;
    }
    if (input.left) {
      moveX -= rightX;
      moveZ -= rightZ;
    }

    const swimTargetY = this.resolveSwimTargetY(world, dt, input.jump);
    const isSwimming = swimTargetY !== undefined;

    const moveLen = Math.hypot(moveX, moveZ);
    // Subtle lateral stagger & slightly sluggish steering when drunk from Club Eclipse drinks
    if (this.drunkness > 0.02) {
      this.drunkTime += dt;
      const sway = Math.sin(this.drunkTime * 2.1) * this.drunkness * 0.28;
      moveX += rightX * sway;
      moveZ += rightZ * sway;
    }
    const sprintMul = 1 + (this.fitnessStamina / 100) * 0.25;
    const jumpMul = 1 + (this.fitnessStamina / 100) * 0.1;
    const targetSpeed = isSwimming
      ? input.sprint
        ? SWIM_SPRINT_SPEED * sprintMul
        : SWIM_SPEED
      : input.sprint
        ? SPRINT_SPEED * sprintMul
        : WALK_SPEED;
    const baseAccel = isSwimming ? 5.2 : this.body.grounded ? 14.0 : 5.5;
    const accel = this.drunkness > 0.02 ? baseAccel * (1 - this.drunkness * 0.58) : baseAccel;
    const blend = Math.min(1, dt * accel);

    let turnRate = 0;
    if (moveLen > 1e-4) {
      const targetVx = (moveX / moveLen) * targetSpeed;
      const targetVz = (moveZ / moveLen) * targetSpeed;
      this.body.vx = THREE.MathUtils.lerp(this.body.vx, targetVx, blend);
      this.body.vz = THREE.MathUtils.lerp(this.body.vz, targetVz, blend);

      // Smoothly turn 3rd-person avatar toward movement direction
      const desiredAvatarYaw = Math.atan2(moveX, moveZ);
      const diff = wrapAngle(desiredAvatarYaw - this.avatarYaw);
      const stepYaw = diff * Math.min(1, dt * (isSwimming ? 7.5 : 11));
      this.avatarYaw += stepYaw;
      turnRate = dt > 1e-4 ? stepYaw / dt : 0;
    } else {
      this.body.vx = THREE.MathUtils.lerp(this.body.vx, 0, blend);
      this.body.vz = THREE.MathUtils.lerp(this.body.vz, 0, blend);
    }

    if (!isSwimming && input.jump && this.body.grounded) {
      this.body.vy = JUMP_VELOCITY * jumpMul;
      this.body.grounded = false;
    }

    const queryPad = 2.5;
    const localColliders = world.queryColliders(
      this.body.x - queryPad,
      this.body.x + queryPad,
      this.body.z - queryPad,
      this.body.z + queryPad,
      this.nearbyColliders
    );

    const nearbyNpcs = collectNearbyNpcObstacles(
      this.body.x,
      this.body.y,
      this.body.z,
      queryPad,
      this.nearbyNpcObstacles
    );

    movePlayerCylinder(
      this.body,
      dt,
      localColliders,
      world.bounds,
      world.getGroundHeight,
      vehicleObstacles,
      nearbyNpcs,
      swimTargetY
    );

    this.position.set(this.body.x, this.body.y, this.body.z);
    this.avatar.root.position.copy(this.position);

    // Smoothly turn body toward aim direction when holding a ranged weapon so aiming feels natural
    const activeWep = this.avatar.getWeaponId();
    if (activeWep !== 'none' && activeWep !== 'bat' && !this.swimming && !this.seated) {
      const aimWorldYaw = wrapAngle(this.yaw + Math.PI);
      const aimDiff = wrapAngle(aimWorldYaw - this.avatarYaw);
      this.avatarYaw = wrapAngle(this.avatarYaw + aimDiff * Math.min(1, dt * 10));
    }
    this.avatar.root.rotation.y = this.avatarYaw;

    const aimYawOffset = wrapAngle(this.yaw + Math.PI - this.avatarYaw);
    this.avatar.setAimAngles(this.pitch, aimYawOffset);

    const hSpeed = Math.hypot(this.body.vx, this.body.vz);
    this.avatar.setVisible(this.cameraMode === 'third');
    this.avatar.update(dt, hSpeed, this.body.grounded, turnRate, false, this.swimming);

    this.updateCamera(dt, camera, world);
  }

  /**
   * VR movement & XR rig update using fixed-timestep physics (120 Hz) with substep interpolation
   * and smooth curb/stair vertical damping to eliminate forward locomotion judder.
   */
  public updateVr(
    dt: number,
    input: InputState,
    world: World,
    vrRig: THREE.Group,
    locomotionYaw: number,
    headWorldYaw: number,
    analogMoveX = 0,
    analogMoveY = 0,
    vehicleObstacles?: readonly VehicleObstacle[],
    swimStrokeVelX = 0,
    swimStrokeVelZ = 0
  ): void {
    if (!this.active) return;

    this.avatar.setVisible(false);

    if (this.seated) {
      this.body.vx = 0;
      this.body.vy = 0;
      this.body.vz = 0;
      this.resetVrInterpolation(this.body.x, this.body.y, this.body.z);
      vrRig.position.set(this.body.x, this.body.y - 0.35, this.body.z);
      vrRig.rotation.y = this.yaw;
      return;
    }

    if (this.zeroGravity) {
      const fwdX = -Math.sin(locomotionYaw);
      const fwdZ = -Math.cos(locomotionYaw);
      const rgtX = Math.cos(locomotionYaw);
      const rgtZ = -Math.sin(locomotionYaw);
      let tx = 0;
      let ty = 0;
      let tz = 0;
      if (Math.hypot(analogMoveX, analogMoveY) > 1e-4) {
        tx = fwdX * -analogMoveY + rgtX * analogMoveX;
        tz = fwdZ * -analogMoveY + rgtZ * analogMoveX;
      } else {
        if (input.forward) {
          tx += fwdX;
          tz += fwdZ;
        }
        if (input.backward) {
          tx -= fwdX;
          tz -= fwdZ;
        }
        if (input.right) {
          tx += rgtX;
          tz += rgtZ;
        }
        if (input.left) {
          tx -= rgtX;
          tz -= rgtZ;
        }
      }
      if (input.jump) ty += 1.0;
      if (input.sprint) ty -= 1.0;
      const jumpPressed = input.jump && !this.prevJumpInput;
      this.prevJumpInput = input.jump;
      this.stepZeroGravity(dt, tx, ty, tz, world, jumpPressed, fwdX, 0, fwdZ);
      this.yaw = headWorldYaw;
      this.avatarYaw = wrapAngle(headWorldYaw + Math.PI);
      this.avatar.root.position.copy(this.position);
      this.avatar.root.rotation.set(0, this.avatarYaw, 0);
      const localFwd =
        Math.hypot(analogMoveX, analogMoveY) > 1e-4
          ? -analogMoveY
          : (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
      const localRight =
        Math.hypot(analogMoveX, analogMoveY) > 1e-4
          ? analogMoveX
          : (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const localUp = (input.jump ? 1 : 0) - (input.sprint ? 1 : 0);
      this.avatar.updateZeroG(dt, localRight, localUp, localFwd, 0);
      vrRig.position.set(this.body.x, this.body.y, this.body.z);
      return;
    }

    if (!this.vrStateInitialized) {
      this.vrPrevX = this.body.x;
      this.vrPrevY = this.body.y;
      this.vrPrevZ = this.body.z;
      this.vrSmoothY = this.body.y;
      this.vrSmoothLocoYaw = locomotionYaw;
      this.vrStepAccumulator = 0;
      this.vrStateInitialized = true;
    } else {
      // Filter micro head/hand yaw tremors while keeping deliberate turns responsive
      const yawAlpha = 1 - Math.exp(-22 * dt);
      this.vrSmoothLocoYaw += wrapAngle(locomotionYaw - this.vrSmoothLocoYaw) * yawAlpha;
    }

    const forwardX = -Math.sin(this.vrSmoothLocoYaw);
    const forwardZ = -Math.cos(this.vrSmoothLocoYaw);
    const rightX = Math.cos(this.vrSmoothLocoYaw);
    const rightZ = -Math.sin(this.vrSmoothLocoYaw);

    let moveX = 0;
    let moveZ = 0;
    const analogMag = Math.hypot(analogMoveX, analogMoveY);
    if (analogMag > 1e-4) {
      // Stick Y is negative when pushed forward
      moveX = forwardX * -analogMoveY + rightX * analogMoveX;
      moveZ = forwardZ * -analogMoveY + rightZ * analogMoveX;
    } else {
      if (input.forward) {
        moveX += forwardX;
        moveZ += forwardZ;
      }
      if (input.backward) {
        moveX -= forwardX;
        moveZ -= forwardZ;
      }
      if (input.right) {
        moveX += rightX;
        moveZ += rightZ;
      }
      if (input.left) {
        moveX -= rightX;
        moveZ -= rightZ;
      }
    }

    const swimTargetY = this.resolveSwimTargetY(world, dt, input.jump);
    const isSwimming = swimTargetY !== undefined;

    const moveLen = Math.hypot(moveX, moveZ);
    const speedScale = analogMag > 1e-4 ? Math.min(1, analogMag) : 1;
    const vrSprintMul = 1 + (this.fitnessStamina / 100) * 0.25;
    const vrJumpMul = 1 + (this.fitnessStamina / 100) * 0.1;
    const baseSpeed = isSwimming
      ? input.sprint
        ? SWIM_SPRINT_SPEED * vrSprintMul
        : SWIM_SPEED
      : input.sprint
        ? SPRINT_SPEED * vrSprintMul
        : WALK_SPEED;
    const targetSpeed = baseSpeed * speedScale;
    let targetVx = moveLen > 1e-4 ? (moveX / moveLen) * targetSpeed : 0;
    let targetVz = moveLen > 1e-4 ? (moveZ / moveLen) * targetSpeed : 0;
    if (isSwimming && (swimStrokeVelX !== 0 || swimStrokeVelZ !== 0)) {
      targetVx += swimStrokeVelX;
      targetVz += swimStrokeVelZ;
      const comb = Math.hypot(targetVx, targetVz);
      const maxSwim = SWIM_SPRINT_SPEED * vrSprintMul;
      if (comb > maxSwim) {
        const s = maxSwim / comb;
        targetVx *= s;
        targetVz *= s;
      }
    }

    if (!isSwimming && input.jump && this.body.grounded) {
      this.body.vy = JUMP_VELOCITY * vrJumpMul;
      this.body.grounded = false;
    }

    const clampedDt = Math.min(Math.max(dt, 0), FIXED_VR_STEP * MAX_VR_SUBSTEPS);
    this.vrStepAccumulator += clampedDt;

    const queryPad = 2.6;
    const nearbyNpcs = collectNearbyNpcObstacles(
      this.body.x,
      this.body.y,
      this.body.z,
      queryPad + 0.4,
      this.nearbyNpcObstacles
    );
    let substeps = 0;
    while (this.vrStepAccumulator >= FIXED_VR_STEP && substeps < MAX_VR_SUBSTEPS) {
      this.vrPrevX = this.body.x;
      this.vrPrevY = this.body.y;
      this.vrPrevZ = this.body.z;

      const accel = isSwimming ? 5.5 : this.body.grounded ? 16.0 : 5.5;
      const blend = 1 - Math.exp(-accel * FIXED_VR_STEP);
      this.body.vx += (targetVx - this.body.vx) * blend;
      this.body.vz += (targetVz - this.body.vz) * blend;

      const localColliders = world.queryColliders(
        this.body.x - queryPad,
        this.body.x + queryPad,
        this.body.z - queryPad,
        this.body.z + queryPad,
        this.nearbyColliders
      );

      movePlayerCylinder(
        this.body,
        FIXED_VR_STEP,
        localColliders,
        world.bounds,
        world.getGroundHeight,
        vehicleObstacles,
        nearbyNpcs,
        swimTargetY
      );

      this.vrStepAccumulator -= FIXED_VR_STEP;
      substeps++;
    }

    const alpha = THREE.MathUtils.clamp(this.vrStepAccumulator / FIXED_VR_STEP, 0, 1);
    const interpX = this.vrPrevX + (this.body.x - this.vrPrevX) * alpha;
    const interpY = this.vrPrevY + (this.body.y - this.vrPrevY) * alpha;
    const interpZ = this.vrPrevZ + (this.body.z - this.vrPrevZ) * alpha;

    // Smooth discrete curb & stair step-ups (<= 0.28 m) without lagging jumps or teleports
    const yDelta = interpY - this.vrSmoothY;
    if (Math.abs(yDelta) > 0.85) {
      this.vrSmoothY = interpY;
    } else {
      const yFollowRate = this.body.grounded ? 24.0 : 42.0;
      this.vrSmoothY += yDelta * (1 - Math.exp(-yFollowRate * dt));
    }

    this.position.set(interpX, interpY, interpZ);
    this.avatar.root.position.copy(this.position);
    // Keep avatar facing the VR headset's look direction so reflections in Room 301 mirror turn with you!
    this.avatarYaw = headWorldYaw + Math.PI;
    this.avatar.root.rotation.y = this.avatarYaw;

    const hSpeed = Math.hypot(this.body.vx, this.body.vz);
    this.avatar.update(dt, hSpeed, this.body.grounded, 0, false, this.swimming);

    vrRig.position.set(interpX, this.vrSmoothY, interpZ);
    vrRig.rotation.y = this.yaw;
  }

  private updateCamera(dt: number, camera: THREE.PerspectiveCamera, world: World): void {
    const cosPitch = Math.cos(this.pitch);
    const lookDirX = -Math.sin(this.yaw) * cosPitch;
    const lookDirY = Math.sin(this.pitch);
    const lookDirZ = -Math.cos(this.yaw) * cosPitch;

    if (this.cameraMode === 'first') {
      const eyeHeight = this.seated
        ? SEATED_EYE_HEIGHT
        : this.swimming
          ? SWIM_EYE_HEIGHT
          : EYE_HEIGHT;
      const eyeY = this.swimming
        ? Math.max(this.body.y + eyeHeight, WATER_Y + 0.34)
        : this.body.y + eyeHeight;
      camera.position.set(this.body.x, eyeY, this.body.z);
      this.lookTarget.set(
        camera.position.x + lookDirX,
        camera.position.y + lookDirY,
        camera.position.z + lookDirZ
      );
      camera.lookAt(this.lookTarget);
      return;
    }

    // 3rd-Person orbit camera with data-driven indoor framing & wall/ceiling clip raycast
    const camZone = world.getCameraZone(this.body.x, this.body.y, this.body.z);
    const targetHeight = this.seated
      ? SEATED_THIRD_PERSON_HEIGHT
      : this.swimming
        ? SWIM_THIRD_PERSON_HEIGHT
        : camZone
          ? camZone.height
          : THIRD_PERSON_HEIGHT;
    const targetDist = this.seated
      ? SEATED_THIRD_PERSON_DISTANCE
      : camZone
        ? camZone.distance
        : THIRD_PERSON_DISTANCE;

    const blend = Math.min(1, dt * (camZone ? camZone.blendSpeed : 8.5));
    this.currentCamDist = THREE.MathUtils.lerp(this.currentCamDist, targetDist, blend);
    this.currentCamHeight = THREE.MathUtils.lerp(this.currentCamHeight, targetHeight, blend);

    const yLift = camZone ? camZone.yLift : 0.35;
    this.pivotPos.set(this.body.x, this.body.y + this.currentCamHeight, this.body.z);
    this.desiredCamPos.set(
      this.pivotPos.x - lookDirX * this.currentCamDist,
      this.pivotPos.y - lookDirY * this.currentCamDist + yLift,
      this.pivotPos.z - lookDirZ * this.currentCamDist
    );

    // Keep camera above ground & ocean surface, and strictly below low indoor ceilings/fixtures
    const groundAtCam = world.getGroundHeight(this.desiredCamPos.x, this.desiredCamPos.z);
    const minSurfaceY =
      world.getEra() === '1986' && groundAtCam < WATER_Y
        ? Math.max(groundAtCam + 0.45, WATER_Y + 0.48)
        : groundAtCam + 0.45;
    if (this.desiredCamPos.y < minSurfaceY) {
      this.desiredCamPos.y = minSurfaceY;
    }
    if (camZone && this.desiredCamPos.y > camZone.maxCamY) {
      this.desiredCamPos.y = camZone.maxCamY;
    }

    this.rayDir.subVectors(this.desiredCamPos, this.pivotPos);
    const fullDist = this.rayDir.length();
    if (fullDist > 0.01) {
      this.rayDir.divideScalar(fullDist);
      this.raycaster.set(this.pivotPos, this.rayDir);
      this.raycaster.near = 0.15;
      this.raycaster.far = fullDist;

      const candidateMeshes = world.queryCameraMeshes(
        this.pivotPos,
        this.desiredCamPos,
        this.nearbyCamMeshes
      );
      const hits = this.raycaster.intersectObjects(candidateMeshes as THREE.Object3D[], false);
      if (hits.length > 0) {
        const minDist = camZone ? camZone.minClipDist : 0.65;
        const pad = camZone ? camZone.clipPad : 0.3;
        const clippedDist = Math.max(minDist, hits[0].distance - pad);
        camera.position.copy(this.pivotPos).addScaledVector(this.rayDir, clippedDist);
      } else {
        camera.position.copy(this.desiredCamPos);
      }
    } else {
      camera.position.copy(this.desiredCamPos);
    }

    this.lookTarget.set(
      this.pivotPos.x + lookDirX * 8,
      this.pivotPos.y + lookDirY * 8 - 0.25,
      this.pivotPos.z + lookDirZ * 8
    );
    if (this.drunkness > 0.02) {
      this.lookTarget.x += Math.sin(this.drunkTime * 1.7) * this.drunkness * 0.55;
      this.lookTarget.y += Math.cos(this.drunkTime * 2.3) * this.drunkness * 0.28;
    }
    camera.lookAt(this.lookTarget);
    if (this.drunkness > 0.02) {
      camera.rotation.z += Math.sin(this.drunkTime * 1.45) * this.drunkness * 0.11;
    }
  }
}
