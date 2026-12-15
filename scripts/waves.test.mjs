import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { STAGE_DEFS } } = await runnerImport('./src/data/stages.ts');
const { module: { WaveDirector, chooseFormation } } = await runnerImport('./src/systems/WaveDirector.ts');
const patterns = ['advance', 'pincer', 'pack', 'crossfire', 'ambush'];
const opening = STAGE_DEFS.stage1.waves[0];

test('the tutorial starts from the front, later waves vary without repeating', () => {
  assert.equal(chooseFormation('stage1', opening), 'advance');
  const seen = new Set();
  for (const stage of Object.values(STAGE_DEFS)) {
    for (const wave of stage.waves.filter(w => !w.isBoss && w !== opening)) {
      for (const previous of patterns) {
        for (const roll of [0, 0.35, 0.7, 0.999]) {
          const next = chooseFormation(stage.id, wave, previous, roll);
          assert.notEqual(next, previous);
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
