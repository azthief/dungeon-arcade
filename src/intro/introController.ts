import type { ClassId } from '../types/game';
import { getAssetManifest, resolvePublicAssetUrl, type VideoAssetEntry } from '../assets/AssetManifest';
import { soundEngine } from '../audio/SoundEngine';

export interface CinematicPlayer {
  start(): void;
  dispose(): void;
}

let activeIntro: CinematicPlayer | null = null;
let replayHandler: (() => void) | null = null;
let introPending = false;

/**
 * Registers the replay handler wired by main.ts so Phaser scenes (TitleScene)
 * can re-trigger the opening cinematic without circular dependencies.
 */
export function registerIntroReplayHandler(handler: () => void): void {
  replayHandler = handler;
}

/**
 * Triggers a replay of the opening cinematic (external video if enabled, else Three.js 3D) from TitleScene.
 */
export function triggerIntroReplay(): void {
  if (isIntroPlaying()) return;
  replayHandler?.();
}

export function isIntroPlaying(): boolean {
  return introPending || activeIntro !== null;
}

function isEnabled(config?: VideoAssetEntry): config is VideoAssetEntry {
  return !!(config?.enabled && (config.path?.trim() || config.fallbackPath?.trim()));
}

// BootScene has already loaded the manifest. Keep ending playback local to
// its scene so a host transition can cancel it without firing completion.
export function createEndingCinematic(classId: ClassId, onResult: () => void): CinematicPlayer | undefined {
  const config = getAssetManifest().videos?.endings?.[classId];
  if (!isEnabled(config)) return undefined;
  return new VideoPlayer({
    mountTarget: document.getElementById('game-shell') ?? document.body,
    label: '엔딩',
    config,
    onComplete: onResult,
    onFallback: onResult,
  });
}

class VideoPlayer implements CinematicPlayer {
  private rootEl?: HTMLDivElement;
  private stageEl?: HTMLElement;
  private videoEl?: HTMLVideoElement;
  private progressBarEl?: HTMLElement;
  private audioBtnEl?: HTMLButtonElement;
  private bufferEl?: HTMLElement;

  private readonly events = new AbortController();
  private rafId = 0;
  private filmUrl?: string;
  private loadingFilm = false;
  private loadDeadline = 0;
  private exitTimerId = 0;
  private lastInput = 0;
  private lastProgress = 0;
  private lastTime = 0;
  private playAttempt = 0;
  private exiting = false;
  private disposed = false;
  private prevPadButtons: boolean[] = [];
  private padInitialized = false;
  private padUnavailable = false;

  constructor(
    private readonly options: {
      mountTarget: HTMLElement;
      label: '오프닝' | '엔딩';
      automatic?: boolean;
      config: VideoAssetEntry;
      onComplete: (skipped: boolean) => void;
      onFallback: () => void;
    }
  ) {}

  public start(): void {
    if (this.disposed) return;
    try {
      this.mountVideo();
    } catch {
      this.triggerFallback();
    }
  }

  private mountVideo(): void {
    const { mountTarget, config, label } = this.options;
    const root = document.createElement('div');
    root.id = 'intro-cinematic-layer';
    root.innerHTML = `
      <div class="intro-stage intro-film" role="region" aria-label="붉은 일식의 성채 ${label}">
        <video class="intro-video-player" playsinline preload="auto"></video>
        <div class="intro-film-buffer" role="status">${label} 불러오는 중</div>
        <div class="intro-film-controls">
          <button type="button" class="intro-audio-btn" aria-keyshortcuts="M">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 9h4l5-5v16l-5-5H3Z"/>
              <path class="sound-on" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
              <path class="sound-off" d="m16 9 6 6m0-6-6 6"/>
            </svg>
            <span>소리 켜기</span><kbd aria-hidden="true">M</kbd>
          </button>
          <button type="button" class="intro-skip-btn" aria-keyshortcuts="Enter Space Escape Z J" title="건너뛰기 (Enter, Space, Esc 또는 화면 클릭)">
            건너뛰기 <kbd aria-hidden="true">Enter</kbd>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m4 4 6 6-6 6m7-12 6 6-6 6"/>
            </svg>
          </button>
        </div>
        <div class="intro-progress-track" aria-hidden="true"><div class="intro-progress-bar"></div></div>
      </div>
    `;

    mountTarget.appendChild(root);
    this.rootEl = root;
    this.stageEl = root.querySelector<HTMLElement>('.intro-stage')!;
    this.progressBarEl = root.querySelector<HTMLElement>('.intro-progress-bar')!;
    this.audioBtnEl = root.querySelector<HTMLButtonElement>('.intro-audio-btn')!;
    this.bufferEl = root.querySelector<HTMLElement>('.intro-film-buffer')!;
    const video = root.querySelector('video')!;
    this.videoEl = video;
    video.volume = Math.max(0, Math.min(1, config.volume ?? 0.85));
    video.muted = soundEngine.isMuted();
    if (config.poster?.trim()) video.poster = resolvePublicAssetUrl(config.poster);
    this.updateAudioButton();

    const { signal } = this.events;
    const sources = [config.path, config.fallbackPath].filter((p): p is string => !!p?.trim());
    let failed = 0;
    for (const path of label === '오프닝' ? [] : sources) {
      const source = document.createElement('source');
      source.src = resolvePublicAssetUrl(path);
      const type = this.guessMimeType(path);
      if (type) source.type = type;
      source.addEventListener(
        'error',
        () => {
          if (++failed === sources.length) this.triggerFallback();
        },
        { once: true, signal }
      );
      video.appendChild(source);
    }

    video.addEventListener('error', () => this.triggerFallback(), { signal });
    video.addEventListener('ended', () => this.requestExit(false), { signal });
    video.addEventListener(
      'playing',
      () => {
        window.clearTimeout(this.loadDeadline);
        this.bufferEl!.hidden = true;
      },
      { signal }
    );
    video.addEventListener(
      'waiting',
      () => {
        this.bufferEl!.hidden = false;
      },
      { signal }
    );
    this.stageEl.addEventListener(
      'pointermove',
      () => {
        this.lastInput = performance.now();
      },
      { signal }
    );
    this.stageEl.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.audioBtnEl?.contains(e.target as Node)) {
          this.toggleAudio();
          if (e.detail > 0) this.audioBtnEl.blur();
        } else this.skip();
      },
      { signal }
    );
    window.addEventListener('keydown', (e) => this.handleKeyDown(e), { capture: true, signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (this.exiting) return;
        if (document.hidden) {
          ++this.playAttempt; // Ignore the interrupted play promise.
          video.pause();
        } else {
          this.lastProgress = performance.now();
          this.tryPlayVideo();
        }
      },
      { signal }
    );

    this.lastInput = this.lastProgress = performance.now();
    if (label === '오프닝') {
      // A slow link must never hold the roster hostage. Explicit replays can
      // take longer, with a visible download indicator and a working skip key.
      this.loadingFilm = true;
      this.stageEl.classList.add('is-buffering');
      if (this.options.automatic) {
        this.loadDeadline = window.setTimeout(() => this.triggerFallback(), 3200);
      }
      void this.bufferOpening(sources);
    } else {
      video.load();
      this.tryPlayVideo();
    }
    this.tick();
  }

  private async bufferOpening(paths: string[]): Promise<void> {
    const signal = this.events.signal;
    for (const path of paths) {
      try {
        const response = await fetch(resolvePublicAssetUrl(path), { signal, priority: 'low' });
        if (!response.ok || !response.body) continue;
        // Render serves the complete, fast-start MP4. Play from a local Blob
        // so no extra range requests can interrupt the film or its soundtrack.
        const total = Number(response.headers.get('content-length'));
        const reader = response.body.getReader();
        let received = 0;
        const chunks: BlobPart[] = [];
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          chunks.push(value);
          this.lastProgress = performance.now();
          received += value.byteLength;
          if (total > 0 && this.bufferEl) {
            const percent = Math.min(100, Math.floor(100 * received / total));
            this.bufferEl.textContent = '오프닝 준비 중  ' + percent + '%';
          }
        }
        if (this.disposed || this.exiting) return;
        const video = this.videoEl!;
        this.filmUrl = URL.createObjectURL(new Blob(chunks, { type: this.guessMimeType(path) }));
        video.src = this.filmUrl;
        this.loadingFilm = false;
        this.stageEl?.classList.remove('is-buffering');
        this.lastProgress = performance.now();
        await this.tryPlayVideo();
        return;
      } catch {
        if (signal.aborted) return;
      }
    }
    this.triggerFallback();
  }

  private guessMimeType(path: string): string {
    const lower = path.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
    if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
    return '';
  }

  private async tryPlayVideo(): Promise<void> {
    const video = this.videoEl;
    if (!video || this.loadingFilm || this.disposed || this.exiting || document.hidden) return;
    const attempt = ++this.playAttempt;
    try {
      await video.play();
    } catch (error) {
      if (this.disposed || this.exiting || attempt !== this.playAttempt) return;
      if ((error as { name?: string })?.name === 'NotAllowedError' && !video.muted) {
        // Autoplay policy only mutes this element. Keep the game's mute state intact.
        video.muted = true;
        this.updateAudioButton();
        return this.tryPlayVideo();
      }
      this.triggerFallback();
    }
  }

  private toggleAudio(): void {
    const video = this.videoEl;
    if (!video || this.disposed || this.exiting) return;
    soundEngine.unlock();
    video.muted = !video.muted;
    if (video.muted !== soundEngine.isMuted()) soundEngine.toggleMute();
    if (video.paused) this.tryPlayVideo();
    this.updateAudioButton();
  }

  private updateAudioButton(): void {
    const button = this.audioBtnEl;
    if (!button || !this.videoEl) return;
    const label = this.videoEl.muted ? '소리 켜기' : '소리 끄기';
    button.querySelector('span')!.textContent = label;
    button.title = `${label} (M)`;
    button.classList.toggle('is-active', !this.videoEl.muted);
    this.lastInput = performance.now();
  }

  private skip(): void {
    if (this.exiting || this.disposed) return;
    soundEngine.unlock();
    this.requestExit(true);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.disposed || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!['Enter', 'Space', 'Escape', 'KeyZ', 'KeyJ', 'KeyM'].includes(e.code)) return;
    // Let Tab users activate the focused audio control with Enter/Space.
    if (
      (e.code === 'Enter' || e.code === 'Space') &&
      e.target === this.audioBtnEl &&
      this.audioBtnEl?.matches(':focus-visible')
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyM') this.toggleAudio();
    else this.skip();
  }

  private pollGamepadSkip(): void {
    if (this.padUnavailable || !navigator.getGamepads) return;
    let pad: Gamepad | null | undefined;
    try {
      pad = navigator.getGamepads().find((p) => p?.connected);
    } catch {
      // Embedded browsers can expose the API but deny controller access.
      this.padUnavailable = true;
      return;
    }
    if (!pad) {
      this.prevPadButtons = [];
      this.padInitialized = false;
      return;
    }

    const current = pad.buttons.map((b) => b.pressed);
    if (!this.padInitialized) {
      this.prevPadButtons = current;
      this.padInitialized = true;
      return;
    }

    const skipButtons = [0, 1, 2, 8, 9];
    for (const idx of skipButtons) {
      if (current[idx] && !this.prevPadButtons[idx]) {
        this.prevPadButtons = current;
        this.requestExit(true);
        return;
      }
    }
    this.prevPadButtons = current;
  }

  private tick = (): void => {
    if (this.disposed || this.exiting) return;
    this.pollGamepadSkip();
    const video = this.videoEl;
    if (!video || this.exiting) return;
    const now = performance.now();
    this.stageEl?.classList.toggle('is-quiet', now - this.lastInput > 3400);
    // Track actual playback, including a stalled stream after the first frame.
    // "canplay" alone does not guarantee the play promise ever resolves.
    if (video.currentTime !== this.lastTime) {
      this.lastTime = video.currentTime;
      this.lastProgress = now;
      if (this.progressBarEl && Number.isFinite(video.duration) && video.duration > 0) {
        this.progressBarEl.style.transform = `scaleX(${Math.min(1, this.lastTime / video.duration)})`;
      }
    } else if (!document.hidden && now - this.lastProgress > (this.loadingFilm ? 12000 : 5000)) {
      this.triggerFallback();
      return;
    }
    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private requestExit(skipped: boolean): void {
    if (this.exiting || this.disposed) return;
    this.exiting = true;
    this.videoEl?.pause();
    const fadeMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
    if (this.rootEl) {
      this.rootEl.style.transition = `opacity ${fadeMs}ms ease-out`;
      this.rootEl.style.opacity = '0';
    }

    this.exitTimerId = window.setTimeout(() => {
      this.dispose();
      this.options.onComplete(skipped);
    }, fadeMs);
  }

  private triggerFallback(): void {
    if (this.disposed || this.exiting) return;
    this.dispose();
    this.options.onFallback();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.events.abort();
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.exitTimerId);
    window.clearTimeout(this.loadDeadline);
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.replaceChildren();
      this.videoEl.load();
    }
    if (this.filmUrl) URL.revokeObjectURL(this.filmUrl);
    this.rootEl?.remove();
  }
}

// Called after BootScene has obtained the same manifest as the roster.
export function playOpeningCinematic(onComplete: (skipped: boolean) => void, automatic = false): void {
  if (isIntroPlaying()) return;
  const mountTarget = document.getElementById('game-shell') ?? document.body;
  const config = getAssetManifest().videos?.opening;
  const finish = (skipped: boolean) => {
    activeIntro = null;
    introPending = false;
    onComplete(skipped);
  };
  if (isEnabled(config)) {
    activeIntro = new VideoPlayer({
      mountTarget, config, automatic, label: '오프닝', onComplete: finish,
      // A network or codec failure goes directly to the roster, never a
      // second, unexpected opening with another full set of downloads.
      onFallback: () => finish(true),
    });
    activeIntro.start();
  } else if (!automatic) {
    // Keep the procedural replay for installations with the movie disabled.
    introPending = true;
    import('./OpeningCinematic').then(({ OpeningCinematic }) => {
      activeIntro = new OpeningCinematic({ mountTarget, onComplete: finish });
      introPending = false;
      activeIntro.start();
    }).catch(() => finish(true));
  } else finish(true);
}
