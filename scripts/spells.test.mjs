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
  module: { animateSpell },
} = await runnerImport('./src/graphics/fx/SpellEffects.ts', renderer);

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
    if (style === 'gale_lightning') continue;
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
