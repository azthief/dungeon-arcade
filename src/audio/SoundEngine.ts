import type { ImpactKind } from '../graphics/Impact';
import type { AudioManifestSection, SfxId } from '../assets/AssetManifest';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';

export type BgmTrack =
  | 'none'
  | 'title'
  | 'stage'
  | 'boss'
  | 'stage2a'
  | 'boss2a'
  | 'stage2b'
  | 'boss2b'
  | 'stage3'
  | 'boss3'
  | 'stage4'
  | 'boss4'
  | 'stage5'
  | 'boss5'
  | 'shop'
  | 'secret'
  | 'victory'
  | 'ending';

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
  private currentTrack: BgmTrack = 'none';
  private stepTimer: number | null = null;
  private stepIndex = 0;

  // External audio override state (automatic silent fallback to Web Audio synth on error)
  private externalBgmConfigs = new Map<Exclude<BgmTrack, 'none'>, ExternalBgmConfig>();
  private failedBgmTracks = new Set<Exclude<BgmTrack, 'none'>>();
  private activeExternalBgm: HTMLAudioElement | null = null;
  private activeExternalBgmVolume = 0.65;
  private externalBgmPendingUnlock = false;

  private externalSfxConfigs = new Map<SfxId, ExternalSfxConfig>();
  private externalSfxBuffers = new Map<SfxId, AudioBuffer>();
  private externalSfxRawBytes = new Map<SfxId, ArrayBuffer>();
  private loadingSfx = new Set<SfxId>();
  private failedSfx = new Set<SfxId>();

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

    if (!audio) return;

    if (audio.bgm) {
      for (const [track, entry] of Object.entries(audio.bgm)) {
        if (!entry?.enabled || !entry.path?.trim()) continue;
        this.externalBgmConfigs.set(track as Exclude<BgmTrack, 'none'>, {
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
        this.preloadExternalSfx(id);
      }
    }
  }

  private preloadExternalSfx(id: SfxId): void {
    const cfg = this.externalSfxConfigs.get(id);
    if (!cfg || this.loadingSfx.has(id) || this.failedSfx.has(id) || this.externalSfxBuffers.has(id)) {
      return;
    }
    this.loadingSfx.add(id);
    fetch(cfg.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        this.externalSfxRawBytes.set(id, buf);
        this.tryDecodeCachedSfx(id);
      })
      .catch(() => {
        this.failedSfx.add(id);
      })
      .finally(() => {
        this.loadingSfx.delete(id);
      });
  }

  private tryDecodeCachedSfx(id: SfxId): void {
    if (!this.ctx || this.externalSfxBuffers.has(id) || this.failedSfx.has(id)) return;
    const raw = this.externalSfxRawBytes.get(id);
    if (!raw) return;
    this.externalSfxRawBytes.delete(id);
    // Pass a copy because decodeAudioData detaches the ArrayBuffer
    this.ctx
      .decodeAudioData(raw.slice(0))
      .then((decoded) => {
        this.externalSfxBuffers.set(id, decoded);
      })
      .catch(() => {
        this.failedSfx.add(id);
      });
  }

  private tryPlayExternalSfx(id: SfxId, playbackRate = 1.0): boolean {
    const cfg = this.externalSfxConfigs.get(id);
    if (!cfg || this.failedSfx.has(id)) return false;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return false;
    if (this.muted) return true;

    const buffer = this.externalSfxBuffers.get(id);
    if (!buffer) {
      if (this.externalSfxRawBytes.has(id)) {
        this.tryDecodeCachedSfx(id);
      } else {
        this.preloadExternalSfx(id);
      }
      return false;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.5, Math.min(2.0, playbackRate));
      const gain = this.ctx.createGain();
      gain.gain.value = cfg.volume;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(this.ctx.currentTime);
      return true;
    } catch {
      this.failedSfx.add(id);
      return false;
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.bgmGain.gain.value = 0.26;
      this.sfxGain.gain.value = 0.55;
      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Decode any pre-fetched external SFX buffers now that AudioContext exists
      for (const id of Array.from(this.externalSfxRawBytes.keys())) {
        this.tryDecodeCachedSfx(id);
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
    if (this.currentTrack === track && (this.stepTimer !== null || this.activeExternalBgm !== null)) return;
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
        if (this.currentTrack === track && this.stepTimer === null) {
          this.startSynthBgm(track);
        }
      };

      audio.addEventListener('error', fallbackToSynth, { once: true });
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch((err: unknown) => {
          const name = (err as { name?: string })?.name;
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

    this.startSynthBgm(track);
  }

  private startSynthBgm(track: Exclude<BgmTrack, 'none'>): void {
    this.stepIndex = 0;

    // Dark fantasy harmonic minor / phrygian arcade sequences (MIDI note numbers)
    const configs: Record<
      Exclude<BgmTrack, 'none'>,
      {
        bpm: number;
        lead: number[];
        bass: number[];
        arp: number[];
        leadWave?: OscillatorType;
        leadFilter?: number;
        arpWave?: OscillatorType;
        drums?: 'none' | 'stage' | 'boss' | 'crypt' | 'organ' | 'foundry' | 'eclipse' | 'metal';
      }
    > = {
      title: {
        bpm: 102,
        lead: [62, 0, 65, 69, 68, 0, 65, 64, 62, 0, 61, 64, 65, 0, 64, 61],
        bass: [38, 38, 0, 38, 41, 41, 0, 41, 37, 37, 0, 37, 38, 0, 45, 0],
        arp: [50, 53, 57, 53, 50, 53, 56, 53, 49, 52, 57, 52, 50, 53, 57, 62],
        drums: 'none',
      },
      stage: {
        bpm: 136,
        lead: [64, 0, 67, 71, 72, 71, 67, 64, 66, 0, 67, 69, 67, 66, 63, 0, 64, 67, 71, 76, 75, 71, 67, 66, 64, 0, 63, 64, 67, 66, 64, 0],
        bass: [40, 40, 47, 40, 40, 40, 48, 47, 43, 43, 50, 43, 39, 39, 47, 39, 40, 40, 47, 40, 45, 45, 52, 45, 47, 47, 42, 47, 40, 40, 39, 39],
        arp: [52, 55, 59, 64, 52, 55, 60, 59, 55, 59, 62, 59, 51, 54, 59, 63],
        drums: 'stage',
      },
      boss: {
        bpm: 162,
        lead: [62, 63, 62, 0, 69, 68, 65, 63, 62, 65, 68, 70, 69, 0, 65, 62, 74, 73, 74, 70, 69, 68, 65, 63, 62, 63, 65, 68, 69, 65, 63, 61],
        bass: [38, 38, 38, 39, 38, 38, 41, 39, 38, 38, 38, 44, 45, 45, 41, 38, 38, 38, 50, 38, 41, 41, 44, 41, 45, 45, 44, 41, 38, 39, 37, 37],
        arp: [50, 53, 56, 62, 50, 53, 58, 62, 51, 55, 58, 63, 49, 52, 57, 61],
        leadWave: 'sawtooth',
        drums: 'boss',
      },
      // Stage 2A: Catacombs — eerie phrygian-diminished crypt theme
      stage2a: {
        bpm: 124,
        lead: [57, 0, 58, 61, 64, 0, 63, 61, 58, 0, 57, 56, 57, 0, 61, 0, 64, 0, 65, 64, 61, 58, 57, 0, 56, 57, 58, 61, 60, 58, 57, 0],
        bass: [33, 33, 0, 34, 33, 33, 40, 34, 33, 33, 0, 39, 40, 40, 34, 33, 33, 33, 45, 33, 38, 38, 41, 38, 37, 37, 40, 37, 33, 33, 32, 32],
        arp: [57, 60, 64, 69, 58, 61, 64, 70, 57, 60, 63, 69, 56, 59, 64, 68],
        leadWave: 'triangle',
        leadFilter: 1350,
        arpWave: 'sine',
        drums: 'crypt',
      },
      // Stage 2A Boss: Ossian, Arch-Lich of Bones — frantic necromantic baroque synth
      boss2a: {
        bpm: 166,
        lead: [69, 70, 69, 64, 72, 70, 69, 68, 69, 72, 76, 75, 72, 0, 69, 64, 77, 76, 75, 72, 76, 72, 70, 69, 68, 69, 70, 72, 75, 72, 70, 68],
        bass: [33, 33, 45, 33, 34, 34, 46, 34, 33, 33, 40, 33, 32, 32, 44, 32, 33, 33, 45, 33, 36, 36, 48, 36, 39, 39, 44, 39, 33, 34, 32, 32],
        arp: [57, 61, 64, 69, 58, 61, 65, 70, 57, 60, 64, 69, 56, 59, 63, 68],
        leadWave: 'sawtooth',
        leadFilter: 1950,
        arpWave: 'square',
        drums: 'boss',
      },
      // Stage 2B: Crimson Cloister — solemn gothic pipe-organ anthem
      stage2b: {
        bpm: 132,
        lead: [62, 65, 69, 0, 70, 69, 67, 65, 64, 67, 70, 0, 69, 67, 65, 64, 62, 69, 74, 0, 73, 74, 76, 74, 70, 69, 67, 65, 64, 65, 62, 0],
        bass: [38, 38, 45, 38, 34, 34, 41, 34, 36, 36, 43, 36, 33, 33, 40, 33, 38, 38, 45, 38, 41, 41, 48, 41, 39, 39, 43, 39, 37, 37, 38, 38],
        arp: [50, 57, 62, 57, 46, 53, 58, 53, 48, 55, 60, 55, 45, 52, 57, 61],
        leadWave: 'sawtooth',
        leadFilter: 1450,
        arpWave: 'triangle',
        drums: 'organ',
      },
      // Stage 2B Boss: Archbishop Carmilla — aristocratic crimson opera frenzy
      boss2b: {
        bpm: 170,
        lead: [74, 0, 73, 74, 77, 76, 74, 70, 69, 70, 74, 73, 69, 0, 67, 65, 74, 77, 81, 79, 77, 76, 74, 73, 74, 70, 69, 67, 65, 64, 65, 61],
        bass: [38, 38, 50, 38, 38, 38, 46, 45, 34, 34, 46, 34, 33, 33, 45, 33, 38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 46, 43, 45, 45, 37, 37],
        arp: [50, 53, 57, 62, 58, 53, 50, 53, 49, 52, 57, 61, 50, 57, 62, 65],
        leadWave: 'sawtooth',
        leadFilter: 2200,
        arpWave: 'triangle',
        drums: 'boss',
      },
      // Stage 3: Blood Foundry — heavy industrial metallic forge march
      stage3: {
        bpm: 138,
        lead: [55, 0, 56, 55, 58, 0, 61, 60, 58, 56, 55, 0, 53, 55, 58, 0, 60, 0, 61, 60, 58, 56, 55, 0, 56, 58, 61, 60, 58, 56, 55, 0],
        bass: [31, 31, 38, 31, 32, 32, 39, 32, 31, 31, 37, 31, 30, 30, 36, 30, 31, 31, 43, 31, 34, 34, 41, 34, 32, 32, 39, 32, 31, 32, 30, 30],
        arp: [43, 46, 50, 55, 44, 48, 51, 56, 43, 46, 49, 55, 42, 46, 50, 54],
        leadWave: 'sawtooth',
        leadFilter: 1550,
        arpWave: 'square',
        drums: 'foundry',
      },
      // Stage 3 Boss: Ignis, The Ironblood Colossus — thunderous molten anvil metal frenzy
      boss3: {
        bpm: 168,
        lead: [60, 61, 60, 55, 63, 61, 60, 58, 60, 63, 66, 65, 63, 0, 60, 55, 67, 66, 67, 63, 61, 60, 58, 56, 55, 58, 60, 63, 65, 63, 61, 59],
        bass: [31, 31, 31, 32, 31, 31, 34, 32, 31, 31, 37, 31, 32, 32, 38, 31, 31, 31, 43, 31, 34, 34, 46, 34, 36, 36, 43, 36, 31, 32, 30, 30],
        arp: [43, 46, 50, 55, 44, 47, 51, 56, 46, 49, 53, 58, 42, 46, 49, 55],
        leadWave: 'sawtooth',
        leadFilter: 2150,
        arpWave: 'sawtooth',
        drums: 'foundry',
      },
      // Stage 4: Tempest Spire Bridge — high-altitude gale & lightning gothic rush
      stage4: {
        bpm: 150,
        lead: [64, 67, 71, 0, 72, 71, 67, 66, 64, 0, 71, 74, 76, 74, 71, 69, 76, 0, 79, 78, 76, 72, 71, 67, 66, 69, 71, 74, 72, 71, 67, 0],
        bass: [40, 40, 47, 40, 36, 36, 43, 36, 35, 35, 42, 35, 39, 39, 47, 39, 40, 40, 52, 40, 43, 43, 50, 43, 41, 41, 48, 41, 39, 39, 40, 40],
        arp: [52, 55, 59, 64, 48, 52, 55, 60, 47, 51, 54, 59, 52, 59, 64, 67],
        leadWave: 'square',
        leadFilter: 2100,
        arpWave: 'triangle',
        drums: 'stage',
      },
      // Stage 4 Boss: Vesper, The Storm Wyrm — soaring dragon battle metal
      boss4: {
        bpm: 172,
        lead: [76, 74, 71, 76, 79, 78, 76, 71, 72, 74, 76, 79, 78, 74, 71, 67, 76, 79, 83, 81, 79, 76, 74, 72, 71, 74, 78, 76, 74, 71, 69, 67],
        bass: [40, 40, 40, 52, 36, 36, 36, 48, 38, 38, 38, 50, 35, 35, 47, 35, 40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 48, 45, 47, 47, 39, 39],
        arp: [52, 59, 64, 67, 60, 64, 67, 72, 59, 63, 66, 71, 52, 59, 64, 71],
        leadWave: 'sawtooth',
        leadFilter: 2350,
        arpWave: 'square',
        drums: 'metal',
      },
      // Stage 5: Throne of the Eclipse — grand final-assault gothic symphony
      stage5: {
        bpm: 144,
        lead: [62, 0, 65, 69, 70, 69, 65, 64, 62, 0, 69, 73, 74, 73, 70, 69, 74, 0, 77, 76, 74, 70, 69, 65, 64, 67, 70, 69, 65, 64, 61, 0],
        bass: [38, 38, 45, 38, 34, 34, 41, 34, 33, 33, 40, 33, 37, 37, 45, 37, 38, 38, 50, 38, 41, 41, 48, 41, 39, 39, 46, 39, 37, 37, 38, 38],
        arp: [50, 53, 57, 62, 46, 50, 53, 58, 45, 49, 52, 57, 50, 57, 62, 65],
        leadWave: 'sawtooth',
        leadFilter: 1850,
        arpWave: 'triangle',
        drums: 'eclipse',
      },
      // Final Boss: Ashvael, Sovereign of the Blood Eclipse — Pipe Organ + High-Tempo Metal
      boss5: {
        bpm: 176,
        lead: [74, 73, 74, 69, 77, 76, 74, 70, 69, 73, 76, 77, 76, 73, 69, 64, 74, 77, 81, 82, 81, 77, 76, 74, 73, 76, 79, 77, 76, 74, 73, 69],
        bass: [38, 38, 38, 50, 34, 34, 34, 46, 33, 33, 33, 45, 37, 37, 45, 37, 38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 46, 43, 45, 45, 37, 37],
        arp: [50, 57, 62, 65, 58, 62, 65, 70, 57, 61, 64, 69, 50, 57, 62, 69],
        leadWave: 'sawtooth',
        leadFilter: 2400,
        arpWave: 'square',
        drums: 'metal',
      },
      // Wandering Merchant Shop & Branch Route Select — warm gothic campfire lute
      shop: {
        bpm: 98,
        lead: [62, 0, 65, 69, 67, 0, 65, 64, 62, 0, 60, 62, 64, 0, 62, 0],
        bass: [38, 0, 45, 0, 41, 0, 45, 0, 36, 0, 43, 0, 38, 0, 45, 0],
        arp: [50, 57, 62, 57, 53, 57, 60, 57, 48, 55, 60, 55, 50, 57, 62, 57],
        leadWave: 'triangle',
        leadFilter: 1500,
        arpWave: 'sine',
        drums: 'none',
      },
      // Secret Chamber Ambush — tense occult sanctum synth
      secret: {
        bpm: 146,
        lead: [64, 67, 70, 0, 69, 67, 64, 63, 64, 0, 71, 70, 67, 64, 63, 0, 76, 75, 71, 70, 67, 64, 63, 64, 67, 0, 70, 69, 67, 63, 64, 0],
        bass: [40, 40, 47, 40, 46, 46, 40, 40, 43, 43, 50, 43, 39, 39, 46, 39],
        arp: [52, 55, 58, 64, 51, 54, 58, 63, 52, 55, 59, 64, 54, 58, 61, 66],
        leadWave: 'sawtooth',
        leadFilter: 1750,
        arpWave: 'triangle',
        drums: 'crypt',
      },
      victory: {
        bpm: 120,
        lead: [62, 66, 69, 74, 73, 74, 76, 0, 78, 76, 74, 73, 74, 0, 0, 0],
        bass: [38, 0, 45, 0, 43, 0, 45, 0, 47, 0, 45, 0, 38, 45, 50, 0],
        arp: [50, 54, 57, 62, 55, 59, 62, 67, 57, 61, 64, 69, 50, 54, 57, 62],
        drums: 'none',
      },
      // True Ending — Triumphant Dawn over Citadel of the Blood Eclipse (D Major / Lydian)
      ending: {
        bpm: 108,
        lead: [62, 0, 66, 69, 74, 0, 73, 71, 69, 0, 66, 67, 69, 0, 0, 0, 71, 0, 74, 76, 78, 0, 76, 74, 73, 0, 74, 76, 74, 0, 0, 0],
        bass: [38, 0, 45, 0, 42, 0, 47, 0, 43, 0, 50, 0, 45, 0, 52, 0, 47, 0, 54, 0, 43, 0, 50, 0, 45, 0, 52, 0, 38, 0, 45, 0],
        arp: [50, 54, 57, 62, 54, 57, 62, 66, 55, 59, 62, 67, 57, 61, 64, 69],
        leadWave: 'triangle',
        leadFilter: 2200,
        arpWave: 'sine',
        drums: 'none',
      },
    };

    const cfg = configs[track];
    const stepMs = (60 / cfg.bpm / 2) * 1000;

    const tick = () => {
      if (!this.ctx || !this.bgmGain || this.muted) {
        this.stepIndex++;
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const i = this.stepIndex++;
      const leadNote = cfg.lead[i % cfg.lead.length];
      const bassNote = cfg.bass[i % cfg.bass.length];
      const arpNote = cfg.arp[i % cfg.arp.length];

      if (leadNote > 0) {
        const wave = cfg.leadWave ?? 'square';
        const filterHz = cfg.leadFilter ?? 1600;
        this.playSynthNote(this.midiToFreq(leadNote), now, (stepMs / 1000) * 0.85, wave, 0.14, this.bgmGain, filterHz);
        // Gothic pipe-organ fifth & octave harmonic layers for Stage 2B, Stage 4, Boss 4, and True Ending
        if (track === 'stage2b' && i % 2 === 0) {
          this.playSynthNote(this.midiToFreq(leadNote - 12), now, (stepMs / 1000) * 0.9, 'triangle', 0.08, this.bgmGain, 900);
        } else if (track === 'stage4' || track === 'stage5') {
          this.playSynthNote(this.midiToFreq(leadNote - 12), now, (stepMs / 1000) * 0.92, 'triangle', 0.09, this.bgmGain, 1100);
        } else if (track === 'boss4' || track === 'boss5') {
          // Layered pipe-organ octave + fifth over heavy metal lead
          this.playSynthNote(this.midiToFreq(leadNote - 12), now, (stepMs / 1000) * 0.9, 'square', 0.08, this.bgmGain, 1300);
          if (i % 2 === 0) {
            this.playSynthNote(this.midiToFreq(leadNote + 7), now, (stepMs / 1000) * 0.7, 'triangle', 0.055, this.bgmGain, 2600);
          }
        } else if (track === 'ending') {
          this.playSynthNote(this.midiToFreq(leadNote + 12), now, (stepMs / 1000) * 0.95, 'sine', 0.06, this.bgmGain, 2800);
        }
      }
      if (bassNote > 0) {
        this.playSynthNote(this.midiToFreq(bassNote), now, (stepMs / 1000) * 0.9, 'sawtooth', 0.22, this.bgmGain, 420);
      }
      if (arpNote > 0 && (track !== 'victory' || i < 14)) {
        const arpWave = cfg.arpWave ?? 'triangle';
        this.playSynthNote(this.midiToFreq(arpNote), now, (stepMs / 1000) * 0.45, arpWave, 0.09, this.bgmGain, 2400);
      }

      // Arcade percussion
      const drums = cfg.drums ?? 'none';
      if (drums === 'stage' || drums === 'boss') {
        if (i % 4 === 0) {
          this.playDrumKick(now, 0.18, this.bgmGain);
        } else if (i % 4 === 2) {
          this.playDrumSnare(now, 0.09, this.bgmGain);
        } else if (drums === 'boss' && i % 2 === 1) {
          this.playHiHat(now, 0.04, this.bgmGain);
        }
      } else if (drums === 'crypt') {
        if (i % 4 === 0) {
          this.playDrumKick(now, 0.15, this.bgmGain);
        } else if (i % 8 === 6) {
          this.playDrumSnare(now, 0.07, this.bgmGain);
        } else if (i % 4 === 2) {
          this.playHiHat(now, 0.035, this.bgmGain);
        }
      } else if (drums === 'organ') {
        if (i % 4 === 0) {
          this.playDrumKick(now, 0.19, this.bgmGain);
        } else if (i % 4 === 2) {
          this.playDrumSnare(now, 0.08, this.bgmGain);
        } else if (i % 8 === 7) {
          this.playHiHat(now, 0.04, this.bgmGain);
        }
      } else if (drums === 'foundry') {
        if (i % 4 === 0 || (track === 'boss3' && i % 8 === 3)) {
          this.playDrumKick(now, 0.24, this.bgmGain);
        }
        if (i % 4 === 2) {
          this.playDrumSnare(now, 0.1, this.bgmGain);
          this.playAnvilClang(now, track === 'boss3' ? 0.095 : 0.07, this.bgmGain);
        } else if (i % 2 === 1) {
          this.playHiHat(now, 0.04, this.bgmGain);
        }
      } else if (drums === 'eclipse') {
        if (i % 4 === 0 || i % 8 === 5) {
          this.playDrumKick(now, 0.23, this.bgmGain);
        }
        if (i % 4 === 2) {
          this.playDrumSnare(now, 0.11, this.bgmGain);
        } else if (i % 2 === 1) {
          this.playHiHat(now, 0.045, this.bgmGain);
        }
      } else if (drums === 'metal') {
        // Double-bass pedal metal kick + crisp snare + rapid hi-hat
        if (i % 2 === 0 || i % 8 === 3 || i % 8 === 7) {
          this.playDrumKick(now, 0.24, this.bgmGain);
        }
        if (i % 4 === 2) {
          this.playDrumSnare(now, 0.13, this.bgmGain);
        }
        this.playHiHat(now, i % 2 === 0 ? 0.05 : 0.032, this.bgmGain);
      }
    };

    tick();
    this.stepTimer = window.setInterval(tick, stepMs);
  }

  public stopBgm(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.activeExternalBgm) {
      this.activeExternalBgm.pause();
      this.activeExternalBgm.currentTime = 0;
      this.activeExternalBgm.src = '';
      this.activeExternalBgm = null;
    }
    this.externalBgmPendingUnlock = false;
    this.currentTrack = 'none';
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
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

  private playAnvilClang(startTime: number, volume: number, dest: AudioNode): void {
    if (!this.ctx) return;
    // Metallic inharmonic partial cluster resembling a blacksmith hammer striking an iron anvil
    const freqs = [880, 1342, 2110];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(f, startTime);
      gain.gain.setValueAtTime(volume / (idx + 1), startTime);
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.16);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + 0.18);
    });
  }

  private playHiHat(startTime: number, volume: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.03);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(startTime);
  }

  // ==================== SFX ====================

  public playSwing(pitch = 1.0): void {
    if (this.tryPlayExternalSfx('swing', pitch)) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(320 * pitch, now + 0.085);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  public playHit(heavy = false): void {
    this.playImpact(heavy ? 'heavy' : 'light');
  }

  private impactNoise?: AudioBuffer;
  private lastImpact = -1;

  public playImpact(kind: ImpactKind): void {
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const big = kind === 'heavy' || kind === 'finish';
    if (!big && now - this.lastImpact < 0.032) return;
    this.lastImpact = now;
    if (kind === 'block') {
      this.playGuard();
      return;
    }
    const pitch = (0.97 + Math.random() * 0.06) * (kind === 'combo' ? 1.13 : 1);
    if (this.tryPlayExternalSfx(big ? 'hit_heavy' : 'hit', pitch)) return;

    // Fast attack, falling body resonance and a slightly delayed low-end thump.
    const body = ctx.createOscillator();
    const amp = ctx.createGain();
    const duration = big ? 0.205 : 0.112;
    body.type = 'triangle';
    body.frequency.setValueAtTime((big ? 295 : 390) * pitch, now);
    body.frequency.exponentialRampToValueAtTime((big ? 94 : 146) * pitch, now + 0.024);
    body.frequency.exponentialRampToValueAtTime(big ? 42 : 68, now + duration);
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(big ? 0.64 : 0.43, now + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    body.connect(amp).connect(out);
    body.start(now);
    body.stop(now + duration);
    if (big) this.playDrumKick(now + 0.027, kind === 'finish' ? 0.51 : 0.37, out);

    // Reuse the noise sample across hits. Shape its bright crack down into a short crunch.
    if (!this.impactNoise) {
      this.impactNoise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.3), ctx.sampleRate);
      const data = this.impactNoise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = this.impactNoise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(7600 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + duration * 0.64);
    const crack = ctx.createGain();
    crack.gain.setValueAtTime(big ? 0.58 : 0.38, now);
    crack.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter).connect(crack).connect(out);
    noise.start(now, Math.random() * 0.072, duration);
    if (kind === 'finish') this.playAnvilClang(now + 0.012, 0.068, out);
  }

  private lastGuardMs = -Infinity;

  public playGuard(parry = false): void {
    const nowMs = performance.now();
    if (!parry && nowMs - this.lastGuardMs < 30) return;
    this.lastGuardMs = nowMs;
    if (parry && this.tryPlayExternalSfx('parry')) return;
    if (!parry && this.tryPlayExternalSfx('guard')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = parry ? [980, 1480, 2120] : [520, 780];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.018);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.18);
      gain.gain.setValueAtTime(0.18, now + idx * 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.018);
      osc.stop(now + 0.22);
    });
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
    if (this.tryPlayExternalSfx('magic')) return;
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

  public playLightning(): void {
    if (this.tryPlayExternalSfx('lightning')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playDrumSnare(now, 0.45, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.28);
    gain.gain.setValueAtTime(0.28, now);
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
    if (this.tryPlayExternalSfx('boss_slam')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playDrumKick(now, 0.55, this.sfxGain);
    this.playDrumSnare(now + 0.02, 0.42, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.38);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playBossRoar(): void {
    if (this.tryPlayExternalSfx('boss_roar')) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'square';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.65);
    osc2.frequency.setValueAtTime(156, now);
    osc2.frequency.exponentialRampToValueAtTime(48, now + 0.65);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.72);
    osc2.stop(now + 0.72);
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
    if (this.tryPlayExternalSfx('trap_telegraph')) return;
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
      this.playSynthNote(f, now + idx * 0.075, idx === notes.length - 1 ? 0.38 : 0.14, 'square', 0.15, this.sfxGain, 3400);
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
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy grounded body slam thud on knockdown floor impact
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 128 : 98, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (heavy ? 0.18 : 0.11));
    gain.gain.setValueAtTime(heavy ? 0.44 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.12));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (heavy ? 0.22 : 0.14));

    // Low-passed muffled stone floor dust impact noise
    const dur = heavy ? 0.15 : 0.09;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(heavy ? 520 : 380, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.34 : 0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
  }

  /**
   * Dual-layer Hero Battle Voice Shout for special skills & ultimates:
   * 1) Synthesized formant vocal kiai burst (always audible with zero latency)
   * 2) Browser Web Speech Korean voice line tuned per hero class (pitch/rate)
   */
  public playHeroVoiceShout(
    classId: 'paladin' | 'mercenary' | 'witchhunter' | 'cleric',
    phraseKo: string
  ): void {
    if (this.muted) return;
    this.unlock();

    // 1. Formant-filtered arcade vocal kiai burst via Web Audio
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      const baseHz =
        classId === 'mercenary' ? 118 : classId === 'paladin' ? 158 : classId === 'cleric' ? 248 : 292;
      const formantHz =
        classId === 'mercenary' ? 680 : classId === 'paladin' ? 880 : classId === 'cleric' ? 1180 : 1420;
      const osc = this.ctx.createOscillator();
      const bandpass = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseHz * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 1.28, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 1.04, now + 0.24);

      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(formantHz, now);
      bandpass.Q.setValueAtTime(3.2, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    // 2. Korean Speech Synthesis voice line (non-blocking, cancels stale queue)
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && phraseKo) {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utt = new SpeechSynthesisUtterance(phraseKo);
        utt.lang = 'ko-KR';
        const tuning: Record<typeof classId, { pitch: number; rate: number }> = {
          paladin: { pitch: 0.78, rate: 1.24 },
          mercenary: { pitch: 0.58, rate: 1.15 },
          witchhunter: { pitch: 1.32, rate: 1.32 },
          cleric: { pitch: 1.12, rate: 1.14 },
        };
        utt.pitch = tuning[classId].pitch;
        utt.rate = tuning[classId].rate;
        utt.volume = 0.9;
        const voices = synth.getVoices();
        const koVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ko'));
        if (koVoice) utt.voice = koVoice;
        synth.speak(utt);
      }
    } catch {
      // Silently ignore if speechSynthesis is restricted by browser policy
    }
  }
}

export const soundEngine = new SoundEngine();
