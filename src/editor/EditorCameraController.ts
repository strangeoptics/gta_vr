import * as THREE from 'three';

const MIN_FLY_SPEED = 4;
const MAX_FLY_SPEED = 140;
const LOOK_SENSITIVITY = 0.0032;
const MAX_PITCH = THREE.MathUtils.degToRad(86);

function isEditableFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Desktop Freecam for the World Editor:
 * - Hold Right Mouse Button + drag to look, + WASD / Q / E to fly
 * - Arrow keys fly even without holding Right Mouse Button
 * - Mouse wheel zooms forward/back (or adjusts fly speed while holding Right Mouse Button)
 * - Shift = 3x speed, Alt = 0.25x precision speed
 */
export class EditorCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private yaw = 0;
  private pitch = -0.32;
  private flySpeed = 24;
  private looking = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly keys = new Set<string>();

  // Scratch vectors (zero hot-loop allocations)
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly moveDelta = new THREE.Vector3();
  private readonly focusBox = new THREE.Box3();
  private readonly focusCenter = new THREE.Vector3();
  private readonly focusSize = new THREE.Vector3();

  private readonly onMouseDownBound: (e: MouseEvent) => void;
  private readonly onMouseMoveBound: (e: MouseEvent) => void;
  private readonly onMouseUpBound: (e: MouseEvent) => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.camera.rotation.order = 'YXZ';
    this.applyRotation();

    this.onMouseDownBound = (e) => this.handleMouseDown(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onMouseUpBound = (e) => this.handleMouseUp(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => {
      this.looking = false;
      this.keys.clear();
    };

    domElement.addEventListener('mousedown', this.onMouseDownBound);
    domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    domElement.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public isLooking(): boolean {
    return this.looking;
  }

  public getFlySpeed(): number {
    return this.flySpeed;
  }

  public teleportTo(x: number, y: number, z: number, yawRad: number, pitchRad = -0.28): void {
    this.camera.position.set(x, y, z);
    this.yaw = yawRad;
    this.pitch = THREE.MathUtils.clamp(pitchRad, -MAX_PITCH, MAX_PITCH);
    this.applyRotation();
  }

  public focusOnObject(obj: THREE.Object3D): void {
    this.focusBox.setFromObject(obj);
    if (this.focusBox.isEmpty()) {
      obj.getWorldPosition(this.focusCenter);
      this.focusSize.set(2, 2, 2);
    } else {
      this.focusBox.getCenter(this.focusCenter);
      this.focusBox.getSize(this.focusSize);
    }
    const radius = Math.max(1.5, this.focusSize.length() * 0.5);
    const dist = Math.min(48, Math.max(4.5, radius * 2.6));

    this.camera.getWorldDirection(this.forward);
    this.camera.position.copy(this.focusCenter).addScaledVector(this.forward, -dist);
    if (this.camera.position.y < this.focusCenter.y + 1.2) {
      this.camera.position.y = this.focusCenter.y + Math.max(1.8, radius * 0.65);
    }
    this.camera.lookAt(this.focusCenter);
    this.camera.rotation.order = 'YXZ';
    this.yaw = this.camera.rotation.y;
    this.pitch = THREE.MathUtils.clamp(this.camera.rotation.x, -MAX_PITCH, MAX_PITCH);
    this.applyRotation();
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.1);
    let forwardInput = 0;
    let rightInput = 0;
    let upInput = 0;

    if (this.looking) {
      if (this.keys.has('KeyW')) forwardInput += 1;
      if (this.keys.has('KeyS')) forwardInput -= 1;
      if (this.keys.has('KeyD')) rightInput += 1;
      if (this.keys.has('KeyA')) rightInput -= 1;
      if (this.keys.has('KeyE') || this.keys.has('Space')) upInput += 1;
      if (this.keys.has('KeyQ')) upInput -= 1;
    }

    if (this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('ArrowRight')) rightInput += 1;
    if (this.keys.has('ArrowLeft')) rightInput -= 1;
    if (this.keys.has('PageUp')) upInput += 1;
    if (this.keys.has('PageDown')) upInput -= 1;

    if (forwardInput === 0 && rightInput === 0 && upInput === 0) return;

    this.camera.getWorldDirection(this.forward);
    this.right.crossVectors(this.forward, this.camera.up).normalize();

    this.moveDelta.set(0, 0, 0);
    this.moveDelta.addScaledVector(this.forward, forwardInput);
    this.moveDelta.addScaledVector(this.right, rightInput);
    this.moveDelta.y += upInput;

    if (this.moveDelta.lengthSq() > 1e-6) {
      this.moveDelta.normalize();
      let speed = this.flySpeed;
      if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) speed *= 3.0;
      if (this.keys.has('AltLeft') || this.keys.has('AltRight')) speed *= 0.25;
      this.camera.position.addScaledVector(this.moveDelta, speed * clampedDt);
    }
  }

  public dispose(): void {
    this.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    this.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
  }

  private applyRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private handleMouseDown(e: MouseEvent): void {
    if (e.button === 2 || e.button === 1) {
      e.preventDefault();
      this.looking = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.looking) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * LOOK_SENSITIVITY, -MAX_PITCH, MAX_PITCH);
    this.applyRotation();
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 2 || e.button === 1) {
      this.looking = false;
    }
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    const dir = Math.sign(e.deltaY);
    if (this.looking) {
      const factor = dir < 0 ? 1.18 : 1 / 1.18;
      this.flySpeed = THREE.MathUtils.clamp(this.flySpeed * factor, MIN_FLY_SPEED, MAX_FLY_SPEED);
      return;
    }
    this.camera.getWorldDirection(this.forward);
    const step = (e.shiftKey ? 5.0 : 1.8) * (dir < 0 ? 1 : -1);
    this.camera.position.addScaledVector(this.forward, step);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (isEditableFormTarget(e.target)) return;
    if (e.ctrlKey || e.metaKey) return;
    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }
}
