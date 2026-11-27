import {
  BAZOOKA_RECIPES,
  BAZOOKA_SHIFT_CONFIG,
  INGREDIENTS,
  type BazookaShiftConfig,
  type BurgerIngredientId,
  type BurgerRecipe,
} from './BazookaRecipes';

export type BazookaJobState = 'Idle' | 'JobAccepted' | 'ShiftActive' | 'Cooldown';

export interface BazookaOrderHudSnapshot {
  readonly active: boolean;
  readonly orderIndex: number;
  readonly totalOrders: number;
  readonly recipeName: string;
  readonly targetLayers: readonly BurgerIngredientId[];
  readonly currentLayers: readonly BurgerIngredientId[];
}

export interface BazookaActionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly sound: 'ui' | 'sizzle' | 'place' | 'bell' | 'cash' | 'empty';
  readonly reward?: number;
  readonly shiftCompleted?: boolean;
}

/**
 * Pure business-logic state machine for the Bazooka Imbiss cooking shift job.
 * Decoupled from Three.js meshes and DOM so order validation & payouts stay testable.
 */
export class BazookaCookingService {
  public readonly config: BazookaShiftConfig;

  private state: BazookaJobState = 'Idle';
  private cooldownTimer = 0;
  private doorOpen = false;
  private orderQueue: BurgerRecipe[] = [];
  private orderIndex = 0;
  private currentLayers: BurgerIngredientId[] = [];
  private totalEarnedInShift = 0;

  constructor(config: Partial<BazookaShiftConfig> = {}) {
    this.config = { ...BAZOOKA_SHIFT_CONFIG, ...config };
  }

  public getState(): BazookaJobState {
    return this.state;
  }

  public isDoorOpen(): boolean {
    return this.doorOpen;
  }

  public isJobActive(): boolean {
    return this.state === 'JobAccepted' || this.state === 'ShiftActive';
  }

  public getCooldownRemaining(): number {
    return this.state === 'Cooldown' ? Math.max(0, this.cooldownTimer) : 0;
  }

  public getCurrentOrder(): BurgerRecipe | null {
    if (this.state !== 'ShiftActive') return null;
    return this.orderQueue[this.orderIndex] ?? null;
  }

  public getCurrentLayers(): readonly BurgerIngredientId[] {
    return this.currentLayers;
  }

  public getHudSnapshot(): BazookaOrderHudSnapshot | null {
    const order = this.getCurrentOrder();
    if (!order) return null;
    return {
      active: true,
      orderIndex: this.orderIndex + 1,
      totalOrders: this.orderQueue.length,
      recipeName: order.name,
      targetLayers: order.layers,
      currentLayers: this.currentLayers,
    };
  }

  public update(dt: number): void {
    if (this.state === 'Cooldown') {
      this.cooldownTimer -= dt;
      if (this.cooldownTimer <= 0) {
        this.cooldownTimer = 0;
        this.state = 'Idle';
      }
    }
  }

  public reset(): void {
    this.state = 'Idle';
    this.cooldownTimer = 0;
    this.doorOpen = false;
    this.orderQueue = [];
    this.orderIndex = 0;
    this.currentLayers = [];
    this.totalEarnedInShift = 0;
  }

  /** Called when the player interacts with the Job Bulletin Board at x 100, z 64. */
  public acceptJobFromBoard(): BazookaActionResult {
    if (this.state === 'JobAccepted' || this.state === 'ShiftActive') {
      return {
        ok: false,
        message: '📋 Dein Bazooka-Job ist bereits aktiv! Geh durch die Nordtür in die Küche.',
        sound: 'ui',
      };
    }
    if (this.state === 'Cooldown') {
      const secs = Math.max(1, Math.ceil(this.cooldownTimer));
      return {
        ok: false,
        message: `⏳ Nächste Bazooka-Schicht erst wieder in ${secs}s verfügbar.`,
        sound: 'empty',
      };
    }

    this.state = 'JobAccepted';
    this.doorOpen = false;
    this.currentLayers = [];
    this.totalEarnedInShift = 0;
    return {
      ok: true,
      message:
        '📋 Job angenommen: Küchenhilfe im Bazooka Imbiss! Geh zur Personaltür an der Nordwand (Sunset Blvd).',
      sound: 'ui',
    };
  }

  /** Cancels an active Bazooka job/shift early (keeps door state & already earned burger pay). */
  public cancelJob(): BazookaActionResult {
    if (!this.isJobActive()) {
      return {
        ok: false,
        message: '📋 Du hast aktuell keinen aktiven Bazooka-Job.',
        sound: 'empty',
      };
    }

    const earned = this.totalEarnedInShift;
    this.state = 'Idle';
    this.orderQueue = [];
    this.orderIndex = 0;
    this.currentLayers = [];
    this.totalEarnedInShift = 0;

    return {
      ok: true,
      message:
        earned > 0
          ? `🛑 Bazooka-Job vorzeitig beendet — deine bereits verdienten $${earned} behältst du!`
          : '🛑 Bazooka-Job vorzeitig gekündigt — du kannst jederzeit neu starten.',
      sound: 'ui',
    };
  }

  /** Toggles or unlocks the North staff door. Always openable from inside to prevent soft-locks. */
  public interactStaffDoor(isPlayerInside = false): BazookaActionResult {
    if (!this.isJobActive() && !this.doorOpen && !isPlayerInside) {
      return {
        ok: false,
        message:
          '🔒 Nur für Personal! Nimm zuerst den Bazooka-Job am Anzeigenbrett (x 100, z 64) an.',
        sound: 'empty',
      };
    }

    if (this.state === 'JobAccepted') {
      this.doorOpen = true;
      this.startShiftOrders();
      const first = this.orderQueue[0];
      return {
        ok: true,
        message: `🚪 Willkommen in der Bazooka-Küche! Auftrag 1/${this.orderQueue.length}: ${first.name}.`,
        sound: 'bell',
      };
    }

    this.doorOpen = !this.doorOpen;
    return {
      ok: true,
      message: this.doorOpen ? '🚪 Personaltür geöffnet.' : '🚪 Personaltür geschlossen.',
      sound: 'ui',
    };
  }

  /** Adds a smart bun (bottom bun if stack is empty, top bun otherwise). */
  public addSmartBun(): BazookaActionResult {
    const id: BurgerIngredientId = this.currentLayers.length === 0 ? 'bun_bottom' : 'bun_top';
    return this.addIngredient(id);
  }

  public addIngredient(id: BurgerIngredientId): BazookaActionResult {
    if (this.state !== 'ShiftActive') {
      return {
        ok: false,
        message: '📋 Keine aktive Bestellung — nimm zuerst die Schicht am Anzeigenbrett an.',
        sound: 'empty',
      };
    }

    if (this.currentLayers.length >= this.config.maxBurgerLayers) {
      return {
        ok: false,
        message: '🍔 Der Burger ist voll! Serviere ihn am Fenster oder wirf ihn in den Müll.',
        sound: 'empty',
      };
    }

    this.currentLayers.push(id);
    const def = INGREDIENTS[id];
    return {
      ok: true,
      message: `+ ${def.label} aufgelegt (${this.currentLayers.length} Schichten)`,
      sound: id === 'patty' ? 'sizzle' : 'place',
    };
  }

  public discardBurger(): BazookaActionResult {
    if (this.currentLayers.length === 0) {
      return {
        ok: false,
        message: '🗑️ Das Schneidebrett ist bereits leer.',
        sound: 'empty',
      };
    }
    this.currentLayers = [];
    return {
      ok: true,
      message: '🗑️ Burger entsorgt — du kannst neu stapeln.',
      sound: 'ui',
    };
  }

  public serveCurrentBurger(): BazookaActionResult {
    const order = this.getCurrentOrder();
    if (!order) {
      return {
        ok: false,
        message: '📋 Gerade liegt keine offene Burger-Bestellung vor.',
        sound: 'empty',
      };
    }

    if (this.currentLayers.length === 0) {
      return {
        ok: false,
        message: '🍔 Auf dem Tablett liegt noch kein Burger! Belege ihn zuerst an den Stationen.',
        sound: 'empty',
      };
    }

    const exactMatch = this.isExactMatch(order.layers, this.currentLayers);
    if (!exactMatch) {
      const sameLength = order.layers.length === this.currentLayers.length;
      const hint = sameLength
        ? 'Zutaten-Reihenfolge stimmt nicht mit dem Bon überein!'
        : `Es werden ${order.layers.length} Schichten erwartet (aktuell ${this.currentLayers.length}).`;
      return {
        ok: false,
        message: `❌ Falsche Zusammenstellung für „${order.name}“ — ${hint} (Mülleimer [F] zum Neustart)`,
        sound: 'empty',
      };
    }

    const reward = order.basePay;
    this.totalEarnedInShift += reward;
    this.currentLayers = [];
    this.orderIndex++;

    if (this.orderIndex >= this.orderQueue.length) {
      const bonus = this.config.shiftCompletionBonus;
      const totalPayout = reward + bonus;
      const shiftSum = this.totalEarnedInShift + bonus;
      this.state = 'Cooldown';
      this.cooldownTimer = this.config.cooldownSec;
      this.orderQueue = [];
      this.orderIndex = 0;
      return {
        ok: true,
        reward: totalPayout,
        shiftCompleted: true,
        message: `🏆 Schicht geschafft! „${order.name}“ serviert (+$${reward}) + $${bonus} Schichtbonus (Gesamt: $${shiftSum})!`,
        sound: 'cash',
      };
    }

    const nextOrder = this.orderQueue[this.orderIndex];
    return {
      ok: true,
      reward,
      message: `🔔 Perfekt! „${order.name}“ serviert (+$${reward}) — Nächster Auftrag (${this.orderIndex + 1}/${this.orderQueue.length}): ${nextOrder.name}`,
      sound: 'bell',
    };
  }

  private startShiftOrders(): void {
    this.state = 'ShiftActive';
    this.orderIndex = 0;
    this.currentLayers = [];
    this.totalEarnedInShift = 0;

    // Pick shuffled distinct recipes for the shift
    const pool = [...BAZOOKA_RECIPES];
    const selected: BurgerRecipe[] = [];
    const count = Math.min(this.config.ordersPerShift, pool.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      selected.push(pool[idx]);
      pool.splice(idx, 1);
    }
    this.orderQueue = selected;
  }

  private isExactMatch(
    expected: readonly BurgerIngredientId[],
    actual: readonly BurgerIngredientId[]
  ): boolean {
    if (expected.length !== actual.length) return false;
    for (let i = 0; i < expected.length; i++) {
      if (expected[i] !== actual[i]) return false;
    }
    return true;
  }
}
