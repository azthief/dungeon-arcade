import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { BONE_ROCK, boneHits, cryptView, bonePath, placeCryptBrazier } } = await runnerImport('./src/systems/Catacombs.ts');
const { module: { STAGE_2A_DEF: stage, STAGE_1_DEF: cathedral } } = await runnerImport('./src/data/stages.ts');
const { module: { routeOptions, routeWave } } = await runnerImport('./src/systems/StageRoute.ts');
const { module: { routeFixtures } } = await runnerImport('./src/systems/RouteEncounter.ts');
const { module: { inStrikeRange } } = await runnerImport('./src/systems/EnemyTactics.ts');
const { module: { CLASS_LIST } } = await runnerImport('./src/data/classes.ts');

const hero = { alive: true, x: 420, groundY: 408, z: 0, equippedWeaponId: 'iron_default' };

test('the first stage reserves both bells for the two tower rooms', () => {
  assert.ok(!cathedral.gimmicks.some(g => g.type === 'cathedral_bell'));
  for (const [choice, route] of routeOptions(cathedral, 2).entries()) {
    const rooms = [2, 3].map(i => routeWave(cathedral, i, { next: 2, choice }));
    const bells = routeFixtures(route.kind, rooms[0].lockMinX).filter(g => g.type === 'cathedral_bell');
    assert.equal(bells.length, route.kind === 'bells' ? 2 : 0);
    if (route.kind === 'bells') for (const room of rooms) {
      assert.equal(bells.filter(g => g.x > room.lockMinX && g.x < room.lockMaxX).length, 1);
    }
  }
});

test('every crypt layout puts reachable, unobstructed flames opposite the entrance, including the reversed room and boss', () => {
  const original = structuredClone(stage.gimmicks);
  const locations = stage.waves.map(() => new Set());
  for (let roll = 0; roll < 160; ++roll) {
    const lights = stage.gimmicks.map(g => ({ ...placeCryptBrazier(stage, g, () => roll / 160), activated: false }));
    for (const [i, w] of stage.waves.entries()) {
      const { x, groundY } = lights[i];
      const reverse = !w.isBoss && routeOptions(stage, i).some(p => p.reverse);
      const inset = reverse ? x - w.lockMinX : w.lockMaxX - x;
      assert.ok(inset >= 100 && inset <= 220 && groundY >= 340 && groundY <= 470, 'wave ' + w.id);
      for (const item of [...stage.props, ...stage.hazards]) {
        assert.ok(Math.abs(item.x - x) >= 90 || Math.abs(item.groundY - groundY) >= 65);
      }
      assert.ok(stage.secretDoors.every(d => Math.abs(d.x - x) >= 95));
      assert.equal(cryptView(lights, hero, w.lockMinX, w.lockMaxX).brazierX, x);
      lights[i].activated = true;
      assert.equal(cryptView(lights, hero, w.lockMinX, w.lockMaxX), undefined);
      locations[i].add(x + ',' + groundY);
    }
  }
  assert.ok(locations.every(set => set.size > 20));
  assert.deepEqual(stage.gimmicks, original);
});

test('each local light stays on its hero at the edges and a shared flame lights the room for both', () => {
  const braziers = stage.gimmicks.filter(g => g.type === 'soul_brazier').map(g => ({ ...g, activated: false }));
  assert.equal(braziers.length, stage.waves.length);
  for (const [i, wave] of stage.waves.entries()) {
    const { lockMinX: left, lockMaxX: right } = wave;
    const view = x => cryptView(braziers, { ...hero, x: left + x }, left, right);
    for (const x of [28, 480, 935]) {
      assert.deepEqual(view(x), { x: left + x, y: 354, radius: 240, brazierX: braziers[i].x });
    }
    braziers[i].activated = true;
    assert.equal(view(28), undefined);
    assert.equal(view(935), undefined);
  }
  assert.equal(cryptView([], hero, 0, 960), undefined);
});

test('the light tracks jumps and depth, and only an equipped flame weapon increases its radius by half', () => {
  const braziers = [{ x: 424, activated: false }];
  const light = player => cryptView(braziers, player, 110, 1070);
  const carrying = { ...hero, ownedWeapons: ['iron_default', 'crimson_flame'] };
  const flame = { ...carrying, equippedWeaponId: 'crimson_flame', groundY: 358, z: 74 };
  assert.equal(light(flame).y, light(hero).y - 50 - 74);
  assert.equal(light(flame).radius, light(carrying).radius * 1.5);
  for (const id of ['iron_default', 'silver_storm', 'eclipse_relic']) {
    assert.equal(light({ ...flame, equippedWeaponId: id }).radius, 240);
  }
  braziers[0].activated = true;
  assert.equal(light(flame), undefined);
});

test('the rolling heap may enter from either side at arbitrary playable depths', () => {
  const choose = (...samples) => bonePath(() => samples.shift());
  assert.deepEqual(choose(0, 0), { dir: -1, y: 334 });
  assert.deepEqual(choose(0.99, 0.9999), { dir: 1, y: 472 });
  assert.deepEqual(choose(0.99, 0.5), { dir: 1, y: 403 });
});

test('the enlarged stone covers its indicated lane but every normal jump can still clear it', () => {
  const stone = { x: 420, y: 408 };
  assert.equal(BONE_ROCK.diameter, 132);
  assert.ok(boneHits(stone, { ...hero, x: 485 }));
  assert.ok(!boneHits(stone, { ...hero, x: 487 }));
  assert.ok(boneHits(stone, { ...hero, groundY: 455 }));
  assert.ok(!boneHits(stone, { ...hero, groundY: 457 }));
  assert.ok(!boneHits(stone, { ...hero, groundY: 455, x: 485 }));
  for (const { id, stats: { jumpVelocity: v, gravity: g } } of CLASS_LIST) {
    for (let frame = -12; frame <= 12; frame++) {
      const t = v / g + frame / 60;
      const z = v * t - g * t * t / 2;
      const x = hero.x + BONE_ROCK.speed * frame / 60;
      assert.ok(!boneHits({ ...stone, x }, { ...hero, z }), id + ' jump frame ' + frame);
    }
  }
});

test('bone strikes bypass both shield and perfect guard exactly once per crossing on both routes', async () => {
  const config = {
    resolve: { alias: { phaser: 'virtual:phaser' } },
    plugins: [{
      name: 'headless-rockfall',
      resolveId(id) { if (id === 'virtual:phaser') return '\0' + id; },
      load(id) {
        if (id === '\0virtual:phaser') return `export default {
          Math: { Clamp: (v, lo, hi) => Math.min(hi, Math.max(v, lo)), Linear: (a,b,t) => a+(b-a)*t },
          BlendModes: { ADD: 1 }
        }`;
      },
    }],
  };
  const { module: { StageDynamicEventController } } = await runnerImport('./src/entities/StageGimmick.ts', config);
  const { module: { Player } } = await runnerImport('./src/entities/Player.ts', config);
  globalThis.window = {};
  for (const mechanic of ['none', 'catacombs_darkness']) {
    const draw = new Proxy({}, { get: () => () => draw });
    const scene = { add: draw, scale: { width: 960 }, time: { now: 500 },
      anims: { exists: () => false }, textures: { exists: () => true } };
    const players = [0, 500].map(guardStartTime => {
      const p = new Player(scene, CLASS_LIST.find(c => c.id === 'paladin'), 480, 408, {
        onParryCounter() { assert.fail('shield counter triggered'); },
      });
      return Object.assign(p, { guardStartTime, guarding: true, facing: -1 });
    });
    const hits = [];
    const cb = {
      onBanner() {},
      onHitPlayer(p, damage, x, knock, launch, magic, unblockable) {
        assert.ok(p.canGuard(x, magic));
        hits.push(p.takeDamage(damage, x, knock, launch, magic, unblockable));
      },
    };
    const room = new StageDynamicEventController(scene, mechanic);
    room.setWaveEvent('rolling_bones', 0, 960, cb);
    room.boneWarning = { dir: 1, y: 408 };
    room.boneWarningTimerMs = 1;
    for (let i = 0; i < 120; i++) room.update(1 / 60, players, [], [], 0, 960, false, players[0], cb);
    assert.deepEqual(hits, ['hit', 'hit']);
    assert.ok(players.every(p => p.hp === p.maxHp - 16));
    room.destroy();
  }
});

test('catacomb giants sweep a wider lane and smash farther straight ahead', () => {
  assert.deepEqual(stage.waves.filter(w => w.spawns.some(s => s.type === 'giant_skeleton')).map(w => w.id), [3, 4]);
  for (const facing of [-1, 1]) {
    const attacker = { x: 450, groundY: 400, facing };
    const hit = (variant, dx, dy, z = 0) => inStrikeRange(
      'giant_skeleton', variant, false, 98, attacker, attacker.x,
      { x: attacker.x + dx * facing, groundY: attacker.groundY + dy, z }
    );
    assert.ok(hit('melee', 98, 42));
    assert.ok(!hit('heavy_slam', 98, 42));
    assert.ok(!hit('melee', 122, 5));
    assert.ok(hit('heavy_slam', 122, 5));
    for (const variant of ['melee', 'heavy_slam']) {
      assert.ok(!hit(variant, -48, 0));
      assert.ok(!hit(variant, 50, 0, 60));
    }
  }
});
