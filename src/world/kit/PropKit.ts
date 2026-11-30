import * as THREE from 'three';
import type { WorldBuilder } from './BuildKit';
import { getSharedMaterials, getSolidMaterial } from './MaterialLibrary';

export interface PatioTableSetOptions {
  x: number;
  surfaceY: number;
  z: number;
  cupColor?: number;
}

/**
 * Grounded outdoor plastic patio table with tapered legs, napkin dispenser,
 * soda cup, and 2 detailed chairs with armrests (batched via WorldBuilder).
 */
export function addPatioTableSet(kit: WorldBuilder, opts: PatioTableSetOptions): void {
  const { x: tx, surfaceY: baseY, z: tz } = opts;
  kit.editable('patio-table', { anchorX: tx, anchorY: baseY, anchorZ: tz, label: 'Terrassentisch-Set' }, () => {
    const mats = getSharedMaterials();
    const plasticMat = getSolidMaterial(0xebe8e0, 0.5, 0.04);
    const chairSeatMat = getSolidMaterial(0x8c7656, 0.62, 0.04);
    const cupMat = getSolidMaterial(opts.cupColor ?? 0xdc2626, 0.4, 0.04);

    kit.placeBoxOn(1.14, 0.06, 1.14, tx, baseY + 0.71, tz, plasticMat, {
      collidePlayer: true,
      tag: 'patio-table',
      tier: 'detail',
    });
    kit.placeBoxOn(1.04, 0.06, 1.04, tx, baseY + 0.66, tz, plasticMat, { castShadow: false, tier: 'detail' });

    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.46, 0.46]) {
        kit.addStaticGeometry(
          new THREE.CylinderGeometry(0.032, 0.024, 0.71, 6),
          plasticMat,
          tx + sx,
          baseY + 0.355,
          tz + sz,
          { castShadow: false, tier: 'detail' }
        );
      }
    }

    // Tabletop napkin dispenser + soda cup
    kit.placeBoxOn(0.11, 0.14, 0.08, tx - 0.2, baseY + 0.77, tz + 0.1, mats.chrome, { castShadow: false, tier: 'detail' });
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.03, 0.13, 8),
      cupMat,
      tx + 0.22,
      baseY + 0.835,
      tz - 0.14,
      { castShadow: false, tier: 'detail' }
    );

    // 2 detailed chairs flanking table along Z
    for (const side of [-1, 1]) {
      const cz = tz + side * 0.88;
      kit.placeBoxOn(0.48, 0.05, 0.46, tx, baseY + 0.42, cz, chairSeatMat, { castShadow: false, tier: 'detail' });
      kit.placeBoxOn(0.48, 0.44, 0.05, tx, baseY + 0.46, cz + side * 0.21, chairSeatMat, { castShadow: false, tier: 'detail' });
      for (const ax of [-0.22, 0.22]) {
        kit.addBox(0.04, 0.04, 0.42, tx + ax, baseY + 0.62, cz, mats.darkMetal, { castShadow: false, tier: 'detail' });
        for (const az of [-0.18, 0.18]) {
          kit.placeBoxOn(0.035, 0.44, 0.035, tx + ax, baseY, cz + az, mats.darkMetal, { castShadow: false, tier: 'detail' });
        }
      }
    }
  });
}

/**
 * Grounded tapered street trash can with draped black garbage bag rim (batched).
 */
export function addTrashCan(
  kit: WorldBuilder,
  x: number,
  surfaceY: number,
  z: number,
  binHex = 0x7b7c46
): void {
  kit.editable('trash-can', { anchorX: x, anchorY: surfaceY, anchorZ: z, label: 'Mülleimer' }, () => {
    const trashMat = getSolidMaterial(binHex, 0.75, 0.04);
    const bagMat = getSolidMaterial(0x18181b, 0.42, 0.04);

    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.32, 0.25, 0.78, 8),
      trashMat,
      x,
      surfaceY + 0.39,
      z,
      { rotY: Math.PI * 0.125, castShadow: true, tier: 'detail' }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.35, 0.34, 0.14, 8),
      bagMat,
      x,
      surfaceY + 0.8,
      z,
      { rotY: Math.PI * 0.125, castShadow: false, tier: 'detail' }
    );

    kit.addCollider({
      minX: x - 0.34,
      maxX: x + 0.34,
      minY: surfaceY,
      maxY: surfaceY + 0.9,
      minZ: z - 0.34,
      maxZ: z + 0.34,
      tag: 'trash-can',
    });
  });
}

/**
 * Grounded wooden utility pole with top crossbar (batched).
 */
export function addUtilityPole(
  kit: WorldBuilder,
  x: number,
  surfaceY: number,
  z: number,
  height = 10.8
): void {
  kit.editable('utility-pole', { anchorX: x, anchorY: surfaceY, anchorZ: z, label: 'Strommast' }, () => {
    const woodPoleMat = getSolidMaterial(0x5c4636, 0.9, 0.02);
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.13, 0.17, height, 8),
      woodPoleMat,
      x,
      surfaceY + height * 0.5,
      z,
      { castShadow: true }
    );

    kit.addBox(0.14, 0.14, 1.8, x, surfaceY + height - 0.9, z, woodPoleMat, { castShadow: false });
    kit.addCollider({
      minX: x - 0.2,
      maxX: x + 0.2,
      minY: surfaceY,
      maxY: surfaceY + 4.0,
      minZ: z - 0.2,
      maxZ: z + 0.2,
      tag: 'utility-pole',
    });
  });
}

/**
 * Grounded angled sidewalk A-frame sandwich board sign.
 */
export function addAFrameSign(
  kit: WorldBuilder,
  x: number,
  surfaceY: number,
  z: number,
  yaw: number,
  frontMat: THREE.Material
): void {
  kit.editable('a-frame-sign', { anchorX: x, anchorY: surfaceY, anchorZ: z, label: 'Aufsteller-Schild' }, () => {
    const mats = getSharedMaterials();
    const aFrame = new THREE.Group();
    aFrame.position.set(x, surfaceY, z);
    aFrame.rotation.y = yaw;

    const panelF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.72), frontMat);
    panelF.position.set(0.16, 0.58, 0);
    panelF.rotation.z = 0.24;
    panelF.castShadow = true;

    const panelB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.72), mats.whiteTrim);
    panelB.position.set(-0.16, 0.58, 0);
    panelB.rotation.z = -0.24;
    panelB.castShadow = true;

    aFrame.add(panelF, panelB);
    kit.addEditableObject(aFrame, 'detail');
    kit.expandDetailBounds(x, z, 0.6);

    kit.addCollider({
      minX: x - 0.4,
      maxX: x + 0.4,
      minY: surfaceY,
      maxY: surfaceY + 1.2,
      minZ: z - 0.4,
      maxZ: z + 0.4,
      tag: 'a-frame-sign',
    });
  });
}

/**
 * Grounded glowing soda vending machine facing +X with 3D trim bezels & dispense slot.
 */
export function addVendingMachine(
  kit: WorldBuilder,
  x: number,
  surfaceY: number,
  z: number,
  frontMat: THREE.Material,
  sideMat: THREE.Material,
  tag = 'vending-machine'
): void {
  kit.editable(tag, { anchorX: x, anchorY: surfaceY, anchorZ: z, label: 'Getränkeautomat' }, () => {
    const mats = getSharedMaterials();
    kit.placeBoxOn(0.95, 2.18, 1.26, x, surfaceY, z, [
      frontMat, sideMat, sideMat, sideMat, sideMat, sideMat,
    ], {
      collidePlayer: true,
      tag,
      tier: 'shell',
    });
    kit.placeBoxOn(0.06, 2.18, 0.08, x + 0.49, surfaceY, z - 0.6, mats.darkMetal, { castShadow: false, tier: 'detail' });
    kit.placeBoxOn(0.06, 2.18, 0.08, x + 0.49, surfaceY, z + 0.6, mats.darkMetal, { castShadow: false, tier: 'detail' });
    kit.addBox(0.08, 0.28, 0.72, x + 0.49, surfaceY + 0.42, z, mats.darkMetal, { castShadow: false, tier: 'detail' });
  });
}

/**
 * Grounded ribbed corrugated metal divider panel running along +X (batched).
 */
export function addCorrugatedDivider(
  kit: WorldBuilder,
  startX: number,
  surfaceY: number,
  z: number,
  ribs = 9,
  height = 2.48
): void {
  const spacing = 0.11;
  const anchorX = startX + (ribs * spacing) * 0.5;
  kit.editable('corrugated-divider', { anchorX, anchorY: surfaceY, anchorZ: z, label: 'Wellblech-Trennwand' }, () => {
    const corrMat = getSolidMaterial(0x98938a, 0.6, 0.5);
    for (let r = 0; r < ribs; r++) {
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.04, 0.04, height, 6),
        corrMat,
        startX + 0.08 + r * spacing,
        surfaceY + height * 0.5,
        z,
        { castShadow: false, tier: 'detail' }
      );
    }
    kit.addCollider({
      minX: startX,
      maxX: startX + ribs * spacing + 0.06,
      minY: surfaceY,
      maxY: surfaceY + height,
      minZ: z - 0.12,
      maxZ: z + 0.12,
      tag: 'corrugated-panel',
    });
  });
}
