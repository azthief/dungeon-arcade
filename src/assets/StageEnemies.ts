import type { StageDefinition } from '../data/stages';
import { junctions } from '../systems/StageRoute';
import type { EnemyType } from '../types/game';

// Include enemies that arrive outside of authored waves (e.g. the shadow thief).
export function stageEnemies(stage: StageDefinition): Set<EnemyType> {
  const kinds = new Set<EnemyType>(['shadow_thief']);
  for (const wave of stage.waves) for (const spawn of wave.spawns) kinds.add(spawn.type);
  for (const door of stage.secretDoors) for (const enemy of door.enemies) kinds.add(enemy.type);
  if (stage.gimmicks.some(g => g.type === 'blood_altar')) {
    kinds.add('blood_bat');
    kinds.add('cultist');
  }
  return kinds;
}

// These creatures can only appear after a passage opens or a boss arrives.
// Never request another copy of an atlas needed in the opening encounter.
export function laterEnemies(stage: StageDefinition): Set<EnemyType> {
  const kinds = new Set<EnemyType>([stage.bossType]);
  for (const route of Object.values(junctions[stage.id]).flat()) {
    for (const room of route.rooms ?? []) for (const enemy of room.enemies) kinds.add(enemy);
    for (const enemy of route.challenge?.enemies ?? []) kinds.add(enemy);
    if (route.gimmickEvent === 'destroy_altars') {
      kinds.add('blood_bat');
      kinds.add('cultist');
    }
  }
  if (stage.bossType === 'lich') {
    kinds.add('skeleton');
    kinds.add('ghoul');
  }
  if (stage.bossType === 'ossian') {
    kinds.add('weeping_statue');
    kinds.add('spore_mite');
    kinds.add('intellect_devourer');
  }
  if (stage.bossType === 'carmilla') kinds.add('blood_bat');
  if (stage.bossType === 'ignis') kinds.add('flaming_sword');
  if (stage.bossType === 'ashvael') kinds.add('wraith');
  for (const enemy of stageEnemies(stage)) kinds.delete(enemy);
  return kinds;
}
