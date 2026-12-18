import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { runnerImport } from 'vite';
import { stories } from './ending/stories.js';

const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
const {
  module: { heroLines },
} = await runnerImport('./src/data/heroLines.ts');

test('the opening stays under 3 MiB and has a progressive MP4 index before its media', async () => {
  const { videos } = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const movie = await readFile('public/' + videos.opening.path);
  assert.ok(movie.length <= 3 * 1024 * 1024, 'opening bytes: ' + movie.length);
  const index = movie.indexOf('moov');
  const media = movie.indexOf('mdat');
  assert.ok(index > 0 && media > index && media < 65536, 'place playback metadata before the media frames');
  const metadata = movie.subarray(index, media);
  assert.ok(metadata.includes('avc1') && metadata.includes('mp4a'), 'H.264 with AAC');
});

test('each playable hero has their own published ending matching the film credits', async () => {
  const { videos } = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const paths = new Set([videos.opening.path]);
  for (const { id, heroNameKo, heroNameEn } of CLASS_LIST) {
    const entry = videos.endings[id];
    assert.equal(entry.enabled, true, id);
    assert.equal(paths.has(entry.path), false, id);
    paths.add(entry.path);
    assert.equal(stories[id].name, heroNameKo);
    assert.equal(stories[id].en, heroNameEn.toUpperCase());
    const file = await stat('public/' + entry.path);
    assert.ok(file.isFile() && file.size > 0, entry.path);
  }
});

test('subtitled hero skills have audio for every playable class', async () => {
  const cues = ['special', 'specialAlt', 'mega', 'magic', 'stun', 'launch'];
  for (const { id } of CLASS_LIST) {
    for (const cue of cues) {
      const key = id + '/' + cue;
      assert.ok(heroLines[id][cue].trim(), key);
      const file = await stat('public/assets/audio/voices/' + key + '.mp3');
      assert.ok(file.isFile() && file.size > 0, key);
    }
  }
});
