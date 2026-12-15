import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import type { EclipseAction } from '../systems/EclipseGauge';
import type { ClassId } from '../types/game';

export interface EclipseEffect {
  t: 'eclipse';
  action: EclipseAction;
  classId: ClassId;
  flipX: boolean;
  fromX: number;
  x: number;
  y: number;
}

export function showEclipse(scene: Phaser.Scene, event: EclipseEffect): void {
  const { action, x, y, fromX } = event;
  const step = action === 'step';
  const layer = scene.add.graphics().setDepth(y + 24).setBlendMode(Phaser.BlendModes.ADD);
  if (step) {
    soundEngine.playDash();
    const dir = Math.sign(x - fromX);
    layer.setPosition(x, y - 42);
    for (const [height, thickness, col] of [[0, 11, 0x1748af], [0, 4, 0x61eaff], [0, 1, 0xffffff],
      [-15, 1, 0x5bc9ff], [11, 2, 0x2c9fff]]) {
      const end = dir * (21 - Math.abs(height));
      const start = (fromX - x) * (1 - Math.abs(height) / 45);
      layer.fillStyle(col).fillTriangle(start, 16 + height, end, -9 - thickness + height, end, -9 + thickness + height);
    }
  } else {
    soundEngine.playMagic();
    layer.setPosition(x, y - 48);
    layer.lineStyle(3, 0xffbb45).strokeCircle(0, 0, 48);
    layer.lineStyle(1, 0xff6845).strokeCircle(0, 0, 54);
    for (let n = 0; n < 16; n++) {
      const angle = n * Math.PI / 8;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const r = n % 4 === 0 ? 105 : 64;
      layer.fillStyle(n % 2 ? 0xf45743 : 0xffe382);
      layer.fillTriangle(dx * 50 + dy * 4, dy * 50 - dx * 4, dx * 50 - dy * 4, dy * 50 + dx * 4, dx * r, dy * r);
    }
  }
  scene.tweens.add({
    targets: layer, scaleX: step ? 1.05 : 1.65, scaleY: step ? 0.15 : 1.65,
    alpha: 0, duration: step ? 245 : 500, ease: 'Quad.easeOut', onComplete: () => layer.destroy(),
  });
}

/** Shared ground layer for all players. Derive animation from the scene clock, not the network frame rate. */
export function drawEclipseAura(g: Phaser.GameObjects.Graphics, x: number, y: number, t: number): void {
  g.fillStyle(0xff4336, 0.23).fillEllipse(x, y, 99, 30);
  g.lineStyle(2, 0xff7e43, 0.9).strokeEllipse(x, y, 98, 29);
  g.lineStyle(1, 0xffed8d).strokeEllipse(x, y, 88, 23);
  for (let n = 0; n < 9; n++) {
    const a = t * 2 + n * Math.PI * 2 / 9;
    const px = x + Math.cos(a) * 45;
    const py = y + Math.sin(a) * 13;
    const h = 8 + 14 * (1 + Math.sin(t * 5 + n * 3.2));
    g.fillStyle(0xff8148, 0.8).fillTriangle(px - 3, py, px + 3, py, px, py - h);
    g.fillStyle(0xffed98, 0.95).fillCircle(px, py - h - 4, 1.5);
  }
}
