import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { runnerImport } from 'vite';
import { stories } from './ending/stories.js';

const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
const {
  module: { heroLines },
} = await runnerImport('./src/data/heroLines.ts');

test('the opening is full HD with a fast-start index and at most two seconds between keyframes', async () => {
  const { videos } = JSON.parse(await readFile('public/assets/manifest.json', 'utf8'));
  const file = await open('public/' + videos.opening.path);
  const prefix = Buffer.alloc(65536);
  let size;
  try {
    await file.read(prefix);
    size = (await file.stat()).size;
  } finally {
    await file.close();
  }
  const index = prefix.indexOf('moov');
  const media = prefix.indexOf('mdat');
  assert.ok(index > 0 && media > index, 'place playback metadata before the media frames');
  assert.ok(media - 4 + prefix.readUInt32BE(media - 4) <= size, 'truncated MP4');
  const metadata = prefix.subarray(index, media);
  const avc = metadata.indexOf('avc1');
  assert.ok(avc > 0 && metadata.includes('mp4a'), 'H.264 with AAC');
  // MP4 VisualSampleEntry stores the width and height 28 bytes after its type.
  assert.equal(metadata.readUInt16BE(avc + 28), 1920);
  assert.equal(metadata.readUInt16BE(avc + 30), 1080);

  // The sync sample table uses 1-based frame numbers. Include the final GOP.
  const sync = metadata.indexOf('stss');
  assert.ok(sync > 0, 'missing keyframe table');
  const count = metadata.readUInt32BE(sync + 8);
  assert.ok(count > 0 && count <= 32 * 24);
  const keyframes = Array.from({ length: count }, (_, i) => metadata.readUInt32BE(sync + 12 + i * 4));
  assert.equal(keyframes[0], 1);
  keyframes.push(32 * 24 + 1);
  for (let i = 1; i < keyframes.length; i++) {
    assert.ok(keyframes[i] > keyframes[i - 1] && keyframes[i] - keyframes[i - 1] <= 48, 'GOP ' + i);
  }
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
