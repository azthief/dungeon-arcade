import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import sharp from 'sharp';

// Run the actual attack callback and projectile physics without drawing a WebGL frame.
const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-orbs',
    enforce: 'pre',
    resolveId(id) {
      if (id.endsWith('.css')) return '\0virtual:styles';
      if (id === 'virtual:phaser') return '\0' + id;
    },
    load(id) {
      if (id === '\0virtual:styles') return '';
      if (id === '\0virtual:phaser') return `export default {
        Scene: class {}, Renderer: { WebGL: { Pipelines: { PostFXPipeline: class {} } } },
        BlendModes: { ADD: 1 }, Math: { Clamp: (v, a, b) => Math.max(a, Math.min(b, v)) },
      }`;
    },
  }],
};
const { module: { BaseStageScene } } = await runnerImport('./src/scenes/BaseStageScene.ts', config);
const { module: { Projectile } } = await runnerImport('./src/entities/Projectile.ts', config);
globalThis.window = {}; // No AudioContext.

function headlessStage(stage) {
  const scene = new BaseStageScene('test', stage);
  const draw = new Proxy({ scene, visible: false, active: false, angle: 0, frame: { name: 1 } }, {
    get: (obj, key) => obj[key] ?? (() => draw),
  });
  scene.add = draw;
  scene.textures = { exists: () => true };
  scene.time = { now: 0 };
  const events = [];
  scene.queueNetEvent = event => events.push(event);
  scene.tweens = {
    addCounter: ({ onUpdate, onComplete }) => {
      onUpdate({ getValue: () => 0.5 });
      onComplete();
    },
  };
  scene.anims = { exists: () => false };
  return { scene, events };
}

function encounter(stage, type, facing, distance = 250) {
  const { scene, events } = headlessStage(stage);
  const enemy = scene.spawnRegularEnemy(type, 480, 400);
  const hero = { x: 480 + facing * distance, groundY: 400, z: 0, alive: true };
  enemy.enterFormation(hero.x, stage);
  enemy.magic.sync = () => {};
  return { scene, enemy, hero, events };
}

function volley(stage, type, facing) {
  const { scene, enemy, hero, events } = encounter(stage, type, facing);
  enemy.state = 'attack';
  if (type === 'cultist') {
    enemy.attackVariant = 'curse';
    assert.equal(enemy.getSpellPose().kind, 'curse');
  }
  enemy.attackVariant = 'ranged';
  if (type === 'cultist') assert.equal(enemy.getSpellPose().kind, stage === 'stage5' ? 'orb' : 'cultist_eye');
  if (type === 'hellhound') assert.equal(enemy.getSpellPose().kind, 'fire');
  enemy.stateTimer = 100;
  enemy.updateEnemy(1 / 60, hero, 0, 960, []);
  assert.equal(enemy.getSpellPose(), undefined);
  enemy.updateEnemy(1 / 60, hero, 0, 960, []); // A held attack must not repeat its volley or cue.
  if (type === 'cultist' && stage !== 'stage5') {
    assert.deepEqual(events, [{ t: 'eye_launch', x: 480 + facing * 29, gy: 400, z: 51, facing }]);
  } else if (type === 'hellhound') {
    assert.deepEqual(events, [{ t: 'hound_launch', x: 480 + facing * 26, gy: 400, facing }]);
  } else {
    assert.deepEqual(events, []);
  }
  return scene.projectiles;
}

test('eye, casting seal and trailing fire ship as transparent WebP textures', async () => {
  for (const name of ['cultist_eye', 'cultist_seal', 'cultist_trail']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

test('the red cultist eye travels 1.5 times as fast in either direction on its release lane', () => {
  for (const stage of ['stage1', 'stage2b']) for (const facing of [-1, 1]) {
    const shots = volley(stage, 'cultist', facing);
    assert.equal(shots.length, 1);
    const [orb] = shots;
    assert.equal(orb.kind, 'cultist_orb');
    assert.equal(orb.damage, 13);
    assert.equal(orb.lifeMs, 2100);
    const x = 480 + facing * 29;
    assert.equal(orb.x, x);
    for (let frame = 0; frame < 30; frame++) orb.update(1 / 60);
    assert.equal(orb.x - x, facing * 280 * 1.5 * 0.5);
    assert.deepEqual([orb.groundY, orb.z], [400, 51]);
  }
});

test('the stage 5 soul keeps its original launch velocity', () => {
  const vector = shot => [shot.kind, shot.vx, shot.vy];
  assert.deepEqual(volley('stage5', 'cultist', -1).map(vector), [['cultist_soul', -280, 0]]);
});

test('the serpent breathes fire for one second and applies one burning magic hit without spawning orbs', () => {
  for (const facing of [-1, 1]) {
    const { scene, enemy, hero, events } = encounter('stage3', 'fire_serpent', facing, 180);
    const hits = [];
    hero.isLowProfile = () => false;
    scene.getAlivePartyMembers = () => [{ player: hero }];
    scene.applyDamageToPlayer = (damage, sx, kx, lz, player, effects) => {
      assert.equal(player, hero);
      hits.push([damage, effects.magic, effects.burn]);
      return true;
    };
    enemy.state = 'windup';
    enemy.attackVariant = 'ranged';
    enemy.stateTimer = 610;
    // Cover fractional tick durations as well as exact 10 ms ticks.
    const hz = facing > 0 ? 60 : 100;
    const tick = () => enemy.updateEnemy(1 / hz, hero, 0, 960, []);
    for (let i = 1; i < Math.ceil(0.61 * hz); i++) tick();
    assert.equal(enemy.getSpellPose().kind, 'serpent_charge');
    assert.deepEqual(hits, []);
    const frames = new Set();
    for (let i = 0; i < hz; i++) {
      tick();
      const pose = enemy.getSpellPose();
      assert.equal(pose.kind, 'serpent_breath');
      frames.add(pose.frame);
    }
    tick();
    assert.equal(enemy.getSpellPose(), undefined);
    assert.deepEqual([...frames], Array.from({ length: 60 }, (_, i) => i));
    assert.deepEqual(hits, [[12, true, true]]);
    assert.deepEqual(scene.projectiles, []);
    assert.deepEqual(events, []);
  }
});

test('hellhound orb, wake and muzzle flash ship as transparent WebP textures', async () => {
  for (const name of ['hound_orb', 'hound_trail', 'hound_burst']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

test('the low, non-spinning hellhound orb triples speed and doubles damage over 800ms in either direction', () => {
  for (const facing of [-1, 1]) {
    const shots = volley('stage3', 'hellhound', facing);
    assert.equal(shots.length, 1);
    const [shot] = shots;
    const x = 480 + facing * 26;
    assert.deepEqual([shot.kind, shot.skin, shot.damage, shot.inflictsBurn], ['magma_orb', 'hound_orb', 15, true]);
    assert.deepEqual([shot.x, shot.groundY, shot.z, shot.vx, shot.vy], [x, 400, 38, facing * 280, 0]);
    for (const [dt, distance, speed, damage] of [
      [0.2, 70, 420, 19],
      [0.2, 168, 560, 23],
      [0.4, 448, 840, 30],
      [0.4, 784, 840, 30],
    ]) {
      shot.update(dt);
      assert.ok(Math.abs(shot.x - (x + facing * distance)) < 1e-8);
      assert.ok(Math.abs(shot.vx - facing * speed) < 1e-8);
      assert.deepEqual([shot.damage, shot.groundY, shot.z, shot.sprite.angle], [damage, 400, 38, 0]);
    }
  }
});

test('hellhound motion is independent of frame rate even when a step crosses the speed cap', () => {
  for (const facing of [-1, 1]) {
    for (const fps of [30, 60, 120, 240]) {
      const [shot] = volley('stage3', 'hellhound', facing);
      for (let i = 0; i < 0.4 * fps; i++) shot.update(1 / fps);
      assert.equal(shot.damage, 23, '22.5 rounds up at 400ms even at ' + fps + ' FPS');
    }
    for (const steps of [[1], [0.77, 0.07, 0.16], Array(60).fill(1 / 60)]) {
      const [shot] = volley('stage3', 'hellhound', facing);
      const x = shot.x;
      for (const dt of steps) shot.update(dt);
      // 448px while accelerating plus 200ms at 840px/s.
      assert.ok(Math.abs(shot.x - (x + facing * 616)) < 1e-8);
      assert.deepEqual([shot.vx, shot.damage], [facing * 840, 30]);
    }
  }
});

test('hellhound scaling uses the initial damage and leaves ordinary magma orbs unchanged', () => {
  const { scene } = encounter('stage3', 'hellhound', 1);
  const orb = skin => new Projectile(scene, 'magma_orb', false, 0, 400, 38, 280, 0, 17, 2100, false, 0, 1, skin);
  const hound = orb('hound_orb');
  const ordinary = orb();
  for (const [dt, expected] of [[0.2, 21], [0.2, 26], [0.6, 34]]) {
    hound.update(dt);
    ordinary.update(dt);
    assert.equal(hound.damage, expected);
    assert.deepEqual([ordinary.vx, ordinary.damage], [280, 17]);
  }
  assert.equal(ordinary.x, 280);
});

test('Ignis fires non-spinning orbs at constant velocity while a normal magma orb still spins', () => {
  for (const skin of ['ignis_orb', undefined]) {
    const { scene } = headlessStage('stage3');
    const orb = new Projectile(scene, 'magma_orb', false, 700, 408, 44, -310, 0, 17, 2100, false, -95, 1, skin);
    for (const seconds of [0.5, 1, 1.5]) {
      orb.update(0.5);
      assert.deepEqual([orb.x, orb.groundY, orb.z], [700 - 310 * seconds, 408 - 95 * seconds, 44]);
      assert.deepEqual([orb.vx, orb.vy, orb.damage, orb.inflictsBurn, orb.isMagic], [-310, -95, 17, true, true]);
      if (skin) assert.equal(orb.sprite.angle, 0);
      else if (seconds === 0.5) assert.notEqual(orb.sprite.angle, 0);
    }
    orb.update(0.6);
    assert.equal(orb.active, false);
  }
});

test('both planted and backhop casts charge the orb without a melee slash', () => {
  for (const distance of [175, 70]) {
    const { scene, enemy, hero, events } = encounter('stage3', 'hellhound', 1, distance);
    Object.assign(hero, { hurtTimer: 0, knockdownTimer: 0, isKnockedDown: () => false });
    enemy.attackCooldown = enemy.specialCooldown = 0;
    enemy.callbacks.onEnemyAttackSlash = () => assert.fail('claw slash during fire cast');
    const tick = () => enemy.updateEnemy(1 / 60, hero, 0, 960, []);
    tick();
    if (distance === 70) {
      assert.equal(enemy.specialKind, 'hound_backhop');
      for (let i = 0; i < 16; i++) tick();
    }
    assert.equal(enemy.getSpellPose()?.kind, 'fire');
    assert.equal(enemy.getAnimState(), 'guard');
    for (let i = 0; i < 30; i++) tick();
    assert.equal(enemy.getAnimState(), 'magic');
    assert.equal(events.length, 1);
    assert.equal(events[0].t, 'hound_launch');
    assert.equal(scene.projectiles[0].skin, 'hound_orb');
  }
});

test('hellhound pounces still strike once without launching fire', () => {
  for (const facing of [-1, 1]) {
    const { scene, enemy, hero, events } = encounter('stage3', 'hellhound', facing, 60);
    const hits = [];
    scene.getAlivePartyMembers = () => [{ player: hero }];
    scene.applyDamageToPlayer = (damage, sx, knock, launch, player) => {
      assert.equal(player, hero);
      hits.push([damage, knock, launch]);
      return true;
    };
    enemy.state = 'attack';
    enemy.attackVariant = 'melee';
    enemy.attackStartX = enemy.x;
    enemy.stateTimer = 250;
    for (let i = 0; i < 10; i++) enemy.updateEnemy(1 / 60, hero, 0, 960, []);
    assert.deepEqual(hits, [[15, 210, 125]]);
    assert.deepEqual(scene.projectiles, []);
    assert.deepEqual(events, []);
  }
});

test('trap bolts and their launch burst ship as transparent WebP textures', async () => {
  for (const name of ['trap_bolt', 'trap_burst']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

test('an armed chest fires two opposing physical bolts with a single launch cue', () => {
  const { scene, events } = headlessStage('stage1');
  scene.spawnHitSparks = scene.spawnFloatingText = () => {};
  const chest = { trap: 'arrow_volley', x: 1960, groundY: 345, trapDisarmed: true };
  scene.triggerChestTrap(chest);
  assert.deepEqual(scene.projectiles, []);
  assert.deepEqual(events, []);

  chest.trapDisarmed = false;
  scene.triggerChestTrap(chest);
  assert.equal(scene.projectiles.length, 2);
  for (const facing of [-1, 1]) {
    const shot = scene.projectiles.find(p => p.vx === facing * 690);
    assert.ok(shot);
    const x = chest.x + facing * 18;
    assert.deepEqual([shot.x, shot.groundY, shot.z, shot.vy, shot.vz], [x, chest.groundY, 28, 0, 0]);
    assert.deepEqual([shot.kind, shot.fromPlayer, shot.damage, shot.lifeMs], ['trap_arrow', false, 16, 1200]);
    assert.deepEqual([shot.isMagic, shot.inflictsBurn], [false, false]);
    shot.update(0.5);
    assert.deepEqual([shot.x, shot.groundY, shot.z, shot.sprite.angle], [x + facing * 345, chest.groundY, 28, 0]);
    shot.update(0.7);
    assert.equal(shot.active, false);
  }
  assert.deepEqual(events.filter(e => e.t === 'trap_volley'), [{ t: 'trap_volley', x: chest.x, gy: chest.groundY }]);
});
