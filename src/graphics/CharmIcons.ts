import type Phaser from 'phaser';
import { CHARMS } from '../data/charms';

export function generateCharmIcons(scene: Phaser.Scene): void {
  for (const { iconKey, gem, symbol } of Object.values(CHARMS)) {
    if (scene.textures.exists(iconKey)) continue;
    const tile = scene.textures.createCanvas(iconKey, 96, 96);
    if (!tile) continue;
    const c = tile.getContext();
    c.scale(2, 2);
    c.translate(24, 24);
    const gold = c.createLinearGradient(-11, -16, 12, 17);
    ['#fff8ae', '#da7529', '#ffe589', '#8f3c24', '#ffbc54'].forEach((v, i) => gold.addColorStop(i / 4, v));
    c.strokeStyle = '#170e21';
    c.lineJoin = 'round';
    c.lineWidth = 1.3;
    c.fillStyle = gold;
    const setting = new Path2D(
      'M0 -23L7 -16L17 -17L16 -7L23 0L16 7L17 17L7 16L0 23L-7 16L-17 17L-16 7L-23 0L-16 -7L-17 -17L-7 -16Z'
    );
    c.fill(setting);
    c.stroke(setting);
    c.beginPath();
    c.arc(0, 0, 16, 0, 2 * Math.PI);
    c.fillStyle = '#180f24';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#642915';
    c.stroke();
    c.lineWidth = 1;
    c.strokeStyle = gold;
    c.stroke();
    c.fillStyle = gem;
    c.shadowColor = gem;
    c.shadowBlur = 10;
    c.fill(new Path2D(symbol));
    c.shadowBlur = 0;
    c.fillStyle = '#fff4ce';
    c.fill(new Path2D('M-10 -15L-9 -11L-5 -10L-9 -9L-10 -5L-11 -9L-15 -10L-11 -11Z'));
    tile.refresh();
  }
}
