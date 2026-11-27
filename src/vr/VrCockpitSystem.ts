import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import type { TimeEra } from '../types';
import { createCanvas } from '../world/kit/MaterialLibrary';

/** Driver eye distance behind the steering-wheel center (meters). */
export const VR_EYE_BEHIND_COCKPIT = 0.42;
/** Driver eye height above the steering-wheel center (meters). */
export const VR_EYE_ABOVE_COCKPIT = 0.36;

export type VrCockpitVariant = 'none' | 'standard' | 'kitt' | 'delorean' | 'police' | 'vessel';

export type VrCockpitButtonId =
  | 'radio'
  | 'seat'
  | 'turbo'
  | 'kitt_ai'
  | 'time_circuits'
  | 'siren'
  | 'horn';

export interface VrCockpitUpdateInput {
  dt: number;
  elapsed: number;
  variant: VrCockpitVariant;
  speedKmh: number;
  health: number;
  /** Current normalized vehicle steer/rudder angle in [-1, 1] (+1 = left, -1 = right). */
  vehicleSteerNorm: number;
  musicEnabled: boolean;
  sirenOn: boolean;
  kittSpeaking: boolean;
  kittBoostReady: boolean;
  deloreanTimeJumpReady: boolean;
  deloreanEra: TimeEra;
  leftGripSpace: THREE.Object3D;
  rightGripSpace: THREE.Object3D;
  leftGripDown: boolean;
  rightGripDown: boolean;
  leftTipWorld: THREE.Vector3;
  rightTipWorld: THREE.Vector3;
  /** World-space position of the steering-wheel center bolted inside the active vehicle/vessel. */
  cockpitWorldPos: THREE.Vector3;
  /** Vehicle/vessel world yaw (radians, +Z forward). */
  vehicleYaw: number;
  /** Vehicle pitch (radians, optional). */
  vehiclePitch?: number;
  pulseHaptics: (hand: 'left' | 'right', intensity: number, durationMs: number) => void;
}

export interface VrCockpitFrameResult {
  active: boolean;
  /** Proportional steering value in [-1, 1] (+1 = left, -1 = right) when grabbing the wheel, else undefined. */
  steerAnalog: number | undefined;
  leftHandOnWheel: boolean;
  rightHandOnWheel: boolean;
  anyHandNearWheel: boolean;
}

export interface VrCockpitCallbacks {
  onButtonPress: (button: VrCockpitButtonId) => void;
}

interface WheelHandGrabState {
  grabbing: boolean;
  prevAngle: number;
  prevGripDown: boolean;
}

interface DashButtonSpec {
  id: VrCockpitButtonId;
  label: string;
  accentHex: number;
  accentCss: string;
}

interface DashButtonSlot {
  readonly group: THREE.Group;
  readonly capMesh: THREE.Mesh;
  readonly capMat: THREE.MeshStandardMaterial;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  spec: DashButtonSpec | null;
  pressAnim: number;
  cooldown: number;
  leftInside: boolean;
  rightInside: boolean;
}

const WHEEL_CENTER_LOCAL_Y = 0;
const WHEEL_CENTER_LOCAL_Z = 0;
const WHEEL_TILT_X = 0.38; // Tilted ~22 deg toward the driver
const CAR_WHEEL_RADIUS = 0.175;
const VESSEL_WHEEL_RADIUS = 0.21;
const WHEEL_GRAB_PAD = 0.15;
const CAR_MAX_WHEEL_RAD = THREE.MathUtils.degToRad(390);
const VESSEL_MAX_WHEEL_RAD = THREE.MathUtils.degToRad(520);
const BUTTON_TOUCH_RADIUS = 0.048;
const BUTTON_COOLDOWN_SEC = 0.36;

const BTN_RADIO: DashButtonSpec = {
  id: 'radio',
  label: 'RADIO',
  accentHex: 0x2cf6ff,
  accentCss: '#2cf6ff',
};
const BTN_SEAT: DashButtonSpec = {
  id: 'seat',
  label: 'SITZ',
  accentHex: 0xa78bfa,
  accentCss: '#a78bfa',
};
const BTN_TURBO: DashButtonSpec = {
  id: 'turbo',
  label: 'TURBO',
  accentHex: 0xff3e9d,
  accentCss: '#ff3e9d',
};
const BTN_KITT_AI: DashButtonSpec = {
  id: 'kitt_ai',
  label: 'K.I.T.T.',
  accentHex: 0xff2a2a,
  accentCss: '#ff3b3b',
};
const BTN_TIME_CIRCUITS: DashButtonSpec = {
  id: 'time_circuits',
  label: '88 MPH',
  accentHex: 0x38bdf8,
  accentCss: '#38bdf8',
};
const BTN_SIREN: DashButtonSpec = {
  id: 'siren',
  label: 'SIRENE',
  accentHex: 0x3b82f6,
  accentCss: '#3b82f6',
};
const BTN_HORN: DashButtonSpec = {
  id: 'horn',
  label: 'HORN',
  accentHex: 0xfacc15,
  accentCss: '#facc15',
};

/**
 * Shared procedural WebXR Cockpit Rig for PALM CITY '86.
 *
 * Attached to `vr.cameraRig` and shown ONLY while driving/piloting in VR (0 draw calls on desktop/on foot,
 * 0 Three.js lights, 0 hot-loop allocations). Provides:
 * - Physical 1- or 2-handed grabbable steering wheel / K.I.T.T. gullwing yoke / ship's helm wheel
 * - Tactile fingertip-pressable 3D dashboard switches (Radio, Seat Calibration, Turbo Boost, K.I.T.T. AI,
 *   DeLorean Time Circuits, Police Siren, Ship Horn) with haptic feedback
 * - Dirty-checked retro digital instrument cluster + K.I.T.T. voicebox equalizer + DeLorean Time Circuits display
 */
export class VrCockpitSystem {
  public readonly root = new THREE.Group();

  private readonly callbacks: VrCockpitCallbacks;
  private readonly wheelMount = new THREE.Group();
  private readonly wheelPivot = new THREE.Group();
  private readonly carWheelGroup = new THREE.Group();
  private readonly kittWheelGroup = new THREE.Group();
  private readonly vesselWheelGroup = new THREE.Group();
  private readonly hoverRing: THREE.Mesh;
  private readonly hoverRingMat: THREE.MeshBasicMaterial;

  private readonly dashConsoleGroup = new THREE.Group();
  private readonly kittVoiceboxGroup = new THREE.Group();
  private readonly kittVoiceLeds: THREE.MeshStandardMaterial[] = [];
  private readonly deloreanCircuitsGroup = new THREE.Group();
  private readonly deloreanCircuitsCanvas: HTMLCanvasElement;
  private readonly deloreanCircuitsCtx: CanvasRenderingContext2D;
  private readonly deloreanCircuitsTex: THREE.CanvasTexture;
  private lastDeloreanKey = '';

  private readonly clusterCanvas: HTMLCanvasElement;
  private readonly clusterCtx: CanvasRenderingContext2D;
  private readonly clusterTex: THREE.CanvasTexture;
  private lastClusterKey = '';

  private readonly buttonsGroup = new THREE.Group();
  private readonly buttonSlots: DashButtonSlot[] = [];

  private activeVariant: VrCockpitVariant = 'none';
  private wheelAngle = 0;
  private prevWheelAngle = 0;
  private hitFullLockHaptic = false;

  private readonly leftGrab: WheelHandGrabState = {
    grabbing: false,
    prevAngle: 0,
    prevGripDown: false,
  };
  private readonly rightGrab: WheelHandGrabState = {
    grabbing: false,
    prevAngle: 0,
    prevGripDown: false,
  };

  // Scratch math objects (0 per-frame allocations)
  private readonly invWheelMatTmp = new THREE.Matrix4();
  private readonly handWorldPosTmp = new THREE.Vector3();
  private readonly handLocalTmp = new THREE.Vector3();
  private readonly btnWorldPosTmp = new THREE.Vector3();

  constructor(scene: THREE.Scene, callbacks: VrCockpitCallbacks) {
    this.callbacks = callbacks;
    this.root.name = 'vr-cockpit-rig';
    this.root.visible = false;
    this.root.rotation.order = 'YXZ';
    scene.add(this.root);

    // 1. Instrument cluster canvas (dirty-checked)
    const [clusterCanvas, clusterCtx] = createCanvas(512, 160);
    this.clusterCanvas = clusterCanvas;
    this.clusterCtx = clusterCtx;
    this.clusterTex = new THREE.CanvasTexture(this.clusterCanvas);
    this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    this.clusterTex.minFilter = THREE.LinearFilter;
    this.clusterTex.anisotropy = 4;

    // 2. DeLorean Time Circuits LED display canvas
    const [circuitsCanvas, circuitsCtx] = createCanvas(384, 160);
    this.deloreanCircuitsCanvas = circuitsCanvas;
    this.deloreanCircuitsCtx = circuitsCtx;
    this.deloreanCircuitsTex = new THREE.CanvasTexture(this.deloreanCircuitsCanvas);
    this.deloreanCircuitsTex.colorSpace = THREE.SRGBColorSpace;
    this.deloreanCircuitsTex.minFilter = THREE.LinearFilter;
    this.deloreanCircuitsTex.anisotropy = 4;

    // 3. Build modular procedural cockpit sub-assemblies
    this.buildDashConsole();
    this.buildSteeringWheels();
    this.buildKittVoicebox();
    this.buildDeloreanCircuits();
    this.buildButtonSlots();

    // 4. Wheel grab highlight ring
    this.hoverRingMat = new THREE.MeshBasicMaterial({
      color: 0x2cf6ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(CAR_WHEEL_RADIUS + 0.018, 0.0045, 6, 32),
      this.hoverRingMat
    );
    this.hoverRing.visible = false;
    this.wheelMount.add(this.hoverRing);

    // Disable stereo frustum culling on close-range cockpit meshes so wheel & dash never flicker/vanish
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
      }
    });
  }

  /** Bolts the cockpit directly to the active vehicle's / vessel's world transform (zero-frame lag). */
  public syncWorldTransform(worldPos: THREE.Vector3, vehicleYaw: number, vehiclePitch = 0): void {
    if (!this.root.visible) return;
    this.root.position.copy(worldPos);
    this.root.rotation.set(-vehiclePitch, vehicleYaw + Math.PI, 0);
    this.root.updateMatrixWorld(true);
  }

  public reset(): void {
    this.activeVariant = 'none';
    this.root.visible = false;
    this.wheelAngle = 0;
    this.prevWheelAngle = 0;
    this.hitFullLockHaptic = false;
    this.leftGrab.grabbing = false;
    this.rightGrab.grabbing = false;
    this.leftGrab.prevGripDown = false;
    this.rightGrab.prevGripDown = false;
    this.hoverRing.visible = false;
  }

  public isRightHandGrabbingWheel(): boolean {
    return this.activeVariant !== 'none' && this.rightGrab.grabbing;
  }

  public isLeftHandGrabbingWheel(): boolean {
    return this.activeVariant !== 'none' && this.leftGrab.grabbing;
  }

  public update(inp: VrCockpitUpdateInput): VrCockpitFrameResult {
    if (inp.variant === 'none') {
      if (this.activeVariant !== 'none') {
        this.reset();
      }
      return {
        active: false,
        steerAnalog: undefined,
        leftHandOnWheel: false,
        rightHandOnWheel: false,
        anyHandNearWheel: false,
      };
    }

    if (inp.variant !== this.activeVariant) {
      this.applyVariant(inp.variant);
    }

    // Bolt cockpit directly into the active vehicle/vessel interior
    this.root.position.copy(inp.cockpitWorldPos);
    this.root.rotation.set(-(inp.vehiclePitch ?? 0), inp.vehicleYaw + Math.PI, 0);
    this.root.visible = true;
    this.root.updateMatrixWorld(true);

    // 1. Update physical steering wheel grabbing & rotation
    const wheelResult = this.updateSteeringWheel(inp);

    // 2. Update fingertip tactile dashboard buttons
    this.updateButtons(inp);

    // 3. Update digital instrument cluster & variant-specific LED animations
    this.updateClusterDisplay(inp);
    if (this.activeVariant === 'kitt') {
      this.updateKittVoicebox(inp.elapsed, inp.kittSpeaking, inp.kittBoostReady);
    } else if (this.activeVariant === 'delorean') {
      this.updateDeloreanCircuits(inp.speedKmh, inp.deloreanEra, inp.deloreanTimeJumpReady);
    }

    return {
      active: true,
      steerAnalog: wheelResult.steerAnalog,
      leftHandOnWheel: this.leftGrab.grabbing,
      rightHandOnWheel: this.rightGrab.grabbing,
      anyHandNearWheel: wheelResult.anyHandNearWheel,
    };
  }

  private applyVariant(variant: VrCockpitVariant): void {
    this.activeVariant = variant;
    this.wheelAngle = 0;
    this.prevWheelAngle = 0;
    this.hitFullLockHaptic = false;
    this.leftGrab.grabbing = false;
    this.rightGrab.grabbing = false;
    this.lastClusterKey = '';
    this.lastDeloreanKey = '';

    this.carWheelGroup.visible =
      variant === 'standard' || variant === 'delorean' || variant === 'police';
    this.kittWheelGroup.visible = variant === 'kitt';
    this.vesselWheelGroup.visible = variant === 'vessel';

    const ringScale = variant === 'vessel' ? VESSEL_WHEEL_RADIUS / CAR_WHEEL_RADIUS : 1;
    this.hoverRing.scale.setScalar(ringScale);

    this.kittVoiceboxGroup.visible = variant === 'kitt';
    this.deloreanCircuitsGroup.visible = variant === 'delorean';

    // Configure 4 tactile button slots per vehicle variant
    const specs: Array<DashButtonSpec | null> = [BTN_RADIO, BTN_SEAT, null, null];
    if (variant === 'kitt') {
      specs[2] = BTN_TURBO;
      specs[3] = BTN_KITT_AI;
    } else if (variant === 'delorean') {
      specs[2] = BTN_TIME_CIRCUITS;
    } else if (variant === 'police') {
      specs[2] = BTN_SIREN;
    } else if (variant === 'vessel') {
      specs[2] = BTN_HORN;
    }

    for (let i = 0; i < this.buttonSlots.length; i++) {
      const slot = this.buttonSlots[i];
      slot.spec = specs[i];
      slot.group.visible = slot.spec !== null;
      slot.pressAnim = 0;
      slot.cooldown = 0;
      slot.leftInside = false;
      slot.rightInside = false;
      if (slot.spec) {
        this.paintButtonCap(slot, slot.spec, false);
      }
    }
  }

  private updateSteeringWheel(inp: VrCockpitUpdateInput): {
    steerAnalog: number | undefined;
    anyHandNearWheel: boolean;
  } {
    const isVessel = this.activeVariant === 'vessel';
    const wheelRadius = isVessel ? VESSEL_WHEEL_RADIUS : CAR_WHEEL_RADIUS;
    const maxWheelRad = isVessel ? VESSEL_MAX_WHEEL_RAD : CAR_MAX_WHEEL_RAD;

    this.wheelMount.updateMatrixWorld(true);
    this.invWheelMatTmp.copy(this.wheelMount.matrixWorld).invert();

    const leftEval = this.evaluateHandOnWheel(
      'left',
      this.leftGrab,
      inp.leftGripSpace,
      inp.leftGripDown,
      wheelRadius,
      inp.pulseHaptics
    );
    const rightEval = this.evaluateHandOnWheel(
      'right',
      this.rightGrab,
      inp.rightGripSpace,
      inp.rightGripDown,
      wheelRadius,
      inp.pulseHaptics
    );

    const anyGrabbing = this.leftGrab.grabbing || this.rightGrab.grabbing;
    const anyNear = leftEval.near || rightEval.near;

    if (anyGrabbing) {
      let deltaAngle = 0;
      let count = 0;
      if (this.leftGrab.grabbing) {
        deltaAngle += leftEval.deltaAngle;
        count++;
      }
      if (this.rightGrab.grabbing) {
        deltaAngle += rightEval.deltaAngle;
        count++;
      }
      if (count > 0) {
        this.prevWheelAngle = this.wheelAngle;
        this.wheelAngle = THREE.MathUtils.clamp(
          this.wheelAngle + deltaAngle / count,
          -maxWheelRad,
          maxWheelRad
        );
      }

      // Subtle center-detent tick when crossing straight ahead
      if (
        (this.prevWheelAngle < -0.05 && this.wheelAngle >= -0.05) ||
        (this.prevWheelAngle > 0.05 && this.wheelAngle <= 0.05)
      ) {
        if (this.leftGrab.grabbing) inp.pulseHaptics('left', 0.16, 14);
        if (this.rightGrab.grabbing) inp.pulseHaptics('right', 0.16, 14);
      }

      // Full-lock resistance tick
      const atLock = Math.abs(this.wheelAngle) >= maxWheelRad - 0.04;
      if (atLock && !this.hitFullLockHaptic) {
        this.hitFullLockHaptic = true;
        if (this.leftGrab.grabbing) inp.pulseHaptics('left', 0.35, 22);
        if (this.rightGrab.grabbing) inp.pulseHaptics('right', 0.35, 22);
      } else if (!atLock) {
        this.hitFullLockHaptic = false;
      }

      this.wheelPivot.rotation.z = this.wheelAngle;
      this.hoverRing.visible = true;
      this.hoverRingMat.color.setHex(0x4ade80);
      this.hoverRingMat.opacity = 0.55;

      const steerAnalog = THREE.MathUtils.clamp(this.wheelAngle / maxWheelRad, -1, 1);
      return { steerAnalog, anyHandNearWheel: true };
    }

    // Not grabbing: smoothly follow vehicle's active steer/rudder angle (e.g. thumbstick fallback)
    const targetVisualAngle = inp.vehicleSteerNorm * (maxWheelRad * 0.45);
    this.wheelAngle = THREE.MathUtils.lerp(
      this.wheelAngle,
      targetVisualAngle,
      Math.min(1, inp.dt * 10)
    );
    this.wheelPivot.rotation.z = this.wheelAngle;

    if (anyNear) {
      this.hoverRing.visible = true;
      this.hoverRingMat.color.setHex(0x2cf6ff);
      this.hoverRingMat.opacity = 0.52 + Math.sin(inp.elapsed * 6) * 0.16;
    } else {
      this.hoverRing.visible = false;
    }

    return { steerAnalog: undefined, anyHandNearWheel: anyNear };
  }

  private evaluateHandOnWheel(
    hand: 'left' | 'right',
    state: WheelHandGrabState,
    gripSpace: THREE.Object3D,
    gripDown: boolean,
    wheelRadius: number,
    pulseHaptics: (hand: 'left' | 'right', intensity: number, durationMs: number) => void
  ): { near: boolean; deltaAngle: number } {
    gripSpace.updateMatrixWorld(true);
    gripSpace.getWorldPosition(this.handWorldPosTmp);
    this.handLocalTmp.copy(this.handWorldPosTmp).applyMatrix4(this.invWheelMatTmp);

    const radialDist = Math.hypot(this.handLocalTmp.x, this.handLocalTmp.y);
    const zDist = Math.abs(this.handLocalTmp.z);
    const rimDist = Math.hypot(radialDist - wheelRadius, zDist);
    const near = rimDist <= WHEEL_GRAB_PAD && zDist <= 0.17;
    const handAngle = Math.atan2(this.handLocalTmp.y, this.handLocalTmp.x);

    let deltaAngle = 0;

    if (state.grabbing) {
      // Release if grip is let go or hand pulled very far away from the wheel
      if (!gripDown || rimDist > 0.42) {
        state.grabbing = false;
      } else if (radialDist > 0.04) {
        deltaAngle = wrapAngle(handAngle - state.prevAngle);
        state.prevAngle = handAngle;
      }
    } else if (gripDown && !state.prevGripDown && near) {
      state.grabbing = true;
      state.prevAngle = handAngle;
      pulseHaptics(hand, 0.28, 18);
    }

    state.prevGripDown = gripDown;
    return { near, deltaAngle };
  }

  private updateButtons(inp: VrCockpitUpdateInput): void {
    for (let i = 0; i < this.buttonSlots.length; i++) {
      const slot = this.buttonSlots[i];
      if (!slot.spec) continue;

      if (slot.cooldown > 0) {
        slot.cooldown = Math.max(0, slot.cooldown - inp.dt);
      }
      if (slot.pressAnim > 0) {
        slot.pressAnim = Math.max(0, slot.pressAnim - inp.dt * 4.5);
      }

      slot.capMesh.getWorldPosition(this.btnWorldPosTmp);
      const distL = inp.leftTipWorld.distanceTo(this.btnWorldPosTmp);
      const distR = inp.rightTipWorld.distanceTo(this.btnWorldPosTmp);
      const insideL = distL <= BUTTON_TOUCH_RADIUS;
      const insideR = distR <= BUTTON_TOUCH_RADIUS;

      const pressedL = insideL && !slot.leftInside && !this.leftGrab.grabbing;
      const pressedR = insideR && !slot.rightInside && !this.rightGrab.grabbing;

      if ((pressedL || pressedR) && slot.cooldown <= 0) {
        slot.cooldown = BUTTON_COOLDOWN_SEC;
        slot.pressAnim = 1;
        inp.pulseHaptics(pressedR ? 'right' : 'left', 0.42, 26);
        this.callbacks.onButtonPress(slot.spec.id);
      }

      slot.leftInside = insideL;
      slot.rightInside = insideR;

      // Physical key travel + subtle highlight glow
      slot.capMesh.position.z = 0.011 - slot.pressAnim * 0.008;
      const isActiveHighlight =
        (slot.spec.id === 'radio' && inp.musicEnabled) ||
        (slot.spec.id === 'siren' && inp.sirenOn) ||
        (slot.spec.id === 'turbo' && inp.kittBoostReady) ||
        (slot.spec.id === 'time_circuits' && inp.deloreanTimeJumpReady) ||
        (slot.spec.id === 'kitt_ai' && inp.kittSpeaking);
      slot.capMat.emissiveIntensity = slot.pressAnim > 0.1 ? 1.7 : isActiveHighlight ? 1.15 : 0.45;
    }
  }

  private updateClusterDisplay(inp: VrCockpitUpdateInput): void {
    const isDelorean = this.activeVariant === 'delorean';
    const speedVal = isDelorean
      ? Math.round(Math.abs(inp.speedKmh) * 0.621371)
      : Math.round(Math.abs(inp.speedKmh));
    const hpVal = Math.round(inp.health);
    const key = `${this.activeVariant}|${speedVal}|${hpVal}|${inp.musicEnabled ? 1 : 0}|${inp.sirenOn ? 1 : 0}|${inp.kittBoostReady ? 1 : 0}|${inp.deloreanTimeJumpReady ? 1 : 0}`;
    if (key === this.lastClusterKey) return;
    this.lastClusterKey = key;

    const ctx = this.clusterCtx;
    const w = this.clusterCanvas.width;
    const h = this.clusterCanvas.height;

    ctx.fillStyle = '#090915';
    ctx.fillRect(0, 0, w, h);

    const borderHex =
      this.activeVariant === 'kitt'
        ? '#ff2a2a'
        : this.activeVariant === 'delorean'
          ? '#38bdf8'
          : this.activeVariant === 'vessel'
            ? '#facc15'
            : '#2cf6ff';
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Big retro digital speed readout
    ctx.fillStyle = isDelorean && speedVal >= 86 ? '#fde047' : '#ffffff';
    ctx.font = '900 72px ui-monospace, "Cascadia Code", Consolas, monospace';
    ctx.fillText(String(speedVal).padStart(3, '0'), 22, 92);

    ctx.fillStyle = borderHex;
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(isDelorean ? 'MPH' : this.activeVariant === 'vessel' ? 'KM/H · SEE' : 'KM/H', 166, 90);

    // RPM / Speed bar graph
    const maxSpeed = isDelorean ? 94 : this.activeVariant === 'vessel' ? 60 : 155;
    const frac = THREE.MathUtils.clamp(speedVal / maxSpeed, 0, 1);
    const bars = 16;
    const activeBars = Math.round(frac * bars);
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle =
        i < activeBars
          ? i >= 13
            ? '#ff3e9d'
            : i >= 9
              ? '#facc15'
              : '#2cf6ff'
          : 'rgba(148, 163, 184, 0.18)';
      ctx.fillRect(22 + i * 29, 114, 22, 26);
    }

    // Right status badges
    ctx.textAlign = 'right';
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = inp.musicEnabled ? '#4ade80' : '#64748b';
    ctx.fillText(inp.musicEnabled ? '♪ RADIO AN' : '♪ RADIO AUS', w - 20, 42);

    if (this.activeVariant === 'kitt') {
      ctx.fillStyle = inp.kittBoostReady ? '#ff3e9d' : '#94a3b8';
      ctx.fillText(inp.kittBoostReady ? 'TURBO BEREIT' : 'TURBO LÄDT…', w - 20, 74);
    } else if (this.activeVariant === 'delorean') {
      ctx.fillStyle = inp.deloreanTimeJumpReady ? '#38bdf8' : '#94a3b8';
      ctx.fillText(inp.deloreanTimeJumpReady ? 'FLUX BEREIT' : 'FLUX LÄDT…', w - 20, 74);
    } else if (this.activeVariant === 'police') {
      ctx.fillStyle = inp.sirenOn ? '#60a5fa' : '#94a3b8';
      ctx.fillText(inp.sirenOn ? 'SIRENE AKTIV' : 'SIRENE AUS', w - 20, 74);
    } else if (this.activeVariant !== 'vessel') {
      ctx.fillStyle = hpVal >= 70 ? '#4ade80' : hpVal >= 35 ? '#facc15' : '#ff4c7c';
      ctx.fillText(`ZUSTAND ${hpVal}%`, w - 20, 74);
    }
    ctx.textAlign = 'left';

    this.clusterTex.needsUpdate = true;
  }

  private updateKittVoicebox(elapsed: number, speaking: boolean, boostReady: boolean): void {
    // 3 columns × 5 rows of classic Knight 2000 red voicebox bars
    for (let col = 0; col < 3; col++) {
      const colBias = col === 1 ? 1.0 : 0.72;
      const level = speaking
        ? (0.28 + Math.abs(Math.sin(elapsed * 14.5 + col * 1.9)) * 0.72) * colBias
        : boostReady
          ? 0.18 * colBias
          : 0.08;
      for (let row = 0; row < 5; row++) {
        const idx = col * 5 + row;
        const distFromCenter = Math.abs(row - 2) / 2.2;
        const lit = level >= distFromCenter;
        this.kittVoiceLeds[idx].emissiveIntensity = lit ? (speaking ? 2.4 : 1.15) : 0.14;
      }
    }
  }

  private updateDeloreanCircuits(speedKmh: number, era: TimeEra, ready: boolean): void {
    const mph = Math.round(Math.abs(speedKmh) * 0.621371);
    const at88 = mph >= 86;
    const key = `${era}|${ready ? 1 : 0}|${at88 ? 1 : 0}`;
    if (key === this.lastDeloreanKey) return;
    this.lastDeloreanKey = key;

    const ctx = this.deloreanCircuitsCtx;
    const w = this.deloreanCircuitsCanvas.width;
    const h = this.deloreanCircuitsCanvas.height;

    ctx.fillStyle = '#0c0d14';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = at88 ? '#38bdf8' : '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    const rows: Array<{ label: string; value: string; color: string }> = [
      {
        label: 'ZIELZEIT',
        value: era === '1986' ? '66 MIO V.CHR.' : 'NOV 26 1986',
        color: '#ff4c4c',
      },
      {
        label: 'GEGENWART',
        value: era === '1986' ? 'NOV 26 1986' : 'KREIDEZEIT',
        color: '#4ade80',
      },
      {
        label: 'FLUX-STATUS',
        value: at88 && ready ? '88 MPH · BEREIT!' : ready ? 'AUF 88 MPH!' : 'LÄDT AUF…',
        color: '#facc15',
      },
    ];

    for (let i = 0; i < rows.length; i++) {
      const y = 14 + i * 48;
      ctx.fillStyle = '#151824';
      ctx.fillRect(12, y, w - 24, 38);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(rows[i].label, 20, y + 24);
      ctx.textAlign = 'right';
      ctx.fillStyle = rows[i].color;
      ctx.font = '900 21px ui-monospace, "Cascadia Code", Consolas, monospace';
      ctx.fillText(rows[i].value, w - 20, y + 26);
      ctx.textAlign = 'left';
    }

    this.deloreanCircuitsTex.needsUpdate = true;
  }

  private buildDashConsole(): void {
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0x12121d,
      roughness: 0.78,
      metalness: 0.18,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x262638,
      roughness: 0.55,
      metalness: 0.35,
    });

    // Sleek low-profile dash cowl positioned right behind the steering wheel (0, 0, 0)
    const mainCowl = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.10, 0.22), dashMat);
    mainCowl.position.set(0.11, -0.01, -0.20);
    this.dashConsoleGroup.add(mainCowl);

    // Steering column shaft connecting dash to wheel hub at (0, 0, 0)
    const colGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.22, 10);
    colGeo.rotateX(Math.PI * 0.5 - WHEEL_TILT_X);
    const column = new THREE.Mesh(colGeo, trimMat);
    column.position.set(0, -0.03, -0.10);
    this.dashConsoleGroup.add(column);

    // Digital Instrument Cluster screen right behind the wheel (below horizon)
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.clusterTex,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.092), screenMat);
    screen.position.set(0, 0.035, -0.09);
    screen.rotation.x = -0.26;
    this.dashConsoleGroup.add(screen);

    this.root.add(this.dashConsoleGroup);
  }

  private buildSteeringWheels(): void {
    this.wheelMount.position.set(0, WHEEL_CENTER_LOCAL_Y, WHEEL_CENTER_LOCAL_Z);
    this.wheelMount.rotation.x = WHEEL_TILT_X;
    this.wheelMount.add(this.wheelPivot);
    this.root.add(this.wheelMount);

    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x16161f,
      roughness: 0.72,
      metalness: 0.16,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.78,
    });
    const accentMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xff3e9d,
      emissive: 0xff3e9d,
      emissiveIntensity: 1.25,
      roughness: 0.3,
    });

    // A. Standard 80s 3-spoke sports wheel (also used for DeLorean & PCPD)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(CAR_WHEEL_RADIUS, 0.017, 10, 28), gripMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.036, 14), gripMat);
    hub.rotation.x = Math.PI * 0.5;
    const spokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.014), metalMat);
    spokeLeft.position.set(-0.085, 0, -0.005);
    const spokeRight = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.014), metalMat);
    spokeRight.position.set(0.085, 0, -0.005);
    const spokeBottom = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.014), metalMat);
    spokeBottom.position.set(0, -0.085, -0.005);
    const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.038), accentMarkerMat);
    topMarker.position.set(0, CAR_WHEEL_RADIUS, 0);
    this.carWheelGroup.add(rim, hub, spokeLeft, spokeRight, spokeBottom, topMarker);
    this.wheelPivot.add(this.carWheelGroup);

    // B. K.I.T.T. Gullwing Yoke (Knight 2000 iconic aircraft-style yoke!)
    const yokeHub = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.038), gripMat);
    const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.026, 0.02), gripMat);
    yokeBar.position.set(0, -0.02, -0.006);
    const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.17, 10), gripMat);
    gripL.position.set(-0.165, 0.03, 0.005);
    gripL.rotation.z = 0.16;
    const gripR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.17, 10), gripMat);
    gripR.position.set(0.165, 0.03, 0.005);
    gripR.rotation.z = -0.16;
    const redBadgeMat = new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });
    const knightBadge = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.01), redBadgeMat);
    knightBadge.position.set(0, 0.005, 0.02);
    this.kittWheelGroup.add(yokeHub, yokeBar, gripL, gripR, knightBadge);
    this.kittWheelGroup.visible = false;
    this.wheelPivot.add(this.kittWheelGroup);

    // C. Marine Ship's Helm Wheel (classic teak wood + brass hub)
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6b3e26,
      roughness: 0.62,
      metalness: 0.08,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a338,
      roughness: 0.3,
      metalness: 0.78,
    });
    const helmRim = new THREE.Mesh(
      new THREE.TorusGeometry(VESSEL_WHEEL_RADIUS, 0.016, 10, 28),
      woodMat
    );
    const helmHub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.042, 12), brassMat);
    helmHub.rotation.x = Math.PI * 0.5;
    this.vesselWheelGroup.add(helmRim, helmHub);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, (VESSEL_WHEEL_RADIUS + 0.055) * 2, 8),
        woodMat
      );
      spoke.rotation.z = (s * Math.PI) / 3;
      this.vesselWheelGroup.add(spoke);
    }
    this.vesselWheelGroup.visible = false;
    this.wheelPivot.add(this.vesselWheelGroup);
  }

  private buildKittVoicebox(): void {
    this.kittVoiceboxGroup.position.set(-0.22, 0.035, -0.09);
    this.kittVoiceboxGroup.rotation.x = -0.24;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.085, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x090910, roughness: 0.7, metalness: 0.2 })
    );
    this.kittVoiceboxGroup.add(frame);

    const ledGeo = new THREE.BoxGeometry(0.02, 0.0085, 0.006);
    for (let col = 0; col < 3; col++) {
      for (let row = 0; row < 5; row++) {
        const ledMat = new THREE.MeshStandardMaterial({
          color: 0xff2222,
          emissive: 0xff1616,
          emissiveIntensity: 0.2,
          roughness: 0.25,
        });
        this.kittVoiceLeds.push(ledMat);
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set((col - 1) * 0.026, (row - 2) * 0.0135, 0.008);
        this.kittVoiceboxGroup.add(led);
      }
    }

    this.kittVoiceboxGroup.visible = false;
    this.root.add(this.kittVoiceboxGroup);
  }

  private buildDeloreanCircuits(): void {
    this.deloreanCircuitsGroup.position.set(-0.23, 0.035, -0.09);
    this.deloreanCircuitsGroup.rotation.x = -0.24;

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.078),
      new THREE.MeshBasicMaterial({ map: this.deloreanCircuitsTex })
    );
    panel.position.z = 0.005;
    this.deloreanCircuitsGroup.add(panel);

    this.deloreanCircuitsGroup.visible = false;
    this.root.add(this.deloreanCircuitsGroup);
  }

  private buildButtonSlots(): void {
    // 2×2 grid of tactile illuminated cockpit buttons on the right console
    this.buttonsGroup.position.set(0.24, 0.025, -0.075);
    this.buttonsGroup.rotation.set(-0.36, -0.22, 0);
    this.root.add(this.buttonsGroup);

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a28,
      roughness: 0.7,
      metalness: 0.25,
    });
    const baseGeo = new THREE.BoxGeometry(0.072, 0.044, 0.014);
    const capGeo = new THREE.BoxGeometry(0.064, 0.036, 0.014);

    const coords: ReadonlyArray<readonly [number, number]> = [
      [0, 0.028],     // Slot 0: Top-left (RADIO)
      [0.084, 0.028], // Slot 1: Top-right (SITZ)
      [0, -0.028],    // Slot 2: Bottom-left (TURBO / 88 MPH / SIRENE / HORN)
      [0.084, -0.028], // Slot 3: Bottom-right (K.I.T.T. KI)
    ];

    for (let i = 0; i < coords.length; i++) {
      const [bx, by] = coords[i];
      const group = new THREE.Group();
      group.position.set(bx, by, 0);
      group.visible = false;

      const base = new THREE.Mesh(baseGeo, baseMat);
      group.add(base);

      const [canvas, ctx] = createCanvas(160, 88);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.anisotropy = 2;

      const capMat = new THREE.MeshStandardMaterial({
        map: texture,
        emissive: 0x2cf6ff,
        emissiveMap: texture,
        emissiveIntensity: 0.7,
        roughness: 0.35,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.z = 0.011;
      group.add(capMesh);

      this.buttonsGroup.add(group);
      this.buttonSlots.push({
        group,
        capMesh,
        capMat,
        canvas,
        ctx,
        texture,
        spec: null,
        pressAnim: 0,
        cooldown: 0,
        leftInside: false,
        rightInside: false,
      });
    }
  }

  private paintButtonCap(slot: DashButtonSlot, spec: DashButtonSpec, active: boolean): void {
    const ctx = slot.ctx;
    const w = slot.canvas.width;
    const h = slot.canvas.height;

    ctx.fillStyle = active ? '#1e293b' : '#10101c';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = spec.accentCss;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.label, w * 0.5, h * 0.52);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    slot.capMat.emissive.setHex(spec.accentHex);
    slot.texture.needsUpdate = true;
  }
}
