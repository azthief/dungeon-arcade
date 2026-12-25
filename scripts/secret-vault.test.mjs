import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerImport } from 'vite';
import sharp from 'sharp';

const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-vault',
    resolveId(id) { if (id === 'virtual:phaser') return '\0' + id; },
    load(id) {
      if (id === '\0virtual:phaser') return 'export default { Textures: { FilterMode: { LINEAR: 1 } } }';
    },
  }],
};
const { module: { preloadSecretVault, vaultExitX } } = await runnerImport('./src/graphics/SecretVault.ts', config);
const { module: { resolveSecretDoorSprite, finalizeManifestTextures, getExternalSpriteKey } } =
  await runnerImport('./src/assets/AssetManifest.ts', config);
const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'));

test('the reliquary loads its own painting on a fresh 2B route, independently of the catacombs', async () => {
  const images = [];
  const scene = {
    textures: { exists: key => images.some(image => image.key === key) },
    load: { image: (key, url) => images.push({ key, url }) },
  };
  preloadSecretVault(scene, 'stage2b');
  preloadSecretVault(scene, 'stage2b');
  assert.equal(images.length, 1);
  const path = new URL(images[0].url, 'https://game.local/').pathname;
  assert.equal(path, '/assets/backgrounds/blood-moon-reliquary.webp');
  const { width, height } = await sharp('public' + path).metadata();
  assert.ok(width >= 1280 && Math.abs(width / height - 16 / 9) < 0.01);
});

test('secret door frames align on the threshold, fit the left arch and support partial sprite packs', async () => {
  const sheets = new Map();
  const scene = { textures: { exists: key => sheets.has(key), get: key => sheets.get(key) } };
  const keys = { active: 'secret_door', open: 'secret_door_open', sealed: 'secret_door_sealed' };
  const sizes = new Set();
  for (const slot of Object.values(keys)) {
    const entry = manifest.sprites[slot];
    const { width, height, hasAlpha } = await sharp('public/' + entry.path).metadata();
    assert.ok(hasAlpha && height >= 2 * entry.targetHeight);
    sizes.add([width, height, entry.targetHeight].join('/'));
    const key = getExternalSpriteKey(slot);
    sheets.set(key, { key, source: [{ width, height }], setFilter() {} });
  }
  assert.equal(sizes.size, 1);
  finalizeManifestTextures(scene, manifest);
  for (const [state, slot] of Object.entries(keys)) {
    const art = resolveSecretDoorSprite(scene, state);
    assert.equal(art.textureKey, getExternalSpriteKey(slot));
    assert.deepEqual([art.originX, art.originY], [0.5, 1]);
    const halfWidth = sheets.get(art.textureKey).source[0].width * art.scale / 2;
    assert.ok(halfWidth <= Math.min(vaultExitX('stage1'), vaultExitX('stage2b')));
  }
  sheets.delete(getExternalSpriteKey(keys.sealed));
  assert.equal(resolveSecretDoorSprite(scene, 'sealed').textureKey, getExternalSpriteKey(keys.active));
  sheets.clear();
  for (const [state, frame] of Object.entries({ active: 0, sealed: 1, open: 2 })) {
    const art = resolveSecretDoorSprite(scene, state);
    assert.equal(art.textureKey, 'prop_secret_door');
    assert.equal(art.frameIndex, frame);
  }
});
