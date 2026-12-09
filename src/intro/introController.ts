import { OpeningCinematic } from './OpeningCinematic';
import { loadAssetManifest, resolvePublicAssetUrl, VideoAssetEntry } from '../assets/AssetManifest';
import { soundEngine } from '../audio/SoundEngine';

interface DisposableIntro {
  dispose: () => void;
}

let activeIntro: DisposableIntro | null = null;
let replayHandler: (() => void) | null = null;
let introSessionSeq = 0;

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
  if (activeIntro) return;
  replayHandler?.();
}

export function isIntroPlaying(): boolean {
  return activeIntro !== null;
}

class VideoOpeningPlayer implements DisposableIntro {
  private mountTarget: HTMLElement;
  private config: VideoAssetEntry;
  private onComplete: (skipped: boolean) => void;
  private onFallback: () => void;

  private rootEl: HTMLDivElement | null = null;
  private stageEl: HTMLDivElement | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private progressBarEl: HTMLDivElement | null = null;
  private audioBtnEl: HTMLButtonElement | null = null;

  private rafId: number | null = null;
  private loadTimeoutId: number | null = null;
  private exitTimerId: number | null = null;
  private ready = false;
  private exiting = false;
  private disposed = false;
  private prevPadButtons: boolean[] = [];
  private padInitialized = false;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundStageClick: (e: MouseEvent) => void;

  constructor(options: {
    mountTarget: HTMLElement;
    config: VideoAssetEntry;
    onComplete: (skipped: boolean) => void;
    onFallback: () => void;
  }) {
    this.mountTarget = options.mountTarget;
    this.config = options.config;
    this.onComplete = options.onComplete;
    this.onFallback = options.onFallback;
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundStageClick = this.handleStageClick.bind(this);
  }

  public start(): void {
    if (this.disposed) return;

    const sources: Array<{ src: string; type: string }> = [];
    if (this.config.path?.trim()) {
      sources.push({
        src: resolvePublicAssetUrl(this.config.path),
        type: this.guessMimeType(this.config.path),
      });
    }
    if (this.config.fallbackPath?.trim()) {
      sources.push({
        src: resolvePublicAssetUrl(this.config.fallbackPath),
        type: this.guessMimeType(this.config.fallbackPath),
      });
    }

    if (sources.length === 0) {
      this.triggerFallback();
      return;
    }

    const root = document.createElement('div');
    root.id = 'intro-cinematic-layer';
    root.innerHTML = `
      <div class="intro-stage" role="region" aria-label="붉은 일식의 성채 오프닝 동영상">
        <div class="intro-canvas-host">
          <video
            class="intro-video-player"
            playsinline
            preload="auto"
            style="width:100%;height:100%;object-fit:cover;display:block;background:#050208;"
          ></video>
        </div>
        <div class="intro-vignette"></div>
        <div class="intro-letterbox intro-letterbox-top"></div>
        <div class="intro-letterbox intro-letterbox-bottom">
          <div class="intro-progress-track"><div class="intro-progress-bar"></div></div>
        </div>
        <button type="button" class="intro-audio-btn" title="사운드 켜기/끄기 [M]">🔇 사운드 켜기 [M]</button>
        <button type="button" class="intro-skip-btn" title="오프닝 스킵 [Enter / Space / Esc / Click]">SKIP [ENTER / SPACE] ▶</button>
      </div>
    `;

    this.mountTarget.appendChild(root);
    this.rootEl = root;
    this.stageEl = root.querySelector('.intro-stage');
    this.videoEl = root.querySelector<HTMLVideoElement>('.intro-video-player');
    this.progressBarEl = root.querySelector('.intro-progress-bar');
    this.audioBtnEl = root.querySelector('.intro-audio-btn');

    const footer = document.getElementById('arcade-footer');
    if (footer) footer.style.opacity = '0';

    const video = this.videoEl;
    if (!video) {
      this.triggerFallback();
      return;
    }

    if (this.config.poster?.trim()) {
      video.poster = resolvePublicAssetUrl(this.config.poster);
    }

    const targetVolume = Math.max(0, Math.min(1, this.config.volume ?? 0.85));
    video.volume = targetVolume;
    video.muted = soundEngine.isMuted();

    let sourceErrorCount = 0;
    for (const s of sources) {
      const sourceEl = document.createElement('source');
      sourceEl.src = s.src;
      if (s.type) sourceEl.type = s.type;
      sourceEl.addEventListener('error', () => {
        sourceErrorCount++;
        if (sourceErrorCount >= sources.length && !this.ready && !this.disposed) {
          this.triggerFallback();
        }
      });
      video.appendChild(sourceEl);
    }

    const markReady = () => {
      if (this.disposed || this.ready) return;
      this.ready = true;
      if (this.loadTimeoutId !== null) {
        window.clearTimeout(this.loadTimeoutId);
        this.loadTimeoutId = null;
      }
      this.tryPlayVideo();
    };

    video.addEventListener('canplay', markReady, { once: true });
    video.addEventListener('loadeddata', markReady, { once: true });
    video.addEventListener('ended', () => {
      if (!this.disposed) {
        this.requestExit(false);
      }
    });
    video.addEventListener('error', () => {
      if (!this.ready && !this.disposed) {
        this.triggerFallback();
      }
    });

    const skipBtn = root.querySelector<HTMLButtonElement>('.intro-skip-btn');
    if (skipBtn) {
      skipBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        this.requestExit(true);
      });
    }

    if (this.audioBtnEl) {
      this.audioBtnEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.toggleAudio();
      });
    }

    if (this.stageEl) {
      this.stageEl.addEventListener('click', this.boundStageClick);
    }

    window.addEventListener('keydown', this.boundKeyDown, true);

    // Fallback automatically to Three.js 3D opening if video cannot load within 4 seconds
    this.loadTimeoutId = window.setTimeout(() => {
      if (!this.ready && !this.disposed) {
        this.triggerFallback();
      }
    }, 4000);

    video.load();
    this.updateAudioButton();
    this.tick();
  }

  private guessMimeType(path: string): string {
    const lower = path.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
    if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
    return '';
  }

  private tryPlayVideo(): void {
    const video = this.videoEl;
    if (!video || this.disposed) return;

    const p = video.play();
    if (!p) {
      this.updateAudioButton();
      return;
    }

    p.then(() => {
      this.updateAudioButton();
    }).catch((err: unknown) => {
      if (this.disposed) return;
      const name = (err as { name?: string })?.name;
      if (name === 'NotAllowedError' && !video.muted) {
        // Retry muted to comply with browser autoplay policy; user can press M or click audio button
        video.muted = true;
        video
          .play()
          .then(() => this.updateAudioButton())
          .catch(() => this.triggerFallback());
      } else {
        this.triggerFallback();
      }
    });
  }

  private toggleAudio(): void {
    const video = this.videoEl;
    if (!video || this.disposed) return;
    soundEngine.unlock();

    if (video.muted) {
      if (soundEngine.isMuted()) {
        soundEngine.toggleMute();
      }
      video.muted = false;
      if (video.paused) {
        video.play().catch(() => {});
      }
    } else {
      if (!soundEngine.isMuted()) {
        soundEngine.toggleMute();
      }
      video.muted = true;
    }
    this.updateAudioButton();
  }

  private updateAudioButton(): void {
    if (!this.audioBtnEl || !this.videoEl) return;
    if (!this.videoEl.muted && !soundEngine.isMuted()) {
      this.audioBtnEl.textContent = '🔊 사운드 ON [M]';
      this.audioBtnEl.classList.add('is-active');
    } else if (soundEngine.isMuted()) {
      this.audioBtnEl.textContent = '🔇 음소거됨 [M]';
      this.audioBtnEl.classList.remove('is-active');
    } else {
      this.audioBtnEl.textContent = '🔇 클릭하여 사운드 켜기 [M]';
      this.audioBtnEl.classList.remove('is-active');
    }
  }

  private handleStageClick(e: MouseEvent): void {
    if (this.exiting || this.disposed) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.intro-audio-btn')) return;
    e.preventDefault();
    e.stopPropagation();
    soundEngine.unlock();
    this.requestExit(true);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.disposed) return;

    if (e.code === 'KeyM') {
      e.preventDefault();
      e.stopPropagation();
      this.toggleAudio();
      return;
    }

    const skipCodes = new Set(['Enter', 'Space', 'Escape', 'KeyZ', 'KeyJ']);
    if (skipCodes.has(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      soundEngine.unlock();
      this.requestExit(true);
    }
  }

  private pollGamepadSkip(): void {
    if (this.exiting || this.disposed || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const pad = pads ? Array.from(pads).find((p) => p && p.connected) : null;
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
    if (this.disposed) return;
    this.pollGamepadSkip();

    if (this.videoEl && this.progressBarEl && Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0) {
      const pct = Math.max(0, Math.min(100, (this.videoEl.currentTime / this.videoEl.duration) * 100));
      this.progressBarEl.style.width = `${pct.toFixed(2)}%`;
    }

    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private requestExit(skipped: boolean, fadeMs = 360): void {
    if (this.exiting || this.disposed) return;
    this.exiting = true;

    if (this.rootEl) {
      this.rootEl.style.transition = `opacity ${fadeMs}ms ease-out`;
      this.rootEl.style.opacity = '0';
    }
    if (this.videoEl) {
      this.videoEl.pause();
    }

    this.exitTimerId = window.setTimeout(() => {
      if (this.disposed) return;
      this.dispose();
      this.onComplete(skipped);
    }, fadeMs + 20);
  }

  private triggerFallback(): void {
    if (this.disposed) return;
    this.dispose();
    this.onFallback();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.loadTimeoutId !== null) {
      window.clearTimeout(this.loadTimeoutId);
      this.loadTimeoutId = null;
    }
    if (this.exitTimerId !== null) {
      window.clearTimeout(this.exitTimerId);
      this.exitTimerId = null;
    }

    window.removeEventListener('keydown', this.boundKeyDown, true);
    if (this.stageEl) {
      this.stageEl.removeEventListener('click', this.boundStageClick);
    }

    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.innerHTML = '';
      this.videoEl.load();
      this.videoEl = null;
    }

    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }

    const footer = document.getElementById('arcade-footer');
    if (footer) footer.style.opacity = '1';
  }
}

function startThreeOpeningCinematic(sessionId: number, mountTarget: HTMLElement, onComplete: (skipped: boolean) => void): void {
  if (sessionId !== introSessionSeq) return;
  const intro = new OpeningCinematic({
    mountTarget,
    onComplete: (skipped) => {
      if (activeIntro === intro) {
        activeIntro = null;
      }
      onComplete(skipped);
    },
  });
  activeIntro = intro;
  intro.start();
}

/**
 * Plays the opening cinematic inside #game-shell:
 * - If public/assets/manifest.json enables videos.opening and the file loads/plays, plays fullscreen <video>.
 * - Otherwise (or if video loading/playback fails), automatically falls back to the Three.js 3D opening.
 */
export function playOpeningCinematic(onComplete: (skipped: boolean) => void): void {
  if (activeIntro) {
    activeIntro.dispose();
    activeIntro = null;
  }

  const sessionId = ++introSessionSeq;
  const mountTarget = document.getElementById('game-shell') ?? document.body;

  loadAssetManifest()
    .then((manifest) => {
      if (sessionId !== introSessionSeq) return;
      const videoCfg = manifest.videos?.opening;
      if (videoCfg?.enabled && (videoCfg.path?.trim() || videoCfg.fallbackPath?.trim())) {
        const videoPlayer = new VideoOpeningPlayer({
          mountTarget,
          config: videoCfg,
          onComplete: (skipped) => {
            if (activeIntro === videoPlayer) {
              activeIntro = null;
            }
            onComplete(skipped);
          },
          onFallback: () => {
            if (activeIntro === videoPlayer) {
              activeIntro = null;
            }
            startThreeOpeningCinematic(sessionId, mountTarget, onComplete);
          },
        });
        activeIntro = videoPlayer;
        videoPlayer.start();
      } else {
        startThreeOpeningCinematic(sessionId, mountTarget, onComplete);
      }
    })
    .catch(() => {
      startThreeOpeningCinematic(sessionId, mountTarget, onComplete);
    });
}
