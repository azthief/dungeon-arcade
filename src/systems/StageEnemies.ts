import type { RegularEnemyType, StageId } from '../types/game';
import type { AttackVariant } from './EnemyTactics';

type Action = AttackVariant | 'guard' | 'wide_web' | 'narrow_web';

export interface StageEnemy {
  type: RegularEnemyType;
  color: number;
  cycle: readonly Action[];
}

// Campaign waves recruit one local specialist. Keep normal hit damage,
// windups and recovery windows so players can learn the sequence by sight.
const stageEnemies: Record<StageId, StageEnemy> = {
  stage1:  { type: 'skeleton',       color: 0xffdf86, cycle: ['melee', 'guard', 'combo2'] },
  stage2a: { type: 'ghoul',          color: 0x68ecff, cycle: ['melee', 'combo2'] },
  stage2b: { type: 'crimson_knight', color: 0xff5281, cycle: ['guard', 'heavy_slam', 'melee'] },
  stage3:  { type: 'magma_spider',   color: 0xffb13b, cycle: ['wide_web', 'narrow_web'] },
  stage4:  { type: 'blood_bat',      color: 0x87e7ff, cycle: ['melee', 'sonic'] },
  stage4b: { type: 'weeping_statue', color: 0xbd96ff, cycle: ['melee', 'heavy_slam'] },
  stage5:  { type: 'cultist',        color: 0xde8bff, cycle: ['ranged', 'curse', 'ranged'] },
};

export function stageEnemy(stage: StageId | undefined, type: RegularEnemyType): StageEnemy | undefined {
  if (!stage || stageEnemies[stage].type !== type) return undefined;
  return stageEnemies[stage];
}

export function nextStageAttack(role: StageEnemy, step: number, distance: number): Action {
  const move = role.cycle[step % role.cycle.length];
  // The bat can always dive, but a screech only threatens nearby players.
  return move === 'sonic' && distance > 84 ? 'melee' : move;
}
