import { soundEngine } from '../audio/SoundEngine';

interface ScheduledCue {
  timeSec: number;
  triggered: boolean;
  action: () => void;
}

/**
 * Procedural Dark Gothic Web Audio Synthesizer for the 3D Opening Cinematic.
 * Synthesizes cathedral sub-bass drone, multi-rank pipe organ chords,
 * heavy iron-gate groan, seal-shatter thunderclap, and cathedral bell toll.
 * Strictly guarded against browser autoplay restrictions.
 */
export class IntroAudio {
  private busGain: GainNode | null = null;
  private reverbDelayL: DelayNode | null = null;
  private reverbDelayR: DelayNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeOscs: AudioScheduledSourceNode[] = [];
  private droneStarted = false;
  private disposed = false;
  private cues: ScheduledCue[] = [];
  private lastElapsed = 0;

  constructor() {
    this.buildCues();
  }

  private buildCues(): void {
    this.cues = [
      // Scene 1: Blood Eclipse approaches — solemn Dm pipe organ swell
      {
        timeSec: 0.25,
        triggered: false,
        action: () => this.playOrganChord([38, 45, 50, 53, 57], 4.2, 0.22, 950),
      },
      // Scene 1 totality: eerie Phrygian Eb/D tension + deep eclipse swell
      {
        timeSec: 3.3,
        triggered: false,
        action: () => {
          this.playOrganChord([38, 46, 51, 55, 58], 2.4, 0.24, 1250);
          this.playSubSwell(36.7, 1.8, 0.26);
        },
      },
      // Scene 2: Cathedral colonnade fly-through — gothic Dm -> Gm cadence
      {
        timeSec: 5.15,
        triggered: false,
        action: () => this.playOrganChord([38, 50, 53, 57, 62], 2.8, 0.25, 1400),
      },
      // Iron gates of Ashvael creaking open
      {
        timeSec: 7.0,
        triggered: false,
        action: () => {
          this.playIronGateGroan();
          this.playOrganChord([43, 50, 55, 58, 62], 2.6, 0.22, 1300);
        },
      },
      // Rising dominant A7(b9) tension before the seal breaks
      {
        timeSec: 9.4,
        triggered: false,
        action: () => this.playOrganChord([45, 52, 55, 58, 61, 64], 2.0, 0.28, 1750),
      },
      // Scene 3: Seal shatter & crimson light pillar eruption!
      {
        timeSec: 11.2,
        triggered: false,
        action: () => {
          this.playSealExplosionThunder();
          this.playOrganChord([38, 45, 50, 53, 57, 62, 65], 3.9, 0.34, 2400);
        },
      },
      // Secondary thunder echo roll
      {
        timeSec: 12.6,
        triggered: false,
        action: () => this.playThunderRoll(2.2, 0.22),
      },
      // Scene 4: Title emblem illumination — dark cathedral bell toll + solemn resolution
      {
        timeSec: 15.1,
        triggered: false,
        action: () => {
          this.playCathedralBell(146.83, 3.6, 0.26);
          this.playOrganChord([38, 45, 50, 57, 62], 3.4, 0.24, 1200);
        },
      },
      // Final faint bell shimmer before fade to TitleScene
      {
        timeSec: 16.9,
        triggered: false,
        action: () => this.playCathedralBell(220.0, 2.2, 0.14),
      },
    ];
  }

  /**
   * Attempt to start/unlock Web Audio. Returns true if AudioContext is actively running.
   */
  public tryUnlock(): boolean {
    if (this.disposed) return false;
    try {
      soundEngine.unlock();
      const ctx = soundEngine.getAudioContext();
      if (!ctx) return false;
      this.ensureBus(ctx);
      this.syncMute();
      if (ctx.state === 'running') {
        if (!this.droneStarted) {
          this.startDrone(ctx);
          // If unlocked mid-intro, trigger a rich catch-up chord so audio immediately blooms
          if (this.lastElapsed > 0.6 && this.lastElapsed < 17.5) {
            this.playOrganChord([38, 45, 50, 57], 2.5, 0.18, 1100);
          }
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public isRunning(): boolean {
    return soundEngine.isRunning() && !soundEngine.isMuted();
  }

  public syncMute(): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    try {
      const target = soundEngine.isMuted() ? 0.0001 : 0.72;
      this.busGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    } catch {
      // Ignore audio state errors
    }
  }

  /**
   * Called every animation frame with elapsed intro time in seconds.
   */
  public update(elapsedSec: number): void {
    if (this.disposed) return;
    this.lastElapsed = elapsedSec;
    const ctx = soundEngine.getAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    this.ensureBus(ctx);
    if (!this.droneStarted) {
      this.startDrone(ctx);
    }

    for (const cue of this.cues) {
      if (!cue.triggered && elapsedSec >= cue.timeSec) {
        cue.triggered = true;
        // Skip stale cues if user unlocked far past a one-shot cue
        if (elapsedSec - cue.timeSec < 0.85 && !soundEngine.isMuted()) {
          try {
            cue.action();
          } catch {
            // Audio synthesis should never interrupt rendering
          }
        }
      }
    }
  }

  /**
   * Smoothly fade out and release all Web Audio nodes.
   */
  public fadeOutAndDispose(fadeSec = 0.28): void {
    if (this.disposed) return;
    this.disposed = true;

    const ctx = soundEngine.getAudioContext();
    if (ctx && this.busGain) {
      try {
        const now = ctx.currentTime;
        this.busGain.gain.cancelScheduledValues(now);
        this.busGain.gain.setValueAtTime(Math.max(0.0001, this.busGain.gain.value), now);
        this.busGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fadeSec));
      } catch {
        // Ignore
      }
    }

    const oscs = this.activeOscs.slice();
    const nodes = this.activeNodes.slice();
    this.activeOscs = [];
    this.activeNodes = [];

    window.setTimeout(() => {
      for (const osc of oscs) {
        try {
          osc.stop();
        } catch {
          // Already stopped
        }
      }
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
      this.busGain = null;
      this.reverbDelayL = null;
      this.reverbDelayR = null;
    }, Math.ceil(fadeSec * 1000) + 60);
  }

  private ensureBus(ctx: AudioContext): void {
    if (this.busGain) return;
    const bus = ctx.createGain();
    bus.gain.value = soundEngine.isMuted() ? 0.0001 : 0.72;

    // Simple gothic cathedral feedback delay reverb (dual-tap)
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.21;
    delayR.delayTime.value = 0.34;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.36;
    fbR.gain.value = 0.32;

    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1600;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.34;

    bus.connect(ctx.destination);
    bus.connect(delayL);
    delayL.connect(damp);
    damp.connect(delayR);
    delayR.connect(fbL);
    fbL.connect(delayL);
    delayL.connect(fbR);
    fbR.connect(delayR);
    delayL.connect(wetGain);
    delayR.connect(wetGain);
    wetGain.connect(ctx.destination);

    this.busGain = bus;
    this.reverbDelayL = delayL;
    this.reverbDelayR = delayR;
    this.activeNodes.push(bus, delayL, delayR, fbL, fbR, damp, wetGain);
  }

  private startDrone(ctx: AudioContext): void {
    if (!this.busGain || this.droneStarted) return;
    this.droneStarted = true;
    const now = ctx.currentTime;

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, now);
    droneGain.gain.linearRampToValueAtTime(0.16, now + 1.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.linearRampToValueAtTime(320, now + 11.0);
    filter.Q.value = 1.6;

    // D1 (36.71 Hz) + slightly detuned D1 + A1 (55 Hz)
    const freqs: Array<[number, OscillatorType, number]> = [
      [36.71, 'sawtooth', 0.45],
      [36.92, 'sawtooth', 0.38],
      [55.0, 'triangle', 0.32],
      [73.42, 'sine', 0.22],
    ];

    for (const [freq, type, vol] of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.value = vol;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      this.activeOscs.push(osc);
      this.activeNodes.push(osc, g);
    }

    filter.connect(droneGain);
    droneGain.connect(this.busGain);
    this.activeNodes.push(filter, droneGain);
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private playOrganChord(notes: number[], durationSec: number, volume: number, cutoffHz: number): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;

    const now = ctx.currentTime;
    const chordGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz * 0.6, now);
    filter.frequency.linearRampToValueAtTime(cutoffHz, now + 0.65);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, cutoffHz * 0.45), now + durationSec);
    filter.Q.value = 0.9;

    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(volume, now + 0.38);
    chordGain.gain.setValueAtTime(volume * 0.88, now + durationSec * 0.7);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.35);

    filter.connect(chordGain);
    chordGain.connect(this.busGain);
    this.activeNodes.push(filter, chordGain);

    const perVoice = 1 / Math.max(1, notes.length);
    for (const midi of notes) {
      const baseFreq = this.midiToFreq(midi);
      // Principal 8' + Octave 4' pipe organ layering
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const vGain1 = ctx.createGain();
      const vGain2 = ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(baseFreq, now);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseFreq * 2.002, now);

      vGain1.gain.value = perVoice * 0.72;
      vGain2.gain.value = perVoice * 0.34;

      osc1.connect(vGain1);
      osc2.connect(vGain2);
      vGain1.connect(filter);
      vGain2.connect(filter);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.4);
      osc2.stop(now + durationSec + 0.4);

      this.activeOscs.push(osc1, osc2);
      this.activeNodes.push(osc1, osc2, vGain1, vGain2);
    }
  }

  private playSubSwell(freq: number, durationSec: number, volume: number): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + durationSec);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(volume, now + durationSec * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(g);
    g.connect(this.busGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
    this.activeOscs.push(osc);
    this.activeNodes.push(osc, g);
  }

  private playIronGateGroan(): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    const now = ctx.currentTime;
    const dur = 2.1;

    // Metallic groan via FM-like detuned sawtooth pair through resonant bandpass
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(78, now);
    oscA.frequency.exponentialRampToValueAtTime(52, now + dur);
    oscB.frequency.setValueAtTime(83.5, now);
    oscB.frequency.exponentialRampToValueAtTime(55.2, now + dur);

    bp.type = 'bandpass';
    bp.Q.value = 5.0;
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.linearRampToValueAtTime(190, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    oscA.connect(bp);
    oscB.connect(bp);
    bp.connect(gain);
    gain.connect(this.busGain);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + dur + 0.05);
    oscB.stop(now + dur + 0.05);
    this.activeOscs.push(oscA, oscB);
    this.activeNodes.push(oscA, oscB, bp, gain);
  }

  private playSealExplosionThunder(): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    const now = ctx.currentTime;

    // 1. Massive sub-bass impact drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 1.3);
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(260, now);

    sub.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(this.busGain);
    sub.start(now);
    sub.stop(now + 1.5);
    this.activeOscs.push(sub);
    this.activeNodes.push(sub, subLp, subGain);

    // 2. Crackling thunderclap & seal rupture noise burst
    this.playThunderRoll(2.6, 0.46);

    // 3. Crystalline arcane seal shatter partials
    const shards = [880, 1174.6, 1567.9, 2093, 2637];
    shards.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.025;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.65);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(g);
      g.connect(this.busGain!);
      osc.start(t);
      osc.stop(t + 0.75);
      this.activeOscs.push(osc);
      this.activeNodes.push(osc, g);
    });
  }

  private playThunderRoll(durationSec: number, volume: number): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    const now = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Brown-ish modulated rumble noise
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.06 * white) / 1.06;
      const crack = t < 0.08 ? white * 0.45 * (1 - t / 0.08) : 0;
      const env = Math.pow(1 - t, 1.35) * (0.75 + 0.25 * Math.sin(t * 28));
      data[i] = (lastOut * 3.4 + crack) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.busGain);
    src.start(now);

    this.activeOscs.push(src);
    this.activeNodes.push(src, filter, gain);
  }

  private playCathedralBell(baseFreq: number, durationSec: number, volume: number): void {
    const ctx = soundEngine.getAudioContext();
    if (!ctx || !this.busGain || this.disposed) return;
    const now = ctx.currentTime;

    // Classic church bell partial ratios (hum, prime, minor third, fifth, nominal)
    const partials: Array<[number, number, number]> = [
      [0.5, 0.42, 1.0],
      [1.0, 0.52, 0.9],
      [1.189, 0.32, 0.72],
      [1.5, 0.24, 0.62],
      [2.0, 0.28, 0.55],
      [2.756, 0.14, 0.35],
    ];

    for (const [ratio, amp, decayFactor] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * ratio, now);
      const d = durationSec * decayFactor;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(volume * amp, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      osc.connect(g);
      g.connect(this.busGain);
      osc.start(now);
      osc.stop(now + d + 0.05);
      this.activeOscs.push(osc);
      this.activeNodes.push(osc, g);
    }
  }
}
