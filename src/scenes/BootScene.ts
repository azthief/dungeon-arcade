import Phaser from 'phaser';
import { previewMerchant } from '../data/merchant';
import { generateAllSprites } from '../graphics/SpriteGenerator';
import { ARCADE_PIPELINE_KEY, ArcadePostFXPipeline } from '../graphics/Pipelines';
import { soundEngine } from '../audio/SoundEngine';
import { getManifestJsonUrl, setAssetManifestCache } from '../assets/AssetManifest';
import { playOpeningCinematic } from '../intro/introController';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public preload(): void {
    // The production shell includes its exact manifest. Vite dev serves the
    // editable JSON instead. No combat art is needed to show the five heroes.
    const embedded = document.getElementById('game-manifest');
    if (!embedded) {
      this.load.json('game-manifest', getManifestJsonUrl(), undefined, { responseType: 'text', timeout: 4500 });
    }
  }

  public create(): void {
    const embedded = document.getElementById('game-manifest')?.textContent;
    const manifest = setAssetManifestCache(embedded ? JSON.parse(embedded) : this.cache.json.get('game-manifest'));
    soundEngine.configureManifestAudio(manifest.audio);
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const fx = this.game.renderer.pipelines;
      if (!fx.has(ARCADE_PIPELINE_KEY)) fx.addPostPipeline(ARCADE_PIPELINE_KEY, ArcadePostFXPipeline);
    }
    generateAllSprites(this);
    if (this.registry.get('crtEnabled') === undefined) this.registry.set('crtEnabled', false);

    const params = new URLSearchParams(location.search);
    const preview = previewMerchant(location.search);
    const cover = document.getElementById('game-boot');
    const skip = params.get('skipIntro') === '1' || params.has('hero') || cover?.dataset.skip === 'true';
    cover?.remove();
    if (preview) {
      this.scene.start('StageTransitionScene', { preview });
      return;
    }
    // Build the playable roster underneath the film. Skip and network failure
    // both reveal it immediately without booting the game a second time.
    this.scene.start('TitleScene');
    if (!skip) {
      playOpeningCinematic(() => {
        const title = this.scene.get('TitleScene') as import('./TitleScene').TitleScene;
        if (title?.scene.isActive()) title.onReturnedFromIntro();
      }, true);
    }
  }
}
