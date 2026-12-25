import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';

export const houndArt = { orb: 'hound_orb', trail: 'hound_trail', burst: 'hound_burst' } as const;
export const houndOrbSize = 44;
// The illustrated jaw extends past the logical release point. Hide the
// forming projectile inside the flash until it clears the teeth.
export const houndJaw = 54;

export function paintHoundCharge(d: Ink, orb: HTMLImageElement, u: number) {
  const size = 7 + 24 * u;
  d.glow(0, 0, 22 + 22 * u, '#ff4a08', 0.6 + 0.35 * u);
  for (let i = 0; i < 13; i++) {
    const t = (u + i * 0.618) % 1;
    const angle = i * 2.4;
    const r = 39 - 29 * t;
    d.at(r * Math.cos(angle), r * Math.sin(angle), angle, () => {
      d.c.globalAlpha *= Math.sin(Math.PI * t);
      d.path('M-2 0 Q0 -3 8 0 Q2 0 0 2Z', '#ff6b09', null);
      d.oval(0, 0, 1.6, 1, '#ffef97', null);
    });
  }
  d.c.drawImage(orb, -size / 2, -size / 2, size, size);
  flare(d, size * 0.23, 0, 3 + 15 * u ** 4, '#ffad23');
}

// Bake a looping wake once. Hot streaks peel off the core and cool to
// red as the lighter cinders rise and the heavier drops fall away.
export function paintHoundTrail(d: Ink, trail: HTMLImageElement, u: number) {
  const wave = Math.sin(u * Math.PI * 2);
  d.at(-32, 0, 0, () => d.glow(0, 0, 1, '#ff4300', 0.62), 80, 26);
  d.glow(0, 0, 35, '#ff7c09', 0.72 + wave * 0.14);
  d.c.drawImage(trail, -118, -23, 121, 42);
  for (let i = 0; i < 17; i++) {
    const t = (u + i * 0.618) % 1;
    const side = i % 3 ? -1 : 1;
    const x = -9 - 107 * t;
    const y = side * (5 + (i * 7 % 12) + 17 * t ** 2) + 3 * Math.sin(t * 8 + i);
    d.at(x, y, -side * t * 0.28, () => {
      d.c.globalAlpha *= Math.sin(t * Math.PI);
      d.glow(0, 0, 5, '#ff4f06', 0.8);
      d.path('M-3 0 Q1 -2 12 0 Q1 3 -3 0Z', t < 0.5 ? '#ff9518' : '#ff400c', null);
      d.oval(0, 0, 1.6, 1, t < 0.6 ? '#fff5b5' : '#ffae21', null);
    }, i % 3 ? 0.68 : 1);
  }
}
