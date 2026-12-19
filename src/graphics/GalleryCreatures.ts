import { bone, gold, Ink, ink, obsidian, steel } from './boss/Ink';

export const galleryKinds = ['weeping_statue', 'spore_mite', 'intellect_devourer'] as const;
type GalleryKind = typeof galleryKinds[number];

const marble = ['#f2f5fe', '#b9bada', '#727498', '#393655'];
const chitin = ['#fffdaa', '#ade044', '#588437', '#243732'];
const amethyst = ['#ffd6fe', '#d884eb', '#863d99', '#431b5c'];

function guardian(d: Ink, frame: number) {
  const dormant = frame <= 1 || frame === 13;
  const charge = frame === 7 || frame === 9 || frame === 11;
  const wake = frame === 15;
  const light = dormant ? '#a8bfd3' : '#e358ff';
  const lean = charge ? 13 : frame === 14 ? -7 : 0;
  const shift = charge ? -10 : 0;
  if (dormant) {
    d.path('M-18 -8H16L22 -1L17 1H-22Z', d.metal(-8, 9, marble));
    d.stroke('M-19 -4H18M-8 -8L-5 -4L-7 0', marble[3]);
  }
  d.at(lean, -56 - shift, charge ? 0.47 : wake ? -0.16 : 0, () => {
    // The wingtips fold down the back while its hands cover the eyes.
    for (const far of [true, false]) {
      d.at(far ? 4 : -8, 0, far ? 0.46 : -0.18, () => {
        const open = charge || wake;
        d.path('M4 12Q-10 6 -20 -22L-27 -34Q-32 -11 -23 5L-7 24Z', d.metal(-32, 60, steel));
        for (let i = 0; i < 5; i++) {
          const tip = -29 - i * 2;
          const drop = (open ? -27 : -8) + 11 * i;
          d.poly([0, 4 + i * 3, tip + 5, drop - 10, tip, drop, -12, 11 + i * 3, -6, 18 + i * 2],
            d.metal(drop - 8, 27, far ? steel : marble), ink, 1.4);
          d.poly([tip + 1, drop - 2, -7, 7 + i * 3, -14, 9 + i * 3], '#ffffff65', null);
        }
        d.stroke('M-27 -29Q-21 -9 -4 3L1 10', marble[0], 2.2);
      }, far ? 0.72 : 1, 1);
    }
    d.path('M-12 2L-1 -6L14 1L8 20L17 46L-3 49L-21 46L-9 20Z', d.metal(-6, 58, marble));
    d.path('M-8 12Q-2 17 9 11L7 19L-9 20Z', d.metal(12, 8, gold));
    d.stroke('M-6 21L-16 43L-8 40L-2 25L-4 45M5 20L12 42L6 39', marble[3], 2);
    d.stroke('M-1 23L2 45M-10 8Q2 14 12 2', marble[0], 2.4);
    d.at(4, -11, dormant ? 0.3 : -0.1, () => {
      d.oval(-4, -13, 17, 6, null, '#594867', 4);
      d.oval(-4, -13, 17, 6, null, dormant ? marble[1] : '#ffde81', 1.5);
      d.path('M-12 4Q-14 -17 1 -15Q13 -14 12 0L10 8L4 13H-4Z', d.metal(-15, 27, marble));
      d.path('M-13 11Q-17 -13 -4 -16Q8 -20 14 -6L5 -10Q-4 -6 -5 4L-9 15Z', d.metal(-16, 33, steel));
      d.stroke('M0 -2L7 -1L5 2M7 7L3 7', '#3a3049', 1.8);
      d.stroke('M3 1L2 8', light, 1.4);
      if (!dormant) d.glow(4, 0, 10, light);
    });
    for (const side of [1, -1]) {
      const x = side * 11;
      const elbow = dormant ? side * 10 + 4 : charge ? 16 : side * 18;
      const hand = dormant ? 5 + side * 4 : charge ? 28 : side * 22;
      const y = dormant ? -10 : charge ? -15 : wake ? -18 : 19;
      d.limb(x, 2, elbow, 11, 5.3, 4.3, steel);
      d.limb(elbow, 11, hand, y, 4.7, 3.4, marble);
      d.oval(hand, y, 4, 5, d.metal(y - 4, 9, marble), ink, 1.3);
      d.stroke('M' + hand + ' ' + (y - 3) + 'v5m2 -5v4', marble[3], 1);
    }
    d.jewel(0, 16, 4, light);
    if (wake) d.glow(0, 16, 30, light);
  });
}

function mite(d: Ink, frame: number) {
  const puff = frame === 7 || frame === 15;
  const step = [0, 1, 0, -1][frame % 4];
  const y = puff ? -26 : frame === 14 ? -13 : -19 + step * 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const joint = (18 + 6 * i) * side;
      const foot = joint + side * 7 + step * (i % 2 ? 5 : -5);
      const knee = y - 2 + i * 6;
      d.limb(side * 8, y + 1, joint, knee, 4, 2.5, chitin);
      d.limb(joint, knee, foot, -1 - (i % 2 ? 1 : -1) * step * 2, 3, 0.4, obsidian);
    }
  }
  d.at(1, y, frame === 14 ? -0.25 : 0.04 * step, () => {
    d.oval(-1, 0, 18, 14, d.metal(-14, 29, obsidian));
    for (let i = 0; i < 3; i++) d.horn(7 + i * 5, 8, 2.2, 0.25, bone);
    d.path('M-26 -7Q-26 -28 -13 -32Q9 -42 21 -11L26 -7Q12 2 -9 -2Z', d.metal(-36, 39, chitin));
    d.path('M-26 -7Q-5 -13 26 -7Q4 4 -26 -7Z', '#3c3129', ink, 1.4);
    for (let i = -3; i <= 3; i++) {
      const r = i % 2 ? 4.1 : 6;
      const h = -17 - (3 - Math.abs(i)) * 4;
      d.oval(i * 6, h, r, r, d.metal(h - r, r * 2, chitin), '#4c5431', 1);
      d.oval(i * 6 - 1, h - 2, 1.6, 1, '#fffcbd', null);
      if (puff) d.glow(i * 8, h - 8, 12, '#b4ff2f', 0.55);
    }
    for (let i = 0; i < 3; i++) {
      d.oval(4 + 6 * i, 1 + i % 2, 3, 4, '#ff832c');
      d.oval(5 + 6 * i, i % 2, 1, 2, '#ffffc6', null);
    }
  }, puff ? 1.18 : 1);
}

function devourer(d: Ink, frame: number) {
  const casting = frame === 15 || frame === 7;
  const sway = Math.sin(frame * 1.55);
  const y = (casting ? -53 : -42) + sway * 3;
  d.at(0, y, frame === 14 ? -0.36 : 0.05 * sway, () => {
    // A floating crystal reliquary with an iris inside its split shell.
    for (let i = -2; i <= 2; i++) {
      const x = i * 7;
      const tail = 'M' + x + ' 8q' + (10 * sway - i * 4) + ' 15 ' + (i * 9) + ' 24l' + (i * 3 + sway * 5) + ' 8';
      d.stroke(tail, ink, 4);
      d.stroke(tail, amethyst[1], 1.4);
    }
    for (let i = 0; i < 8; i++) {
      d.at(0, 0, i * Math.PI / 4 + (casting ? 0.36 : 0.12 * sway), () => {
        d.poly([-9, -13, -5, -25, 0, casting ? -42 : -34, 7, -26, 9, -14], d.metal(-35, 23, obsidian));
        d.poly([-4, -25, 0, -33, 0, -15], amethyst[1], null);
        d.jewel(0, -23, 3.4, '#f68aff');
      });
    }
    d.oval(0, 0, 22, 21, d.metal(-23, 45, amethyst));
    for (let i = 0; i < 6; i++) {
      d.at(0, 0, i * Math.PI / 3, () => {
        d.path('M-9 -12Q-11 -24 0 -21Q10 -21 7 -9Q1 -14 -2 -12Z', d.metal(-22, 12, amethyst), '#4b174a', 1.3);
      });
    }
    d.path('M-14 0Q1 -19 21 -4Q12 15 -14 0Z', '#fff2c8', ink, 2.8);
    d.oval(8, -1, 7, 8, '#ef359b');
    d.oval(10, -1, 2.3, 6, ink, null);
    d.oval(12, -5, 2, 2, '#ffffff', null);
    if (casting) d.glow(10, -1, 25, '#ef42ed');
  });
}

export function gallerySheet(kind: GalleryKind): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 112 * 18;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = ctx.lineCap = 'round';
  const d = new Ink(ctx);
  const paint = { weeping_statue: guardian, spore_mite: mite, intellect_devourer: devourer }[kind];
  for (let i = 0; i < 18; i++) {
    d.at(i * 112 + 52, 102, 0, () => paint(d, i));
  }
  return canvas;
}
