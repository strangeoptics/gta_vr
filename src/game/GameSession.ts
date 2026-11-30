import type * as THREE from 'three';
import type {
  ArcadeHooks,
  GymHooks,
  PoliceBannerState,
  PoliceStationHooks,
  SafeSpaceHooks,
  ShopHooks,
  TimeEra,
  World,
  WorldInteractable,
} from '../types';
import type { NightclubHooks } from '../world/nightclub/NightclubMechanics';
import {
  FISH_INVENTORY_PREFIX,
  getFishingCatchById,
  getPriceForVenue,
  summarizeFishingBasket,
  toFishInventoryKey,
  type FishingBasketSummary,
  type FishingHooks,
  type FishingSellResult,
  type FishingSellVenue,
} from '../world/fishing/FishingCatalog';
import type { PlayerController } from '../player/PlayerController';
import type { VehicleSystem } from '../vehicles/VehicleSystem';
import { getWeaponById, WEAPONS, type WeaponId } from '../player/PlayerLoadout';
import { formatMoney, type ShopId, type ShopItemDef } from '../player/ShopCatalog';
import type { EconomySnapshot } from '../ui/menuViewModels';
import {
  HOTEL_ROOM_PRICE,
  PlayerProfileStore,
  VILLA_RENT_PRICE,
  type PlayerSlotId,
  type PlayerSlotSave,
  type SavedVillaVehicle,
} from '../player/PlayerProfiles';

const DONATION_QUOTES: Readonly<Record<string, string>> = {
  marcus: '„Danke dir, Mann! Das hilft heute wirklich.“',
  elena: '„Vielen Dank — endlich was Warmes zu essen.“',
  ray: '„Echt korrekt von dir, pass auf dich auf!“',
};

const TIME_JUMP_REWARD = 250;
const EVIDENCE_CASH_REWARD = 350;
const EVIDENCE_AMMO_BONUS = 20;
const EMERGENCY_HOSPITAL_FEE = 150;

export interface TransactionOutcome {
  ok: boolean;
  toast: string;
  sound: 'cash' | 'ui' | 'save' | 'empty';
  snapshot: EconomySnapshot | null;
  fireBurp?: boolean;
}

/**
 * Late-binding bridge so `buildWorld()` can receive immutable hook objects before
 * the player, UI, and session are fully initialized, without loose mutable stubs in main.ts.
 */
export class WorldHookRouter {
  private safeSpaceImpl: SafeSpaceHooks | null = null;
  private shopImpl: ShopHooks | null = null;
  private policeStationImpl: PoliceStationHooks | null = null;
  private nightclubImpl: NightclubHooks | null = null;
  private arcadeImpl: ArcadeHooks | null = null;
  private gymImpl: GymHooks | null = null;
  private fishingImpl: FishingHooks | null = null;

  public readonly safeSpaceHooks: SafeSpaceHooks = {
    onOpenWardrobe: (ctx) => this.safeSpaceImpl?.onOpenWardrobe(ctx),
    onOpenWeapons: (ctx) => this.safeSpaceImpl?.onOpenWeapons(ctx),
    onWatchTv: (ctx) => this.safeSpaceImpl?.onWatchTv(ctx),
    onSaveGame: (locationLabel) => this.safeSpaceImpl?.onSaveGame(locationLabel),
    onRestInTent: () => this.safeSpaceImpl?.onRestInTent?.(),
    hasHotelRoomKey: () => this.safeSpaceImpl?.hasHotelRoomKey() ?? false,
    onRentHotelRoom: () => this.safeSpaceImpl?.onRentHotelRoom(),
    hasVillaKey: () => this.safeSpaceImpl?.hasVillaKey?.() ?? false,
    onRentVilla: () => this.safeSpaceImpl?.onRentVilla?.(),
    onHealAtVilla: (sourceLabel) => this.safeSpaceImpl?.onHealAtVilla?.(sourceLabel),
    onToggleVillaFirePit: (lit) => this.safeSpaceImpl?.onToggleVillaFirePit?.(lit),
    isPickupCollected: (pickupId) => this.safeSpaceImpl?.isPickupCollected?.(pickupId) ?? false,
  };

  public readonly shopHooks: ShopHooks = {
    onOpenShop: (shopId: ShopId) => this.shopImpl?.onOpenShop(shopId),
    onCollectCash: (pickupId, amount, label) =>
      this.shopImpl?.onCollectCash(pickupId, amount, label),
    onDonate: (recipientId, amount, recipientName) =>
      this.shopImpl?.onDonate?.(recipientId, amount, recipientName),
    onBuyIceCream: (price, flavor) => this.shopImpl?.onBuyIceCream?.(price, flavor),
    onJobNotice: (message) => this.shopImpl?.onJobNotice?.(message),
    onCompleteJob: (jobId, reward, label) => this.shopImpl?.onCompleteJob?.(jobId, reward, label),
    onBazookaAction: (result) => this.shopImpl?.onBazookaAction?.(result),
    onLockedBike: (bikeName) => this.shopImpl?.onLockedBike?.(bikeName),
  };

  public readonly policeStationHooks: PoliceStationHooks = {
    onPayBail: () => this.policeStationImpl?.onPayBail() ?? false,
    onJailReleased: () => this.policeStationImpl?.onJailReleased(),
    onStealEvidenceCash: () => this.policeStationImpl?.onStealEvidenceCash() ?? false,
    onStealEvidenceAmmo: () => this.policeStationImpl?.onStealEvidenceAmmo() ?? false,
    onCellDoorToggled: (closed) => this.policeStationImpl?.onCellDoorToggled?.(closed),
  };

  public readonly nightclubHooks: NightclubHooks = {
    onSpendMoney: (amount, reason) => this.nightclubImpl?.onSpendMoney(amount, reason) ?? false,
    onEarnMoney: (amount, label) => this.nightclubImpl?.onEarnMoney(amount, label),
    onNotice: (message) => this.nightclubImpl?.onNotice(message),
    onDrinkSip: () => this.nightclubImpl?.onDrinkSip(),
    onChampagnePop: () => this.nightclubImpl?.onChampagnePop?.(),
    onFullHeal: () => this.nightclubImpl?.onFullHeal?.(),
    onGlassBreak: () => this.nightclubImpl?.onGlassBreak(),
    onBouncerAttack: (damage, dirX, dirZ) =>
      this.nightclubImpl?.onBouncerAttack(damage, dirX, dirZ),
    onOpenCloakroom: () => this.nightclubImpl?.onOpenCloakroom?.(),
    hasHotelRoomKey: () => this.nightclubImpl?.hasHotelRoomKey?.() ?? false,
  };

  public readonly arcadeHooks: ArcadeHooks = {
    onSpendCoin: (amount, gameTitle) => this.arcadeImpl?.onSpendCoin(amount, gameTitle) ?? false,
    onEarnPrize: (amount, gameTitle) => this.arcadeImpl?.onEarnPrize(amount, gameTitle),
    onNotice: (message) => this.arcadeImpl?.onNotice(message),
    onStartArcadePlay: (gameTitle) => this.arcadeImpl?.onStartArcadePlay?.(gameTitle),
    onStopArcadePlay: () => this.arcadeImpl?.onStopArcadePlay?.(),
    getPlayerName: () => this.arcadeImpl?.getPlayerName?.() ?? 'YOU',
  };

  public readonly gymHooks: GymHooks = {
    getFitnessStrength: () => this.gymImpl?.getFitnessStrength() ?? 0,
    getFitnessStamina: () => this.gymImpl?.getFitnessStamina() ?? 0,
    onGainStrength: (delta, source) => this.gymImpl?.onGainStrength(delta, source),
    onGainStamina: (delta, source) => this.gymImpl?.onGainStamina(delta, source),
    onDrinkWater: () => this.gymImpl?.onDrinkWater(),
    onNotice: (message) => this.gymImpl?.onNotice(message),
  };

  public readonly fishingHooks: FishingHooks = {
    onAddCatch: (catchId, label, rarity, basePrice) =>
      this.fishingImpl?.onAddCatch(catchId, label, rarity, basePrice),
    onSellAll: (venue) =>
      this.fishingImpl?.onSellAll(venue) ?? {
        soldCount: 0,
        totalEarned: 0,
        bonusEarned: 0,
        message: '🎣 Dein Fangkorb ist leer — wirf zuerst am Palm Pier die Rute aus!',
      },
    getBasketSummary: () =>
      this.fishingImpl?.getBasketSummary() ?? {
        totalCount: 0,
        fishCount: 0,
        easterEggCount: 0,
        baseTotal: 0,
        bazookaTotal: 0,
        harborTotal: 0,
      },
    onNotice: (message) => this.fishingImpl?.onNotice(message),
    onPlaySfx: (kind) => this.fishingImpl?.onPlaySfx?.(kind),
    onHaptic: (kind, strength) => this.fishingImpl?.onHaptic?.(kind, strength),
    getAtmosphereBonus: () =>
      this.fishingImpl?.getAtmosphereBonus?.() ?? { isNight: false, isStorm: false },
    onTeleportToSpot: (x, y, z, yaw) => this.fishingImpl?.onTeleportToSpot?.(x, y, z, yaw),
  };

  public bind(
    safeSpace: SafeSpaceHooks,
    shop: ShopHooks,
    policeStation?: PoliceStationHooks,
    nightclub?: NightclubHooks,
    arcade?: ArcadeHooks,
    gym?: GymHooks,
    fishing?: FishingHooks
  ): void {
    this.safeSpaceImpl = safeSpace;
    this.shopImpl = shop;
    this.policeStationImpl = policeStation ?? null;
    this.nightclubImpl = nightclub ?? null;
    this.arcadeImpl = arcade ?? null;
    this.gymImpl = gym ?? null;
    this.fishingImpl = fishing ?? null;
  }
}

/**
 * Finds the closest WorldInteractable within its activation radius.
 */
export function findNearestInteractable(
  interactables: readonly WorldInteractable[],
  pos: THREE.Vector3
): WorldInteractable | null {
  let best: WorldInteractable | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < interactables.length; i++) {
    const item = interactables[i];
    const dist = pos.distanceTo(item.position);
    if (dist <= item.radius && dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

/**
 * Encapsulates active player economy, inventory, weapon ownership, hotel key,
 * bail/evidence/arrest/defeat penalties, and multi-slot profile persistence.
 */
export class GameSession {
  public readonly profileStore: PlayerProfileStore;

  public playTimeSec = 0;
  public money = 0;
  public health = 100;
  public hasHotelRoomKey = false;
  public hasVillaKey = false;
  public fitnessStamina = 0;
  public fitnessStrength = 0;
  public savedVillaVehicles: SavedVillaVehicle[] = [];
  public ownedWeapons: WeaponId[] = ['none'];
  public ammo: Record<WeaponId, number>;
  public inventory: Record<string, number> = {};
  public collectedPickups: string[] = [];
  private lastSafe1986Pos = { x: 0, y: 0, z: 0, yaw: 0, zoneName: 'Ocean Drive' };

  constructor(defaultGroundY: number) {
    this.profileStore = new PlayerProfileStore(defaultGroundY);
    const initial = this.profileStore.getActiveProfile();
    this.ammo = { ...initial.ammo };
    this.loadFromProfile(initial);
  }

  public getActiveProfile(): PlayerSlotSave {
    return this.profileStore.getActiveProfile();
  }

  public getAllProfiles(): readonly PlayerSlotSave[] {
    return this.profileStore.getAllProfiles();
  }

  public getActiveSlotId(): PlayerSlotId {
    return this.profileStore.getActiveSlotId();
  }

  public loadFromProfile(profile: PlayerSlotSave): void {
    this.playTimeSec = profile.playTimeSec;
    this.money = profile.money;
    this.health = profile.health;
    this.fitnessStamina = profile.fitnessStamina ?? 0;
    this.fitnessStrength = profile.fitnessStrength ?? 0;
    this.hasHotelRoomKey = profile.hasHotelRoomKey;
    this.hasVillaKey = profile.hasVillaKey;
    this.savedVillaVehicles = profile.savedVillaVehicles.map((v) => ({ ...v }));
    this.ownedWeapons = [...profile.ownedWeapons];
    this.ammo = { ...profile.ammo };
    this.inventory = { ...profile.inventory };
    this.collectedPickups = [...profile.collectedPickups];
    this.lastSafe1986Pos = {
      x: profile.position.x,
      y: profile.position.y,
      z: profile.position.z,
      yaw: profile.yaw,
      zoneName: profile.zoneName,
    };
  }

  public getMeleeDamageMultiplier(): number {
    return 1 + (this.fitnessStrength / 100) * 0.8;
  }

  public addFitnessStrength(delta: number): string | null {
    const prev = Math.floor(this.fitnessStrength);
    this.fitnessStrength = Math.min(100, this.fitnessStrength + Math.max(0, delta));
    const next = Math.floor(this.fitnessStrength);
    for (const m of [25, 50, 75, 100]) {
      if (prev < m && next >= m) {
        const bonus = Math.round((m / 100) * 80);
        return m === 100
          ? `🏆 KRAFT 100 %! Nahkampfschaden dauerhaft +${bonus} % — Du bist Mr./Ms. Muscle Beach '86!`
          : `💪 Kraft-Meilenstein ${m} % erreicht! Nahkampfschaden dauerhaft +${bonus} %.`;
      }
    }
    return null;
  }

  public addFitnessStamina(delta: number): string | null {
    const prev = Math.floor(this.fitnessStamina);
    this.fitnessStamina = Math.min(100, this.fitnessStamina + Math.max(0, delta));
    const next = Math.floor(this.fitnessStamina);
    for (const m of [25, 50, 75, 100]) {
      if (prev < m && next >= m) {
        const bonus = Math.round((m / 100) * 25);
        return m === 100
          ? `🏆 AUSDAUER 100 %! Sprint- & Schwimm-Tempo dauerhaft +${bonus} %!`
          : `🏃 Ausdauer-Meilenstein ${m} % erreicht! Sprint- & Schwimm-Tempo dauerhaft +${bonus} %.`;
      }
    }
    return null;
  }

  public getEconomySnapshot(activeWeapon: WeaponId): EconomySnapshot {
    return {
      money: this.money,
      health: this.health,
      activeWeapon,
      ownedWeapons: this.ownedWeapons,
      ammo: this.ammo,
      inventory: this.inventory,
    };
  }

  public persist(
    player: PlayerController,
    vehicles: VehicleSystem,
    world: World,
    markSavedNow = false
  ): PlayerSlotSave {
    const activeCar = vehicles.getActiveVehicle();
    const safePlayerPos = player.getSafePosition();
    let posX = activeCar ? activeCar.x : safePlayerPos.x;
    let posY = activeCar ? activeCar.y : safePlayerPos.y;
    let posZ = activeCar ? activeCar.z : safePlayerPos.z;
    let saveYaw = player.yaw;
    let zone = world.getZoneName(posX, posY, posZ);

    if (world.getEra() === '1986') {
      this.lastSafe1986Pos = { x: posX, y: posY, z: posZ, yaw: saveYaw, zoneName: zone };
      this.savedVillaVehicles = vehicles.captureVillaParkedVehicles();
    } else {
      // Preserve last safe 1986 street position in localStorage so reloads start cleanly in 1986
      posX = this.lastSafe1986Pos.x;
      posY = this.lastSafe1986Pos.y;
      posZ = this.lastSafe1986Pos.z;
      saveYaw = this.lastSafe1986Pos.yaw;
      zone = this.lastSafe1986Pos.zoneName;
    }

    return this.profileStore.saveActiveState(
      {
        appearance: player.avatar.getAppearance(),
        weaponId: player.avatar.getWeaponId(),
        ownedWeapons: this.ownedWeapons,
        ammo: this.ammo,
        money: this.money,
        health: this.health,
        fitnessStamina: this.fitnessStamina,
        fitnessStrength: this.fitnessStrength,
        hasHotelRoomKey: this.hasHotelRoomKey,
        hasVillaKey: this.hasVillaKey,
        savedVillaVehicles: this.savedVillaVehicles,
        inventory: this.inventory,
        collectedPickups: this.collectedPickups,
        position: { x: posX, y: posY, z: posZ },
        yaw: saveYaw,
        pitch: player.pitch,
        zoneName: zone,
        playTimeSec: this.playTimeSec,
      },
      markSavedNow
    );
  }

  public restAtSafeSpace(): void {
    this.health = 100;
  }

  /**
   * Developer/VR test helper: unlocks all weapons with generous ammo reserves,
   * restores full health, and ensures at least `minMoney` cash.
   */
  public grantDevArsenal(minMoney = 50_000): void {
    this.money = Math.max(this.money, minMoney);
    this.health = 100;
    const devAmmo: Partial<Record<WeaponId, number>> = {
      pistol: 120,
      smg: 240,
      shotgun: 60,
      rifle: 240,
    };
    for (let i = 0; i < WEAPONS.length; i++) {
      const w = WEAPONS[i];
      if (!this.ownedWeapons.includes(w.id)) {
        this.ownedWeapons.push(w.id);
      }
      const targetAmmo = devAmmo[w.id];
      if (targetAmmo !== undefined) {
        this.ammo[w.id] = Math.max(this.ammo[w.id] ?? 0, targetAmmo);
      }
    }
  }

  public cycleOwnedWeapon(currentWeapon: WeaponId, delta: number): WeaponId | null {
    if (this.ownedWeapons.length <= 1) return null;
    const idx = Math.max(0, this.ownedWeapons.indexOf(currentWeapon));
    const nextIdx = (idx + delta + this.ownedWeapons.length) % this.ownedWeapons.length;
    return this.ownedWeapons[nextIdx];
  }

  public getWeaponForDigitSlot(slotIndex: number): WeaponId | null {
    const targetWeapon = WEAPONS[slotIndex]?.id;
    if (targetWeapon && this.ownedWeapons.includes(targetWeapon)) {
      return targetWeapon;
    }
    return null;
  }

  public selectOrBuyWeapon(
    weaponId: WeaponId,
    equipWeapon: (id: WeaponId) => void
  ): TransactionOutcome {
    const def = getWeaponById(weaponId);
    if (this.ownedWeapons.includes(weaponId)) {
      equipWeapon(weaponId);
      return {
        ok: true,
        toast: '',
        sound: 'ui',
        snapshot: this.getEconomySnapshot(weaponId),
      };
    }
    if (this.money < def.price) {
      return {
        ok: false,
        toast: `Nicht genug Bargeld (${formatMoney(def.price)} benötigt)`,
        sound: 'empty',
        snapshot: null,
      };
    }
    this.money -= def.price;
    this.ownedWeapons.push(weaponId);
    if (def.initialAmmo > 0) {
      this.ammo[weaponId] = (this.ammo[weaponId] ?? 0) + def.initialAmmo;
    }
    equipWeapon(weaponId);
    return {
      ok: true,
      toast: `✓ Gekauft & ausgerüstet: ${def.name} (-${formatMoney(def.price)})`,
      sound: 'cash',
      snapshot: this.getEconomySnapshot(weaponId),
    };
  }

  public buyWeaponAmmo(weaponId: WeaponId, activeWeapon: WeaponId): TransactionOutcome | null {
    const def = getWeaponById(weaponId);
    if (!this.ownedWeapons.includes(weaponId) || def.ammoPrice <= 0) return null;
    if (this.money < def.ammoPrice) {
      return {
        ok: false,
        toast: `Nicht genug Bargeld (${formatMoney(def.ammoPrice)} benötigt)`,
        sound: 'empty',
        snapshot: null,
      };
    }
    this.money -= def.ammoPrice;
    this.ammo[weaponId] = (this.ammo[weaponId] ?? 0) + def.ammoPackSize;
    return {
      ok: true,
      toast: `+${def.ammoPackSize} Schuss für ${def.name} (-${formatMoney(def.ammoPrice)})`,
      sound: 'cash',
      snapshot: this.getEconomySnapshot(activeWeapon),
    };
  }

  public buyShopItem(
    item: ShopItemDef,
    activeWeapon: WeaponId,
    equipWeapon: (id: WeaponId) => void
  ): TransactionOutcome | null {
    if (item.grantWeapon && this.ownedWeapons.includes(item.grantWeapon)) {
      return null;
    }
    if (item.uniqueInventory && (this.inventory[item.id] ?? 0) > 0) {
      return null;
    }
    if (this.money < item.price) {
      return {
        ok: false,
        toast: `Nicht genug Bargeld (${formatMoney(item.price)} benötigt)`,
        sound: 'empty',
        snapshot: null,
      };
    }
    this.money -= item.price;

    if (item.healAmount) {
      this.health = Math.min(100, this.health + item.healAmount);
    }
    let nextWeapon = activeWeapon;
    if (item.grantWeapon) {
      this.ownedWeapons.push(item.grantWeapon);
      equipWeapon(item.grantWeapon);
      nextWeapon = item.grantWeapon;
    }
    if (item.grantAmmo) {
      const wId = item.grantAmmo.weaponId;
      this.ammo[wId] = (this.ammo[wId] ?? 0) + item.grantAmmo.amount;
    }
    if (item.inventoryItem) {
      this.inventory[item.id] = (this.inventory[item.id] ?? 0) + 1;
    }

    if (item.effect === 'fire-burp') {
      return {
        ok: true,
        toast: `🔥 ${item.name} verputzt — *RÜLPS!* 🔥`,
        sound: 'cash',
        snapshot: null,
        fireBurp: true,
      };
    }

    return {
      ok: true,
      toast: item.uniqueInventory
        ? `✓ Ausgeliehen: ${item.name} (-${formatMoney(item.price)}) — im Safe Space auf dem Retro-TV abspielbar!`
        : `✓ Gekauft: ${item.name} (-${formatMoney(item.price)})`,
      sound: 'cash',
      snapshot: this.getEconomySnapshot(nextWeapon),
    };
  }

  public collectCash(pickupId: string, amount: number, label: string): string | null {
    if (this.collectedPickups.includes(pickupId)) return null;
    this.collectedPickups.push(pickupId);
    this.money += amount;
    return `+${formatMoney(amount)} gefunden — ${label}`;
  }

  public donate(
    recipientId: string,
    amount: number,
    recipientName: string
  ): { ok: boolean; toast: string } {
    if (this.money < amount) {
      return {
        ok: false,
        toast: `Nicht genug Bargeld (${formatMoney(amount)} benötigt).`,
      };
    }
    this.money -= amount;
    const quote = DONATION_QUOTES[recipientId] ?? '„Danke für deine Hilfe!“';
    return {
      ok: true,
      toast: `-${formatMoney(amount)} an ${recipientName} gespendet — ${quote}`,
    };
  }

  public buyIceCream(price: number, flavor: string): { ok: boolean; toast: string } {
    if (this.money < price) {
      return {
        ok: false,
        toast: `Nicht genug Bargeld für ein Eis (${formatMoney(price)} benötigt).`,
      };
    }
    this.money -= price;
    this.health = Math.min(100, this.health + 20);
    return {
      ok: true,
      toast: `🍦 ${flavor} gekauft (-${formatMoney(price)}, +20 HP) — „Lass es dir schmecken!“`,
    };
  }

  public rentHotelRoom(): {
    status: 'already-owned' | 'insufficient-funds' | 'rented';
    toast: string;
  } {
    if (this.hasHotelRoomKey) {
      return {
        status: 'already-owned',
        toast:
          '🔑 Ihr Schlüssel für Zimmer 301 ist aktiv — nutzen Sie den Aufzug in den 3. Stock!',
      };
    }
    if (this.money < HOTEL_ROOM_PRICE) {
      return {
        status: 'insufficient-funds',
        toast: `Nicht genug Bargeld! Zimmer 301 kostet ${formatMoney(HOTEL_ROOM_PRICE)} (Dir fehlen ${formatMoney(HOTEL_ROOM_PRICE - this.money)}).`,
      };
    }
    this.money -= HOTEL_ROOM_PRICE;
    this.hasHotelRoomKey = true;
    return {
      status: 'rented',
      toast: `🔑 Zimmer 301 gemietet (-${formatMoney(HOTEL_ROOM_PRICE)})! Zimmerschlüssel erhalten — Aufzug in den 3. Stock freigeschaltet`,
    };
  }

  public rentCliffVilla(): {
    status: 'already-owned' | 'missing-hotel' | 'insufficient-funds' | 'rented';
    toast: string;
  } {
    if (this.hasVillaKey) {
      return {
        status: 'already-owned',
        toast:
          '🏡 Die Cliffside Villa gehört bereits dir — Haustür, Infinity-Pool & Stinger GT sind offen!',
      };
    }
    if (!this.hasHotelRoomKey) {
      return {
        status: 'missing-hotel',
        toast: `🔒 Maklerbüro Roca: Keine Vermietung ohne festen Wohnsitz — miete zuerst Suite 301 im Hotel Hedera (${formatMoney(HOTEL_ROOM_PRICE)})!`,
      };
    }
    if (this.money < VILLA_RENT_PRICE) {
      return {
        status: 'insufficient-funds',
        toast: `Nicht genug Bargeld! Die Cliffside Villa kostet ${formatMoney(VILLA_RENT_PRICE)} (Dir fehlen ${formatMoney(VILLA_RENT_PRICE - this.money)}).`,
      };
    }
    this.money -= VILLA_RENT_PRICE;
    this.hasVillaKey = true;
    return {
      status: 'rented',
      toast: `🔑 Cliffside Villa gemietet (-${formatMoney(VILLA_RENT_PRICE)})! Haustür, Infinity-Pooldeck & Stinger GT '86 freigeschaltet`,
    };
  }

  public completeJob(reward: number, label: string): string {
    this.money += reward;
    return `🍔 ${label} abgeschlossen! +${formatMoney(reward)} Lohn erhalten.`;
  }

  public sellExportedVehicle(vehicleName: string, payout: number): string {
    this.money += payout;
    return `🚢 ${vehicleName} verschifft! +${formatMoney(payout)} Bargeld erhalten.`;
  }

  public applyBazookaReward(reward: number | undefined): boolean {
    if (!reward || reward <= 0) return false;
    this.money += reward;
    return true;
  }

  public grantTimeJumpBonus(targetEra: TimeEra): string {
    this.money += TIME_JUMP_REWARD;
    if (targetEra === 'cretaceous') {
      return `⚡ ZEITSPRUNG IN DIE KREIDEZEIT (66 Mio. v. Chr.)! +${formatMoney(TIME_JUMP_REWARD)} · Fluxkompensator lädt (60s)`;
    }
    return `⚡ RÜCKSPRUNG INS JAHR 1986 — Willkommen zurück in Palm City! +${formatMoney(TIME_JUMP_REWARD)}`;
  }

  public payBail(
    bailPrice: number,
    remainingSec: number
  ): { ok: boolean; toast: string; sound: 'cash' | 'empty' } {
    if (this.money >= bailPrice) {
      this.money -= bailPrice;
      return {
        ok: true,
        toast: `🔓 Kaution bezahlt (-${formatMoney(bailPrice)}) — Zellentür geöffnet!`,
        sound: 'cash',
      };
    }
    const left = Math.max(1, Math.ceil(remainingSec));
    return {
      ok: false,
      toast: `Nicht genug Geld für Kaution (${formatMoney(bailPrice)}) — noch ${left}s Haftzeit.`,
      sound: 'empty',
    };
  }

  public stealEvidenceCash(): string {
    this.money += EVIDENCE_CASH_REWARD;
    return `🚨 ALARM IN DER ASSERVATENKAMMER! Beschlagnahmtes Schwarzgeld gestohlen (+${formatMoney(EVIDENCE_CASH_REWARD)})!`;
  }

  public stealEvidenceAmmo(): string {
    let refilled = false;
    for (const wId of this.ownedWeapons) {
      const def = getWeaponById(wId);
      if (!def.isMelee) {
        this.ammo[wId] = (this.ammo[wId] ?? 0) + EVIDENCE_AMMO_BONUS;
        refilled = true;
      }
    }
    if (!refilled) {
      this.ammo.pistol = (this.ammo.pistol ?? 0) + EVIDENCE_AMMO_BONUS;
    }
    return `🚨 ALARM! Konfiszierte Munition (+${EVIDENCE_AMMO_BONUS} Schuss) aus der Asservatenkammer entwendet!`;
  }

  public applyArrestPenalty(
    stars: number,
    hasPoliceStation: boolean
  ): { fine: number; jailDurationSec: number; banner: PoliceBannerState } {
    const fine = Math.min(this.money, Math.min(500, stars * 100));
    this.money -= fine;
    this.health = 100;
    const jailDurationSec = 10 + stars * 4;

    if (hasPoliceStation) {
      return {
        fine,
        jailDurationSec,
        banner: {
          title: 'VERHAFTET',
          subtitle:
            fine > 0
              ? `PCPD-Knast (${jailDurationSec}s Haft) · Geldstrafe: -${formatMoney(fine)}`
              : `PCPD-Knast (${jailDurationSec}s Haft) · Kaution an der Zellentür [F]`,
          variant: 'arrested',
        },
      };
    }

    return {
      fine,
      jailDurationSec,
      banner: {
        title: 'VERHAFTET',
        subtitle:
          fine > 0
            ? `PCPD-Revier · Geldstrafe: -${formatMoney(fine)}`
            : 'PCPD-Revier · Verwarnung ausgesprochen',
        variant: 'arrested',
      },
    };
  }

  public applyDamageAndCheckDefeat(damage: number): {
    defeated: boolean;
    banner: PoliceBannerState | null;
  } {
    this.health = Math.max(0, this.health - damage);
    if (this.health > 0) {
      return { defeated: false, banner: null };
    }

    const fee = Math.min(this.money, EMERGENCY_HOSPITAL_FEE);
    this.money -= fee;
    this.health = 100;

    return {
      defeated: true,
      banner: {
        title: 'AUSSER GEFECHT',
        subtitle:
          fee > 0
            ? `Notversorgung am Ocean Drive · -${formatMoney(fee)}`
            : 'Notversorgung am Ocean Drive',
        variant: 'wasted',
      },
    };
  }

  public addFishingCatch(catchId: string): void {
    const key = toFishInventoryKey(catchId);
    this.inventory[key] = (this.inventory[key] ?? 0) + 1;
  }

  public getFishingBasketSummary(): FishingBasketSummary {
    return summarizeFishingBasket(this.inventory);
  }

  public sellAllFishingCatches(venue: FishingSellVenue): FishingSellResult {
    let soldCount = 0;
    let baseTotal = 0;
    let totalEarned = 0;

    for (const key of Object.keys(this.inventory)) {
      if (!key.startsWith(FISH_INVENTORY_PREFIX)) continue;
      const count = this.inventory[key] ?? 0;
      if (count <= 0) continue;
      const def = getFishingCatchById(key.slice(FISH_INVENTORY_PREFIX.length));
      if (!def) continue;
      soldCount += count;
      baseTotal += def.basePrice * count;
      totalEarned += getPriceForVenue(def, venue) * count;
      delete this.inventory[key];
    }

    if (soldCount === 0) {
      return {
        soldCount: 0,
        totalEarned: 0,
        bonusEarned: 0,
        message:
          venue === 'bazooka'
            ? '🍔 Bazooka Imbiss: „Dein Fangkorb ist leer — bring frischen Fisch vom Palm Pier (+20 % Bonus)!“'
            : '⚓ Hafen-Fischankauf: „Noch kein Fang im Korb — wir zahlen +25 % für Raritäten & schräge Funde vom Palm Pier!“',
      };
    }

    const bonusEarned = Math.max(0, totalEarned - baseTotal);
    this.money += totalEarned;
    const bonusNote = bonusEarned > 0 ? ` (inkl. +${formatMoney(bonusEarned)} Spezial-Bonus)` : '';
    const venueTitle = venue === 'bazooka' ? '🍔 Bazooka Imbiss' : '⚓ Hafen-Fischankauf';

    return {
      soldCount,
      totalEarned,
      bonusEarned,
      message: `${venueTitle}: ${soldCount} ${soldCount === 1 ? 'Fang' : 'Fänge'} verkauft für +${formatMoney(totalEarned)}${bonusNote}!`,
    };
  }
}
