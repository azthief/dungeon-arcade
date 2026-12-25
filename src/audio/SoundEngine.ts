import { HeroVoices, VoiceCue } from './HeroVoices';
import type { BossType, ClassId } from '../types/game';
import type { SecretMidBossArchetype } from '../entities/SecretMidBoss';
import type { ImpactKind } from '../graphics/Impact';
import type { AudioManifestSection, SfxId } from '../assets/AssetManifest';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import { CombatAudio, type CombatCue } from './CombatAudio';
import { ArcadeMusic } from './ArcadeMusic';
import type { BgmTrack, Intensity, Track } from './Score';

export type { BgmTrack } from './Score';
export type BossEntranceId = BossType | SecretMidBossArchetype | 'enthralled_griffin';

interface ExternalBgmConfig {
  url: string;
  volume: number;
  loop: boolean;
}

interface ExternalSfxConfig {
  url: string;
  volume: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;
  private voices?: HeroVoices;
  private currentTrack: BgmTrack = 'none';
  private music?: ArcadeMusic;
  private combat?: CombatAudio;

  // External audio override state (automatic silent fallback to Web Audio synth on error)
  private externalBgmConfigs = new Map<Track, ExternalBgmConfig>();
  private failedBgmTracks = new Set<Track>();
  private activeExternalBgm: HTMLAudioElement | null = null;
  private activeExternalBgmVolume = 0.65;
  private externalBgmPendingUnlock = false;

  private externalSfxConfigs = new Map<SfxId, ExternalSfxConfig>();
  private externalSfxBuffers = new Map<SfxId, AudioBuffer>();
  private externalSfxRawBytes = new Map<SfxId, ArrayBuffer>();
  private loadingSfx = new Map<SfxId, Promise<void>>();
  private failedSfx = new Set<SfxId>();
  private lastCast = new Map<SfxId, number>();
  private breath?: { source: AudioBufferSourceNode; gain: GainNode; start: number };
  private wingBeat = -1;

  /**
   * Registers optional external BGM & SFX overrides from public/assets/manifest.json.
   * Disabled entries are ignored; missing/corrupt files silently fall back to built-in synth.
   */
  public configureManifestAudio(audio?: AudioManifestSection): void {
    this.externalBgmConfigs.clear();
    this.failedBgmTracks.clear();
    this.externalSfxConfigs.clear();
    this.externalSfxBuffers.clear();
    this.externalSfxRawBytes.clear();
    this.loadingSfx.clear();
    this.failedSfx.clear();
    this.lastCast.clear();
    this.stopBreath();

    if (!audio) return;

    if (audio.bgm) {
      for (const [track, entry] of Object.entries(audio.bgm)) {
        if (!entry?.enabled || !entry.path?.trim()) continue;
        this.externalBgmConfigs.set(track as Track, {
          url: resolvePublicAssetUrl(entry.path),
          volume: Math.max(0, Math.min(1, entry.volume ?? 0.65)),
          loop: entry.loop ?? track !== 'victory',
        });
      }
    }

    if (audio.sfx) {
      for (const [sfxKey, entry] of Object.entries(audio.sfx)) {
        if (!entry?.enabled || !entry.path?.trim()) continue;
        const id = sfxKey as SfxId;
        this.externalSfxConfigs.set(id, {
          url: resolvePublicAssetUrl(entry.path),
          volume: Math.max(0, Math.min(1, entry.volume ?? 0.8)),
        });
        // Stage preload requests just the encounters on the selected route.
        if (!id.startsWith('entry_')) this.preloadExternalSfx(id);
      }
    }
  }

  private preloadExternalSfx(id: SfxId): void {
    const cfg = this.externalSfxConfigs.get(id);
    if (!cfg || this.loadingSfx.has(id) || this.failedSfx.has(id) || this.externalSfxBuffers.has(id)) {
      return;
    }
    const raw = this.externalSfxRawBytes.get(id);
    const bytes = raw
      ? Promise.resolve(raw)
      : fetch(cfg.url).then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        });
    // Keep the same in-flight request through decode. A cold encounter can
    // start before decode completes, particularly in the dragon's lair.
    const ready = bytes
      .then(async (buf) => {
        if (this.externalSfxConfigs.get(id) !== cfg) return;
        if (!this.ctx) {
          this.externalSfxRawBytes.set(id, buf);
          return;
        }
        this.externalSfxRawBytes.delete(id);
        const decoded = await this.ctx.decodeAudioData(buf);
        if (this.externalSfxConfigs.get(id) === cfg) this.externalSfxBuffers.set(id, decoded);
      })
      .catch(() => {
        if (this.externalSfxConfigs.get(id) === cfg) this.failedSfx.add(id);
      })
      .finally(() => {
        if (this.loadingSfx.get(id) === ready) this.loadingSfx.delete(id);
      });
    this.loadingSfx.set(id, ready);
  }

  private tryPlayExternalSfx(id: SfxId, playbackRate = 1.0, minGap = 0, level = 1): boolean {
    const cfg = this.externalSfxConfigs.get(id);
    if (!cfg || this.failedSfx.has(id)) return false;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return false;
    if (this.muted) return true;

    const now = this.ctx.currentTime;
    if (minGap && now - (this.lastCast.get(id) ?? -Infinity) < minGap) return true;
    const buffer = this.externalSfxBuffers.get(id);
    if (!buffer) {
      this.preloadExternalSfx(id);
      return false;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.5, Math.min(2.0, playbackRate));
      const gain = this.ctx.createGain();
      gain.gain.value = cfg.volume * level;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      if (minGap) this.lastCast.set(id, now);
      return true;
    } catch {
      this.failedSfx.add(id);
      return false;
    }
  }

  // The rendered pose has the authoritative clock, including on guests.
  // Seek past the attack transient if the sample finishes loading mid-cast.
  public syncBreath(elapsedMs: number, wingBeat?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || this.muted || ctx.state !== 'running') return;
    const offset = Math.max(0, elapsedMs / 1000);
    if (this.breath && Math.abs(ctx.currentTime - this.breath.start - offset) > 0.32) {
      this.stopBreath();
    }
    if (wingBeat !== undefined && wingBeat !== this.wingBeat) {
      this.wingBeat = wingBeat;
      this.playWing();
    }
    if (this.breath) return;
    const sample = this.externalSfxBuffers.get('vesper_breath');
    if (!sample || offset >= sample.duration) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = sample;
    const volume = this.externalSfxConfigs.get('vesper_breath')?.volume ?? 0.84;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(offset > 0.05 ? 0 : volume, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    source.connect(gain).connect(this.sfxGain);
    source.start(now, offset);
    this.breath = { source, gain, start: now - offset };
  }

  public stopBreath(): void {
    this.wingBeat = -1;
    if (!this.breath || !this.ctx) return;
    const { gain, source } = this.breath;
    this.breath = undefined;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.03);
    source.stop(now + 0.15);
  }

  public playWing(): void {
    this.tryPlayExternalSfx('wing', 0.91 + Math.random() * 0.15, 0.15);
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.bgmGain.gain.value = 0.26;
      this.sfxGain.gain.value = 0.55;
      this.bgmGain.connect(this.masterGain);
      this.combat = new CombatAudio(this.ctx, this.sfxGain);
      this.music = new ArcadeMusic(this.ctx, this.bgmGain);
      this.music.muted = this.muted;
      // Catch simultaneous area-hit and spell peaks on the effects bus.
      // Speech and the score keep their existing gains and voice ducking.
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -7;
      limiter.knee.value = 5;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.095;
      this.sfxGain.connect(limiter).connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.voices = new HeroVoices(this.ctx, this.masterGain, this.bgmGain, this.sfxGain);

      // Decode any pre-fetched external SFX buffers now that AudioContext exists
      for (const id of Array.from(this.externalSfxRawBytes.keys())) {
        this.preloadExternalSfx(id);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.externalBgmPendingUnlock && this.activeExternalBgm && !this.muted) {
      this.externalBgmPendingUnlock = false;
      this.activeExternalBgm.play().catch(() => {
        this.externalBgmPendingUnlock = true;
      });
    }
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  public isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.music) this.music.muted = this.muted;
    if (this.muted) {
      this.voices?.stop();
      this.stopBreath();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
    if (this.activeExternalBgm) {
      this.activeExternalBgm.muted = this.muted;
      this.activeExternalBgm.volume = this.muted ? 0 : this.activeExternalBgmVolume * 0.72;
    }
    return this.muted;
  }

  public playBgm(track: BgmTrack): void {
    if (this.currentTrack === track && (this.music?.track === track || this.activeExternalBgm !== null)) return;
    this.stopBgm();
    this.currentTrack = track;
    if (track === 'none') return;
    this.unlock();

    // Try manifest external BGM file first; silently fall back to Web Audio synth on failure
    const extCfg = this.externalBgmConfigs.get(track);
    if (extCfg && !this.failedBgmTracks.has(track)) {
      const audio = new Audio(extCfg.url);
      audio.loop = extCfg.loop;
      audio.preload = 'auto';
      audio.muted = this.muted;
      audio.volume = this.muted ? 0 : extCfg.volume * 0.72;
      this.activeExternalBgm = audio;
      this.activeExternalBgmVolume = extCfg.volume;
      this.externalBgmPendingUnlock = false;

      const fallbackToSynth = () => {
        if (this.activeExternalBgm !== audio) return;
        this.failedBgmTracks.add(track);
        this.activeExternalBgm = null;
        this.externalBgmPendingUnlock = false;
        audio.pause();
        audio.src = '';
        if (this.currentTrack === track) {
          this.music?.start(track);
        }
      };

      audio.addEventListener('error', fallbackToSynth, { once: true });
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch((err: unknown) => {
          const name = (err as { name?: string })?.name;
          if (this.activeExternalBgm !== audio) return;
          if (name === 'NotAllowedError') {
            // Autoplay blocked before gesture; resume automatically on next unlock()
            this.externalBgmPendingUnlock = true;
          } else {
            fallbackToSynth();
          }
        });
      }
      return;
    }

    this.music?.start(track);
  }

  public setBattleIntensity(level: Intensity): void {
    if (this.music) this.music.intensity = level;
  }

  public stopBgm(): void {
    this.music?.stop();
    if (this.activeExternalBgm) {
      this.activeExternalBgm.pause();
      this.activeExternalBgm.currentTime = 0;
      this.activeExternalBgm.src = '';
      this.activeExternalBgm = null;
    }
    this.externalBgmPendingUnlock = false;
    this.currentTrack = 'none';
  }

  private playSynthNote(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    dest: AudioNode,
    filterHz: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.04, duration));
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playDrumKick(startTime: number, volume: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.11);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.12);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + 0.13);
  }

  private playDrumSnare(startTime: number, volume: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 900;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.085);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(startTime);
  }

  // ==================== SFX ====================

  private playCombat(cue: CombatCue, override?: SfxId, pitch = 1, pan = 0): void {
    this.unlock();
    if (this.muted || !this.combat?.accept(cue)) return;
    if (override && this.tryPlayExternalSfx(override, pitch)) return;
    this.combat.play(cue, pitch, pan);
  }

  public playSwing(pitch = 1.0): void {
    this.playCombat('swing', 'swing', pitch * (0.97 + Math.random() * 0.06));
  }

  public playHit(heavy = false): void {
    this.playImpact(heavy ? 'heavy' : 'light');
  }

  public playImpact(kind: ImpactKind, pan = 0): void {
    if (kind === 'block') {
      this.playGuard(false, pan);
      return;
    }
    const big = kind === 'heavy' || kind === 'finish';
    this.playCombat(kind, big ? 'hit_heavy' : 'hit', 0.96 + Math.random() * 0.08, pan);
  }

  public playGuard(parry = false, pan = 0): void {
    const cue = parry ? 'parry' : 'guard';
    this.playCombat(cue, cue, parry ? 1 : 0.97 + Math.random() * 0.06, pan);
  }

  public playJump(): void {
    if (this.tryPlayExternalSfx('jump')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDash(): void {
    if (this.tryPlayExternalSfx('dash')) return;
    this.playSwing(1.5);
  }

  public playSlide(): void {
    if (this.tryPlayExternalSfx('slide')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Gritty floor-friction noise sweep
    const dur = 0.24;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * (1 - t * 0.85);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);

    // Low-mid arcade slide glide
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.19);
    oGain.gain.setValueAtTime(0.24, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playBackhop(): void {
    if (this.tryPlayExternalSfx('backhop')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp agile backward spring tone
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.11);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);

    // Subtle crisp air-evade whoosh
    const dur = 0.085;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
  }

  public playMagic(): void {
    if (this.tryPlayExternalSfx('magic', 0.9 + Math.random() * 0.19, 0.07)) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      this.playSynthNote(f, now + i * 0.045, 0.35, 'sawtooth', 0.16, this.sfxGain, 3200);
    });
  }

  public playMegaCrash(): void {
    if (this.tryPlayExternalSfx('mega_crash')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Deep sub-bass detonation impact
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(165, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.44);
    subGain.gain.setValueAtTime(0.48, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    subOsc.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 0.48);

    // 2. Wide shockwave explosion noise burst
    const dur = 0.42;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.45);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.85;
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.5, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);

    // 3. Dramatic arcade desperation power-burst chord sweep
    const chord = [330, 494, 659, 988];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(f * 1.18, now + idx * 0.015);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, now + 0.34);
      g.gain.setValueAtTime(0.14, now + idx * 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.015);
      osc.stop(now + 0.38);
    });
  }

  public playLightning(hazardDistance?: number): void {
    // Bridge traps can fire just off camera. Keep the full thunderclap
    // for a direct strike and leave room for a sustained breath underneath.
    const trap = hazardDistance !== undefined;
    const level = trap ? 0.74 - 0.54 * Math.min(1, hazardDistance / 560) : this.breath ? 0.76 : 1;
    const rate = (trap ? 0.77 : 0.92) + Math.random() * 0.16;
    if (this.tryPlayExternalSfx('lightning', rate, 0.15, level)) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playDrumSnare(now, 0.45 * level, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.28);
    gain.gain.setValueAtTime(0.28 * level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playHolyWater(): void {
    if (this.tryPlayExternalSfx('holy_water')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playDrumSnare(now, 0.3, this.sfxGain);
    this.playSynthNote(880, now, 0.18, 'triangle', 0.16, this.sfxGain, 4000);
    this.playSynthNote(1220, now + 0.03, 0.24, 'sine', 0.14, this.sfxGain, 4000);
  }

  public playHeal(): void {
    if (this.tryPlayExternalSfx('heal')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      this.playSynthNote(f, now + i * 0.06, 0.24, 'sine', 0.2, this.sfxGain, 3600);
    });
  }

  public playPickup(): void {
    if (this.tryPlayExternalSfx('pickup')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSynthNote(740, now, 0.08, 'square', 0.14, this.sfxGain, 2600);
    this.playSynthNote(1108, now + 0.06, 0.14, 'square', 0.14, this.sfxGain, 2600);
  }

  public playMenuTick(): void {
    if (this.tryPlayExternalSfx('menu_tick')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSynthNote(680, now, 0.05, 'triangle', 0.14, this.sfxGain, 2400);
  }

  public playMenuOpen(): void {
    if (this.tryPlayExternalSfx('menu_open')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSynthNote(420, now, 0.08, 'triangle', 0.16, this.sfxGain, 2400);
    this.playSynthNote(640, now + 0.05, 0.1, 'triangle', 0.16, this.sfxGain, 2400);
  }

  public playBossSlam(): void {
    this.playCombat('slam', 'boss_slam', 0.94 + Math.random() * 0.1);
  }

  public preloadBossEntrance(boss: BossEntranceId): void {
    this.preloadExternalSfx(`entry_${boss}`);
  }

  public playBossEntrance(boss: BossEntranceId): void {
    const id: SfxId = `entry_${boss}`;
    if (this.tryPlayExternalSfx(id)) return;
    const ready = this.loadingSfx.get(id);
    if (!ready) return this.playBossRoar();
    // Never play a delayed introduction over the first attack.
    const deadline = performance.now() + 850;
    void ready.then(() => {
      if (this.muted || performance.now() >= deadline) return;
      if (!this.tryPlayExternalSfx(id)) this.playBossRoar();
    });
  }

  public playBossRoar(): void {
    this.playCombat('roar', 'boss_roar', 0.91 + Math.random() * 0.16);
  }

  public playGoChime(): void {
    if (this.tryPlayExternalSfx('go_chime')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587, 740, 880, 1174].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      this.playSynthNote(f, now + idx * 0.065, 0.16, 'square', 0.15, this.sfxGain, 2800);
    });
  }

  public playCoinBuy(): void {
    if (this.tryPlayExternalSfx('coin_buy')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSynthNote(988, now, 0.07, 'square', 0.15, this.sfxGain, 3200);
    this.playSynthNote(1318, now + 0.06, 0.12, 'square', 0.16, this.sfxGain, 3600);
    this.playSynthNote(1568, now + 0.12, 0.18, 'triangle', 0.15, this.sfxGain, 3800);
  }

  public playTrapTelegraph(): void {
    if (this.tryPlayExternalSfx('trap_telegraph', 0.95 + Math.random() * 0.14, 0.12)) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSynthNote(480, now, 0.06, 'triangle', 0.1, this.sfxGain, 1800);
    this.playSynthNote(640, now + 0.05, 0.06, 'triangle', 0.09, this.sfxGain, 2000);
  }

  public playTrapTrigger(): void {
    if (this.tryPlayExternalSfx('trap_trigger')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playDrumSnare(now, 0.26, this.sfxGain);
    this.playSynthNote(260, now, 0.12, 'sawtooth', 0.18, this.sfxGain, 1500);
  }

  public playTeleport(): void {
    if (this.tryPlayExternalSfx('teleport')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDoorEnter(): void {
    if (this.tryPlayExternalSfx('door_enter')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy gothic stone/iron door rumble + arcane chime
    this.playDrumKick(now, 0.36, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.34);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
    this.playSynthNote(523, now + 0.06, 0.16, 'triangle', 0.14, this.sfxGain, 2600);
    this.playSynthNote(659, now + 0.14, 0.22, 'triangle', 0.15, this.sfxGain, 2800);
  }

  public playStunStrike(): void {
    if (this.tryPlayExternalSfx('stun_strike')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy crushing impact + high dizzy ring
    this.playDrumKick(now, 0.48, this.sfxGain);
    this.playDrumSnare(now + 0.02, 0.34, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.22);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
    this.playSynthNote(1240, now + 0.04, 0.14, 'sine', 0.13, this.sfxGain, 3800);
    this.playSynthNote(1560, now + 0.1, 0.18, 'sine', 0.11, this.sfxGain, 4200);
  }

  public playRisingLauncher(): void {
    if (this.tryPlayExternalSfx('rising_launcher')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Sweeping upward blade lift
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.19);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);
    this.playSwing(1.45);
  }

  public playWeaponEquip(): void {
    if (this.tryPlayExternalSfx('weapon_equip')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Metallic blade unsheathe shimmer
    this.playSynthNote(880, now, 0.08, 'triangle', 0.16, this.sfxGain, 3800);
    this.playSynthNote(1318, now + 0.045, 0.12, 'square', 0.13, this.sfxGain, 4200);
    this.playSynthNote(1760, now + 0.095, 0.18, 'sine', 0.14, this.sfxGain, 4800);
  }

  public playTreasureFanfare(): void {
    if (this.tryPlayExternalSfx('treasure_fanfare')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      this.playSynthNote(
        f,
        now + idx * 0.075,
        idx === notes.length - 1 ? 0.38 : 0.14,
        'square',
        0.15,
        this.sfxGain,
        3400
      );
    });
  }

  public playCoinTick(pitchIndex = 0): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp, rising arcade coin chime as flying coins land on the HUD GOLD counter
    const semitones = [0, 2, 4, 5, 7, 9, 11, 12];
    const semi = semitones[Math.abs(pitchIndex) % semitones.length];
    const baseFreq = 1280 * Math.pow(2, semi / 12);
    this.playSynthNote(baseFreq, now, 0.055, 'triangle', 0.13, this.sfxGain, 4800);
    this.playSynthNote(baseFreq * 1.5, now + 0.022, 0.075, 'sine', 0.11, this.sfxGain, 5600);
  }

  public playBodyThud(heavy = true): void {
    this.playCombat(heavy ? 'land' : 'bounce', undefined, 0.94 + Math.random() * 0.12);
  }

  public playFate(awakened: boolean): void {
    if (this.muted) return;
    this.unlock();
    if (this.sfxGain) this.music?.playFate(awakened, this.sfxGain);
  }

  public preloadVoices(classId: ClassId): void {
    this.unlock();
    this.voices?.preload(classId);
  }

  /** Returns the preloaded clip length so the subtitle can follow the spoken line. */
  public playHeroVoiceShout(classId: ClassId, cue: VoiceCue, local: boolean): number {
    if (!this.muted) {
      this.unlock();
      void this.voices?.play(classId, cue, local);
    }
    return this.voices?.durationMs(classId, cue) ?? 0;
  }

  public stopVoice(): void {
    this.voices?.stop();
  }
}

export const soundEngine = new SoundEngine();
