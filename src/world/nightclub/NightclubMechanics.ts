import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import { createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import type { NightclubArchitectureHandle } from './NightclubArchitecture';
import {
  BACK_DOOR_X,
  BACK_DOOR_Z,
  CLUB_BAR_SERVE_X,
  CLUB_BAR_SERVE_Z,
  CLUB_FLOOR_Y,
  CLUB_MEZZ_Y,
  CLUB_SAFE_X,
  CLUB_SAFE_Y,
  CLUB_SAFE_Z,
  CLUB_SIDEWALK_Y,
  CLUB_VIP_BOUNCER_X,
  CLUB_VIP_BOUNCER_Z,
} from './NightclubLayout';

export const CLUB_DRINK_PRICE = 25;
export const CLUB_CHAMPAGNE_PRICE = 150;
export const CLUB_VIP_BRIBE_PRICE = 200;
export const CLUB_PURCHASE_PRICE = 1500;
const SAFE_TICK_SEC = 15.0;
const SAFE_TICK_INCOME = 50;
const SAFE_MAX_CAPACITY = 2500;

export interface NightclubHooks {
  onSpendMoney(amount: number, reason: string): boolean;
  onEarnMoney(amount: number, label: string): void;
  onNotice(message: string): void;
  onDrinkSip(): void;
  onChampagnePop?: () => void;
  onFullHeal?: () => void;
  onGlassBreak(): void;
  onBouncerAttack(damage: number, dirX: number, dirZ: number): void;
  onOpenCloakroom?: () => void;
  hasHotelRoomKey?: () => boolean;
}

interface DestructibleBottle {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  radius: number;
  intact: boolean;
}

interface GlassShard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  active: boolean;
}

export interface NightclubMechanicsHandle {
  update(dt: number, playerPos: THREE.Vector3): void;
  getDrunkness(): number;
  isVipUnlocked(): boolean;
  boostSafeIncome(bonusPerTick: number): void;
  handleShotRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): boolean;
}

export function buildNightclubMechanics(
  interiorGroup: THREE.Group,
  arch: NightclubArchitectureHandle,
  interactables: WorldInteractable[],
  hooks: NightclubHooks | undefined,
  onTriggerVipShow?: () => void
): NightclubMechanicsHandle {
  let drunkness = 0;
  let vipUnlocked = false;
  let backDoorOpen = false;
  let clubOwned = false;
  let safeCash = 0;
  let safeTimer = 0;
  let safeDoorAnim = 0;
  let safeIncomeBonus = 0;
  const getSafeTickIncome = (): number => SAFE_TICK_INCOME + safeIncomeBonus;

  // 1. Cloakroom Wardrobe Interaction ([F] an der Garderobe kurz nach dem Eingang)
  interactables.push({
    id: 'club-cloakroom-wardrobe',
    label: '[F] Garderobe — Outfit / Klamotten wechseln',
    position: new THREE.Vector3(87.5, CLUB_FLOOR_Y + 1.1, 171.6),
    radius: 2.8,
    onInteract: () => {
      hooks?.onOpenCloakroom?.();
    },
  });

  // 2. Bar Drinking Interaction ([F] an der Hauptbar)
  interactables.push({
    id: 'club-main-bar-drink',
    label: `[F] Drink bestellen — Neon Vice Cocktail ($${CLUB_DRINK_PRICE})`,
    position: new THREE.Vector3(CLUB_BAR_SERVE_X, CLUB_FLOOR_Y + 1.1, CLUB_BAR_SERVE_Z),
    radius: 3.2,
    onInteract: () => {
      if (!hooks?.onSpendMoney(CLUB_DRINK_PRICE, 'Club-Drink')) {
        hooks?.onNotice(`🍸 Nicht genug Geld für einen Drink ($${CLUB_DRINK_PRICE} benötigt).`);
        return;
      }
      drunkness = Math.min(1.0, drunkness + 0.28);
      hooks.onDrinkSip();
      const pct = Math.round(drunkness * 100);
      hooks.onNotice(`🍸 Neon Vice Cocktail getrunken! (-$${CLUB_DRINK_PRICE} · Rausch: ${pct}%)`);
    },
  });

  // 2b. VIP Gold Champagne Bottle Service ([F] beim VIP-Kellner auf der Ost-Empore)
  interactables.push({
    id: 'club-vip-champagne-service',
    label: `[F] Gold-Champagner bestellen ($${CLUB_CHAMPAGNE_PRICE} · 100% HP & VIP-Show)`,
    position: new THREE.Vector3(84.4, CLUB_MEZZ_Y + 1.1, 175.0),
    radius: 3.0,
    onInteract: () => {
      if (!hooks?.onSpendMoney(CLUB_CHAMPAGNE_PRICE, 'VIP Gold-Champagner')) {
        hooks?.onNotice(
          `🍾 Nicht genug Geld für Gold-Champagner ($${CLUB_CHAMPAGNE_PRICE} benötigt).`
        );
        return;
      }
      drunkness = Math.min(1.0, drunkness + 0.14);
      hooks.onFullHeal?.();
      hooks.onChampagnePop?.();
      onTriggerVipShow?.();
      hooks.onNotice(
        `🍾 Gold-Champagner geköpft! (-$${CLUB_CHAMPAGNE_PRICE} · ♥ 100% HP · VIP-Show & Konfetti-Drop!)`
      );
    },
  });

  // 2. VIP Bouncer Bribe Interaction ([F] beim VIP-Türsteher)
  interactables.push({
    id: 'club-vip-bouncer',
    label: `[F] VIP-Türsteher bestechen ($${CLUB_VIP_BRIBE_PRICE})`,
    getLabel: () =>
      vipUnlocked
        ? '[F] VIP-Lounge — Zugang freigeschaltet'
        : `[F] VIP-Türsteher bestechen ($${CLUB_VIP_BRIBE_PRICE})`,
    position: new THREE.Vector3(CLUB_VIP_BOUNCER_X, CLUB_MEZZ_Y + 1.1, CLUB_VIP_BOUNCER_Z),
    radius: 2.8,
    onInteract: () => {
      if (vipUnlocked) {
        hooks?.onNotice('★ Du hast bereits freien Zugang zur VIP-Lounge.');
        return;
      }
      if (!hooks?.onSpendMoney(CLUB_VIP_BRIBE_PRICE, 'VIP-Zugang')) {
        hooks?.onNotice(
          `🚫 VIP-Türsteher: „Kein Zutritt ohne $${CLUB_VIP_BRIBE_PRICE} — oder such dir einen anderen Weg!“`
        );
        return;
      }
      vipUnlocked = true;
      arch.setVipUnlocked(true);
      hooks.onNotice('★ VIP-Zugang freigeschaltet! Der Türsteher öffnet die Samtkordel.');
    },
  });

  // 3. Side Alley Steel Back Door Interaction (Sneak route into Backstage -> Office -> VIP!)
  interactables.push({
    id: 'club-alley-back-door',
    label: '[F] Stahl-Hintertür aufbrechen (Schleichweg Backstage)',
    getLabel: () =>
      backDoorOpen
        ? '[F] Hintertür schließen'
        : '[F] Stahl-Hintertür öffnen (Schleichweg Backstage)',
    position: new THREE.Vector3(BACK_DOOR_X, CLUB_SIDEWALK_Y + 1.2, BACK_DOOR_Z - 0.8),
    radius: 2.6,
    onInteract: () => {
      if (hooks?.hasHotelRoomKey && !hooks.hasHotelRoomKey()) {
        hooks.onNotice(
          '🔒 Stahl-Hintertür verriegelt! Solange du noch im Zelt auf der Skid Row wohnst, kommst du nicht in den Club Eclipse.'
        );
        return;
      }
      backDoorOpen = !backDoorOpen;
      arch.setBackDoorOpen(backDoorOpen);
      hooks?.onNotice(
        backDoorOpen
          ? '🔓 Hintertür geöffnet! Über die Backstage-Treppe gelangst du ins Manager-Büro.'
          : '🔒 Stahl-Hintertür wieder geschlossen.'
      );
    },
  });

  // 4. VIP Backstage Pass on Manager's Desk (rewards sneaking via Side Alley!)
  const passCardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.03, 0.18),
    createNeonMaterial(0xffb347, 1.45)
  );
  passCardMesh.position.set(46.0, CLUB_MEZZ_Y + 0.85, 149.4);
  interiorGroup.add(passCardMesh);

  interactables.push({
    id: 'club-backstage-vip-pass',
    label: '[F] VIP-Backstage-Pass vom Schreibtisch nehmen',
    getLabel: () =>
      vipUnlocked ? '[F] VIP-Pass bereits eingesammelt' : '[F] VIP-Backstage-Pass nehmen (Gratis VIP-Zugang)',
    position: new THREE.Vector3(46.0, CLUB_MEZZ_Y + 0.9, 149.6),
    radius: 2.3,
    onInteract: () => {
      if (vipUnlocked) {
        hooks?.onNotice('★ Du besitzt bereits VIP-Zugang.');
        return;
      }
      vipUnlocked = true;
      passCardMesh.visible = false;
      arch.setVipUnlocked(true);
      hooks?.onNotice('🎫 VIP-Backstage-Pass eingesammelt! VIP-Lounge auf der Empore jetzt frei zugänglich.');
    },
  });

  // 5. Manager's Office Interactive Safe (Buy Club / Collect Passive Income)
  interactables.push({
    id: 'club-office-safe',
    label: `[F] Club Eclipse kaufen ($${CLUB_PURCHASE_PRICE})`,
    getLabel: () => {
      if (!clubOwned) {
        return `[F] Club-Safe — Club Eclipse kaufen ($${CLUB_PURCHASE_PRICE})`;
      }
      return safeCash > 0
        ? `[F] Club-Safe leeren (+$${safeCash} Einnahmen · +$${getSafeTickIncome()}/${SAFE_TICK_SEC}s)`
        : `[F] Club-Safe (leer · generiert +$${getSafeTickIncome()} alle ${SAFE_TICK_SEC}s)`;
    },
    position: new THREE.Vector3(CLUB_SAFE_X + 0.5, CLUB_SAFE_Y, CLUB_SAFE_Z),
    radius: 2.5,
    onInteract: () => {
      if (!clubOwned) {
        if (!hooks?.onSpendMoney(CLUB_PURCHASE_PRICE, 'Club Eclipse')) {
          hooks?.onNotice(
            `💼 Club Eclipse kostet $${CLUB_PURCHASE_PRICE}. Verdiene mehr Geld, um den Club zu übernehmen!`
          );
          return;
        }
        clubOwned = true;
        safeCash = 150; // Welcome starter cash in safe
        safeDoorAnim = 1.6;
        hooks.onNotice(
          `🏢 Club Eclipse gekauft! Der Safe generiert jetzt passives Einkommen ($${SAFE_TICK_INCOME} / ${SAFE_TICK_SEC}s).`
        );
        return;
      }

      if (safeCash <= 0) {
        hooks?.onNotice('💼 Der Club-Safe füllt sich gerade — schau bald wieder vorbei.');
        return;
      }
      const payout = safeCash;
      safeCash = 0;
      safeDoorAnim = 1.8;
      hooks?.onEarnMoney(payout, 'Club Eclipse Safe');
    },
  });

  // 6. Destructible Bottles & Cocktail Glasses on Main Bar & VIP Tables (Bonus)
  const bottles: DestructibleBottle[] = [];
  const bottleBodyGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.26, 7);
  const bottleNeckGeo = new THREE.CylinderGeometry(0.018, 0.032, 0.1, 6);
  const bottleColors = [0x2cf6ff, 0xff2ea6, 0xffb347, 0x34d399, 0xa855f7];

  const addBottle = (x: number, y: number, z: number, colorIdx: number): void => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mat = getSolidMaterial(bottleColors[colorIdx % bottleColors.length], 0.18, 0.25);
    const body = new THREE.Mesh(bottleBodyGeo, mat);
    body.position.y = 0.13;
    const neck = new THREE.Mesh(bottleNeckGeo, mat);
    neck.position.y = 0.31;
    g.add(body, neck);
    interiorGroup.add(g);
    bottles.push({ mesh: g, x, y: y + 0.18, z, radius: 0.24, intact: true });
  };

  // 12 bottles along the Main Bar counter top (y = CLUB_FLOOR_Y + 1.12)
  for (let i = 0; i < 12; i++) {
    addBottle(62.2 + i * 1.25, CLUB_FLOOR_Y + 1.12, 197.45 + (i % 2) * 0.24, i);
  }
  // 6 champagne bottles on the 3 VIP Lounge tables (y = CLUB_MEZZ_Y + 0.56)
  for (let i = 0; i < 3; i++) {
    const vz = 166.5 + i * 8.5;
    addBottle(85.8, CLUB_MEZZ_Y + 0.56, vz - 0.1, i);
    addBottle(85.8, CLUB_MEZZ_Y + 0.56, vz + 0.9, i + 2);
  }

  // Pre-allocated glass shard pool (zero hot-loop allocations)
  const shardPool: GlassShard[] = [];
  const shardGeo = new THREE.OctahedronGeometry(0.045, 0);
  const shardMat = createNeonMaterial(0x9befff, 1.1);
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.visible = false;
    interiorGroup.add(m);
    shardPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, active: false });
  }
  let shardCursor = 0;

  const shatterBottle = (b: DestructibleBottle): void => {
    b.intact = false;
    b.mesh.visible = false;
    hooks?.onGlassBreak();
    for (let k = 0; k < 5; k++) {
      const s = shardPool[shardCursor];
      shardCursor = (shardCursor + 1) % shardPool.length;
      s.active = true;
      s.life = 0.65;
      s.mesh.visible = true;
      s.mesh.position.set(b.x, b.y, b.z);
      const ang = (k / 5) * Math.PI * 2 + b.x;
      s.vx = Math.cos(ang) * (1.2 + (k % 3) * 0.5);
      s.vy = 1.6 + (k % 2) * 0.8;
      s.vz = Math.sin(ang) * (1.2 + (k % 3) * 0.5);
    }
  };

  return {
    getDrunkness(): number {
      return drunkness;
    },

    isVipUnlocked(): boolean {
      return vipUnlocked;
    },

    boostSafeIncome(bonusPerTick: number): void {
      safeIncomeBonus = Math.min(150, safeIncomeBonus + bonusPerTick);
    },

    handleShotRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): boolean {
      let hitAny = false;
      for (let i = 0; i < bottles.length; i++) {
        const b = bottles[i];
        if (!b.intact) continue;
        const ocX = b.x - origin.x;
        const ocY = b.y - origin.y;
        const ocZ = b.z - origin.z;
        const proj = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
        if (proj < 0 || proj > maxDist) continue;
        const perpSq = ocX * ocX + ocY * ocY + ocZ * ocZ - proj * proj;
        if (perpSq <= b.radius * b.radius) {
          shatterBottle(b);
          hitAny = true;
        }
      }
      return hitAny;
    },

    update(dt: number, _playerPos: THREE.Vector3): void {
      // Smoothly decay drunkness over time
      if (drunkness > 0) {
        drunkness = Math.max(0, drunkness - dt * 0.022);
      }

      // Passive club safe income accumulation
      if (clubOwned && safeCash < SAFE_MAX_CAPACITY) {
        safeTimer += dt;
        if (safeTimer >= SAFE_TICK_SEC) {
          safeTimer -= SAFE_TICK_SEC;
          safeCash = Math.min(SAFE_MAX_CAPACITY, safeCash + getSafeTickIncome());
        }
      }

      // Animate safe door brief opening
      if (safeDoorAnim > 0) {
        safeDoorAnim = Math.max(0, safeDoorAnim - dt);
        arch.safeDoorPivot.rotation.y = safeDoorAnim > 0.4 ? -1.15 : -(safeDoorAnim / 0.4) * 1.15;
      }

      // Update pooled glass shards
      for (let i = 0; i < shardPool.length; i++) {
        const s = shardPool[i];
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 9.8 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += 9.0 * dt;
        s.mesh.rotation.y += 7.0 * dt;
      }
    },
  };
}
