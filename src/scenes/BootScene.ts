import Phaser from 'phaser';
import { CLASS_LIST } from '../data/classes';
import { generateAllSprites } from '../graphics/SpriteGenerator';
import { ARCADE_PIPELINE_KEY, ArcadePostFXPipeline } from '../graphics/Pipelines';
import { getPortraitAssetUrl, getPortraitKey, hasPortraitTexture } from '../graphics/PortraitUI';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public preload(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, '붉은 일식의 성채를 불러오는 중...', {
        fontSize: '20px',
        color: '#f2d6b3',
      })
      .setOrigin(0.5);

    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn(`[BootScene] Failed to load asset: ${file.key} (${file.url})`);
    });

    // Load 4 playable class JRPG portrait illustrations
    for (const cls of CLASS_LIST) {
      this.load.image(getPortraitKey(cls.id), getPortraitAssetUrl(cls.id));
    }
  }

  public create(): void {
    // Apply smooth LINEAR texture filtering exclusively to high-res portrait illustrations
    // so they remain crisp and anti-aliased even while global pixelArt: true keeps sprites sharp.
    for (const cls of CLASS_LIST) {
      if (hasPortraitTexture(this, cls.id)) {
        this.textures.get(getPortraitKey(cls.id)).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }

    // Register WebGL2 PostFX pipeline
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!this.game.renderer.pipelines.has(ARCADE_PIPELINE_KEY)) {
        this.game.renderer.pipelines.addPostPipeline(ARCADE_PIPELINE_KEY, ArcadePostFXPipeline);
      }
    }

    // Generate all procedural pixel-art atlases, backgrounds & animations
    generateAllSprites(this);

    // Global settings stored in registry
    if (this.registry.get('crtEnabled') === undefined) {
      this.registry.set('crtEnabled', false);
    }

    this.scene.start('TitleScene');
  }
}
