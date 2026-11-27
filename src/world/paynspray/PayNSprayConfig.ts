export interface PaintSwatch {
  readonly id: string;
  readonly name: string;
  readonly primaryHex: number;
  readonly secondaryHex: number;
}

export interface PayNSprayConfig {
  /** Service fee deducted from player cash on successful respray. */
  readonly cost: number;
  /** Duration of the spray-paint & repair work while the roller door is closed (seconds). */
  readonly processingDurationSec: number;
  /** Duration of the rolling shutter open/close animation (seconds). */
  readonly doorAnimDurationSec: number;
  /** Cooldown before the workshop can be triggered again after leaving (seconds). */
  readonly cooldownDurationSec: number;
  /** Maximum vehicle speed (km/h) for automatic entry trigger inside the bay. */
  readonly maxEntrySpeedKmh: number;
  /** If true, denies service when PCPD units have direct line-of-sight during a chase. */
  readonly requireOutOfPoliceSight: boolean;
  /** Line-of-sight detection radius (meters) around the workshop entrance. */
  readonly policeSightRadius: number;
  /** Whether hijacked PCPD Cruisers can also be resprayed and repaired. */
  readonly allowPoliceVehicles: boolean;
  /** Minimum delay (seconds) between repeated rejection toasts. */
  readonly rejectionToastCooldownSec: number;
  /** Curated 1980s Miami Vice primary + secondary paint palette. */
  readonly paintPalette: readonly PaintSwatch[];
}

export const DEFAULT_PAY_N_SPRAY_PALETTE: readonly PaintSwatch[] = [
  { id: 'flamingo-pink', name: 'Flamingo-Pink', primaryHex: 0xff4c7c, secondaryHex: 0x2cf6ff },
  { id: 'ocean-turquoise', name: 'Ocean-Türkis', primaryHex: 0x1fd1c7, secondaryHex: 0xfef3c7 },
  { id: 'sunset-orange', name: 'Sunset-Orange', primaryHex: 0xff6b35, secondaryHex: 0x1e293b },
  { id: 'midnight-violet', name: 'Mitternachts-Violett', primaryHex: 0x7c3aed, secondaryHex: 0xf472b6 },
  { id: 'palm-emerald', name: 'Palmen-Smaragd', primaryHex: 0x10b981, secondaryHex: 0xfef08a },
  { id: 'vice-white', name: 'Vice-Weiß', primaryHex: 0xf4f1ea, secondaryHex: 0xff3e9d },
  { id: 'gold-coast', name: 'Goldküste', primaryHex: 0xfacc15, secondaryHex: 0x1e293b },
  { id: 'cherry-red', name: 'Kirschrot', primaryHex: 0xe11d48, secondaryHex: 0xf8fafc },
  { id: 'cobalt-blue', name: 'Kobaltblau', primaryHex: 0x2563eb, secondaryHex: 0x38bdf8 },
  { id: 'champagne-gold', name: 'Champagner-Gold', primaryHex: 0xd6b98c, secondaryHex: 0x2b2118 },
  { id: 'neon-lime', name: 'Neon-Limette', primaryHex: 0x84cc16, secondaryHex: 0x18181b },
  { id: 'obsidian-black', name: 'Obsidian-Schwarz', primaryHex: 0x1c1d26, secondaryHex: 0xff3e9d },
];

export const DEFAULT_PAY_N_SPRAY_CONFIG: PayNSprayConfig = {
  cost: 100,
  processingDurationSec: 2.6,
  doorAnimDurationSec: 0.72,
  cooldownDurationSec: 8.0,
  maxEntrySpeedKmh: 28,
  requireOutOfPoliceSight: true,
  policeSightRadius: 45,
  allowPoliceVehicles: true,
  rejectionToastCooldownSec: 2.8,
  paintPalette: DEFAULT_PAY_N_SPRAY_PALETTE,
};
