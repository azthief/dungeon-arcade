import type { ClassId } from '../types/game';

export type RunDifficulty = 'normal' | 'nightmare' | 'loop2';

export const RUN_DIFFICULTIES: readonly RunDifficulty[] = ['normal', 'nightmare', 'loop2'];
export const MAX_ARCADE_CONTINUES = 5;
export const CONTINUE_COUNTDOWN_SEC = 10;
export const ARCADE_RECORDS_KEY = 'citadel.arcade.records.v1';

export interface DifficultyConfig {
  id: RunDifficulty;
  labelKo: string;
  badgeText: string;
  descKo: string;
  colorHex: string;
  enemyHpMult: number;
  bossHpMult: number;
  enemyDamageMult: number;
  scoreMult: number;
  goldMult: number;
}

const DIFFICULTY_MAP: Record<RunDifficulty, DifficultyConfig> = {
  normal: {
    id: 'normal',
    labelKo: '표준',
    badgeText: 'NORMAL',
    descKo: '원작 아케이드 기준 밸런스',
    colorHex: '#a8dcff',
    enemyHpMult: 1.0,
    bossHpMult: 1.0,
    enemyDamageMult: 1.0,
    scoreMult: 1.0,
    goldMult: 1.0,
  },
  nightmare: {
    id: 'nightmare',
    labelKo: '악몽',
    badgeText: 'NIGHTMARE',
    descKo: '적 HP +35% · 피해 +25% · 점수 1.5배',
    colorHex: '#ff7a8a',
    enemyHpMult: 1.35,
    bossHpMult: 1.3,
    enemyDamageMult: 1.25,
    scoreMult: 1.5,
    goldMult: 1.25,
  },
  loop2: {
    id: 'loop2',
    labelKo: '2회차 루프',
    badgeText: '2ND LOOP',
    descKo: '적 HP +65% · 피해 +40% · 점수 2배',
    colorHex: '#ffe072',
    enemyHpMult: 1.65,
    bossHpMult: 1.55,
    enemyDamageMult: 1.4,
    scoreMult: 2.0,
    goldMult: 1.4,
  },
};

export interface HeroArcadeRecord {
  bestScore: number;
  best1CC: boolean;
  nightmareClear: boolean;
  loop2Clear: boolean;
  dragonSlain: boolean;
}

export interface ArcadeRecords {
  loop2Unlocked: boolean;
  bestByHero: Partial<Record<ClassId, HeroArcadeRecord>>;
}

export function difficultyConfig(diff: RunDifficulty = 'normal'): DifficultyConfig {
  return DIFFICULTY_MAP[diff] ?? DIFFICULTY_MAP.normal;
}

export function scaleStat(base: number, mult: number, min = 1): number {
  return Math.max(min, Math.round(base * mult));
}

export function canArcadeContinue(continuesUsed: number): boolean {
  return continuesUsed < MAX_ARCADE_CONTINUES;
}

export function isOneCoinClear(victory: boolean, continuesUsed = 0): boolean {
  return victory && continuesUsed === 0;
}

/**
 * Classic Capcom arcade continue penalty: trims score by 15% and stamps the
 * rightmost digit with the continue count so 1CC high scores stay distinct.
 */
export function applyContinueScorePenalty(score: number, continuesUsed: number): number {
  const count = Math.max(1, Math.floor(continuesUsed));
  const trimmed = Math.floor(Math.max(0, score) * 0.85);
  return Math.floor(trimmed / 10) * 10 + (count % 10);
}

export function loadArcadeRecords(): ArcadeRecords {
  try {
    const raw = localStorage.getItem(ARCADE_RECORDS_KEY);
    if (!raw) return { loop2Unlocked: false, bestByHero: {} };
    const parsed = JSON.parse(raw) as Partial<ArcadeRecords>;
    return {
      loop2Unlocked: Boolean(parsed.loop2Unlocked),
      bestByHero: parsed.bestByHero && typeof parsed.bestByHero === 'object' ? parsed.bestByHero : {},
    };
  } catch {
    return { loop2Unlocked: false, bestByHero: {} };
  }
}

export function recordArcadeRunResult(input: {
  classId: ClassId;
  difficulty: RunDifficulty;
  score: number;
  victory: boolean;
  finalClear: boolean;
  continuesUsed: number;
  dragonSlain?: boolean;
}): ArcadeRecords {
  const records = loadArcadeRecords();
  const prev = records.bestByHero[input.classId] ?? {
    bestScore: 0,
    best1CC: false,
    nightmareClear: false,
    loop2Clear: false,
    dragonSlain: false,
  };
  const updated: HeroArcadeRecord = {
    bestScore: Math.max(prev.bestScore, Math.floor(input.score)),
    best1CC: prev.best1CC || (input.finalClear && input.continuesUsed === 0),
    nightmareClear: prev.nightmareClear || (input.finalClear && input.difficulty === 'nightmare'),
    loop2Clear: prev.loop2Clear || (input.finalClear && input.difficulty === 'loop2'),
    dragonSlain: prev.dragonSlain || Boolean(input.dragonSlain),
  };
  records.bestByHero[input.classId] = updated;
  if (input.finalClear) {
    records.loop2Unlocked = true;
  }
  try {
    localStorage.setItem(ARCADE_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore private/disabled storage gracefully.
  }
  return records;
}
