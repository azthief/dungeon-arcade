import type Phaser from 'phaser';
import type { SpawnWarning } from '../systems/WaveDirector';
import type { RegularEnemyType } from '../types/game';

export function entranceColor(type: RegularEnemyType): number {
  if (type === 'fire_serpent' || type === 'flaming_sword') return 0xffa431;
  if (type === 'shadow_thief') return 0xffcd51;
  if (type === 'blood_bat' || type === 'hellhound' || type === 'ghoul' || type === 'spore_mite') return 0xff754f;
  if (type === 'magma_spider' || type === 'cultist' || type === 'intellect_devourer') return 0x79eeff;
  return 0xce95ff;
}

// A contracting seal and falling chevron mark the exact point of arrival.
// Redraw from the host's clock so pausing or opening the solo ring cannot desync it.
export function drawSpawnWarnings(g: Phaser.GameObjects.Graphics, markers: SpawnWarning[]): void {
  g.clear();
  for (const { type, x, groundY: y, progress: t } of markers) {
    const color = entranceColor(type);
    const width = 88 - t * 40;
    g.fillStyle(0x17091e, 0.75).fillEllipse(x, y, width, width * 0.34);
    g.lineStyle(2, color, 0.75 + t * 0.25).strokeEllipse(x, y, width, width * 0.34);
    g.lineStyle(1, 0xffedd5, 0.92).strokeEllipse(x, y, 40, 13);
    for (let i = 0; i < 6; i++) {
      const a = t * 2.2 + i * Math.PI / 3;
      const px = x + Math.round(Math.cos(a) * width * 0.5);
      const py = y + Math.round(Math.sin(a) * width * 0.17);
      g.fillStyle(color, 0.94).fillRect(px - 2, py - 2, 4, 4);
      g.fillStyle(color, 0.45).fillRect(px - 1, py - 4 - 20 * t, 2, 20 * t);
    }
    const top = Math.round(y - 62 + 32 * t * t);
    g.lineStyle(6, 0x200c1a).lineBetween(x - 9, top, x, top + 7).lineBetween(x, top + 7, x + 9, top);
    g.lineStyle(3, color).lineBetween(x - 9, top, x, top + 7).lineBetween(x, top + 7, x + 9, top);
  }
}
