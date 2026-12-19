import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-bosses',
    resolveId(id) {
      if (id === 'virtual:phaser') return '\0' + id;
    },
    load(id) {
      if (id === '\0virtual:phaser') {
        return 'export default { Math: { Clamp: (v, lo, hi) => Math.min(hi, Math.max(v, lo)) } }';
      }
    },
  }],
};
const { module: { BossOssian } } = await runnerImport('./src/entities/BossOssian.ts', config);
const { module: { BossLich } } = await runnerImport('./src/entities/BossLich.ts', config);
const { module: { SecretMidBoss } } = await runnerImport('./src/entities/SecretMidBoss.ts', config);
globalThis.window = {};

const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };
const hero = (x, groundY = 400, facing = 1) => ({ alive: true, x, groundY, facing, z: 0 });
function advance(boss, target, seconds, minions = 0) {
  for (let i = 0; i < seconds * 60; i++) boss.updateBoss(1 / 60, target, 30, 930, minions);
}

test('Ossian checks each facing across both sides and the full depth of the room', () => {
  const party = [hero(45, 318), hero(915, 488, -1), hero(285, 400, -1), hero(650, 400)];
  const struck = [];
  const summons = [];
  const boss = new BossOssian(scene, 480, 400, {
    getAliveHeroes: () => party,
    onPetrify: target => struck.push(target),
    onCameraShake() {},
    onSpawnProjectile() {},
    onSpawnTelegraphStrike() {},
    onSummonMinion: type => summons.push(type),
  });
  advance(boss, party[2], 2);
  assert.deepEqual(summons, ['weeping_statue', 'weeping_statue']);
  advance(boss, party[2], 8, summons.length);
  assert.deepEqual(struck, party.slice(0, 2));
});

test('the lich raises fresh corpses between spells but never overfills a live group', () => {
  const summons = [];
  const spells = new Set();
  const boss = new BossLich(scene, 650, 400, {
    onSummonMinion: type => summons.push(type),
    onSpawnProjectile: kind => spells.add(kind),
    onSpawnTelegraphStrike: (_x, _y, _damage, kind) => spells.add(kind),
  });
  const player = hero(100);
  advance(boss, player, 20);
  assert.deepEqual(summons, ['ghoul', 'skeleton', 'ghoul', 'skeleton']);
  assert.deepEqual(spells, new Set(['soul_orb', 'cursed_bolt']));
  advance(boss, player, 10, 3);
  assert.equal(summons.length, 4);
  advance(boss, player, 4, 2);
  assert.equal(summons.length, 5);
});

test('both gargoyles block spells and cap physical hits until their own stone breaks', () => {
  for (const azure of [false, true]) {
    const stone = new SecretMidBoss(scene, 'stage2b', 400, 400, {}, azure);
    assert.equal(stone.magicImmune, true);
    assert.equal(stone.isStoneGuarding(), true);
    stone.applyBurn(25);
    assert.equal(stone.isBurning(), false);
    stone.takeDamage(100, 1, 0, 0);
    assert.equal(stone.hp, stone.maxHp - 1);
    advance(stone, hero(50), azure ? 6.3 : 3);
    assert.equal(stone.magicImmune, false);
    assert.equal(stone.isStoneGuarding(), false);
    stone.takeDamage(100, 1, 0, 0);
    assert.equal(stone.hp, stone.maxHp - 101);
  }
});

test('the mimic catches one hero on its tongue and shares only actual damage until release', () => {
  const player = hero(235);
  const behind = hero(440, 400, -1);
  let source;
  const shared = [];
  player.tryCapture = boss => {
    source = boss;
    return true;
  };
  player.isCapturedBy = boss => source === boss;
  player.releaseCapture = () => { source = undefined; };
  player.takeSharedDamage = (_boss, amount) => shared.push(amount);
  const mimic = new SecretMidBoss(scene, 'stage2a', 400, 400, {
    getAliveHeroes: () => [behind, player],
    onPhase2Awaken() {},
  });
  advance(mimic, player, 2.5);
  assert.equal(source, mimic);
  mimic.takeDamage(40, 1, 250, 300);
  advance(mimic, player, 1);
  assert.equal(mimic.x, 400);
  assert.equal(mimic.getCurrentPatternName(), 'swallow');
  const remaining = mimic.hp;
  mimic.takeDamage(5000, 1, 250, 300);
  assert.deepEqual(shared, [10, Math.round(remaining / 4)]);
  assert.equal(source, undefined);
});
