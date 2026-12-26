import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import sharp from 'sharp';

const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-webs',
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
const { module: { webSize } } = await runnerImport('./src/systems/EnemyTactics.ts');
globalThis.window = {};

// Run the real AI, stage callbacks and projectile simulation with preloaded textures.
function encounter(facing, formation = true) {
  const scene = new BaseStageScene('test', 'stage3');
  const draw = new Proxy({ scene, visible: false, active: false, frame: { name: 1 } }, {
    get: (obj, key) => obj[key] ?? (() => draw),
  });
  scene.add = draw;
  scene.textures = { exists: () => true };
  scene.time = { now: 0 };
  scene.anims = { exists: () => false };
  scene.tweens = {
    addCounter: ({ onUpdate, onComplete }) => {
      onUpdate({ getValue: () => 0.5 });
      onComplete();
    },
  };
  const events = [];
  scene.queueNetEvent = event => events.push(event);
  const spider = scene.spawnRegularEnemy('magma_spider', 480, 400);
  const hero = {
    x: 480 + facing * 200, groundY: 400, z: 0, alive: true,
    hurtTimer: 0, knockdownTimer: 0, isKnockedDown: () => false,
  };
  // The forge's secret room spawns its escorts without a campaign formation.
  if (formation) spider.enterFormation(hero.x, 'stage3');
  const advance = ms => {
    for (let t = 0; t < ms; t += 10) spider.updateEnemy(0.01, hero, 0, 960, []);
  };
  return { scene, spider, advance, events, shots: scene.projectiles };
}

test('the net opens to 100 px, then settles onto the floor', async () => {
  assert.ok(webSize(0).width < webSize(0.25).width);
  assert.equal(webSize(0.5).width, 100);
  assert.equal(webSize(1).width, 100);
  assert.ok(webSize(1).height < webSize(0.5).height * 0.5);
  for (const name of ['magma_web', 'magma_silk', 'magma_burst']) {
    const { format, hasAlpha } = await sharp('public/assets/spells/' + name + '.webp').metadata();
    assert.deepEqual([format, hasAlpha], ['webp', true], name);
  }
});

test('a single launch cue accompanies each pair of magma webs at the end of the charge', () => {
  for (const formation of [true, false]) for (const facing of [-1, 1]) {
    const { spider, advance, events, shots } = encounter(facing, formation);
    const x = 480 + facing * 24;
    for (const spread of formation ? [68, 24, 68] : [42]) {
      spider.attackCooldown = 0;
      advance(10);
      const start = spider.getSpellPose();
      assert.equal(start.kind, 'web');
      advance(420 + 120);
      assert.ok(spider.getSpellPose().frame > start.frame);
      assert.equal(shots.length, 0);
      assert.equal(events.length, 0);
      advance(10);
      assert.equal(spider.getSpellPose(), undefined);
      assert.deepEqual(events, [{ t: 'web_launch', x, gy: 400, facing, spread }]);
      assert.equal(shots.length, 2);
      assert.deepEqual(shots.map(shot => shot.vy), [-spread * 1.2, spread * 1.2]);
      for (const shot of shots) {
        assert.deepEqual([shot.kind, shot.damage, shot.lifeMs], ['magma_web', 14, 2100]);
        assert.deepEqual([shot.inflictsBurn, shot.inflictsSlow, shot.inflictsPoison], [true, true, false]);
        assert.deepEqual([shot.x, shot.groundY, shot.z, shot.vx], [x, 400, 28, facing * 318]);
        near(Math.abs(shot.vy / shot.vx), spread / 265);
        assert.equal(shot.webProgress, 0);
      }
      shots.length = events.length = 0;
      advance(170 + 320); // Finish the attack and recover before the next volley.
      assert.equal(shots.length, 0);
      assert.equal(events.length, 0);
    }
  }
});

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `expected ${expected}, received ${actual}`);
}

test('cast nets follow the same parabola at different frame rates and land exactly once', () => {
  const duration = (200 - 24) / 318; // The target is 200 px from the spider, 176 px from its mouth.
  for (const facing of [-1, 1]) {
    const { spider, advance, shots } = encounter(facing);
    spider.attackCooldown = 0;
    advance(10 + 420 + 130);
    assert.equal(shots.length, 2);
    const landings = [];
    const step = (shot, dt) => shot.update(dt, undefined, undefined, (x, gy) => landings.push([x, gy]));
    let rise;
    for (const p of [0.25, 0.5, 0.75]) {
      step(shots[0], duration / 4);
      for (let i = 0; i < 10; i++) step(shots[1], duration / 40);
      assert.equal(landings.length, 0);
      for (const shot of shots) {
        assert.equal(shot.active, true);
        near(shot.webProgress, p);
        near(shot.x, 480 + facing * (24 + 176 * p));
        near(shot.groundY, 400 + shot.vy * duration * p);
        rise ??= (shot.z - 28 * (1 - p)) / (4 * p * (1 - p));
        assert.ok(rise > 0);
        near(shot.z, 28 * (1 - p) + 4 * rise * p * (1 - p));
        if (p === 0.5) {
          assert.equal(shot.overlapsHeroHeight(0, 40), false);
          assert.equal(shot.overlapsHeroHeight(90, 80), true);
        }
      }
    }
    for (const shot of shots) {
      step(shot, duration / 4 + 0.05); // Overshoot the last frame.
      assert.equal(shot.active, false);
      assert.equal(shot.webProgress, 1);
      assert.equal(shot.z, 0);
      near(shot.x, 480 + facing * 200);
      near(shot.groundY, 400 + shot.vy * duration);
      near(Math.abs(shot.groundY - 400), 68 * 176 / 265);
      step(shot, 0.1);
    }
    assert.deepEqual(landings, shots.map(shot => [shot.x, shot.groundY]));
  }
});

test('only webs aimed at a burning oil patch are scorched on descent before binding the hero', () => {
  const { scene, spider, shots, advance, events } = encounter(1);
  spider.attackCooldown = 0;
  advance(10 + 420 + 130);
  const [a, b] = shots;
  const duration = (200 - 24) / 318;
  const gy = a.groundY + duration * a.vy;
  const patch = { active: true, variant: 'oil', x: 680, groundY: gy, radiusX: 86, radiusY: 38, lifeMs: 3000 };
  scene.firePools.push(patch);
  assert.equal(a.landsInOil(scene.firePools), false);
  scene.updateProjectiles(duration * 0.65);
  assert.equal(a.landsInOil(scene.firePools), true);
  assert.equal(b.landsInOil(scene.firePools), false);
  assert.equal(a.landsInOil([{ ...patch, lifeMs: 30 }]), false);
  assert.equal(a.landsInOil([{ ...patch, variant: 'holy' }]), false);
  assert.equal(a.landsInOil([{ ...patch, active: false }]), false);
  const burns = [];
  scene.spawnFloatingText = (...args) => burns.push(args);
  scene.partyMembers = [{ player: { x: 680, groundY: gy, z: 0, alive: true, getDisplayHeight: () => 112 } }];
  scene.updateProjectiles(duration * 0.25);
  scene.updateProjectiles(duration * 0.25);
  assert.equal(burns.length, 1);
  assert.equal(burns[0][2], '그물 소각!');
  const landings = events.filter(e => e.t === 'web_land');
  assert.equal(landings.length, 2);
  assert.equal(landings.filter(e => e.burning).length, 1);
  assert.ok(shots.every(shot => !shot.active));
});

test('a boss venom web still travels straight without landing or applying magma effects', () => {
  const { scene } = encounter(1);
  const venom = new Projectile(scene, 'magma_web', false, 280, 408, 30, -260, 0, 14, 1700, false, 55);
  venom.inflictsPoison = true;
  venom.update(1, undefined, undefined, () => assert.fail('venom triggered cast-net landing'));
  assert.equal(venom.active, true);
  assert.deepEqual([venom.x, venom.groundY, venom.z], [20, 463, 30]);
  assert.deepEqual([venom.inflictsBurn, venom.inflictsSlow], [false, false]);
});

test('interrupting a charged spider leaves no web or launch effect', () => {
  const { spider, advance, events, shots } = encounter(1);
  spider.attackCooldown = 0;
  advance(450);
  assert.equal(spider.getSpellPose().kind, 'web');
  spider.applyStun(600);
  advance(300);
  assert.equal(spider.getSpellPose(), undefined);
  assert.equal(shots.length, 0);
  assert.equal(events.length, 0);
});
