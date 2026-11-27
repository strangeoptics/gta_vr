import * as THREE from 'three';
import type { PerfSnapshot } from '../engine/PerfMonitor';
import { readStorage, writeStorage } from '../engine/storageUtils';
import type { InputState } from '../types';
import type { BazookaOrderHudSnapshot } from '../world/bazooka/BazookaCookingService';
import { INGREDIENTS } from '../world/bazooka/BazookaRecipes';
import { buildVrHand, type VrHandRig } from './VrHands';

export type VrLocomotionMode = 'head' | 'controller';
export type VrQualityMode = 'auto' | 'balanced' | 'performance' | 'high';

export interface VrFrameInput {
  /** Snap-turn delta in radians for this frame (0 if no snap occurred). */
  snapTurnDelta: number;
  /** Analog left-stick X in [-1, 1] (strafe right/left, deadzone-filtered). */
  moveAxisX: number;
  /** Analog left-stick Y in [-1, 1] (negative = forward, deadzone-filtered). */
  moveAxisY: number;
  /** True while left grip button is squeezed (for grabbing props with left hand). */
  leftGripDown: boolean;
  /** True while right grip button is squeezed (for grabbing props with right hand). */
  rightGripDown: boolean;
  /** True while right trigger is held (for firing weapons on foot). */
  fireHeld: boolean;
  /** Rising edge when right trigger was just pressed on foot. */
  fireJustPressed: boolean;
  /** Rising edge when left X button was pressed to cycle weapons. */
  cycleWeaponPressed: boolean;
  /** Rising edge when left thumbstick [L3] toggled locomotion reference mode. */
  locomotionModeToggled: boolean;
  /** Rising edge when right thumbstick [R3] cycled VR render quality mode. */
  qualityModeCycled: boolean;
  /** Rising edge when right trigger or A was pressed while a 3D VR menu is open. */
  menuSelectPressed: boolean;
  /** Rising edge when right B was pressed while a 3D VR menu is open. */
  menuClosePressed: boolean;
}

export interface VrWristHudState {
  money: number;
  health: number;
  zoneName: string;
  weaponName: string | null;
  weaponAmmo: number | null;
  weaponMagAmmo?: number | null;
  weaponMagCapacity?: number | null;
  weaponStatusHint?: string | null;
  promptText: string | null;
  inVehicle: boolean;
  speedKmh: number;
  bazookaOrder?: BazookaOrderHudSnapshot | null;
  perf?: PerfSnapshot | null;
}

export interface VrSystemCallbacks {
  onSessionStart: () => void;
  onSessionEnd: () => void;
}

const STICK_DEADZONE = 0.22;
const STICK_MAX_SATURATION = 0.90;
const SNAP_TURN_ENGAGE = 0.65;
const SNAP_TURN_RELEASE = 0.28;
const SNAP_TURN_ANGLE = THREE.MathUtils.degToRad(35);
const VR_MAX_FRAMEBUFFER_SCALE = 1.10;
const VR_DEFAULT_FOVEATION = 0.62;
const VR_LOCO_MODE_STORAGE_KEY = 'palm_city_86_vr_loco_mode';
const VR_QUALITY_MODE_STORAGE_KEY = 'palm_city_86_vr_quality_mode';

const VR_QUALITY_ORDER: ReadonlyArray<VrQualityMode> = [
  'auto',
  'balanced',
  'performance',
  'high',
];

function loadStoredLocomotionMode(): VrLocomotionMode {
  const raw = readStorage(VR_LOCO_MODE_STORAGE_KEY);
  if (raw === 'controller' || raw === 'head') return raw;
  return 'head';
}

function loadStoredQualityMode(): VrQualityMode {
  const raw = readStorage(VR_QUALITY_MODE_STORAGE_KEY);
  if (raw === 'auto' || raw === 'balanced' || raw === 'performance' || raw === 'high') {
    return raw;
  }
  return 'auto';
}

/**
 * WebXR / Meta Quest 3 VR subsystem for PALM CITY '86.
 *
 * Provides:
 * - A `cameraRig` group that owns the `PerspectiveCamera` and XR controllers
 * - Procedural 80s-styled Touch controller meshes + subtle aiming ray
 * - A 3D wrist HUD on the left controller (live minimap CanvasTexture + status strip)
 * - Quest Touch Plus gamepad polling (locomotion, snap-turn, driving, interact, fire)
 * - German WebXR entry/exit button wiring
 */
export class VrSystem {
  public readonly cameraRig = new THREE.Group();
  public readonly leftController: THREE.XRTargetRaySpace;
  public readonly rightController: THREE.XRTargetRaySpace;

  private activeLeftGrip: THREE.XRGripSpace;
  private activeRightGrip: THREE.XRGripSpace;
  private activeLeftRay: THREE.XRTargetRaySpace;
  private activeRightRay: THREE.XRTargetRaySpace;
  private readonly leftHand: VrHandRig;
  private readonly rightHand: VrHandRig;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly minimapTexture: THREE.CanvasTexture;
  private readonly statusCanvas: HTMLCanvasElement;
  private readonly statusCtx: CanvasRenderingContext2D;
  private readonly statusTexture: THREE.CanvasTexture;
  private readonly wristHudGroup = new THREE.Group();
  private readonly rightAimRay: THREE.Mesh;
  private readonly rightAimRayMat: THREE.MeshBasicMaterial;
  private forceAimRay = false;

  // 3D floating VR toast notification banner
  private readonly toastCanvas: HTMLCanvasElement;
  private readonly toastCtx: CanvasRenderingContext2D;
  private readonly toastTexture: THREE.CanvasTexture;
  private readonly toastMat: THREE.MeshBasicMaterial;
  private readonly toastMesh: THREE.Mesh;
  private toastTimer = 0;

  // Comfort vignette + wake-up eye-blink blackout (motion-sickness protection & tent wake-up)
  private readonly vignetteMesh: THREE.Mesh;
  private readonly vignetteUniforms: {
    uIntensity: { value: number };
    uBlackout: { value: number };
  };
  private snapVignettePulse = 0;
  private currentVignette = 0;
  private wakeBlackout = 0;

  private presenting = false;
  private session: XRSession | null = null;
  private lastStatusKey = '';
  private lastPerfKey = '';
  private locomotionMode: VrLocomotionMode = loadStoredLocomotionMode();
  private qualityMode: VrQualityMode = loadStoredQualityMode();
  private currentViewportScale = 0.91;
  private currentFoveation = VR_DEFAULT_FOVEATION;
  private appliedFoveation = -1;
  private lastXrFrameMs: number | null = null;
  private smoothedXrFrameMs = 1000 / 72;
  private scaleAdjustCooldown = 0.6;
  private hasLivePose = false;
  private minimapDirty = true;
  private readonly abortController = new AbortController();
  private readonly cleanupCallbacks: Array<() => void> = [];

  // Edge-detection & snap-turn state
  private snapTurnReady = true;
  private prevInteractBtn = false;
  private prevJumpBtn = false;
  private prevCycleWeaponBtn = false;
  private prevToggleMusicBtn = false;
  private prevFireTrigger = false;
  private prevLocoModeBtn = false;
  private prevQualityModeBtn = false;

  // Scratch vectors to avoid per-frame allocations
  private readonly localHeadPos = new THREE.Vector3(0, 1.62, 0);
  private readonly localHeadQuat = new THREE.Quaternion();
  private readonly rigQuatTmp = new THREE.Quaternion();
  private readonly headForwardTmp = new THREE.Vector3();
  private readonly headPosTmp = new THREE.Vector3();
  private readonly headQuatTmp = new THREE.Quaternion();
  private readonly overlayOffsetTmp = new THREE.Vector3();
  private readonly aimOriginTmp = new THREE.Vector3();
  private readonly aimDirTmp = new THREE.Vector3();
  private readonly aimQuatTmp = new THREE.Quaternion();
  private readonly wristWorldPosTmp = new THREE.Vector3();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    minimapCanvas: HTMLCanvasElement,
    callbacks: VrSystemCallbacks
  ) {
    this.renderer = renderer;
    this.camera = camera;
    this.cameraRig.name = 'vr-camera-rig';
    this.cameraRig.add(camera);
    scene.add(this.cameraRig);

    // Enable WebXR on renderer with lean eye-buffer ceiling & dynamic viewport/foveation scaling
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    renderer.xr.setFramebufferScaleFactor(VR_MAX_FRAMEBUFFER_SCALE);
    this.syncPresetTargets(true);
    this.applyFoveationIfNeeded();

    // Controller target-ray spaces & grip spaces
    this.leftController = renderer.xr.getController(0);
    this.rightController = renderer.xr.getController(1);
    const grip0 = renderer.xr.getControllerGrip(0);
    const grip1 = renderer.xr.getControllerGrip(1);
    this.activeLeftGrip = grip0;
    this.activeRightGrip = grip1;
    this.activeLeftRay = this.leftController;
    this.activeRightRay = this.rightController;

    this.cameraRig.add(this.leftController, this.rightController, grip0, grip1);

    // Procedural articulated 3D VR hands (driven live by Quest 3 trigger & grip)
    this.leftHand = buildVrHand('left');
    this.rightHand = buildVrHand('right');
    grip0.add(this.leftHand.root);
    grip1.add(this.rightHand.root);

    // Subtle laser aiming ray on right controller
    const rayGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 12, 6);
    rayGeo.translate(0, 6, 0);
    rayGeo.rotateX(-Math.PI * 0.5);
    this.rightAimRayMat = new THREE.MeshBasicMaterial({
      color: 0xff3e9d,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.rightAimRay = new THREE.Mesh(rayGeo, this.rightAimRayMat);
    this.rightAimRay.visible = false;
    this.rightController.add(this.rightAimRay);

    // 3D floating VR Toast banner (replaces invisible HTML toasts in WebXR)
    this.toastCanvas = document.createElement('canvas');
    this.toastCanvas.width = 768;
    this.toastCanvas.height = 112;
    const tCtx = this.toastCanvas.getContext('2d');
    if (!tCtx) {
      throw new Error('2D-Kontext für VR-Toast-Banner konnte nicht erstellt werden.');
    }
    this.toastCtx = tCtx;
    this.toastTexture = new THREE.CanvasTexture(this.toastCanvas);
    this.toastTexture.colorSpace = THREE.SRGBColorSpace;
    this.toastTexture.minFilter = THREE.LinearFilter;
    this.toastMat = new THREE.MeshBasicMaterial({
      map: this.toastTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    this.toastMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.1), this.toastMat);
    this.toastMesh.visible = false;
    this.toastMesh.renderOrder = 998;
    scene.add(this.toastMesh);

    // Comfort vignette + wake-up blackout shader quad
    this.vignetteUniforms = {
      uIntensity: { value: 0 },
      uBlackout: { value: 0 },
    };
    const vignetteMat = new THREE.ShaderMaterial({
      uniforms: this.vignetteUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform float uBlackout;
        varying vec2 vUv;
        void main() {
          float dist = length(vUv - vec2(0.5)) * 2.0;
          float edge = smoothstep(0.56, 1.02, dist);
          float alpha = clamp(max(edge * uIntensity, uBlackout), 0.0, 1.0);
          gl_FragColor = vec4(0.02, 0.01, 0.04, alpha);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.vignetteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), vignetteMat);
    this.vignetteMesh.visible = false;
    this.vignetteMesh.renderOrder = 999;
    scene.add(this.vignetteMesh);

    // 3D Wrist HUD (attached to left controller like an 80s Miami cyber-watch)
    const wristAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    this.minimapTexture = new THREE.CanvasTexture(minimapCanvas);
    this.minimapTexture.colorSpace = THREE.SRGBColorSpace;
    this.minimapTexture.minFilter = THREE.LinearFilter;
    this.minimapTexture.magFilter = THREE.LinearFilter;
    this.minimapTexture.anisotropy = wristAnisotropy;

    this.statusCanvas = document.createElement('canvas');
    this.statusCanvas.width = 512;
    this.statusCanvas.height = 232;
    const ctx = this.statusCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D-Kontext für VR-Handgelenk-HUD konnte nicht erstellt werden.');
    }
    this.statusCtx = ctx;
    this.statusTexture = new THREE.CanvasTexture(this.statusCanvas);
    this.statusTexture.colorSpace = THREE.SRGBColorSpace;
    this.statusTexture.minFilter = THREE.LinearFilter;
    this.statusTexture.anisotropy = wristAnisotropy;

    this.buildWristHud();
    this.wristHudGroup.visible = false;
    this.leftController.add(this.wristHudGroup);

    // Listen to controller connected events so hands, wrist HUD & aim ray always stay on the true left/right hand
    const bindHandSlot = (
      controller: THREE.XRTargetRaySpace,
      grip: THREE.XRGripSpace
    ): void => {
      const onConnected = (event: { data?: XRInputSource }): void => {
        const xrInput = event.data;
        if (!xrInput) return;
        if (xrInput.handedness === 'left') {
          this.activeLeftGrip = grip;
          this.activeLeftRay = controller;
          grip.add(this.leftHand.root);
          controller.add(this.wristHudGroup);
        } else if (xrInput.handedness === 'right') {
          this.activeRightGrip = grip;
          this.activeRightRay = controller;
          grip.add(this.rightHand.root);
          controller.add(this.rightAimRay);
        }
      };
      controller.addEventListener('connected', onConnected);
      this.cleanupCallbacks.push(() => controller.removeEventListener('connected', onConnected));
    };
    bindHandSlot(this.leftController, grip0);
    bindHandSlot(this.rightController, grip1);

    // XR session lifecycle
    const onSessionStart = (): void => {
      this.presenting = true;
      this.session = renderer.xr.getSession();
      this.wristHudGroup.visible = true;
      this.rightAimRay.visible = true;
      this.lastXrFrameMs = null;
      this.appliedFoveation = -1;
      this.syncPresetTargets(true);
      this.applyFoveationIfNeeded();
      this.resetEdgeState();
      callbacks.onSessionStart();
    };
    renderer.xr.addEventListener('sessionstart', onSessionStart);
    this.cleanupCallbacks.push(() => renderer.xr.removeEventListener('sessionstart', onSessionStart));

    const onSessionEnd = (): void => {
      this.presenting = false;
      this.session = null;
      this.hasLivePose = false;
      this.wristHudGroup.visible = false;
      this.rightAimRay.visible = false;
      this.toastMesh.visible = false;
      this.vignetteMesh.visible = false;
      this.toastTimer = 0;
      this.currentVignette = 0;
      this.snapVignettePulse = 0;
      this.cameraRig.position.set(0, 0, 0);
      this.cameraRig.rotation.set(0, 0, 0);
      this.resetEdgeState();
      callbacks.onSessionEnd();
    };
    renderer.xr.addEventListener('sessionend', onSessionEnd);
    this.cleanupCallbacks.push(() => renderer.xr.removeEventListener('sessionend', onSessionEnd));
  }

  public isPresenting(): boolean {
    return this.presenting;
  }

  public getLeftGripSpace(): THREE.XRGripSpace {
    return this.activeLeftGrip;
  }

  public getRightGripSpace(): THREE.XRGripSpace {
    return this.activeRightGrip;
  }

  public getRightRaySpace(): THREE.XRTargetRaySpace {
    return this.activeRightRay;
  }

  public setHandSkinColor(hex: number): void {
    this.leftHand.setSkinColor(hex);
    this.rightHand.setSkinColor(hex);
  }

  /**
   * Wires a German WebXR button element (`#vr-btn`) in the UI overlay.
   */
  public bindButton(button: HTMLButtonElement | null): void {
    if (!button) return;

    const xr = navigator.xr;
    if (!xr) {
      button.textContent = '🥽 VR (Quest Browser / HTTPS nötig)';
      button.disabled = true;
      button.classList.remove('hidden');
      return;
    }

    xr.isSessionSupported('immersive-vr')
      .then((supported) => {
        button.classList.remove('hidden');
        if (!supported) {
          button.textContent = '🥽 VR NICHT VERFÜGBAR';
          button.disabled = true;
          return;
        }

        button.disabled = false;
        button.textContent = '🥽 IN VR STARTEN';

        button.addEventListener(
          'click',
          () => {
            if (this.session) {
              void this.session.end();
              return;
            }
            button.disabled = true;
            button.textContent = 'VR WIRD GESTARTET...';
            xr.requestSession('immersive-vr', {
              optionalFeatures: ['local-floor', 'bounded-floor'],
            })
              .then((session) => {
                this.session = session;
                return this.renderer.xr.setSession(session);
              })
              .then(() => {
                button.disabled = false;
                button.textContent = '🥽 VR BEENDEN';
              })
              .catch(() => {
                button.disabled = false;
                button.textContent = '🥽 IN VR STARTEN';
              });
          },
          { signal: this.abortController.signal }
        );

        const onBtnSessionEnd = (): void => {
          button.disabled = false;
          button.textContent = '🥽 IN VR STARTEN';
        };
        this.renderer.xr.addEventListener('sessionend', onBtnSessionEnd);
        this.cleanupCallbacks.push(() =>
          this.renderer.xr.removeEventListener('sessionend', onBtnSessionEnd)
        );
      })
      .catch(() => {
        button.classList.remove('hidden');
        button.textContent = '🥽 VR NICHT VERFÜGBAR';
        button.disabled = true;
      });
  }

  /**
   * Samples the current WebXR viewer pose directly from `XRFrame` at the start of the frame
   * and applies adaptive per-eye WebXR viewport scaling + fixed foveation before `renderer.render()`.
   */
  public beginFrame(xrFrame?: XRFrame): void {
    if (!this.presenting) return;

    const nowMs = performance.now();
    if (this.lastXrFrameMs !== null) {
      const rawMs = nowMs - this.lastXrFrameMs;
      if (rawMs > 2 && rawMs < 120) {
        this.smoothedXrFrameMs += (rawMs - this.smoothedXrFrameMs) * 0.16;
        this.updateAdaptiveQuality(rawMs * 0.001);
      }
    }
    this.lastXrFrameMs = nowMs;

    const refSpace = this.renderer.xr.getReferenceSpace();
    const pose = xrFrame && refSpace ? xrFrame.getViewerPose(refSpace) : null;
    if (pose) {
      let runtimeRecommended = 1;
      for (let i = 0; i < pose.views.length; i++) {
        const view = pose.views[i];
        if (
          this.qualityMode === 'auto' &&
          typeof view.recommendedViewportScale === 'number' &&
          view.recommendedViewportScale > 0.5
        ) {
          runtimeRecommended = Math.min(runtimeRecommended, view.recommendedViewportScale);
        }
      }
      const targetScale =
        this.qualityMode === 'auto'
          ? Math.max(0.75, Math.min(this.currentViewportScale, runtimeRecommended))
          : this.currentViewportScale;
      for (let i = 0; i < pose.views.length; i++) {
        const view = pose.views[i];
        if (typeof view.requestViewportScale === 'function') {
          try {
            view.requestViewportScale(targetScale);
          } catch {
            // Ignore unsupported viewport scale ranges
          }
        }
      }
      this.applyFoveationIfNeeded();

      const p = pose.transform.position;
      const o = pose.transform.orientation;
      this.localHeadPos.set(p.x, p.y, p.z);
      this.localHeadQuat.set(o.x, o.y, o.z, o.w);
      this.hasLivePose = true;
      return;
    }
    this.applyFoveationIfNeeded();
    const xrCam = this.renderer.xr.getCamera();
    if (xrCam) {
      this.localHeadPos.copy(xrCam.position);
      this.localHeadQuat.copy(xrCam.quaternion);
      this.hasLivePose = true;
    }
  }

  private syncPresetTargets(resetAuto: boolean): void {
    if (this.qualityMode === 'high') {
      this.currentViewportScale = 1.0;
      this.currentFoveation = 0.42;
    } else if (this.qualityMode === 'balanced') {
      this.currentViewportScale = 0.91;
      this.currentFoveation = 0.65;
    } else if (this.qualityMode === 'performance') {
      this.currentViewportScale = 0.77;
      this.currentFoveation = 0.85;
    } else if (resetAuto) {
      this.currentViewportScale = 0.91;
      this.currentFoveation = 0.65;
      this.scaleAdjustCooldown = 0.6;
    }
  }

  private updateAdaptiveQuality(dtSec: number): void {
    if (this.qualityMode !== 'auto') return;
    this.scaleAdjustCooldown -= dtSec;
    if (this.scaleAdjustCooldown > 0) return;

    const sessionWithRate = this.session as (XRSession & { readonly frameRate?: number }) | null;
    const targetFps =
      sessionWithRate?.frameRate && sessionWithRate.frameRate >= 60
        ? sessionWithRate.frameRate
        : 72;
    const budgetMs = 1000 / targetFps;

    if (this.smoothedXrFrameMs > budgetMs * 1.06) {
      this.currentViewportScale = Math.max(0.75, this.currentViewportScale - 0.05);
      this.currentFoveation = Math.min(0.85, this.currentFoveation + 0.08);
      this.scaleAdjustCooldown = 0.42;
    } else if (this.smoothedXrFrameMs < budgetMs * 0.84 && this.currentViewportScale < 0.96) {
      this.currentViewportScale = Math.min(0.96, this.currentViewportScale + 0.025);
      this.currentFoveation = Math.max(0.55, this.currentFoveation - 0.04);
      this.scaleAdjustCooldown = 1.25;
    }
  }

  private applyFoveationIfNeeded(): void {
    if (Math.abs(this.currentFoveation - this.appliedFoveation) < 0.02) return;
    this.appliedFoveation = this.currentFoveation;
    try {
      this.renderer.xr.setFoveation(this.currentFoveation);
    } catch {
      // Foveation is optional across runtimes
    }
  }

  public getQualityMode(): VrQualityMode {
    return this.qualityMode;
  }

  public getEffectiveRenderScalePercent(): number {
    return Math.round(VR_MAX_FRAMEBUFFER_SCALE * this.currentViewportScale * 100);
  }

  public getQualitySummaryLabel(): string {
    const pct = this.getEffectiveRenderScalePercent();
    const fovPct = Math.round(this.currentFoveation * 100);
    if (this.qualityMode === 'auto') return `Auto (${pct}% · Fov ${fovPct}%)`;
    if (this.qualityMode === 'balanced') return `Ausgewogen (${pct}% · Fov ${fovPct}%)`;
    if (this.qualityMode === 'performance') return `Performance (${pct}% · Fov ${fovPct}%)`;
    return `Scharf (${pct}% · Fov ${fovPct}%)`;
  }

  public cycleQualityMode(): VrQualityMode {
    const idx = VR_QUALITY_ORDER.indexOf(this.qualityMode);
    this.qualityMode = VR_QUALITY_ORDER[(idx + 1) % VR_QUALITY_ORDER.length];
    writeStorage(VR_QUALITY_MODE_STORAGE_KEY, this.qualityMode);
    this.syncPresetTargets(true);
    this.applyFoveationIfNeeded();
    return this.qualityMode;
  }

  public getLocomotionMode(): VrLocomotionMode {
    return this.locomotionMode;
  }

  public toggleLocomotionMode(): VrLocomotionMode {
    this.locomotionMode = this.locomotionMode === 'head' ? 'controller' : 'head';
    writeStorage(VR_LOCO_MODE_STORAGE_KEY, this.locomotionMode);
    return this.locomotionMode;
  }

  /**
   * Returns the VR headset's current-frame local Y height above the floor (in meters).
   */
  public getHeadLocalY(): number {
    return this.localHeadPos.y;
  }

  /**
   * Copies the VR headset's rig-local position into `posOut` and returns its rig-local horizontal yaw
   * (zero allocations). Used to anchor cockpit seating so entry always faces straight forward.
   */
  public getLocalHeadPose(posOut: THREE.Vector3): number {
    posOut.copy(this.localHeadPos);
    this.headForwardTmp.set(0, 0, -1).applyQuaternion(this.localHeadQuat);
    return Math.atan2(-this.headForwardTmp.x, -this.headForwardTmp.z);
  }

  /**
   * Returns the VR headset's current-frame center-head world-space position.
   */
  public getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    this.cameraRig.updateMatrixWorld(false);
    if (this.hasLivePose) {
      return out.copy(this.localHeadPos).applyMatrix4(this.cameraRig.matrixWorld);
    }
    this.cameraRig.updateMatrixWorld(true);
    return this.camera.getWorldPosition(out);
  }

  public getHeadWorldQuaternion(out: THREE.Quaternion): THREE.Quaternion {
    this.cameraRig.updateMatrixWorld(false);
    if (this.hasLivePose) {
      this.cameraRig.getWorldQuaternion(this.rigQuatTmp);
      return out.multiplyQuaternions(this.rigQuatTmp, this.localHeadQuat);
    }
    this.cameraRig.updateMatrixWorld(true);
    return this.camera.getWorldQuaternion(out);
  }

  /**
   * Displays a floating 3D neon notification banner in the lower VR field of view.
   */
  public showToast(message: string): void {
    if (!this.presenting) return;
    const ctx = this.toastCtx;
    const w = this.toastCanvas.width;
    const h = this.toastCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(13, 10, 28, 0.92)';
    ctx.fillRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clipped = message.length > 56 ? `${message.slice(0, 55)}…` : message;
    ctx.fillText(clipped, w * 0.5, h * 0.52);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    this.toastTexture.needsUpdate = true;
    this.toastTimer = 7.2;
    this.toastMesh.visible = true;
  }

  /**
   * Updates head-locked 3D overlays (toast banner + comfort vignette) without per-frame allocations.
   */
  public updateOverlays(dt: number, speedKmh: number, inVehicle: boolean, menuOpen: boolean): void {
    if (!this.presenting) return;

    this.getHeadWorldPosition(this.headPosTmp);
    this.getHeadWorldQuaternion(this.headQuatTmp);

    // 1. Floating 3D Toast Banner
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      const fade = this.toastTimer < 0.45 ? this.toastTimer / 0.45 : 1;
      this.toastMat.opacity = fade;
      this.toastMesh.visible = this.toastTimer > 0;

      this.overlayOffsetTmp.set(0, -0.24, -1.05).applyQuaternion(this.headQuatTmp);
      this.toastMesh.position.copy(this.headPosTmp).add(this.overlayOffsetTmp);
      this.toastMesh.quaternion.copy(this.headQuatTmp);
    }

    // 2. Comfort Vignette (snap-turn pulse + high-speed driving tunnel comfort)
    if (this.snapVignettePulse > 0) {
      this.snapVignettePulse = Math.max(0, this.snapVignettePulse - dt * 4.5);
    }
    const driveIntensity =
      inVehicle && !menuOpen ? THREE.MathUtils.clamp((speedKmh - 32) / 95, 0, 0.44) : 0;
    const targetVignette = Math.max(driveIntensity, this.snapVignettePulse * 0.48);
    this.currentVignette = THREE.MathUtils.lerp(this.currentVignette, targetVignette, Math.min(1, dt * 10));

    if (this.currentVignette > 0.015 || this.wakeBlackout > 0.01) {
      this.vignetteUniforms.uIntensity.value = this.currentVignette;
      this.vignetteUniforms.uBlackout.value = this.wakeBlackout;
      this.overlayOffsetTmp.set(0, 0, -0.22).applyQuaternion(this.headQuatTmp);
      this.vignetteMesh.position.copy(this.headPosTmp).add(this.overlayOffsetTmp);
      this.vignetteMesh.quaternion.copy(this.headQuatTmp);
      this.vignetteMesh.visible = true;
    } else {
      this.vignetteUniforms.uBlackout.value = 0;
      this.vignetteMesh.visible = false;
    }

    // Laser ray styling: bright cyan when pointing at 3D menu, pink when aiming a weapon
    if (menuOpen) {
      this.rightAimRayMat.color.setHex(0x2cf6ff);
      this.rightAimRayMat.opacity = 0.65;
      this.rightAimRay.visible = true;
    } else {
      this.rightAimRayMat.color.setHex(0xff3e9d);
      this.rightAimRayMat.opacity = 0.34;
    }
  }

  /**
   * Computes the horizontal yaw of the VR headset in world space (matching PlayerController convention:
   * forward = (-sin(yaw), -cos(yaw))).
   */
  public getHeadWorldYaw(): number {
    this.getHeadWorldQuaternion(this.headQuatTmp);
    this.headForwardTmp.set(0, 0, -1).applyQuaternion(this.headQuatTmp);
    return Math.atan2(-this.headForwardTmp.x, -this.headForwardTmp.z);
  }

  /**
   * Computes the horizontal reference yaw for VR thumbstick locomotion:
   * - `'controller'`: left VR controller pointing direction (decouples walking from head glances)
   * - `'head'`: current-frame VR headset yaw
   */
  public getLocomotionYaw(): number {
    if (this.locomotionMode === 'controller' && this.presenting) {
      this.cameraRig.updateMatrixWorld(false);
      this.activeLeftRay.updateMatrixWorld(true);
      this.activeLeftRay.getWorldQuaternion(this.aimQuatTmp);
      this.aimDirTmp.set(0, 0, -1).applyQuaternion(this.aimQuatTmp);
      const horizLen = Math.hypot(this.aimDirTmp.x, this.aimDirTmp.z);
      if (horizLen > 0.25) {
        return Math.atan2(-this.aimDirTmp.x, -this.aimDirTmp.z);
      }
    }
    return this.getHeadWorldYaw();
  }

  /**
   * Returns world-space aim origin and forward direction from the right VR controller
   * (used for aiming weapons in VR).
   */
  public setAimRayVisible(visible: boolean): void {
    this.forceAimRay = visible;
    this.rightAimRay.visible = visible;
  }

  /**
   * Computes the world position of the extended index fingertip on the left or right VR hand
   * (offset forward from the grip/palm origin in local grip space, zero allocations).
   */
  public getHandTipWorldPosition(hand: 'left' | 'right', out: THREE.Vector3): THREE.Vector3 {
    const grip = hand === 'left' ? this.activeLeftGrip : this.activeRightGrip;
    this.cameraRig.updateMatrixWorld(false);
    grip.updateMatrixWorld(true);
    return out.set(0, -0.015, -0.115).applyMatrix4(grip.matrixWorld);
  }

  /**
   * Fires a subtle haptic pulse on the left or right WebXR controller (e.g. piano key touch).
   */
  public pulseHaptics(hand: 'left' | 'right', intensity = 0.35, durationMs = 24): void {
    if (!this.session) return;
    for (const source of this.session.inputSources) {
      if (source.handedness !== hand || !source.gamepad) continue;
      const gp = source.gamepad as Gamepad & {
        readonly hapticActuators?: ReadonlyArray<{
          pulse?: (value: number, duration: number) => Promise<boolean> | void;
        }>;
      };
      const actuator = gp.hapticActuators?.[0];
      if (actuator && typeof actuator.pulse === 'function') {
        try {
          void actuator.pulse(intensity, durationMs);
        } catch {
          // Ignore unsupported haptic actuator errors
        }
      }
      return;
    }
  }

  public getRightAimRay(originOut: THREE.Vector3, dirOut: THREE.Vector3): boolean {
    if (!this.presenting) return false;
    this.activeRightRay.updateMatrixWorld(true);
    this.activeRightRay.getWorldPosition(this.aimOriginTmp);
    this.activeRightRay.getWorldQuaternion(this.aimQuatTmp);
    this.aimDirTmp.set(0, 0, -1).applyQuaternion(this.aimQuatTmp).normalize();
    originOut.copy(this.aimOriginTmp);
    dirOut.copy(this.aimDirTmp);
    return true;
  }

  /**
   * Polls Meta Quest 3 Touch Plus controllers and writes into the shared `InputState`.
   *
   * Mapping:
   * - Left Stick: Walk/Strafe (on foot) | Steer (in vehicle)
   * - Right Stick X: Snap-Turn (±35°)
   * - Right Trigger: Shoot (on foot) | Accelerate (in vehicle)
   * - Left Trigger: Sprint (on foot) | Brake/Reverse (in vehicle)
   * - Right Grip: Sprint / 88-MPH Time Jump
   * - Right A: Interact ([F]/[E] — Enter/Exit car, sit, elevator)
   * - Right B: Jump / Handbrake
   * - Left X: Cycle Weapon
   * - Left Y: Toggle 80s Synth Music
   */
  public pollInput(
    input: InputState,
    inVehicle: boolean,
    menuOpen = false,
    driveByActive = false,
    suppressRightGripSprint = false
  ): VrFrameInput {
    const result: VrFrameInput = {
      snapTurnDelta: 0,
      moveAxisX: 0,
      moveAxisY: 0,
      leftGripDown: false,
      rightGripDown: false,
      fireHeld: false,
      fireJustPressed: false,
      cycleWeaponPressed: false,
      locomotionModeToggled: false,
      qualityModeCycled: false,
      menuSelectPressed: false,
      menuClosePressed: false,
    };

    input.steerAnalog = undefined;

    if (!this.presenting || !this.session) return result;

    let leftStickX = 0;
    let leftStickY = 0;
    let rightStickX = 0;
    let leftTrigger = 0;
    let rightTrigger = 0;
    let leftGripVal = 0;
    let rightGripVal = 0;
    let interactBtn = false;
    let jumpBtn = false;
    let cycleWeaponBtn = false;
    let toggleMusicBtn = false;
    let leftStickPressBtn = false;
    let rightStickPressBtn = false;

    for (const source of this.session.inputSources) {
      const gp = source.gamepad;
      if (!gp) continue;

      // Standard xr-standard thumbstick axes are indices 2 (X) and 3 (Y), fallback to 0/1
      const axX = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] ?? 0);
      const axY = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] ?? 0);
      const triggerVal = gp.buttons[0]?.value ?? 0;
      const gripVal = gp.buttons[1]?.value ?? (gp.buttons[1]?.pressed ? 1 : 0);
      const stickPressed = gp.buttons[3]?.pressed ?? false; // L3 / R3 thumbstick click
      const primaryBtn = gp.buttons[4]?.pressed ?? false; // A (right) / X (left)
      const secondaryBtn = gp.buttons[5]?.pressed ?? false; // B (right) / Y (left)

      if (source.handedness === 'left') {
        leftStickX = axX;
        leftStickY = axY;
        leftTrigger = triggerVal;
        leftGripVal = gripVal;
        leftStickPressBtn = stickPressed;
        cycleWeaponBtn = primaryBtn;
        toggleMusicBtn = secondaryBtn;
      } else if (source.handedness === 'right') {
        rightStickX = axX;
        rightTrigger = triggerVal;
        rightGripVal = gripVal;
        rightStickPressBtn = stickPressed;
        interactBtn = primaryBtn;
        jumpBtn = secondaryBtn;
      }
    }

    // Animate articulated VR fingers smoothly from analog trigger & grip values
    this.leftHand.setPose(leftTrigger, leftGripVal);
    this.rightHand.setPose(rightTrigger, rightGripVal);

    const leftGripPressed = leftGripVal > 0.55;
    const rightGripPressed = rightGripVal > 0.55;
    result.leftGripDown = leftGripPressed;
    result.rightGripDown = rightGripPressed;

    const triggerDown = rightTrigger > 0.45;
    const triggerJustPressed = triggerDown && !this.prevFireTrigger;
    this.prevFireTrigger = triggerDown;

    if (menuOpen) {
      // Freeze locomotion while operating the 3D VR menu panel
      input.forward = false;
      input.backward = false;
      input.left = false;
      input.right = false;
      input.sprint = false;
      input.jump = false;
      input.handbrake = false;

      result.menuSelectPressed = triggerJustPressed || (interactBtn && !this.prevInteractBtn);
      result.menuClosePressed = jumpBtn && !this.prevJumpBtn;

      this.prevInteractBtn = interactBtn;
      this.prevJumpBtn = jumpBtn;
      this.prevCycleWeaponBtn = cycleWeaponBtn;
      this.prevToggleMusicBtn = toggleMusicBtn;
      this.prevLocoModeBtn = leftStickPressBtn;
      this.prevQualityModeBtn = rightStickPressBtn;
      return result;
    }

    if (rightStickPressBtn && !this.prevQualityModeBtn) {
      this.cycleQualityMode();
      result.qualityModeCycled = true;
    }

    if (inVehicle) {
      input.forward = (!driveByActive && rightTrigger > 0.25) || leftStickY < -STICK_DEADZONE;
      input.backward = leftTrigger > 0.25 || leftStickY > STICK_DEADZONE;
      input.left = leftStickX < -STICK_DEADZONE;
      input.right = leftStickX > STICK_DEADZONE;
      input.sprint = rightGripPressed && !suppressRightGripSprint; // 88 MPH / Turbo-Boost / Horn
      input.handbrake = jumpBtn;
      input.jump = false;
      if (driveByActive) {
        result.fireHeld = triggerDown;
        result.fireJustPressed = triggerJustPressed;
      }
      if (leftStickPressBtn && !this.prevLocoModeBtn) {
        result.locomotionModeToggled = true; // Reused as instant VR seat & wheel recenter while driving!
      }
    } else {
      const stickMag = Math.hypot(leftStickX, leftStickY);
      if (stickMag > STICK_DEADZONE) {
        const rescaled = Math.min(
          1,
          (stickMag - STICK_DEADZONE) / (STICK_MAX_SATURATION - STICK_DEADZONE)
        );
        result.moveAxisX = (leftStickX / stickMag) * rescaled;
        result.moveAxisY = (leftStickY / stickMag) * rescaled;
      }
      input.forward = leftStickY < -STICK_DEADZONE;
      input.backward = leftStickY > STICK_DEADZONE;
      input.left = leftStickX < -STICK_DEADZONE;
      input.right = leftStickX > STICK_DEADZONE;
      input.sprint = leftTrigger > 0.35;
      input.jump = jumpBtn && !this.prevJumpBtn;
      input.handbrake = false;

      result.fireHeld = triggerDown;
      result.fireJustPressed = triggerJustPressed;
      if (leftStickPressBtn && !this.prevLocoModeBtn) {
        this.toggleLocomotionMode();
        result.locomotionModeToggled = true;
      }
    }

    if (interactBtn && !this.prevInteractBtn) {
      input.interactPressed = true;
    }
    if (toggleMusicBtn && !this.prevToggleMusicBtn) {
      input.toggleMusicPressed = true;
    }
    if (cycleWeaponBtn && !this.prevCycleWeaponBtn) {
      result.cycleWeaponPressed = true;
    }

    // Snap-turn on right thumbstick X (disabled while driving to avoid fighting steering)
    if (!inVehicle) {
      if (this.snapTurnReady) {
        if (rightStickX > SNAP_TURN_ENGAGE) {
          result.snapTurnDelta = -SNAP_TURN_ANGLE;
          this.snapVignettePulse = 1.0;
          this.snapTurnReady = false;
        } else if (rightStickX < -SNAP_TURN_ENGAGE) {
          result.snapTurnDelta = SNAP_TURN_ANGLE;
          this.snapVignettePulse = 1.0;
          this.snapTurnReady = false;
        }
      } else if (Math.abs(rightStickX) < SNAP_TURN_RELEASE) {
        this.snapTurnReady = true;
      }
    }

    this.prevInteractBtn = interactBtn;
    this.prevJumpBtn = jumpBtn;
    this.prevCycleWeaponBtn = cycleWeaponBtn;
    this.prevToggleMusicBtn = toggleMusicBtn;
    this.prevLocoModeBtn = leftStickPressBtn;
    this.prevQualityModeBtn = rightStickPressBtn;

    return result;
  }

  public markMinimapDirty(): void {
    this.minimapDirty = true;
  }

  /**
   * Sets the full-field VR eye-blink / fade blackout (0 = clear, 1 = closed eyes)
   * and optional comfort vignette pulse during wake-up stand transition.
   */
  public setWakeBlackout(blackout: number, comfortPulse = 0): void {
    this.wakeBlackout = THREE.MathUtils.clamp(blackout, 0, 1);
    if (comfortPulse > this.snapVignettePulse) {
      this.snapVignettePulse = comfortPulse;
    }
  }

  /**
   * Returns true if the left wrist HUD is roughly within the player's forward hemisphere
   * (avoids 2D canvas redraws & GPU texture uploads while the left arm hangs down out of view).
   */
  public isWristHudInView(): boolean {
    if (!this.presenting || !this.wristHudGroup.visible) return false;
    this.getHeadWorldPosition(this.headPosTmp);
    this.getHeadWorldQuaternion(this.headQuatTmp);
    this.headForwardTmp.set(0, 0, -1).applyQuaternion(this.headQuatTmp);

    this.cameraRig.updateMatrixWorld(false);
    this.wristHudGroup.updateMatrixWorld(true);
    this.wristHudGroup.getWorldPosition(this.wristWorldPosTmp);
    this.wristWorldPosTmp.sub(this.headPosTmp);
    const dist = this.wristWorldPosTmp.length();
    if (dist < 0.001) return true;
    const cosAngle = this.wristWorldPosTmp.dot(this.headForwardTmp) / dist;
    return cosAngle > 0.12;
  }

  /**
   * Updates the 3D wrist HUD on the left controller (throttled minimap upload + dirty-checked status panel).
   */
  public updateWristHud(state: VrWristHudState, menuOpen = false, wristInView = true): void {
    if (!this.presenting) return;

    if (this.minimapDirty) {
      this.minimapTexture.needsUpdate = true;
      this.minimapDirty = false;
    }
    if (!menuOpen) {
      this.rightAimRay.visible = this.forceAimRay;
    }

    const orderKey = state.bazookaOrder
      ? `${state.bazookaOrder.orderIndex}:${state.bazookaOrder.recipeName}:${state.bazookaOrder.currentLayers.join(',')}`
      : '';
    const scalePct = this.getEffectiveRenderScalePercent();
    const perf = state.perf;
    const perfKey =
      perf && wristInView
        ? `${perf.fps}:${perf.drawCalls}:${Math.round(perf.triangles * 0.001)}:${perf.culledZones}:${scalePct}:${this.qualityMode}`
        : this.lastPerfKey;
    const statusKey = `${state.money}|${state.health}|${state.zoneName}|${state.weaponName ?? ''}|${state.weaponAmmo ?? ''}|${state.weaponMagAmmo ?? ''}|${state.weaponMagCapacity ?? ''}|${state.weaponStatusHint ?? ''}|${state.promptText ?? ''}|${state.inVehicle ? Math.round(state.speedKmh) : -1}|${this.locomotionMode}|${orderKey}|${perfKey}`;
    if (statusKey === this.lastStatusKey) return;
    this.lastStatusKey = statusKey;
    this.lastPerfKey = perfKey;

    const ctx = this.statusCtx;
    const w = this.statusCanvas.width;
    const h = this.statusCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark translucent retro Miami panel
    ctx.fillStyle = 'rgba(13, 12, 24, 0.9)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Row 1: Money & Health
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`$${Math.round(state.money)}`, 18, 42);

    ctx.fillStyle = '#ff4c7c';
    ctx.fillText(`♥ ${Math.round(state.health)}`, 190, 42);

    // Speed or Zone on right side
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2cf6ff';
    ctx.font = 'bold 25px system-ui, -apple-system, sans-serif';
    const rightText = state.inVehicle ? `${Math.round(state.speedKmh)} KM/H` : state.zoneName;
    ctx.fillText(rightText, w - 18, 40);
    ctx.textAlign = 'left';

    // Row 2: Active Bazooka Order (in VR!), Weapon, or Controls hint
    ctx.font = '600 23px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    if (state.bazookaOrder) {
      const ord = state.bazookaOrder;
      const parts = ord.targetLayers.map((id, idx) => {
        const placed = ord.currentLayers[idx];
        const short = INGREDIENTS[id].shortLabel;
        if (placed !== undefined) return placed === id ? `✓${short}` : `✗${short}`;
        return idx === ord.currentLayers.length ? `▶${short}` : short;
      });
      ctx.fillStyle = '#f5d428';
      ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(`🍔 ${ord.recipeName} (${ord.orderIndex}/${ord.totalOrders}):`, 18, 82);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(parts.join(' · ').slice(0, 54), 18, 108);
    } else if (state.inVehicle) {
      ctx.fillText('Lenkrad greifen · [L3] Sitz · [A] Aussteigen', 18, 88);
    } else if (state.weaponName) {
      const magStr =
        state.weaponMagAmmo !== null &&
        state.weaponMagAmmo !== undefined &&
        state.weaponMagCapacity !== null &&
        state.weaponMagCapacity !== undefined
          ? ` ${state.weaponMagAmmo}/${state.weaponMagCapacity} (${state.weaponAmmo ?? 0})`
          : state.weaponAmmo !== null
            ? ` (${state.weaponAmmo})`
            : '';
      ctx.fillText(`🔫 ${state.weaponName}${magStr}`, 18, 88);
    } else {
      const modeTag = this.locomotionMode === 'controller' ? 'Hand' : 'Kopf';
      ctx.fillText(`L-Stick (${modeTag}·[L3]) · Holster: Hüfte/Schulter`, 18, 88);
    }

    // Row 3: Contextual prompt or VR weapon reload/pump hint
    if (state.promptText) {
      const vrPrompt = state.promptText
        .replace(/\[F\]/g, '[A]')
        .replace(/\[E\]/g, '[A]')
        .replace(/\[Shift\]/g, '[Grip]');
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
      ctx.fillText(vrPrompt.slice(0, 44), 18, 144);
    } else if (state.weaponStatusHint) {
      ctx.fillStyle = '#2cf6ff';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(state.weaponStatusHint.slice(0, 44), 18, 144);
    } else {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('PALM CITY \'86 · VR-MODUS', 18, 144);
    }

    // Row 4: Live VR Render & Portal-Culling Telemetry Strip
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(6, 174, w - 12, 52);
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 174);
    ctx.lineTo(w - 10, 174);
    ctx.stroke();

    if (perf) {
      const fpsColor =
        perf.fps >= 66 ? '#4ade80' : perf.fps >= 48 ? '#facc15' : '#ff4c7c';
      ctx.font = 'bold 19px ui-monospace, "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = fpsColor;
      const fpsText = `${perf.fps} FPS · ${scalePct}%`;
      ctx.fillText(fpsText, 16, 207);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#bae6fd';
      ctx.font = '600 18px ui-monospace, "Cascadia Code", Consolas, monospace';
      const triK = Math.max(1, Math.round(perf.triangles / 1000));
      const cullTag = perf.totalZones > 0 ? ` · C${perf.culledZones}/${perf.totalZones}` : '';
      ctx.fillText(`${perf.drawCalls} DC · ${triK}kΔ${cullTag}`, w - 16, 207);
      ctx.textAlign = 'left';
    }

    this.statusTexture.needsUpdate = true;
  }

  private resetEdgeState(): void {
    this.snapTurnReady = true;
    this.prevInteractBtn = false;
    this.prevJumpBtn = false;
    this.prevCycleWeaponBtn = false;
    this.prevToggleMusicBtn = false;
    this.prevFireTrigger = false;
    this.prevLocoModeBtn = false;
    this.prevQualityModeBtn = false;
  }

  private buildWristHud(): void {
    // Position slightly above & angled toward the player's eyes on the left wrist
    this.wristHudGroup.position.set(0.04, 0.085, 0.06);
    this.wristHudGroup.rotation.set(-0.65, 0.45, 0.15);

    // Backing plate
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f101c,
      roughness: 0.7,
      metalness: 0.2,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.23, 0.008), frameMat);
    frame.position.set(0, -0.005, -0.006);
    this.wristHudGroup.add(frame);

    // Live minimap plane
    const mapMat = new THREE.MeshBasicMaterial({
      map: this.minimapTexture,
    });
    const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.145), mapMat);
    mapMesh.position.set(0, 0.029, 0);
    this.wristHudGroup.add(mapMesh);

    // Status, prompt & telemetry strip below minimap
    const statusMat = new THREE.MeshBasicMaterial({
      map: this.statusTexture,
      transparent: true,
    });
    const statusMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.075), statusMat);
    statusMesh.position.set(0, -0.082, 0.001);
    this.wristHudGroup.add(statusMesh);
  }

  public dispose(): void {
    this.abortController.abort();
    for (let i = 0; i < this.cleanupCallbacks.length; i++) {
      this.cleanupCallbacks[i]();
    }
    this.cleanupCallbacks.length = 0;
  }
}
