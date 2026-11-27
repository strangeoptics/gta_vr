export type BurgerIngredientId =
  | 'bun_bottom'
  | 'patty'
  | 'cheese'
  | 'lettuce'
  | 'spicy'
  | 'bun_top';

export interface IngredientDef {
  readonly id: BurgerIngredientId;
  readonly label: string;
  readonly shortLabel: string;
  readonly colorHex: number;
  readonly thickness: number;
  readonly radius: number;
}

export interface BurgerRecipe {
  readonly id: string;
  readonly name: string;
  readonly basePay: number;
  /** Ordered from bottom (index 0) to top (last index). */
  readonly layers: readonly BurgerIngredientId[];
}

export interface BazookaShiftConfig {
  readonly ordersPerShift: number;
  readonly shiftCompletionBonus: number;
  readonly cooldownSec: number;
  readonly maxBurgerLayers: number;
}

export const BAZOOKA_SHIFT_CONFIG: BazookaShiftConfig = {
  ordersPerShift: 3,
  shiftCompletionBonus: 50,
  cooldownSec: 45,
  maxBurgerLayers: 8,
};

export const INGREDIENTS: Readonly<Record<BurgerIngredientId, IngredientDef>> = {
  bun_bottom: {
    id: 'bun_bottom',
    label: 'Brötchen-Boden',
    shortLabel: 'Boden',
    colorHex: 0xd99b43,
    thickness: 0.042,
    radius: 0.145,
  },
  patty: {
    id: 'patty',
    label: 'Grill-Patty',
    shortLabel: 'Patty',
    colorHex: 0x4a2511,
    thickness: 0.036,
    radius: 0.138,
  },
  cheese: {
    id: 'cheese',
    label: 'Cheddar-Käse',
    shortLabel: 'Käse',
    colorHex: 0xfacc15,
    thickness: 0.014,
    radius: 0.148,
  },
  lettuce: {
    id: 'lettuce',
    label: 'Frischer Salat',
    shortLabel: 'Salat',
    colorHex: 0x22c55e,
    thickness: 0.02,
    radius: 0.152,
  },
  spicy: {
    id: 'spicy',
    label: 'Bazooka-Sauce & Jalapeños',
    shortLabel: 'Spicy-Sauce',
    colorHex: 0xdc2626,
    thickness: 0.018,
    radius: 0.132,
  },
  bun_top: {
    id: 'bun_top',
    label: 'Brötchen-Deckel',
    shortLabel: 'Deckel',
    colorHex: 0xe3a84f,
    thickness: 0.058,
    radius: 0.145,
  },
};

export const BAZOOKA_RECIPES: readonly BurgerRecipe[] = [
  {
    id: 'classic-bazooka',
    name: 'Classic Bazooka',
    basePay: 30,
    layers: ['bun_bottom', 'patty', 'cheese', 'lettuce', 'bun_top'],
  },
  {
    id: 'double-boom',
    name: 'Double Boom Burger',
    basePay: 40,
    layers: ['bun_bottom', 'patty', 'cheese', 'patty', 'cheese', 'bun_top'],
  },
  {
    id: 'spicy-napalm',
    name: 'Spicy Napalm Burger',
    basePay: 35,
    layers: ['bun_bottom', 'patty', 'spicy', 'lettuce', 'bun_top'],
  },
  {
    id: 'miami-melt',
    name: 'Miami Cheese Melt',
    basePay: 32,
    layers: ['bun_bottom', 'patty', 'cheese', 'spicy', 'bun_top'],
  },
  {
    id: 'ocean-deluxe',
    name: 'Ocean Drive Deluxe',
    basePay: 42,
    layers: ['bun_bottom', 'lettuce', 'patty', 'cheese', 'spicy', 'bun_top'],
  },
];
