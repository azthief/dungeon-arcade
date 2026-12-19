import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { STAGE_DEFS } } = await runnerImport('./src/data/stages.ts');
const { module: { WaveDirector, chooseFormation } } = await runnerImport('./src/systems/WaveDirector.ts');
const { module: { stageEnemy, nextStageAttack } } = await runnerImport('./src/systems/StageEnemies.ts');
const patterns = ['advance', 'pincer', 'pack', 'crossfire', 'ambush', 'authored'];
const opening = STAGE_DEFS.stage1.waves[0];

test('the tutorial starts from the front, later waves vary without repeating', () => {
  assert.equal(chooseFormation('stage1', opening), 'advance');
  const seen = new Set();
  for (const stage of Object.values(STAGE_DEFS)) {
    for (const wave of stage.waves.filter(w => !w.isBoss && w !== opening)) {
      for (const previous of patterns) {
        for (const roll of [0, 0.35, 0.7, 0.999]) {
          const next = chooseFormation(stage.id, wave, previous, roll);
          if (wave.authoredFormation) assert.equal(next, 'authored');
          else {
            assert.notEqual(next, previous);
            assert.notEqual(next, 'authored');
          }
          seen.add(next);
        }
      }
    }
  }
  assert.deepEqual(seen, new Set(patterns));
});

test('every formation preserves its roster, warnings and arena bounds under slow and fast clears', () => {
  for (const stage of Object.values(STAGE_DEFS)) {
    for (const wave of stage.waves.filter(w => !w.isBoss)) {
      const initial = structuredClone(wave);
      for (const pattern of patterns) {
        if (pattern === 'authored' && !wave.authoredFormation) continue;
        for (const flip of [false, true]) {
          for (const thief of [false, true]) {
            for (const alive of [0, 6]) {
              const director = new WaveDirector(wave, pattern, flip, thief);
              const players = [{ x: wave.triggerX, groundY: 405 }, { x: wave.lockMaxX - 64, groundY: 412 }];
              const roster = wave.spawns.map(s => s.type);
              if (thief) roster.push('shadow_thief');
              const actual = [];
              for (let t = 0; t < 7500 && director.pending; t += 50) {
                const before = structuredClone(director.warnings);
                const spawns = director.tick(t ? 50 : 0, alive, players);
                for (const { type, x, groundY } of spawns) {
                  assert.ok(x >= wave.lockMinX + 24 && x <= wave.lockMaxX - 24);
                  assert.ok(groundY >= 318 && groundY <= 488);
                  if (t > 0) assert.ok(before.some(w => w.x === x && w.groundY === groundY && w.type === type));
                  actual.push(type);
                }
                assert.equal(director.pending + actual.length, roster.length);
              }
              assert.deepEqual(actual.sort(), roster.sort());
              assert.deepEqual(director.tick(500, 0, players), []);
            }
          }
        }
      }
      assert.deepEqual(wave, initial);
    }
  }
});

test('the second group advances on a fast clear, and zero simulation time freezes warnings', () => {
  const endTime = alive => {
    const director = new WaveDirector(opening, 'advance', false, false);
    for (let t = 0; t < 7500; t += 20) {
      director.tick(20, alive, []);
      if (director.warnings.length) {
        const before = structuredClone(director.warnings);
        director.tick(0, alive, []);
        assert.deepEqual(director.warnings, before);
      }
      if (!director.pending) return t;
    }
    assert.fail('reinforcements never arrived');
  };
  assert.ok(endTime(0) < endTime(6));
});

test('all seven areas have consecutive 960px fights, reachable doors and stocked boss arenas', () => {
  const original = { stage1: 3200, stage2a: 3450, stage2b: 3080, stage3: 3360, stage4: 2960, stage4b: 2960, stage5: 2680 };
  for (const [id, width] of Object.entries(original)) {
    const { worldWidth, waves, bossArenaMinX, bossArenaMaxX, props, secretDoors, torches } = STAGE_DEFS[id];
    assert.ok(worldWidth >= width * 1.3 && worldWidth <= width * 1.4, id);
    assert.equal(bossArenaMaxX, worldWidth);
    assert.equal(bossArenaMinX, worldWidth - 960);
    assert.equal(waves.at(-1).lockMinX, bossArenaMinX);
    assert.equal(waves.at(-1).lockMaxX, bossArenaMaxX);
    assert.ok(waves.length >= (id === 'stage5' ? 4 : 5));
    assert.equal(waves.filter(w => w.authoredFormation).length, 1);
    assert.ok(waves.at(-2).authoredFormation);
    for (const [i, wave] of waves.entries()) {
      const where = id + ' wave ' + wave.id;
      assert.equal(wave.id, i + 1, where);
      assert.equal(Boolean(wave.isBoss), i === waves.length - 1, where);
      assert.equal(wave.lockMaxX - wave.lockMinX, 960, where);
      assert.ok(wave.lockMinX >= 0 && wave.lockMaxX <= worldWidth, where);
      assert.ok(wave.triggerX >= wave.lockMinX + 330 && wave.triggerX <= wave.lockMinX + 405, where);
      if (i) {
        const walk = wave.triggerX - waves[i - 1].lockMaxX;
        assert.ok(walk >= 100 && walk <= 350, where + ' free walk ' + walk);
      }
      assert.ok(wave.isBoss ? wave.spawns.length === 0 : wave.spawns.length >= 4 && wave.spawns.length <= 6, where);
      assert.ok(props.filter(p => p.x >= wave.lockMinX + 32 && p.x <= wave.lockMaxX - 32).length >= 2, where);
    }
    assert.ok(props.some(p => p.x > bossArenaMinX && p.guaranteedDrop === 'meat'), id);
    assert.ok(secretDoors.length >= 1, id);
    for (const door of secretDoors) {
      // Walking forward after a clear should pass the whole entry window
      // (58px either side of the door) before the next camera lock.
      assert.ok(waves.some((w, i) => i && door.x - 58 > waves[i - 1].lockMaxX && door.x + 58 < w.triggerX), id);
    }
    const lamps = [0, ...torches.map(t => t.x), worldWidth];
    assert.ok(lamps.slice(1).every((x, i) => x > lamps[i] && x - lamps[i] <= 480), id);
  }
});

test('props, stage devices and traps leave room for movement and objective interactions', () => {
  for (const { id, waves, worldWidth, props, hazards, gimmicks, secretDoors } of Object.values(STAGE_DEFS)) {
    const points = [...props, ...hazards, ...gimmicks];
    for (const [i, a] of points.entries()) {
      assert.ok(a.x > 32 && a.x < worldWidth - 32 && a.groundY >= 318 && a.groundY <= 488, id);
      for (const b of points.slice(i + 1)) {
        assert.ok(Math.hypot((a.x - b.x) / 90, (a.groundY - b.groundY) / 58) >= 1,
          id + ' overlaps ' + a.type + '@' + a.x + ' with ' + b.type + '@' + b.x);
      }
      if (a.groundY <= 392) assert.ok(secretDoors.every(d => Math.abs(d.x - a.x) >= 95), id + ' doorway');
    }
    assert.equal(new Set(gimmicks.map(g => g.id)).size, gimmicks.length);
    for (const trap of hazards) {
      assert.ok(waves.every(w => Math.abs(w.triggerX - trap.x) >= 120), id + ' trap on wave entry');
      assert.ok(secretDoors.every(d => Math.abs(d.x - trap.x) >= 120), id + ' trap on secret door');
    }
    for (const altar of gimmicks.filter(g => g.type === 'blood_altar')) {
      const containing = waves.filter(w => altar.x >= w.lockMinX - 40 && altar.x <= w.lockMaxX + 40);
      assert.equal(containing.length, 1, id);
      assert.equal(containing[0].gimmickEvent, 'destroy_altars');
    }
    for (const w of waves.filter(w => w.gimmickEvent === 'destroy_altars')) {
      assert.equal(gimmicks.filter(g => g.type === 'blood_altar' && g.x > w.lockMinX + 80 && g.x < w.lockMaxX - 80).length, 2);
    }
  }
});

test('the last ambush in each stage uses its intended lanes, warning window and reserve order', () => {
  for (const { id, waves } of Object.values(STAGE_DEFS)) {
    const wave = waves.at(-2);
    for (const flip of [false, true]) {
      const director = new WaveDirector(wave, chooseFormation(id, wave), flip, false);
      assert.deepEqual(director.tick(0, 0, []), []);
      assert.ok(director.warnings.length > 0);
      const arrivals = [];
      for (let t = 0; director.pending && t < 7500; t += 20) {
        const batch = director.tick(20, 6, []);
        if (t < 560) assert.equal(batch.length, 0);
        arrivals.push(...batch.map(({ type, x, groundY }) => ({ type, x, groundY })));
      }
      assert.deepEqual(arrivals, wave.spawns.map(sp => ({
        type: sp.type,
        x: wave.triggerX + sp.offsetX,
        groundY: flip ? 800 - sp.groundY : sp.groundY,
      })), id);
    }
  }
});

test('each route teaches a different local attack cycle without changing other modes', () => {
  const colors = new Set();
  const rosters = new Set();
  const roles = new Set();
  for (const { id, waves } of Object.values(STAGE_DEFS)) {
    const all = waves.flatMap(w => w.spawns.map(sp => sp.type));
    const types = [...new Set(all)].sort();
    rosters.add(types.join(' '));
    const locals = types.filter(type => stageEnemy(id, type));
    assert.equal(locals.length, 1);
    const [type] = locals;
    const role = stageEnemy(id, type);
    roles.add(type);
    colors.add(role.color);
    assert.equal(stageEnemy(undefined, type), undefined);
    assert.ok(all.filter(t => t === type).length >= all.length / 3, id);
    assert.ok(waves.at(-2).spawns.some(sp => sp.type === type));
    assert.ok(new Set(role.cycle).size >= 2);
    assert.deepEqual(role.cycle.map((_, i) => nextStageAttack(role, i, 65)), role.cycle);
    assert.equal(nextStageAttack(role, role.cycle.length, 65), role.cycle[0]);
    if (type === 'blood_bat') assert.equal(nextStageAttack(role, 1, 128), 'melee');
  }
  assert.equal(roles.size, 7);
  assert.equal(colors.size, 7);
  assert.equal(rosters.size, 7);
});
