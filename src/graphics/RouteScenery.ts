import Phaser from 'phaser';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import type { StageId } from '../types/game';
import { junctions, type Vista } from '../systems/StageRoute';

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

// Crossbeams and hanging links travel down the shaft past the lift deck.
function shaft(scene: Phaser.Scene) {
  const g = scene.add.graphics().setDepth(-22).setScrollFactor(0);
  for (let y = -384; y <= 320; y += 192) {
    g.fillStyle(0x180f11, 0.92).fillRect(0, y, 960, 19);
    g.fillStyle(0x784232)
      .fillRect(0, y, 960, 3)
      .fillRect(0, y + 14, 960, 2);
    for (let x = 20; x < 960; x += 32) g.fillStyle(0xa36440).fillCircle(x, y + 9, 2);
    for (const x of [40, 920]) {
      for (const side of [1, -1]) g.fillStyle(0x1e1617).fillTriangle(x, y + 16, x + side * 68, y + 16, x, y + 65);
      for (let n = 0; n < 8; n++) {
        const top = y + n * 24;
        const w = n % 2 === 0 ? 15 : 6;
        g.lineStyle(9, 0x130e12).strokeRoundedRect(x - w / 2, top, w, 30, w / 2);
        g.lineStyle(4, 0x935b3b).strokeRoundedRect(x - w / 2, top, w, 30, w / 2);
        g.lineStyle(1, 0xffc579).lineBetween(x - w / 2 + 2, top + 6, x - w / 2 + 2, top + 17);
      }
    }
  }
  return g;
}

export class RouteScenery {
  private wall?: Phaser.GameObjects.Image;
  private lift?: Phaser.GameObjects.Graphics;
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
  update(scrollX: number, worldWidth: number, seconds: number, active: boolean) {
    if (this.wall) this.wall.x = -140 * Phaser.Math.Clamp(scrollX / (worldWidth - this.wall.scene.scale.width), 0, 1);
    if (this.lift && active) this.lift.y = (seconds * 96) % 192;
  }
  destroy() {
    this.wall?.destroy();
    this.lift?.destroy();
    this.floor?.clearTint();
  }
}
