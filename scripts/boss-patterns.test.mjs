import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import sharp from 'sharp';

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
const { module: { BossIgnis } } = await runnerImport('./src/entities/BossIgnis.ts', config);
const { module: { BossAshvael } } = await runnerImport('./src/entities/BossAshvael.ts', config);
const { module: { chooseBossMove, ASHVAEL_COUNTER } } = await runnerImport('./src/systems/BossTactics.ts', config);
const { module: { BossVesper } } = await runnerImport('./src/entities/BossVesper.ts', config);
const { module: { BossCrimsonDragon } } = await runnerImport('./src/entities/BossCrimsonDragon.ts', config);
const { module: { SecretMidBoss } } = await runnerImport('./src/entities/SecretMidBoss.ts', config);
const { module: { GargoyleAmbush, GARGOYLE } } = await runnerImport('./src/systems/GargoyleAmbush.ts', config);
globalThis.window = {};

const draw = new Proxy({ active: false, visible: false, anims: { timeScale: 1 } }, { get: (obj, key) => obj[key] ?? (() => draw) });
const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };
const hero = (x, groundY = 400, facing = 1) => ({ alive: true, x, groundY, facing, z: 0 });
function advance(boss, target, seconds, minions = 0) {
  for (let i = 0; i < seconds * 60; i++) boss.updateBoss(1 / 60, target, 30, 930, minions);
}

test('a phase-two cut-in holds the original form and rejects extra hits until it finishes exactly once', () => {
  for (const Type of [BossMalakor, BossLich, BossCarmilla, BossIgnis, BossVesper, BossOssian,
    BossAshvael, BossCrimsonDragon, SecretMidBoss]) {
    const events = [];
    let finish;
    const callbacks = {
      beforePhase2(target, resume) {
        events.push(['cut', target.phase]);
        finish = resume;
      },
      onPhase2Awaken(target) { events.push(['changed', target.phase]); },
      onCameraShake() {},
      onAwakenStatues() {},
    };
    const boss = Type === SecretMidBoss
      ? new Type(scene, 'stage2b', 680, 400, callbacks, true)
      : new Type(scene, 680, 400, callbacks);
    boss.state = 'recover';
    if (Type === BossIgnis) {
      boss.introTimerMs = 0;
      boss.leftHand.state = boss.rightHand.state = 'broken';
      boss.coreExposedMs = 2500;
    }
    boss.takeDamage(Math.ceil(boss.maxHp * 0.53), 1, 0, 0);
    const held = boss.hp;
    boss.takeDamage(boss.maxHp, 1, 0, 0);
    assert.deepEqual(events, [['cut', 1]], Type.name);
    assert.deepEqual([boss.hp, boss.phase, boss.isInvulnerable()], [held, 1, true], Type.name);
    if (Type === BossIgnis) assert.equal(boss.coreOpen, true);
    finish();
    finish();
    assert.deepEqual(events, [['cut', 1], ['changed', 2]], Type.name);
    assert.equal(boss.phase2Pending, false);
    if (Type === BossIgnis) assert.equal(boss.coreOpen, false);
  }
});

test('killing a boss outright skips its second phase', () => {
  const boss = new BossMalakor(scene, 680, 400, { beforePhase2: () => assert.fail('posthumous cut-in') });
  boss.state = 'recover';
  assert.equal(boss.takeDamage(boss.maxHp, 1, 0, 0), true);
  assert.equal(boss.phase2Pending, false);
});

test('Malakor spends the earned protection on the first matching attack, not on telegraphs', async () => {
  const { module: { MalakorBlessings } } = await runnerImport('./src/systems/CathedralSecrets.ts');
  const hits = [], effects = [], bolts = [];
  const boss = new BossMalakor(scene, 510, 400, {
    onBossMeleeHit: damage => hits.push(damage),
    onBossImpactVfx: effect => effects.push(effect.kind),
    onCameraShake() {},
    onSpawnTelegraphStrike: x => bolts.push(x),
  }, new MalakorBlessings(true, true));
  for (const count of [0, 1]) {
    boss.state = 'charge_dash';
    boss.stateTimer = 640;
    boss.hitTriggered = false;
    advance(boss, hero(455), 0.04);
    assert.equal(hits.length, count);
    assert.deepEqual(effects, ['ossuary_wall']);
  }
  for (const [phase, count] of [[1, 2], [2, 2], [2, 4]]) {
    boss.phase = phase;
    boss.state = 'lightning_cast';
    boss.stateTimer = 980;
    boss.hitTriggered = false;
    bolts.length = 0;
    advance(boss, hero(400), 0.6);
    assert.equal(bolts.length, count);
  }
});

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

test('the lich releases a single seal and a fan of skulls from the same point in both phases', t => {
  t.mock.method(Math, 'random', () => 0.4);
  for (const phase of [1, 2]) for (const facing of [-1, 1]) {
    const shots = [], bursts = [];
    const boss = new BossLich(scene, 480, 417, {
      onSpawnProjectile: (...args) => shots.push(args),
      onBossImpactVfx: ({ t, kind, x, y, z, facing }) => bursts.push({ t, kind, x, y, z, facing }),
    });
    boss.phase = phase;
    const target = hero(480 + facing * 200, 417);
    // A full group prevents the lich from starting with a summon.
    advance(boss, target, 1.9, 3);
    assert.equal(boss.getArtPose().state, 'soul_volley');
    assert.deepEqual([shots, bursts], [[], []]);
    advance(boss, target, 0.6, 3);
    const x = 480 + facing * 42;
    const lanes = phase === 1 ? [-58, 0, 58] : [-90, -45, 0, 45, 90];
    assert.deepEqual(shots, lanes.map(vy => [
      'soul_orb', x, 417, 44, facing * (phase === 1 ? 285 : 330), vy, phase === 1 ? 14 : 17, 2400, 'lich_skull',
    ]));
    assert.deepEqual(bursts, [{ t: 'boss_fx', kind: 'lich_volley', x, y: 417, z: 44, facing }]);
  }
});

test('Ossian charges and releases one skull barrage at the muzzle in either direction', () => {
  for (const phase of [1, 2]) for (const facing of [-1, 1]) {
    const shots = [], bursts = [];
    const boss = new BossOssian(scene, 480, 417, {
      onSpawnProjectile: (...args) => shots.push(args),
      onBossImpactVfx: ({ t, kind, x, y, z, facing }) => bursts.push({ t, kind, x, y, z, facing }),
    });
    boss.phase = phase;
    const target = hero(480 + facing * 200, 417);
    boss.chooseNextPattern(target, 30, 930, 0, 'barrage');
    advance(boss, target, 0.25);
    const pose = boss.getArtPose();
    assert.equal(pose.state, 'barrage_windup');
    assert.ok(pose.windup > 0 && pose.windup < 1);
    advance(boss, target, 0.25);
    assert.deepEqual([shots, bursts], [[], []]);
    advance(boss, target, 0.05);
    assert.equal(boss.getArtPose().state, 'barrage_fire');
    assert.equal(bursts.length, 1);
    advanceTo(boss, target, 'recover');
    const x = 480 + facing * 42;
    const lanes = phase === 1 ? [-58, 0, 58] : [-92, -46, 0, 46, 92];
    assert.deepEqual(shots, lanes.map(vy => [
      'soul_orb', x, 417, 46, facing * (phase === 1 ? 275 : 320), vy, phase === 1 ? 14 : 18, 2150, 'ossian_skull',
    ]));
    assert.deepEqual(bursts, [{ t: 'boss_fx', kind: 'ossian_barrage', x, y: 417, z: 46, facing }]);
  }
});

test('Ossian opens one rift at the teleport destination and launches a skull to each side', t => {
  t.mock.method(Math, 'random', () => 0.5);
  for (const phase of [1, 2]) for (const facing of [-1, 1]) {
    const shots = [], bursts = [];
    const boss = new BossOssian(scene, 480, 417, {
      onCameraShake() {},
      onSpawnProjectile: (...args) => shots.push(args),
      onBossImpactVfx: ({ t, kind, x, y, z }) => bursts.push({ t, kind, x, y, z }),
    });
    boss.phase = phase;
    const target = hero(480 + facing * 200);
    boss.chooseNextPattern(target, 30, 930, 0, 'warp');
    advanceTo(boss, target, 'teleport_arrive');
    assert.equal(boss.facing, facing);
    advance(boss, target, 0.15);
    const { windup } = boss.getArtPose();
    assert.ok(windup > 0 && windup < 1);
    assert.deepEqual([shots, bursts], [[], []]);
    advance(boss, target, 1 / 60);
    assert.equal(shots.length, 2);
    assert.equal(bursts.length, 1);
    advanceTo(boss, target, 'recover');
    const x = facing === 1 ? 195 : 765;
    assert.deepEqual(shots.sort((a, b) => a[4] - b[4]), [-1, 1].map(dir => [
      'soul_orb', x + dir * 24, 385, 44, dir * 240, 0, 14, 1500, 'ossian_skull',
    ]));
    assert.deepEqual(bursts, [{ t: 'boss_fx', kind: 'ossian_warp', x, y: 385, z: 44 }]);
  }
});

test('Ossian’s skull, trail and rift ship as transparent WebP textures', async () => {
  for (const name of ['ossian_skull', 'ossian_trail', 'ossian_rift']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

test('the lich skull, spectral trail and casting seal ship as transparent WebP textures', async () => {
  for (const name of ['lich_skull', 'lich_trail', 'lich_seal']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

function carmillaAttack(phase, facing, move) {
  const shots = [], venom = [], bursts = [];
  const boss = new BossCarmilla(scene, 480, 417, {
    onCameraShake() {},
    onBossMeleeHit() {},
    onSpawnProjectile: (...args) => shots.push(args),
    onCarmillaWeb: (source, target, damage) => {
      const web = { active: true, destroy() { this.active = false; } };
      venom.push({ source, target, damage, web });
      return web;
    },
    onBossImpactVfx: event => bursts.push(event),
  });
  boss.phase = phase;
  boss.facing = facing;
  const target = hero(480 + facing * 200, 417);
  boss.chooseNextPattern(target, move);
  return { boss, target, shots, venom, bursts };
}

test('Carmilla releases a single blood crescent on the original frame, with separate venom in phase two', () => {
  for (const phase of [1, 2]) for (const facing of [-1, 1]) {
    const { boss, target, shots, venom, bursts } = carmillaAttack(phase, facing, 'wave');
    advance(boss, target, 0.25);
    const pose = boss.getArtPose();
    assert.equal(pose.state, 'wave_windup');
    assert.ok(pose.windup > 0 && pose.windup < 1);
    // At 60 Hz the 540/420 ms windup ends on frame 33/26, followed by six frames of wave_fire.
    const release = phase === 1 ? 39 : 32;
    advance(boss, target, (release - 15 - 1) / 60);
    assert.equal(boss.getArtPose().state, 'wave_fire');
    assert.deepEqual([shots, venom, bursts], [[], [], []]);
    advance(boss, target, 1 / 60);
    assert.deepEqual([shots.length, venom.length, bursts.length], [1, phase === 1 ? 0 : 1, 1]);
    advanceTo(boss, target, 'recover');
    const x = 480 + facing * 40;
    assert.deepEqual(shots, [[
      'blood_wave', x, 417, 30, facing * (phase === 1 ? 555 : 860), 0, phase === 1 ? 18 : 22, 1900, 'carmilla_wave',
    ]]);
    assert.deepEqual(venom.map(v => [v.target, v.damage]), phase === 1 ? [] : [
      [{ x: target.x, y: target.groundY, snare: false }, 16],
    ]);
    assert.deepEqual(bursts.map(({ t, kind, x, y, z, facing }) => ({ t, kind, x, y, z, facing })), [
      { t: 'boss_fx', kind: 'carmilla_wave', x, y: 417, z: 30, facing },
    ]);
  }
});

test('Carmilla’s dive sends two faster crescents or one aimed venom net from the landing point', () => {
  for (const phase of [1, 2]) for (const facing of [-1, 1]) {
    const { boss, target, shots, venom, bursts } = carmillaAttack(phase, facing, 'dive');
    const landing = phase === 1 ? 60 : 52;
    advance(boss, target, (landing - 1) / 60, 2);
    assert.equal(boss.getArtPose().state, 'dive_drop');
    assert.deepEqual([shots, venom, bursts], [[], [], []]);
    advance(boss, target, 1 / 60, 2);
    assert.equal(boss.z, 0);
    const { x, groundY: y } = boss;
    assert.deepEqual([shots.length, venom.length, bursts.length], phase === 1 ? [2, 0, 1] : [0, 1, 1]);
    advanceTo(boss, target, 'recover');
    assert.deepEqual(bursts.map(({ t, kind, x, y }) => ({ t, kind, x, y })), [
      { t: 'boss_fx', kind: 'blood_dive', x, y },
    ]);
    assert.deepEqual(shots.sort((a, b) => b[4] - a[4]), phase === 2 ? [] : [1, -1].map(dir => [
      'blood_wave', x + dir * 38, y, 16, dir * 495, 0, 19, 1400, 'carmilla_wave',
    ]));
    assert.deepEqual(venom.map(v => [v.target, v.damage]), phase === 1 ? [] : [
      [{ x: target.x, y: target.groundY, snare: false }, 14],
    ]);
  }
});

function castSnare(facing = 1) {
  const { boss, target, shots, venom } = carmillaAttack(2, facing, 'snare');
  boss.hp = 200;
  const aim = { x: target.x, y: target.groundY, snare: true };
  assert.deepEqual(boss.getArtPose().webTarget, aim);
  target.x -= facing * 70;
  advanceTo(boss, target, 'snare_flight');
  assert.deepEqual([shots.length, venom.length, venom[0].target, venom[0].damage], [0, 1, aim, 0]);
  const victim = {
    ...hero(480 + facing * 300, 360), hits: [], completed: false,
    tryCapture(source, kind) { this.captor = source; return kind === 'carmilla'; },
    isCapturedBy(source) { return source === this.captor; },
    releaseCapture(source) { if (this.isCapturedBy(source)) this.captor = undefined; },
    takeCarmillaBite(source, damage) {
      assert.equal(source, this.captor);
      this.hits.push(damage);
      return this.hits.length === 1 ? 2 : damage;
    },
    finishCarmillaBite(source) { this.releaseCapture(source); this.completed = true; },
    syncVisuals() {},
  };
  return { boss, target, victim, web: venom[0].web };
}

test('only the spider form can choose the snare and it cannot immediately chain another one', t => {
  t.mock.method(Math, 'random', () => 0.999);
  const { boss, target } = carmillaAttack(1, 1, 'wave');
  boss.chooseNextPattern(target);
  assert.notEqual(boss.getArtPose().state, 'snare_windup');
  boss.phase = 2;
  boss.chooseNextPattern(target);
  assert.equal(boss.getArtPose().state, 'snare_windup');
  boss.chooseNextPattern(target, 'wave');
  boss.chooseNextPattern(target);
  assert.notEqual(boss.getArtPose().state, 'snare_windup');
});

test('Carmilla reels the intercepted hero to her fangs, drains actual HP six times and releases after three seconds', () => {
  for (const facing of [-1, 1]) {
    const { boss, target, victim, web } = castSnare(facing);
    assert.equal(boss.catchWeb({ active: true }, victim), false);
    assert.equal(boss.catchWeb(web, victim), true);
    web.destroy();
    assert.equal(boss.catchWeb(web, target), false);
    advance(boss, target, 0.25);
    assert.equal(boss.getArtPose().state, 'web_pull');
    assert.ok(Math.abs(victim.x - boss.x) < 300 && Math.abs(victim.x - boss.x) > 76);
    advance(boss, target, 0.25);
    assert.equal(boss.getArtPose().state, 'devour');
    assert.deepEqual(boss.getArtPose().prey, { x: boss.x + facing * 76, y: boss.groundY + 8 });
    for (let i = 0; i < 6; i++) {
      advance(boss, target, 29 / 60);
      assert.equal(victim.hits.length, i);
      assert.equal(victim.completed, false);
      advance(boss, target, 1 / 60);
      assert.equal(boss.hp, 202 + 4 * i);
    }
    assert.deepEqual(victim.hits, Array(6).fill(4));
    assert.equal(victim.completed, true);
    assert.equal(boss.getArtPose().state, 'recover');
    assert.equal(boss.getArtPose().prey, undefined);
  }
});

test('an ally can cut the tether between Carmilla and her victim, or break the cocoon during a bite', () => {
  for (const facing of [-1, 1]) for (const biting of [false, true]) {
    const { boss, target, victim, web } = castSnare(facing);
    assert.equal(boss.catchWeb(web, victim), true);
    web.destroy();
    if (biting) advance(boss, target, 1.1);
    const x = biting ? victim.x : (victim.x + boss.x) / 2;
    const y = biting ? victim.groundY : (victim.groundY + boss.groundY) / 2;
    const splash = (owner, gy = y) => boss.cutWebWithHolyWater(owner, x, gy, 40, 24);
    assert.equal(splash(victim), false);
    assert.equal(splash(undefined), false);
    assert.equal(splash(target, y + 100), false);
    assert.equal(splash(target), true);
    assert.equal(splash(target), false);
    assert.equal(victim.captor, undefined);
    assert.equal(boss.getArtPose().state, 'recover');
    assert.equal(boss.getArtPose().prey, undefined);
    advance(boss, target, 0.75);
    assert.equal(victim.completed, false);
    assert.equal(victim.hits.length, biting ? 1 : 0);
  }
});

test('a missed net, a rescued hero, or an interrupted caster cannot finish a bite', () => {
  for (const how of ['miss', 'cleanse', 'stun', 'kill']) {
    const { boss, target, victim, web } = castSnare();
    if (how !== 'miss') boss.catchWeb(web, victim);
    web.destroy();
    advance(boss, target, 0.8);
    if (how === 'stun') boss.applyStun(1500);
    if (how === 'cleanse') victim.releaseCapture(boss);
    if (how === 'kill') boss.takeDamage(999, 1, 0, 0);
    assert.equal(victim.captor, undefined, how);
    advance(boss, target, 0.1);
    assert.equal(victim.captor, undefined, how);
    assert.equal(victim.completed, false, how);
    assert.equal(boss.getArtPose().prey, undefined, how);
    assert.deepEqual(victim.hits, [], how);
  }
});

test('the secret gargoyle keeps its own unskinned blood cross', () => {
  const shots = [];
  const boss = new SecretMidBoss(scene, 'stage2b', 480, 417, {
    onSpawnProjectile: (...args) => shots.push(args),
  });
  boss.state = 'blood_cross';
  boss.stateTimer = 700;
  advance(boss, hero(120), 0.5);
  assert.deepEqual(shots, [-55, 55, 55, -55].map(vy => ['blood_wave', 438, 417, 34, -340, vy, 16, 1750]));
});

test('Carmilla’s crescent, trail and seal ship as transparent WebP textures', async () => {
  for (const name of ['carmilla_wave', 'carmilla_trail', 'carmilla_seal']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

function firstIgnisAttack(phase, lane) {
  const shots = [], bursts = [], hits = [], warnings = [], charges = [];
  let frame = 0;
  const boss = new BossIgnis(scene, 800, 408, {
    onCameraShake() {},
    onBossMeleeHit: (...hit) => hits.push([frame, ...hit]),
    onSpawnProjectile: (...shot) => shots.push([frame, ...shot]),
    onBossImpactVfx: event => bursts.push({ frame, ...event }),
  });
  boss.phase = phase;
  const target = hero(300, lane);
  for (frame = 1; frame <= 200; frame++) {
    boss.updateBoss(1 / 60, target, 30, 930);
    const { waveLanes, orbFan } = boss.getArtPose();
    if (waveLanes) warnings.push([frame, ...waveLanes]);
    if (orbFan !== undefined) charges.push([frame, orbFan]);
  }
  return { boss, shots, bursts, hits, warnings, charges };
}

test('Ignis launches one burst per core lane and only an overheated fist adds a third wave', t => {
  // Target each hand in turn. The faster phase-two slam now lands before the twin waves.
  t.mock.method(Math, 'random', () => 0.62);
  for (const phase of [1, 2]) for (const lane of [372, 444]) {
    const { boss, shots, bursts, hits, warnings, charges } = firstIgnisAttack(phase, lane);
    assert.deepEqual(charges, []);
    const hand = boss.getHitTargets().find(h => h.partId === (lane === 372 ? 'left_hand' : 'right_hand'));
    assert.ok(hand);
    const slamFrame = phase === 1 ? 187 : 160;
    assert.deepEqual(hits, [[slamFrame, phase === 1 ? 18 : 24, 220, 220]]);
    const slams = bursts.filter(ev => ev.kind === 'fist_slam');
    assert.deepEqual(slams.map(({ frame, t, x, y }) => [frame, t, x, y]), [[slamFrame, 'boss_fx', hand.x, hand.groundY]]);

    assert.deepEqual(warnings, Array.from({ length: 36 }, (_, i) => [142 + i, 371, 437]));
    const expected = [371, 437].map(y => [178, 'lava_wave', boss.x - 86 * 1.2, y, 10, -275 * 2.5, 0, 18, 2200, 'ignis_wave']);
    if (phase === 2) expected.unshift([slamFrame, 'lava_wave', hand.x - 28 * 1.2, hand.groundY, 10, -280, 0, 17, 1750, 'ignis_wave']);
    const byOrigin = (a, b) => a[2] - b[2] || a[3] - b[3];
    assert.deepEqual(shots.sort(byOrigin), expected);
    const launches = bursts.filter(ev => ev.kind !== 'fist_slam')
      .map(({ frame, t, kind, x, y, z, facing }) => [frame, t, x, y, z, facing, kind]);
    assert.deepEqual(launches.sort(byOrigin), expected.map(([frame, , x, y, z]) => [frame, 'boss_fx', x, y, z, -1, 'ignis_wave']));
  }
});

test('Ignis locks two different random paths before firing, even on equal rolls', t => {
  const rolls = [];
  t.mock.method(Math, 'random', () => rolls.shift() ?? 0.1);
  for (const [a, b, expected] of [[0, 0, [326, 392]], [0.99, 0.01, [327, 463]], [0.999, 0.999, [398, 464]]]) {
    const shots = [];
    const boss = new BossIgnis(scene, 800, 408, {
      onSpawnProjectile: (_kind, x, y) => shots.push(y),
    });
    boss.introTimerMs = 0;
    boss.coreActionTimerMs = 601;
    rolls.push(0.55, a, b);
    boss.updateBoss(0.001, hero(300, 320), 30, 930);
    assert.deepEqual(boss.getArtPose().waveLanes, expected);
    boss.updateBoss(0.599, hero(790, 480), 30, 930);
    assert.deepEqual(boss.getArtPose().waveLanes, expected);
    assert.deepEqual(shots, []);
    boss.updateBoss(0.001, hero(790, 480), 30, 930);
    assert.deepEqual(shots, expected);
    assert.equal(boss.getArtPose().waveLanes, undefined);
  }
});

test('Ignis requires both fists, summons once per opening and immediately reforges at half HP', () => {
  const swords = [], transitions = [];
  const boss = new BossIgnis(scene, 800, 408, {
    onCameraShake() {},
    onSummonMinion: kind => swords.push(kind),
    onPhase2Awaken: b => transitions.push(b.getArtPose()),
  });
  const target = hero(300);
  const strike = (part, amount = 95) => boss.takePartDamage(part, amount, 1, 0, 0);
  const coreMult = () => boss.getHitTargets().find(t => t.partId === 'core').damageMult;
  const hands = pose => pose.hands.map(h => [h.state, h.hp]);
  const full = [['hover', 1], ['hover', 1]];
  boss.introTimerMs = 0;
  boss.handCooldownMs = boss.coreActionTimerMs = 30000;
  strike('right_hand');
  boss.applyStun(600);
  advance(boss, target, 0.25);
  boss.takeDamage(500, 1, 0, 0);
  assert.equal(boss.hp, 580);
  advance(boss, target, 9);
  assert.deepEqual(hands(boss.getArtPose()), [['hover', 1], ['broken', 0]]);
  assert.equal(coreMult(), 0);
  strike('left_hand', 94);
  strike('core');
  assert.equal(boss.hp, 580);
  assert.equal(boss.getArtPose().open, false);
  assert.deepEqual(swords, []);

  strike('left_hand', 1);
  strike('left_hand');
  assert.equal(boss.getArtPose().open, true);
  assert.equal(coreMult(), 1.45);
  assert.deepEqual(swords, ['flaming_sword']);
  strike('core', 290);
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].phase, 2);
  assert.equal(transitions[0].open, false);
  assert.deepEqual(hands(transitions[0]), full);
  assert.equal(coreMult(), 0);
  strike('core');
  assert.equal(boss.hp, 290);

  strike('left_hand');
  assert.equal(coreMult(), 0);
  strike('right_hand');
  assert.deepEqual(swords, ['flaming_sword', 'flaming_sword']);
  advance(boss, target, 7);
  boss.updateBoss(0.499, target, 30, 930);
  assert.equal(coreMult(), 1.45);
  boss.updateBoss(0.002, target, 30, 930);
  assert.equal(coreMult(), 0);
  assert.deepEqual(hands(boss.getArtPose()), full);
  assert.equal(swords.length, 2);
});

test('Ignis awards only one shard for a pair broken within six seconds and allows a fresh attempt after reforging', () => {
  for (const delay of [0, 6000, 6001]) {
    let count = 0;
    const boss = new BossIgnis(scene, 800, 408, {
      onCameraShake() {}, onSummonMinion() {}, onCoreShard() { count++; },
    });
    boss.introTimerMs = 0;
    boss.handCooldownMs = boss.coreActionTimerMs = 30000;
    const hit = id => boss.takePartDamage(id, 95, 1, 0, 0);
    hit('left_hand');
    assert.equal(boss.shardWindowMs, 6000);
    advance(boss, hero(230), Math.min(6000, delay) / 1000);
    if (delay > 6000) boss.updateBoss(0.001, hero(230), 30, 930);
    hit('left_hand'); // Repeat damage on a broken fist cannot refresh the timer.
    hit('right_hand');
    assert.equal(count, delay <= 6000 ? 1 : 0);
    assert.equal(boss.shardWindowMs, undefined);
    advance(boss, hero(230), 7.6);
    hit('right_hand');
    hit('left_hand');
    assert.equal(count, 1);
  }
});

test('Ignis accelerates phase-two fist travel by 50% while keeping the grounded punish window', () => {
  const boss = new BossIgnis(scene, 800, 408, {});
  boss.introTimerMs = 0;
  boss.phase = 2;
  const h = boss.leftHand;
  Object.assign(h, { state: 'sweeping', timerMs: 150, x: 600 });
  boss.updateBoss(0.1, hero(120), 30, 930);
  assert.equal(h.x, 600 - 520 * 1.5 * 0.1);
  assert.equal(h.state, 'embedded');
  assert.equal(h.timerMs, 1100);
  boss.updateBoss(0.1, hero(120), 30, 930);
  assert.equal(h.timerMs, 1000);
  const fist = boss.getHitTargets()[0];
  assert.deepEqual([fist.partId, fist.rx, fist.ry], ['left_hand', 56 * 1.2, 38 * 1.2]);
  Object.assign(h, { state: 'slamming', timerMs: 210, z: 138 });
  boss.updateBoss(0.1, hero(120), 30, 930);
  assert.ok(Math.abs(h.z - (138 - 820 * 1.5 * 0.1)) < 1e-6);
});

test('Ignis charges the exact orb count for 600ms and flashes once at the fan origin in either phase', t => {
  t.mock.method(Math, 'random', () => 0.1);
  for (const phase of [1, 2]) {
    const { boss, shots, bursts, warnings, charges } = firstIgnisAttack(phase, 372);
    const x = boss.x - 82 * 1.2;
    const lanes = phase === 1 ? [-60, 0, 60] : [-95, -45, 0, 45, 95];
    assert.deepEqual(warnings, []);
    assert.deepEqual(charges, Array.from({ length: 36 }, (_, i) => [142 + i, lanes.length]));
    assert.deepEqual(bursts, [{
      frame: 178, t: 'boss_fx', kind: 'ignis_orb', x, y: 408, z: 44, facing: -1, orbFan: lanes.length,
    }]);
    assert.deepEqual(shots, lanes.map(vy => [
      178, 'magma_orb', x, 408, 44, phase === 1 ? -260 : -310, vy, phase === 1 ? 14 : 17, 2100, 'ignis_orb',
    ]));
  }
});

test('other bosses keep their own magma orbs and lava waves without Ignis effects', () => {
  const waves = [], orbs = [], effects = [];
  const callbacks = {
    onSpawnProjectile: (...shot) => {
      if (shot[0] === 'lava_wave') waves.push(shot);
      if (shot[0] === 'magma_orb') orbs.push(shot);
    },
    onBossImpactVfx: ev => effects.push(ev.kind),
  };
  const cerberus = new SecretMidBoss(scene, 'stage3', 480, 396, callbacks);
  cerberus.state = 'tri_breath';
  cerberus.stateTimer = 1100;
  advance(cerberus, hero(130), 0.6);
  const dragon = new BossCrimsonDragon(scene, 480, 396, callbacks);
  dragon.state = 'wing_buffet';
  dragon.stateTimer = 380;
  advance(dragon, hero(130), 0.1);
  const ashvael = new BossAshvael(scene, 480, 396, callbacks);
  ashvael.round = 2;
  ashvael.state = 'beam_fire';
  ashvael.stateTimer = 25;
  advance(ashvael, hero(130), 0.1);
  assert.deepEqual(orbs, [
    ...[-70, 0, 70].map(vy => ['magma_orb', 432, 396, 34, -320, vy, 15, 1900]),
    ...[-72, 0, 72].map(vy => ['magma_orb', 408, 396, 46, -295, vy, 16, 2200]),
  ]);
  assert.deepEqual(waves, [
    ['lava_wave', 436, 396, 10, -290, 0, 17, 1750],
    ['lava_wave', 432, 368, 12, -320, 0, 22, 1950],
    ['lava_wave', 432, 446, 12, -320, 0, 22, 1950],
  ]);
  assert.ok(!effects.includes('ignis_wave'));
  assert.ok(!effects.includes('ignis_orb'));
});

test('Ignis, Vesper and Ashvael ship with transparent WebP spell effects', async () => {
  for (const name of [
    'ignis_wave', 'ignis_trail', 'ignis_burst',
    'ignis_orb', 'ignis_orb_trail', 'ignis_orb_burst',
    'vesper_bolt', 'vesper_trail', 'vesper_burst',
    'ashvael_slash', 'ashvael_trail', 'ashvael_eclipse',
  ]) {
    const image = sharp('public/assets/spells/' + name + '.webp');
    const { format, hasAlpha } = await image.metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
    const alpha = (await image.stats()).channels.at(-1);
    assert.ok(alpha.min === 0 && alpha.max > 0, name);
  }
});

test('the sentinel waits for injury or timeout, then locks the advertised landing point even after a kill', () => {
  for (const [hp, delay] of [[0.7, 1], [0, 1], [1, 7800]]) {
    const clock = new GargoyleAmbush();
    assert.equal(clock.update(delay - 1, 0.71, hero(480)), false);
    assert.equal(clock.cue, undefined);
    assert.equal(clock.update(1, hp, hero(250, 365)), false);
    assert.deepEqual(clock.cue, { elapsedMs: 0, x: 250, y: 365 });
    assert.equal(clock.update(GARGOYLE.impactMs - 1, 0, hero(510)), false);
    assert.equal(clock.update(0, 0, hero(500)), false);
    assert.equal(clock.update(1, 0, hero(630)), true);
    assert.deepEqual(clock.cue, { elapsedMs: GARGOYLE.impactMs, x: 250, y: 365 });
    assert.equal(clock.update(1000, 0, hero(630)), false);
  }
});

test('the blue gargoyle arrives with a single dive impact and a vulnerable recovery', () => {
  for (const [x, crimsonX, flank] of [[240, 420, -1], [670, 442, 1], [46, 182, 1], [914, 703, -1]]) {
    const clock = new GargoyleAmbush();
    clock.update(7800, 1, hero(x), crimsonX);
    assert.equal(Math.sign(clock.cue.x - x), flank);
    assert.ok(Math.abs(clock.cue.x - x) < GARGOYLE.radiusX);
  }
  const hits = [];
  const sentinel = new SecretMidBoss(scene, 'stage2b', 240, 391, {
    onBossMeleeHit: (...args) => hits.push(args), onCameraShake() {},
  }, true);
  advance(sentinel, hero(600), 0.3);
  assert.deepEqual(hits, [[19, 260, 200]]);
  assert.equal(sentinel.getCurrentPatternName(), 'recover');
  assert.equal(sentinel.magicImmune, false);
  assert.deepEqual([sentinel.x, sentinel.groundY], [240, 391]);
  sentinel.takeDamage(35, 1, 0, 0);
  assert.equal(sentinel.hp, sentinel.maxHp - 35);
});

test('both gargoyles block spells and cap physical hits until their own stone breaks', t => {
  t.mock.method(Math, 'random', () => 0.3);
  for (const azure of [false, true]) {
    const stone = new SecretMidBoss(scene, 'stage2b', 400, 400, {}, azure);
    // Only the crimson guardian starts petrified. Both can return to stone during combat.
    if (azure) stone.enterStoneGuard(3000);
    assert.equal(stone.magicImmune, true);
    assert.equal(stone.isStoneGuarding(), true);
    stone.applyBurn(25);
    assert.equal(stone.isBurning(), false);
    stone.takeDamage(100, 1, 0, 0);
    assert.equal(stone.hp, stone.maxHp - 1);
    advance(stone, hero(50), 3.1);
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

function ashvaelAttack(move, phase, facing) {
  const shots = [], bursts = [];
  const boss = new BossAshvael(scene, 480, 400, {
    onCameraShake() {}, onBossMeleeHit() {},
    onSpawnProjectile: (...args) => shots.push(args),
    onBossImpactVfx: event => bursts.push(event),
  });
  if (phase === 3) boss.completeTrueFinalTransform();
  else boss.phase = phase;
  const target = hero(480 + facing * 200);
  boss.chooseNextPattern(200, 0, 0, target, move);
  return { boss, shots, bursts, tick: ms => boss.updateBoss(ms / 1000, target, 30, 930) };
}

test('Ashvael swings and launches each eclipse at 2.1x speed after the original warning', () => {
  const swingMs = 120 / 2.1;
  for (const phase of [1, 2]) for (const facing of [-1, 1]) for (const slash of ['wave', 'heavy']) {
    const wave = slash === 'wave';
    const { boss, shots, bursts, tick } = ashvaelAttack(wave ? 'wave3' : 'combo', phase, facing);
    if (wave) tick(280); // Halfway through the 560 ms windup.
    else tick(520); // The first melee hit keeps its original tempo.
    assert.equal(boss.sprite.anims.timeScale, 1);
    tick(280);
    assert.equal(boss.sprite.anims.timeScale, 2.1);
    tick(swingMs / 2);
    const pose = boss.getArtPose();
    assert.equal(pose.slash, slash);
    assert.ok(pose.windup > 0 && pose.windup < 1);
    tick(swingMs / 2 - 1);
    assert.deepEqual([shots, bursts], [[], []]);
    const x = boss.x + facing * (wave ? 46 : 50), z = wave ? 30 : 24;
    tick(1);
    assert.equal(boss.getArtPose()?.slash, undefined);
    assert.deepEqual([shots.length, bursts.length], [wave ? 3 : 1, 1]);
    assert.equal(boss.stateTimer, wave ? 260 : 220);
    tick(300); // No duplicate release during the follow-through.
    tick(1);
    assert.equal(boss.sprite.anims.timeScale, 1);
    assert.deepEqual(bursts.map(({ t, kind, slash, x, y, z, facing }) => ({ t, kind, slash, x, y, z, facing })), [
      { t: 'boss_fx', kind: 'ashvael_slash', slash, x, y: 400, z, facing },
    ]);
    assert.deepEqual(shots, (wave ? [-163.8, 0, 163.8] : [0]).map(vy => [
      'eclipse_slash', x, 400, z, facing * (wave ? 735 : 819), vy,
      (wave ? 17 : 18) + 2 * phase, wave ? 2100 : 1450, 'ashvael_slash',
    ]));
  }
});

test('transformed Ashvael keeps a single nova with eight outward eclipse blades', () => {
  const { boss, shots, bursts, tick } = ashvaelAttack('nova', 3, -1);
  tick(430);
  const pose = boss.getArtPose();
  assert.equal(pose.slash, 'nova');
  assert.ok(pose.windup > 0 && pose.windup < 1);
  tick(430);
  assert.equal(boss.sprite.anims.timeScale, 2.1);
  tick(100 / 2.1 - 1);
  assert.deepEqual([shots, bursts], [[], []]);
  tick(1);
  assert.equal(boss.getArtPose().slash, undefined);
  assert.equal(shots.length, 8);
  tick(320);
  assert.deepEqual(bursts.map(ev => ev.kind), ['eclipse_nova']);
  const lanes = [[360, 0], [-360, 0], [310, -95], [310, 95], [-310, -95], [-310, 95], [180, -145], [-180, 145]];
  assert.deepEqual(shots, lanes.map(([vx, vy]) => [
    'eclipse_slash', 480 + Math.sign(vx) * 28, 400, 24, vx * 2.1, vy * 2.1, 22, 1950, 'ashvael_slash',
  ]));
});

test('Ashvael scales both axes of the five-blade wave and restores normal animation speed on stun', () => {
  const { shots, tick } = ashvaelAttack('wave3', 3, -1);
  tick(440);
  tick(120 / 2.1);
  assert.deepEqual(shots.map(shot => shot.slice(4, 6)), [-231, -115.5, 0, 115.5, 231].map(vy => [-882, vy]));
  const interrupted = ashvaelAttack('wave3', 1, 1);
  interrupted.tick(560);
  assert.equal(interrupted.boss.sprite.anims.timeScale, 2.1);
  assert.ok(interrupted.boss.applyStun(500));
  assert.equal(interrupted.boss.sprite.anims.timeScale, 1);
  interrupted.tick(80);
  assert.deepEqual(interrupted.shots, []);
});

test('the chimera keeps its two original roar projectiles without Ashvael’s eclipse effect', () => {
  const shots = [], effects = [];
  const chimera = new SecretMidBoss(scene, 'stage5', 480, 400, {
    onCameraShake() {},
    onSpawnProjectile: (...args) => shots.push(args),
    onBossImpactVfx: event => effects.push(event.kind),
  });
  chimera.state = 'lion_roar';
  advance(chimera, hero(100), 0.1);
  assert.deepEqual(effects, ['roar_wave']);
  assert.deepEqual(shots, [1, -1].map(dir => ['eclipse_slash', 480 + dir * 36, 400, 22, dir * 330, 0, 18, 1500]));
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

test('Vesper warns before electrifying the bridge and hits each exposed hero only once', () => {
  const party = [hero(280), hero(300), hero(320), hero(340)];
  const [rim, corner, jumper, late] = party;
  const struck = [];
  const boss = new BossVesper(scene, 720, 400, {
    getAliveHeroes: () => party, onCameraShake() {},
    onBossTargetHit: p => struck.push(p),
    onSpawnProjectile: () => assert.fail('unexpected bolt fan'),
    onSpawnTelegraphStrike: () => assert.fail('unexpected delayed strike'),
  });
  boss.chooseNextPattern(rim, 30, 930, 'eye');
  const { state, eye } = boss.getArtPose();
  assert.equal(state, 'storm_eye');
  assert.equal(eye.elapsedMs, 0);
  assert.ok(eye.warningMs >= 1650);
  assert.equal(eye.durationMs, 1250);
  assert.equal(eye.fromX, eye.toX);
  const { x, y } = eye;
  Object.assign(rim, { x: x + 111, groundY: y });
  Object.assign(corner, { x: x + 90, groundY: y + 40 }); // In the bounding box, outside the ellipse.
  Object.assign(jumper, { x, groundY: y + 55, z: 90 });
  Object.assign(late, { x, groundY: y });
  boss.updateBoss((eye.warningMs - 1) / 1000, rim, 30, 930);
  assert.deepEqual(struck, []);
  advance(boss, rim, 0.2);
  assert.equal(boss.getArtPose().eye.x, x);
  assert.deepEqual(struck, [corner, jumper]);
  late.x += 113;
  advanceTo(boss, rim, 'landed_recover');
  assert.deepEqual(struck, [corner, jumper, late]);
  assert.equal(boss.getArtPose().eye, undefined);
});

test('in phase two, following the moving eye protects a hero while staying behind does not', () => {
  for (const dir of [-1, 1]) {
    const runner = hero(480 + dir * 240), camper = hero(runner.x);
    const struck = [];
    const boss = new BossVesper(scene, 480, 400, {
      getAliveHeroes: () => [runner, camper], onCameraShake() {},
      onBossTargetHit: p => struck.push(p),
    });
    boss.phase = 2;
    boss.chooseNextPattern(runner, 30, 930, 'eye');
    const { fromX, toX, y, warningMs, durationMs } = boss.getArtPose().eye;
    assert.equal(Math.abs(toX - fromX), 240);
    assert.equal(durationMs, 2200);
    runner.x = camper.x = fromX;
    runner.groundY = camper.groundY = y;
    boss.updateBoss(warningMs / 1000, runner, 30, 930);
    assert.equal(boss.getArtPose().eye.x, fromX);
    for (let i = 0; i < 132; i++) {
      runner.x = boss.getArtPose().eye.x;
      boss.updateBoss(1 / 60, runner, 30, 930);
    }
    assert.ok(Math.abs(runner.x - toX) < 4);
    assert.deepEqual(struck, [camper]);
    assert.equal(boss.getArtPose().state, 'landed_recover');
    assert.ok(Math.abs(boss.x - toX) <= 160);
    assert.equal(boss.isInvulnerable(), false);
  }
});

test('a party split across the bridge can reach the same shelter before the first flash', () => {
  const party = [hero(34, 318), hero(926, 488)];
  const boss = new BossVesper(scene, 540, 400, { getAliveHeroes: () => party });
  boss.phase = 2;
  boss.chooseNextPattern(party[1], 34, 926, 'eye');
  const { fromX, toX, y, warningMs } = boss.getArtPose().eye;
  for (const x of [fromX, toX]) assert.ok(x - 112 >= 34 && x + 112 <= 926);
  for (const p of party) {
    const distance = Math.hypot(Math.abs(p.x - fromX) - 72, (p.groundY - y) / 0.68);
    assert.ok((warningMs - 350) * 172 / 1000 >= distance);
  }
});

test('interrupting the eye cancels its shelter and damage together', () => {
  for (const interrupt of ['stun', 'phase', 'kill']) {
    const target = hero(220);
    const boss = new BossVesper(scene, 720, 400, {
      onCameraShake() {}, onPhase2Awaken() {},
      onBossTargetHit: () => assert.fail('interrupted storm hit'),
    });
    boss.chooseNextPattern(target, 30, 930, 'eye');
    const { x, y, warningMs } = boss.getArtPose().eye;
    Object.assign(target, { x, groundY: y });
    boss.updateBoss(warningMs / 1000 + 0.1, target, 30, 930);
    if (interrupt === 'stun') assert.equal(boss.applyStun(400), true);
    else boss.takeDamage(interrupt === 'phase' ? 400 : 1000, 1, 0, 0);
    assert.equal(boss.getArtPose().eye, undefined);
    target.x += 125;
    advance(boss, target, 0.2);
    assert.equal(boss.getArtPose().eye, undefined);
  }
});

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
    assert.equal(release.breathMs, 0);
    assert.equal(release.ray.ty, 348);
    for (let tick = 1; tick <= 300; tick++) {
      beam = undefined;
      boss.updateBoss(1 / 60, heroInLane, 30, 930);
      const pose = boss.getArtPose();
      if (tick === 300) {
        assert.equal(pose.state, 'landed_recover');
        assert.equal(pose.breathMs, undefined);
        assert.equal(pose.ray, undefined);
        assert.equal(pose.neckAngle, undefined);
        assert.equal(beam, undefined);
        break;
      }
      assert.equal(pose.state, state);
      assert.ok(Math.abs(pose.breathMs - tick * 1000 / 60) < 0.001);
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

test('Vesper seeks to a late guest pose, stops on interruption and limits simultaneous thunder', async () => {
  const { module: { soundEngine: sound } } = await runnerImport('./src/audio/SoundEngine.ts', config);
  const starts = [], stops = [];
  const node = () => ({
    connect: other => other,
    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} },
    playbackRate: {},
    start(at, offset = 0) { starts.push([this.buffer.id, offset]); },
    stop(at) { stops.push(at); },
  });
  const ctx = sound.ctx = { currentTime: 10, state: 'running', createGain: node, createBufferSource: node };
  sound.sfxGain = node();
  for (const id of ['lightning', 'vesper_breath', 'wing']) {
    sound.externalSfxBuffers.set(id, { id, duration: 5.18 });
    sound.externalSfxConfigs.set(id, { volume: 0.7 });
  }
  sound.syncBreath(1250, 2);
  ctx.currentTime += 0.1;
  sound.syncBreath(1350, 2);
  ctx.currentTime += 0.2;
  sound.syncBreath(1550, 3);
  assert.deepEqual(starts.splice(0), [['wing', 0], ['vesper_breath', 1.25], ['wing', 0]]);
  sound.toggleMute();
  sound.syncBreath(1650, 3);
  assert.equal(starts.length, 0);
  assert.equal(stops.length, 1);
  sound.toggleMute();
  sound.syncBreath(2100);
  ctx.currentTime += 1.5;
  sound.syncBreath(2200);
  assert.deepEqual(starts.splice(0), [['vesper_breath', 2.1], ['vesper_breath', 2.2]]);
  sound.stopBreath();
  sound.stopBreath();
  assert.equal(stops.length, 3);
  assert.ok(stops.at(-1) > ctx.currentTime && stops.at(-1) < ctx.currentTime + 0.2);
  for (let i = 0; i < 5; i++) sound.playLightning();
  assert.equal(starts.length, 1);
  ctx.currentTime += 0.2;
  sound.playLightning();
  assert.equal(starts.length, 2);
});

test('Minotaur wall-crash drops falling_rock masonry and Mimic spits cursed_coin projectiles', t => {
  t.mock.method(Math, 'random', () => 0);
  const strikes = [];
  const bursts = [];
  const minotaur = new SecretMidBoss(scene, 'stage1', 460, 400, {
    getAliveHeroes: () => [hero(120)],
    onBossTargetHit() {},
    onBossMeleeHit() {},
    onSpawnProjectile() {},
    onCameraShake() {},
    onSpawnTelegraphStrike: (_x, _y, _dmg, style) => strikes.push(style),
    onBossImpactVfx: ev => bursts.push(ev.kind),
  });
  advance(minotaur, hero(120), 3.3);
  assert.ok(strikes.length >= 2 && strikes.every(s => s === 'falling_rock'));
  assert.ok(bursts.includes('earth_slam'));

  t.mock.method(Math, 'random', () => 0.26);
  const projectiles = [];
  const mimic = new SecretMidBoss(scene, 'stage2a', 400, 400, {
    onSpawnProjectile: kind => projectiles.push(kind),
  });
  advance(mimic, hero(40), 2.2);
  assert.ok(projectiles.length >= 4 && projectiles.every(k => k === 'cursed_coin'));
});

test('Crimson Dragon exposes breathMs during dragonfire and a fire gale during wing_flap', () => {
  const bursts = [];
  const dragon = new BossCrimsonDragon(scene, 680, 400, {
    getAliveHeroes: () => [hero(420)],
    onCameraShake() {},
    onBossTargetHit() {},
    onBossImpactVfx: ev => bursts.push(ev.kind),
  });
  dragon.state = 'breath_windup';
  dragon.stateTimer = 50;
  dragon.facing = -1;
  assert.equal(dragon.getArtPose().mark?.shape, 'lane');
  advance(dragon, hero(420), 0.25);
  const breathPose = dragon.getArtPose();
  assert.equal(breathPose.state, 'breath_fire');
  assert.ok(breathPose.ray && breathPose.breathMs > 0);
  assert.equal(breathPose.mark, undefined);

  dragon.state = 'wing_windup';
  dragon.stateTimer = 50;
  advance(dragon, hero(420), 0.12);
  const flapPose = dragon.getArtPose();
  assert.equal(flapPose.state, 'wing_flap');
  assert.equal(flapPose.gale?.fire, true);
  assert.equal(flapPose.mark, undefined);
  assert.ok(bursts.includes('roar_wave'));
});
