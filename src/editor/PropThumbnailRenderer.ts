import * as THREE from 'three';
import { WorldBuilder, type BuildKitContext } from '../world/kit/BuildKit';
import { createCanvas } from '../world/kit/MaterialLibrary';
import { isEditorBuildMode, setEditorBuildMode } from '../world/editor/EditorData';
import { PROP_CATALOG } from '../world/editor/PropRegistry';

const THUMB_SIZE = 128;
const CAM_FOV_DEG = 32;

// Precomputed linear-to-sRGB + gentle exposure boost LUT for WebGLRenderTarget pixels
const LINEAR_TO_SRGB_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const lin = (i / 255) * 1.35;
  const mapped = lin / (1 + lin * 0.25); // soft highlight roll-off
  const srgb = mapped <= 0.0031308 ? mapped * 12.92 : 1.055 * Math.pow(mapped, 1 / 2.2) - 0.055;
  LINEAR_TO_SRGB_LUT[i] = Math.min(255, Math.max(0, Math.round(srgb * 255)));
}

function copyClonedLights(sourceScene: THREE.Scene, targetScene: THREE.Scene): void {
  let placedKeyLight = false;
  sourceScene.traverse((obj) => {
    if (obj instanceof THREE.DirectionalLight && !placedKeyLight) {
      const cloned = obj.clone();
      cloned.castShadow = false;
      cloned.color.setHex(0xfff6e8);
      cloned.intensity = 2.6;
      cloned.position.set(8, 14, 10);
      targetScene.add(cloned);
      placedKeyLight = true;
    } else if (obj instanceof THREE.HemisphereLight) {
      const cloned = obj.clone();
      cloned.color.setHex(0xdbeafe);
      cloned.groundColor.setHex(0x475569);
      cloned.intensity = 1.55;
      targetScene.add(cloned);
    }
  });
}

function disposeGroupGeometries(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}

/**
 * Renders 96×96 procedural 3D thumbnails for every prop in `PROP_CATALOG`
 * using the existing WebGLRenderer and lighting from `mainScene` (zero extra
 * Three.js light instantiations and zero external image assets).
 */
export function renderPropCatalogThumbnails(
  renderer: THREE.WebGLRenderer,
  mainScene: THREE.Scene
): Map<string, string> {
  const thumbnails = new Map<string, string>();
  const previewScene = new THREE.Scene();
  previewScene.background = new THREE.Color(0x283246);
  previewScene.environment = mainScene.environment;
  copyClonedLights(mainScene, previewScene);

  const previewCam = new THREE.PerspectiveCamera(CAM_FOV_DEG, 1, 0.05, 120);
  const renderTarget = new THREE.WebGLRenderTarget(THUMB_SIZE, THUMB_SIZE, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });

  const pixelBuffer = new Uint8Array(THUMB_SIZE * THUMB_SIZE * 4);
  const [outCanvas, outCtx] = createCanvas(THUMB_SIZE, THUMB_SIZE);
  const imgData = outCtx.createImageData(THUMB_SIZE, THUMB_SIZE);

  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  const prevTarget = renderer.getRenderTarget();
  const prevShadowEnabled = renderer.shadowMap.enabled;
  const prevEditorMode = isEditorBuildMode();

  renderer.shadowMap.enabled = false;
  setEditorBuildMode(false);

  const dummyCtx: BuildKitContext = {
    scene: previewScene,
    colliders: [],
    solidVehicleColliders: [],
    worldMeshes: [],
  };

  try {
    const fovRad = THREE.MathUtils.degToRad(CAM_FOV_DEG);
    const halfFovTan = Math.tan(fovRad * 0.5);

    for (let i = 0; i < PROP_CATALOG.length; i++) {
      const def = PROP_CATALOG[i];
      const wb = new WorldBuilder(dummyCtx, `thumb-${def.type}`, previewScene);
      def.build(wb);
      wb.flush();

      wb.group.updateMatrixWorld(true);
      box.setFromObject(wb.group);
      if (box.isEmpty()) {
        center.set(0, 0.5, 0);
        size.set(1, 1, 1);
      } else {
        box.getCenter(center);
        box.getSize(size);
      }

      const radius = Math.max(0.32, size.length() * 0.5);
      const dist = (radius / halfFovTan) * 0.94;
      const az = THREE.MathUtils.degToRad(36);
      const el = THREE.MathUtils.degToRad(22);
      const cosEl = Math.cos(el);

      previewCam.position.set(
        center.x + Math.sin(az) * cosEl * dist,
        center.y + Math.sin(el) * dist,
        center.z + Math.cos(az) * cosEl * dist
      );
      previewCam.lookAt(center);
      previewCam.near = Math.max(0.02, dist - radius * 3);
      previewCam.far = dist + radius * 4;
      previewCam.updateProjectionMatrix();

      renderer.setRenderTarget(renderTarget);
      renderer.clear(true, true, true);
      renderer.render(previewScene, previewCam);
      renderer.readRenderTargetPixels(renderTarget, 0, 0, THUMB_SIZE, THUMB_SIZE, pixelBuffer);

      // Flip WebGL bottom-up rows and convert linear RenderTarget RGB to bright sRGB
      const rowBytes = THUMB_SIZE * 4;
      const dstData = imgData.data;
      for (let y = 0; y < THUMB_SIZE; y++) {
        const srcRow = (THUMB_SIZE - 1 - y) * rowBytes;
        const dstRow = y * rowBytes;
        for (let x = 0; x < rowBytes; x += 4) {
          dstData[dstRow + x] = LINEAR_TO_SRGB_LUT[pixelBuffer[srcRow + x]];
          dstData[dstRow + x + 1] = LINEAR_TO_SRGB_LUT[pixelBuffer[srcRow + x + 1]];
          dstData[dstRow + x + 2] = LINEAR_TO_SRGB_LUT[pixelBuffer[srcRow + x + 2]];
          dstData[dstRow + x + 3] = 255;
        }
      }
      outCtx.putImageData(imgData, 0, 0);
      thumbnails.set(def.type, outCanvas.toDataURL('image/png'));

      disposeGroupGeometries(wb.group);
      previewScene.remove(wb.group);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.enabled = prevShadowEnabled;
    setEditorBuildMode(prevEditorMode);
    renderTarget.dispose();
  }

  return thumbnails;
}
