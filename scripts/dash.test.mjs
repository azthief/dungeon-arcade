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
  const p = new Player(scene, hero, 0, 400, { onSlideDust() {}, onClassSpecial() {}, onMeleeHitbox() {} });
  let starts = 0;
  p.spawnFootDustPuff = p.spawnLandingDustRing = () => {};
  p.spawnMotionAfterimage = () => starts++;
  const step = (input, dt = 1 / 60, locked = false) =>
    p.updatePlayer(dt, { ...createEmptyInputSnapshot(), ...input }, -5000, 5000, locked);
  return { p, step, starts: () => starts };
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
