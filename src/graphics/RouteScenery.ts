import Phaser from 'phaser';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import type { StageId } from '../types/game';
import { junctions, type Vista } from '../systems/StageRoute';
import type { LiftCue } from '../systems/FoundryLift';
import { LiftPlatform, shaft } from './FoundryMachinery';

// Each painting contains three panoramic wall strips, from top to bottom.
const strips: Record<Vista, [sheet: number, row: number, floorTint: number]> = {
  belfry: [1, 0, 0xffddc6],
  ossuary: [1, 1, 0x82dbf5],
  forge: [1, 2, 0xffc290],
  court: [2, 0, 0xffacb2],
  summit: [2, 1, 0xaddaff],
  ritual: [2, 2, 0xe3a7ff],
};
const key = (sheet: number) => 'passages-' + sheet;

export function preloadRoutes(scene: Phaser.Scene, id: StageId) {
  const pages = new Set(
    Object.values(junctions[id])
      .flat()
      .flatMap((p) => (p.vista ? [strips[p.vista][0]] : []))
  );
  for (const asset of ['passages-gates', ...Array.from(pages, key)]) {
    if (!scene.textures.exists(asset))
      scene.load.image(asset, resolvePublicAssetUrl('assets/backgrounds/' + asset + '.webp'));
  }
}

export class RouteScenery {
  private wall?: Phaser.GameObjects.Image;
  private lift?: Phaser.GameObjects.Image;
  private platform?: LiftPlatform;
  constructor(
    scene: Phaser.Scene,
    vista: Vista,
    private floor?: Phaser.GameObjects.TileSprite
  ) {
    const [sheet, row, tint] = strips[vista];
    const id = key(sheet);
    if (scene.textures.exists(id)) {
      const page = scene.textures.get(id);
      const { width, height } = page.source[0];
      // Small inset keeps the atlas seam out of linear filtering.
      if (!page.has(vista))
        page.add(vista, 0, 3, Math.round((row * height) / 3) + 4, width - 6, Math.floor(height / 3) - 8);
      page.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.wall = scene.add
        .image(0, 0, id, vista)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(-32)
        .setDisplaySize(scene.scale.width + 140, (floor?.y ?? 318) + 3);
      floor?.setTint(tint);
    }
    if (vista === 'forge') this.lift = shaft(scene);
  }
  update(scrollX: number, worldWidth: number, cue?: LiftCue) {
    if (this.wall) this.wall.x = -140 * Phaser.Math.Clamp(scrollX / (worldWidth - this.wall.scene.scale.width), 0, 1);
    if (this.lift && cue) {
      this.lift.y = (cue.travelMs * .12) % 192;
      this.platform ??= new LiftPlatform(this.lift.scene, cue.x);
      this.platform.update(cue);
    } else if (this.platform) {
      this.platform.destroy();
      this.platform = undefined;
    }
  }
  destroy() {
    this.wall?.destroy();
    this.platform?.destroy();
    this.lift?.destroy();
    this.floor?.clearTint();
  }
}
