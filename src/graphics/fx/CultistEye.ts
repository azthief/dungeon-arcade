import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';

export const eyeTexture = 'cultist_eye';
export const sealTexture = 'cultist_seal';
export const trailTexture = 'cultist_trail';
export const eyeSize = 40;
export const sealSize = 76;

// Baked once into the enemy spell sheet. The lid reveals the same upright
// pupil as the missile, reaching its flight size exactly at release.
export function paintEyeCharge(scene: Phaser.Scene, d: Ink, u: number) {
  const eye = scene.textures.get(eyeTexture).getSourceImage() as HTMLImageElement;
  const seal = scene.textures.get(sealTexture).getSourceImage() as HTMLImageElement;
  const light = 0.4 + u * 0.6;
  const size = sealSize * (0.74 + 0.26 * u + 0.18 * Math.sin(Math.PI * u));
  d.glow(0, 0, 47, '#ff002a', light);
  d.at(0, 0, (u - 1) * 1.64, () => {
    d.c.globalAlpha = light;
    d.c.drawImage(seal, -size / 2, -size / 2, size, size);
  });
  for (let i = 0; i < 12; i++) {
    const p = (u * 1.2 + i * 0.618) % 1;
    d.at(0, 0, i * 2.4 - p * 1.8, () => {
      d.c.globalAlpha = Math.sin(p * Math.PI);
      d.at(40 - 25 * p, 0, 0, () => {
        d.glow(0, 0, 6, '#ff1a26');
        d.path('M-1 0Q4 6 3 14Q7 7 1 -1Z', d.grad(0, 0, 0, 14, ['#fff7a8', '#ff4823', '#fb0e2400']), null);
        d.oval(0, 0, 1.3, 1.3, '#fff8d4', null);
      });
    });
  }
  const r = eyeSize * (0.35 + 0.15 * u);
  const h = r * (0.06 + Math.min(1, u * 1.5));
  d.glow(0, 0, r * 1.6, '#ff5724', 0.85);
  d.at(0, 0, 0, () => {
    d.c.beginPath();
    d.c.ellipse(0, 0, r, h, 0, 0, 2 * Math.PI);
    d.c.clip();
    d.c.drawImage(eye, -r, -r, 2 * r, 2 * r);
  });
  // Glint on the glass rim, keeping the black pupil unobstructed.
  flare(d, -r * 0.59, -h * 0.58, 3 + 10 * u ** 3, '#ffbf4a', 0.2);
}
