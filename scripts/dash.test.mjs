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
  module: { InputManager, createEmptyInputSnapshot, mergeCombatPresses },
} = await runnerImport('./src/systems/InputManager.ts', config);
const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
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
    p.specialCooldownTimer = 2400;
    p.spellCooldownsMs.fill(2000);
    p.takeDamage(8, 80);
    assert.equal(p.awakened, true);
    assert.equal(p.specialCooldownTimer, 0);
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
  cleric.p.specialCooldownTimer = 2000;
  cleric.step({ moveX: 1, dashTriggerDir: 1 }, 0.2);
  assert.equal(cleric.p.getAnimState(), 'walk');
  assert.equal(cleric.p.specialCooldownTimer, 1400);
  const mage = awaken('mage');
  mage.p.spellCooldownsMs.fill(2000);
  mage.step({ jumpPressed: true }, 0.2);
  assert.equal(mage.p.z, 0);
  assert.deepEqual(mage.p.spellCooldownsMs, Array(5).fill(1600));
  assert.deepEqual(mage.p.spellTimersForHud, Array(5).fill(800));
});
