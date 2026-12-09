import { OpeningCinematic } from './OpeningCinematic';

let activeIntro: OpeningCinematic | null = null;
let replayHandler: (() => void) | null = null;

/**
 * Registers the replay handler wired by main.ts so Phaser scenes (TitleScene)
 * can re-trigger the 3D opening cinematic without circular dependencies.
 */
export function registerIntroReplayHandler(handler: () => void): void {
  replayHandler = handler;
}

/**
 * Triggers a replay of the Three.js 3D opening cinematic from TitleScene.
 */
export function triggerIntroReplay(): void {
  if (activeIntro) return;
  replayHandler?.();
}

export function isIntroPlaying(): boolean {
  return activeIntro !== null;
}

/**
 * Plays the Three.js 3D opening cinematic inside #game-shell and resolves
 * once it finishes or is skipped and all resources are disposed.
 */
export function playOpeningCinematic(onComplete: (skipped: boolean) => void): void {
  if (activeIntro) {
    activeIntro.dispose();
    activeIntro = null;
  }

  const mountTarget = document.getElementById('game-shell') ?? document.body;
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
