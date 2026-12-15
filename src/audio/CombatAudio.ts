import type { ImpactKind } from '../graphics/Impact';

type Strike = Exclude<ImpactKind, 'block'>;
export type CombatCue = Strike | 'guard' | 'parry' | 'swing' | 'land' | 'bounce' | 'roar' | 'slam';
const duration: Record<CombatCue, number> = {
  light: 0.115,
  combo: 0.152,
  heavy: 0.235,
  finish: 0.345,
  guard: 0.19,
  parry: 0.34,
  swing: 0.135,
  land: 0.24,
  bounce: 0.14,
  roar: 0.88,
  slam: 0.46,
};
const priority: Record<Strike, number> = { light: 1, combo: 2, heavy: 3, finish: 4 };

// All parts of a strike share one onset and a single playback node. The body
// drops in pitch, followed by low resonance and the bright edge of the hit.
export function renderCue(cue: CombatCue, rate: number): Float32Array {
  const pcm = new Float32Array(Math.ceil(duration[cue] * rate));
  const big = cue === 'heavy' || cue === 'finish';
  const floor = cue === 'land' || cue === 'bounce';
  const metal = cue === 'guard' || cue === 'parry';
  const bodyHz = cue === 'combo' ? 120 : big ? 69 : 101;
  let seed = 0xec172,
    low = 0,
    mid = 0,
    throat = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate;
    const w = Math.PI * 2 * t;
    const u = i / pcm.length;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    low += (noise - low) * (1 - Math.exp(-3400 / rate));
    mid += (noise - mid) * (1 - Math.exp(-(36000 - 30000 * u) / rate));
    const edge = mid - low;
    let v: number;
    if (cue === 'roar') {
      // A rough, voiced attack with a falling pitch and an airy release.
      const hz = 103 - 61 * u + 4 * Math.sin(w * 7) + 20 * low;
      throat += (2 * Math.PI * hz) / rate;
      const grit = Math.sin(throat * 2.02) + 0.64 * Math.sin(throat * 4.97);
      const bark = Math.sin(throat) + 0.49 * grit + 0.45 * mid + 0.58 * low;
      v = 0.4 * bark * Math.min(1, t * 30) * (1 - u) ** 1.52;
    } else if (cue === 'slam') {
      const phase = w * 39 + 17 * (1 - Math.exp(-57 * t));
      v = (0.71 * Math.sin(phase) + 0.18 * Math.sin(phase * 2.03) + 0.37 * mid) * Math.exp(-12 * t);
      v += (0.26 * edge + 0.51 * low) * Math.exp(-32 * Math.abs(t - 0.062));
    } else if (cue === 'swing') {
      const air = Math.sin(142 * w + 24 * (1 - Math.exp(-55 * t)));
      v = (0.145 * edge + 0.24 * low + 0.047 * air) * Math.sin(Math.PI * u) ** 2;
    } else if (floor) {
      const land = cue === 'land';
      const body = Math.sin(38 * w + 28 * (1 - Math.exp(-22 * t)));
      v = (land ? 0.47 : 0.27) * (body + 1.3 * low) * Math.exp(-5 * u);
      v += 0.09 * edge * Math.exp(-36 * Math.abs(t - 0.052));
    } else if (metal) {
      const parry = cue === 'parry';
      const ring = w * (parry ? 989 : 523);
      v = (0.31 * mid + 0.13 * Math.sin(212 * w)) * Math.exp(-77 * t);
      v += (0.152 * Math.sin(ring) + 0.096 * Math.sin(ring * 1.49) + 0.058 * Math.sin(ring * 2.33)) * Math.exp(-5 * u);
      if (parry && t > 0.042) v += 0.108 * Math.sin((t - 0.042) * 2 * Math.PI * 1483) * Math.exp(-12 * (t - 0.042));
    } else {
      const phase = bodyHz * w + 19 * (1 - Math.exp(-94 * t));
      const body = Math.sin(phase) + 0.29 * Math.sin(phase * 2.01) + 0.13 * Math.sin(phase * 3);
      v = ((big ? 0.61 : 0.43) * body + 0.54 * mid) * Math.exp(-6.8 * u);
      // A second, short scrape cuts through on small speakers.
      v += (big ? 0.29 : 0.18) * edge * Math.exp(-110 * Math.abs(t - 0.021));
      if (big) {
        const delay = Math.max(0, t - 0.023);
        v += 0.38 * Math.sin(2 * Math.PI * 46 * delay + 9 * (1 - Math.exp(-58 * delay))) * Math.exp(-21 * delay);
      }
      if (cue === 'finish') {
        v += (0.09 * Math.sin(w * 882) + 0.057 * Math.sin(w * 1342)) * Math.exp(-14 * t);
        v += 0.18 * edge * Math.exp(-40 * Math.abs(t - 0.076));
      }
      if (cue === 'combo') v += 0.12 * Math.sin(w * 706) * Math.exp(-34 * t);
    }
    pcm[i] = Math.tanh(v) * Math.min(1, t / 0.0007, (pcm.length - 1 - i) / (rate * 0.003));
  }
  return pcm;
}

// Network snapshots and multi-target hits can deliver a crowd of identical
// events on the same frame. Allow a stronger accent to replace a lesser one.
export class CombatAudio {
  private samples = new Map<CombatCue, AudioBuffer>();
  private lastStrike = -Infinity;
  private lastPriority = 0;
  private previous?: GainNode;
  private last = new Map<CombatCue, number>();

  constructor(
    private readonly ctx: AudioContext,
    private readonly output: AudioNode
  ) {}

  accept(cue: CombatCue): boolean {
    const now = this.ctx.currentTime;
    if (cue in priority) {
      const rank = priority[cue as Strike];
      if (now - this.lastStrike < 0.043) {
        if (rank <= this.lastPriority) return false;
        this.previous?.gain.setTargetAtTime(0, now, 0.003);
      }
      this.previous = undefined;
      this.lastPriority = rank;
      this.lastStrike = now;
    } else {
      const gap = cue === 'swing' ? 0.036 : cue === 'roar' ? 0.28 : cue === 'slam' ? 0.1 : 0.062;
      if (now - (this.last.get(cue) ?? -Infinity) < gap) return false;
      this.last.set(cue, now);
    }
    return true;
  }

  play(cue: CombatCue, pitch = 1, pan = 0): void {
    let buffer = this.samples.get(cue);
    if (!buffer) {
      const pcm = renderCue(cue, this.ctx.sampleRate);
      buffer = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate);
      buffer.getChannelData(0).set(pcm);
      this.samples.set(cue, buffer);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.max(0.55, Math.min(1.9, pitch));
    const amp = this.ctx.createGain();
    if (cue in priority) this.previous = amp;
    source.connect(amp);
    if (pan) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = Math.max(-0.65, Math.min(0.65, pan));
      amp.connect(stereo).connect(this.output);
    } else amp.connect(this.output);
    source.start();
  }
}
