import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

// Exercise the production effects with preloaded textures and a display list
// that records resource lifetimes without requiring WebGL or a DOM in CI.
const {
  module: { HolyFirePool, Projectile, SanctuaryZone },
} = await runnerImport('./src/entities/Projectile.ts', {
  resolve: { alias: { phaser: 'virtual:renderer' } },
  plugins: [
    {
      name: 'headless-projectiles',
      resolveId(id) {
        if (id === 'virtual:renderer') return '\0renderer';
      },
      load(id) {
        if (id === '\0renderer') return 'export default {}';
      },
    },
  ],
});

function fixture() {
  const live = new Set();
  function image(x, y, key, frame) {
    const object = {
      scene,
      key,
      frame: { name: frame },
      setTexture(k) {
        this.key = k;
        return this;
      },
      setFrame(n) {
        this.frame.name = n;
        return this;
      },
      setFlipX(left) {
        this.left = left;
        return this;
      },
      destroy() {
        assert.ok(live.delete(this), 'destroyed twice');
      },
    };
    const sprite = new Proxy(object, { get: (target, field) => target[field] ?? (() => sprite) });
    live.add(sprite);
    return sprite;
  }
  const scene = { textures: { exists: () => true }, add: { image, sprite: image } };
  return { scene, live };
}

test('a mirror sends an aerial bolt back through the original firing point at the launch height', () => {
  const { scene, live } = fixture();
  for (const dir of [-1, 1]) {
    const shot = new Projectile(scene, 'silver_bolt', true, 310, 420, 142, dir * 540, -275, 12, 1000, true, 28);
    shot.update(0.25);
    shot.reflect({ x: 250, groundY: 400 }, true);
    assert.equal(shot.fromPlayer, false);
    assert.equal(shot.reflected, true);
    assert.deepEqual([shot.vx, shot.vy, shot.vz], [-dir * 540, -28, 275]);
    shot.update(0.25);
    assert.deepEqual([shot.x, shot.groundY, shot.z, shot.sprite.left], [310, 420, 142, dir > 0]);
    assert.equal(shot.overlapsHeroHeight(122, 112), true);
    assert.equal(shot.overlapsHeroHeight(0, 112), false);
    shot.update(1.6);
    assert.equal(shot.active, false);
    shot.destroy();
  }
  assert.equal(live.size, 0);
});

test('a guarded crimson knight still redirects a bolt toward the grounded shooter', () => {
  const { scene } = fixture();
  const shot = new Projectile(scene, 'silver_bolt', true, 210, 420, 50, 540, -260, 12);
  shot.reflect({ x: 110, groundY: 420 }, false);
  assert.deepEqual([shot.vx, shot.vz, shot.z], [-560, 0, 30]);
  assert.equal(shot.overlapsHeroHeight(0, 112), true);
  shot.destroy();
});

test('poison changes both web layers together, then destruction clears the shadow and trail', () => {
  const { scene, live } = fixture();
  const web = new Projectile(scene, 'magma_web', false, 280, 408, 30, -260, 0, 14);
  assert.equal(web.inflictsBurn, true);
  assert.equal(web.inflictsSlow, true);
  const count = () => [...live].filter((s) => s.key === 'fx_missile_venom_web').length;
  assert.equal(count(), 0);
  web.inflictsPoison = true;
  assert.equal(web.inflictsBurn, false);
  assert.equal(web.inflictsSlow, false);
  web.update(1 / 60);
  assert.equal(count(), 2);
  web.destroy();
  assert.equal(live.size, 0);
});

test('holy water cleanses only grounded heroes touching the visible ellipse until expiry', () => {
  const { scene } = fixture();
  const pool = new HolyFirePool(scene, 210, 412);
  const hero = { x: 210, groundY: 412, z: 0 };
  assert.equal(pool.touchesGround(hero), true);
  assert.equal(pool.touchesGround({ ...hero, z: 40 }), false);
  assert.equal(pool.touchesGround({ ...hero, x: 278 }), true);
  assert.equal(pool.touchesGround({ ...hero, x: 278, groundY: 440 }), false);
  pool.update(3.5, () => assert.fail('expired pool dealt damage'));
  assert.equal(pool.touchesGround(hero), false);
});

test('holy fire and sanctuary retain their footprints, tick intervals and 3.5-second expiry', () => {
  const { scene, live } = fixture();
  const pool = new HolyFirePool(scene, 210, 412);
  const ward = new SanctuaryZone(scene, 290, 409, 14);
  assert.equal(ward.containsPoint(416, 409), true);
  assert.equal(ward.containsPoint(290, 470), false);
  const ticks = [[], [], []];
  for (let ms = 10; ms <= 3500; ms += 10) {
    pool.update(0.01, (...bounds) => {
      assert.deepEqual(bounds, [210, 412, 68, 30]);
      ticks[0].push(ms);
    });
    ward.update(
      0.01,
      () => ticks[1].push(ms),
      () => ticks[2].push(ms)
    );
  }
  assert.deepEqual(
    ticks.map((times) => [times[0], times[1] - times[0], times.length]),
    [
      [10, 280, 13],
      [10, 380, 10],
      [250, 500, 7],
    ]
  );
  assert.equal(pool.active || ward.active, false);
  assert.equal(live.size, 0);
});
