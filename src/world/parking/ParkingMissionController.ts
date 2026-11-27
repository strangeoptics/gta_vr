import * as THREE from 'three';
import type { ShopHooks, WorldInteractable } from '../../types';
import { createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import {
  MISSION_DELIVERY_POINT,
  MISSION_DROPS,
  VINNIE_POS,
} from './ParkingLayout';

export type ParkingMissionPhase = 'idle' | 'collecting' | 'delivering' | 'cooldown';

export interface ParkingMissionHudSnapshot {
  readonly phase: 'collecting' | 'delivering';
  readonly title: string;
  readonly objective: string;
  readonly collectedCount: number;
  readonly totalDrops: number;
  readonly timeRemainingSec: number | null;
}

export interface ParkingMissionTargetBlip {
  readonly x: number;
  readonly z: number;
  readonly label: string;
  readonly isDelivery: boolean;
}

const DELIVERY_TIME_LIMIT_SEC = 75;
const BASE_REWARD = 450;
const MAX_SPEED_BONUS = 150;
const COMPLETE_COOLDOWN_SEC = 45;
const FAIL_COOLDOWN_SEC = 15;
const PICKUP_AUTO_RADIUS = 3.1;

interface DropVisual {
  readonly group: THREE.Group;
  readonly briefcase: THREE.Mesh;
  readonly ring: THREE.Mesh;
  readonly baseY: number;
  collected: boolean;
}

/**
 * Self-contained mission state machine for the "Nachtschicht-Kurier" contract
 * at Sunset Parkhaus '86. Zero per-frame allocations.
 */
export class ParkingMissionController {
  public readonly propsRoot: THREE.Group;
  private readonly dropVisuals: DropVisual[] = [];
  private readonly deliveryGroup: THREE.Group;
  private readonly deliveryRing: THREE.Mesh;
  private readonly deliveryPillar: THREE.Mesh;

  private phase: ParkingMissionPhase = 'idle';
  private collectedCount = 0;
  private deliveryTimer = 0;
  private cooldownTimer = 0;

  private readonly hudScratch: {
    phase: 'collecting' | 'delivering';
    title: string;
    objective: string;
    collectedCount: number;
    totalDrops: number;
    timeRemainingSec: number | null;
  } = {
    phase: 'collecting',
    title: 'PARKHAUS-KURIER',
    objective: '',
    collectedCount: 0,
    totalDrops: MISSION_DROPS.length,
    timeRemainingSec: null,
  };

  private readonly blipScratch: {
    x: number;
    z: number;
    label: string;
    isDelivery: boolean;
  } = {
    x: 0,
    z: 0,
    label: '',
    isDelivery: false,
  };

  constructor(
    scene: THREE.Scene,
    interactables: WorldInteractable[],
    private readonly shopHooks?: ShopHooks
  ) {
    this.propsRoot = new THREE.Group();
    this.propsRoot.name = 'ParkingGarage:mission-props';
    scene.add(this.propsRoot);

    const caseMat = getSolidMaterial(0x1f2430, 0.38, 0.55);
    const claspMat = getSolidMaterial(0xfacc15, 0.3, 0.78);
    const dropRingMat = createNeonMaterial(0x2cf6ff, 1.55);
    const deliveryRingMat = createNeonMaterial(0xfacc15, 1.65);

    const caseGeo = new THREE.BoxGeometry(0.56, 0.38, 0.18);
    const handleGeo = new THREE.BoxGeometry(0.18, 0.06, 0.05);
    const ringGeo = new THREE.TorusGeometry(0.75, 0.045, 8, 24);
    ringGeo.rotateX(Math.PI * 0.5);

    for (let i = 0; i < MISSION_DROPS.length; i++) {
      const drop = MISSION_DROPS[i];
      const g = new THREE.Group();
      g.position.set(drop.x, drop.y, drop.z);
      g.visible = false;

      const briefcase = new THREE.Mesh(caseGeo, caseMat);
      briefcase.position.set(0, 0.92, 0);
      const handle = new THREE.Mesh(handleGeo, claspMat);
      handle.position.set(0, 0.22, 0);
      briefcase.add(handle);
      g.add(briefcase);

      const ring = new THREE.Mesh(ringGeo, dropRingMat);
      ring.position.set(0, 0.08, 0);
      g.add(ring);

      this.propsRoot.add(g);
      this.dropVisuals.push({
        group: g,
        briefcase,
        ring,
        baseY: drop.y,
        collected: false,
      });

      const dropIdx = i;
      interactables.push({
        id: drop.id,
        label: `[F] Kurier-Koffer sichern (${drop.bayLabel})`,
        getLabel: () => {
          if (this.phase !== 'collecting' || this.dropVisuals[dropIdx].collected) {
            return '';
          }
          return `[F] Kurier-Koffer sichern (${drop.bayLabel})`;
        },
        position: new THREE.Vector3(drop.x, drop.y + 0.9, drop.z),
        radius: 2.8,
        onInteract: () => {
          if (this.phase === 'collecting' && !this.dropVisuals[dropIdx].collected) {
            this.collectDrop(dropIdx);
          }
        },
      });
    }

    // Delivery zone visual at West exit apron
    this.deliveryGroup = new THREE.Group();
    this.deliveryGroup.position.set(
      MISSION_DELIVERY_POINT.x,
      MISSION_DELIVERY_POINT.y,
      MISSION_DELIVERY_POINT.z
    );
    this.deliveryGroup.visible = false;

    const delRingGeo = new THREE.TorusGeometry(2.4, 0.08, 8, 32);
    delRingGeo.rotateX(Math.PI * 0.5);
    this.deliveryRing = new THREE.Mesh(delRingGeo, deliveryRingMat);
    this.deliveryRing.position.set(0, 0.14, 0);
    this.deliveryGroup.add(this.deliveryRing);

    const pillarGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.6, 12);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.deliveryPillar = new THREE.Mesh(pillarGeo, pillarMat);
    this.deliveryPillar.position.set(0, 1.85, 0);
    this.deliveryGroup.add(this.deliveryPillar);

    this.propsRoot.add(this.deliveryGroup);

    // Parkwächter Vinnie interactable at the EG ticket booth
    interactables.push({
      id: 'parking-vinnie-mission',
      label: '[F] Parkwächter Vinnie — Kurier-Auftrag annehmen ($450 + Bonus)',
      getLabel: () => {
        if (this.phase === 'collecting' || this.phase === 'delivering') {
          return '[F] Parkwächter Vinnie — Laufenden Parkhaus-Auftrag abbrechen';
        }
        if (this.phase === 'cooldown') {
          const secs = Math.max(1, Math.ceil(this.cooldownTimer));
          return `⏳ Nächster Parkhaus-Auftrag verfügbar in ${secs}s`;
        }
        return '[F] Parkwächter Vinnie — Parkhaus-Kurier annehmen ($450 + Zeitbonus)';
      },
      position: new THREE.Vector3(VINNIE_POS.x, VINNIE_POS.y + 1.1, VINNIE_POS.z),
      radius: 3.1,
      onInteract: () => this.onInteractVinnie(),
    });
  }

  public getPhase(): ParkingMissionPhase {
    return this.phase;
  }

  public getHudSnapshot(): ParkingMissionHudSnapshot | null {
    if (this.phase !== 'collecting' && this.phase !== 'delivering') {
      return null;
    }
    this.hudScratch.phase = this.phase;
    this.hudScratch.collectedCount = this.collectedCount;
    this.hudScratch.totalDrops = MISSION_DROPS.length;
    if (this.phase === 'collecting') {
      const next = this.getNextUncollectedDrop();
      this.hudScratch.objective = next
        ? `Koffer sichern: ${next.bayLabel}`
        : 'Alle Koffer gesichert';
      this.hudScratch.timeRemainingSec = null;
    } else {
      this.hudScratch.objective = 'Übergabe an der West-Ausfahrt!';
      this.hudScratch.timeRemainingSec = Math.max(0, Math.ceil(this.deliveryTimer));
    }
    return this.hudScratch;
  }

  public getMinimapTarget(): ParkingMissionTargetBlip | null {
    if (this.phase === 'collecting') {
      const next = this.getNextUncollectedDrop();
      if (!next) return null;
      this.blipScratch.x = next.x;
      this.blipScratch.z = next.z;
      this.blipScratch.label = `E${next.deckIndex}`;
      this.blipScratch.isDelivery = false;
      return this.blipScratch;
    }
    if (this.phase === 'delivering') {
      this.blipScratch.x = MISSION_DELIVERY_POINT.x;
      this.blipScratch.z = MISSION_DELIVERY_POINT.z;
      this.blipScratch.label = '★';
      this.blipScratch.isDelivery = true;
      return this.blipScratch;
    }
    return null;
  }

  public update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
    const stepDt = Math.min(dt, 0.1);

    if (this.phase === 'cooldown') {
      this.cooldownTimer -= stepDt;
      if (this.cooldownTimer <= 0) {
        this.cooldownTimer = 0;
        this.phase = 'idle';
      }
      return;
    }

    if (this.phase === 'collecting') {
      for (let i = 0; i < this.dropVisuals.length; i++) {
        const dv = this.dropVisuals[i];
        if (dv.collected) continue;
        dv.briefcase.rotation.y = elapsed * 1.9 + i;
        dv.briefcase.position.y = 0.92 + Math.sin(elapsed * 3.0 + i) * 0.11;
        const pulse = 1.0 + Math.sin(elapsed * 4.2 + i) * 0.12;
        dv.ring.scale.set(pulse, 1, pulse);

        const drop = MISSION_DROPS[i];
        const dx = playerPos.x - drop.x;
        const dz = playerPos.z - drop.z;
        const dy = Math.abs(playerPos.y - drop.y);
        if (dx * dx + dz * dz <= PICKUP_AUTO_RADIUS * PICKUP_AUTO_RADIUS && dy <= 2.3) {
          this.collectDrop(i);
          if (this.phase !== 'collecting') return;
        }
      }
      return;
    }

    if (this.phase === 'delivering') {
      this.deliveryTimer -= stepDt;
      const pulse = 1.0 + Math.sin(elapsed * 5.2) * 0.14;
      this.deliveryRing.scale.set(pulse, 1, pulse);
      this.deliveryPillar.scale.set(1, 0.9 + Math.sin(elapsed * 4.0) * 0.12, 1);

      const dx = playerPos.x - MISSION_DELIVERY_POINT.x;
      const dz = playerPos.z - MISSION_DELIVERY_POINT.z;
      const dy = Math.abs(playerPos.y - MISSION_DELIVERY_POINT.y);
      if (
        dx * dx + dz * dz <= MISSION_DELIVERY_POINT.radius * MISSION_DELIVERY_POINT.radius &&
        dy <= 2.6
      ) {
        this.completeMission();
        return;
      }

      if (this.deliveryTimer <= 0) {
        this.failMission();
      }
    }
  }

  private onInteractVinnie(): void {
    if (this.phase === 'cooldown') {
      const secs = Math.max(1, Math.ceil(this.cooldownTimer));
      this.shopHooks?.onJobNotice?.(
        `⏳ Vinnie: „Warte kurz — die nächste Übergabe startet in ${secs}s.“`
      );
      return;
    }

    if (this.phase === 'collecting' || this.phase === 'delivering') {
      this.resetVisuals();
      this.phase = 'idle';
      this.shopHooks?.onJobNotice?.(
        '📋 Parkhaus-Auftrag abgebrochen. Sprich Vinnie jederzeit erneut an.'
      );
      return;
    }

    // Start new mission
    this.phase = 'collecting';
    this.collectedCount = 0;
    this.deliveryTimer = 0;
    for (let i = 0; i < this.dropVisuals.length; i++) {
      this.dropVisuals[i].collected = false;
      this.dropVisuals[i].group.visible = true;
    }
    this.deliveryGroup.visible = false;
    this.shopHooks?.onJobNotice?.(
      '💼 Vinnie: „Hol die 3 Kurier-Koffer auf Ebene 1, Ebene 2 und dem Dachdeck — am besten direkt mit dem Auto hoch!“'
    );
  }

  private collectDrop(index: number): void {
    const dv = this.dropVisuals[index];
    if (dv.collected) return;
    dv.collected = true;
    dv.group.visible = false;
    this.collectedCount += 1;

    if (this.collectedCount >= MISSION_DROPS.length) {
      this.phase = 'delivering';
      this.deliveryTimer = DELIVERY_TIME_LIMIT_SEC;
      this.deliveryGroup.visible = true;
      this.shopHooks?.onJobNotice?.(
        `⏱ Alle 3 Koffer gesichert! Bring sie in ${DELIVERY_TIME_LIMIT_SEC}s runter zur West-Ausfahrt!`
      );
    } else {
      const remaining = MISSION_DROPS.length - this.collectedCount;
      this.shopHooks?.onJobNotice?.(
        `💼 Koffer ${this.collectedCount}/${MISSION_DROPS.length} gesichert! Noch ${remaining} im Parkhaus.`
      );
    }
  }

  private completeMission(): void {
    const timeRatio = Math.max(0, Math.min(1, this.deliveryTimer / DELIVERY_TIME_LIMIT_SEC));
    const bonus = Math.round((MAX_SPEED_BONUS * timeRatio) / 10) * 10;
    const total = BASE_REWARD + bonus;
    this.resetVisuals();
    this.phase = 'cooldown';
    this.cooldownTimer = COMPLETE_COOLDOWN_SEC;

    this.shopHooks?.onCompleteJob?.(
      'parking-garage-courier',
      total,
      bonus > 0
        ? `Parkhaus-Kurier (inkl. +$${bonus} Zeitbonus)`
        : 'Parkhaus-Kurier'
    );
  }

  private failMission(): void {
    this.resetVisuals();
    this.phase = 'cooldown';
    this.cooldownTimer = FAIL_COOLDOWN_SEC;
    this.shopHooks?.onJobNotice?.(
      '⏱ Zeit abgelaufen! Der Kontaktwagen ist weg — versuch es gleich nochmal bei Vinnie.'
    );
  }

  private resetVisuals(): void {
    for (let i = 0; i < this.dropVisuals.length; i++) {
      this.dropVisuals[i].group.visible = false;
      this.dropVisuals[i].collected = false;
    }
    this.deliveryGroup.visible = false;
  }

  private getNextUncollectedDrop() {
    for (let i = 0; i < MISSION_DROPS.length; i++) {
      if (!this.dropVisuals[i].collected) {
        return MISSION_DROPS[i];
      }
    }
    return null;
  }
}
