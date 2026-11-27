import * as THREE from 'three';
import type { HeroCharacterRig } from './HeroAvatarRig';

export interface SpacesuitHandle {
  setVisible(visible: boolean): void;
  /**
   * Drives the cold-gas EVA RCS micro-thruster plumes on the PLSS pack.
   * Inputs are normalized thrust requests in avatar-local space
   * (`localRight`, `localUp`, `localForward` in [-1, 1]).
   * Nozzles fire in the OPPOSITE direction (Newton's 3rd law).
   */
  updateThrusters(localRight: number, localUp: number, localForward: number, dt: number): void;
  dispose(): void;
}

/**
 * Attaches a procedural 1980s NASA/EMU-style 3D spacesuit shell directly onto the
 * protagonist's HeroCharacterRig joints (helmet + gold visor, pressurized torso + PLSS
 * life-support backpack, armored sleeves & legs) so the suit animates naturally in 3rd-person
 * and Zero-G EVA flight.
 */
export function attachSpacesuitToRig(rig: HeroCharacterRig): SpacesuitHandle {
  const attached: Array<{ parent: THREE.Object3D; child: THREE.Object3D }> = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const suitWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f4f8,
    roughness: 0.44,
    metalness: 0.08,
  });
  const suitJointMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.62,
    metalness: 0.14,
  });
  const backpackMat = new THREE.MeshStandardMaterial({
    color: 0xdce3ec,
    roughness: 0.42,
    metalness: 0.22,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.5,
    metalness: 0.45,
  });
  const visorGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe2ad34,
    roughness: 0.12,
    metalness: 0.92,
  });
  const ledCyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  materials.push(suitWhiteMat, suitJointMat, backpackMat, trimDarkMat, visorGoldMat, ledCyanMat);

  const addPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    attached.push({ parent, child: mesh });
    return mesh;
  };

  // 1. Helmet + Gold Reflective Visor + Neck Ring (on rig.head)
  addPart(rig.head, new THREE.SphereGeometry(0.185, 16, 12), suitWhiteMat, 0, 0.105, 0.0);
  addPart(rig.head, new THREE.SphereGeometry(0.155, 14, 10), visorGoldMat, 0, 0.105, 0.068);
  addPart(rig.head, new THREE.CylinderGeometry(0.135, 0.155, 0.06, 14), trimDarkMat, 0, -0.02, 0.0);

  // 2. Pressurized Hard Upper Torso + Chest Control Unit + PLSS Backpack (on rig.torso)
  addPart(rig.torso, new THREE.BoxGeometry(0.46, 0.52, 0.30), suitWhiteMat, 0, 0.27, 0.0);
  addPart(rig.torso, new THREE.BoxGeometry(0.24, 0.18, 0.08), trimDarkMat, 0, 0.30, 0.17);
  addPart(rig.torso, new THREE.BoxGeometry(0.05, 0.03, 0.02), ledCyanMat, 0.06, 0.34, 0.215);
  // PLSS Life-Support Backpack + twin EVA cold-gas RCS thruster pods
  addPart(rig.torso, new THREE.BoxGeometry(0.38, 0.48, 0.22), backpackMat, 0, 0.30, -0.24);
  addPart(rig.torso, new THREE.BoxGeometry(0.10, 0.12, 0.10), trimDarkMat, -0.15, 0.16, -0.35);
  addPart(rig.torso, new THREE.BoxGeometry(0.10, 0.12, 0.10), trimDarkMat, 0.15, 0.16, -0.35);
  // Upper shoulder RCS thruster blocks (reverse / down / lateral micro-nozzles)
  addPart(rig.torso, new THREE.BoxGeometry(0.08, 0.08, 0.10), trimDarkMat, -0.21, 0.48, -0.22);
  addPart(rig.torso, new THREE.BoxGeometry(0.08, 0.08, 0.10), trimDarkMat, 0.21, 0.48, -0.22);

  // Cold-gas RCS jet plumes (small translucent nitrogen puffs; pre-allocated, 0 hot-loop allocs)
  const plumeGeo = new THREE.ConeGeometry(0.042, 0.34, 8, 1, true);
  // Shift cone so its apex starts at the nozzle (y = 0) and expands along +Y
  plumeGeo.translate(0, 0.17, 0);
  geometries.push(plumeGeo);

  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  materials.push(plumeMat);

  interface ThrusterPlume {
    mesh: THREE.Mesh;
    // Required local thrust axis to fire this nozzle (opposite to jet exhaust direction)
    reqRight: number;
    reqUp: number;
    reqForward: number;
  }
  const plumes: ThrusterPlume[] = [];

  const addPlume = (
    x: number,
    y: number,
    z: number,
    rotX: number,
    rotZ: number,
    reqRight: number,
    reqUp: number,
    reqForward: number
  ): void => {
    const mesh = new THREE.Mesh(plumeGeo, plumeMat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, 0, rotZ);
    mesh.visible = false;
    mesh.castShadow = false;
    rig.torso.add(mesh);
    attached.push({ parent: rig.torso, child: mesh });
    plumes.push({ mesh, reqRight, reqUp, reqForward });
  };

  // Rear nozzles (-Z exhaust) -> fire when thrusting FORWARD (+localForward)
  addPlume(-0.15, 0.16, -0.40, -Math.PI * 0.5, 0, 0, 0, 1);
  addPlume(0.15, 0.16, -0.40, -Math.PI * 0.5, 0, 0, 0, 1);
  // Front shoulder nozzles (+Z exhaust) -> fire when thrusting BACKWARD (-localForward)
  addPlume(-0.21, 0.48, -0.16, Math.PI * 0.5, 0, 0, 0, -1);
  addPlume(0.21, 0.48, -0.16, Math.PI * 0.5, 0, 0, 0, -1);
  // Downward nozzles (-Y exhaust) -> fire when thrusting UP (+localUp)
  addPlume(-0.15, 0.10, -0.35, Math.PI, 0, 0, 1, 0);
  addPlume(0.15, 0.10, -0.35, Math.PI, 0, 0, 1, 0);
  // Upward shoulder nozzles (+Y exhaust) -> fire when thrusting DOWN (-localUp)
  addPlume(-0.21, 0.53, -0.22, 0, 0, 0, -1, 0);
  addPlume(0.21, 0.53, -0.22, 0, 0, 0, -1, 0);
  // Avatar local +X is LEFT, -X is RIGHT:
  // Exhaust toward +X (left) -> pushes avatar RIGHT (+localRight)
  addPlume(0.25, 0.48, -0.22, 0, -Math.PI * 0.5, 1, 0, 0);
  addPlume(0.20, 0.16, -0.35, 0, -Math.PI * 0.5, 1, 0, 0);
  // Exhaust toward -X (right) -> pushes avatar LEFT (-localRight)
  addPlume(-0.25, 0.48, -0.22, 0, Math.PI * 0.5, -1, 0, 0);
  addPlume(-0.20, 0.16, -0.35, 0, Math.PI * 0.5, -1, 0, 0);

  // 3. Pressurized Arm & Forearm Sleeves
  for (const arm of [rig.leftArm, rig.rightArm]) {
    addPart(arm, new THREE.CylinderGeometry(0.082, 0.074, 0.30, 10), suitWhiteMat, 0, -0.14, 0);
  }
  for (const forearm of [rig.leftForearm, rig.rightForearm]) {
    addPart(forearm, new THREE.CylinderGeometry(0.072, 0.066, 0.28, 10), suitJointMat, 0, -0.13, 0);
  }

  // 4. Pressurized Leg & Boot Shells
  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    addPart(leg, new THREE.CylinderGeometry(0.098, 0.086, 0.42, 10), suitWhiteMat, 0, -0.21, 0);
  }
  for (const shin of [rig.leftShin, rig.rightShin]) {
    addPart(shin, new THREE.CylinderGeometry(0.086, 0.082, 0.42, 10), suitJointMat, 0, -0.21, 0);
  }

  let suitVisible = false;
  let plumePhase = 0;

  const setVisible = (visible: boolean): void => {
    suitVisible = visible;
    for (let i = 0; i < attached.length; i++) {
      attached[i].child.visible = visible;
    }
    if (!visible) {
      for (let i = 0; i < plumes.length; i++) {
        plumes[i].mesh.visible = false;
      }
    } else {
      // Keep plumes hidden until thrust is actively applied
      for (let i = 0; i < plumes.length; i++) {
        plumes[i].mesh.visible = false;
      }
    }
  };
  setVisible(false);

  const updateThrusters = (
    localRight: number,
    localUp: number,
    localForward: number,
    dt: number
  ): void => {
    if (!suitVisible) return;
    plumePhase += dt * 38;
    for (let i = 0; i < plumes.length; i++) {
      const p = plumes[i];
      const drive =
        p.reqRight * localRight + p.reqUp * localUp + p.reqForward * localForward;
      if (drive > 0.08) {
        const clamped = Math.min(1, drive);
        const flicker = 0.82 + 0.18 * Math.sin(plumePhase + i * 1.9);
        p.mesh.visible = true;
        p.mesh.scale.set(
          0.75 + clamped * 0.4,
          (0.45 + clamped * 0.75) * flicker,
          0.75 + clamped * 0.4
        );
      } else {
        p.mesh.visible = false;
      }
    }
  };

  return {
    setVisible,
    updateThrusters,
    dispose(): void {
      for (let i = 0; i < attached.length; i++) {
        attached[i].parent.remove(attached[i].child);
      }
      for (let i = 0; i < geometries.length; i++) {
        geometries[i].dispose();
      }
      for (let i = 0; i < materials.length; i++) {
        materials[i].dispose();
      }
    },
  };
}
