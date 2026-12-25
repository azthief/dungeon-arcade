import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { frames },
} = await runnerImport('./src/graphics/fx/SpellFrames.ts');
const {
  module: { strikes, drawStrikeWarning },
} = await runnerImport('./src/graphics/fx/Strike.ts');
const renderer = {
  resolve: { alias: { phaser: 'virtual:effects' } },
  plugins: [
    {
      name: 'spell-renderer',
      resolveId(id) {
        if (id === 'virtual:effects') return '\0' + id;
      },
      load(id) {
        if (id === '\0virtual:effects') return 'export default {BlendModes:{ADD:1}}';
      },
    },
  ],
};
const {
  module: { boltPath },
} = await runnerImport('./src/graphics/fx/Lightning.ts', renderer);
const {
  module: { createArc },
} = await runnerImport('./src/graphics/fx/Discharge.ts', renderer);
const {
  module: { animateSpell, electricBurst, pillar },
} = await runnerImport('./src/graphics/fx/SpellEffects.ts', renderer);
const {
  module: { showBossImpact, showRockfallImpact },
} = await runnerImport('./src/graphics/fx/BossImpacts.ts', renderer);
const {
  module: {
    showBloodDrainStream,
    showDustWisps,
    showEnemySlash,
    showFrostNova,
    showHitSparks,
    showMeteorImpact,
    showProjectileImpact,
    showTrapVolley,
    showWeaponSlash,
  },
} = await runnerImport('./src/graphics/fx/CombatFx.ts', renderer);
const {
  module: { drawWardDome },
} = await runnerImport('./src/graphics/WardAura.ts', renderer);
const {
  module: { showImpact },
} = await runnerImport('./src/graphics/Impact.ts', renderer);
const {
  module: { FurnaceTrap, ventFrames },
} = await runnerImport('./src/graphics/fx/FurnaceTrap.ts', renderer);

test('each furnace sheet has six alpha frames and every jet stops on suppression', () => {
  for (const key of ['vent_fire', 'vent_magma']) {
    const data = readFileSync('public/assets/fixtures/' + key + '.webp');
    assert.ok(data[20] & 16, key);
    assert.equal(data.readUIntLE(24, 3) + 1, 3 * ventFrames.frameWidth);
    assert.equal(data.readUIntLE(27, 3) + 1, 2 * ventFrames.frameHeight);
  }
  for (const type of ['flame_vent', 'lava_geyser', 'molten_slag']) {
    const live = new Set(), frames = new Set();
    const scene = { textures: { exists: () => true }, add: { image(x, y, key) {
      const image = new Proxy({
        key, visible: true,
        setVisible(v) { this.visible = v; return this; },
        setFrame(i) { frames.add(i); return this; },
        destroy() { assert.ok(live.delete(this)); },
      }, { get: (o, k) => o[k] ?? (() => image) });
      live.add(image);
      return image;
    } } };
    const g = new Proxy({}, { get: () => () => g });
    const trap = new FurnaceTrap(scene, type, 400, 370, 50, 22);
    const key = type === 'flame_vent' ? 'vent_fire' : 'vent_magma';
    const jets = [...live].filter(image => image.key === key);
    assert.equal(jets.length, 3);
    assert.ok([...live].every(image => !image.visible));
    trap.warn(g, g, 0.7);
    assert.ok(jets.every(image => image.visible));
    for (let i = 0; i < 40; i++) trap.erupt(g, g, i / 40);
    assert.deepEqual(frames, new Set([0, 1, 2, 3, 4, 5]));
    trap.hide();
    assert.ok([...live].every(image => !image.visible));
    trap.destroy();
    assert.equal(live.size, 0);
  }
});

test('spell frames are separate, in bounds and shipped with alpha', () => {
  const atlas = new Map();
  for (const [name, [page, x, y, w, h]] of Object.entries(frames)) {
    if (!atlas.has(page)) {
      const data = readFileSync('public/assets/spells/' + page + '.webp');
      assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X', page);
      assert.equal(data.readUInt32LE(4) + 8, data.length, page);
      assert.ok(data[20] & 16, page);
      atlas.set(page, { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1, boxes: [] });
    }
    const { width, height, boxes } = atlas.get(page);
    assert.ok(w > 0 && h > 0 && x > 0 && y > 0 && x + w < width && y + h < height, name);
    for (const [l, t, r, b] of boxes) assert.ok(x + w <= l || x >= r || y + h <= t || y >= b, name);
    boxes.push([x, y, x + w, y + h]);
  }
  assert.equal(Object.keys(frames).length, 19);
  assert.equal(atlas.size, 4);
  for (const effect of Object.values(strikes)) assert.ok(effect.art in frames);
});

test('lightning keeps both hit positions and changes only the branches between them', () => {
  const a = [133, 341],
    b = [416, 318];
  const path = boltPath(a, b, 4);
  assert.deepEqual(path[0], a);
  assert.deepEqual(path.at(-1), b);
  assert.deepEqual(path, boltPath(a, b, 4));
  assert.notDeepEqual(path, boltPath(a, b, 5));
  assert.ok(boltPath(a, a, 2).flat().every(Number.isFinite));
  assert.ok(boltPath(a, [6000, 348], 3).length <= 33);
});

test('each discharge layer stays attached through the return stroke and fades at expiry', () => {
  const scene = {
    textures: { exists: () => true },
    add: {
      image(x, y) {
        return {
          x, y,
          setName() { return this; },
          setDepth() { return this; },
          setTint() { return this; },
          setBlendMode() { return this; },
          setOrigin(_, inset) { this.inset = inset; return this; },
          setDisplaySize(_, height) { this.height = height; return this; },
          setRotation(angle) { this.angle = angle; return this; },
          setAlpha(alpha) { this.alpha = alpha; return this; },
        };
      },
    },
  };
  for (const target of [[340, 421], [520, 332], [100, 104], [340, 170]]) {
    const arc = createArc(scene, [340, 170], target, 0x865bff, 0xffffff, 380, 'spell:chain');
    for (const p of [0, 0.17, 0.33, 0.92, 1]) {
      arc.render(p);
      for (const layer of arc.layers) {
        const d = layer.height * (1 - 2 * layer.inset);
        assert.ok(Math.abs(layer.x - d * Math.sin(layer.angle) - target[0]) < 1e-6);
        assert.ok(Math.abs(layer.y + d * Math.cos(layer.angle) - target[1]) < 1e-6);
        assert.ok(layer.alpha >= 0 && layer.alpha <= 1);
        if (p === 1) assert.equal(layer.alpha, 0);
      }
    }
  }
});

test('the rune contracts inside the original warning area for ground strikes', () => {
  const marks = [];
  const g = new Proxy(
    {},
    {
      get(_, key) {
        return (...args) => {
          if (key === 'strokeEllipse') marks.push(args);
          return g;
        };
      },
    }
  );
  for (const style of Object.keys(strikes)) {
    if (style === 'gale_lightning' || style === 'fire_blast') continue;
    let last = Infinity;
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      marks.length = 0;
      drawStrikeWarning(g, { style, x: 700, groundY: 370, radiusX: 60, radiusY: 40 }, progress);
      assert.deepEqual(marks[1], [700, 370, 120, 54]);
      assert.ok(marks[2][2] < last);
      last = marks[2][2];
    }
  }
});

test('the explosive chest marks its full damage area and burns both fuse ends to the centre', async () => {
  const { module: { CHEST_TRAPS } } = await runnerImport('./src/systems/TrapAndThief.ts');
  const target = { style: 'fire_blast', ...CHEST_TRAPS.fire_blast, x: 400, groundY: 380 };
  const boxes = [], sparks = [];
  const g = new Proxy({}, {
    get(_, key) {
      return (...args) => {
        if (key === 'strokeRoundedRect') boxes.push(args.slice(0, 4));
        if (key === 'fillCircle' && args[2] === 6) sparks.push(args[0]);
        return g;
      };
    },
  });
  for (const p of [0, 0.5, 1]) {
    boxes.length = sparks.length = 0;
    drawStrikeWarning(g, target, p);
    assert.deepEqual(boxes[0], [288, 328, 224, 104]);
    const left = 296 + 104 * p, right = 504 - 104 * p;
    assert.deepEqual(sparks, [left, left, right, right]);
  }
  assert.equal(strikes.fire_blast.art, 'whirlwind');
  assert.equal(strikes.molten_drop.art, 'magma');
});

test('Vesper telegraphs gale lightning above the target without drawing a floor marker', () => {
  const target = { style: 'gale_lightning', x: 700, groundY: 370, radiusX: 60, radiusY: 40 };
  const points = [];
  const g = {
    clear() { points.length = 0; },
    lineStyle() { return this; },
    beginPath() { return this; },
    moveTo(x, y) { points.push([x, y]); return this; },
    lineTo(x, y) { points.push([x, y]); return this; },
    strokePath() { return this; },
  };
  let lastY = -Infinity;
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    drawStrikeWarning(g, target, progress);
    const [x, y] = points.reduce((a, b) => a[1] > b[1] ? a : b);
    assert.equal(x, target.x);
    assert.ok(y > lastY && y < target.groundY);
    lastY = y;
  }
});

test('transient effect layers are drawn immediately, advance on the scene clock and expire together', () => {
  let timer;
  const scene = {
    tweens: {
      addCounter(config) {
        timer = config;
      },
    },
  };
  const calls = [];
  const layers = ['halo', 'flare'].map((name) => ({ destroy: () => calls.push(name) }));
  animateSpell(scene, 440, layers, (p) => calls.push(p));
  assert.equal(timer.duration, 440);
  assert.deepEqual(calls, [0]);
  timer.onUpdate({ getValue: () => 0.62 });
  timer.onComplete();
  assert.deepEqual(calls, [0, 0.62, 'halo', 'flare']);
});

test('every signature boss impact and falling rock effect cleans up all layers on completion', () => {
  const timers = [];
  const live = new Set();
  const makeObj = () => {
    const obj = {
      destroy() {
        assert.ok(live.delete(proxy), 'destroyed twice');
      },
    };
    const proxy = new Proxy(obj, { get: (target, key) => target[key] ?? (() => proxy) });
    live.add(proxy);
    return proxy;
  };
  const scene = {
    textures: { exists: () => true },
    add: { image: makeObj, graphics: makeObj },
    cameras: { main: { shake() {} } },
    tweens: { addCounter(config) { timers.push(config); } },
  };
  const kinds = [
    'eclipse_nova', 'teleport_burst', 'fist_slam', 'tail_slam',
    'blood_dive', 'stone_shatter', 'roar_wave', 'earth_slam', 'flame_jet', 'lich_volley',
    'ossian_barrage', 'ossian_warp', 'carmilla_wave', 'ignis_wave', 'ignis_orb',
  ];
  for (const kind of kinds) {
    const before = live.size;
    showBossImpact(scene, { t: 'boss_fx', kind, x: 480, y: 400, facing: -1 });
    assert.ok(live.size > before, kind + ' creates a visible effect');
  }
  showBossImpact(scene, { t: 'boss_fx', kind: 'blood_dive', x: 480, y: 400, z: 16 });
  showBossImpact(scene, { t: 'boss_fx', kind: 'ignis_wave', x: 480, y: 444, z: 10, vent: { x: 498, y: 354 } });
  showBossImpact(scene, { t: 'boss_fx', kind: 'ignis_orb', x: 480, y: 408, z: 44, facing: -1, orbFan: 5 });
  for (const [slash, z, facing] of [['wave', 30, -1], ['heavy', 24, 1]]) {
    const before = live.size;
    showBossImpact(scene, { t: 'boss_fx', kind: 'ashvael_slash', slash, x: 480, y: 400, z, facing });
    assert.ok(live.size > before, 'Ashvael ' + slash + ' creates a visible effect');
  }
  showRockfallImpact(scene, 510, 410, 56, 520);
  assert.ok(timers.length >= kinds.length + 1);
  // Step through mid-frame (triggering rockfall shatter) and complete all tweens.
  for (let pass = 0; pass < 3; pass++) {
    for (const timer of timers.splice(0)) {
      timer.onUpdate({ getValue: () => 0.15 });
      timer.onUpdate({ getValue: () => 0.55 });
      timer.onUpdate({ getValue: () => 1 });
      timer.onComplete();
    }
  }
  assert.equal(live.size, 0);
});

test('all CombatFx, Impact, electricBurst, and pillar variants clean up every layer without leaks', () => {
  const timers = [];
  const live = new Set();
  const makeObj = () => {
    const obj = {
      frame: { width: 128, height: 256 },
      destroy() {
        assert.ok(live.delete(proxy), 'destroyed twice');
      },
    };
    const proxy = new Proxy(obj, { get: (target, key) => target[key] ?? (() => proxy) });
    live.add(proxy);
    return proxy;
  };
  const scene = {
    textures: { exists: () => true },
    add: { image: makeObj, graphics: makeObj },
    cameras: { main: { shake() {} } },
    tweens: { addCounter(config) { timers.push(config); } },
  };

  showHitSparks(scene, 300, 320, 0xffe08a, 10);
  showTrapVolley(scene, { t: 'trap_volley', x: 450, gy: 400 });
  showDustWisps(scene, 300, 410, 1, 5, true);
  showDustWisps(scene, 300, 410, -1, 5, false);
  for (const kind of [
    'storm_bolt', 'silver_bolt', 'magma_orb', 'lava_wave', 'boss_shockwave',
    'magma_web', 'blood_wave', 'eclipse_slash', 'cursed_coin', 'soul_orb',
    'holy_orb', 'war_hammer', 'dagger', 'trap_arrow',
  ]) {
    showProjectileImpact(scene, kind, 400, 350, kind === 'magma_web');
  }
  for (const style of ['combo', 'combo1', 'combo2', 'heavy', 'thrust', 'stun', 'launcher']) {
    showWeaponSlash(scene, 320, 400, 0, 1, style === 'heavy' ? 'silver_storm' : 'crimson_flame', style, 'paladin');
  }
  for (const style of ['blade', 'claw', 'heavy', 'bite']) {
    showEnemySlash(scene, 500, 400, 0, -1, style, 0xff3b52, 1.1);
  }
  showFrostNova(scene, 360, 405, 172, 88);
  showBloodDrainStream(scene, 320, 360, 620, 330);
  showMeteorImpact(scene, 480, 400, 135, 0xffefaf, 0xff4c12, 660);
  electricBurst(scene, 420, 360, 96, 0x38d4ff);
  pillar(scene, 450, 410, 72, 0xffe48e, 0xff4c12, 420, 'molten_drop');
  pillar(scene, 450, 410, 56, 0xfff7ae, 0xff5812, 350, 'fire_blast');
  pillar(scene, 450, 410, 72, 0xffa6b8, 0xd81442, 420, 'blood_drain');
  pillar(scene, 450, 410, 72, 0xffefaf, 0xff4c12, 660, 'eclipse_meteor');
  for (const kind of ['block', 'light', 'combo', 'heavy', 'finish']) {
    showImpact(scene, { x: 400, y: 360, dir: 1, angle: 12, color: 0xffe08a, kind });
  }
  const wardGfx = makeObj();
  drawWardDome(wardGfx, 320, 405, 0, 1.25, 1);
  wardGfx.destroy();

  assert.ok(timers.length >= 30);
  for (let pass = 0; pass < 4; pass++) {
    for (const timer of timers.splice(0)) {
      timer.onUpdate({ getValue: () => 0.12 });
      timer.onUpdate({ getValue: () => 0.45 });
      timer.onUpdate({ getValue: () => 0.85 });
      timer.onUpdate({ getValue: () => 1 });
      timer.onComplete();
    }
  }
  assert.equal(live.size, 0);
});
