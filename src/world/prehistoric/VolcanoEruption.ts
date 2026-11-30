import * as THREE from 'three';
import { getPrehistoricGroundHeight } from './PrehistoricLayout';

export const VOLCANO_X = 188;
export const VOLCANO_Z = -182;
const CRATER_Y = 74.2;

const WARNING_TIME_SEC = 50.0;
const ERUPTION_TIME_SEC = 60.0;

const LAVA_BOMB_COUNT = 26;
const EMBER_COUNT = 240;
const EMBER_HALF_W = 28;
const EMBER_HEIGHT = 24;

export interface VolcanoEruptionEvents {
  onVolcanoWarning?: () => void;
  onVolcanoErupt?: () => void;
  onVolcanoRumble?: (intensity: number) => void;
}

export interface VolcanoEruptionHandle {
  resetOnArrival(): void;
  setEvents(events: VolcanoEruptionEvents): void;
  getEruptionIntensity(): number;
  update(elapsed: number, dt: number, focusPos: THREE.Vector3): void;
}

interface LavaBombState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  spin: number;
  life: number;
  maxLife: number;
  active: boolean;
}

/**
 * Procedural Cretaceous volcano eruption system attached to the NE hero volcano (188, -182).
 * - 0..50 s: Calm smoking volcano
 * - 50..60 s: Seismic warning rumble, darkening smoke plume & rising magma glow
 * - 60 s+: Full eruption — glowing lava fountain, 4 creeping lava flows, 26 ballistic
 *   lava bombs arcing out of the crater, and 240 drifting volcanic ash/ember streaks.
 * Zero per-frame allocations and zero extra Three.js lights.
 */
export function buildVolcanoEruption(
  parent: THREE.Group,
  smokePuffs: readonly THREE.Mesh[],
  smokeMat: THREE.MeshStandardMaterial,
  craterGlowMat: THREE.MeshStandardMaterial
): VolcanoEruptionHandle {
  const eruptionRoot = new THREE.Group();
  eruptionRoot.name = 'CretaceousVolcanoEruption';
  parent.add(eruptionRoot);

  // 1. Central Lava Fountain Column (hidden until 60s eruption; narrow glowing jet for bloom)
  const fountainMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1a,
    emissive: 0xff8c1a,
    emissiveIntensity: 2.1,
    roughness: 0.35,
    transparent: true,
    opacity: 0.92,
  });
  const fountainCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffd15c,
    emissiveIntensity: 2.5,
    roughness: 0.25,
    transparent: true,
    opacity: 0.95,
  });

  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(VOLCANO_X, CRATER_Y, VOLCANO_Z);
  fountainGroup.visible = false;
  eruptionRoot.add(fountainGroup);

  const outerJet = new THREE.Mesh(new THREE.ConeGeometry(8.5, 58, 10, 1, true), fountainMat);
  outerJet.position.y = 26;
  outerJet.rotation.x = Math.PI; // Inverted cone: narrow at crater, flaring high in sky
  fountainGroup.add(outerJet);

  const innerJet = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.8, 46, 8), fountainCoreMat);
  innerJet.position.y = 22;
  fountainGroup.add(innerJet);

  // 2. Four Glowing Lava Streams creeping down the volcano cone flanks
  const lavaStreamMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff5a12,
    emissiveIntensity: 1.85,
    roughness: 0.4,
  });
  const lavaStreams: THREE.Mesh[] = [];
  const streamAngles = [2.15, 2.58, 3.02, 3.45]; // Facing SW/W/S toward the Cretaceous valley!
  const streamGeo = new THREE.BoxGeometry(2.6, 1.0, 1.4);
  streamGeo.translate(0, -0.5, 0); // Pivot at crater lip, grows downward along slope
  for (let i = 0; i < streamAngles.length; i++) {
    const ang = streamAngles[i];
    const stream = new THREE.Mesh(streamGeo, lavaStreamMat);
    stream.position.set(
      VOLCANO_X + Math.cos(ang) * 13.4,
      CRATER_Y - 0.8,
      VOLCANO_Z + Math.sin(ang) * 13.4
    );
    stream.rotation.order = 'YXZ';
    stream.rotation.y = -ang + Math.PI * 0.5;
    stream.rotation.x = -0.62; // Hugs the ~35° outer slope of the cone (r=14..68 over h=76)
    stream.scale.set(1, 0.01, 1);
    stream.visible = false;
    eruptionRoot.add(stream);
    lavaStreams.push(stream);
  }

  // 3. Ballistic Lava Bombs (single InstancedMesh, 26 glowing magma boulders)
  const bombGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const bombMat = new THREE.MeshStandardMaterial({
    color: 0xff5500,
    emissive: 0xff7718,
    emissiveIntensity: 2.35,
    roughness: 0.35,
  });
  const bombInst = new THREE.InstancedMesh(bombGeo, bombMat, LAVA_BOMB_COUNT);
  bombInst.frustumCulled = false;
  bombInst.visible = false;
  eruptionRoot.add(bombInst);

  const bombs: LavaBombState[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < LAVA_BOMB_COUNT; i++) {
    bombs.push({
      x: VOLCANO_X,
      y: -500,
      z: VOLCANO_Z,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 1.4,
      spin: 0,
      life: 0,
      maxLife: 4.5,
      active: false,
    });
    dummy.position.set(0, -500, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    bombInst.setMatrixAt(i, dummy.matrix);
  }
  bombInst.instanceMatrix.needsUpdate = true;

  // 4. Swirling Ash & Glowing Volcanic Embers around the player (single LineSegments draw call)
  const emberPositions = new Float32Array(EMBER_COUNT * 6);
  const emberSeeds = new Float32Array(EMBER_COUNT * 4); // [lx, ly, lz, speed]
  for (let i = 0; i < EMBER_COUNT; i++) {
    const i4 = i * 4;
    emberSeeds[i4] = (Math.random() * 2 - 1) * EMBER_HALF_W;
    emberSeeds[i4 + 1] = Math.random() * EMBER_HEIGHT;
    emberSeeds[i4 + 2] = (Math.random() * 2 - 1) * EMBER_HALF_W;
    emberSeeds[i4 + 3] = 2.4 + Math.random() * 3.2;
  }
  const emberGeo = new THREE.BufferGeometry();
  const emberPosAttr = new THREE.BufferAttribute(emberPositions, 3);
  emberPosAttr.setUsage(THREE.DynamicDrawUsage);
  emberGeo.setAttribute('position', emberPosAttr);
  const emberMat = new THREE.LineBasicMaterial({
    color: 0xff8a3d,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const emberLines = new THREE.LineSegments(emberGeo, emberMat);
  emberLines.frustumCulled = false;
  emberLines.visible = false;
  eruptionRoot.add(emberLines);

  // Runtime state (zero per-frame allocations)
  let eraTimer = 0;
  let warningFired = false;
  let eruptionFired = false;
  let eruptionIntensity = 0;
  let lavaFlowProgress = 0;
  let nextBombSpawn = 0;
  let periodicRumbleTimer = 0;
  let events: VolcanoEruptionEvents = {};

  const calmSmokeColor = new THREE.Color(0x5c5258);
  const eruptSmokeColor = new THREE.Color(0x281e1c);
  const smokeColorScratch = new THREE.Color();

  const launchBomb = (b: LavaBombState, idx: number): void => {
    // Bias most bombs toward the SW/W valley so the player sees dramatic glowing arcs overhead!
    const towardValley = idx % 3 !== 0;
    const angle = towardValley
      ? 2.0 + Math.random() * 1.45
      : Math.random() * Math.PI * 2;
    const horizSpeed = towardValley ? 26 + Math.random() * 44 : 16 + Math.random() * 26;
    b.x = VOLCANO_X + (Math.random() - 0.5) * 8;
    b.y = CRATER_Y + 2 + Math.random() * 4;
    b.z = VOLCANO_Z + (Math.random() - 0.5) * 8;
    b.vx = Math.cos(angle) * horizSpeed;
    b.vy = 38 + Math.random() * 32;
    b.vz = Math.sin(angle) * horizSpeed;
    b.scale = 1.1 + Math.random() * 1.65;
    b.spin = (Math.random() - 0.5) * 5.0;
    b.life = 0;
    b.maxLife = 7.5;
    b.active = true;
  };

  return {
    resetOnArrival(): void {
      eraTimer = 0;
      warningFired = false;
      eruptionFired = false;
      eruptionIntensity = 0;
      lavaFlowProgress = 0;
      nextBombSpawn = 0;
      periodicRumbleTimer = 0;

      fountainGroup.visible = false;
      bombInst.visible = false;
      emberLines.visible = false;
      emberMat.opacity = 0;

      smokeMat.color.copy(calmSmokeColor);
      smokeMat.emissive.setHex(0x000000);
      smokeMat.emissiveIntensity = 0;
      smokeMat.opacity = 0.42;
      craterGlowMat.emissiveIntensity = 0.34;

      for (let i = 0; i < lavaStreams.length; i++) {
        lavaStreams[i].visible = false;
        lavaStreams[i].scale.set(1, 0.01, 1);
      }
      for (let i = 0; i < bombs.length; i++) {
        bombs[i].active = false;
        dummy.position.set(0, -500, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        bombInst.setMatrixAt(i, dummy.matrix);
      }
      bombInst.instanceMatrix.needsUpdate = true;
    },

    setEvents(next: VolcanoEruptionEvents): void {
      events = next;
    },

    getEruptionIntensity(): number {
      return eruptionIntensity;
    },

    update(elapsed: number, dt: number, focusPos: THREE.Vector3): void {
      const stepDt = Math.min(dt, 0.05);
      eraTimer += stepDt;

      // Warning phase at 50s (10s before eruption)
      if (!warningFired && eraTimer >= WARNING_TIME_SEC) {
        warningFired = true;
        events.onVolcanoWarning?.();
      }

      // Full eruption at 60s
      if (!eruptionFired && eraTimer >= ERUPTION_TIME_SEC) {
        eruptionFired = true;
        periodicRumbleTimer = 8.5;
        fountainGroup.visible = true;
        bombInst.visible = true;
        emberLines.visible = true;
        for (let i = 0; i < lavaStreams.length; i++) {
          lavaStreams[i].visible = true;
        }
        // Immediate opening salvo of glowing lava bombs!
        for (let i = 0; i < 10; i++) {
          launchBomb(bombs[i], i);
        }
        events.onVolcanoErupt?.();
      }

      // Compute smooth intensity: 0..0.32 during 50..60s warning, ramping to 1.0 over 4s after 60s
      if (eraTimer < WARNING_TIME_SEC) {
        eruptionIntensity = 0;
      } else if (eraTimer < ERUPTION_TIME_SEC) {
        const w = (eraTimer - WARNING_TIME_SEC) / (ERUPTION_TIME_SEC - WARNING_TIME_SEC);
        eruptionIntensity = w * 0.32;
      } else {
        const e = Math.min(1, (eraTimer - ERUPTION_TIME_SEC) / 4.0);
        eruptionIntensity = 0.32 + e * 0.68;
      }

      // 1. Animate smoke puffs (calm drift -> towering dark pyroclastic ash cloud)
      const speedMul = 1 + eruptionIntensity * 2.4;
      const heightSpan = 48 + eruptionIntensity * 74;
      const baseScale = 7.5 + eruptionIntensity * 8.5;
      const growthScale = 16.0 + eruptionIntensity * 24.0;
      smokeColorScratch.copy(calmSmokeColor).lerp(eruptSmokeColor, eruptionIntensity);
      smokeMat.color.copy(smokeColorScratch);
      smokeMat.opacity = 0.42 + eruptionIntensity * 0.34;
      if (eruptionIntensity > 0.05) {
        smokeMat.emissive.setHex(0x8a2808);
        smokeMat.emissiveIntensity = eruptionIntensity * 0.28; // <= 0.35 bloom cap
      }

      for (let i = 0; i < smokePuffs.length; i++) {
        const cycle = (elapsed * 0.08 * speedMul + i / smokePuffs.length) % 1;
        const puff = smokePuffs[i];
        const driftX = (14 + eruptionIntensity * 22) * cycle;
        const driftZ = -(8 + eruptionIntensity * 14) * cycle;
        puff.position.set(
          VOLCANO_X + Math.sin(elapsed * (0.4 + eruptionIntensity * 1.1) + i) * (3.5 + eruptionIntensity * 5.0) + driftX,
          75 + cycle * heightSpan,
          VOLCANO_Z + Math.cos(elapsed * (0.35 + eruptionIntensity * 0.9) + i) * (3.5 + eruptionIntensity * 5.0) + driftZ
        );
        puff.scale.setScalar(baseScale + cycle * growthScale);
      }

      if (!eruptionFired) return;

      // Periodic deep volcanic rumble while erupting
      periodicRumbleTimer -= stepDt;
      if (periodicRumbleTimer <= 0) {
        periodicRumbleTimer = 7.5 + Math.random() * 5.5;
        events.onVolcanoRumble?.(0.55 + Math.random() * 0.35);
      }

      // 2. Pulsing Lava Fountain Jet
      const pulse = 0.85 + Math.sin(elapsed * 11.0) * 0.16 + Math.cos(elapsed * 17.3) * 0.1;
      const jetGrow = Math.min(1, (eraTimer - ERUPTION_TIME_SEC) / 2.2);
      fountainGroup.scale.set(
        0.9 + Math.sin(elapsed * 7.5) * 0.14,
        Math.max(0.05, jetGrow * pulse),
        0.9 + Math.cos(elapsed * 8.1) * 0.14
      );
      fountainGroup.rotation.y = elapsed * 0.9;
      fountainMat.emissiveIntensity = 1.85 + Math.sin(elapsed * 13.0) * 0.35;
      fountainCoreMat.emissiveIntensity = 2.25 + Math.cos(elapsed * 15.5) * 0.4;

      // 3. Creeping Lava Streams down volcano slopes
      lavaFlowProgress = Math.min(1, lavaFlowProgress + stepDt / 18.0);
      for (let i = 0; i < lavaStreams.length; i++) {
        const stream = lavaStreams[i];
        const len = Math.max(0.1, lavaFlowProgress * (78 + (i % 2) * 10));
        const wobbleW = 0.92 + Math.sin(elapsed * 3.8 + i * 1.7) * 0.14;
        stream.scale.set(wobbleW, len, 1.0);
      }
      lavaStreamMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 5.5) * 0.25;

      // 4. Ballistic Lava Bombs
      nextBombSpawn -= stepDt;
      if (nextBombSpawn <= 0) {
        nextBombSpawn = 0.22 + Math.random() * 0.28;
        for (let i = 0; i < bombs.length; i++) {
          if (!bombs[i].active) {
            launchBomb(bombs[i], i);
            break;
          }
        }
      }

      for (let i = 0; i < bombs.length; i++) {
        const b = bombs[i];
        if (!b.active) continue;
        b.life += stepDt;
        b.vy -= 18.5 * stepDt;
        b.x += b.vx * stepDt;
        b.y += b.vy * stepDt;
        b.z += b.vz * stepDt;

        const groundY = getPrehistoricGroundHeight(b.x, b.z);
        if (b.life >= b.maxLife || (b.vy < 0 && b.y <= groundY)) {
          b.active = false;
          dummy.position.set(0, -500, 0);
          dummy.scale.setScalar(0.001);
        } else {
          dummy.position.set(b.x, b.y, b.z);
          dummy.rotation.set(b.life * b.spin, b.life * b.spin * 0.7, 0);
          dummy.scale.setScalar(b.scale);
        }
        dummy.updateMatrix();
        bombInst.setMatrixAt(i, dummy.matrix);
      }
      bombInst.instanceMatrix.needsUpdate = true;

      // 5. Drifting Glowing Volcanic Embers & Ash Streaks around player
      const emberAlpha = Math.min(0.75, (eraTimer - ERUPTION_TIME_SEC) * 0.12);
      emberMat.opacity = emberAlpha;
      const windX = -5.2; // Blowing SW from NE volcano!
      const windZ = 4.6;
      const baseY = focusPos.y - 1.5;

      for (let i = 0; i < EMBER_COUNT; i++) {
        const i4 = i * 4;
        const speed = emberSeeds[i4 + 3];
        let lx = emberSeeds[i4] + (windX + Math.sin(elapsed * 1.4 + i) * 1.3) * stepDt;
        let ly = emberSeeds[i4 + 1] - speed * stepDt;
        let lz = emberSeeds[i4 + 2] + (windZ + Math.cos(elapsed * 1.2 + i) * 1.3) * stepDt;

        if (ly < 0) {
          ly += EMBER_HEIGHT;
          lx = (Math.random() * 2 - 1) * EMBER_HALF_W;
          lz = (Math.random() * 2 - 1) * EMBER_HALF_W;
        } else {
          if (lx > EMBER_HALF_W) lx -= EMBER_HALF_W * 2;
          else if (lx < -EMBER_HALF_W) lx += EMBER_HALF_W * 2;
          if (lz > EMBER_HALF_W) lz -= EMBER_HALF_W * 2;
          else if (lz < -EMBER_HALF_W) lz += EMBER_HALF_W * 2;
        }
        emberSeeds[i4] = lx;
        emberSeeds[i4 + 1] = ly;
        emberSeeds[i4 + 2] = lz;

        const i6 = i * 6;
        const wx = focusPos.x + lx;
        const wy = baseY + ly;
        const wz = focusPos.z + lz;
        emberPositions[i6] = wx;
        emberPositions[i6 + 1] = wy;
        emberPositions[i6 + 2] = wz;
        emberPositions[i6 + 3] = wx - windX * 0.045;
        emberPositions[i6 + 4] = wy + 0.24;
        emberPositions[i6 + 5] = wz - windZ * 0.045;
      }
      emberPosAttr.needsUpdate = true;
    },
  };
}
