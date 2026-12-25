import type { Ink } from '../boss/Ink';

export const ignisArt = { wave: 'ignis_wave', trail: 'ignis_trail', burst: 'ignis_burst' } as const;

// The crest leads by 41 px. Both layers pivot ten pixels above the floor,
// leaving space above the lip for falling slag and below it for reflected light.
export const ignisLayout = { width: 192, height: 112, pivot: 142, originY: 82 / 112 };
const tau = Math.PI * 2;

export function paintIgnisWave(d: Ink, wave: HTMLImageElement) {
  d.at(0, 10, 0, () => d.glow(0, 0, 1, '#ff4206', 0.94), 66, 16);
  d.at(2, -21, 0, () => d.glow(0, 0, 1, '#ff4600', 0.54), 56, 51);
  d.c.imageSmoothingQuality = 'high';
  d.c.drawImage(wave, -45, -51, 87, 63);
}

// Paint the mobile surface separately from the dense wave. Droplets fall
// into the hollow front curl while the crust is shed in the opposite direction.
export function paintIgnisSurface(d: Ink, trail: HTMLImageElement, u: number) {
  const a = u * tau;
  d.c.imageSmoothingQuality = 'high';
  d.at(-58, 10, 0, () => d.glow(0, 0, 1, '#ff4e00', 0.62), 81, 13);
  d.c.drawImage(trail, -138, -3, 119, 17);
  const reach = 85 + 11 * Math.sin(a);
  d.c.drawImage(trail, -reach, 7, reach + 25, 9);
  // A hot seam advances up the breaking edge, then breaks into drips.
  for (let i = 0; i < 4; i++) {
    const t = (u + i * 0.25) % 1;
    const x = 9 - 29 * Math.cos(Math.PI * t);
    const y = -23 - 17 * Math.sin(Math.PI * t);
    const k = Math.sin(t * Math.PI);
    d.glow(x, y, 8 * k, '#ffb125', 0.69);
    d.oval(x, y, 1.9 * k, 1.1 * k, '#fffbc7', null);
  }
  for (let i = 0; i < 3; i++) {
    const t = (u + i / 3) % 1;
    const x = 36 - i * 7 + 6 * t;
    const y = -20 - i * 4 + (29 + i * 4) * t * t;
    const r = 1.7 * Math.sin(Math.PI * t);
    d.glow(x, y, 5 * r, '#ff4d00', 0.74);
    d.oval(x, y, r, r * (1 + t), '#ffd454', '#ed4802', 0.75);
  }
  for (let i = 0; i < 19; i++) {
    const t = (u + i * 0.618034) % 1;
    const k = Math.sin(t * Math.PI);
    const lift = 14 + 28 * (0.5 + 0.5 * Math.sin(i * 4.21));
    const x = -9 - t * (65 + 55 * (0.5 + 0.5 * Math.cos(i * 7.73)));
    const y = 8 - (i % 3 === 1 ? 43 : 17) * (1 - t) - 4 * t * (1 - t) * lift;
    d.at(x, y, Math.atan2(4 * lift * (1 - 2 * t) - 23, 100), () => {
      d.glow(0, 0, 8, '#ff4805', 0.88);
      if (i % 5 === 0) {
        d.at(0, 0, 4 * t + i, () => {
          d.poly([-5, 1, -2, -3, 4, -2, 3, 2, 0, 4], '#241421', '#ff741f', 1.05);
          d.poly([-5, 1, -2, -3, 4, -2, 0, -1], '#be5430', null);
          d.stroke('M-4 1L0 -1L1 2', '#ffcd54', 0.85);
        });
      } else {
        d.oval(0, 0, 3.3, 1.5, '#ff6322', null);
        d.oval(0.6, -0.35, 2.2, 0.85, '#fff8a0', null);
      }
    }, k * (i % 3 === 0 ? 0.56 : 1));
  }
}
