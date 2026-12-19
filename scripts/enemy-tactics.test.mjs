import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { planApproach, inStrikeRange } } = await runnerImport('./src/systems/EnemyTactics.ts');
const hero = { x: 480, groundY: 402 };
const soldier = {
  x: 546, groundY: 402, type: 'skeleton', order: 0, cooldown: 0, waitingMs: 0, elapsedMs: 0,
  target: hero,
};
const backup = { ...soldier, x: 620, order: 1 };
const plan = (me, peers, player = hero) => planApproach(me, peers, player, 20, 940, 64);

test('second soldier crosses through an outer lane only if there is room behind the hero', () => {
  const peel = plan(backup, [soldier]);
  assert.ok(peel.flank && peel.x > hero.x);
  assert.ok(Math.abs(peel.groundY - hero.groundY) > 32);
  const flank = plan({ ...backup, groundY: peel.groundY }, [soldier]);
  assert.ok(flank.x < hero.x);
  const screen = plan(backup, [soldier, { ...soldier, order: 2, x: 416 }]);
  assert.ok(!screen.flank && screen.x > soldier.x);
  const corner = { x: 45, groundY: 488 };
  const cover = plan(backup, [{ ...soldier, target: corner }], corner);
  assert.ok(!cover.flank && cover.x > corner.x && cover.groundY < corner.groundY);
});

test('a reserve rotates through a busy line and coincident spawns part in opposite directions', () => {
  const reserve = { ...backup, waitingMs: 5500 };
  assert.ok(plan(reserve, [soldier]).x < soldier.x);
  assert.ok(plan(backup, [{ ...soldier, cooldown: 650 }]).x < soldier.x);
  const twin = { ...soldier, order: 1 };
  const a = plan(soldier, [twin]);
  const b = plan(twin, [soldier]);
  assert.ok(a.pushX < 0 && b.pushX > 0);
  assert.equal(a.pushX, -b.pushX);
  assert.equal(a.pushY, -b.pushY);
});

test('only one melee and one support can commit, with staggered opening tells', () => {
  const blade = { ...soldier, pressure: 'melee', elapsedMs: 349 };
  const caster = { ...backup, type: 'cultist', pressure: 'ranged', elapsedMs: 450 };
  const both = (peers) => {
    const { melee, ranged } = plan({ ...soldier, order: 2 }, peers);
    return [melee, ranged];
  };
  assert.deepEqual(both([blade]), [false, false]);
  blade.elapsedMs++;
  assert.deepEqual(both([blade]), [false, true]);
  assert.deepEqual(both([caster]), [true, false]);
  assert.deepEqual(both([blade, caster]), [false, false]);
  assert.deepEqual(both([]), [true, true]);
});

test('co-op pressure is per target unless allies share the same lane and position', () => {
  const enemy = { ...soldier, pressure: 'melee', target: { x: 502, groundY: 410 } };
  assert.equal(plan(backup, [enemy]).melee, false);
  enemy.target.groundY = 450;
  assert.equal(plan(backup, [enemy]).melee, true);
  enemy.target = { x: 700, groundY: 402 };
  assert.equal(plan(backup, [enemy]).melee, true);
});

test('lunge checks the actual lane and the committed side, including mirrored strikes', () => {
  for (const facing of [-1, 1]) {
    const startX = 300;
    const attacker = { x: startX + facing * 42, groundY: 402, facing };
    const hit = (offset, dy = 0, z = 0) => inStrikeRange(
      'hellhound', 'melee', false, 140, attacker, startX,
      { x: attacker.x + facing * offset, groundY: 402 + dy, z }
    );
    assert.equal(hit(74, 34, 49), true);
    assert.equal(hit(-34), true);
    assert.equal(hit(75), false);
    assert.equal(hit(60, 35), false);
    assert.equal(hit(60, 0, 50), false);
    assert.equal(hit(-55), false);
  }
});

test('spores fill the marked ellipse on both sides, while bite and statue charges only land in front', () => {
  const attacker = { x: 400, groundY: 400, facing: 1 };
  const hit = (type, variant, dx, dy, z = 0) => inStrikeRange(
    type, variant, false, 64, attacker, 400, { x: 400 + dx, groundY: 400 + dy, z }
  );
  assert.ok(hit('spore_mite', 'spores', -96, 0));
  assert.ok(hit('spore_mite', 'spores', 0, 48));
  assert.equal(hit('spore_mite', 'spores', 90, 42), false);
  assert.equal(hit('spore_mite', 'spores', 0, 0, 60), false);
  assert.equal(hit('intellect_devourer', 'curse', 20, 0), false);
  for (const [type, variant] of [['ghoul', 'bite'], ['weeping_statue', 'melee']]) {
    assert.ok(hit(type, variant, 50, 24));
    assert.equal(hit(type, variant, -30, 0), false);
    assert.equal(hit(type, variant, 0, 32), false);
  }
});

test('follow-up reach, sonic circles, projectiles and heavy attacks have distinct coverage', () => {
  const attacker = { x: 400, groundY: 402, facing: 1 };
  const hit = (type, variant, x, second = false) => inStrikeRange(
    type, variant, second, 64, attacker, 400, { x, groundY: 402, z: 0 }
  );
  assert.equal(hit('skeleton', 'combo2', 492), false);
  assert.equal(hit('skeleton', 'combo2', 492, true), true);
  assert.equal(hit('magma_spider', 'melee', 481), false);
  assert.equal(hit('magma_spider', 'melee', 481, true), true);
  assert.equal(hit('blood_bat', 'sonic', 320), true);
  assert.equal(hit('blood_bat', 'melee', 340), false);
  assert.equal(hit('hellhound', 'ranged', 425), false);
  assert.equal(hit('crimson_knight', 'heavy_slam', 502), true);
});
