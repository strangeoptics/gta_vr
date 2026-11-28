import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import {
  BICYCLE_BB_Y,
  BICYCLE_BB_Z,
  BICYCLE_CRANK_RADIUS,
} from '../vehicles/BicycleBuilder';
import { buildHeroCharacterRig, type HeroCharacterRig } from './HeroAvatarRig';
import { attachSpacesuitToRig, type SpacesuitHandle } from './SpacesuitAttachment';
import {
  appearanceFromOutfit,
  buildWeaponMesh,
  type CharacterAppearance,
  type OutfitId,
  type WeaponId,
} from './PlayerLoadout';

/**
 * Procedural 1980s Miami protagonist avatar built on the dedicated HeroCharacterRig.
 * Supports live outfit presets, full Safe Space mirror customization, 3D equipped weapons
 * on the right hand, and multi-joint procedural locomotion (knees, elbows, torso twist,
 * turn banking, landing compression, and blazer tail secondary sway).
 */
export class PlayerAvatar {
  public readonly root: THREE.Group;

  private rig!: HeroCharacterRig;
  private spacesuit: SpacesuitHandle | null = null;
  private spacesuitEnabled = false;
  private appearance: CharacterAppearance;
  private weaponId: WeaponId = 'none';
  private weaponAnchor: THREE.Group | null = null;

  private walkCycle = 0;
  private swimCycle = 0;
  private idleTime = 0;
  private wasGrounded = true;
  private landingCompression = 0;
  private smoothedTurnRate = 0;
  private attackPulse = 0;
  private fireBurpTimer = 0;
  private zeroGPushOffPulse = 0;
  private carrying = false;
  private dancing = false;
  private danceBeatPhase = 0;
  private danceHype = 0;
  private aimPitch = 0;
  private aimYawOffset = 0;
  private vrPoseActive = false;
  private vrHeadPitch = 0;
  private vrHeadYawOff = 0;
  private vrLx = -0.26;
  private vrLy = 1.05;
  private vrLz = 0.25;
  private vrRx = 0.26;
  private vrRy = 1.05;
  private vrRz = 0.25;
  private activeEmote: 'none' | 'wave' | 'dance' | 'cheer' = 'none';
  private emoteTimer = 0;
  private knockbackTimer = 0;

  constructor(initialOutfit: OutfitId = 'ocean-classic', initialWeapon: WeaponId = 'none') {
    this.root = new THREE.Group();
    this.root.name = 'PlayerAvatar';
    this.appearance = appearanceFromOutfit(initialOutfit);
    this.weaponId = initialWeapon;
    this.rebuildRig();
  }

  public getOutfitId(): OutfitId {
    return this.appearance.presetId === 'custom' ? 'ocean-classic' : this.appearance.presetId;
  }

  public getAppearance(): CharacterAppearance {
    return { ...this.appearance };
  }

  public getWeaponId(): WeaponId {
    return this.weaponId;
  }

  public setOutfit(id: OutfitId): void {
    this.appearance = appearanceFromOutfit(id);
    this.rebuildRig();
  }

  public setAppearance(next: CharacterAppearance): void {
    this.appearance = { ...next };
    this.rebuildRig();
  }

  public patchAppearance(patch: Partial<CharacterAppearance>): void {
    this.appearance = {
      ...this.appearance,
      ...patch,
      presetId: patch.presetId ?? 'custom',
    };
    this.rebuildRig();
  }

  public setWeapon(id: WeaponId): void {
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.attachWeapon();
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setSpacesuit(enabled: boolean): void {
    this.spacesuitEnabled = enabled;
    this.spacesuit?.setVisible(enabled);
  }

  public hasSpacesuit(): boolean {
    return this.spacesuitEnabled;
  }

  /** Raises both arms into a forward carrying pose while holding a prop in desktop mode. */
  public setCarrying(carrying: boolean): void {
    this.carrying = carrying;
  }

  /** Enables procedural 80s nightclub dance animation synced to the active DJ track beat. */
  public setDancing(active: boolean, beatPhase: number, hype: number): void {
    this.dancing = active;
    this.danceBeatPhase = beatPhase;
    this.danceHype = hype;
  }

  /** Updates upper-body & weapon arm aim tracking (pitch in rad: +up/-down, yawOffset relative to body). */
  public setAimAngles(aimPitch: number, aimYawOffset = 0): void {
    this.aimPitch = THREE.MathUtils.clamp(aimPitch, -0.78, 0.78);
    this.aimYawOffset = THREE.MathUtils.clamp(aimYawOffset, -1.15, 1.15);
  }

  public getAimPitch(): number {
    return this.aimPitch;
  }

  public getAimYawOffset(): number {
    return this.aimYawOffset;
  }

  /** Drives head & both arms directly from a remote VR player's headset & controller offsets (in avatar local space). */
  public setVrHandTargets(
    active: boolean,
    headPitch = 0,
    headYawOff = 0,
    lx = -0.26,
    ly = 1.05,
    lz = 0.25,
    rx = 0.26,
    ry = 1.05,
    rz = 0.25
  ): void {
    this.vrPoseActive = active;
    if (!active) return;
    this.vrHeadPitch = THREE.MathUtils.clamp(headPitch, -1.0, 1.0);
    this.vrHeadYawOff = THREE.MathUtils.clamp(headYawOff, -1.3, 1.3);
    this.vrLx = lx;
    this.vrLy = ly;
    this.vrLz = lz;
    this.vrRx = rx;
    this.vrRy = ry;
    this.vrRz = rz;
  }

  /** Plays a brief comedic stumble/tumble animation when bumped by another player's vehicle. */
  public triggerKnockback(): void {
    this.knockbackTimer = 0.85;
  }

  /** Plays a short 3D social gesture ('wave', 'dance', 'cheer') on the avatar. */
  public triggerEmote(kind: 'wave' | 'dance' | 'cheer'): void {
    this.activeEmote = kind;
    this.emoteTimer = kind === 'dance' ? 4.5 : 2.8;
  }

  /** Triggers a brief recoil or melee swing animation on the right arm. */
  public triggerAttack(): void {
    this.attackPulse = 1.0;
  }

  /** Triggers a comical head-tilt fire-burp pose after eating Napalm Wings '86. */
  public triggerFireBurp(): void {
    this.fireBurpTimer = 1.1;
  }

  /** Triggers a brief Zero-G leg/arm extension when pushing off a station surface. */
  public triggerZeroGPushOff(): void {
    this.zeroGPushOffPulse = 1.0;
  }

  /** Returns the world position & forward direction of the avatar's mouth (for fire burp VFX). */
  public getMouthWorldPosition(outPos: THREE.Vector3, outDir?: THREE.Vector3): THREE.Vector3 {
    this.rig.head.updateWorldMatrix(true, false);
    outPos.set(0, 0.068, 0.145).applyMatrix4(this.rig.head.matrixWorld);
    if (outDir) {
      outDir.set(0, 0, 1).transformDirection(this.rig.head.matrixWorld).normalize();
    }
    return outPos;
  }

  /** Returns the exact world position of the equipped weapon's muzzle/tip. */
  public getMuzzleWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    if (this.weaponAnchor) {
      this.weaponAnchor.updateWorldMatrix(true, false);
      const tipY = this.weaponId === 'shotgun' ? 0.072 : this.weaponId === 'smg' ? 0.068 : 0.06;
      const tipZ =
        this.weaponId === 'shotgun'
          ? 0.73
          : this.weaponId === 'rifle'
            ? 0.66
            : this.weaponId === 'smg'
              ? 0.33
              : 0.23;
      out.set(0, tipY, tipZ).applyMatrix4(this.weaponAnchor.matrixWorld);
      return out;
    }
    out.copy(this.root.position);
    out.y += 1.35;
    return out;
  }

  private rebuildRig(): void {
    if (this.spacesuit) {
      this.spacesuit.dispose();
      this.spacesuit = null;
    }
    if (this.rig) {
      this.root.remove(this.rig.root);
      this.rig.dispose();
    }
    this.weaponAnchor = null;
    this.rig = buildHeroCharacterRig(this.appearance);
    this.spacesuit = attachSpacesuitToRig(this.rig);
    this.spacesuit.setVisible(this.spacesuitEnabled);
    this.root.add(this.rig.root);
    this.attachWeapon();
  }

  private attachWeapon(): void {
    if (this.weaponAnchor && this.weaponAnchor.parent) {
      this.weaponAnchor.parent.remove(this.weaponAnchor);
    }
    this.weaponAnchor = null;

    if (this.weaponId === 'none') return;

    const anchor = new THREE.Group();
    anchor.position.set(0, -0.045, 0.045);
    const mesh = buildWeaponMesh(this.weaponId);
    anchor.add(mesh);
    this.rig.rightHand.add(anchor);
    this.weaponAnchor = anchor;
  }

  /**
   * Animates the avatar seated on a 1980s Beach Cruiser saddle with exact 2-bone leg IK
   * tracking the rotating pedals, torso lean, sprint crouch, and handlebar steering reach.
   */
  public updateCycling(
    dt: number,
    crankAngle: number,
    steerAngle: number,
    speed: number,
    airborne: boolean,
    sprinting: boolean
  ): void {
    this.idleTime += dt;
    const k = Math.min(1, dt * 15);
    const {
      pelvis,
      torso,
      blazerTail,
      head,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
    } = this.rig;

    const standBoost = sprinting && Math.abs(speed) > 1.5 ? 1 : 0;
    const hipY = standBoost ? 0.945 + Math.abs(Math.sin(crankAngle)) * 0.022 : 0.895;
    const hipZ = standBoost ? -0.175 : -0.245;

    pelvis.position.x = THREE.MathUtils.lerp(
      pelvis.position.x,
      Math.sin(crankAngle) * (standBoost ? 0.025 : 0.01),
      k
    );
    pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, hipY, k);
    pelvis.position.z = THREE.MathUtils.lerp(pelvis.position.z, hipZ, k);
    pelvis.rotation.y = THREE.MathUtils.lerp(
      pelvis.rotation.y,
      -Math.sin(crankAngle) * 0.06,
      k
    );

    // Forward cruiser torso lean + subtle pedaling counter-twist
    const torsoLean = airborne ? 0.36 : standBoost ? 0.44 : 0.27;
    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoLean, k);
    torso.rotation.y = THREE.MathUtils.lerp(
      torso.rotation.y,
      Math.sin(crankAngle) * 0.05 + steerAngle * 0.14,
      k
    );
    torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, -steerAngle * 0.1, k);

    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -torsoLean * 0.72, k);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, steerAngle * 0.45, k);

    // 2-bone sagittal leg IK from hip (hipZ, hipY) to rotating left & right pedals
    const thighLen = 0.41;
    const shinLen = 0.462;
    const maxReach = thighLen + shinLen - 0.012;

    leftLeg.position.y = hipY;
    leftLeg.position.z = hipZ;
    rightLeg.position.y = hipY;
    rightLeg.position.z = hipZ;

    // Left pedal (-X) is at local +R at crankAngle = 0; Right pedal (+X) is 180 deg opposite (-R)
    const leftPedalY = BICYCLE_BB_Y - BICYCLE_CRANK_RADIUS * Math.sin(crankAngle);
    const leftPedalZ = BICYCLE_BB_Z + BICYCLE_CRANK_RADIUS * Math.cos(crankAngle);
    const rightPedalY = BICYCLE_BB_Y + BICYCLE_CRANK_RADIUS * Math.sin(crankAngle);
    const rightPedalZ = BICYCLE_BB_Z - BICYCLE_CRANK_RADIUS * Math.cos(crankAngle);

    const solveLegIk = (
      pedalZ: number,
      pedalY: number,
      hipNode: THREE.Group,
      shinNode: THREE.Group
    ): void => {
      const dz = pedalZ - hipZ;
      const dy = pedalY - hipY;
      const dist = THREE.MathUtils.clamp(Math.hypot(dz, dy), 0.24, maxReach);
      const cosKnee = THREE.MathUtils.clamp(
        (dist * dist - thighLen * thighLen - shinLen * shinLen) / (2 * thighLen * shinLen),
        -0.99,
        0.99
      );
      const kneeBend = Math.acos(cosKnee);
      const alpha = Math.atan2(dz, -dy);
      const beta = Math.atan2(
        shinLen * Math.sin(kneeBend),
        thighLen + shinLen * Math.cos(kneeBend)
      );
      hipNode.rotation.x = -(alpha + beta);
      shinNode.rotation.x = kneeBend;
    };

    solveLegIk(leftPedalZ, leftPedalY, leftLeg, leftShin);
    solveLegIk(rightPedalZ, rightPedalY, rightLeg, rightShin);

    // Arms reaching forward & slightly outward to the gullwing cruiser handlebar grips, shifting with steering
    const steerArmDelta = steerAngle * 0.26;
    leftArm.rotation.x = THREE.MathUtils.lerp(
      leftArm.rotation.x,
      -0.88 + steerArmDelta - standBoost * 0.12,
      k
    );
    rightArm.rotation.x = THREE.MathUtils.lerp(
      rightArm.rotation.x,
      -0.88 - steerArmDelta - standBoost * 0.12,
      k
    );
    leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.18, k);
    rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.18, k);

    leftForearm.rotation.x = THREE.MathUtils.lerp(
      leftForearm.rotation.x,
      -0.58 - steerArmDelta * 0.7,
      k
    );
    rightForearm.rotation.x = THREE.MathUtils.lerp(
      rightForearm.rotation.x,
      -0.58 + steerArmDelta * 0.7,
      k
    );

    blazerTail.rotation.x = THREE.MathUtils.lerp(
      blazerTail.rotation.x,
      0.24 + Math.min(0.22, Math.abs(speed) * 0.018),
      k
    );
  }

  /**
   * Animates an authentic microgravity EVA posture (NASA EMU / MMU):
   * neutral slightly-flexed floating legs, hands poised on waist-level thruster controls,
   * subtle body tilt into RCS thruster acceleration, and brief surface push-off extension.
   * No swimming motions!
   */
  public updateZeroG(
    dt: number,
    localRight: number,
    localUp: number,
    localForward: number,
    turnRate = 0
  ): void {
    this.idleTime += dt;
    this.zeroGPushOffPulse = Math.max(0, this.zeroGPushOffPulse - dt * 2.4);
    this.smoothedTurnRate = THREE.MathUtils.lerp(
      this.smoothedTurnRate,
      THREE.MathUtils.clamp(turnRate, -2.5, 2.5),
      Math.min(1, dt * 8)
    );

    const k = Math.min(1, dt * 6.5);
    const drift = Math.sin(this.idleTime * 1.15);
    const drift2 = Math.cos(this.idleTime * 0.82);
    const pushKick = Math.sin(this.zeroGPushOffPulse * Math.PI);

    const {
      pelvis,
      torso,
      blazerTail,
      head,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
    } = this.rig;

    const floatY = 0.94 + drift * 0.035;
    pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, floatY, k);
    pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, drift2 * 0.015, k);
    pelvis.position.z = THREE.MathUtils.lerp(pelvis.position.z, 0, k);
    pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, drift2 * 0.04, k);

    // Subtle torso pitch/roll response to cold-gas RCS thrust (upright microgravity float, not prone swimming)
    const targetPitch = 0.08 + localForward * 0.16 - localUp * 0.07 + drift * 0.025;
    const targetRoll = -localRight * 0.14 - this.smoothedTurnRate * 0.04 + drift2 * 0.02;
    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, targetPitch, k);
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, -localRight * 0.08, k);
    torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, targetRoll, k);

    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -targetPitch * 0.55, k);
    head.rotation.y = THREE.MathUtils.lerp(
      head.rotation.y,
      this.smoothedTurnRate * 0.14 + drift2 * 0.05,
      k
    );

    // Relaxed microgravity arms poised near waist/chest MMU thruster hand-controllers
    // (brief outward brace/push-off extension when pushing off station hull)
    const armFwd = -0.46 - pushKick * 0.32 + drift * 0.04;
    const armOut = 0.24 + pushKick * 0.18 + Math.abs(localRight) * 0.08;
    const elbowBend = -0.78 + pushKick * 0.36 + drift2 * 0.04;
    leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, armFwd + localForward * 0.08, k);
    rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, armFwd - localForward * 0.06, k);
    leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, armOut, k);
    rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -armOut, k);
    leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, elbowBend, k);
    rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, elbowBend, k);

    // Neutral microgravity legs: relaxed slight hip/knee bend, extending cleanly during a surface push-off
    leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, floatY, k);
    leftLeg.position.z = THREE.MathUtils.lerp(leftLeg.position.z, 0, k);
    rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, floatY, k);
    rightLeg.position.z = THREE.MathUtils.lerp(rightLeg.position.z, 0, k);

    const legTrail = localForward * 0.16 - localUp * 0.08;
    leftLeg.rotation.x = THREE.MathUtils.lerp(
      leftLeg.rotation.x,
      -0.22 + legTrail + pushKick * 0.34 + drift * 0.04,
      k
    );
    rightLeg.rotation.x = THREE.MathUtils.lerp(
      rightLeg.rotation.x,
      -0.14 + legTrail + pushKick * 0.30 - drift * 0.04,
      k
    );
    leftShin.rotation.x = THREE.MathUtils.lerp(
      leftShin.rotation.x,
      Math.max(0.06, 0.44 - pushKick * 0.32 + drift2 * 0.05),
      k
    );
    rightShin.rotation.x = THREE.MathUtils.lerp(
      rightShin.rotation.x,
      Math.max(0.06, 0.36 - pushKick * 0.28 - drift2 * 0.05),
      k
    );
    blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.12, k);

    // Fire visible cold-gas RCS micro-thruster plumes on the PLSS backpack
    this.spacesuit?.updateThrusters(localRight, localUp, localForward, dt);
  }

  public update(
    dt: number,
    horizontalSpeed: number,
    grounded: boolean,
    turnRate = 0,
    seated = false,
    swimming = false
  ): void {
    this.idleTime += dt;
    this.spacesuit?.updateThrusters(0, 0, 0, dt);

    // Trigger subtle knee landing compression when touching down
    if (grounded && !this.wasGrounded) {
      this.landingCompression = 1.0;
    }
    this.wasGrounded = grounded;
    this.landingCompression = Math.max(0, this.landingCompression - dt * 5.5);
    this.attackPulse = Math.max(0, this.attackPulse - dt * 5.8);
    this.fireBurpTimer = Math.max(0, this.fireBurpTimer - dt);
    this.knockbackTimer = Math.max(0, this.knockbackTimer - dt);
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      if (this.emoteTimer <= 0) {
        this.activeEmote = 'none';
      }
    }

    this.smoothedTurnRate = THREE.MathUtils.lerp(
      this.smoothedTurnRate,
      THREE.MathUtils.clamp(turnRate, -2.5, 2.5),
      Math.min(1, dt * 10)
    );

    const moveFactor = Math.min(1, horizontalSpeed / 6.5);
    const sprintFactor = THREE.MathUtils.clamp((horizontalSpeed - 5.6) / 3.8, 0, 1);
    const hasWeapon = this.weaponId !== 'none';

    const {
      pelvis,
      torso,
      blazerTail,
      head,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
    } = this.rig;

    const landSquash = this.landingCompression * 0.085;
    const blend = Math.min(1, dt * 11);

    if ((this.dancing || this.activeEmote === 'dance') && !seated && !swimming && horizontalSpeed < 1.2) {
      const k = Math.min(1, dt * 14);
      const beat = this.dancing ? this.danceBeatPhase : (this.idleTime * 2.1) % 1;
      const hype = this.dancing ? this.danceHype : 0.78;
      const ang = beat * Math.PI * 2;
      const halfAng = this.idleTime * 3.2;
      const energy = 1 + hype * 0.45;
      const bounce = Math.abs(Math.sin(ang)) * 0.065 * energy;

      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.91 - bounce, k);
      pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, Math.sin(halfAng) * 0.08 * energy, k);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, Math.sin(halfAng) * 0.16 * energy, k);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, Math.cos(halfAng) * 0.24 * energy, k);
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.05 + bounce * 0.7, k);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, Math.sin(ang) * 0.18, k);
      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, Math.sin(halfAng * 0.7) * 0.22, k);

      const armLift = this.danceHype > 0.55 ? -2.05 : -1.15;
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, armLift + Math.sin(ang) * 0.42 * energy, k);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, armLift - Math.sin(ang) * 0.42 * energy, k);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.28 + Math.cos(halfAng) * 0.18, k);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.28 - Math.cos(halfAng) * 0.18, k);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.85 + Math.sin(ang) * 0.3, k);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.85 - Math.sin(ang) * 0.3, k);

      const kneeBend = bounce * 3.8;
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -kneeBend + Math.sin(halfAng) * 0.12, k);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -kneeBend - Math.sin(halfAng) * 0.12, k);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, kneeBend * 1.6, k);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, kneeBend * 1.6, k);
      blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.14 + bounce * 1.4, k);
      return;
    }

    if (seated) {
      // Relaxed seated bench pose: hips & thighs flush on wooden slats, sneakers grounded, leaning into backrest
      const k = Math.min(1, dt * 10);
      const breathe = Math.sin(this.idleTime * 1.9);
      const sway = Math.sin(this.idleTime * 0.65);
      const headLook = Math.sin(this.idleTime * 0.45) * 0.18;

      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.55 + breathe * 0.005, k);
      pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, 0, k);
      pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, 0, k);

      leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, 0.55, k);
      rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, 0.55, k);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -1.48, k);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -1.44, k);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 1.44, k);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 1.38, k);

      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -0.14 + breathe * 0.012, k);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, sway * 0.02, k);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, 0, k);

      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.44 + breathe * 0.015, k);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.14, k);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.68, k);

      rightArm.rotation.x = THREE.MathUtils.lerp(
        rightArm.rotation.x,
        (hasWeapon ? -0.38 : -0.42) + breathe * 0.015,
        k
      );
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.14, k);
      rightForearm.rotation.x = THREE.MathUtils.lerp(
        rightForearm.rotation.x,
        hasWeapon ? -0.62 : -0.66,
        k
      );

      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, headLook, k);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, 0.04 + breathe * 0.014, k);
      blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.28, k);
      return;
    }

    if (swimming) {
      const k = Math.min(1, dt * 8.5);
      if (horizontalSpeed > 0.35) {
        // Freestyle crawl stroke (Kraulschwimmen): prone horizontal torso, alternating overhead arms & flutter kicks
        const strokeRate = 4.2 + horizontalSpeed * 0.85;
        this.swimCycle = (this.swimCycle + dt * strokeRate) % (Math.PI * 2);
        const s = Math.sin(this.swimCycle);
        const kick = Math.sin(this.swimCycle * 2.0);

        const bodyY = 1.02 + Math.sin(this.swimCycle * 2.0) * 0.025;
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, bodyY, k);
        pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, 0, k);
        pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, -s * 0.14, k);

        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 1.24, k);
        torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, s * 0.16, k);
        torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, s * 0.24, k);

        head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.92, k);
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, -s * 0.16, k);

        // Continuous alternating overhead arm stroke (exit -> lift over water -> reach forward -> pull underwater)
        const leftPhase = this.swimCycle;
        const rightPhase = (this.swimCycle + Math.PI) % (Math.PI * 2);
        const leftDiff = wrapAngle(leftPhase - leftArm.rotation.x);
        const rightDiff = wrapAngle(rightPhase - rightArm.rotation.x);
        leftArm.rotation.x = wrapAngle(leftArm.rotation.x + leftDiff * Math.min(1, dt * 14));
        rightArm.rotation.x = wrapAngle(rightArm.rotation.x + rightDiff * Math.min(1, dt * 14));

        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.28 + Math.max(0, Math.sin(leftPhase)) * 0.2, k);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.28 - Math.max(0, Math.sin(rightPhase)) * 0.2, k);

        // Bend elbow during above-water recovery & mid-pull
        const leftElbow = -(0.35 + Math.abs(Math.sin(leftPhase)) * 0.62);
        const rightElbow = -(0.35 + Math.abs(Math.sin(rightPhase)) * 0.62);
        leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, leftElbow, k);
        rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, rightElbow, k);

        // Trailing horizontal flutter kick
        leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, bodyY, k);
        rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, bodyY, k);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 1.38 + kick * 0.32, k);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 1.38 - kick * 0.32, k);
        leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.18 + Math.max(0, -kick) * 0.36, k);
        rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.18 + Math.max(0, kick) * 0.36, k);

        blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.25 + Math.abs(s) * 0.1, k);
      } else {
        // Treading water (Wassertreten): upright float, rhythmic sculling arms & cycling kicks
        this.swimCycle = (this.swimCycle + dt * 3.1) % (Math.PI * 2);
        const s = Math.sin(this.swimCycle);
        const c = Math.cos(this.swimCycle);
        const bobY = 0.96 + Math.sin(this.idleTime * 2.4) * 0.04;

        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, bobY, k);
        pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, 0, k);
        pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, 0, k);

        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.22 + s * 0.04, k);
        torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, k);
        torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, 0, k);

        head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.14, k);
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, Math.sin(this.idleTime * 0.6) * 0.18, k);

        // Symmetrical breaststroke-style sculling hands
        leftArm.rotation.x = wrapAngle(leftArm.rotation.x + wrapAngle(-0.55 + c * 0.28 - leftArm.rotation.x) * k);
        rightArm.rotation.x = wrapAngle(rightArm.rotation.x + wrapAngle(-0.55 + c * 0.28 - rightArm.rotation.x) * k);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.62 + s * 0.32, k);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.62 - s * 0.32, k);
        leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.78 + s * 0.22, k);
        rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.78 + s * 0.22, k);

        // Gentle cycling tread-water legs
        leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, bobY, k);
        rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, bobY, k);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.25 + s * 0.35, k);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -0.25 - s * 0.35, k);
        leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.72 + c * 0.28, k);
        rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.72 - c * 0.28, k);

        blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.16, k);
      }
      return;
    }

    // Restore standing hip heights & neutral cycling Z-offsets whenever not seated or swimming
    pelvis.position.z = THREE.MathUtils.lerp(pelvis.position.z, 0, blend);
    leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, 0.9, blend);
    leftLeg.position.z = THREE.MathUtils.lerp(leftLeg.position.z, 0, blend);
    rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, 0.9, blend);
    rightLeg.position.z = THREE.MathUtils.lerp(rightLeg.position.z, 0, blend);

    if (grounded && horizontalSpeed > 0.25) {
      this.walkCycle += dt * (4.9 + horizontalSpeed * 1.05);
      const s = Math.sin(this.walkCycle);
      const c = Math.cos(this.walkCycle);

      // Thigh swing (larger stride when sprinting)
      const strideAmp = 0.5 + moveFactor * 0.28 + sprintFactor * 0.22;
      const leftHipX = s * strideAmp;
      const rightHipX = -s * strideAmp;
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, leftHipX, blend);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, rightHipX, blend);

      // Realistic knee bend (bends backward during leg lift / recovery phase)
      const kneeAmp = 0.45 + moveFactor * 0.35 + sprintFactor * 0.38;
      const leftKnee = Math.max(0.05, -Math.sin(this.walkCycle - 0.65) * kneeAmp) + landSquash * 2.2;
      const rightKnee = Math.max(0.05, Math.sin(this.walkCycle - 0.65) * kneeAmp) + landSquash * 2.2;
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, leftKnee, blend);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, rightKnee, blend);

      // Pelvis bounce, subtle lateral weight shift & counter-rotation
      const bounce = Math.abs(c) * (0.032 + sprintFactor * 0.025) * moveFactor;
      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.9 + bounce - landSquash, blend);
      pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, s * 0.018 * moveFactor, blend);
      pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, -s * 0.1 * moveFactor, blend);

      // Torso forward lean, counter-twist & banking into turns
      const leanForward = 0.05 * moveFactor + 0.1 * sprintFactor + landSquash * 0.8;
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, leanForward, blend);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, s * 0.14 * moveFactor, blend);
      torso.rotation.z = THREE.MathUtils.lerp(
        torso.rotation.z,
        -this.smoothedTurnRate * 0.08 * moveFactor,
        blend
      );

      // Arms + elbow bend (relaxed when walking, athletic pump when sprinting)
      const armAmp = 0.48 + moveFactor * 0.28 + sprintFactor * 0.24;
      const leftArmX = -s * armAmp;
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, leftArmX, blend);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.08 + sprintFactor * 0.06, blend);
      const leftElbow = -(0.22 + sprintFactor * 0.62 + Math.max(0, -s) * 0.32);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, leftElbow, blend);

      if (hasWeapon) {
        const kick = this.weaponId === 'bat' ? -this.attackPulse * 1.15 : -this.attackPulse * 0.42;
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.35 + s * 0.14 + kick, blend);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.06, blend);
        rightForearm.rotation.x = THREE.MathUtils.lerp(
          rightForearm.rotation.x,
          -0.62 - this.attackPulse * 0.25,
          blend
        );
      } else {
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, s * armAmp, blend);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.08 - sprintFactor * 0.06, blend);
        const rightElbow = -(0.22 + sprintFactor * 0.62 + Math.max(0, s) * 0.32);
        rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, rightElbow, blend);
      }

      // Head stabilization + subtle turn look-ahead
      head.rotation.y = THREE.MathUtils.lerp(
        head.rotation.y,
        -s * 0.05 * moveFactor + this.smoothedTurnRate * 0.12,
        blend
      );
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -leanForward * 0.45, blend);

      // Subtle blazer tail secondary sway
      blazerTail.rotation.x = THREE.MathUtils.lerp(
        blazerTail.rotation.x,
        0.08 * moveFactor + 0.1 * sprintFactor + Math.abs(s) * 0.05,
        blend
      );
    } else if (!grounded) {
      // Mid-air athletic jump pose
      const airBlend = Math.min(1, dt * 8);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.42, airBlend);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.72, airBlend);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0.24, airBlend);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.34, airBlend);

      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.52, airBlend);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.24, airBlend);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.55, airBlend);

      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, hasWeapon ? -0.58 : -0.35, airBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.2, airBlend);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.68, airBlend);

      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.9, airBlend);
      pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, 0, airBlend);
      pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, 0, airBlend);
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.09, airBlend);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, airBlend);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, 0, airBlend);
      blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.22, airBlend);
    } else {
      // Alive idle stance (breathing, gentle weight shift, subtle head scan, relaxed elbows)
      const k = Math.min(1, dt * 8);
      const breathe = Math.sin(this.idleTime * 2.1);
      const sway = Math.sin(this.idleTime * 0.85);
      const headLook = Math.sin(this.idleTime * 0.55) * 0.14;

      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.02 - landSquash * 1.4, k);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0.02 - landSquash * 1.4, k);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.04 + landSquash * 2.8, k);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.04 + landSquash * 2.8, k);

      pelvis.position.y = THREE.MathUtils.lerp(
        pelvis.position.y,
        0.9 + breathe * 0.008 - landSquash,
        k
      );
      pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, sway * 0.008, k);
      pelvis.rotation.y = THREE.MathUtils.lerp(pelvis.rotation.y, sway * 0.03, k);

      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, breathe * 0.014 + landSquash * 0.7, k);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, -sway * 0.025, k);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, 0, k);

      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0.03 + breathe * 0.025, k);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.08 + breathe * 0.015, k);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.18, k);

      if (hasWeapon) {
        const kick = this.weaponId === 'bat' ? -this.attackPulse * 1.15 : -this.attackPulse * 0.45;
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.32 + breathe * 0.02 + kick, k);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.06, k);
        rightForearm.rotation.x = THREE.MathUtils.lerp(
          rightForearm.rotation.x,
          -0.62 - this.attackPulse * 0.28,
          k
        );
      } else {
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.02 - breathe * 0.025, k);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.08 - breathe * 0.015, k);
        rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.18, k);
      }

      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, headLook, k);
      const burpPitch = this.fireBurpTimer > 0 ? -Math.sin((this.fireBurpTimer / 1.1) * Math.PI) * 0.24 : 0;
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, breathe * 0.018 + burpPitch, k);
      blazerTail.rotation.x = THREE.MathUtils.lerp(blazerTail.rotation.x, 0.01 + breathe * 0.012, k);
    }

    // Override head & both arms when driven by live WebXR / Meta Quest 3 tracking
    if (this.vrPoseActive && !seated && !swimming) {
      const vrBlend = Math.min(1, dt * 18);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -this.vrHeadPitch, vrBlend);
      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, this.vrHeadYawOff, vrBlend);

      const solveVrArm = (
        arm: THREE.Group,
        forearm: THREE.Group,
        shoulderX: number,
        tx: number,
        ty: number,
        tz: number
      ): void => {
        const dx = tx - shoulderX;
        const dy = ty - 1.42; // shoulder height in avatar space
        const dz = tz;
        const horiz = Math.hypot(dx, dz);
        const dist = Math.hypot(dx, dy, dz);
        // Pitch arm from hanging (-Y) toward (dy, horiz)
        const targetPitchX = -Math.atan2(horiz, -dy);
        const targetYawY = horiz > 0.04 ? Math.atan2(dx, Math.max(0.05, dz)) : 0;
        // Bend elbow naturally when hand is closer than full ~0.62 m reach
        const reachRatio = THREE.MathUtils.clamp(dist / 0.62, 0.28, 1.0);
        const elbowBend = -(1 - reachRatio) * 1.65;
        arm.rotation.x = THREE.MathUtils.lerp(arm.rotation.x, targetPitchX - elbowBend * 0.45, vrBlend);
        arm.rotation.y = THREE.MathUtils.lerp(arm.rotation.y, THREE.MathUtils.clamp(targetYawY, -0.95, 0.95), vrBlend);
        arm.rotation.z = THREE.MathUtils.lerp(
          arm.rotation.z,
          THREE.MathUtils.clamp(dx * 0.85, -0.75, 0.75),
          vrBlend
        );
        forearm.rotation.x = THREE.MathUtils.lerp(forearm.rotation.x, elbowBend, vrBlend);
      };

      solveVrArm(leftArm, leftForearm, -0.22, this.vrLx, this.vrLy, this.vrLz);
      solveVrArm(rightArm, rightForearm, 0.22, this.vrRx, this.vrRy, this.vrRz);
      if (this.weaponAnchor && this.weaponId !== 'none' && this.weaponId !== 'bat') {
        const chainPitchX = torso.rotation.x + rightArm.rotation.x + rightForearm.rotation.x;
        this.weaponAnchor.rotation.x = -chainPitchX - this.vrHeadPitch;
      }
      return;
    }

    // Override upper body, head & arms into realistic weapon-aiming pose when holding a firearm
    const hasRangedWeapon = hasWeapon && this.weaponId !== 'bat';
    if (hasRangedWeapon && !seated && !swimming && !this.dancing) {
      const aimBlend = Math.min(1, dt * 16);
      const isTwoHanded = this.weaponId === 'shotgun' || this.weaponId === 'rifle';
      const pitch = this.aimPitch;
      const yawOff = this.aimYawOffset;
      const recoil = this.attackPulse;
      const walkBob = Math.sin(this.walkCycle * 2) * 0.025 * moveFactor;

      // Subtle torso twist & pitch toward aim line
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, yawOff * 0.52, aimBlend);
      torso.rotation.x = THREE.MathUtils.lerp(
        torso.rotation.x,
        -pitch * 0.2 + 0.04 * moveFactor,
        aimBlend
      );

      // Head tracks sight line cleanly
      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, yawOff * 0.45, aimBlend);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -pitch * 0.52, aimBlend);

      // Primary right arm & forearm aim directly along pitch + horizontal yaw offset + shot recoil
      const shoulderPitch = -1.42 - pitch * 0.88 - recoil * (isTwoHanded ? 0.16 : 0.24) + walkBob;
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, shoulderPitch, aimBlend);
      rightArm.rotation.y = THREE.MathUtils.lerp(rightArm.rotation.y, yawOff * 0.35, aimBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(
        rightArm.rotation.z,
        isTwoHanded ? -0.14 : -0.06,
        aimBlend
      );
      rightForearm.rotation.x = THREE.MathUtils.lerp(
        rightForearm.rotation.x,
        (isTwoHanded ? -0.18 : -0.1) - recoil * 0.22,
        aimBlend
      );

      // Support left arm stabilizes rifles/shotguns (and provides a tactical off-hand brace for pistols/SMGs)
      const supportShoulderX = (isTwoHanded ? -1.32 : -1.24) - pitch * 0.85 - recoil * 0.12 + walkBob;
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, supportShoulderX, aimBlend);
      leftArm.rotation.y = THREE.MathUtils.lerp(leftArm.rotation.y, yawOff * 0.32, aimBlend);
      leftArm.rotation.z = THREE.MathUtils.lerp(
        leftArm.rotation.z,
        isTwoHanded ? -0.42 : -0.34,
        aimBlend
      );
      leftForearm.rotation.x = THREE.MathUtils.lerp(
        leftForearm.rotation.x,
        isTwoHanded ? -0.44 : -0.52,
        aimBlend
      );

      // Counter-rotate weapon wrist pitch so the +Z barrel aligns EXACTLY with the aim line (not straight up!)
      if (this.weaponAnchor) {
        const armChainPitchX = torso.rotation.x + rightArm.rotation.x + rightForearm.rotation.x;
        this.weaponAnchor.rotation.x = -armChainPitchX - pitch - recoil * 0.14;
      }
    } else if (this.weaponAnchor) {
      this.weaponAnchor.rotation.x = THREE.MathUtils.lerp(
        this.weaponAnchor.rotation.x,
        0,
        Math.min(1, dt * 12)
      );
    }

    // Override pose for comedic vehicle-bump tumble/stumble recovery
    if (this.knockbackTimer > 0 && !seated) {
      const u = this.knockbackTimer / 0.85; // 1 -> 0
      const flail = Math.sin(this.idleTime * 18) * 0.45 * u;
      const kbBlend = Math.min(1, dt * 18);
      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.9 - 0.14 * u, kbBlend);
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -0.65 * u, kbBlend);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, flail * 0.5, kbBlend);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, 0.38 * u, kbBlend);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -2.1 * u + flail, kbBlend);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.65 * u, kbBlend);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -2.1 * u - flail, kbBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.65 * u, kbBlend);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.55 * u, kbBlend);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0.45 * u, kbBlend);
    }

    // Override arms & head for social quick-emotes (/winken, /jubeln)
    if (this.activeEmote === 'wave' && !seated && !swimming) {
      const emBlend = Math.min(1, dt * 14);
      const waveOsc = Math.sin(this.idleTime * 10.5);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -2.55, emBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.45 + waveOsc * 0.28, emBlend);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.35 + waveOsc * 0.18, emBlend);
      head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, 0.1 * waveOsc, emBlend);
    } else if (this.activeEmote === 'cheer' && !seated && !swimming) {
      const emBlend = Math.min(1, dt * 14);
      const pump = Math.abs(Math.sin(this.idleTime * 8.0));
      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.91 + pump * 0.06, emBlend);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -2.75 - pump * 0.18, emBlend);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.38, emBlend);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.22, emBlend);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -2.75 - pump * 0.18, emBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.38, emBlend);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.22, emBlend);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.18, emBlend);
    }

    // Override both arms into a natural two-handed carrying pose when holding a prop unarmed
    if (this.carrying && !hasWeapon) {
      const carryBlend = Math.min(1, dt * 12);
      const bob = Math.sin(this.walkCycle * 2) * 0.03 * moveFactor;
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.74 + bob, carryBlend);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, -0.14, carryBlend);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.68, carryBlend);

      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.74 + bob, carryBlend);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, 0.14, carryBlend);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.68, carryBlend);
    }
  }
}
