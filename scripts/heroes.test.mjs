import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(name, root));
const heroes = ['paladin', 'mercenary', 'witchhunter', 'cleric', 'mage'];
const { sprites } = JSON.parse(await read('public/assets/manifest.json'));

test('Selection and level-up share the citadel but have distinct transparent hero art', async () => {
  const castle = await read('public/assets/procession/bastion.webp');
  assert.equal((await sharp(castle).metadata()).format, 'webp');
  const paintings = [];
  for (const id of heroes) {
    for (const folder of ['procession', 'level-up']) {
      const path = `public/assets/${folder}/${id}.webp`;
      const image = await read(path);
      const { format, hasAlpha, width, height } = await sharp(image).metadata();
      assert.equal(format, 'webp', path);
      assert.ok(hasAlpha, `${path} needs a transparent background`);
      assert.ok(width >= 480 && height >= 540, `${path} is too small for the solo reveal`);
      assert.ok(!paintings.some(other => image.equals(other)), `${path} reuses another pose`);
      paintings.push(image);
    }
  }
});

for (const id of heroes) {
  test(`${id} battle poses match their source pages, canvas and animation indices`, async () => {
    const art = sprites['hero_' + id];
    const config = JSON.parse(await read(`scripts/heroes/${id}.json`));
    assert.equal(art.enabled, true);
    assert.equal(art.mode, 'spritesheet');
    assert.equal(art.visualHeight, config.height);
    assert.equal(art.targetHeight / art.frameHeight, 0.5);
    assert.equal(art.originX, 0.5);
    assert.equal(Math.round(art.originY * art.frameHeight), 308);

    const png = await read('public/' + art.path);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 8 * art.frameWidth);
    assert.equal(png.readUInt32BE(20), 4 * art.frameHeight);
    assert.equal(png[25], 6, 'RGBA atlas');

    const expected = Array.from({ length: 31 }, (_, i) => i);
    const used = new Set(Object.values(art.animations).flatMap((anim) => anim.frames));
    assert.deepEqual(used, new Set(expected));
    const sources = [];
    for (const page of config.sheets) {
      const file = new URL(`scripts/heroes/art/${id}/${page.file}`, root);
      assert.ok((await stat(file)).size > 0);
      assert.equal(page.frames.length, page.rows * page.cols);
      sources.push(...page.frames.filter((f) => f !== -1));
    }
    assert.deepEqual(sources.sort((a, b) => a - b), expected);
  });
}
