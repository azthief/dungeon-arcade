import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { LobbyScene } from './scenes/LobbyScene';
import { ArenaScene } from './scenes/ArenaScene';
import { Stage1Scene } from './scenes/Stage1Scene';
import { Stage2AScene } from './scenes/Stage2AScene';
import { Stage2BScene } from './scenes/Stage2BScene';
import { Stage3Scene } from './scenes/Stage3Scene';
import { Stage4Scene } from './scenes/Stage4Scene';
import { Stage5Scene } from './scenes/Stage5Scene';
import { SecretRoomScene } from './scenes/SecretRoomScene';
import { StageTransitionScene } from './scenes/StageTransitionScene';
import { ResultScene } from './scenes/ResultScene';
import { EndingScene } from './scenes/EndingScene';
import { previewMerchant } from './data/merchant';
import { STAGE1_CONFIG } from './data/stage1';
import { soundEngine } from './audio/SoundEngine';
import { playOpeningCinematic, registerIntroReplayHandler } from './intro/introController';
import { coopManager } from './net/CoopManager';
import { decideStage2Branch } from './net/CoopProtocol';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: 'game-container',
  width: STAGE1_CONFIG.screenWidth,
  height: STAGE1_CONFIG.screenHeight,
  backgroundColor: '#09040c',
  pixelArt: false,
  antialias: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootScene,
    TitleScene,
    LobbyScene,
    Stage1Scene,
    ArenaScene,
    Stage2AScene,
    Stage2BScene,
    Stage3Scene,
    Stage4Scene,
    Stage5Scene,
    SecretRoomScene,
    StageTransitionScene,
    ResultScene,
    EndingScene,
  ],
};

let phaserGame: Phaser.Game | null = null;

function focusPhaserCanvas(): void {
  const canvas = phaserGame?.canvas;
  if (canvas) {
    canvas.setAttribute('tabindex', '0');
    canvas.focus({ preventScroll: true });
  }
}

function bootPhaserGame(): void {
  if (phaserGame) return;
  phaserGame = new Phaser.Game(config);
  (window as unknown as { __DUNGEON_GAME__?: Phaser.Game }).__DUNGEON_GAME__ = phaserGame;
  (
    window as unknown as {
      __DUNGEON_COOP__?: { coopManager: typeof coopManager; decideStage2Branch: typeof decideStage2Branch };
    }
  ).__DUNGEON_COOP__ = { coopManager, decideStage2Branch };
  window.setTimeout(focusPhaserCanvas, 60);
}

registerIntroReplayHandler(() => {
  if (!phaserGame) return;
  const titleScene = phaserGame.scene.getScene('TitleScene') as TitleScene | null;

  soundEngine.stopBgm();
  phaserGame.input.enabled = false;
  if (titleScene && phaserGame.scene.isActive('TitleScene')) {
    titleScene.input.keyboard?.resetKeys();
    if (titleScene.input.keyboard) {
      titleScene.input.keyboard.enabled = false;
    }
    phaserGame.scene.pause('TitleScene');
  }

  playOpeningCinematic(() => {
    if (!phaserGame) return;
    phaserGame.input.enabled = true;
    if (titleScene) {
      if (titleScene.input.keyboard) {
        titleScene.input.keyboard.enabled = true;
        titleScene.input.keyboard.resetKeys();
      }
      phaserGame.scene.resume('TitleScene');
      titleScene.onReturnedFromIntro();
    }
    focusPhaserCanvas();
  });
});

// The movie and its Three.js fallback share the same completion callback.
const params = new URLSearchParams(window.location.search);
const shouldSkipIntro = params.get('skipIntro') === '1' || !!previewMerchant(window.location.search);
if (shouldSkipIntro) {
  bootPhaserGame();
} else {
  playOpeningCinematic(() => {
    bootPhaserGame();
  });
}
