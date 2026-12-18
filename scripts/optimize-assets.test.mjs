import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { optimizeAssets } from './optimize-assets.mjs';

test('production embeds the WebP manifest safely and preserves sprite alpha and frame dimensions', async (t) => {
  await mkdir('.cache', { recursive: true });
  const dir = await mkdtemp('.cache/test-assets-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = (file) => join(dir, file);
  const manifest = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const fixture = {
    description: 'text </script> $&',
    portraits: { mage: manifest.portraits.mage },
    sprites: { hero_mage: manifest.sprites.hero_mage },
    backgrounds: { stage1: manifest.backgrounds.stage1 },
    icons: {},
  };
  for (const name of ['portraits', 'sprites', 'backgrounds', 'spells', 'monsters', 'procession', 'fixtures']) {
    await mkdir(out('assets/' + name), { recursive: true });
  }
  for (const entry of [fixture.portraits.mage, fixture.sprites.hero_mage, fixture.backgrounds.stage1]) {
    await copyFile(join('public', entry.path), out(entry.path));
  }
  await writeFile(out('assets/manifest.json'), JSON.stringify(fixture));
  await writeFile(out('index.html'), '<html><head></head><body></body></html>');
  await copyFile('public/assets/procession/mage.webp', out('assets/procession/mage.webp'));
  await optimizeAssets('0123456789ab').writeBundle({ dir });
  const html = await readFile(out('index.html'), 'utf8');
  assert.ok(html.includes('<link rel="preload" as="image" href="./assets/procession/mage.webp?v=0123456789ab">'));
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

  const original = await readFile(out(fixture.sprites.hero_mage.path));
  const atlas = await readFile(out(packed.sprites.hero_mage.path));
  assert.ok(atlas.length < original.length / 2);
  const meta = await sharp(atlas).metadata();
  assert.deepEqual([meta.width, meta.height], [8 * fixture.sprites.hero_mage.frameWidth, 4 * fixture.sprites.hero_mage.frameHeight]);
  const alpha = (bytes) => sharp(bytes).extractChannel('alpha').raw().toBuffer();
  assert.ok((await alpha(atlas)).equals(await alpha(original)));
});
