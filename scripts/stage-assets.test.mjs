import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { STAGE_DEFS } } = await runnerImport('./src/data/stages.ts');
const { module: { junctions } } = await runnerImport('./src/systems/StageRoute.ts');
const { module: { stageEnemies, laterEnemies } } = await runnerImport('./src/assets/StageEnemies.ts');

test('stage entry needs only regular enemies and never waits for a boss', () => {
  for (const stage of Object.values(STAGE_DEFS)) {
    const ready = stageEnemies(stage);
    const later = laterEnemies(stage);
    assert.ok(!ready.has(stage.bossType) && later.has(stage.bossType));
    for (const wave of stage.waves) for (const spawn of wave.spawns) assert.ok(ready.has(spawn.type));
    for (const door of stage.secretDoors) for (const enemy of door.enemies) assert.ok(ready.has(enemy.type));
    for (const key of ready) assert.ok(!later.has(key));
    for (const path of Object.values(junctions[stage.id]).flat()) {
      const roster = path.rooms?.flatMap(room => room.enemies) ?? [];
      for (const enemy of [...roster, ...(path.challenge?.enemies ?? [])]) {
        assert.ok(ready.has(enemy) || later.has(enemy), stage.id + ': ' + enemy);
        if (['cultist', 'hellhound', 'magma_spider'].includes(enemy)) {
          assert.ok(ready.has(enemy), stage.id + ' missing projectile art for ' + enemy);
        }
      }
    }
  }
  const crypt = laterEnemies(STAGE_DEFS.stage1);
  assert.ok(crypt.has('ghoul') && crypt.has('blood_bat') && crypt.has('giant_skeleton'));
  assert.ok(laterEnemies(STAGE_DEFS.stage5).has('blood_bat'), 'summoned by route altars');
});
