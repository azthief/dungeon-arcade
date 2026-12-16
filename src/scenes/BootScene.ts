import { loadFixtureArt, registerFixtureArt } from '../graphics/FixtureArt';
import { loadSpellArt, registerSpellArt } from '../graphics/fx/SpellArt';
import Phaser from 'phaser';
import { previewMerchant } from '../data/merchant';
import { CLASS_LIST } from '../data/classes';
import { selectionArt } from '../graphics/select/HeroSelection';
import { generateAllSprites } from '../graphics/SpriteGenerator';
import { ARCADE_PIPELINE_KEY, ArcadePostFXPipeline } from '../graphics/Pipelines';
import { soundEngine } from '../audio/SoundEngine';
import {
  AssetManifestData,
  finalizeManifestTextures,
  getAssetManifest,
  getManifestJsonUrl,
  hasCachedManifest,
  queueManifestPhaserLoads,
  setAssetManifestCache,
} from '../assets/AssetManifest';

const MANIFEST_JSON_KEY = '__asset_manifest_json__';

export class BootScene extends Phaser.Scene {
  private queuedExternalAssets = false;

  constructor() {
    super('BootScene');
  }

  public preload(): void {
    const { width, height } = this.scale;
    this.queuedExternalAssets = false;
    loadSpellArt(this);
    loadFixtureArt(this);

    // Start the full-resolution selection art alongside the Phaser load.
    for (const url of [selectionArt('bastion'), ...CLASS_LIST.map(cls => selectionArt(cls.id))]) {
      new Image().src = url;
    }

    this.add
      .text(width / 2, height / 2, '붉은 일식의 성채를 불러오는 중...', {
        fontSize: '20px',
        color: '#f2d6b3',
      })
      .setOrigin(0.5);

    // Gracefully absorb any failed external asset load so missing/broken files
    // silently fall back to built-in procedural textures without crashing BootScene.
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      if (file.key === MANIFEST_JSON_KEY && !this.queuedExternalAssets) {
        this.queuedExternalAssets = true;
        const fallbackManifest = setAssetManifestCache({ version: 1 });
        queueManifestPhaserLoads(this, fallbackManifest);
      }
    });

    if (hasCachedManifest()) {
      this.queuedExternalAssets = true;
      queueManifestPhaserLoads(this, getAssetManifest());
    } else {
      this.load.once(`filecomplete-json-${MANIFEST_JSON_KEY}`, () => {
        if (this.queuedExternalAssets) return;
        this.queuedExternalAssets = true;
        const parsed = this.cache.json.get(MANIFEST_JSON_KEY) as AssetManifestData | undefined;
        const manifest = setAssetManifestCache(parsed);
        queueManifestPhaserLoads(this, manifest);
      });
      this.load.json(MANIFEST_JSON_KEY, getManifestJsonUrl());
    }
  }

  public create(): void {
    const manifest = getAssetManifest();

    // Apply LINEAR filtering to portraits, backgrounds & icons, and register external spritesheet anims
    finalizeManifestTextures(this, manifest);
    registerSpellArt(this);
    registerFixtureArt(this);

    // Wire optional external BGM / SFX overrides (automatic fallback to Web Audio synth)
    soundEngine.configureManifestAudio(manifest.audio);

    // Register WebGL2 PostFX pipeline
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!this.game.renderer.pipelines.has(ARCADE_PIPELINE_KEY)) {
        this.game.renderer.pipelines.addPostPipeline(ARCADE_PIPELINE_KEY, ArcadePostFXPipeline);
      }
    }

    // Generate all procedural pixel-art atlases, backgrounds & animations (always available as fallback)
    generateAllSprites(this);

    // Global settings stored in registry
    if (this.registry.get('crtEnabled') === undefined) {
      this.registry.set('crtEnabled', false);
    }

    const preview = previewMerchant(window.location.search);
    if (preview) this.scene.start('StageTransitionScene', { preview });
    else this.scene.start('TitleScene');
  }
}
