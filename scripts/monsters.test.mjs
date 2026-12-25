import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { layouts, bossFrame, vesperWingStroke },
} = await runnerImport('./src/graphics/boss/BossFrames.ts');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { sprites } = json('public/assets/manifest.json');
const gallery = ['weeping_statue', 'spore_mite', 'intellect_devourer'];
const regular = [
  ...gallery,
  'skeleton',
  'giant_skeleton',
  'cultist',
  'wraith',
  'ghoul',
  'shadow_thief',
  'crimson_knight',
  'mirror_knight',
  'blood_bat',
  'magma_spider',
  'fire_serpent',
  'flaming_sword',
  'hellhound',
];
const humanoids = ['malakor', 'carmilla', 'ashvael'];

test('every enemy animation and encounter form fits its deployed transparent atlas', () => {
  const ids = [...regular, ...humanoids, ...Object.keys(layouts)];
  assert.equal(new Set(ids).size, 32);
  let total = 0;
  for (const id of ids) {
    const config = json('scripts/monsters/' + id + '.json');
    const count = gallery.includes(id) || id === 'ignis' ? 4 : id === 'ghoul' ? 16 : regular.includes(id) ? 12 : humanoids.includes(id) ? 15 : 9;
    const frames = Array.from({ length: count }, (_, i) => i);
    const source = config.sheets.flatMap((page) => {
      assert.equal(page.frames.length, page.cols * page.rows, id);
      assert.ok(statSync('scripts/monsters/art/' + page.file).size > 0, id);
      return page.frames.filter((n) => n !== -1);
    });
    assert.deepEqual(
      source.sort((a, b) => a - b),
      frames,
      id
    );
    total += count;
    const path = 'assets/monsters/' + id + '.webp';
    const grid =
      layouts[id] ??
      (regular.includes(id)
        ? { width: 448, height: 320, feet: 292, columns: 4 }
        : { width: 640, height: 448, feet: 412, columns: 5 });
    if (config.grid) assert.deepEqual(config.grid, { ...grid, count }, id);
    if (!layouts[id]) {
      const sprite = sprites['enemy_' + id];
      assert.equal(sprite.enabled, true, id);
      assert.equal(sprite.path, path, id);
      assert.equal(sprite.defaultFacing, 1, id);
      assert.equal(sprite.visualHeight, config.height, id);
      assert.equal(sprite.frameWidth, grid.width, id);
      assert.equal(sprite.frameHeight, grid.height, id);
      assert.equal(sprite.targetHeight, grid.height / 2, id);
      assert.equal(Math.round(sprite.originY * grid.height), grid.feet, id);
      const indices = Object.values(sprite.animations).flatMap((a) => a.frames);
      assert.deepEqual(new Set(indices), new Set(frames), id);
    }
    // The extended WebP header stores the alpha flag and two 24-bit dimensions minus one.
    const file = readFileSync('public/' + path);
    assert.equal(file.toString('ascii', 0, 4), 'RIFF', id);
    assert.equal(file.readUInt32LE(4) + 8, file.length, id);
    assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8X', id);
    assert.ok(file[20] & 16, id);
    assert.equal(file.readUIntLE(24, 3) + 1, grid.width * grid.columns, id);
    assert.equal(file.readUIntLE(27, 3) + 1, grid.height * Math.ceil(count / grid.columns), id);
  }
  assert.equal(total, 329);
});

test('special forms show the attack, petrification and exposed core on the host and guest clocks', () => {
  const pose = (kind, state, extra = {}) => bossFrame({ kind, state, t: 0, phase: 1, flash: false, ...extra });
  for (const [kind, state, index] of [
    ['minotaur', 'bull_charge_windup', 4],
    ['minotaur', 'bull_charge', 5],
    ['mimic', 'tongue_lash', 5],
    ['mimic', 'swallow', 7],
    ['gargoyle', 'stone_guard', 7],
    ['gargoyle', 'stone_break', 7],
    ['gargoyle', 'sky_dive', 5],
    ['gargoyle', 'blood_cross', 6],
    ['cerberus', 'tri_breath', 6],
    ['griffin', 'storm_swoop', 5],
    ['chimera', 'abyss_blink_strike', 7],
    ['ossian', 'eyebeam_sweep', 4],
    ['lich', 'raise_dead', 4],
    ['lich', 'soul_volley', 5],
    ['lich', 'grave_curse', 6],
    ['lich', 'phase2_roar', 7],
    ['arachne', 'dash_slash', 5],
    ['vesper', 'breath_fire', 4],
    ['vesper', 'wing_rush', 5],
    ['vesper', 'wing_charge', 4],
    ['crimson_dragon', 'breath_windup', 3],
    ['crimson_dragon', 'breath_fire', 4],
    ['crimson_dragon', 'swoop_rush', 5],
    ['crimson_dragon', 'tail_slam', 6],
    ['crimson_dragon', 'phase2_roar', 7],
    ['crimson_dragon', 'landed_recover', 8],
    ['archdemon', 'chain_dash_rush', 8],
    ['ignis', 'idle', 0],
  ])
    assert.equal(pose(kind, state), index, kind + ' ' + state);
  assert.equal(pose('ignis', 'idle', { open: true }), 1);
  assert.equal(pose('lich', 'stalk', { drift: 'advance' }), 2);
  assert.equal(pose('lich', 'stalk', { drift: 'retreat' }), 3);
  assert.equal(pose('lich', 'stalk', { flash: true }), 8);
  assert.equal(pose('gargoyle', 'stone_guard', { azure: true, flash: true }), 7);
  assert.equal(pose('cerberus', 'hound_pounce', { moving: true }), 5);
  assert.equal(pose('arachne', 'stalk', { t: 0.15, moving: true }), 3);
  assert.equal(pose('arachne', 'stalk', { t: 0.3, moving: true }), 2);
  assert.equal(pose('vesper', 'hover_stalk', { flash: true }), 8);
  assert.equal(pose('archdemon', 'stalk', { flash: true, phase: 3 }), 7);
});

test('Vesper keeps the open jaw aligned as both wings repeat each downstroke', () => {
  const pose = { kind: 'vesper', state: 'wing_flap', phase: 1, t: 0, flash: false };
  for (let start = 0; start < 5000; start += 500) {
    const sample = elapsedMs => ({ ...pose, gale: { elapsedMs: start + elapsedMs } });
    assert.equal(vesperWingStroke(sample(0)), 0);
    assert.equal(vesperWingStroke(sample(150)), 1);
    assert.ok(vesperWingStroke(sample(425)) < 0.2);
    assert.equal(bossFrame(sample(150)), 4);
  }
});
