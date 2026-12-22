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

function advanceTo(boss, target, state) {
  for (let i = 0; i < 300 && boss.getArtPose().state !== state; i++) {
    boss.updateBoss(1 / 60, target, 30, 930);
  }
  assert.equal(boss.getArtPose().state, state);
}

test('Vesper rushes through the party once, turns at the edge and casts a full-bridge storm', t => {
  t.mock.method(Math, 'random', () => 0.76);
  for (const dir of [-1, 1]) {
    const target = hero(480 + dir * 170);
    const ally = hero(480 + dir * 456);
    const jumper = { ...hero(ally.x), z: 90 };
    const far = hero(480 - dir * 456);
    const party = [target, ally, jumper, hero(target.x, 318), far];
    const struck = [], bolts = [], contacts = [];
    const boss = new BossVesper(scene, 480, 400, {
      getAliveHeroes: () => party,
      onBossTargetHit(p, damage, knock, launch, source) {
        assert.equal(Math.sign(p.x - source), dir);
        assert.ok(damage > 0);
        struck.push(p);
      },
      onBossBeam(beam, hits, now, damage) {
        assert.equal(beam.kind, 'breath');
        assert.equal(beam.facing, -dir);
        if (damage > 0 && hits.contact(beam, far, now)) contacts.push(now);
      },
      onSpawnTelegraphStrike: (x, y, damage, style) => bolts.push({ x, y, damage, style }),
      onCameraShake() {},
    });
    boss.chooseNextPattern(target, 30, 930);
    assert.equal(boss.getArtPose().state, 'wing_windup');
    assert.equal(boss.getArtPose().mark, undefined);
    advanceTo(boss, target, 'wing_rush');
    assert.equal(boss.facing, dir);
    advanceTo(boss, target, 'wing_charge');
    assert.deepEqual(struck, [target, ally]);
    assert.ok(Math.abs(boss.x - (480 + dir * 450)) <= 100);
    const edge = boss.x;
    assert.equal(boss.facing, -dir);
    assert.equal(boss.getArtPose().mark, undefined);
    assert.equal(boss.getArtPose().ray, undefined);
    assert.equal(bolts.length, 0);
    assert.equal(contacts.length, 0);
    advanceTo(boss, target, 'wing_flap');
    const pose = boss.getArtPose();
    assert.equal(pose.mark, undefined);
    assert.equal(pose.ray.x, edge - dir * 90);
    assert.equal(pose.ray.tx, 480 - dir * 480);
    assert.equal(contacts.length, 1);
    assert.equal(bolts[0].style, 'gale_lightning');
    assert.ok((bolts[0].x - target.x) * dir < 0 && bolts[0].damage > 0);
    // Even if the new target is behind Vesper, the beam and wind stay locked.
    const behind = hero(edge + dir * 60);
    advance(boss, behind, 2.6);
    assert.equal(boss.x, edge);
    assert.equal(boss.facing, -dir);
    assert.ok(contacts.length > 1);
    assert.equal(bolts.length, 2);
    assert.ok(boss.getArtPose().ray && boss.getArtPose().gale);
    advanceTo(boss, behind, 'landed_recover');
    assert.equal(boss.getArtPose().gale, undefined);
    assert.equal(boss.getArtPose().ray, undefined);
    assert.equal(boss.performingGale, false);
  }
});

test('Vesper pushes every lane in one direction and responds to guard and dodge throughout the gale', () => {
  for (const phase of [1, 2]) {
    const target = hero(300, 318);
    const guard = { ...hero(300, 488, -1), guarding: true };
    const evade = { ...hero(480), evadeInvulnTimer: 1 };
    const captured = { ...hero(300), captureKind: 'ghoul' };
    const far = hero(860, 488);
    const bolts = [];
    const boss = new BossVesper(scene, 480, 400, {
      getAliveHeroes: () => [target, guard, evade, captured, far],
      onSpawnTelegraphStrike: (...args) => bolts.push(args),
      onCameraShake() {},
    });
    boss.phase = phase;
    boss.chooseNextPattern(target, 30, 930, 'flap');
    advanceTo(boss, target, 'wing_flap');
    assert.equal(target.x, 300);
    advance(boss, target, 0.5);
    assert.ok(target.x > 300 && guard.x > 300 && far.x > 860);
    assert.ok(Math.abs((target.x - 300) - 4 * (guard.x - 300)) < 0.001);
    assert.equal(evade.x, 480);
    evade.evadeInvulnTimer = 0;
    guard.facing = 1;
    const gap = target.x - guard.x;
    advance(boss, target, 0.5);
    assert.ok(Math.abs(target.x - guard.x - gap) < 0.001);
    assert.ok(evade.x > 480);
    advanceTo(boss, target, 'landed_recover');
    assert.equal(captured.x, 300);
    assert.equal(far.x, 930);
    assert.equal(bolts.length, phase === 1 ? 2 : 3);
  }
});

test('a stun or phase transition interrupts the gale without a lingering beam', () => {
  for (const interrupt of ['stun', 'phase', 'kill']) {
    const target = hero(70);
    const boss = new BossVesper(scene, 160, 400, {
      onSpawnTelegraphStrike() {}, onCameraShake() {}, onPhase2Awaken() {},
    });
    boss.chooseNextPattern(target, 30, 930, 'flap');
    assert.equal(boss.facing, 1, 'starts near the wall and charges across the bridge');
    advanceTo(boss, target, 'wing_flap');
    assert.ok(boss.getArtPose().ray);
    if (interrupt === 'stun') boss.applyStun(400);
    else boss.takeDamage(interrupt === 'phase' ? 400 : 1000, 1, 0, 0);
    assert.equal(boss.performingGale, false);
    assert.equal(boss.getArtPose().ray, undefined);
    assert.equal(boss.getArtPose().gale, undefined);
  }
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
    advanceTo(boss, away, 'breath_fire');
    const { ray } = boss.getArtPose();
    assert.equal(ray.x, boss.x + dir * 90);
    assert.equal(ray.y, boss.groundY - boss.z - 80);
    assert.equal(ray.tx, dir < 0 ? tell.mark.x : tell.mark.x + tell.mark.width);
    boss.chooseNextPattern(away, 30, 930);
    assert.notEqual(boss.getArtPose().state, 'breath_windup');
    assert.equal(boss.getArtPose().ray, undefined);
  }
});

test('both Vesper casts pivot at the neck and sweep twice in five seconds before recovery', () => {
  for (const move of ['breath', 'flap']) for (const phase of [1, 2]) for (const dir of [-1, 1]) {
    const heroInLane = hero(480 + 250 * dir);
    let beam;
    const boss = new BossVesper(scene, 480, 400, {
      onCameraShake() {}, onSpawnTelegraphStrike() {},
      onBossBeam: current => { beam = current; },
    });
    boss.phase = phase;
    boss.chooseNextPattern(heroInLane, 30, 930, move);
    const state = move === 'flap' ? 'wing_flap' : 'breath_fire';
    advanceTo(boss, heroInLane, state);
    const facing = boss.facing;
    const release = boss.getArtPose();
    assert.equal(release.ray.ty, 348);
    for (let tick = 1; tick <= 300; tick++) {
      beam = undefined;
      boss.updateBoss(1 / 60, heroInLane, 30, 930);
      const pose = boss.getArtPose();
      if (tick === 300) {
        assert.equal(pose.state, 'landed_recover');
        assert.equal(pose.ray, undefined);
        assert.equal(pose.neckAngle, undefined);
        assert.equal(beam, undefined);
        break;
      }
      assert.equal(pose.state, state);
      assert.equal(pose.mark, undefined);
      assert.equal(boss.facing, facing);
      const { ray, neckAngle } = pose;
      const cos = Math.cos(neckAngle), sin = Math.sin(neckAngle);
      assert.ok(Math.abs((ray.x - boss.x) * facing - (90 * cos - 15 * sin)) < 0.001);
      assert.ok(Math.abs(ray.y - (boss.groundY - boss.z - 95 + 90 * sin + 15 * cos)) < 0.001);
      assert.equal(beam.x, ray.x);
      assert.equal(beam.lane, ray.y + 52);
      assert.equal(beam.endLane, ray.ty + 52);
      assert.equal(beam.reach, Math.abs(ray.tx - ray.x));
      if (tick === 38 || tick === 188) assert.ok(neckAngle < -0.2 && ray.ty < 285);
      if (tick === 112 || tick === 262) assert.ok(neckAngle > 0.2 && ray.ty > 411);
    }
  }
});
