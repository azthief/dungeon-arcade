import { Ink, bone, gold, ink, steel } from './Ink';

// A two-joint wing. The wrist leads the beat and each membrane trails it.
export function wing(d: Ink, size: number, beat: number, glow: string, ribs = steel, torn = false): void {
  d.at(
    0,
    0,
    beat * 0.12,
    () => {
      d.limb(-3, 3, 21, -23, 8, 5, ribs);
      d.limb(20, -23, 55, -58, 5, 6, ribs);
      d.at(55, -58, beat * 0.28, () => {
        const fan = d.grad(0, 0, 6, 70, ['#181126', glow + '95', '#201531', '#0d0a19']);
        const tips = [
          [58, -22],
          [51, 22],
          [30, 54],
          [3, 75],
          [-30, 82],
        ];
        for (let i = 0; i < tips.length - 1; i++) {
          const [x, y] = tips[i],
            [u, v] = tips[i + 1];
          const mx = (x + u) * 0.36,
            my = (y + v) * 0.31;
          const cut = torn ? `L${mx * 0.44} ${my * 0.44} l3 9` : '';
          d.path(`M0 0 L${x} ${y} Q${mx} ${my} ${mx} ${my + 10} ${cut} L${u} ${v}Z`, fan, '#150c20', 1.5);
          d.poly([1, 3, mx * 0.7, my * 0.72, x * 0.3, y * 0.34], glow + '61', null);
        }
        for (const [x, y] of tips) {
          d.limb(0, 0, x * 0.73, y * 0.7, 3.6, 2.2, ribs);
          d.poly([x * 0.7 - 2, y * 0.7 - 2, x, y, x * 0.67 + 3, y * 0.71 + 2], ribs[1], ink, 1.3);
          d.oval(x * 0.7, y * 0.7, 2.5, 2.2, glow, ink, 1);
        }
        d.horn(-1, 0, -0.68, 0.6, ribs);
        d.jewel(0, 0, 5, glow);
      });
    },
    size
  );
}

export function featherWing(d: Ink, beat: number): void {
  d.at(0, 0, beat * 0.32, () => {
    for (let i = 0; i < 11; i++) {
      const x = 11 + i * 2.7,
        y = -12 - i * 3.2;
      const angle = 1.32 - i * 0.22 + beat * (i - 4) * 0.012;
      d.at(
        x,
        y,
        angle,
        () => {
          const shade =
            i < 4 ? ['#fffef9', '#71b6de', '#4d6699', '#1e153b'] : ['#f7ffff', '#c1eaff', '#679ed5', '#324269'];
          d.path('M-6 -4Q23 -8 41 -3L74 -7Q68 -1 55 4L59 6Q35 13 9 9Z', d.grad(67, -8, -60, 13, shade), ink, 1.6);
          d.stroke('M0 0Q25 4 61 -3', '#496495', 1);
          d.stroke('M35 0L67 -5', '#ffffff', 1.2);
        },
        0.67 + i * 0.03
      );
    }
    d.path(
      'M-9 4Q4 -42 40 -52L57 -61L52 -44L37 -40L44 -37L27 -25L34 -22L9 1Z',
      d.metal(-55, 62, ['#fff9cb', '#d49343', '#425483', '#161833'])
    );
    d.stroke('M-2 -9Q18 -40 50 -51', '#ffe483', 2.4);
    d.jewel(21, -28, 7, '#56faff');
  });
}

export function talons(d: Ink, x: number, y: number, r: number, palette = bone): void {
  d.at(
    x,
    y,
    0,
    () => {
      for (let j = 2; j >= 0; j--)
        d.at(j * 5, -j * 1.4, -0.22 + j * 0.25, () => {
          d.path('M-3 -5Q7 -7 10 4Q6 1 2 1Q-5 0 -3 -5', d.metal(-6, 9, palette), ink, 1.45);
        });
    },
    r
  );
}

export function beastLeg(
  d: Ink,
  x: number,
  y: number,
  reach: number,
  footY: number,
  front: boolean,
  near: boolean,
  colors: string[],
  trim = gold
): void {
  const kneeX = x + (front ? -8 : 14) + reach * 0.51,
    kneeY = (footY + y) * 0.5;
  const ankleX = x + reach + (front ? 3 : -5);
  d.limb(x, y, kneeX, kneeY, front ? 12 : 16, 10, colors);
  d.oval(x, y, front ? 13 : 17, 17, d.metal(y - 20, 35, colors));
  d.limb(kneeX, kneeY, ankleX, footY - 5, 8, 5, colors);
  d.oval(kneeX, kneeY, 9, 8, d.metal(kneeY - 9, 17, trim), ink, 1.6);
  d.jewel(kneeX + 2, kneeY, 4, near ? '#ffc646' : '#ab5477');
  d.oval(ankleX + 3, footY - 5, 12, 6, d.metal(footY - 14, 15, colors));
  talons(d, ankleX + 3, footY - 3, 0.81);
}

export function crown(d: Ink, x: number, y: number, r: number, color: string): void {
  d.at(
    x,
    y,
    0,
    () => {
      d.path(
        'M-17 -17L-8 -8L-7 -21L-3 -11L1 -27L6 -11L11 -21L11 -8L19 -17L13 1L1 5L-12 0Z',
        d.metal(-22, 25, gold),
        ink,
        1.6
      );
      d.stroke('M-12 -4L0 0L14 -4', '#fff2bd', 1.8);
      d.jewel(1, -6, 5, color);
    },
    r
  );
}

export function eclipse(d: Ink, x: number, y: number, r: number, t: number, color: string): void {
  d.at(x, y, t * 0.25, () => {
    d.glow(0, 0, r * 1.6, color, 0.7);
    d.oval(0, 0, r, r, '#100916', color, 3);
    d.oval(0, 0, r + 5, r + 5, null, '#ffe9b6', 1.1);
    for (let i = 0; i < 24; i++)
      d.at(0, 0, (i * Math.PI) / 12, () => {
        const h = (i % 3 === 0 ? 17 : 6) + 3 * Math.sin(i + t * 5);
        d.poly([-3, -r - 6, 0, -r - 6 - h, 3, -r - 6], i % 3 ? color : '#ffdb8c', null);
        d.poly([-2, -r + 1, 0, -r + 7, 2, -r + 1], color, null);
      });
  });
}
