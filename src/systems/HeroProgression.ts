import type { ClassId, StageId, WeaponId } from '../types/game';

export const MAX_HERO_LEVEL = 8;
export const LEVEL_XP_THRESHOLDS = [0, 350, 850, 1550, 2450, 3600, 5000, 6800] as const;

export const XP_REWARDS = {
  regularKill: 15,
  midBossKill: 120,
  waveRank: { S: 150, A: 90, B: 45, C: 15 } as Record<string, number>,
} as const;

export const CURSE_BREAK_SWINGS = 30;
export const CURSE_RECOIL_INTERVAL = 4;
export const CURSE_RECOIL_DAMAGE = 2;
export const LEGEND_LIFESTEAL_HP = 2;

export interface HeroLevelState {
  level: number;
  xp: number;
}

export interface HeroGrowth {
  classId: ClassId;
  slot: number;
  startXp: number;
  xp: number;
  from: number;
  to: number;
  midBossCount?: number;
}

// Each run visits one of the two branches in chapters 2 and 4.
const chapter = {
  stage1: 1, stage2a: 2, stage2b: 2, stage3: 3, stage4: 4, stage4b: 4, stage5: 5,
} as const;
export type CampaignStage = StageId | 'dragon_lair';

export function countMidBosses(cleared: readonly StageId[]) {
  return new Set(cleared.map(stage => chapter[stage])).size;
}

// Reserve room for the clear bonus. Coins, farmable summons and optional
// rooms can advance a level within a chapter but can't skip the next one.
const campaignXp = {
  1: { fieldLimit: 350, clear: 350 },
  2: { fieldLimit: 850, clear: 550 },
  3: { fieldLimit: 2150, clear: 850 },
  4: { fieldLimit: 3450, clear: 1250 },
  dragon_lair: { fieldLimit: 4750, clear: 500 },
  5: { fieldLimit: 5000, clear: 1500 },
};

function chapterXp(stage: CampaignStage) {
  return campaignXp[stage === 'dragon_lair' ? stage : chapter[stage]];
}

export function campaignFieldXp(stage: CampaignStage, xp: number, reward: number): number {
  const remaining = Math.max(0, chapterXp(stage).fieldLimit - xp);
  return xp + Math.min(remaining, Math.max(0, Math.round(reward / 5)));
}

// During a stage XP may cross several thresholds. The current level and
// combat bonuses stay fixed until the party clears the stage.
export function stageXpProgress(level: number, xp: number) {
  const progress = xpProgress(xp);
  const pending = Math.max(0, progress.level - level);
  return { pending, ratio: pending ? 1 : progress.ratio, maxLevel: level >= MAX_HERO_LEVEL };
}

export function settleStageXp(hero: HeroLevelState, stage: CampaignStage, cleared: readonly StageId[]) {
  const complete = stage === 'stage5' && countMidBosses(cleared) === 5;
  const after = hero.xp + chapterXp(stage).clear;
  const maxXp = LEVEL_XP_THRESHOLDS[MAX_HERO_LEVEL - 1];
  // Award the last rank to every party member, even if another hero took
  // most of the loot. A dragon clear or repeated vault never substitutes.
  const target = complete ? maxXp : Math.min(after, maxXp - 1);
  return grantHeroXp(hero, target - hero.xp);
}

export interface LevelBonuses {
  level: number;
  maxHpBonus: number;
  atkBonus: number;
  cooldownMult: number;
  attackSpeedMult: number;
  finishBonusMult: number;
}

export function levelForXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  let lv = 1;
  for (let i = 1; i < LEVEL_XP_THRESHOLDS.length; i++) {
    if (safeXp >= LEVEL_XP_THRESHOLDS[i]) lv = i + 1;
    else break;
  }
  return Math.min(MAX_HERO_LEVEL, lv);
}

export function xpProgress(xp: number): {
  level: number;
  currentIntoLevel: number;
  neededForNext: number;
  ratio: number;
  maxLevel: boolean;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = levelForXp(safeXp);
  if (level >= MAX_HERO_LEVEL) {
    return { level, currentIntoLevel: 0, neededForNext: 0, ratio: 1, maxLevel: true };
  }
  const floor = LEVEL_XP_THRESHOLDS[level - 1];
  const next = LEVEL_XP_THRESHOLDS[level];
  const currentIntoLevel = safeXp - floor;
  const neededForNext = Math.max(1, next - floor);
  return {
    level,
    currentIntoLevel,
    neededForNext,
    ratio: Math.min(1, currentIntoLevel / neededForNext),
    maxLevel: false,
  };
}

export function levelBonuses(level: number): LevelBonuses {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(level)));
  const steps = lv - 1;
  return {
    level: lv,
    maxHpBonus: steps * 8,
    atkBonus: steps * 2,
    cooldownMult: Number((1 - steps * 0.03).toFixed(2)),
    attackSpeedMult: lv >= 5 ? 0.92 : 1,
    finishBonusMult: lv >= 3 ? 1.15 : 1,
  };
}

export function levelMilestoneText(level: number): string | undefined {
  if (level === 3) return '숙련 달성! 절명타 피해 +15%';
  if (level === 5) return '달인 달성! 공격 속도 +8%';
  if (level === MAX_HERO_LEVEL) return '최고 경지 도달!';
  return undefined;
}

export function grantHeroXp(
  current: HeroLevelState,
  gainXp: number
): {
  state: HeroLevelState;
  gainedLevels: number;
  previousLevel: number;
  newLevel: number;
  maxHpDelta: number;
  milestone?: string;
} {
  const prevLv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(current.level || 1)));
  const safeGain = Math.max(0, Math.round(gainXp));
  const nextXp = Math.max(LEVEL_XP_THRESHOLDS[prevLv - 1], Math.floor(current.xp || 0)) + safeGain;
  const nextLv = Math.max(prevLv, levelForXp(nextXp));
  const gainedLevels = nextLv - prevLv;
  const maxHpDelta = levelBonuses(nextLv).maxHpBonus - levelBonuses(prevLv).maxHpBonus;

  let milestone: string | undefined;
  for (let lv = prevLv + 1; lv <= nextLv; lv++) {
    const note = levelMilestoneText(lv);
    if (note) milestone = note;
  }

  return {
    state: { level: nextLv, xp: nextXp },
    gainedLevels,
    previousLevel: prevLv,
    newLevel: nextLv,
    maxHpDelta,
    milestone,
  };
}

export function advanceCursedWeapon(
  swings: number,
  increment = 1
): {
  swings: number;
  remaining: number;
  recoil: boolean;
  liberated: boolean;
} {
  const prev = Math.max(0, Math.floor(swings));
  const next = Math.min(CURSE_BREAK_SWINGS, prev + Math.max(1, Math.floor(increment)));
  const liberated = prev < CURSE_BREAK_SWINGS && next >= CURSE_BREAK_SWINGS;
  const recoil =
    !liberated &&
    next > 0 &&
    Math.floor(next / CURSE_RECOIL_INTERVAL) > Math.floor(prev / CURSE_RECOIL_INTERVAL);
  return {
    swings: next,
    remaining: Math.max(0, CURSE_BREAK_SWINGS - next),
    recoil,
    liberated,
  };
}

/** Curse recoil is dramatic and risky, yet never fatally steals Death's Door. */
export function applyCurseRecoilDamage(currentHp: number): { nextHp: number; drained: number } {
  if (currentHp <= 1) return { nextHp: currentHp, drained: 0 };
  const nextHp = Math.max(1, currentHp - CURSE_RECOIL_DAMAGE);
  return { nextHp, drained: currentHp - nextHp };
}

export function shouldDropCursedWeapon(stageId: StageId, ownedWeapons: readonly WeaponId[]): boolean {
  if (stageId !== 'stage2a' && stageId !== 'stage2b' && stageId !== 'stage3') return false;
  return !ownedWeapons.includes('cursed_blade') && !ownedWeapons.includes('dawn_legend');
}
