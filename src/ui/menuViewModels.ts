import { WEAPONS, type WeaponDef, type WeaponId } from '../player/PlayerLoadout';
import { formatMoney, SHOPS, type ShopId, type ShopItemDef } from '../player/ShopCatalog';

export interface EconomySnapshot {
  money: number;
  health: number;
  activeWeapon: WeaponId;
  ownedWeapons: readonly WeaponId[];
  ammo: Readonly<Record<WeaponId, number>>;
  inventory: Readonly<Record<string, number>>;
}

export interface ShopItemCardView {
  readonly item: ShopItemDef;
  readonly ownedCount: number;
  readonly displayName: string;
  readonly subtitle: string;
  readonly alreadyOwnedWeapon: boolean;
  readonly canAfford: boolean;
  readonly disabled: boolean;
  readonly badgeText: string;
}

export interface WeaponCardView {
  readonly weapon: WeaponDef;
  readonly isOwned: boolean;
  readonly isActive: boolean;
  readonly canAfford: boolean;
  readonly ammoCount: number;
  readonly canBuyAmmo: boolean;
  readonly canAffordAmmo: boolean;
  readonly mainActionDisabled: boolean;
  readonly domPillText: string;
  readonly domMainActionLabel: string;
  readonly vrBadgeText: string;
  readonly vrSublabel: string;
  readonly ammoPriceFormatted: string;
}

/**
 * Builds UI-agnostic card states for a given shop so Desktop DOM (`SafeSpaceUi`)
 * and WebXR 3D Canvas (`VrMenuPanel`) stay 100% in sync.
 */
export function buildShopItemViews(
  shopId: ShopId,
  snapshot: EconomySnapshot
): ShopItemCardView[] {
  const shop = SHOPS[shopId];
  return shop.items.map((item) => {
    const ownedCount = snapshot.inventory[item.id] ?? 0;
    const alreadyOwnedWeapon =
      item.grantWeapon !== undefined && snapshot.ownedWeapons.includes(item.grantWeapon);
    const alreadyOwnedUnique = Boolean(item.uniqueInventory && ownedCount > 0);
    const alreadyOwned = alreadyOwnedWeapon || alreadyOwnedUnique;
    const canAfford = snapshot.money >= item.price && !alreadyOwned;

    return {
      item,
      ownedCount,
      displayName: !item.uniqueInventory && ownedCount > 0 ? `${item.name} (×${ownedCount})` : item.name,
      subtitle: item.subtitle,
      alreadyOwnedWeapon,
      canAfford,
      disabled: !canAfford,
      badgeText: alreadyOwnedUnique
        ? 'AUSGELIEHEN'
        : alreadyOwnedWeapon
          ? 'IM BESITZ'
          : formatMoney(item.price),
    };
  });
}

/**
 * Builds UI-agnostic weapon & ammo card states for the Room 301 Weapons Cabinet
 * across Desktop DOM (`SafeSpaceUi`) and WebXR 3D Canvas (`VrMenuPanel`).
 */
export function buildWeaponCardViews(snapshot: EconomySnapshot): WeaponCardView[] {
  return WEAPONS.map((weapon) => {
    const isOwned = snapshot.ownedWeapons.includes(weapon.id);
    const isActive = weapon.id === snapshot.activeWeapon;
    const canAfford = snapshot.money >= weapon.price;
    const ammoCount = snapshot.ammo[weapon.id] ?? 0;
    const canBuyAmmo = isOwned && !weapon.isMelee && weapon.ammoPrice > 0;
    const canAffordAmmo = canBuyAmmo && snapshot.money >= weapon.ammoPrice;

    let domPillText: string;
    if (isActive) {
      domPillText = weapon.isMelee ? 'AUSGERÜSTET' : `AKTIV · ${ammoCount}`;
    } else if (isOwned) {
      domPillText = weapon.isMelee ? 'BESITZ' : `BESITZ · ${ammoCount}`;
    } else {
      domPillText = formatMoney(weapon.price);
    }

    let domMainActionLabel: string;
    if (isActive) {
      domMainActionLabel = '✓ Ausgerüstet';
    } else if (isOwned) {
      domMainActionLabel = 'Ausrüsten';
    } else {
      domMainActionLabel = canAfford
        ? `Kaufen (${formatMoney(weapon.price)})`
        : `Zu wenig Geld (${formatMoney(weapon.price)})`;
    }

    const vrBadgeText = isActive
      ? 'AUSGERÜSTET'
      : isOwned
        ? 'AUSRÜSTEN'
        : formatMoney(weapon.price);

    const vrSublabel =
      !weapon.isMelee && isOwned ? `Munition: ${ammoCount} Schuss` : weapon.description;

    return {
      weapon,
      isOwned,
      isActive,
      canAfford,
      ammoCount,
      canBuyAmmo,
      canAffordAmmo,
      mainActionDisabled: !isOwned && !canAfford,
      domPillText,
      domMainActionLabel,
      vrBadgeText,
      vrSublabel,
      ammoPriceFormatted: formatMoney(weapon.ammoPrice),
    };
  });
}
