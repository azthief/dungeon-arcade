import type { ClassId } from '../types/game';
import { getAssetManifest, resolvePublicAssetUrl, type VideoAssetEntry } from '../assets/AssetManifest';
import { movieSources, releaseMovie, takeMovie } from './filmSource';
import { soundEngine } from '../audio/SoundEngine';

export interface CinematicPlayer {
  start(): void;
  dispose(): void;
}

let activeIntro: CinematicPlayer | null = null;
let replayHandler: ((ending?: ClassId) => void) | null = null;
let introPending = false;

/**
 * Registers the replay handler wired by main.ts so Phaser scenes (TitleScene)
 * can re-trigger the opening cinematic without circular dependencies.
 */
export function registerIntroReplayHandler(handler: (ending?: ClassId) => void): void {
  replayHandler = handler;
}

/**
 * Replay either the opening or the selected hero's film without awarding a victory.
 */
export function triggerIntroReplay(ending?: ClassId): void {
  if (isIntroPlaying()) return;
  replayHandler?.(ending);
}

export function isIntroPlaying(): boolean {
  return introPending || activeIntro !== null;
}

function isEnabled(config?: VideoAssetEntry): config is VideoAssetEntry {
  return !!(config?.enabled && (config.path?.trim() || config.fallbackPath?.trim()));
}

// BootScene has already loaded the manifest. Keep ending playback local to
// its scene so a host transition can cancel it without firing completion.
export function createEndingCinematic(classId: ClassId, onResult: () => void, afterVictory = false): CinematicPlayer | undefined {
  const config = getAssetManifest().videos?.endings?.[classId];
  if (!isEnabled(config)) return undefined;
  return new VideoPlayer({
    mountTarget: document.getElementById('game-shell') ?? document.body,
    label: '엔딩',
    afterVictory,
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
  private sources: string[] = [];
  private sourceIndex = 0;
  private retryBtn?: HTMLButtonElement;
  private resumeAt = 0;
  private lastBuffered = 0;
  private firstFrame = false;
  private skipArmed = false;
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
      afterVictory?: boolean;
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
      <div class="intro-stage intro-film is-buffering" role="region" aria-label="붉은 일식의 성채 ${label}">
        <button type="button" class="intro-retry" hidden>다시 시도</button>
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
    this.retryBtn = root.querySelector<HTMLButtonElement>('.intro-retry')!;
    this.sources = movieSources(config);
    const video = takeMovie(label === '엔딩', this.sources[0]);
    video.className = 'intro-video-player';
    this.stageEl.prepend(video);
    this.skipArmed = !this.options.afterVictory;
    if (label === '엔딩') {
      const skip = root.querySelector<HTMLButtonElement>('.intro-skip-btn')!;
      skip.setAttribute('aria-keyshortcuts', 'Enter Escape');
      skip.title = '엔딩 건너뛰기 (Enter 또는 Esc)';
      this.stageEl.dataset.ending = 'true';
    }
    this.videoEl = video;
    video.volume = Math.max(0, Math.min(1, config.volume ?? 0.85));
    video.muted = soundEngine.isMuted();
    if (config.poster?.trim()) video.poster = resolvePublicAssetUrl(config.poster);
    this.updateAudioButton();

    const { signal } = this.events;
    // Network and codec failures must not be mistaken for the end of a film.
    video.addEventListener('error', () => this.sourceFailed(), { signal });
    video.addEventListener('loadedmetadata', () => {
      if (this.resumeAt > 0 && this.resumeAt < video.duration) video.currentTime = this.resumeAt;
    }, { signal });
    this.retryBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.retryBtn!.blur();
      this.switchSource(0);
    }, { signal });
    video.addEventListener('ended', () => this.requestExit(false), { signal });
    video.addEventListener(
      'playing',
      () => {
        this.firstFrame = true;
        this.lastProgress = performance.now();
        this.stageEl!.classList.remove('is-buffering');
        this.retryBtn!.hidden = true;
        this.bufferEl!.hidden = true;
      },
      { signal }
    );
    video.addEventListener(
      'waiting',
      () => {
        this.bufferEl!.hidden = false;
        this.bufferEl!.textContent = label + ' 준비 중';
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
        } else if (label === '오프닝' || (e.target as Element).closest('.intro-skip-btn')) {
          this.skip();
        }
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
    // A fast-start MP4 can play once the first frames arrive. Setting src
    // again or calling load() here would discard the preloaded range.
    if (!video.src) video.src = this.sources[0];
    void this.tryPlayVideo();
    this.tick();
  }

  private switchSource(index: number): void {
    const video = this.videoEl!;
    this.resumeAt = Math.max(this.resumeAt, video.currentTime);
    this.sourceIndex = index;
    this.lastProgress = performance.now();
    this.lastBuffered = 0;
    this.retryBtn!.hidden = true;
    this.bufferEl!.hidden = false;
    this.bufferEl!.textContent = this.options.label + ' 다시 연결 중';
    video.src = this.sources[index];
    void this.tryPlayVideo();
  }

  private sourceFailed(): void {
    if (this.disposed || this.exiting) return;
    ++this.playAttempt;
    if (this.sourceIndex + 1 < this.sources.length) {
      this.switchSource(this.sourceIndex + 1);
    } else {
      this.showRetry('영상을 불러오지 못했습니다');
    }
  }

  private showRetry(message: string): void {
    this.bufferEl!.hidden = false;
    this.bufferEl!.textContent = message;
    this.retryBtn!.hidden = false;
  }

  private async tryPlayVideo(): Promise<void> {
    const video = this.videoEl;
    if (!video || this.disposed || this.exiting || document.hidden) return;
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
      // The error event advances the source. Keep a blocked autoplay
      // recoverable with a real user gesture, including in embedded browsers.
      if (!video.error) this.showRetry('재생하려면 다시 시도를 눌러 주세요');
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
    // Preserve keyboard activation of focused movie controls.
    if (
      (e.code === 'Enter' || e.code === 'Space') &&
      e.target instanceof HTMLButtonElement && this.stageEl?.contains(e.target) &&
      e.target.matches(':focus-visible')
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyM') this.toggleAudio();
    else if (this.options.label === '오프닝' || e.code === 'Escape' || (e.code === 'Enter' && this.skipArmed)) {
      this.skip();
    }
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

    const skipButtons = this.options.label === '엔딩' ? [8, 9] : [0, 1, 2, 8, 9];
    for (const idx of skipButtons) {
      if (this.skipArmed && current[idx] && !this.prevPadButtons[idx]) {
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
    if (video.currentTime >= 1.5) this.skipArmed = true;
    if (video.currentTime !== this.lastTime) {
      this.lastTime = video.currentTime;
      this.lastProgress = now;
      if (this.progressBarEl && Number.isFinite(video.duration) && video.duration > 0) {
        this.progressBarEl.style.transform = `scaleX(${Math.min(1, this.lastTime / video.duration)})`;
      }
    }
    if (this.retryBtn!.hidden && !document.hidden && (!this.bufferEl!.hidden || now - this.lastProgress > 1500)) {
      const ranges = video.buffered;
      const end = ranges.length ? ranges.end(ranges.length - 1) : 0;
      if (end > this.lastBuffered) {
        this.lastProgress = now;
        this.lastBuffered = end;
        if (!this.bufferEl!.hidden && Number.isFinite(video.duration) && video.duration > 0) {
          this.bufferEl!.textContent = this.options.label + ' 준비 중  ' + Math.min(100, Math.floor(100 * end / video.duration)) + '%';
        }
      }
      const stalled = now - this.lastProgress;
      if (!this.firstFrame && this.options.automatic && stalled > 3200) {
        this.triggerFallback();
        return;
      }
      if (stalled > 10000) {
        if (this.sourceIndex + 1 < this.sources.length) this.sourceFailed();
        else this.showRetry('연결이 늦어지고 있습니다');
      }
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
    if (this.videoEl) releaseMovie(this.videoEl);
    this.rootEl?.remove();
  }
}

// Called after BootScene has obtained the same manifest as the roster.
export function playOpeningCinematic(onComplete: (skipped: boolean) => void, automatic = false, ending?: ClassId): void {
  if (isIntroPlaying()) return;
  const mountTarget = document.getElementById('game-shell') ?? document.body;
  const videos = getAssetManifest().videos;
  const config = ending ? videos?.endings?.[ending] : videos?.opening;
  const finish = (skipped: boolean) => {
    activeIntro = null;
    introPending = false;
    onComplete(skipped);
  };
  if (isEnabled(config)) {
    activeIntro = new VideoPlayer({
      mountTarget, config, automatic, label: ending ? '엔딩' : '오프닝', onComplete: finish,
      // A network or codec failure goes directly to the roster, never a
      // second, unexpected opening with another full set of downloads.
      onFallback: () => finish(true),
    });
    activeIntro.start();
  } else if (!automatic && !ending) {
    // Keep the procedural replay for installations with the movie disabled.
    introPending = true;
    import('./OpeningCinematic').then(({ OpeningCinematic }) => {
      activeIntro = new OpeningCinematic({ mountTarget, onComplete: finish });
      introPending = false;
      activeIntro.start();
    }).catch(() => finish(true));
  } else finish(true);
}
