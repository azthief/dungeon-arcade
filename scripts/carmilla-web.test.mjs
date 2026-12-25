import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { Projectile } } = await runnerImport('./src/entities/Projectile.ts', {
  resolve: { alias: { phaser: 'virtual:renderer' } },
  plugins: [{
    name: 'headless-nets',
    resolveId(id) { if (id === 'virtual:renderer') return '\0renderer'; },
    load(id) { if (id === '\0renderer') return 'export default {}'; },
  }],
});

function net(skin, x = 680, y = 459) {
  function image(px, py, key, frame) {
    const o = new Proxy({
      key, frame: { name: frame }, angle: 0,
      setFrame(n) { this.frame.name = n; return this; },
      setScale(sx, sy) { this.width = sx * 400; this.height = sy * 400; return this; },
      setRotation() { assert.fail('net rotated'); },
      setTexture() { assert.fail('lost the cast-net skin'); },
    }, { get: (target, field) => target[field] ?? (() => o) });
    return o;
  }
  const scene = { textures: { exists: () => true }, add: { image, sprite: image } };
  const p = new Projectile(scene, 'magma_web', false, 480, 370, 80, 0, 0, 16, 1500, false, 0, 1, skin);
  p.inflictsPoison = true;
  p.lobCarmillaWeb(x, y);
  return p;
}

const step = (p, dt) => p.update(dt, undefined, undefined, () => assert.fail('spawned a magma burst'));
const near = (n, expected) => assert.ok(Math.abs(n - expected) < 1e-6, `${n} vs ${expected}`);

test('both Carmilla nets arc to a locked point, open to 400px and survive the final collision frame', () => {
  for (const skin of ['carmilla_web', 'carmilla_snare']) {
    for (const [x, y] of [[480, 370], [90, 422], [800, 340]]) {
      const a = net(skin, x, y), b = net(skin, x, y);
      assert.equal(a.sprite.key, 'fx_missile_' + skin);
      assert.equal(a.inflictsBurn || a.inflictsSlow, false);
      assert.equal(a.webProgress, 0);
      assert.ok(a.sprite.width < 100);
      step(a, 0.475);
      for (let i = 0; i < 19; i++) step(b, 0.025);
      near(a.x, (480 + x) / 2);
      near(a.groundY, (370 + y) / 2);
      assert.ok(a.z > 150);
      for (const key of ['x', 'groundY', 'z', 'webProgress']) near(a[key], b[key]);
      assert.equal(a.webLanded, false);
      step(a, 0.63);
      for (let i = 0; i < 19; i++) step(b, 0.025);
      for (const p of [a, b]) {
        assert.deepEqual([p.x, p.groundY, p.z, p.webProgress, p.webLanded, p.active], [x, y, 0, 1, true, true]);
        assert.deepEqual([p.sprite.width, p.sprite.height, p.sprite.angle], [400, 180, 0]);
        p.destroy();
      }
    }
  }
});

test('the projected ellipse catches grounded heroes only on final descent and can be jumped', () => {
  const p = net('carmilla_web');
  const hit = (dx, dy, feet = 0) => p.overlapsCarmillaWeb(p.x + dx, p.groundY + dy, feet, 105);
  assert.equal(hit(0, 0), false);
  step(p, 0.45);
  assert.equal(hit(0, 0, 85), false);
  step(p, 0.45);
  assert.equal(p.webLanded, false);
  assert.equal(hit(0, 0), true);
  assert.equal(hit(0, 0, 55), false);
  // The moving centre is still left of the warning. Players just beyond its
  // near edge should already be safe, and the far edge is in danger.
  assert.equal(p.overlapsCarmillaWeb(479, 459, 0, 105), false);
  assert.equal(p.overlapsCarmillaWeb(880, 459, 0, 105), true);
  step(p, 0.05);
  for (const dir of [-1, 1]) {
    assert.equal(hit(200 * dir, 0), true);
    assert.equal(hit(0, 90 * dir), true);
    assert.equal(hit(201 * dir, 0), false);
    assert.equal(hit(0, 91 * dir), false);
    assert.equal(hit(165 * dir, 80), false);
  }
  assert.equal(hit(0, 0, 30), false);
  p.destroy();
  assert.equal(hit(0, 0), false);
});
