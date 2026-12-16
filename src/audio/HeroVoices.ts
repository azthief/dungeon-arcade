import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import type { ClassId } from '../types/game';
import { heroLines, type VoiceCue } from '../data/heroLines';

export { heroLines, type VoiceCue };

// All clips share the game's audio clock. A new skill never queues behind old dialogue.
export class HeroVoices {
  private clips = new Map<string, AudioBuffer | Promise<AudioBuffer | null>>();
  private active?: { source: AudioBufferSourceNode; gain: GainNode; local: boolean };
  private generation = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly master: GainNode,
    private readonly music: GainNode,
    private readonly effects: GainNode,
  ) {}

  private async load(classId: ClassId, cue: VoiceCue): Promise<AudioBuffer | null> {
    const key = `${classId}/${cue}`;
    let clip = this.clips.get(key);
    if (!clip) {
      clip = fetch(resolvePublicAssetUrl(`assets/audio/voices/${key}.mp3`))
        .then(response => {
          if (!response.ok) throw new Error(`Voice unavailable: ${key}`);
          return response.arrayBuffer();
        })
        .then(bytes => this.ctx.decodeAudioData(bytes))
        .then(buffer => {
          this.clips.set(key, buffer);
          return buffer;
        })
        .catch(() => {
          // The subtitle and skill sound still play. Allow a retry on the next cast.
          this.clips.delete(key);
          return null;
        });
      this.clips.set(key, clip);
    }
    return clip;
  }

  public durationMs(classId: ClassId, cue: VoiceCue): number {
    const clip = this.clips.get(`${classId}/${cue}`);
    return clip && 'duration' in clip ? Math.round(clip.duration * 1000) : 0;
  }

  public preload(classId: ClassId): void {
    for (const cue of Object.keys(heroLines[classId]) as VoiceCue[]) void this.load(classId, cue);
  }

  private duck(active: boolean): void {
    const now = this.ctx.currentTime;
    const fade = active ? 0.018 : 0.09;
    this.music.gain.setTargetAtTime(active ? 0.15 : 0.26, now, fade);
    this.effects.gain.setTargetAtTime(active ? 0.41 : 0.55, now, fade);
  }

  public stop(): void {
    ++this.generation;
    if (!this.active) return;
    const { source, gain } = this.active;
    this.active = undefined;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    source.stop(this.ctx.currentTime + 0.04);
    this.duck(false);
  }

  public async play(classId: ClassId, cue: VoiceCue, local: boolean): Promise<void> {
    if (this.ctx.state !== 'running') return;
    const request = this.generation;
    const start = performance.now();
    const buffer = await this.load(classId, cue);
    if (!buffer || request !== this.generation || performance.now() - start > 180) return;
    // Let the current line finish. Only the local hero can interrupt a teammate.
    if (this.active && (this.active.local || !local)) return;
    if (this.active) this.stop();
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = local ? 0.92 : 0.64;
    source.connect(gain).connect(this.master);
    this.active = { source, gain, local };
    this.duck(true);
    source.onended = () => {
      if (this.active?.source !== source) return;
      this.active = undefined;
      this.duck(false);
    };
    source.start();
  }
}
