import * as THREE from 'three';
import type { GrabbableProp } from '../types';
import type { VrGrabSystem } from './VrGrabSystem';

export interface VrBinocularsCallbacks {
  onZoomToggle?: (active: boolean, hand: 'left' | 'right', prop: GrabbableProp) => void;
}

const EYE_ENGAGE_DIST = 0.24;
const EYE_RELEASE_DIST = 0.29;
const TELEPHOTO_FOV = 16; // ~4x optical zoom across the bay

/**
 * Real Optical Telephoto Zoom system for grabbable VR Binoculars.
 *
 * Because WebXR overrides the stereo eye projection matrices each frame, narrowing the main
 * camera FOV is ignored by headsets. Instead, when the player lifts a pair of grabbable
 * binoculars (`prop.isBinoculars`) up to their eyes, this system renders a crisp live 4x
 * telephoto feed (`fov = 16°`) into an offscreen `WebGLRenderTarget` and displays it through
 * a twin-circle masked eyepiece lens directly in front of the player's eyes.
 * Zero per-frame allocations; 0.0 ms GPU cost when binoculars are lowered.
 */
export class VrBinocularsSystem {
  private readonly rt: THREE.WebGLRenderTarget;
  private readonly zoomCamera: THREE.PerspectiveCamera;
  private readonly overlayMesh: THREE.Mesh;
  private readonly overlayUniforms: {
    uMap: { value: THREE.Texture };
  };

  private active = false;
  private activeHand: 'left' | 'right' | null = null;
  private activeProp: GrabbableProp | null = null;

  // Scratch math objects (0 per-frame allocations)
  private readonly propPosTmp = new THREE.Vector3();
  private readonly forwardTmp = new THREE.Vector3();
  private readonly offsetTmp = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly callbacks: VrBinocularsCallbacks = {}
  ) {
    this.rt = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.zoomCamera = new THREE.PerspectiveCamera(TELEPHOTO_FOV, 1, 0.35, 1280);

    this.overlayUniforms = {
      uMap: { value: this.rt.texture },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.overlayUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec2 vUv;
        void main() {
          // Twin overlapping circular binocular eyepiece mask
          vec2 pL = (vUv - vec2(0.37, 0.5)) * vec2(1.45, 1.0);
          vec2 pR = (vUv - vec2(0.63, 0.5)) * vec2(1.45, 1.0);
          float d = min(length(pL), length(pR));

          float mask = 1.0 - smoothstep(0.39, 0.425, d);
          float rim = smoothstep(0.37, 0.395, d) * (1.0 - smoothstep(0.395, 0.42, d));

          // Subtle telephoto optical tint & center rangefinder crosshairs
          vec3 sceneCol = texture2D(uMap, vUv).rgb;
          float vig = 1.0 - smoothstep(0.24, 0.41, d) * 0.38;
          vec3 col = sceneCol * vig;

          vec2 c = abs(vUv - vec2(0.5));
          float crossH = step(c.y, 0.0022) * step(0.018, c.x) * step(c.x, 0.095);
          float crossV = step(c.x, 0.0022) * step(0.018, c.y) * step(c.y, 0.095);
          float reticle = clamp(crossH + crossV, 0.0, 1.0);
          col = mix(col, vec3(0.17, 0.96, 1.0), reticle * 0.55);

          // Crisp dark surround outside the lenses + thin cyan optical ring
          vec3 finalRgb = mix(vec3(0.01, 0.01, 0.02), col, mask);
          finalRgb += vec3(0.14, 0.72, 0.85) * rim * 0.45;
          gl_FragColor = vec4(finalRgb, 0.985);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    this.overlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), mat);
    this.overlayMesh.name = 'VrBinocularsOpticalOverlay';
    this.overlayMesh.visible = false;
    this.overlayMesh.renderOrder = 997;
    scene.add(this.overlayMesh);
  }

  public isActive(): boolean {
    return this.active;
  }

  public reset(): void {
    this.active = false;
    this.activeHand = null;
    this.activeProp = null;
    this.overlayMesh.visible = false;
  }

  public updateAndRender(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    inVr: boolean,
    vrGrab: VrGrabSystem,
    headWorldPos: THREE.Vector3,
    headWorldQuat: THREE.Quaternion
  ): void {
    if (!inVr) {
      if (this.active) this.reset();
      return;
    }

    const leftProp = vrGrab.getLeftHeldProp();
    const rightProp = vrGrab.getRightHeldProp();
    let candidate: GrabbableProp | null = null;
    let candidateHand: 'left' | 'right' | null = null;

    if (rightProp?.isBinoculars) {
      candidate = rightProp;
      candidateHand = 'right';
    } else if (leftProp?.isBinoculars) {
      candidate = leftProp;
      candidateHand = 'left';
    }

    if (!candidate || !candidateHand) {
      if (this.active && this.activeHand && this.activeProp) {
        const prevHand = this.activeHand;
        const prevProp = this.activeProp;
        this.reset();
        this.callbacks.onZoomToggle?.(false, prevHand, prevProp);
      }
      return;
    }

    candidate.mesh.getWorldPosition(this.propPosTmp);
    this.propPosTmp.y += candidate.centerOffsetY;
    const dist = this.propPosTmp.distanceTo(headWorldPos);
    const threshold = this.active ? EYE_RELEASE_DIST : EYE_ENGAGE_DIST;

    if (dist > threshold) {
      if (this.active && this.activeHand && this.activeProp) {
        const prevHand = this.activeHand;
        const prevProp = this.activeProp;
        this.reset();
        this.callbacks.onZoomToggle?.(false, prevHand, prevProp);
      }
      return;
    }

    if (!this.active) {
      this.active = true;
      this.activeHand = candidateHand;
      this.activeProp = candidate;
      this.callbacks.onZoomToggle?.(true, candidateHand, candidate);
    }

    // Align telephoto camera slightly ahead of the binoculars along the headset gaze
    // (using headset orientation avoids hand-jitter nausea at 4x magnification!)
    this.forwardTmp.set(0, 0, -1).applyQuaternion(headWorldQuat);
    this.zoomCamera.position.copy(headWorldPos).addScaledVector(this.forwardTmp, 0.35);
    this.zoomCamera.quaternion.copy(headWorldQuat);
    this.zoomCamera.updateMatrixWorld(true);

    // Capture live 4x telephoto view without corrupting WebXR stereo pipeline
    this.overlayMesh.visible = false;
    const prevPropVis = candidate.mesh.visible;
    candidate.mesh.visible = false;

    const prevXrEnabled = renderer.xr.enabled;
    const prevTarget = renderer.getRenderTarget();
    renderer.xr.enabled = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, this.zoomCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXrEnabled;

    candidate.mesh.visible = prevPropVis;

    // Position the twin-eyepiece optical lens cleanly in front of the eyes
    this.offsetTmp.set(0, 0, -0.26).applyQuaternion(headWorldQuat);
    this.overlayMesh.position.copy(headWorldPos).add(this.offsetTmp);
    this.overlayMesh.quaternion.copy(headWorldQuat);
    this.overlayMesh.visible = true;
  }

  public dispose(): void {
    this.rt.dispose();
  }
}
