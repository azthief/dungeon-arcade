import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { runnerImport } from 'vite';

// Exercise the real input sampler, combat priorities and physics without a renderer.
const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [
    {
      name: 'headless-dash',
      resolveId(id) {
        if (id === 'virtual:phaser') return '\0' + id;
      },
      load(id) {
        if (id === '\0virtual:phaser')
          return `export default {
        Math: { Clamp: (v, min, max) => Math.min(max, Math.max(v, min)) },
        Input: { Keyboard: { KeyCodes: new Proxy({}, { get: (_, key) => key }), JustDown: key => key.just } }
      }`;
      },
    },
  ],
};
const {
  module: { Player },
} = await runnerImport('./src/entities/Player.ts', config);
const {
  module: { Enemy },
} = await runnerImport('./src/entities/Enemy.ts', config);
const {
  module: { InputManager, createEmptyInputSnapshot, mergeCombatPresses },
} = await runnerImport('./src/systems/InputManager.ts', config);
const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
const {
  module: { MAGE_SPELLS },
} = await runnerImport('./src/data/mageSpells.ts');
const {
  module: { DAWN_SHARD },
} = await runnerImport('./src/data/charms.ts');
globalThis.window = {}; // No AudioContext.
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });

function keyboard() {
  const keys = new Map();
  const controls = new InputManager({
    input: {
      keyboard: {
        addKey(code) {
          const key = new EventEmitter();
          keys.set(code, key);
          return key;
        },
        addCapture() {},
      },
    },
  });
  return (ms, ...held) => {
    for (const [code, key] of keys) {
      key.just = !key.isDown && held.includes(code);
      key.isDown = held.includes(code);
      if (key.just) key.emit('down', key);
    }
    return controls.sample(ms);
  };
}

function actor(hero = CLASS_LIST[0]) {
  const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
  const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };
  const fates = [];
  const p = new Player(scene, hero, 0, 400, {
    onSlideDust() {}, onClassSpecial() {}, onMeleeHitbox() {}, onParryCounter() {},
    onFate: (_, awakened) => fates.push(awakened),
  });
  let starts = 0;
  p.spawnFootDustPuff = p.spawnLandingDustRing = () => {};
  p.spawnMotionAfterimage = () => starts++;
  const step = (input, dt = 1 / 60, locked = false) =>
    p.updatePlayer(dt, { ...createEmptyInputSnapshot(), ...input }, -5000, 5000, locked);
  return { p, step, starts: () => starts, fates };
}

test('the same storm reward changes each hero’s actual attack or spell cast', () => {
  function strike(hero, id) {
    const { p, step } = actor(hero);
    let hit;
    p.callbacks.onMeleeHitbox = evt => { hit = evt; };
    p.equipWeapon(id);
    step({ attackPressed: true });
    const duration = p.attackTotalMs;
    for (let i = 0; i < 20 && !hit; i++) step({});
    assert.ok(hit);
    return { ...hit, duration };
  }
  for (const hero of CLASS_LIST) {
    const basic = strike(hero, 'iron_default');
    const storm = strike(hero, 'silver_storm');
    assert.ok(storm.damage > basic.damage);
    if (hero.id === 'paladin') assert.equal(storm.rangeX, basic.rangeX + 22);
    if (hero.id === 'mercenary') assert.equal(storm.damage, Math.round((hero.stats.atk + 13) * hero.comboMultipliers[0]));
    if (hero.id === 'witchhunter') assert.ok(storm.duration <= basic.duration * 0.81);
    if (hero.id === 'cleric') assert.equal(storm.undeadBonus, basic.undeadBonus + 0.45);
    if (hero.id === 'mage') {
      const { p } = actor(hero);
      p.equipWeapon('silver_storm');
      assert.ok(p.beginSpell(MAGE_SPELLS[0]));
      assert.equal(p.spellCooldownsMs[0], 2080);
      p.equipWeapon('iron_default');
      assert.equal(p.spellCooldownsMs[0], 2080, 'a weapon swap preserves the active timer');
      p.rechargeSpells(2080);
      assert.equal(p.spellCooldownsMs[0], 0);
    }
  }
});

test('the Dawn Orb advances other spells by one HUD second only on a successful cast', () => {
  const mage = CLASS_LIST.find(hero => hero.id === 'mage');
  for (const state of ['ready', 'active']) {
    const { p } = actor(mage);
    p.lastStand = state;
    p.ignisGear = 'dawn_orb';
    p.equipWeapon('silver_storm');
    const rate = state === 'active' ? 2 : 1;
    const timers = [0, 2200, 500, 1000, 4600];
    p.restoreSpellCooldowns(timers.map(ms => ms * rate));
    assert.equal(p.beginSpell(MAGE_SPELLS[1]), false, 'spell still cooling down');
    assert.deepEqual(p.spellTimersForHud, timers);

    assert.equal(p.beginSpell(MAGE_SPELLS[0]), true);
    const expected = [2080 / rate, 1200, 0, 0, 3600];
    assert.deepEqual(p.spellTimersForHud, expected);
    assert.equal(p.beginSpell(MAGE_SPELLS[2]), false, 'previous cast still in progress');
    assert.deepEqual(p.spellTimersForHud, expected);
  }
});

test('spells leave other timers alone without a forged Dawn Orb', () => {
  const mage = CLASS_LIST.find(hero => hero.id === 'mage');
  for (const gear of [undefined, 'core_shard', 'phoenix_reliquary']) {
    const { p } = actor(mage);
    p.ignisGear = gear;
    p.restoreSpellCooldowns([1500, 0, 500, 1000, 4600]);
    assert.equal(p.beginSpell(MAGE_SPELLS[1]), true);
    assert.deepEqual(p.spellTimersForHud, [1500, MAGE_SPELLS[1].cooldownMs, 500, 1000, 4600]);
  }
});

test('the Dawn Shard boosts every hero’s equipped attack once, including after awakening', () => {
  for (const hero of CLASS_LIST) {
    const { p } = actor(hero);
    p.equipWeapon('silver_storm');
    for (const state of ['ready', 'active']) {
      p.lastStand = state;
      const attack = p.getEffectiveAtk();
      p.equipCharms(['stage3', DAWN_SHARD, DAWN_SHARD]);
      assert.deepEqual(p.charms, ['stage3', DAWN_SHARD]);
      assert.equal(p.getEffectiveAtk(), Math.round(attack * 1.1), hero.id);
      assert.equal(p.bonuses.heavyDamageMult, 1.25);
      p.equipCharms();
      assert.equal(p.getEffectiveAtk(), attack);
    }
  }
});

test('double tap runs for as long as the direction is held, with one takeoff and a clean stop', () => {
  for (const hero of CLASS_LIST) {
    for (const dir of [-1, 1]) {
      const key = dir < 0 ? 'LEFT' : 'D';
      const sample = keyboard();
      const { p, step, starts } = actor(hero);
      step(sample(0, key));
      assert.equal(p.getAnimState(), 'walk');
      step(sample(60));
      for (let ms = 120; ms < 2120; ms += 50) {
        step(sample(ms, key, 'UP'), 0.05);
        assert.equal(p.getAnimState(), 'run');
        assert.equal(p.vx, dir * hero.stats.spd * 2.15);
        assert.ok(p.vy < 0);
      }
      assert.equal(starts(), 1);
      const x = p.x;
      step(sample(2120));
      assert.equal(p.x, x);
      assert.equal(p.getAnimState(), 'idle');
      step(sample(2180, key));
      assert.equal(p.getAnimState(), 'walk');
    }
  }
});

test('Shift works in either order, releasing Shift keeps the run, reversing cancels it immediately', () => {
  for (const first of ['SHIFT', 'RIGHT']) {
    const { p, step } = actor();
    const sample = keyboard();
    step(sample(0, first));
    step(sample(80, 'SHIFT', 'RIGHT'));
    assert.equal(p.getAnimState(), 'run');
    step(sample(96, 'RIGHT'));
    assert.equal(p.getAnimState(), 'run');
    step(sample(112, 'LEFT'));
    assert.equal(p.vx, -p.classDef.stats.spd);
    assert.equal(p.getAnimState(), 'walk');
  }
  const sample = keyboard();
  assert.equal(sample(0, 'SHIFT', 'A').dashTriggerDir, -1);
  assert.equal(sample(16, 'SHIFT', 'D').dashTriggerDir, 0);
});

test('gamepad stick and D-pad dashes survive co-op ticks, stale triggers cannot override release', (t) => {
  const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  t.mock.method(navigator, 'getGamepads', () => [pad]);
  for (const stick of [false, true]) {
    const { p, step } = actor();
    const controls = keyboard();
    const sample = (ms, held) => {
      pad.axes[0] = held && stick ? -0.85 : 0;
      pad.buttons[14].pressed = held && !stick;
      return controls(ms);
    };
    sample(0, true);
    sample(48, false);
    const packet = sample(95, true);
    const host = createEmptyInputSnapshot();
    host.moveX = packet.moveX;
    mergeCombatPresses(host, packet);
    step(host);
    host.dashTriggerDir = 0;
    for (let i = 0; i < 45; i++) step(host);
    assert.equal(p.getAnimState(), 'run');
    host.moveX = sample(900, false).moveX;
    mergeCombatPresses(host, packet);
    step(host);
    assert.equal(p.getAnimState(), 'idle');
  }
});

test('dash attack remains available after a long run and releasing first restores normal combos', () => {
  for (const held of [true, false]) {
    const { p, step } = actor();
    step({ moveX: 1, dashTriggerDir: 1 });
    for (let i = 0; i < 60; i++) step({ moveX: 1 });
    step({ moveX: held ? 1 : 0, attackPressed: true });
    assert.equal(p.isDashAttack, held);
    assert.equal(p.comboStep, held ? 0 : 1);
  }
});

test('J, Z, L/C guard and U special retain their roles without throw interference', () => {
  for (const [guard, attack] of [['L', 'J'], ['C', 'Z']]) {
    const keys = keyboard();
    const input = keys(0, guard, attack);
    assert.equal(input.attackPressed, true);
    const { p, step } = actor();
    step(keyboard()(0, attack));
    assert.equal(p.comboStep, 1);
  }
  const sample = keyboard();
  const { p, step } = actor();
  const command = keyboard();
  command(0, 'S');
  assert.equal(command(50, 'D', 'J').specialCommandDir, 1);
  p.restoreSpecialCharge(1);
  step(sample(80, 'U'));
  assert.equal(p.getSpecialReadyRatio(), 0);
});

test('every hero builds a class special with hits, consumes it once with either command, and cannot wait for it', () => {
  const hits = { paladin: 9, mercenary: 10.5, witchhunter: 8, cleric: 11, mage: 10.5 };
  for (const cls of CLASS_LIST) {
    for (const input of [{ specialPressed: true }, { specialCommandDir: -1, attackPressed: true }]) {
      const { p, step } = actor(cls);
      let used = 0;
      p.callbacks.onClassSpecial = () => used++;
      step({ specialPressed: true });
      assert.equal(used, 0);
      assert.equal(p.getSpecialReadyRatio(), 0);
      for (let i = 1; i < hits[cls.id]; i++) {
        p.chargeSpecialOnHit();
        assert.ok(Math.abs(p.getSpecialReadyRatio() - i / hits[cls.id]) < 1e-8, cls.id);
      }
      const before = p.getSpecialReadyRatio();
      for (let i = 0; i < 100; i++) step({}, 0.1);
      assert.equal(p.getSpecialReadyRatio(), before);
      p.chargeSpecialOnHit();
      assert.equal(p.getSpecialReadyRatio(), 1, cls.id);
      p.chargeSpecialOnHit();
      assert.equal(p.getSpecialReadyRatio(), 1);
      step(input);
      assert.equal(used, 1);
      if (input.specialCommandDir) assert.equal(p.facing, -1);
      for (let i = 0; i < 60; i++) step({}, 0.1);
      assert.equal(p.getSpecialReadyRatio(), 0, cls.id);
    }
  }
});

test('one full Eclipse Release gives ten hits of charge, capped at a full gauge', () => {
  for (const cls of CLASS_LIST) {
    const { p, step } = actor(cls);
    p.callbacks.onEclipse = () => {};
    p.eclipse.restore(12);
    step({ eclipseAction: 'release' });
    for (let i = 0; i < 60; i++) step({}, 0.1);
    const timed = p.getSpecialReadyRatio();
    assert.ok(Math.abs(timed - Math.min(1, 4000 / cls.specialCooldownMs)) < 1e-8, cls.id);
    p.restoreSpecialCharge(0);
    for (let i = 0; i < 10; i++) p.chargeSpecialOnHit();
    assert.ok(Math.abs(p.getSpecialReadyRatio() - timed) < 1e-8, cls.id);
  }
});

test('Eclipse Release charges over time, with no instant refill, and ends partway through the last frame', () => {
  const { p, step } = actor();
  p.callbacks.onEclipse = () => {};
  p.eclipse.restore(12);
  p.chargeSpecialOnHit();
  step({ eclipseAction: 'release' });
  assert.equal(p.getSpecialReadyRatio(), 1 / 9);
  assert.equal(p.eclipse.activeMs, 6000);
  step({}, 0.6);
  assert.equal(p.getSpecialReadyRatio(), 2 / 9);
  for (let i = 0; i < 4; i++) p.chargeSpecialOnHit();
  assert.ok(Math.abs(p.getSpecialReadyRatio() - 6 / 9) < 1e-8);
  for (let i = 0; i < 19; i++) step({}, 0.1);
  assert.equal(p.getSpecialReadyRatio(), 1);
  step({ specialPressed: true }, 0.1);
  assert.equal(p.getSpecialReadyRatio(), 0);
  for (let i = 0; i < 33; i++) step({}, 0.1);
  assert.equal(p.eclipse.activeMs, 100);
  step({}, 0.5);
  const after = p.getSpecialReadyRatio();
  assert.ok(Math.abs(after - 3400 / 5400) < 1e-8);
  step({}, 5);
  assert.equal(p.getSpecialReadyRatio(), after);
});

test('charge stays personal, survives changes in the charge cost and never accrues after defeat', () => {
  const { p } = actor();
  const partner = actor().p;
  p.chargeSpecialOnHit();
  const earned = p.getSpecialReadyRatio();
  p.equipCharms(['stage2b']);
  p.setHeroProgress(5);
  assert.equal(p.getSpecialReadyRatio(), earned);
  p.chargeSpecialOnHit();
  assert.ok(p.getSpecialReadyRatio() > earned * 2);
  assert.equal(partner.getSpecialReadyRatio(), 0);
  partner.restoreSpecialCharge(p.getSpecialReadyRatio());
  partner.alive = false;
  partner.chargeSpecialOnHit();
  assert.equal(partner.getSpecialReadyRatio(), p.getSpecialReadyRatio());
});

test('gamepad Y still uses the class special cleanly', t => {
  const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  t.mock.method(navigator, 'getGamepads', () => [pad]);
  const sample = keyboard();
  pad.buttons[3].pressed = true;
  assert.equal(sample(48).specialPressed, true);
});

test('skills, evasion, guard and locked controls interrupt a held dash without auto-restarting it', () => {
  for (const [action, expected] of [
    [{ stunStrikeDir: 1, attackPressed: true }, 'attack3'],
    [{ specialPressed: true }, 'magic'],
    [{ slideShortcutPressed: true }, 'slide'],
    [{ jumpPressed: true }, 'jump'],
    [{ guardHeld: true }, 'guard'],
    [null, 'idle'],
  ]) {
    const { p, step } = actor();
    p.unlockSkill('stun_strike');
    p.restoreSpecialCharge(1);
    step({ moveX: 1, dashTriggerDir: 1 });
    step({ moveX: 1, ...action }, 1 / 60, !action);
    if (expected === 'jump') {
      assert.ok(p.z > 0);
      step({ moveX: 1 });
    }
    assert.equal(p.getAnimState(), expected);
    for (let i = 0; i < 60; i++) step({ moveX: 1 });
    assert.equal(p.getAnimState(), 'walk');
  }
});

test('only Leonis can block and parry frontal magic, and everyone can still parry weapons', () => {
  for (const hero of CLASS_LIST) {
    for (const delay of [60, 500]) {
      for (const [magic, side] of [[true, 1], [true, -1], [false, 1]]) {
        const { p, step } = actor(hero);
        step({ guardPressed: true, guardHeld: true });
        p.scene.time.now += delay;
        const blockable = side === 1 && (!magic || hero.id === 'mage');
        const expected = !blockable ? 'hit' : delay === 60 ? 'parried' : 'guarded';
        const result = p.takeDamage(15, p.x + side * 60, 0, 0, magic);
        assert.equal(result, expected, hero.id);
        if (result === 'hit') assert.equal(p.hp, p.maxHp - 15);
        if (result === 'parried') assert.equal(p.hp, p.maxHp);
      }
    }
  }
});

for (const kind of ['ghoul', 'mimic']) {
  test(kind + ' grabs bypass guard and parry but miss jumping or dodging heroes', () => {
    for (const hero of CLASS_LIST) {
      for (const delay of [60, 500]) {
        const { p, step } = actor(hero);
        const source = { x: p.x + 25, alive: true };
        step({ guardPressed: true, guardHeld: true });
        p.scene.time.now += delay;
        assert.ok(p.guarding);
        p.evadeInvulnTimer = 100;
        assert.equal(p.tryCapture(source, kind), false);
        p.evadeInvulnTimer = 0;
        p.z = 45;
        assert.equal(p.tryCapture(source, kind), false);
        p.z = 0;
        assert.ok(p.tryCapture(source, kind));
        assert.equal(p.guarding, false);
        assert.equal(p.captureKind, kind);
      }
    }
  });
}

test('Mega Crash quarters the previous damage after applying the undead bonus', () => {
  for (const hero of CLASS_LIST) {
    const { p } = actor(hero);
    const original = Math.round(2.4 * p.getEffectiveAtk());
    assert.equal(p.getMegaCrashDamage(false), Math.round(original / 4));
    assert.equal(p.getMegaCrashDamage(true), Math.round(Math.round(original * hero.undeadBonus) / 4));
  }
});

test('petrification interrupts an attack and locks movement and inputs for 1.8 seconds', () => {
  const { p, step } = actor();
  step({ attackPressed: true });
  assert.ok(p.attackTimer > 0);
  const x = p.x;
  p.petrify(19);
  assert.equal(p.hp, p.maxHp - 19);
  assert.equal(p.stunTimer, 1800);
  for (let frame = 0; frame < 18; frame++) {
    step({ moveX: 1, attackPressed: true, jumpPressed: true, megaCrashPressed: true }, 0.1);
    assert.deepEqual([p.x, p.z, p.attackTimer], [x, 0, 0]);
  }
  assert.equal(p.stunTimer, 0);
  step({ moveX: 1 });
  assert.ok(p.x > x);
});

test('a giant telegraphs a fixed landing and only crushes heroes in the footprint on touchdown', () => {
  const { p } = actor();
  const hits = [];
  const giant = new Enemy(p.scene, 'giant_skeleton', 260, 415, {
    onEnemyMeleeHit: (e, damage) => {
      hits.push([e.z, e.x, e.groundY, damage, e.canHitHero(p),
        e.canHitHero({ alive: true, x: -45, groundY: 411, z: 0 }),
        e.canHitHero({ alive: true, x: 0, groundY: 400, z: 60 })]);
      return true;
    },
  });
  giant.magic.sync = giant.spawnLandingDustRing = () => {};
  giant.attackCooldown = 0;
  const tick = () => giant.updateEnemy(1 / 60, p, -500, 500, []);
  tick();
  const mark = giant.getSpellPose();
  assert.deepEqual([mark.kind, mark.x, mark.y], ['landing', 0, 400]);
  p.x = 150;
  for (let i = 0; i < 50; i++) tick();
  assert.ok(giant.z > 135 && giant.isFlyingHigh());
  assert.equal(giant.getSpellPose().x, mark.x);
  assert.equal(hits.length, 0);
  for (let i = 0; i < 45; i++) tick();
  assert.deepEqual(hits, [[0, 0, 400, 27, false, true, false]]);
  assert.equal(giant.getSpellPose(), undefined);
});

test('cultists fire one level shot on their own lane even when the target sidesteps during windup', () => {
  for (const stage of ['stage1', 'stage2b', 'stage5']) for (const facing of [-1, 1]) {
    const { p } = actor();
    const shots = [];
    const caster = new Enemy(p.scene, 'cultist', -facing * 250, 400, {
      onEnemyFireOrb: (x, y, dir, damage, vy, kind, height) => shots.push({ y, dir, vy, kind, height }),
    });
    caster.enterFormation(p.x, stage);
    caster.magic.sync = () => {};
    caster.state = 'windup';
    caster.attackVariant = 'ranged';
    caster.stateTimer = 420;
    for (let frame = 0; frame < 55; frame++) {
      if (frame === 14) p.groundY += 65;
      caster.updateEnemy(1 / 60, p, -500, 500, []);
    }
    assert.deepEqual(shots, [{
      y: 400, dir: facing, vy: 0, kind: stage === 'stage5' ? 'cultist_soul' : 'cultist_orb', height: 51,
    }]);
  }
});

test('a serpent bites nearby targets and walks into breathing range while the leap is on cooldown', () => {
  for (const distance of [85, 260]) {
    const { p } = actor();
    const breaths = [];
    const bites = [];
    const snake = new Enemy(p.scene, 'fire_serpent', distance, 400, {
      onSerpentBreathHit: (enemy, hero, damage) => breaths.push([enemy.facing, hero === p, damage]),
      onEnemyMeleeHit: e => bites.push(e.canHitHero(p)),
    });
    snake.magic.sync = () => {};
    snake.attackCooldown = 0;
    snake.specialCooldown = 3000;
    for (let i = 0; i < 90; i++) {
      snake.updateEnemy(1 / 60, p, -500, 500, []);
      assert.equal(snake.z, 0);
      if (snake.getSpellPose()?.kind === 'serpent_charge') assert.ok(snake.x <= 220);
    }
    assert.deepEqual(bites, distance === 85 ? [true] : []);
    assert.deepEqual(breaths, distance === 85 ? [] : [[-1, true, 12]]);
  }
});

test('a newly arrived serpent leaves room to leap during its initial attack delay', () => {
  const { p } = actor();
  const snake = new Enemy(p.scene, 'fire_serpent', 299, 355, {});
  snake.enterFormation(p.x, 'stage3');
  snake.magic.sync = () => {};
  snake.attackCooldown = 900;
  for (let i = 0; i < 125; i++) snake.updateEnemy(0.01, p, -500, 500, []);
  assert.ok(snake.z > 0);
  assert.equal(snake.getSpellPose().kind, 'serpent_leap');
});

function leapingSerpent(facing) {
  const { p } = actor();
  const hits = [];
  const snake = new Enemy(p.scene, 'fire_serpent', -facing * 350, 385, {
    onEnemyFireOrb: () => assert.fail('a leaping serpent cannot shoot orbs'),
    onEnemyMeleeHit: () => assert.fail('landing cannot deal melee damage'),
    onSerpentBreathHit: (enemy, hero, damage) => hits.push([enemy.z, hero === p, damage]),
  });
  snake.magic.sync = snake.spawnLandingDustRing = () => {};
  snake.attackCooldown = 0;
  const tick = () => {
    snake.updateEnemy(0.01, p, -500, 500, []);
    return snake.getSpellPose()?.kind;
  };
  return { p, snake, hits, tick };
}

test('a serpent leaps to 140px in front of the original target and breathes for one second after landing', () => {
  for (const facing of [-1, 1]) for (const sidestep of [false, true]) {
    const { p, snake, hits, tick } = leapingSerpent(facing);
    let peak = 0, charge = 0, breath = 0;
    for (let i = 0; i < 220; i++) {
      const pose = tick();
      if (sidestep && i === 40) {
        assert.ok(snake.z > 0);
        p.x += facing * 30;
        p.groundY += 60;
      }
      peak = Math.max(peak, snake.z);
      if (pose === 'serpent_charge' || pose === 'serpent_breath') {
        assert.deepEqual([snake.x, snake.groundY, snake.z, snake.facing], [-140 * facing, 400, 0, facing]);
        if (pose === 'serpent_charge') charge++;
        else breath++;
      }
      if (!breath) assert.deepEqual(hits, []);
    }
    assert.ok(peak > 70 && peak < 95);
    assert.ok(charge >= 25 && charge <= 35);
    assert.equal(breath, 100);
    assert.deepEqual(hits, sidestep ? [] : [[0, true, 12]]);
  }
});

test('taking damage or being stunned in flight cancels a serpent’s landing breath', () => {
  for (const stun of [false, true]) {
    const { p, snake, hits, tick } = leapingSerpent(1);
    for (let i = 0; i < 45; i++) tick();
    assert.ok(snake.z > 0);
    if (stun) snake.applyStun(600);
    else snake.takeDamage(1, -1, 0, 0);
    p.x = 480; // Keep the next ordinary attack out of range.
    for (let i = 0; i < 100; i++) {
      const pose = tick();
      assert.notEqual(pose, 'serpent_charge');
      assert.notEqual(pose, 'serpent_breath');
    }
    assert.equal(snake.z, 0);
    assert.deepEqual(hits, []);
  }
});

test('the breath cone extends 200px from the mouth and catches late entrants once each until interrupted', () => {
  for (const facing of [-1, 1]) {
    const { p } = actor();
    const mouth = facing * 26;
    const hero = (dx, dy = 0, z = 0) => ({
      alive: true, x: mouth + facing * dx, groundY: 400 + dy, z, isLowProfile: () => false,
    });
    const tip = hero(200);
    const sidestep = hero(40, 40);
    const jumping = hero(120, 0, 100);
    const party = [tip, sidestep, jumping, hero(201), hero(-50), hero(170, -65)];
    const hits = [];
    const snake = new Enemy(p.scene, 'fire_serpent', 0, 400, {
      getAliveHeroes: () => party,
      onSerpentBreathHit: (enemy, player) => hits.push(player),
    });
    snake.magic.sync = () => {};
    snake.facing = facing;
    snake.state = 'windup';
    snake.attackVariant = 'ranged';
    snake.stateTimer = 10;
    const advance = () => {
      for (let i = 0; i < 25; i++) snake.updateEnemy(0.01, tip, -500, 500, []);
    };
    advance();
    assert.deepEqual(hits, [tip]);
    sidestep.x = mouth + facing * 170; // Same lane offset is inside the wider end of the cone.
    advance();
    assert.deepEqual(hits, [tip, sidestep]);
    snake.applyStun(600);
    jumping.z = 0;
    advance();
    assert.equal(snake.getSpellPose(), undefined);
    assert.deepEqual(hits, [tip, sidestep]);
  }
});

test('the flying sword commits to a lane and passes through a target only once', () => {
  for (const sidestep of [false, true]) {
    const { p } = actor();
    let contacts = 0;
    const sword = new Enemy(p.scene, 'flaming_sword', 240, 400, {
      onEnemyMeleeHit(e) {
        if (!e.canHitHero(p)) return false;
        contacts++;
        return true;
      },
    });
    sword.attackCooldown = 0;
    sword.spawnMotionAfterimage = () => {};
    for (let i = 0; i < 65; i++) {
      if (sidestep && i === 30) p.groundY += 55;
      sword.updateEnemy(1 / 60, p, -500, 500, []);
      assert.ok(sword.z > 0);
    }
    assert.equal(contacts, sidestep ? 0 : 1);
    assert.ok(sword.x < 0);
  }
});

test('a ghoul pounces, hangs from the original hero, bites four times and springs off', () => {
  const { p, step } = actor();
  const ally = actor().p;
  const ghoul = new Enemy(p.scene, 'ghoul', 88, p.groundY, {});
  ghoul.magic.sync = () => {};
  ghoul.isExternalSprite = true;
  ghoul.attackCooldown = 0;
  const tick = target => ghoul.updateEnemy(1 / 60, target, -500, 500, []);
  const poses = new Set();
  for (let i = 0; i < 45 && !p.captureKind; i++) {
    tick(p);
    poses.add(ghoul.getAnimState());
  }
  assert.ok(poses.has('pounce'));
  assert.ok(p.isCapturedBy(ghoul));
  let bites = 0;
  for (let frame = 0; frame < 60; frame++) {
    assert.ok(ghoul.z > 0);
    assert.equal(ghoul.groundY, p.groundY);
    const before = ghoul.getAnimState();
    step({ moveX: 1 });
    tick(ally);
    if (before === 'cling' && ghoul.getAnimState() === 'gnaw') bites++;
  }
  assert.equal(bites, 4);
  assert.equal(p.hp, p.maxHp - 12);
  assert.equal(ghoul.getAnimState(), 'release');
  assert.ok(ghoul.vx > 0);
});

test('a still guardian takes one fifth after resistances, moving and airborne targets take full damage', () => {
  const { p } = actor();
  let notices = 0;
  const statue = new Enemy(p.scene, 'weeping_statue', 210, p.groundY, {
    onStoneWard: () => notices++,
  });
  const hp = statue.hp;
  statue.takeDamage(25, 1, 0, 0);
  statue.takeBurnDamage(10);
  statue.takeWallBounceDamage(15);
  statue.takeDamage(1, 1, 0, 0);
  assert.equal(statue.hp, hp - 11);
  assert.equal(notices, 1);
  statue.takeDamage(25, 1, 180, 0);
  assert.equal(statue.hp, hp - 16, 'knockback only removes protection on subsequent hits');
  statue.takeDamage(25, 1, 0, 0);
  assert.equal(statue.hp, hp - 41);
  statue.vy = -35;
  statue.takeBurnDamage(10);
  statue.vy = 0;
  statue.z = 18;
  statue.takeWallBounceDamage(15);
  assert.equal(statue.hp, hp - 66);
  const ordinary = new Enemy(p.scene, 'ghoul', 200, 400, {});
  const base = ordinary.hp;
  ordinary.takeDamage(25, 1, 0, 0);
  assert.equal(ordinary.hp, base - 25);
});

test('any watching teammate blocks Ossian and interrupts a statue before impact', () => {
  const { p } = actor();
  const ally = actor().p;
  ally.x = 420;
  ally.facing = -1;
  p.facing = -1;
  let hits = 0;
  const statue = new Enemy(p.scene, 'weeping_statue', 210, p.groundY, {
    getAliveHeroes: () => [p, ally],
    onEnemyMeleeHit: enemy => {
      if (!enemy.canHitHero(p)) return false;
      hits++;
      return true;
    },
  });
  statue.attackCooldown = 0;
  const tick = () => statue.updateEnemy(1 / 60, p, -500, 500, []);
  statue.awakenStatue(p);
  assert.ok(statue.isStoneCover());
  tick();
  assert.ok(statue.isStoneCover());
  ally.facing = 1;
  tick();
  assert.ok(statue.getStrikeCueMs() > 0);
  p.facing = 1;
  tick();
  assert.ok(statue.isStoneCover());
  p.facing = -1;
  for (let i = 0; i < 70 && statue.x > 70; i++) tick();
  const x = statue.x;
  assert.ok(x < 210);
  ally.facing = -1;
  for (let i = 0; i < 60; i++) tick();
  assert.equal(statue.x, x);
  assert.equal(hits, 0);
  assert.ok(statue.isStoneCover());
  assert.equal(statue.getStrikeCueMs(), undefined);
  ally.alive = false;
  for (let i = 0; i < 60; i++) tick();
  assert.equal(hits, 1);
});

test('ghoul bite holds for one second and a killed or interrupted captor releases early', () => {
  const source = { x: 20, groundY: 400, alive: true };
  const { p, step } = actor();
  step({ attackPressed: true });
  assert.ok(p.tryCapture(source, 'ghoul'));
  const x = p.x;
  for (let frame = 1; frame <= 60; frame++) {
    step({ moveX: 1, attackPressed: true, jumpPressed: true });
    assert.equal(p.x, x);
    assert.equal(p.z, 0);
    assert.equal(p.attackTimer, 0);
    assert.equal(p.hp, p.maxHp - 3 * Math.floor(frame / 15));
    assert.equal(p.isCapturedBy(source), frame < 60);
  }
  step({ moveX: 1 }, 0.4);
  assert.ok(p.x > x);
  assert.ok(p.tryCapture(source, 'ghoul'));
  p.releaseCapture({ ...source });
  assert.ok(p.isCapturedBy(source));
  source.alive = false;
  step({}, 0.3);
  assert.equal(p.captureMs, 0);
  assert.equal(p.hp, p.maxHp - 12);
});

test('mimic hides its victim and only its own shared damage bypasses the three-second lock', () => {
  const { p, step } = actor();
  const mimic = { x: 60, groundY: 396, alive: true };
  p.sprite.setVisible = visible => { p.sprite.visible = visible; };
  assert.ok(p.tryCapture(mimic, 'mimic'));
  assert.equal(p.sprite.visible, false);
  assert.equal(p.takeDamage(20, 140), 'ignored');
  assert.equal(p.tryCapture({ ...mimic }, 'ghoul'), false);
  p.takeSharedDamage({ ...mimic }, 30);
  p.takeSharedDamage(mimic, 5);
  for (let tick = 1; tick <= 6; tick++) {
    step({ moveX: -1, megaCrashPressed: true }, 0.5);
    assert.deepEqual([p.x, p.groundY], [60, 396]);
    assert.equal(p.hp, p.maxHp - 5 - 4 * tick);
    assert.equal(p.captureMs, 3000 - tick * 500);
  }
  assert.equal(p.sprite.visible, true);
  p.takeSharedDamage(mimic, 9);
  assert.equal(p.hp, p.maxHp - 29);
});

test('lethal bites release the victim on both awakening and death, including a long frame', (t) => {
  const random = t.mock.method(Math, 'random');
  for (const awaken of [true, false]) {
    random.mock.mockImplementation(() => awaken ? 0 : 0.99);
    const { p, step } = actor();
    p.hp = 1;
    p.tryCapture({ x: 50, groundY: 400, alive: true }, 'mimic');
    step({}, 1.6);
    assert.equal(p.captureMs, 0);
    assert.equal(p.alive, awaken);
    assert.equal(p.hp, awaken ? 1 : 0);
  }
});

test('webs slow walking and attack progress, refresh without stacking and can be cleansed', () => {
  const { p, step } = actor();
  p.applyWeb();
  step({ moveX: 1 });
  assert.equal(p.vx, p.classDef.stats.spd * 0.6);
  p.applyWeb();
  step({ attackPressed: true });
  step({}, 0.1);
  assert.equal(p.attackTimer, p.attackTotalMs - 70);
  assert.ok(p.cleanseStatus());
  step({}, 0.1);
  assert.equal(p.attackTimer, p.attackTotalMs - 170);
  step({}, 0.1);
  p.applyWeb();
  step({}, 3);
  step({ moveX: 1 });
  assert.equal(p.vx, p.classDef.stats.spd);
});

test('burn ticks four times over three seconds and refreshing it never stacks or defers damage', () => {
  const { p, step } = actor();
  p.applyBurn();
  p.applyBurn();
  for (let frame = 1; frame <= 180; frame++) {
    step({});
    assert.equal(p.hp, p.maxHp - 3 * Math.floor(frame / 45), 'frame ' + frame);
  }
  assert.equal(p.isBurning(), false);
  p.applyBurn(5);
  step({}, 0.6);
  p.applyBurn();
  step({}, 0.15);
  assert.equal(p.hp, p.maxHp - 17);
});

test('a cleanse removes burn, poison, sleep and stun without healing or leaving a pending tick', () => {
  const { p, step } = actor();
  const hp = p.hp - 10;
  p.hp = hp;
  p.applyBurn();
  p.applyPoison();
  p.applySleep();
  p.stunTimer = 1500;
  step({}, 0.7);
  assert.equal(p.cleanseStatus(), true);
  assert.equal(p.cleanseStatus(), false);
  assert.equal(p.isBurning() || p.isPoisoned() || p.isSleeping() || p.stunTimer > 0, false);
  step({}, 1.5);
  assert.equal(p.hp, hp);
});

test('lethal burn or poison can awaken, clears other ailments and never rolls twice', (t) => {
  t.mock.method(Math, 'random', () => 0);
  for (const status of ['applyBurn', 'applyPoison']) {
    const { p, step, fates } = actor();
    p.hp = 2;
    p[status]();
    p.applySleep();
    step({}, 0.8);
    assert.equal(p.awakened, true);
    assert.equal(p.isSleeping() || p.isPoisoned() || p.isBurning(), false);
    assert.equal(p.hp, 1);
    step({}, 1.5);
    assert.equal(p.alive, true);
    p.takeDamage(1, 0);
    assert.equal(p.alive, false);
    assert.deepEqual(fates, [true]);
  }
});

test('lethal strikes give Karg triple attack at one HP, no healing and no second chance', (t) => {
  t.mock.method(Math, 'random', () => 0);
  const { p, step, fates } = actor(CLASS_LIST.find((hero) => hero.id === 'mercenary'));
  p.hp = 1;
  const lowHpAttack = p.getEffectiveAtk();
  p.takeDamage(2, 40);
  assert.equal(p.berserk, true);
  assert.equal(p.getEffectiveAtk(), lowHpAttack * 3);
  assert.equal(p.heal(80), 0);
  assert.equal(p.hp, 1);
  step({}, 1.5);
  p.takeDamage(1, 40);
  assert.equal(p.alive, false);
  assert.deepEqual(fates, [true]);
});

test('failed death checks from direct hits and burns leave the hero down', (t) => {
  t.mock.method(Math, 'random', () => 0.99);
  for (const burn of [false, true]) {
    const { p, step, fates } = actor();
    p.hp = 2;
    if (burn) {
      p.applyBurn();
      p.applyPoison();
      step({}, 0.8);
      assert.equal(p.isPoisoned(), false);
    } else {
      p.takeDamage(2, 40);
    }
    assert.equal(p.alive, false);
    assert.equal(p.hp, 0);
    assert.deepEqual(fates, [false]);
  }
});

test('each awakening grants the advertised power and restricts the correct action', (t) => {
  t.mock.method(Math, 'random', () => 0.1);
  const awaken = id => {
    const controls = actor(CLASS_LIST.find(hero => hero.id === id));
    const { p, step } = controls;
    p.hp = 1;
    p.restoreSpecialCharge(0.25);
    p.spellCooldownsMs.fill(2000);
    p.takeDamage(8, 80);
    assert.equal(p.awakened, true);
    assert.equal(p.getSpecialReadyRatio(), 1);
    assert.ok(p.spellCooldownsMs.every(ms => ms === 0));
    assert.equal(p.takeDamage(1, 80), 'ignored');
    step({}, 1);
    return controls;
  };
  const paladin = awaken('paladin');
  paladin.step({ moveX: 1 });
  assert.equal(paladin.p.vx, paladin.p.classDef.stats.spd * 0.7);
  paladin.step({ guardPressed: true, guardHeld: true, nowMs: 0 });
  paladin.p.scene.time.now = 450;
  assert.equal(paladin.p.takeDamage(10, 60), 'parried');
  const hunter = awaken('witchhunter');
  hunter.step({ guardPressed: true, guardHeld: true, moveX: 1 });
  assert.equal(hunter.p.guarding, false);
  assert.equal(hunter.p.vx, hunter.p.classDef.stats.spd * 1.5);
  const cleric = awaken('cleric');
  cleric.p.restoreSpecialCharge(0);
  cleric.step({ moveX: 1, dashTriggerDir: 1 }, 0.2);
  assert.equal(cleric.p.getAnimState(), 'walk');
  assert.equal(cleric.p.getSpecialReadyRatio(), 0);
  cleric.p.chargeSpecialOnHit();
  assert.equal(cleric.p.getSpecialReadyRatio(), 3 / 11);
  cleric.p.eclipse.restore(0, 1000);
  cleric.step({}, 0.2);
  assert.ok(Math.abs(cleric.p.getSpecialReadyRatio() - 4 / 11) < 1e-8);
  const mage = awaken('mage');
  mage.p.spellCooldownsMs.fill(2000);
  mage.step({ jumpPressed: true }, 0.2);
  assert.equal(mage.p.z, 0);
  assert.deepEqual(mage.p.spellCooldownsMs, Array(5).fill(1600));
  assert.deepEqual(mage.p.spellTimersForHud, Array(5).fill(800));
});

test('a second clean normal can chain, slide through or retreat on every hero', () => {
  function second(cls, contact) {
    const { p, step } = actor(cls);
    const hits = [];
    p.callbacks.onBackhopBurst = p.callbacks.onBackhopAfterimage = () => {};
    p.callbacks.onFireSilverBolt = p.callbacks.onFireHolyOrb = () => {};
    p.callbacks.onMeleeHitbox = evt => {
      hits.push(evt);
      if (contact && (evt.opensBranch || evt.opensFinish)) p.finishWindow.open(0, evt.opensBranch ? 110 : undefined);
    };
    step({ attackPressed: true });
    step({ attackPressed: true });
    for (let i = 0; hits.length < 2 && i < 36; i++) step({});
    assert.ok(!hits[0].opensBranch && hits[1].opensBranch);
    return { p, step, hits };
  }
  for (const cls of CLASS_LIST) {
    for (const contact of [true, false]) {
      const slide = second(cls, contact);
      slide.step({ slideShortcutPressed: true });
      assert.equal(slide.p.isSliding(), contact);
      const back = second(cls, contact);
      back.step({ jumpPressed: true });
      assert.equal(back.p.isBackhopping, contact);
      if (!contact) {
        assert.ok(slide.p.attackTimer > 0 && back.p.attackTimer > 0);
        continue;
      }
      assert.equal(back.p.comboStep, 0);
      assert.ok(back.p.evadeInvulnTimer > 0 && back.p.x < 0);
      for (let i = 0; i < 21; i++) slide.step({});
      assert.ok(slide.p.x > 135 && slide.p.x < 170);
      assert.equal(slide.p.facing, -1);
      assert.equal(slide.p.finishWindow.branchTargetX, undefined);
      assert.equal(slide.hits.length, 2);
    }
    const chain = second(cls, true);
    for (let step = 3; step <= cls.maxCombo; step++) {
      chain.step({ attackPressed: true });
      for (let i = 0; chain.hits.length < step && i < 30; i++) chain.step({});
    }
    assert.equal(chain.hits.length, cls.maxCombo);
    assert.ok(chain.hits.at(-1).timedFinish);
    const expired = second(cls, true);
    for (let i = 0; i < 16; i++) expired.step({});
    assert.equal(expired.p.finishWindow.branchTargetX, undefined);
  }
});
