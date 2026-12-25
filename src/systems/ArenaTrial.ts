import { STAGE_DEFS } from '../data/stages';
import type { RegularEnemyType, StageId, WaveDefinition } from '../types/game';
import type { Formation } from './WaveDirector';

export const TRIAL_MS = 90000;
export const TRIAL_FORMATIONS: Formation[] = ['advance', 'pincer', 'crossfire'];

const stages = Object.keys(STAGE_DEFS) as StageId[];
export interface ArenaTrial {
  background: StageId;
  guardian: StageId;
  waves: WaveDefinition[];
}

// The two sky routes share a painting and use variants of the same griffin.
function family(stage: StageId) {
  return stage === 'stage4b' ? 'stage4' : stage;
}

export function rollTrial(previous?: ArenaTrial, random = Math.random): ArenaTrial {
  function pick<T>(choices: T[]): T {
    return choices[Math.floor(random() * choices.length)];
  }
  const nextStage = (last?: StageId) => pick(stages.filter(id => !last || family(id) !== family(last)));
  const background = nextStage(previous?.background);
  const guardian = nextStage(previous?.guardian);

  // Draw without replacement, keeping the opening light and the last
  // formation ranged. Prefer new faces in each round on a rematch.
  const light: RegularEnemyType[] = ['skeleton', 'ghoul', 'blood_bat', 'hellhound', 'spore_mite', 'flaming_sword'];
  const guards: RegularEnemyType[] = ['wraith', 'crimson_knight', 'mirror_knight'];
  const ranged: RegularEnemyType[] = ['cultist', 'magma_spider', 'fire_serpent', 'intellect_devourer'];
  const draw = (pool: RegularEnemyType[], round: number) => {
    const last = previous?.waves[round].spawns;
    const fresh = pool.filter(kind => !last?.some(spawn => spawn.type === kind));
    const kind = pick(fresh.length ? fresh : pool);
    pool.splice(pool.indexOf(kind), 1);
    return kind;
  };

  const opening = [draw(light, 0), draw(guards, 0), draw(light, 0)];
  const pincer = [draw(light, 1), draw(guards, 1), draw(ranged, 1)];
  // At most one heavy specialist, and the thief can only enter as a reserve.
  guards.push('giant_skeleton', 'weeping_statue');
  const crossfire = [draw(ranged, 2), draw(guards, 2), draw(light, 2), draw(ranged, 2)];
  light.push('shadow_thief');
  pincer.push(draw(light, 1));
  const groups = [opening, pincer, crossfire, []];
  const titles = ['I    전열 돌파', 'II    양면 습격', 'III    집중 포화'];
  const waves = groups.map((group, i) => ({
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
  return { background, guardian, waves };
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
