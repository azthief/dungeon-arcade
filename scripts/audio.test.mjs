import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { themes, scoreStep },
} = await runnerImport('./src/audio/Score.ts');
const {
  module: { renderDrum, ArcadeMusic },
} = await runnerImport('./src/audio/ArcadeMusic.ts');
const {
  module: { renderCue, CombatAudio },
} = await runnerImport('./src/audio/CombatAudio.ts');

test('each theme has valid notes, a contrasting refrain and a seamless sixteen-bar return', () => {
  for (const [track, theme] of Object.entries(themes)) {
    const loop = track === 'victory' ? 16 : 128;
    for (const level of [0, 1, 2]) {
      for (let i = 0; i < loop; i++) {
        const { notes, drums } = scoreStep(track, i, level);
        for (const note of notes) {
          assert.ok(note.pitch >= 24 && note.pitch <= 96 && note.length > 0);
          assert.ok(note.offset >= 0 && note.offset < 1 && note.gain > 0);
        }
        for (const hit of drums) assert.ok(hit.pitch > 0 && hit.gain > 0 && hit.offset < 1);
      }
    }
    if (loop === 16) continue;
    assert.deepEqual(scoreStep(track, 0, 1), scoreStep(track, loop, 1));
    assert.notDeepEqual(scoreStep(track, 0, 1).notes, scoreStep(track, 32, 1).notes);
    const idle = scoreStep(track, 31, 0),
      surge = scoreStep(track, 31, 2);
    if (theme.drums === 'none') assert.deepEqual(surge, idle);
    else assert.ok(surge.notes.length + surge.drums.length > idle.notes.length + idle.drums.length);
  }
});

test('combat cues and percussion leave headroom, fade out, and emphasize finishers', () => {
  for (const rate of [44100, 48000]) {
    function energy(samples) {
      let sum = 0,
        peak = 0;
      for (const sample of samples) {
        sum += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      assert.ok(sum > 0 && peak <= 1);
      assert.ok(Math.abs(samples[0]) < 0.001 && Math.abs(samples.at(-1)) < 0.001);
      return sum;
    }
    for (const drum of ['kick', 'hat', 'snare', 'crash', 'tom', 'anvil']) energy(renderDrum(drum, rate));
    const cues = ['swing', 'guard', 'parry', 'land', 'bounce', 'roar', 'slam', 'light', 'combo', 'heavy', 'finish'];
    const e = Object.fromEntries(cues.map((cue) => [cue, energy(renderCue(cue, rate))]));
    assert.ok(e.swing < e.light && e.light < e.combo && e.combo < e.heavy && e.heavy < e.finish);
    assert.ok(e.guard < e.parry && e.bounce < e.land);
  }
});

test('strike bursts allow stronger accents and do not flood the mix', () => {
  const ctx = { currentTime: 20 };
  const combat = new CombatAudio(ctx, {});
  assert.equal(combat.accept('light'), true);
  assert.equal(combat.accept('heavy'), true);
  for (let i = 0; i < 40; i++) assert.equal(combat.accept('heavy'), false);
  assert.equal(combat.accept('finish'), true);
  assert.equal(combat.accept('combo'), false);
  assert.equal(combat.accept('parry'), true);
  assert.equal(combat.accept('parry'), false);
  ctx.currentTime += 0.1;
  assert.equal(combat.accept('combo'), true);
});

test('Death’s Door shares a pickup and saves the rising fanfare for awakening', t => {
  const ctx = { currentTime: 3, state: 'running' };
  const music = new ArcadeMusic(ctx, {});
  const effects = {};
  const notes = [], drums = [];
  t.mock.method(music, 'note', (note, at, step, bus) => {
    assert.equal(bus, effects);
    notes.push({ pitch: note.pitch, voice: note.voice, at, end: at + note.length * step });
  });
  t.mock.method(music, 'drum', (drum, _gain, _speed, _at, bus) => {
    assert.equal(bus, effects);
    drums.push(drum);
  });
  music.playFate(false, effects);
  const fallen = notes.splice(0);
  assert.ok(fallen.length > 3 && fallen.every(note => note.end < ctx.currentTime + 1.3));
  assert.ok(!fallen.some(note => note.voice === 'brass'));
  music.playFate(true, effects);
  assert.deepEqual(notes.slice(0, 3), fallen.slice(0, 3));
  const brass = notes.filter(note => note.voice === 'brass');
  assert.ok(brass.at(-1).pitch > brass[0].pitch);
  assert.ok(notes.every(note => note.at >= ctx.currentTime && note.end < ctx.currentTime + 2.5));
  assert.ok(drums.includes('crash'));
  notes.length = drums.length = 0;
  music.muted = true;
  music.playFate(true, effects);
  music.muted = false;
  ctx.state = 'suspended';
  music.playFate(false, effects);
  assert.equal(notes.length + drums.length, 0);
});

test('the audio clock survives suspension, background stalls, mute, stop and victory', (t) => {
  const timers = new Set(),
    starts = [];
  const original = globalThis.window;
  t.after(() => {
    globalThis.window = original;
  });
  globalThis.window = {
    setInterval(fn) {
      timers.add(fn);
      return fn;
    },
    clearInterval(fn) {
      timers.delete(fn);
    },
    setTimeout(fn) {
      fn();
    },
  };
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({
    connect(other) {
      return other;
    },
    disconnect() {},
    start(at) {
      starts.push(at);
    },
    stop() {},
    setPeriodicWave() {},
    gain: { ...param },
    frequency: { ...param },
    detune: { ...param },
    playbackRate: {},
    delayTime: {},
    pan: {},
  });
  const ctx = {
    currentTime: 1,
    state: 'suspended',
    sampleRate: 44100,
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createOscillator: node,
    createDelay: node,
    createPeriodicWave: node,
    createBufferSource: node,
    createBuffer(_, length) {
      return { getChannelData: () => new Float32Array(length) };
    },
  };
  const music = new ArcadeMusic(ctx, node());
  const tick = () => {
    for (const fn of timers) fn();
  };
  music.start('boss5');
  assert.equal(starts.length, 0);
  ctx.state = 'running';
  tick();
  assert.ok(starts.length && starts[0] > ctx.currentTime);
  starts.length = 0;
  ctx.currentTime += 63;
  tick();
  assert.ok(starts.length < 22 && starts.every((x) => x >= ctx.currentTime));
  starts.length = 0;
  music.muted = true;
  ctx.currentTime += 0.3;
  tick();
  assert.equal(starts.length, 0);
  music.muted = false;
  music.start('victory');
  assert.equal(timers.size, 1);
  ctx.currentTime += 5;
  tick();
  assert.equal(timers.size, 0);
  music.stop();
  assert.equal(music.track, undefined);
});
