import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { addFilmMirrors, optimizeAssets } from './optimize-assets.mjs';

test('Render mirrors all six movies at the exact published revision and keeps local sources', async () => {
  const { videos } = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const original = structuredClone(videos);
  for (const rev of [undefined, '', 'main', 'a'.repeat(12)]) {
    addFilmMirrors({ videos }, rev);
    assert.deepEqual(videos, original);
  }
  const rev = 'a'.repeat(40);
  addFilmMirrors({ videos }, rev);
  const movies = [videos.opening, ...Object.values(videos.endings)];
  assert.equal(movies.length, 6);
  for (const movie of movies) {
    assert.equal(movie.streamPath, 'https://raw.githubusercontent.com/azthief/dungeon-arcade/' + rev + '/public/' + movie.path);
    delete movie.streamPath;
  }
  assert.deepEqual(videos, original);
});

test('production embeds WebP metadata, preserves combat poses and keeps fixed boss grids intact', async (t) => {
  await mkdir('.cache', { recursive: true });
  const dir = await mkdtemp('.cache/test-assets-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = (file) => join(dir, file);
  const manifest = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const fixture = {
    description: 'text </script> $&',
    portraits: { mage: manifest.portraits.mage },
    sprites: {
      hero_mage: manifest.sprites.hero_mage,
      enemy_skeleton: manifest.sprites.enemy_skeleton,
      enemy_malakor: manifest.sprites.enemy_malakor,
    },
    backgrounds: { stage1: manifest.backgrounds.stage1 },
    icons: {},
  };
  for (const name of ['portraits', 'sprites', 'backgrounds', 'spells', 'monsters', 'procession', 'level-up', 'fixtures']) {
    await mkdir(out('assets/' + name), { recursive: true });
  }
  for (const entry of [fixture.portraits.mage, ...Object.values(fixture.sprites), fixture.backgrounds.stage1]) {
    await copyFile(join('public', entry.path), out(entry.path));
  }
  await writeFile(out('assets/manifest.json'), JSON.stringify(fixture));
  await writeFile(out('index.html'), '<html><head></head><body></body></html>');
  for (const image of ['procession/mage.webp', 'level-up/mage.webp', 'monsters/ignis.webp', 'spells/crests.webp']) {
    await copyFile('public/assets/' + image, out('assets/' + image));
  }
  await optimizeAssets('0123456789ab').writeBundle({ dir });
  const html = await readFile(out('index.html'), 'utf8');
  assert.ok(html.includes('<link rel="preload" as="image" href="./assets/procession/mage.webp?v=0123456789ab">'));
  assert.ok(!html.includes('rel="preload" as="image" href="./assets/level-up/'));
  const pose = await sharp(out('assets/level-up/mage.webp')).metadata();
  assert.deepEqual([pose.height, pose.hasAlpha], [1080, true]);
  assert.ok(!html.includes('rel="preload" as="image" href="./assets/sprites/'));
  const packed = JSON.parse(await readFile(out('assets/manifest.json'), 'utf8'));
  const embedded = html.match(/<script id="game-manifest" type="application\/json">([^<]*)<\/script>\s*<\/head>/);
  assert.ok(embedded);
  assert.deepEqual(JSON.parse(embedded[1]), packed);
  assert.equal(packed.description, fixture.description);
  assert.equal(packed.portraits.mage.path, 'assets/portraits/mage.webp');
  assert.equal(packed.backgrounds.stage1.path, 'assets/backgrounds/bg_stage1.webp');
  const thumb = await sharp(out(packed.backgrounds.stage1.thumbnail)).metadata();
  assert.deepEqual([thumb.width, thumb.height], [192, 112]);

  for (const [key, source] of Object.entries(fixture.sprites)) {
    const entry = packed.sprites[key];
    const original = await readFile(join('public', source.path));
    const atlas = await readFile(out(entry.path));
    assert.ok(atlas.length < original.length / 2, key);
    assert.deepEqual(entry, {
      ...source, path: source.path.replace(/\.png$/, '.webp'),
      frameWidth: source.frameWidth / 2, frameHeight: source.targetHeight,
    });
    const full = await sharp(original).metadata();
    const meta = await sharp(atlas).metadata();
    assert.equal(meta.width / entry.frameWidth, full.width / source.frameWidth);
    assert.equal(meta.height / entry.frameHeight, full.height / source.frameHeight);
    const expected = await sharp(original).resize(meta.width, meta.height).extractChannel('alpha').raw().toBuffer();
    const actual = await sharp(atlas).extractChannel('alpha').raw().toBuffer();
    assert.ok(actual.equals(expected), key + ' lost transparency');
  }
  const fixed = await sharp(out('assets/monsters/ignis.webp')).metadata();
  assert.deepEqual([fixed.width, fixed.height], [1280, 1600]);
  const crest = await sharp(out('assets/spells/crests.webp')).metadata();
  assert.deepEqual([crest.width, crest.height, crest.hasAlpha], [768, 512, true]);
});
