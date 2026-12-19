import type { RegularEnemyType, StageId, WaveDefinition } from '../types/game';
import type { Formation } from './WaveDirector';

export const TRIAL_MS = 90000;
export const TRIAL_FORMATIONS: Formation[] = ['advance', 'pincer', 'crossfire'];

const vanguards: Record<StageId, [RegularEnemyType, RegularEnemyType]> = {
  stage1: ['ghoul', 'crimson_knight'],
  stage2a: ['wraith', 'shadow_thief'],
  stage2b: ['shadow_thief', 'crimson_knight'],
  stage3: ['hellhound', 'magma_spider'],
  stage4: ['blood_bat', 'mirror_knight'],
  stage4b: ['spore_mite', 'intellect_devourer'],
  stage5: ['wraith', 'mirror_knight'],
};

// Repeatable encounters make scores comparable on the same arena and class.
export function trialWaves(stage: StageId): WaveDefinition[] {
  const [hunter, guard] = vanguards[stage];
  const groups: RegularEnemyType[][] = [
    ['skeleton', 'skeleton', 'ghoul'],
    [hunter, 'skeleton', 'hellhound', hunter],
    ['cultist', guard, 'skeleton', hunter],
    [],
  ];
  const titles = ['I    전열 돌파', 'II    양면 습격', 'III    집중 포화'];
  return groups.map((group, i) => ({
    id: i + 1,
    triggerX: 0,
    lockMinX: 0,
    lockMaxX: 960,
    isBoss: !group.length,
    bannerText: titles[i],
    spawns: group.map((type, j) => ({
      type,
      offsetX: [490, 662, 820, 780][j],
      groundY: [410, 410, 382, 444][j],
      delayMs: 100,
    })),
  }));
}

export function trialScore(score: number, won: boolean, remainingMs: number) {
  const seconds = won ? Math.max(0, Math.floor(remainingMs / 1000)) : 0;
  const bonus = seconds * 100;
  return { seconds, bonus, total: score + bonus };
}

export function recordTrial(key: string, score: number) {
  try {
    const previous = Number(localStorage.getItem(key)) || 0;
    if (score > previous) localStorage.setItem(key, String(score));
    return { best: Math.max(score, previous), improved: score > previous };
  } catch {
    // Storage can be disabled in a browser. Replay and title still work.
    return undefined;
  }
}
