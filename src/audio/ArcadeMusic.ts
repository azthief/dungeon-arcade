import { scoreStep, themes, type Drum, type Instrument, type Intensity, type Note, type Track } from './Score';

// Harmonics of the stage instruments. Web Audio band-limits the tables for
// high notes. Sustain is a fraction of the attack peak.
const voices: Record<Instrument, { partials: number[]; attack: number; sustain: number }> = {
  brass: { partials: [1, 0.71, 0.42, 0.34, 0.17, 0.12, 0.08, 0.05], attack: 0.017, sustain: 0.58 },
  reed: { partials: [1, 0.1, 0.48, 0.06, 0.21, 0.03, 0.12, 0, 0.04], attack: 0.009, sustain: 0.55 },
  flute: { partials: [1, 0.28, 0.11, 0.045, 0.03], attack: 0.025, sustain: 0.58 },
  organ: { partials: [1, 0.56, 0.22, 0.47, 0, 0.13, 0, 0.1], attack: 0.012, sustain: 0.72 },
  strings: { partials: [1, 0.43, 0.32, 0.21, 0.14, 0.16, 0.1, 0.09, 0.05], attack: 0.042, sustain: 0.66 },
  lute: { partials: [1, 0.75, 0.3, 0.17, 0.11, 0.08], attack: 0.003, sustain: 0.045 },
  bell: { partials: [1, 0.14, 0, 0.28, 0.04, 0, 0.09], attack: 0.005, sustain: 0.09 },
  bass: { partials: [1, 0.54, 0.35, 0.18, 0.11], attack: 0.007, sustain: 0.37 },
};

const decay: Record<Drum, number> = { kick: 0.21, snare: 0.17, hat: 0.052, tom: 0.25, anvil: 0.28, crash: 0.55 };

// Render a short, reusable kit once per audio context, including a pitched
// drum head, snare wires, and the inharmonic foundry strike.
export function renderDrum(drum: Drum, rate: number): Float32Array {
  const pcm = new Float32Array(Math.ceil(rate * decay[drum]));
  let seed = 0x8c731,
    previous = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate;
    const w = 2 * Math.PI * t;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const fizz = (noise - previous) * 0.5;
    previous = noise;
    let value: number;
    switch (drum) {
      case 'kick':
        value =
          Math.sin(48 * w + 15 * (1 - Math.exp(-60 * t))) * 0.89 * Math.exp(-21 * t) + 0.11 * noise * Math.exp(-420 * t);
        break;
      case 'tom':
        value = (0.78 * Math.sin(101 * w + 10 * (1 - Math.exp(-27 * t))) + 0.18 * Math.sin(204 * w)) * Math.exp(-18 * t);
        break;
      case 'snare':
        value =
          0.57 * Math.sin(175 * w + 5 * (1 - Math.exp(-70 * t))) * Math.exp(-44 * t) + 0.47 * noise * Math.exp(-28 * t);
        break;
      case 'anvil':
        value = (0.5 * Math.sin(880 * w) + 0.31 * Math.sin(1342 * w) + 0.17 * Math.sin(2110 * w)) * Math.exp(-18 * t);
        break;
      case 'hat':
      case 'crash':
        value = (0.78 * fizz + 0.12 * Math.sin(4627 * w) + 0.08 * Math.sin(7811 * w)) * Math.exp((-5 * i) / pcm.length);
        break;
    }
    pcm[i] = value * Math.min(1, i / 12, (pcm.length - i - 1) / 64);
  }
  return pcm;
}

type Channels = Record<Note['channel'], AudioNode>;

export class ArcadeMusic {
  private waves = new Map<Instrument, PeriodicWave>();
  private kit = new Map<Drum, AudioBuffer>();
  private timer?: number;
  private bus?: GainNode;
  private activeTrack?: Track;
  public intensity: Intensity = 0;
  public muted = false;

  constructor(
    private readonly ctx: AudioContext,
    private readonly output: GainNode
  ) {}

  public get track(): Track | undefined {
    return this.activeTrack;
  }

  // A one-shot on the effects bus. Use the audio clock so the answer lands
  // with the title reveal even when the battle clock has stopped.
  public playFate(awakened: boolean, dest: AudioNode): void {
    if (this.muted || this.ctx.state !== 'running') return;
    const start = this.ctx.currentTime + 0.012;
    const step = 0.085;
    const tone = (voice: Instrument, pitch: number, at: number, length: number, gain: number) =>
      this.note({ voice, pitch, length, gain, channel: 'center', offset: 0 }, start + at * step, step, dest);
    this.drum('kick', 0.33, 1.12, start, dest);
    this.drum('anvil', 0.14, 1, start, dest);
    [69, 74, 81].forEach((pitch, i) => tone('bell', pitch, i, 2.3, 0.19));
    if (!awakened) {
      // The same call settles into D minor when the hero falls.
      tone('reed', 77, 3, 1.6, 0.14);
      tone('bell', 74, 5, 4.8, 0.17);
      tone('bass', 50, 5, 4, 0.16);
      return;
    }

    // On awakening, lift the third and answer with a syncopated brass fanfare.
    this.drum('snare', 0.17, 1.15, start + step * 4, dest);
    this.drum('kick', 0.3, 1, start + step * 6, dest);
    this.drum('crash', 0.12, 1.1, start + step * 10, dest);
    for (const [at, pitch, length] of [[3, 78, 1.6], [5, 81, 0.85], [6, 83, 1.7], [8, 81, 1.6], [10, 86, 5.2]]) {
      tone('brass', pitch - 12, at, length, 0.17);
      tone('bell', pitch, at, length + 0.9, 0.16);
    }
    tone('bass', 43, 6, 1.75, 0.15);
    tone('bass', 45, 8, 1.75, 0.15);
    tone('bass', 50, 10, 5, 0.18);
    tone('reed', 66, 10, 4.5, 0.095);
    tone('bell', 93, 11.5, 5.2, 0.075);
  }

  // Each scene gets an isolated output so stopping the theme can also silence
  // notes scheduled ahead, including any lingering room reflections.
  public stop(): void {
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
    this.activeTrack = undefined;
    this.intensity = 0;
    const bus = this.bus;
    this.bus = undefined;
    if (bus) {
      const now = this.ctx.currentTime;
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0, now + 0.042);
      window.setTimeout(() => bus.disconnect(), 80);
    }
  }

  public start(track: Track): void {
    this.stop();
    this.activeTrack = track;
    const bus = this.ctx.createGain();
    this.bus = bus;
    bus.connect(this.output);
    const period = 30 / themes[track].bpm;
    const channels = this.channels(bus, period);
    let next = 0;
    let step = 0;
    const tick = () => {
      if (this.ctx.state !== 'running' || this.bus !== bus) return;
      const now = this.ctx.currentTime;
      // Render against the audio clock. After a background-tab stall, skip
      // old beats instead of playing an entire overdue bar simultaneously.
      if (!next) next = now + 0.018;
      if (now - next > period * 0.4) {
        const skipped = Math.ceil((now - next - period * 0.4) / period);
        step += skipped;
        next += period * skipped;
      }
      while (next < now + 0.15) {
        if (track === 'victory' && step >= themes.victory.lead.length) {
          window.clearInterval(this.timer);
          this.timer = undefined;
          return;
        }
        if (!this.muted) {
          const at = Math.max(now, next);
          const part = scoreStep(track, step, this.intensity);
          for (const note of part.notes)
            this.note(note, at, period, note.voice === 'bass' ? bus : channels[note.channel]);
          for (const hit of part.drums) {
            this.drum(hit.drum, hit.gain, hit.pitch, at + period * hit.offset, bus);
          }
        }
        ++step;
        next += period;
      }
    };
    this.timer = window.setInterval(tick, 45);
    tick();
  }

  private channels(bus: AudioNode, period: number): Channels {
    const side = (pan: number) => {
      const output = this.ctx.createStereoPanner();
      output.pan.value = pan;
      output.connect(bus);
      return output;
    };
    const channels = { center: this.ctx.createGain(), left: side(-0.34), right: side(0.34) };
    channels.center.connect(bus);
    // Two quiet, filtered returns for the melody. No feedback path.
    const dark = this.ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 2700;
    channels.center.connect(dark);
    for (const [time, amount, out] of [
      [0.75, 0.105, channels.left],
      [1.5, 0.065, channels.right],
    ] as const) {
      const tap = this.ctx.createDelay();
      const gain = this.ctx.createGain();
      tap.delayTime.value = period * time;
      gain.gain.value = amount;
      dark.connect(tap).connect(gain).connect(out);
    }
    return channels;
  }

  private note(note: Note, beat: number, period: number, dest: AudioNode): void {
    const { voice, pitch, gain, length, offset } = note;
    const { attack, sustain, partials } = voices[voice];
    let wave = this.waves.get(voice);
    if (!wave) {
      wave = this.ctx.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]));
      this.waves.set(voice, wave);
    }
    const source = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const start = beat + offset * period;
    const duration = period * length;
    const end = start + duration;
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    source.setPeriodicWave(wave);
    source.frequency.value = frequency;
    if (voice === 'brass' || voice === 'strings') {
      source.detune.setValueAtTime(voice === 'brass' ? -22 : -8, start);
      source.detune.linearRampToValueAtTime(voice === 'brass' ? 0 : 4, start + 0.052);
    }
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(gain * sustain, start + duration * 0.8);
    amp.gain.exponentialRampToValueAtTime(0.0001, end + Math.min(0.06, duration * 0.2));
    source.connect(amp).connect(dest);
    source.start(start);
    source.stop(end + 0.07);
  }

  private drum(key: Drum, volume: number, pitch: number, start: number, dest: AudioNode): void {
    let buffer = this.kit.get(key);
    if (!buffer) {
      const samples = renderDrum(key, this.ctx.sampleRate);
      buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.kit.set(key, buffer);
    }
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    gain.gain.value = volume;
    source.connect(gain).connect(dest);
    source.start(start);
  }
}
