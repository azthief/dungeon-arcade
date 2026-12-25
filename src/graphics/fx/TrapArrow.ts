import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';

export const trapArt = { bolt: 'trap_bolt', burst: 'trap_burst' } as const;

// The tip reaches the front of the 28px hit window. Most of the extra length
// belongs to the steel shaft and the feathers behind it.
export function paintTrapBolt(d: Ink, bolt: HTMLImageElement) {
  d.glow(8, 0, 18, '#8bdcff', 0.45);
  d.glow(-37, 0, 16, '#f22046', 0.58);
  d.at(0, 0, 0, () => {
    d.c.shadowColor = '#130814';
    d.c.shadowBlur = 4;
    d.c.shadowOffsetY = 2;
    d.c.drawImage(bolt, -47, -12.5, 76, 25);
  });
  flare(d, 3, -3, 4.5, '#fff9c1', -0.18);
}

// Slipstreams from the two barbs, and fine red streaks from the fletching.
// Eight frames are baked into the projectile atlas and shared by both shots.
export function paintTrapTrail(d: Ink, u: number) {
  const wave = Math.sin(u * Math.PI * 2);
  const mist = d.grad(-93, 0, 99, 0, ['#bedaff00', '#8ebfff2a', '#fff5daaa']);
  const red = d.grad(-124, 0, 92, 0, ['#ff244500', '#ff173573', '#ff5429d4', '#fff8bd']);
  d.at(-54, 0, 0, () => d.glow(0, 0, 1, '#f51f47', 0.55), 62, 9);
  for (const side of [-1, 1]) {
    d.at(0, 0, 0, () => {
      d.path('M-95 13 Q-30 12 -3 10 L3 8 Q-6 14 -95 13', mist, null);
      const y = 6 + 1.6 * side * wave;
      d.poly([-37, 4, -124, y, -38, 8], red, null);
    }, 1, side);
  }
  d.stroke('M-123 0H-36', red, 1.5);
  for (let i = 0; i < 11; i++) {
    const t = (u + i * 0.618) % 1;
    const x = -22 - t * 100;
    const y = (i % 2 ? -1 : 1) * (4 + i * 0.73 + t * 5);
    d.at(x, y, 0, () => {
      d.c.globalAlpha *= Math.sin(Math.PI * t);
      d.poly([-6, 0, 1, -0.8, 7, 0, 1, 0.8], i % 3 ? '#ff804e' : '#ecf7ff', null);
      if (i % 3 === 0) d.glow(0, 0, 4, '#ffc359', 0.6);
    });
  }
}

// Both halves of the volley emerge from the chest. Crop the 2x texture
// at each outlet until the feathers and their wake have cleared it.
export function revealTrapArrow(layer: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, travel: number) {
  const cut = Math.round(layer.displayOriginX - travel * 2);
  if (cut > 0) layer.setCrop(cut, 0, layer.width - cut, layer.height);
  else if (layer.isCropped) layer.setCrop();
}
