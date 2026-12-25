import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';
import { ASHVAEL_SLASH } from '../../systems/BossTactics';

export const ashvaelArt = {
  slash: 'ashvael_slash', trail: 'ashvael_trail', eclipse: 'ashvael_eclipse',
} as const;
const ruby = '#ff1a35';
const gold = '#ffb138';
const tau = Math.PI * 2;

export function paintAshvaelBlade(d: Ink, image: HTMLImageElement) {
  // The black sun sits at 81% of the painted width. Keep it on the hit point.
  d.at(-2, 0, 0, () => d.glow(0, 0, 1, ruby, 0.78), 34, 45);
  d.c.imageSmoothingQuality = 'high';
  d.c.drawImage(image, -46, -44, 57, 90);
  flare(d, 6, -4, 6, gold, -0.3);
}

// Eight atlas frames. Cool fragments peel off both tips while the incandescent
// stream stays attached to the black sun, including on diagonal flights.
export function paintAshvaelTrail(d: Ink, image: HTMLImageElement, u: number) {
  const a = u * tau;
  d.at(-46, 0, 0, () => d.glow(0, 0, 1, '#e91665', 0.66), 77, 31);
  d.c.imageSmoothingQuality = 'high';
  d.c.drawImage(image, -125, -20 + 2 * Math.sin(a), 128, 46);
  for (const side of [-1, 1]) {
    const curl = Math.sin(a + side * 1.8);
    d.at(-6, side * 16, -side * 0.06, () => {
      const len = 82 + curl * 13;
      d.c.drawImage(image, -len, -10, len, 22);
      const edge = d.grad(-len, 0, len, 0, ['#a90eff00', '#ec2b91', '#ffae42']);
      d.stroke(`M0 0 Q-23 ${7 + curl * 9} -43 3 T${-len} 7`, edge, 1.1);
    }, 1, side);
  }
  for (let i = 0; i < 19; i++) {
    const t = (u + i * 0.618) % 1, size = Math.sin(Math.PI * t);
    const x = -9 - t * 112, y = (i % 2 ? 1 : -1) * (8 + 28 * Math.sin(i * 5 + t * 2.6));
    if (i % 4 === 0) flare(d, x, y, 5 * size, gold);
    else d.at(x, y, Math.sin(t * 4 + i) * 0.35, () => {
      d.poly([-6, 0, 1, -1.4, 3, 0, 0, 1.4], i % 3 ? '#ffab43' : '#190919', ruby, 0.7);
    }, size);
  }
}

export function paintSlashCharge(scene: Phaser.Scene, d: Ink, style: keyof typeof ASHVAEL_SLASH, u: number, phase: number) {
  const { forward, height } = ASHVAEL_SLASH[style];
  const nova = style === 'nova', heavy = style === 'heavy';
  const { windupMs, fastWindupMs, swingMs } = ASHVAEL_SLASH.wave;
  const swing = heavy ? u : Math.max(0, u - (1 - u) * (phase === 3 ? fastWindupMs : windupMs) / swingMs);
  // Sweep from the upraised hand through the extended sword tip. The heavy
  // strike already has a melee arc, so just trace its leading edge in gold.
  const progress = nova ? u ** 5 : swing;
  const bow = nova ? 0 : heavy ? 47 : 79;
  const x = forward + bow * Math.sin(progress * Math.PI);
  const start = nova ? -133 : heavy ? -148 : -185;
  const y = start + (-height - start) * progress;
  const span = nova ? 102 : heavy ? 32 : 61;
  const size = span * (heavy ? u : 1 - (1 - u) ** 3) * (nova ? 1 : 1 - 0.5 * swing);
  if (size <= 0) return;
  d.c.imageSmoothingQuality = 'high';
  if (!nova && swing > 0) {
    const path = new Path2D();
    for (let i = 0; i <= 16; i++) {
      const p = swing * i / 16;
      path.lineTo(forward + bow * Math.sin(p * Math.PI), start + (-height - start) * p);
    }
    d.c.save();
    for (const [width, color] of [[15, '#c7134259'], [5, ruby], [1.8, '#fff6b6']] as const) {
      d.c.strokeStyle = d.grad(0, start, 0, y - start, ['#ff482500', color]);
      d.c.lineWidth = width;
      d.c.stroke(path);
    }
    d.c.restore();
  }
  d.at(x, y, 0, () => {
    d.glow(0, 0, size * 0.85, ruby, 0.86);
    if (scene.textures.exists(ashvaelArt.eclipse)) {
      const sun = scene.textures.get(ashvaelArt.eclipse).getSourceImage() as HTMLImageElement;
      d.c.drawImage(sun, -size / 2, -size / 2, size, size);
    } else d.oval(0, 0, size * 0.3, size * 0.3, '#130716', gold, 2);
    for (let i = 0; i < (nova ? 24 : 12); i++) {
      const t = (u * 2 + i * 0.618) % 1;
      const a = i * 2.4 + t * 0.9;
      const r = size * (0.32 + (1 - t) ** 2 * 0.53);
      d.at(Math.cos(a) * r, Math.sin(a) * r, a - 0.53, () => {
        d.poly([-5, 0, 0, -1.5, 11, 0, 0, 1.5], '#fff1bb', ruby, 0.8);
      }, Math.sin(t * Math.PI) * size / 83);
    }
    flare(d, size * 0.21, -size * 0.21, size * (0.17 + 0.11 * Math.sin(20 * u)), gold, -0.4);
    if (nova) {
      // Eight points converge on the rim before the radial burst.
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8, r = size * (0.73 - 0.4 * u);
        flare(d, r * Math.cos(a), r * Math.sin(a), size * 0.14, gold, a);
      }
    }
  });
}
