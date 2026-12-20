import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { cryptView, bonePath } } = await runnerImport('./src/systems/Catacombs.ts');
const { module: { STAGE_2A_DEF: stage } } = await runnerImport('./src/data/stages.ts');
const { module: { inStrikeRange } } = await runnerImport('./src/systems/EnemyTactics.ts');

const hero = { alive: true, x: 420, groundY: 408, z: 0, equippedWeaponId: 'iron_default' };

test('each local light stays on its hero at the edges and a shared flame lights the room for both', () => {
  const braziers = stage.gimmicks.filter(g => g.type === 'soul_brazier').map(g => ({ ...g, activated: false }));
  assert.equal(braziers.length, stage.waves.length);
  for (const [i, wave] of stage.waves.entries()) {
    const { lockMinX: left, lockMaxX: right } = wave;
    const view = x => cryptView(braziers, { ...hero, x: left + x }, left, right);
    for (const x of [28, 480, 935]) {
      assert.deepEqual(view(x), { x: left + x, y: 354, radius: 240, brazierX: braziers[i].x });
    }
    braziers[i].activated = true;
    assert.equal(view(28), undefined);
    assert.equal(view(935), undefined);
  }
  assert.equal(cryptView([], hero, 0, 960), undefined);
});

test('the light tracks jumps and depth, and only an equipped flame weapon increases its radius by half', () => {
  const braziers = [{ x: 424, activated: false }];
  const light = player => cryptView(braziers, player, 110, 1070);
  const carrying = { ...hero, ownedWeapons: ['iron_default', 'crimson_flame'] };
  const flame = { ...carrying, equippedWeaponId: 'crimson_flame', groundY: 358, z: 74 };
  assert.equal(light(flame).y, light(hero).y - 50 - 74);
  assert.equal(light(flame).radius, light(carrying).radius * 1.5);
  for (const id of ['iron_default', 'silver_storm', 'eclipse_relic']) {
    assert.equal(light({ ...flame, equippedWeaponId: id }).radius, 240);
  }
  braziers[0].activated = true;
  assert.equal(light(flame), undefined);
});

test('the rolling heap may enter from either side at arbitrary playable depths', () => {
  const choose = (...samples) => bonePath(() => samples.shift());
  assert.deepEqual(choose(0, 0), { dir: -1, y: 334 });
  assert.deepEqual(choose(0.99, 0.9999), { dir: 1, y: 472 });
  assert.deepEqual(choose(0.99, 0.5), { dir: 1, y: 403 });
});

test('catacomb giants sweep a wider lane and smash farther straight ahead', () => {
  assert.deepEqual(stage.waves.filter(w => w.spawns.some(s => s.type === 'giant_skeleton')).map(w => w.id), [3, 4]);
  for (const facing of [-1, 1]) {
    const attacker = { x: 450, groundY: 400, facing };
    const hit = (variant, dx, dy, z = 0) => inStrikeRange(
      'giant_skeleton', variant, false, 98, attacker, attacker.x,
      { x: attacker.x + dx * facing, groundY: attacker.groundY + dy, z }
    );
    assert.ok(hit('melee', 98, 42));
    assert.ok(!hit('heavy_slam', 98, 42));
    assert.ok(!hit('melee', 122, 5));
    assert.ok(hit('heavy_slam', 122, 5));
    for (const variant of ['melee', 'heavy_slam']) {
      assert.ok(!hit(variant, -48, 0));
      assert.ok(!hit(variant, 50, 0, 60));
    }
  }
});
