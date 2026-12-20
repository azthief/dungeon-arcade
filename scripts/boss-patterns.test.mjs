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
const { module: { BossMalakor } } = await runnerImport('./src/entities/BossMalakor.ts', config);
const { module: { BossCarmilla } } = await runnerImport('./src/entities/BossCarmilla.ts', config);
const { module: { BossAshvael } } = await runnerImport('./src/entities/BossAshvael.ts', config);
const { module: { chooseBossMove, ASHVAEL_COUNTER } } = await runnerImport('./src/systems/BossTactics.ts', config);
const { module: { BossVesper } } = await runnerImport('./src/entities/BossVesper.ts', config);
const { module: { SecretMidBoss } } = await runnerImport('./src/entities/SecretMidBoss.ts', config);
globalThis.window = {};

const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };
const hero = (x, groundY = 400, facing = 1) => ({ alive: true, x, groundY, facing, z: 0 });
function advance(boss, target, seconds, minions = 0) {
  for (let i = 0; i < seconds * 60; i++) boss.updateBoss(1 / 60, target, 30, 930, minions);
}

test('Ossian checks each facing across both sides and the full depth of the room', t => {
  t.mock.method(Math, 'random', () => 0.54);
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
  advance(boss, party[2], 1.5, summons.length);
  assert.deepEqual(struck, party.slice(0, 2));
});

test('the lich raises fresh corpses between spells but never overfills a live group', t => {
  t.mock.method(Math, 'random', () => 0.55);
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

test('both gargoyles block spells and cap physical hits until their own stone breaks', t => {
  t.mock.method(Math, 'random', () => 0.3);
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

test('the mimic catches one hero on its tongue and shares only actual damage until release', t => {
  t.mock.method(Math, 'random', () => 0);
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

test('weighted tactics exclude unavailable moves and avoid rigid two-move cycles', t => {
  let roll = 0;
  t.mock.method(Math, 'random', () => roll);
  assert.equal(chooseBossMove({ close: 0, far: 1 }, 'far'), 'far');
  assert.equal(chooseBossMove({ fire: 4, dive: 2, gust: 2 }, 'fire'), 'dive');
  assert.equal(chooseBossMove({ dive: 1, cross: 1 }, 'dive'), 'dive');
  roll = 0.4;
  assert.equal(chooseBossMove({ dive: 1, cross: 1 }, 'dive'), 'cross');
  assert.equal(chooseBossMove({ dive: 1, cross: 1 }), 'dive');
  assert.equal(chooseBossMove({ dive: 1, cross: 5 }), 'cross');
});

test('distance and lane change available attacks even with the same roll', t => {
  t.mock.method(Math, 'random', () => 0.26);
  const first = target => {
    const mimic = new SecretMidBoss(scene, 'stage2a', 400, 400, {});
    advance(mimic, target, 1.4);
    return mimic.getCurrentPatternName();
  };
  assert.equal(first(hero(240)), 'tongue_windup');
  assert.equal(first(hero(40)), 'coin_spit');
  assert.equal(first(hero(240, 485)), 'coin_spit');
});

test('Minotaur sweeps the entire charge, hitting each hero once even across a long frame', t => {
  t.mock.method(Math, 'random', () => 0);
  const targets = [hero(580), hero(400), hero(260), hero(125)];
  const party = [...targets, hero(390, 451), { ...hero(390), z: 60 }];
  const struck = [];
  const boss = new SecretMidBoss(scene, 'stage1', 710, 400, {
    getAliveHeroes: () => party,
    onBossTargetHit: (target, dmg) => struck.push([target, dmg]),
  });
  advance(boss, targets[3], 2);
  assert.equal(boss.getCurrentPatternName(), 'bull_charge');
  assert.deepEqual(struck, [[targets[0], 18]]);
  boss.updateBoss(0.7, targets[3], 30, 930);
  assert.deepEqual(struck, targets.slice(0, 3).map(player => [player, 18]));
  advance(boss, targets[3], 0.6);
  assert.deepEqual(struck, targets.map(player => [player, 18]));
});

test('humanoid bosses face their guard towards the target and drop it when flanked', t => {
  t.mock.method(Math, 'random', () => 0);
  const player = hero(300);
  for (const Boss of [BossMalakor, BossCarmilla, BossLich, BossAshvael]) {
    const boss = new Boss(scene, 385, 400, {});
    advance(boss, player, 1.3);
    assert.equal(boss.guarding, true, Boss.name);
    assert.equal(boss.tryGuard(1, false), 'guard');
    assert.equal(boss.tryGuard(-1, true), undefined);
    boss.takeDamage(10, -1, 0, 0);
    assert.equal(boss.guarding, false);
    assert.equal(boss.hp, boss.maxHp - 10);
  }
});

test('Ashvael counters only an early frontal melee hit, locked to the original lane', t => {
  t.mock.method(Math, 'random', () => 0);
  const player = hero(300);
  const ally = hero(275);
  const party = [player, ally, hero(460), hero(220), { ...hero(300), z: 60 }];
  const struck = [];
  const boss = new BossAshvael(scene, 385, 400, {
    getAliveHeroes: () => party,
    onBossTargetHit: (target, dmg) => struck.push([target, dmg]),
  });
  advance(boss, player, 1.26);
  assert.equal(boss.tryGuard(1, false), 'guard');
  assert.equal(boss.tryGuard(1, true), 'perfect');
  assert.equal(boss.countering, true);
  assert.equal(boss.tryGuard(1, true), undefined);
  // Even a 220 ms finisher recovery followed by a slow walk can clear the lane.
  advance(boss, player, 0.22);
  player.groundY += 172 * 0.68 * (ASHVAEL_COUNTER.windupMs / 1000 - 0.24);
  assert.deepEqual(struck, []);
  advance(boss, player, 0.4);
  assert.equal(boss.countering, false);
  assert.deepEqual(struck, [[ally, 15]]);
  advance(boss, player, 1);
  assert.equal(boss.guarding, false);
  assert.equal(struck.length, 1);
});

test('a late melee hit only gets blocked and transformed monsters cannot guard', t => {
  t.mock.method(Math, 'random', () => 0);
  const player = hero(300);
  const boss = new BossAshvael(scene, 385, 400, { onCameraShake() {} });
  advance(boss, player, 1.45);
  assert.equal(boss.tryGuard(1, true), 'guard');
  assert.equal(boss.countering, false);
  boss.completeTrueFinalTransform();
  advance(boss, player, 0.1);
  assert.equal(boss.guarding, false);
  const spider = new BossCarmilla(scene, 385, 400, {});
  spider.phase = 2;
  advance(spider, player, 1.3);
  assert.equal(spider.guarding, false);
});

test('an ally can stun Ashvael during the warning and interrupt the counter', t => {
  t.mock.method(Math, 'random', () => 0);
  const player = hero(300);
  const boss = new BossAshvael(scene, 385, 400, {
    onBossTargetHit: () => assert.fail('interrupted counter hit'),
  });
  advance(boss, player, 1.26);
  assert.equal(boss.tryGuard(1, true), 'perfect');
  assert.equal(boss.applyStun(400), true);
  advance(boss, player, 0.85);
  assert.equal(boss.countering, false);
  assert.equal(boss.guarding, false);
});

test('Vesper warns the whole party before displacing heroes on both sides at the downstroke', t => {
  t.mock.method(Math, 'random', () => 0.76);
  for (const [phase, distance] of [[1, 180], [2, 216]]) {
    const left = hero(300, 318);
    const right = hero(660, 488);
    const guard = { ...hero(670, 460, -1), guarding: true };
    const evade = { ...hero(240), evadeInvulnTimer: 1 };
    const party = [left, right, guard, evade];
    const boss = new BossVesper(scene, 480, 400, {
      getAliveHeroes: () => party,
      onCameraShake() {},
    });
    boss.phase = phase;
    boss.chooseNextPattern(left, 30, 930);
    assert.equal(boss.getArtPose().state, 'wing_windup');
    assert.deepEqual(boss.getArtPose().mark, { shape: 'lane', x: 120, y: 403, width: 720, progress: 0 });
    advance(boss, left, 0.65);
    assert.deepEqual(party.map(p => p.x), [300, 660, 670, 240]);
    advance(boss, left, 0.1);
    assert.equal(boss.getArtPose().state, 'wing_flap');
    evade.evadeInvulnTimer = 0;
    advance(boss, left, 0.4);
    assert.deepEqual(party.map(p => Math.round(p.x)), [300 - distance, 660 + distance, 670 + distance / 4, 240]);
    assert.equal(boss.getArtPose().state, 'landed_recover');
    assert.equal(boss.getArtPose().mark, undefined);
  }
});

test('Vesper samples range at release, respects arena edges, and skips captured heroes', () => {
  const party = [hero(300), hero(840), hero(120), { ...hero(175), captureKind: 'ghoul' }];
  const boss = new BossVesper(scene, 480, 400, {
    getAliveHeroes: () => party,
    onCameraShake() {},
  });
  boss.chooseNextPattern(party[0], 30, 930, 'flap');
  party[0].x = 119;
  advance(boss, party[0], 1.15);
  assert.deepEqual(party.map(p => p.x), [119, 930, 30, 175]);
});

test('Vesper matches the breath warning to the enlarged jaw and selects another move next', t => {
  t.mock.method(Math, 'random', () => 0);
  for (const dir of [-1, 1]) {
    const away = hero(480 + dir * 260);
    const boss = new BossVesper(scene, 480, 400, { onCameraShake() {} });
    boss.chooseNextPattern(away, 30, 930);
    const tell = boss.getArtPose();
    assert.equal(tell.state, 'breath_windup');
    assert.equal(tell.ray, undefined);
    assert.equal(tell.mark.width, 558);
    assert.deepEqual(boss.getHitTargets(), [{ x: 480, groundY: 400, rx: 95, ry: 55 }]);
    advance(boss, away, 0.83);
    const { ray } = boss.getArtPose();
    assert.equal(ray.x, boss.x + dir * 90);
    assert.equal(ray.y, boss.groundY - boss.z - 80);
    assert.equal(ray.tx, dir < 0 ? tell.mark.x : tell.mark.x + tell.mark.width);
    boss.chooseNextPattern(away, 30, 930);
    assert.notEqual(boss.getArtPose().state, 'breath_windup');
    assert.equal(boss.getArtPose().ray, undefined);
  }
});
