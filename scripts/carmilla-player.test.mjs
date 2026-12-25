import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-carmilla-player',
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
const { module: { Player } } = await runnerImport('./src/entities/Player.ts', config);
const { module: { createEmptyInputSnapshot } } = await runnerImport('./src/systems/InputManager.ts', config);
const { module: { CLASS_LIST } } = await runnerImport('./src/data/classes.ts');
globalThis.window = {};

function victim(hero = 'paladin') {
  const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
  const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };
  const events = [], damage = [];
  const player = new Player(scene, CLASS_LIST.find(c => c.id === hero), 210, 420, {
    onMeleeHitbox() {}, onParryCounter() {},
    onStatusChanged: (_, kind) => events.push(kind),
    onStatusDamage: (_, hp, kind) => damage.push([hp, kind]),
  });
  const boss = { x: 460, groundY: 380, alive: true };
  const step = (ms, actions = {}) =>
    player.updatePlayer(ms / 1000, { ...createEmptyInputSnapshot(), ...actions }, 0, 960, false);
  return { player, boss, step, events, damage };
}

test('Carmilla’s web bypasses a perfect magic guard but respects invulnerability and evasion', () => {
  for (const unblockable of [false, true]) {
    const { player, boss, step } = victim('mage');
    step(16, { guardPressed: true });
    assert.ok(player.canGuard(boss.x, true));
    const hit = () => player.takeDamage(10, boss.x, 0, 0, true, unblockable);
    player.invulnTimer = 20;
    assert.equal(hit(), 'ignored');
    assert.equal(player.tryCapture(boss, 'carmilla'), false);
    player.invulnTimer = 0;
    player.evadeInvulnTimer = 20;
    assert.equal(hit(), 'evaded');
    assert.equal(player.tryCapture(boss, 'carmilla'), false);
    player.evadeInvulnTimer = 0;
    assert.equal(hit(), unblockable ? 'hit' : 'parried');
    assert.equal(player.hp, player.maxHp - (unblockable ? 10 : 0));
  }
});

test('only Carmilla controls the pull, drain and release while the trapped player stays pinned', () => {
  const { player, boss, step, damage } = victim();
  step(16, { guardPressed: true });
  assert.ok(player.tryCapture(boss, 'carmilla'));
  assert.equal(player.tryCapture({ ...boss }, 'mimic'), false, 'another grab cannot steal a captured hero');
  assert.equal(player.guarding, false);
  assert.equal(player.captureMs, 3500);
  assert.equal(player.takeDamage(25, 80), 'ignored');
  step(500, { attackPressed: true, jumpPressed: true, moveX: 1 });
  assert.deepEqual([player.x, player.groundY, player.z, player.attackTimer, player.captureMs], [210, 420, 0, 0, 3000]);
  step(3100, { megaCrashPressed: true, moveY: 1 });
  assert.equal(player.captureMs, 0);
  assert.equal(player.hp, player.maxHp);
  assert.equal(player.takeCarmillaBite({ ...boss }, 4), 0);
  player.finishCarmillaBite({ ...boss });
  assert.ok(player.isCapturedBy(boss));
  assert.equal(player.takeCarmillaBite(boss, 4), 4);
  assert.deepEqual(damage, [[4, 'carmilla']]);
  boss.alive = false;
  step(16);
  assert.equal(player.captureKind, undefined);
  assert.equal(player.carmillaStunned, false);
  assert.equal(player.takeCarmillaBite(boss, 4), 0);
});

test('the completed bite stuns for two seconds, then poisons and slows only movement for three', () => {
  const { player, boss, step, events, damage } = victim();
  step(16, { attackPressed: true });
  assert.ok(player.attackTimer > 0);
  assert.ok(player.tryCapture(boss, 'carmilla'));
  assert.equal(player.attackTimer, 0);
  const releaseX = player.x;
  player.finishCarmillaBite(boss);
  assert.equal(player.captureKind, undefined);
  assert.equal(player.stunTimer, 2000);
  for (let i = 0; i < 120; i++) {
    assert.ok(player.carmillaStunned);
    assert.deepEqual([player.poisonTimerMs, player.webTimerMs], [0, 0]);
    step(1000 / 60, { moveX: 1, attackPressed: true });
  }
  assert.deepEqual([player.x, player.attackTimer, player.stunTimer, player.carmillaStunned], [releaseX, 0, 0, false]);
  assert.deepEqual([player.poisonTimerMs, player.webTimerMs], [3000, 3000]);
  assert.deepEqual(events, ['carmilla_venom']);
  step(16, { moveX: 1 });
  assert.equal(player.vx, player.classDef.stats.spd * 0.6);
  step(16, { attackPressed: true });
  step(100);
  assert.equal(player.attackTimer, player.attackTotalMs - 100);
  step(2868);
  assert.deepEqual(damage, Array(3).fill([6, 'poison']));
  assert.deepEqual([player.poisonTimerMs, player.webTimerMs], [0, 0]);
  step(16, { moveX: 1 });
  assert.equal(player.vx, player.classDef.stats.spd);
});

test('large frames retain the stun boundary and ordinary webs keep their separate attack slowdown', () => {
  const { player, boss, step, events, damage } = victim();
  player.tryCapture(boss, 'carmilla');
  player.finishCarmillaBite(boss);
  step(2750);
  assert.deepEqual([player.poisonTimerMs, player.webTimerMs], [2250, 2250]);
  assert.deepEqual(damage, []);
  player.applyCarmillaVenom(5000);
  assert.deepEqual(events, ['carmilla_venom', 'carmilla_venom']);
  player.applyWeb();
  step(50);
  assert.deepEqual(damage, [[6, 'poison']]);
  assert.deepEqual([player.webAttackTimerMs, player.webTimerMs], [2950, 4950]);
  step(2950);
  assert.deepEqual([player.webAttackTimerMs, player.webTimerMs], [0, 2000]);
  assert.ok(player.cleanseStatus());
  assert.deepEqual([player.poisonTimerMs, player.webTimerMs], [0, 0]);
});

test('interruption, cleansing and death cancel any pending venom, including after revival', () => {
  for (const action of ['interrupt', 'cleanseCapture', 'cleanseStun', 'death']) {
    const { player, boss, step, events } = victim();
    player.tryCapture(boss, 'carmilla');
    if (action === 'interrupt') player.releaseCapture(boss);
    if (action === 'cleanseCapture') assert.ok(player.cleanseStatus());
    player.finishCarmillaBite(boss);
    if (action === 'cleanseStun') assert.ok(player.cleanseStatus());
    if (action === 'death') {
      player.lastStand = 'spent';
      step(500);
      player.takeDamage(player.hp, boss.x);
      assert.equal(player.alive, false);
      assert.equal(player.carmillaStunned, false);
      assert.equal(player.revive(45), 45);
    }
    step(3500);
    assert.deepEqual([player.captureKind, player.stunTimer, player.webTimerMs, player.poisonTimerMs], [undefined, 0, 0, 0]);
    assert.deepEqual(events, []);
  }
});

test('a lethal bite drains only remaining HP and releases on both death and awakening', t => {
  t.mock.method(Math, 'random', () => 0);
  for (const canAwaken of [false, true]) {
    const { player, boss, damage } = victim();
    player.lastStand = canAwaken ? 'ready' : 'spent';
    player.hp = 2;
    player.tryCapture(boss, 'carmilla');
    assert.equal(player.takeCarmillaBite(boss, 4), 2);
    assert.deepEqual(damage, [[2, 'carmilla']]);
    assert.equal(player.alive, canAwaken);
    assert.equal(player.captureKind, undefined);
    player.finishCarmillaBite(boss);
    assert.equal(player.carmillaStunned, false);
  }
});
