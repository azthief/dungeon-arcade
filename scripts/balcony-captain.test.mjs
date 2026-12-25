import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: { Enemy } } = await runnerImport('./src/entities/Enemy.ts', {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'captain-headless',
    resolveId(id) { if (id === 'virtual:phaser') return '\0' + id; },
    load(id) {
      if (id === '\0virtual:phaser') return 'export default { Math: { Clamp: (x,a,b) => Math.max(a,Math.min(x,b)) } }';
    },
  }],
});
const { module: { RouteEncounter } } = await runnerImport('./src/systems/RouteEncounter.ts');
globalThis.window = {};

function duel(promote = true) {
  const draw = new Proxy({ active: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
  const scene = {
    add: draw, textures: { exists: () => false }, anims: { exists: () => false }, time: { now: 0 },
  };
  const hero = { x: 520, groundY: 400, z: 0, alive: true, hurtTimer: 0, knockdownTimer: 0, isKnockedDown: () => false };
  const hits = [];
  const knight = new Enemy(scene, 'mirror_knight', 440, 400, {
    onEnemyMeleeHit(e, damage) {
      if (!e.canHitHero(hero)) return false;
      hits.push(damage);
      return true;
    },
  });
  knight.magic.sync = knight.spawnFootDustPuff = knight.spawnMotionAfterimage = () => {};
  if (promote) knight.promoteCaptain();
  knight.enterFormation(hero.x, 'stage2b');
  const room = new RouteEncounter('captain', 20, 980);
  const tick = (ms = 10) => {
    for (let i = 0; i < ms; i += 10) knight.updateEnemy(Math.min(10, ms - i) / 1000, hero, 20, 980);
    room.update(ms, [hero], [knight], {});
    return room.cues[0]?.stance;
  };
  return { knight, hero, hits, tick };
}

test('only a promoted balcony knight doubles its scaled HP, once', () => {
  const { knight, tick } = duel(false);
  assert.equal(knight.maxHp, 96);
  assert.equal(tick(), undefined);
  assert.equal(knight.tryCaptainGuard(-1, 0), false);
  knight.maxHp = knight.hp = knight.trailHp = 125;
  knight.promoteCaptain();
  knight.promoteCaptain();
  assert.deepEqual([knight.maxHp, knight.hp, knight.trailHp], [250, 250, 250]);
});

test('catching a frontal blow signals and delivers a single guardable riposte on a fixed timer', () => {
  const { knight, hits, tick } = duel();
  assert.equal(tick(), 'guard');
  assert.equal(knight.tryCaptainGuard(-1, 0), true);
  assert.equal(knight.getStrikeCueMs(), 440);
  assert.equal(tick(200), 'counter');
  assert.equal(knight.tryCaptainGuard(-1, 0), true);
  assert.equal(knight.getStrikeCueMs(), 240);
  tick(230);
  assert.deepEqual(hits, []);
  tick(10);
  assert.deepEqual(hits, [20]);
  assert.ok(knight.x > 440);
  assert.equal(tick(400), undefined);
  assert.equal(knight.tryCaptainGuard(-1, 0), false);
  assert.equal(knight.hp, 192);
});

test('a missed guard has a punish window and does not rearm until the next cycle', () => {
  const { knight, hero, tick, hits } = duel();
  tick();
  assert.equal(tick(900), undefined);
  assert.equal(knight.tryCaptainGuard(-1, 0), false);
  tick(350);
  assert.deepEqual(hits, []);
  hero.x = 555;
  assert.equal(tick(3540), undefined);
  assert.equal(tick(), 'guard');
});

test('the captain can be flanked, launched or stunned and never pivots to follow a dodge', () => {
  const dodge = duel();
  dodge.tick();
  assert.equal(dodge.knight.tryCaptainGuard(1, 0), false);
  assert.equal(dodge.knight.tryCaptainGuard(-1, 170), false);
  assert.equal(dodge.knight.tryCaptainGuard(-1, 0, 600), false);
  dodge.knight.tryCaptainGuard(-1, 0);
  dodge.hero.x = 390;
  dodge.tick(600);
  assert.equal(dodge.knight.facing, 1);
  assert.deepEqual(dodge.hits, []);
  const stagger = duel();
  stagger.tick();
  stagger.knight.tryCaptainGuard(-1, 0);
  stagger.knight.applyStun(900);
  assert.equal(stagger.tick(600), undefined);
  assert.deepEqual(stagger.hits, []);
});
