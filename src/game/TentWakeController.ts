import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import type { PlayerController } from '../player/PlayerController';
import type { CameraMode, InputState, World } from '../types';
import type { VrSystem } from '../vr/VrSystem';

export interface TentWakeDeps {
  readonly world: World;
  readonly player: PlayerController;
  readonly audio: AudioEngine;
  readonly setDesktopBlackout: (alpha: number) => void;
  readonly showToast: (msg: string) => void;
}

type WakePhase = 'idle' | 'sleep-fade' | 'blinking' | 'awaiting-zipper' | 'exiting';

const SLEEP_FADE_SEC = 0.65;
const BLINK_DURATION_SEC = 1.75;
const EXIT_DURATION_SEC = 1.15;
const SEATED_EYE_Y_OFFSET = 0.56;
const STANDING_EYE_Y_OFFSET = 1.62;
const VR_SEATED_RIG_OFFSET_Y = -0.72;
const ZIPPER_TOUCH_RADIUS = 0.28;
const ZIPPER_GRIP_RADIUS = 0.44;
const EAST_YAW = -Math.PI * 0.5;

/**
 * Evaluates a natural drowsy 2-blink wake-up curve in [0, 1] (1 = eyes shut, 0 = eyes wide open).
 */
function evaluateBlinkCurve(t: number): number {
  if (t < 0.34) return 1.0;
  if (t < 0.74) {
    // First drowsy peek
    const k = (t - 0.34) / 0.4;
    return THREE.MathUtils.lerp(1.0, 0.26, Math.sin(k * Math.PI * 0.5));
  }
  if (t < 1.04) {
    // Blink shut again
    const k = (t - 0.74) / 0.3;
    return THREE.MathUtils.lerp(0.26, 0.94, Math.sin(k * Math.PI * 0.5));
  }
  if (t < BLINK_DURATION_SEC) {
    // Eyes open clearly into the warm tent
    const k = (t - 1.04) / (BLINK_DURATION_SEC - 1.04);
    const smooth = k * k * (3 - 2 * k);
    return THREE.MathUtils.lerp(0.94, 0.0, smooth);
  }
  return 0.0;
}

/**
 * Coordinates the interactive tent wake-up sequence for both Desktop and WebXR VR:
 * - Fresh save start & resting in the Skid Row starter tent
 * - VR-comfortable (zero forced camera roll/pitch; full 6DoF head tracking; stereo eyelid blink)
 * - Interactive tent zipper opening (VR hand touch/grip with haptics OR [F]/[A] button)
 * - Muffled tent audio opening up to Ocean Drive surf when unzipped
 */
export class TentWakeController {
  private phase: WakePhase = 'idle';
  private timer = 0;
  private savedDesktopCamMode: CameraMode = 'third';
  private pendingRestToast = false;
  private readonly handTipScratch = new THREE.Vector3();
  private readonly lookTargetScratch = new THREE.Vector3();

  constructor(private readonly deps: TentWakeDeps) {}

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  public getPromptText(inVr: boolean): string | null {
    if (this.phase === 'awaiting-zipper') {
      return inVr
        ? '✋ Reißverschluss greifen oder [A] — Zelt öffnen'
        : '[F] Reißverschluss öffnen & aufstehen';
    }
    if (this.phase === 'blinking') {
      return 'Aufwachen im Zelt...';
    }
    return null;
  }

  /**
   * Starts the wake-up sequence inside the player's Skid Row tent.
   * Set `withSleepFade = true` when triggered by resting/saving in the tent.
   */
  public start(withSleepFade = false, onRestToast = false): void {
    const tent = this.deps.world.playerTent;
    if (!tent) return;

    const { player, audio } = this.deps;
    this.savedDesktopCamMode = player.cameraMode;
    this.pendingRestToast = onRestToast;
    this.timer = 0;

    if (withSleepFade) {
      this.phase = 'sleep-fade';
      return;
    }

    this.enterTentSeatedState();
    this.phase = 'blinking';
    audio.setTentMuffle(1.0);
  }

  /**
   * Immediately cancels any active wake-up sequence (e.g. profile switch / era jump).
   */
  public cancel(vr?: VrSystem): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.timer = 0;
    this.deps.setDesktopBlackout(0);
    vr?.setWakeBlackout(0);
    this.deps.audio.setTentMuffle(0);
    this.deps.world.playerTent?.openFlap();
    this.deps.player.cameraMode = this.savedDesktopCamMode;
    this.deps.player.avatar.setVisible(this.savedDesktopCamMode === 'third');
  }

  private enterTentSeatedState(): void {
    const tent = this.deps.world.playerTent;
    if (!tent) return;
    const { player } = this.deps;

    tent.setFlapClosedImmediate();
    player.teleport(tent.insideSpot.x, tent.insideSpot.y, tent.insideSpot.z, EAST_YAW);
    player.pitch = 0.22;
    player.avatar.setVisible(false);
  }

  private triggerZipperOpen(vr?: VrSystem, hand?: 'left' | 'right'): void {
    const tent = this.deps.world.playerTent;
    if (!tent || this.phase !== 'awaiting-zipper') return;

    tent.openFlap();
    this.deps.audio.playTentZipper();
    if (vr && hand) {
      vr.pulseHaptics(hand, 0.55, 45);
    }
    if (vr) {
      vr.setWakeBlackout(0, 0.42);
    }
    this.phase = 'exiting';
    this.timer = 0;
  }

  public update(
    dt: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    inVr: boolean,
    vr?: VrSystem,
    leftGripDown = false,
    rightGripDown = false
  ): void {
    if (this.phase === 'idle') return;
    const tent = this.deps.world.playerTent;
    if (!tent) {
      this.cancel(vr);
      return;
    }

    const { player, audio, setDesktopBlackout, showToast } = this.deps;
    this.timer += Math.min(dt, 0.05);

    if (this.phase === 'sleep-fade') {
      const k = THREE.MathUtils.clamp(this.timer / SLEEP_FADE_SEC, 0, 1);
      const blackout = k * k;
      if (inVr) {
        vr?.setWakeBlackout(blackout);
        setDesktopBlackout(0);
      } else {
        setDesktopBlackout(blackout);
        vr?.setWakeBlackout(0);
      }
      audio.setTentMuffle(blackout);

      if (this.timer >= SLEEP_FADE_SEC) {
        this.enterTentSeatedState();
        this.phase = 'blinking';
        this.timer = 0;
      }
      return;
    }

    if (this.phase === 'blinking') {
      const blackout = evaluateBlinkCurve(this.timer);
      if (inVr) {
        vr?.setWakeBlackout(blackout);
        setDesktopBlackout(0);
        if (vr) {
          vr.cameraRig.position.set(
            tent.insideSpot.x,
            tent.insideSpot.y + VR_SEATED_RIG_OFFSET_Y,
            tent.insideSpot.z
          );
          vr.cameraRig.rotation.y = EAST_YAW;
        }
      } else {
        setDesktopBlackout(blackout);
        vr?.setWakeBlackout(0);
        // Gentle gaze settle from tent canopy down toward the glowing orange zipper
        const k = THREE.MathUtils.clamp(this.timer / BLINK_DURATION_SEC, 0, 1);
        player.pitch = THREE.MathUtils.lerp(0.24, 0.04, k * k * (3 - 2 * k));
        this.applyDesktopTentCamera(camera, tent.insideSpot.x, tent.insideSpot.y + SEATED_EYE_Y_OFFSET, tent.insideSpot.z);
      }
      audio.setTentMuffle(1.0);

      if (this.timer >= BLINK_DURATION_SEC) {
        this.phase = 'awaiting-zipper';
        this.timer = 0;
        if (inVr) vr?.setWakeBlackout(0);
        else setDesktopBlackout(0);
        if (this.pendingRestToast) {
          this.pendingRestToast = false;
          showToast('☀ Ausgeruht — zieh am Reißverschluss oder drücke [F]/[A] zum Aufstehen!');
        }
      }
      return;
    }

    if (this.phase === 'awaiting-zipper') {
      audio.setTentMuffle(1.0);
      if (inVr && vr) {
        vr.setWakeBlackout(0);
        setDesktopBlackout(0);
        vr.cameraRig.position.set(
          tent.insideSpot.x,
          tent.insideSpot.y + VR_SEATED_RIG_OFFSET_Y,
          tent.insideSpot.z
        );
        vr.cameraRig.rotation.y = EAST_YAW;

        // Interactive VR hand reach / grab on the glowing zipper pull
        const checkHand = (hand: 'left' | 'right', gripDown: boolean): boolean => {
          vr.getHandTipWorldPosition(hand, this.handTipScratch);
          const dist = this.handTipScratch.distanceTo(tent.zipperHandleWorldPos);
          return dist <= (gripDown ? ZIPPER_GRIP_RADIUS : ZIPPER_TOUCH_RADIUS);
        };
        if (checkHand('right', rightGripDown)) {
          this.triggerZipperOpen(vr, 'right');
          return;
        }
        if (checkHand('left', leftGripDown)) {
          this.triggerZipperOpen(vr, 'left');
          return;
        }
      } else {
        setDesktopBlackout(0);
        this.applyDesktopTentCamera(camera, tent.insideSpot.x, tent.insideSpot.y + SEATED_EYE_Y_OFFSET, tent.insideSpot.z);
      }

      if (input.interactPressed) {
        this.triggerZipperOpen(vr);
      }
      return;
    }

    // phase === 'exiting'
    const k = THREE.MathUtils.clamp(this.timer / EXIT_DURATION_SEC, 0, 1);
    const smooth = k * k * (3 - 2 * k);
    audio.setTentMuffle(1.0 - smooth);

    const curX = THREE.MathUtils.lerp(tent.insideSpot.x, tent.exitSpot.x, smooth);
    const curY = THREE.MathUtils.lerp(tent.insideSpot.y, tent.exitSpot.y, smooth);
    const curZ = THREE.MathUtils.lerp(tent.insideSpot.z, tent.exitSpot.z, smooth);

    if (inVr && vr) {
      const rigYOffset = THREE.MathUtils.lerp(VR_SEATED_RIG_OFFSET_Y, 0, smooth);
      vr.cameraRig.position.set(curX, curY + rigYOffset, curZ);
      vr.cameraRig.rotation.y = EAST_YAW;
      player.body.x = curX;
      player.body.y = curY;
      player.body.z = curZ;
      player.position.set(curX, curY, curZ);
    } else {
      const eyeOffset = THREE.MathUtils.lerp(SEATED_EYE_Y_OFFSET, STANDING_EYE_Y_OFFSET, smooth);
      this.applyDesktopTentCamera(camera, curX, curY + eyeOffset, curZ);
    }

    if (k >= 1) {
      this.phase = 'idle';
      this.timer = 0;
      audio.setTentMuffle(0);
      setDesktopBlackout(0);
      vr?.setWakeBlackout(0);

      player.teleport(tent.exitSpot.x, tent.exitSpot.y, tent.exitSpot.z, EAST_YAW);
      player.pitch = 0.02;
      player.cameraMode = this.savedDesktopCamMode;
      player.avatar.setVisible(!inVr && this.savedDesktopCamMode === 'third');
    }
  }

  private applyDesktopTentCamera(
    camera: THREE.PerspectiveCamera,
    eyeX: number,
    eyeY: number,
    eyeZ: number
  ): void {
    const { player } = this.deps;
    const cosPitch = Math.cos(player.pitch);
    const lookDirX = -Math.sin(player.yaw) * cosPitch;
    const lookDirY = Math.sin(player.pitch);
    const lookDirZ = -Math.cos(player.yaw) * cosPitch;

    camera.position.set(eyeX, eyeY, eyeZ);
    this.lookTargetScratch.set(eyeX + lookDirX, eyeY + lookDirY, eyeZ + lookDirZ);
    camera.lookAt(this.lookTargetScratch);
  }
}
