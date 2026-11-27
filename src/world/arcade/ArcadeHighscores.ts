import { readStorage, writeStorage } from '../../engine/storageUtils';
import type { ArcadeGameId } from './ArcadeLayout';

export interface ArcadeScoreEntry {
  readonly initials: string;
  readonly score: number;
}

export type ArcadeLeaderboardMap = Record<ArcadeGameId, ArcadeScoreEntry[]>;

export interface ArcadeScoreResult {
  readonly rank: number; // 1..5 if placed, 0 if outside top 5
  readonly isNewRecord: boolean;
  readonly prizeMoney: number;
  readonly recordBonus: number;
  readonly totalPayout: number;
  readonly topScore: number;
}

const STORAGE_KEY = 'palm_city_arcade_highscores_v1';
const MAX_ENTRIES = 5;

const DEFAULT_LEADERBOARDS: Readonly<Record<ArcadeGameId, readonly ArcadeScoreEntry[]>> = {
  'turbo-coast': [
    { initials: 'SON', score: 2600 },
    { initials: 'KIT', score: 2100 },
    { initials: 'DOC', score: 1650 },
    { initials: 'RIC', score: 1200 },
    { initials: 'MIK', score: 800 },
  ],
  'palm-breaker': [
    { initials: 'KIT', score: 2200 },
    { initials: 'SON', score: 1750 },
    { initials: 'MIK', score: 1300 },
    { initials: 'RIC', score: 950 },
    { initials: 'DOC', score: 600 },
  ],
  'galactic-invaders': [
    { initials: 'DOC', score: 2400 },
    { initials: 'RIC', score: 1850 },
    { initials: 'KIT', score: 1400 },
    { initials: 'SON', score: 1000 },
    { initials: 'MIK', score: 650 },
  ],
};

function cloneDefaults(): ArcadeLeaderboardMap {
  return {
    'turbo-coast': DEFAULT_LEADERBOARDS['turbo-coast'].map((e) => ({ ...e })),
    'palm-breaker': DEFAULT_LEADERBOARDS['palm-breaker'].map((e) => ({ ...e })),
    'galactic-invaders': DEFAULT_LEADERBOARDS['galactic-invaders'].map((e) => ({ ...e })),
  };
}

function sanitizeInitials(name: string): string {
  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned.padEnd(3, 'X').slice(0, 3) : 'YOU';
}

function sanitizeList(raw: unknown, fallback: readonly ArcadeScoreEntry[]): ArcadeScoreEntry[] {
  if (!Array.isArray(raw)) {
    return fallback.map((e) => ({ ...e }));
  }
  const valid: ArcadeScoreEntry[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as { initials?: unknown }).initials === 'string' &&
      typeof (item as { score?: unknown }).score === 'number' &&
      Number.isFinite((item as { score: number }).score) &&
      (item as { score: number }).score >= 0
    ) {
      valid.push({
        initials: sanitizeInitials((item as { initials: string }).initials),
        score: Math.floor((item as { score: number }).score),
      });
    }
  }
  if (valid.length === 0) {
    return fallback.map((e) => ({ ...e }));
  }
  valid.sort((a, b) => b.score - a.score);
  return valid.slice(0, MAX_ENTRIES);
}

/**
 * Manages persistent Top-5 highscores per arcade game in `localStorage`
 * and calculates cash payouts & new-record bonuses.
 */
export class ArcadeHighscoreStore {
  private boards: ArcadeLeaderboardMap;

  constructor() {
    this.boards = this.load();
  }

  private load(): ArcadeLeaderboardMap {
    const raw = readStorage(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    try {
      const parsed = JSON.parse(raw) as Partial<Record<ArcadeGameId, unknown>>;
      return {
        'turbo-coast': sanitizeList(parsed['turbo-coast'], DEFAULT_LEADERBOARDS['turbo-coast']),
        'palm-breaker': sanitizeList(parsed['palm-breaker'], DEFAULT_LEADERBOARDS['palm-breaker']),
        'galactic-invaders': sanitizeList(
          parsed['galactic-invaders'],
          DEFAULT_LEADERBOARDS['galactic-invaders']
        ),
      };
    } catch {
      return cloneDefaults();
    }
  }

  private save(): void {
    try {
      writeStorage(STORAGE_KEY, JSON.stringify(this.boards));
    } catch {
      // Ignore storage serialization errors
    }
  }

  public getEntries(gameId: ArcadeGameId): readonly ArcadeScoreEntry[] {
    return this.boards[gameId];
  }

  public getTopScore(gameId: ArcadeGameId): number {
    return this.boards[gameId][0]?.score ?? 0;
  }

  public recordScore(
    gameId: ArcadeGameId,
    rawScore: number,
    playerName: string,
    paidCoin: boolean
  ): ArcadeScoreResult {
    const score = Math.max(0, Math.floor(rawScore));
    const list = this.boards[gameId];
    const prevTop = list[0]?.score ?? 0;
    const isNewRecord = score > prevTop && score > 0;

    let rank = 0;
    if (score > 0) {
      const entry: ArcadeScoreEntry = {
        initials: sanitizeInitials(playerName),
        score,
      };
      const merged = [...list, entry].sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
      const idx = merged.indexOf(entry);
      rank = idx >= 0 ? idx + 1 : 0;
      if (rank > 0) {
        this.boards[gameId] = merged;
        this.save();
      }
    }

    // Calculate fair cash prize only on paid rounds ($5 coin), capped at $200 + $100 record bonus
    let prizeMoney = 0;
    let recordBonus = 0;
    if (paidCoin && score >= 150) {
      prizeMoney = Math.min(200, Math.floor(score / 25) * 5);
      if (prizeMoney < 10) prizeMoney = 10;
      if (isNewRecord) {
        recordBonus = 100;
      }
    }

    return {
      rank,
      isNewRecord,
      prizeMoney,
      recordBonus,
      totalPayout: prizeMoney + recordBonus,
      topScore: this.getTopScore(gameId),
    };
  }
}
