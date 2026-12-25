import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerImport } from 'vite';

const main = {
  malakor: 'BossMalakor', lich: 'BossLich', carmilla: 'BossCarmilla', ignis: 'BossIgnis',
  vesper: 'BossVesper', ossian: 'BossOssian', ashvael: 'BossAshvael', crimson_dragon: 'BossCrimsonDragon',
};
const guardians = {
  stage1: 'minotaur', stage2a: 'mimic', stage2b: 'gargoyle', stage3: 'cerberus',
  stage4: 'griffin', stage4b: 'enthralled_griffin', stage5: 'chimera',
};
const ids = [...Object.keys(main), ...Object.values(guardians)].map(name => 'entry_' + name);
const { audio: { sfx } } = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'));

// Import everything in the same module graph so all actors use the same sound engine.
const { module: game } = await runnerImport('virtual:entrances', {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [{
    name: 'headless-entrances',
    resolveId(id) {
      if (id === 'virtual:phaser' || id === 'virtual:entrances') return '\0' + id;
    },
    load(id) {
      if (id === '\0virtual:phaser') return 'export default { BlendModes: { ADD: 1 }, Math: { Clamp: (v, lo, hi) => Math.min(hi, Math.max(v, lo)) } }';
      if (id === '\0virtual:entrances') {
        return ['audio/SoundEngine', 'net/GuestWorldRenderer', 'entities/SecretMidBoss',
          ...Object.values(main).map(name => 'entities/' + name)]
          .map(path => `export * from '/src/${path}.ts';`).join('\n');
      }
    },
  }],
});
const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
const scene = { add: draw, anims: { exists: () => false }, time: { now: 0 } };

function capture() {
  const starts = [];
  const sound = game.soundEngine;
  const node = () => ({
    gain: {}, playbackRate: {}, connect() {},
    start() { starts.push(this.buffer.id); },
  });
  sound.ctx = { currentTime: 1, state: 'running', createGain: node, createBufferSource: node };
  sound.sfxGain = node();
  sound.combat = { accept: () => true };
  for (const id of [...ids, 'boss_roar']) {
    sound.externalSfxBuffers.set(id, { id });
    sound.externalSfxConfigs.set(id, sfx[id]);
  }
  return starts;
}

test('every encounter has its own enabled, nonempty audio file', () => {
  const clips = [];
  for (const id of ids) {
    assert.ok(sfx[id]?.enabled && sfx[id].volume > 0 && sfx[id].volume <= 1, id);
    const bytes = readFileSync('public/' + sfx[id].path);
    assert.ok(bytes.length > 1024, id);
    assert.ok(!clips.some(clip => clip.equals(bytes)), `duplicate audio for ${id}`);
    clips.push(bytes);
  }
});

test('solo and host constructors route to distinct clips, including the hidden dragon and both griffins', () => {
  const starts = capture();
  for (const name of Object.values(main)) new game[name](scene, 500, 400, {});
  for (const stage of Object.keys(guardians)) {
    if (stage === 'stage2b') new game.SecretMidBoss(scene, stage, 710, 400, {}, true);
    new game.SecretMidBoss(scene, stage, 500, 400, {});
  }
  assert.deepEqual(starts, ids);
});

test('guests play one cue when the pair appears, with no replay on promotion of the surviving twin', () => {
  const starts = capture();
  const renderer = new game.GuestWorldRenderer(scene, {});
  const twin = azure => ({ type: 'carmilla', alive: true, art: { kind: 'gargoyle', azure } });
  const snap = {
    players: [], enemies: [], projectiles: [], pickups: [], firePools: [], sanctuaryZones: [], strikes: [], events: [],
    stageId: 'stage2b', isSecretRoom: true, boss: twin(false), secondBoss: twin(true),
  };
  renderer.applySnapshot(snap, 1);
  renderer.applySnapshot(snap, 1);
  renderer.applySnapshot({ ...snap, boss: snap.secondBoss, secondBoss: null }, 1);
  renderer.applySnapshot({ ...snap, boss: null, secondBoss: null }, 1);
  // An early red kill leaves a gap before the blue guardian lands.
  renderer.applySnapshot({ ...snap, boss: snap.secondBoss, secondBoss: null }, 1);
  renderer.applySnapshot({ ...snap, boss: null, secondBoss: null }, 1);
  const next = { ...snap, isSecretRoom: false, boss: { type: 'carmilla', alive: true }, secondBoss: null };
  renderer.applySnapshot(next, 1);
  renderer.applySnapshot(next, 1);
  assert.deepEqual(starts, ['entry_gargoyle', 'entry_carmilla']);
});

test('entrances respect mute and use the common roar only on missing samples', () => {
  const starts = capture();
  const sound = game.soundEngine;
  sound.toggleMute();
  sound.playBossEntrance('lich');
  sound.toggleMute();
  sound.externalSfxConfigs.delete('entry_lich');
  sound.playBossEntrance('lich');
  assert.deepEqual(starts, ['boss_roar']);
});

test('cold encounters wait for the active decode and never double-fetch or layer a generic roar', async t => {
  const starts = capture();
  const sound = game.soundEngine;
  const id = 'entry_crimson_dragon';
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([1])));
  sound.configureManifestAudio({ sfx: { [id]: sfx[id], entry_gargoyle: sfx.entry_gargoyle } });
  assert.equal(fetch.mock.callCount(), 0);
  let finish;
  const decoding = new Promise(resolve => {
    sound.ctx.decodeAudioData = () => new Promise(done => {
      finish = () => done({ id });
      resolve();
    });
  });
  sound.preloadBossEntrance('crimson_dragon');
  await decoding;
  sound.playBossEntrance('crimson_dragon');
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(starts, []);
  finish();
  await sound.loadingSfx.get(id);
  assert.deepEqual(starts, [id]);
});

test('a failed decode falls back once and a late clip never interrupts combat', async t => {
  const starts = capture();
  const sound = game.soundEngine;
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const id of ['entry_griffin', 'entry_gargoyle']) {
    sound.externalSfxBuffers.delete(id);
    sound.externalSfxRawBytes.set(id, new ArrayBuffer(10));
  }
  sound.ctx.decodeAudioData = async () => { throw Error('damaged sample'); };
  sound.playBossEntrance('griffin');
  await sound.loadingSfx.get('entry_griffin');
  assert.deepEqual(starts, ['boss_roar']);
  sound.ctx.decodeAudioData = async () => ({ id: 'entry_gargoyle' });
  sound.playBossEntrance('gargoyle');
  now = 2000;
  await sound.loadingSfx.get('entry_gargoyle');
  assert.deepEqual(starts, ['boss_roar']);
});
