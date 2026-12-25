import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import type { BossPose } from '../boss/Pose';
import { flare } from '../boss/Spells';
import { CARMILLA_WAVE } from '../../systems/BossTactics';

export const carmillaArt = { wave: 'carmilla_wave', trail: 'carmilla_trail', seal: 'carmilla_seal' } as const;
export const carmillaSealSize = 82;
const red = '#ff1042';
const gold = '#ffb346';

// Local coordinates always face right. The channel starts at the raised hand
// of the humanoid casting cel or at the fangs on the rearing arachne cel.
export function paintCarmillaCharge(scene: Phaser.Scene, d: Ink, p: BossPose) {
  const u = p.windup ?? 0;
  if (u <= 0) return;
  const spider = p.phase === 2;
  const x = CARMILLA_WAVE.forward, y = -CARMILLA_WAVE.height;
  if (p.state === 'wave_windup') {
    const sx = spider ? 62 : 39, sy = spider ? -102 : -143;
    const cx = (spider ? 91 : 96) + 7 * Math.sin(u * Math.PI * 3), cy = (sy + y) / 2;
    const pulse = Math.min(1, u * 4);
    d.glow(sx, sy, 20 * pulse, red, 0.82);
    flare(d, sx, sy, 12 * pulse, gold);
    d.at(0, 0, 0, () => {
      d.c.globalAlpha *= pulse;
      const ribbon = `M${sx} ${sy} Q${cx} ${cy} ${x} ${y}`;
      d.path(ribbon + ` Q${cx - 14} ${cy + 17} ${sx} ${sy}`, '#b30429c9', null);
      d.stroke(`M${sx} ${sy} C${cx + 12} ${sy + 12} ${cx - 26} ${y - 14} ${x} ${y}`, '#ffbd68b0', 1);
      d.stroke(ribbon, '#ff234e', 2.4);
      d.stroke(ribbon, '#fff1b5', 0.85);
      for (let i = 0; i < 5; i++) {
        const a = (u * 1.3 + i / 5) % 1, b = 1 - a;
        const px = sx * b * b + 2 * cx * a * b + x * a * a;
        const py = sy + (y - sy) * a;
        d.glow(px, py, 9, red);
        d.oval(px, py, 1.6, 2.3, '#fff5d6', '#ff1547', 1);
        d.oval(px + Math.sin(i * 7 + u * 9) * 9, py + 4, 1.4, 2.1, red, '#ffc393', 0.5);
      }
    });
    if (spider) {
      // Keep the venom warning visible above the crimson seal.
      for (const dx of [-8, 5]) {
        const drip = (u * 2 + (dx < 0 ? 0 : 0.5)) % 1;
        d.glow(sx + dx, sy + drip * 32, 10, '#7aff21');
        d.oval(sx + dx, sy + drip * 32, 2, 3, '#aeff42', '#efff9f', 0.8);
      }
    }
  }

  const size = carmillaSealSize * (1 - (1 - u) ** 3);
  d.at(x, y, 0, () => {
    d.glow(0, 0, size * 0.58, red, 0.65);
    if (scene.textures.exists(carmillaArt.seal)) {
      const seal = scene.textures.get(carmillaArt.seal).getSourceImage() as HTMLImageElement;
      d.c.imageSmoothingQuality = 'high';
      d.c.drawImage(seal, -size / 2, -size / 2, size, size);
    } else d.oval(0, 0, size * 0.36, size * 0.36, null, '#ff5479', 2);
    // Eight thorns light from the rim inwards. The ruby flashes on the swing.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = size * (0.7 - 0.34 * u);
      flare(d, Math.cos(a) * r, Math.sin(a) * r, 6 * Math.sin(Math.PI * u), gold, a);
    }
    flare(d, 0, 0, 3 + 22 * u ** 9, red, 0.16);
  });
}

export function paintCarmillaBlade(d: Ink, wave: HTMLImageElement) {
  d.c.imageSmoothingQuality = 'high';
  d.at(12, 0, 0, () => d.glow(0, 0, 1, red, 0.87), 30, 45);
  // Keep the ruby on the projectile center and the sharpened edge forward.
  d.c.drawImage(wave, -33, -43, 56, 86);
  flare(d, 0, -1, 4, gold, Math.PI / 4);
}

// Baked in the projectile atlas. The gold highlights chase the curling
// streamers while drops peel away from the top and bottom of the blade.
export function paintCarmillaTrail(d: Ink, trail: HTMLImageElement, u: number) {
  const a = u * Math.PI * 2;
  d.at(-40, 0, 0, () => d.glow(0, 0, 1, '#fb0039', 0.54), 78, 25);
  d.c.imageSmoothingQuality = 'high';
  d.c.drawImage(trail, -124, -32 + 3 * Math.sin(a), 130, 64);
  for (const side of [-1, 1]) {
    const wave = Math.sin(a + side * 1.7);
    const length = 98 + 13 * wave;
    d.at(1, side * 21, side * (0.07 + 0.13 * wave), () => {
      d.c.globalAlpha *= 0.91;
      d.c.drawImage(trail, -length, -18, length, 36);
      const glint = d.grad(-length, 0, length, 0, ['#fb113600', '#ff4b65', '#ffd180']);
      d.stroke(`M0 -3 C-33 ${18 + 9 * wave} -68 ${-24 + 8 * wave} ${-length} -7`, glint, 1.1);
    }, 1, side);
  }
  for (let i = 0; i < 15; i++) {
    const f = (u + i * 0.618034) % 1, k = Math.sin(f * Math.PI);
    const x = -7 - f * 113, y = (i % 2 ? 1 : -1) * (10 + 19 * Math.sin(i * 4.1 + f * 2)) + 10 * f;
    if (i % 4 === 0) flare(d, x, y, 5 * k, gold);
    else {
      d.glow(x, y, 6 * k, red);
      d.oval(x, y, 3.4 * k, 1.7 * k, '#ff1646', null);
      d.oval(x + k, y - 0.5, 1.7 * k, 0.6 * k, '#fff0bc', null);
    }
  }
}
