import type { InputState } from '../types';
import type { SafeSpaceMode } from '../ui/SafeSpaceUi';

export interface InputControllerHooks {
  isPaused: () => boolean;
  isDriving: () => boolean;
  isSeated: () => boolean;
  isDevPanelOpen: () => boolean;
  isArcadePlaying?: () => boolean;
  onExitArcade?: () => void;
  getSafeSpaceMode: () => SafeSpaceMode;
  onPointerLockChange: (locked: boolean) => void;
  onBeforeUnload: () => void;
  onToggleDevPanel: () => void;
  onCloseDevPanel: () => void;
  onExitSafeSpace: () => void;
  onWardrobeRotate: (deltaYaw: number) => void;
  onTvStep: (delta: -1 | 1) => void;
  onMouseMove: (dx: number, dy: number) => void;
  onFirePress: () => void;
  onAltFirePress?: () => void;
  onCycleWeapon: (delta: 1 | -1) => void;
  onCycleRadio?: (delta: 1 | -1) => void;
  onSelectWeaponSlot: (slotIndex: number) => void;
  onOpenChat?: () => void;
  isChatOpen?: () => boolean;
}

/**
 * Owns desktop keyboard, mouse, wheel, and pointer-lock listeners with clean teardown (`dispose()`).
 */
export class InputController {
  public readonly state: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    jump: false,
    handbrake: false,
    interactPressed: false,
    toggleCameraPressed: false,
    toggleMusicPressed: false,
    cycleRadioPressed: false,
  };

  public isFireHeld = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly hooks: InputControllerHooks;

  constructor(canvas: HTMLCanvasElement, hooks: InputControllerHooks) {
    this.canvas = canvas;
    this.hooks = hooks;

    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    this.canvas.addEventListener('click', this.onCanvasClick);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  public clearHeldInputs(): void {
    this.state.forward = false;
    this.state.backward = false;
    this.state.left = false;
    this.state.right = false;
    this.state.sprint = false;
    this.state.jump = false;
    this.state.handbrake = false;
    this.isFireHeld = false;
  }

  public clearOneShotFlags(): void {
    this.state.interactPressed = false;
    this.state.toggleCameraPressed = false;
    this.state.cycleRadioPressed = false;
  }

  public dispose(): void {
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  private readonly onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    if (!locked) {
      this.clearHeldInputs();
    }
    this.hooks.onPointerLockChange(locked);
  };

  private readonly onBeforeUnload = (): void => {
    this.hooks.onBeforeUnload();
  };

  private readonly onCanvasClick = (): void => {
    if (!this.hooks.isPaused() && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock();
    }
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (
      this.hooks.isPaused() ||
      this.hooks.isDriving() ||
      this.hooks.isSeated() ||
      document.pointerLockElement !== this.canvas
    ) {
      return;
    }
    if (e.button === 0) {
      this.isFireHeld = true;
      this.hooks.onFirePress();
    } else if (e.button === 2) {
      this.hooks.onAltFirePress?.();
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (document.pointerLockElement === this.canvas) {
      e.preventDefault();
    }
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.isFireHeld = false;
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (
      this.hooks.isPaused() ||
      document.pointerLockElement !== this.canvas
    ) {
      return;
    }
    const delta: 1 | -1 = e.deltaY > 0 ? 1 : -1;
    if (this.hooks.isDriving()) {
      this.hooks.onCycleRadio?.(delta);
      return;
    }
    this.hooks.onCycleWeapon(delta);
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.hooks.isPaused() || document.pointerLockElement !== this.canvas) return;
    if (!this.hooks.isDriving()) {
      this.hooks.onMouseMove(e.movementX, e.movementY);
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    // Never intercept typing inside text inputs (e.g. player rename field in ESC menu)
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if (e.altKey && e.code === 'KeyD') {
      e.preventDefault();
      this.hooks.onToggleDevPanel();
      return;
    }

    if (e.code === 'Escape' && this.hooks.isArcadePlaying?.()) {
      e.preventDefault();
      this.hooks.onExitArcade?.();
      return;
    }

    const ssMode = this.hooks.getSafeSpaceMode();
    if (e.code === 'Escape' && ssMode !== 'none') {
      e.preventDefault();
      this.hooks.onExitSafeSpace();
      return;
    }

    if (ssMode !== 'none') {
      if (ssMode === 'wardrobe') {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          this.hooks.onWardrobeRotate(-0.55);
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          this.hooks.onWardrobeRotate(0.55);
        }
      } else if (ssMode === 'tv') {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          this.hooks.onTvStep(-1);
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          this.hooks.onTvStep(1);
        } else if (e.code === 'KeyF' || e.code === 'KeyE') {
          this.hooks.onExitSafeSpace();
        }
      }
      return;
    }

    if (e.code === 'Escape' && this.hooks.isDevPanelOpen()) {
      e.preventDefault();
      this.hooks.onCloseDevPanel();
      return;
    }

    if (e.code === 'KeyM') {
      this.state.toggleMusicPressed = true;
      return;
    }

    if (this.hooks.isPaused()) return;

    if (e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.hooks.onOpenChat?.();
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.sprint = true;
        break;
      case 'Space':
        this.state.jump = true;
        this.state.handbrake = true;
        break;
      case 'KeyF':
      case 'KeyE':
        this.state.interactPressed = true;
        break;
      case 'KeyV':
        this.state.toggleCameraPressed = true;
        break;
      case 'KeyR':
        this.state.cycleRadioPressed = true;
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
        if (!this.hooks.isDriving()) {
          this.hooks.onSelectWeaponSlot(Number(e.code.charAt(5)) - 1);
        }
        break;
      default:
        break;
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.sprint = false;
        break;
      case 'Space':
        this.state.jump = false;
        this.state.handbrake = false;
        break;
      default:
        break;
    }
  };
}
