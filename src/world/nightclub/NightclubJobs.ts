import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import { SIDEWALK_HEIGHT } from '../CityLayout';
import { buildCharacterRig, type CharacterRig } from '../kit/CharacterFactory';
import { createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import { CLUB_CENTER_Z, CLUB_MAX_X, CLUB_SIDEWALK_Y } from './NightclubLayout';

export interface NightclubJobsCallbacks {
  onEarnReward(amount: number, label: string): void;
  onBoostSafeIncome(bonusPerTick: number): void;
  onNotice(message: string): void;
}

export interface NightclubJobsHandle {
  update(elapsed: number, dt: number): void;
}

interface FlyerSpot {
  x: number;
  z: number;
  label: string;
  marker: THREE.Group;
  done: boolean;
}

const FLYER_REWARD = 120;
const BOUNCER_REWARD = 140;
const SAFE_BOOST_PER_SHIFT = 25;

/**
 * Two repeatable Club Eclipse side-jobs that permanently boost passive Club-Safe income:
 * 1. Club-Promotion: Hand out 4 neon flyers along Ocean Drive & Skid Row (+$120 & +$25/15s Safe-Bonus)
 * 2. Türsteher-Schicht: Dismiss 3 unruly troublemakers at the Club entrance (+$140 & +$25/15s Safe-Bonus)
 */
export function buildNightclubJobs(
  _scene: THREE.Scene,
  exteriorGroup: THREE.Group,
  interactables: WorldInteractable[],
  callbacks: NightclubJobsCallbacks
): NightclubJobsHandle {
  // ============================================================================
  // JOB 1: Club-Promotion (Flyer am Ocean Drive verteilen)
  // ============================================================================
  let promoActive = false;
  let promoCount = 0;

  const flyerMarkerGeo = new THREE.OctahedronGeometry(0.32, 0);
  const flyerRingGeo = new THREE.TorusGeometry(0.55, 0.035, 6, 20);
  const flyerMat = createNeonMaterial(0xff2ea6, 1.65);
  const flyerRingMat = createNeonMaterial(0x2cf6ff, 1.45);

  const flyerConfigs: Array<{ x: number; z: number; label: string }> = [
    { x: 103.5, z: 148.0, label: 'Club-Vorplatz Nord' },
    { x: 103.5, z: 104.0, label: 'Skid-Row-Ecke' },
    { x: 103.5, z: 54.0, label: 'Ocean Drive 24/7' },
    { x: 134.5, z: 162.0, label: 'Strandpromenade Süd' },
  ];

  const flyerSpots: FlyerSpot[] = flyerConfigs.map((cfg, idx) => {
    const marker = new THREE.Group();
    marker.position.set(cfg.x, SIDEWALK_HEIGHT + 1.15, cfg.z);
    const gem = new THREE.Mesh(flyerMarkerGeo, flyerMat);
    const ring = new THREE.Mesh(flyerRingGeo, flyerRingMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = -0.85;
    marker.add(gem, ring);
    marker.visible = false;
    exteriorGroup.add(marker);

    interactables.push({
      id: `club-promo-flyer-${idx}`,
      label: `[F] Club-Flyer verteilen (${cfg.label})`,
      getLabel: () =>
        promoActive && !flyerSpots[idx].done
          ? `[F] Club-Flyer verteilen — ${cfg.label} (${promoCount + 1}/${flyerSpots.length})`
          : '',
      position: new THREE.Vector3(cfg.x, SIDEWALK_HEIGHT + 1.0, cfg.z),
      radius: 3.0,
      onInteract: () => {
        if (!promoActive || flyerSpots[idx].done) return;
        flyerSpots[idx].done = true;
        flyerSpots[idx].marker.visible = false;
        promoCount += 1;

        if (promoCount >= flyerSpots.length) {
          promoActive = false;
          callbacks.onEarnReward(FLYER_REWARD, 'Club-Promotion-Schicht');
          callbacks.onBoostSafeIncome(SAFE_BOOST_PER_SHIFT);
          callbacks.onNotice(
            `📣 Promotion abgeschlossen! +$${FLYER_REWARD} & Club-Safe dauerhaft +$${SAFE_BOOST_PER_SHIFT} pro Zyklus!`
          );
        } else {
          callbacks.onNotice(
            `📣 Flyer verteilt (${promoCount}/${flyerSpots.length}) — weiter zum nächsten Neon-Marker!`
          );
        }
      },
    });

    return { ...cfg, marker, done: false };
  });

  // Glowing Promotion Stand right outside Club Eclipse entrance (x = 95.5, z = 170.5)
  const standGroup = new THREE.Group();
  const standPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 1.35, 0.16),
    getSolidMaterial(0x181a24, 0.4, 0.78)
  );
  standPost.position.set(95.5, CLUB_SIDEWALK_Y + 0.675, 170.4);
  const standTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.12), flyerMat);
  standTop.position.set(95.5, CLUB_SIDEWALK_Y + 1.45, 170.4);
  standGroup.add(standPost, standTop);
  exteriorGroup.add(standGroup);

  interactables.push({
    id: 'club-start-promo-job',
    label: '[F] Club-Promotion starten — Flyer am Ocean Drive verteilen',
    getLabel: () =>
      promoActive
        ? `[F] Promotion aktiv (${promoCount}/${flyerSpots.length} Flyer verteilt)`
        : '[F] Nebenjob: Club-Flyer am Ocean Drive verteilen (+Safe-Bonus)',
    position: new THREE.Vector3(95.5, CLUB_SIDEWALK_Y + 1.1, 170.6),
    radius: 2.6,
    onInteract: () => {
      if (promoActive) {
        callbacks.onNotice(
          `📣 Promotion läuft (${promoCount}/${flyerSpots.length}): Folge den pinken Neon-Markern am Ocean Drive!`
        );
        return;
      }
      promoActive = true;
      promoCount = 0;
      for (const s of flyerSpots) {
        s.done = false;
        s.marker.visible = true;
      }
      callbacks.onNotice(
        '📣 Club-Promotion gestartet! Verteile 4 Flyer an den pinken Neon-Markern am Ocean Drive & Strand.'
      );
    },
  });

  // ============================================================================
  // JOB 2: Türsteher-Schicht (Störenfriede am Eingang abweisen)
  // ============================================================================
  let bouncerShiftActive = false;
  let dismissedCount = 0;
  const BOUNCER_TARGET = 3;
  let troublemakerState: 'hidden' | 'approaching' | 'waiting' | 'leaving' = 'hidden';
  let troublemakerX = 104.0;
  let troublemakerZ = CLUB_CENTER_Z;
  let respawnDelay = 0;

  const troublemakerRig: CharacterRig = buildCharacterRig({
    shirtHex: 0xef4444, // Bright red troublemaker jacket
    pantsHex: 0x1e293b,
    skinHex: 0xdca583,
    hairHex: 0x2a1b14,
    hasGlasses: true,
    bodyBuild: 'average',
  });
  troublemakerRig.root.visible = false;
  exteriorGroup.add(troublemakerRig.root);

  const spawnNextTroublemaker = (): void => {
    troublemakerX = 104.5;
    troublemakerZ = CLUB_CENTER_Z + (dismissedCount % 2 === 0 ? -0.9 : 0.9);
    troublemakerRig.root.position.set(troublemakerX, CLUB_SIDEWALK_Y, troublemakerZ);
    troublemakerRig.root.rotation.y = -Math.PI * 0.5;
    troublemakerRig.root.visible = true;
    troublemakerState = 'approaching';
  };

  const troublemakerInteractable: WorldInteractable = {
    id: 'club-dismiss-troublemaker',
    label: '[F] Störenfried abweisen',
    getLabel: () =>
      bouncerShiftActive && (troublemakerState === 'waiting' || troublemakerState === 'approaching')
        ? `[F] Störenfried abweisen (${dismissedCount + 1}/${BOUNCER_TARGET})`
        : '',
    position: new THREE.Vector3(troublemakerX, CLUB_SIDEWALK_Y + 1.1, troublemakerZ),
    radius: 3.0,
    onInteract: () => {
      if (!bouncerShiftActive || (troublemakerState !== 'waiting' && troublemakerState !== 'approaching')) {
        return;
      }
      troublemakerState = 'leaving';
      dismissedCount += 1;
      if (dismissedCount >= BOUNCER_TARGET) {
        bouncerShiftActive = false;
        callbacks.onEarnReward(BOUNCER_REWARD, 'Türsteher-Schicht');
        callbacks.onBoostSafeIncome(SAFE_BOOST_PER_SHIFT);
        callbacks.onNotice(
          `🕶️ Türsteher-Schicht geschafft! +$${BOUNCER_REWARD} & Club-Safe dauerhaft +$${SAFE_BOOST_PER_SHIFT} pro Zyklus!`
        );
      } else {
        callbacks.onNotice(
          `🕶️ Störenfried abgewiesen (${dismissedCount}/${BOUNCER_TARGET}) — nächster Gast nähert sich!`
        );
      }
    },
  };
  interactables.push(troublemakerInteractable);

  // Start Bouncer Shift at the North Entrance Bouncer (x = 93.4, z = 172.9)
  interactables.push({
    id: 'club-start-bouncer-job',
    label: '[F] Türsteher-Schicht starten (Störenfriede abweisen)',
    getLabel: () =>
      bouncerShiftActive
        ? `[F] Türsteher-Schicht läuft (${dismissedCount}/${BOUNCER_TARGET} abgewiesen)`
        : '[F] Nebenjob: Türsteher-Schicht (Störenfriede abweisen · +Safe-Bonus)',
    position: new THREE.Vector3(CLUB_MAX_X + 1.6, CLUB_SIDEWALK_Y + 1.1, CLUB_CENTER_Z - 2.1),
    radius: 2.6,
    onInteract: () => {
      if (bouncerShiftActive) {
        callbacks.onNotice(
          `🕶️ Schicht aktiv (${dismissedCount}/${BOUNCER_TARGET}): Weise den Störenfried in der roten Jacke mit [F] ab!`
        );
        return;
      }
      bouncerShiftActive = true;
      dismissedCount = 0;
      spawnNextTroublemaker();
      callbacks.onNotice(
        '🕶️ Türsteher-Schicht gestartet! Weise 3 Störenfriede (rote Jacke) am Eingang mit [F] ab.'
      );
    },
  });

  return {
    update(elapsed: number, dt: number): void {
      // Animate active flyer markers
      if (promoActive) {
        for (let i = 0; i < flyerSpots.length; i++) {
          const s = flyerSpots[i];
          if (s.done) continue;
          s.marker.rotation.y = elapsed * 2.2 + i;
          s.marker.position.y = SIDEWALK_HEIGHT + 1.15 + Math.sin(elapsed * 3.0 + i) * 0.14;
        }
      }

      // Animate troublemaker NPC during Bouncer Shift
      if (troublemakerState === 'hidden') {
        if (bouncerShiftActive && respawnDelay > 0) {
          respawnDelay -= dt;
          if (respawnDelay <= 0) spawnNextTroublemaker();
        }
        return;
      }

      if (troublemakerState === 'approaching') {
        troublemakerX -= 2.4 * dt;
        const swing = Math.sin(elapsed * 8.0) * 0.5;
        troublemakerRig.leftLeg.rotation.x = swing;
        troublemakerRig.rightLeg.rotation.x = -swing;
        troublemakerRig.leftArm.rotation.x = -swing * 0.6;
        troublemakerRig.rightArm.rotation.x = swing * 0.6;
        if (troublemakerX <= 97.6) {
          troublemakerX = 97.6;
          troublemakerState = 'waiting';
        }
      } else if (troublemakerState === 'waiting') {
        // Agitated arguing gesture at velvet rope
        troublemakerRig.leftLeg.rotation.x = 0;
        troublemakerRig.rightLeg.rotation.x = 0;
        troublemakerRig.leftArm.rotation.x = -1.25 + Math.sin(elapsed * 7.5) * 0.35;
        troublemakerRig.rightArm.rotation.x = -1.15 + Math.cos(elapsed * 8.2) * 0.35;
        troublemakerRig.head.rotation.y = Math.sin(elapsed * 5.0) * 0.25;
      } else if (troublemakerState === 'leaving') {
        troublemakerRig.root.rotation.y = Math.PI * 0.5;
        troublemakerX += 3.6 * dt;
        const swing = Math.sin(elapsed * 10.5) * 0.65;
        troublemakerRig.leftLeg.rotation.x = swing;
        troublemakerRig.rightLeg.rotation.x = -swing;
        troublemakerRig.leftArm.rotation.x = -swing * 0.5;
        troublemakerRig.rightArm.rotation.x = swing * 0.5;
        if (troublemakerX >= 107.0) {
          troublemakerRig.root.visible = false;
          troublemakerState = 'hidden';
          respawnDelay = 1.4;
        }
      }

      troublemakerRig.root.position.set(troublemakerX, CLUB_SIDEWALK_Y, troublemakerZ);
      troublemakerInteractable.position.set(troublemakerX, CLUB_SIDEWALK_Y + 1.1, troublemakerZ);
    },
  };
}
