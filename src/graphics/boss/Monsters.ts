import { VESPER_BREATH, VESPER_SCALE } from '../../data/vesper';
import { Ink, ink, steel, bone, obsidian, gold } from './Ink';
import { crown, talons, wing } from './Anatomy';
import { vesperWingStroke } from './BossFrames';
import type { BossPose } from './Pose';

const blood = ['#ffd09e', '#dc3844', '#8a1334', '#330e28'];

function iris(d: Ink, x: number, y: number, r: number, color: string): void {
  d.at(
    x,
    y,
    0,
    () => {
      d.oval(0, 0, 15, 16, d.metal(-15, 31, ['#ffffff', color, '#271642']), ink);
      for (let i = 0; i < 12; i++)
        d.at(0, 0, (i * Math.PI) / 6, () => d.poly([-2, 13, 0, 6, 1, 14], '#37124589', null));
      d.glow(0, 0, 20, color, 0.62);
      d.path('M0 -15Q-10 0 0 15Q9 -1 0 -15', '#160b28', ink, 1.1);
      d.oval(-5, -7, 4, 3, '#fff', null);
      d.oval(5, 7, 1.6, 2, '#fffdce', null);
    },
    r / 16
  );
}

export function ossian(d: Ink, p: Extract<BossPose, { kind: 'ossian' }>): void {
  const { t, state, lookX, lookY } = p;
  const casting = state.startsWith('petrify');
  const color = casting ? '#ffb629' : p.phase === 2 ? '#d87aff' : '#37e7ef';
  const hide = ['#dfadff', '#775393', '#422456', '#1e122f'];
  d.at(0, -52, 0, () => {
    d.glow(3, -9, 86, color, 0.5);
    for (let i = 0; i < 6; i++) {
      const sway = Math.sin(t * 3 + i);
      d.at(0, 0, (i - 2.5) * 0.55 + 0.08 * sway, () => {
        const x = 7 * sway,
          y = -78 - 10 * (i % 2) + 5 * Math.sin(t * 5 + i);
        const curve = `M0 -27C-32 -52 25 -55 ${x} ${y}`;
        d.stroke(curve, ink, 13);
        d.stroke(curve, hide[1], 9);
        d.stroke(curve, '#e0acf4', 2);
        d.oval(x, y, 13, 12, d.metal(y - 12, 22, bone));
        d.oval(x + 1, y, 10, 9, ink);
        d.at(x + 1, y, -(i - 2.5) * 0.55, () => iris(d, 1, 0, 8, color));
        d.poly(
          [x - 12, y - 3, x - 7, y - 16, x - 1, y - 10, x + 7, y - 17, x + 12, y - 4, x, y - 8],
          d.metal(y - 17, 12, gold)
        );
        if (state.startsWith('barrage')) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 18 + i);
          d.glow(x, y, 20 + 7 * pulse, color, 0.85);
          d.oval(x + 2, y, 2 + 2 * pulse, 5, '#f6ffff', null);
        }
      });
    }
    d.oval(0, 0, 51, 46, d.metal(-48, 88, hide), ink, 3);
    d.pair(() => {
      for (let i = 0; i < 3; i++)
        d.at(34, -28 + i * 18, i * 0.27, () => {
          d.path('M0 -11L20 -15L12 -6L24 2L10 5L4 15L-8 5Z', d.metal(-16, 29, bone));
          d.stroke('M0 -7L16 -12M7 4L15 2', '#fffbdd', 1.4);
        });
    });
    const jaw = state.includes('roar') ? 11 : 3 + Math.cos(t * 5) * 2;
    d.at(7, 24, 0, () => {
      d.oval(0, 1, 32, 13 + jaw, ink);
      d.oval(0, 6, 17, 5 + jaw, '#7f143e', null);
      d.at(0, jaw, 0, () => {
        d.path('M-34 -4Q0 20 34 -3L27 13L10 18L3 24L-9 18L-27 13Z', d.metal(0, 23, bone));
        for (let x = -24; x <= 24; x += 8)
          d.poly([x - 4, 9 - (x * x) / 90, x, 1 - (x * x) / 66, x + 4, 8 - (x * x) / 90], '#ffecbe', ink, 1);
      });
      for (let x = -27; x <= 27; x += 9)
        d.poly([x - 5, -7, x + 1, 3 + (Math.abs(x) > 16 ? 8 : 0) - (x * x) / 100, x + 5, -8], bone[0], ink, 1.2);
    });
    d.path('M-38 -5Q-34 -37 8 -35Q44 -34 47 -9Q41 22 9 23Q-30 22 -38 -5Z', d.metal(-36, 61, gold), ink, 3);
    d.path('M-31 -5Q6 -49 42 -9Q17 35 -31 -5Z', d.metal(-29, 47, ['#a57aa6', '#fffbd2', '#cb91af']), ink, 3);
    iris(d, 7 + lookX * 12, -4 + lookY * 4, casting ? 19 : 17, color);
    d.path(
      'M-40 -30L-36 -46L-3 -34L18 -43L37 -37L52 -43L42 -18Q29 -27 16 -26L5 -18Q-12 -33 -40 -30Z',
      d.metal(-46, 27, bone)
    );
    d.jewel(5, -32, 8, color);
    if (state.startsWith('eyebeam') || casting) d.glow(20, -2, 35 + 3 * Math.sin(t * 14), color, 0.82);
    if (p.barrier > 0) {
      d.c.globalAlpha *= p.barrier;
      for (let i = 0; i < 6; i++)
        d.at(0, 0, (i * Math.PI) / 3 + t, () => {
          d.stroke('M-37 -64L37 -64', '#f2e3ff', 2.5);
          d.jewel(0, -64, 5, color);
        });
    }
  });
}

export function arachne(d: Ink, p: Extract<BossPose, { kind: 'arachne' }>): void {
  const { t, state } = p;
  const dive = state.startsWith('dive');
  const brace = state === 'dash_windup';
  const spit = state === 'wave_windup';
  const y = (brace ? -28 : spit ? -52 : -40) + Math.sin(t * 5) * 3;
  d.at(0, y, dive ? -0.14 : 0, () => {
    d.glow(0, -16, 75, '#e51543', 0.34);
    const legs = (front: boolean) =>
      d.pair((side) => {
        for (let i = front ? 2 : 0; i < (front ? 4 : 2); i++) {
          const a = t * (p.moving ? 11 : 3) + side * i * 2;
          const lift = p.moving ? Math.max(0, Math.sin(a)) * 13 : 0;
          const kx = 53 + i * 11 + 4 * Math.sin(a),
            ky = -63 + i * 17 + 3 * Math.cos(a);
          const fx = 45 + i * 20 + (brace ? 14 : p.moving ? Math.cos(a) * 10 : 0),
            fy = -y - lift - (3 - i) * 4;
          d.limb(9, 0, kx, ky, 9 - i, 5, blood);
          d.at(kx, ky, dive ? 0.32 : spit && front ? -0.44 : 0, () => {
            const h = fy - ky,
              w = fx - kx;
            d.path(`M-7 1Q${w * 0.9} 18 ${w} ${h} Q${w + 11} ${h * 0.22} 3 -8Z`, d.metal(-6, h, obsidian));
            d.poly([4, -5, w + 5, h * 0.36, w, h, w - 2, h * 0.34], d.metal(0, h, steel), ink, 1.2);
            d.poly([-9, 0, -4, -13, 6, -21, 5, -9, 12, -6, 4, 9, -6, 4], d.metal(-18, 24, blood));
            d.jewel(1, -5, 4, '#ff5522');
          });
        }
      });
    legs(false);
    d.at(-10, -24, Math.sin(t * 4) * 0.07, () => {
      d.oval(0, 0, 47, 44, d.metal(-46, 85, blood), ink, 3);
      d.pair(() => {
        d.path('M2 -43Q45 -41 49 -4L39 13L35 2L21 20L17 3L10 -1L22 -19Z', d.metal(-43, 63, obsidian));
        d.stroke('M5 -42L26 -23L19 -11L43 -26', '#ffab7c', 1.8);
        d.poly([2, -34, 14, -20, 0, -7, -1, -14], '#ff6234', null);
      });
      d.jewel(0, -20, 11, '#ff192f');
      crown(d, 0, -40, 0.84, '#ff3a41');
    });
    legs(true);
    d.at(14, 1, 0, () => {
      d.path('M-37 0L-24 -22L-10 -19L0 -24L13 -16L34 -21L39 1L23 21L0 29L-25 20Z', d.metal(-24, 55, obsidian));
      d.pair(() => {
        d.path('M5 12Q35 9 16 40Q29 37 35 24L31 10L18 6Z', d.metal(7, 30, blood));
        d.at(11, 12, 0.2 * Math.sin(t * 7), () => {
          d.path('M-7 2Q-7 21 -12 24Q10 20 5 0Z', d.metal(1, 24, bone));
        });
        for (const [x, dy, r] of [
          [10, 2, 6],
          [21, -5, 4],
          [29, -10, 2.7],
        ]) {
          d.oval(x, dy, r, r, '#ff4334', ink, 1.7);
          d.glow(x, dy, 13, '#ff0736', 0.8);
          d.oval(x - 1, dy - 1, r * 0.5, r * 0.7, '#fff4aa', null);
        }
      });
      d.jewel(0, -11, 6, '#ff1d2f');
      if (brace || dive) d.glow(13, 0, 28 + 6 * Math.sin(t * 22), '#ff4121', 0.9);
      if (spit) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 18);
        d.glow(12, 24, 27 + 7 * pulse, '#8eff39', 0.95);
        d.oval(12, 24, 6 + 2 * pulse, 7 + 3 * pulse, '#e8ffac', '#90fb38');
      }
    });
  });
}

const frost = ['#f8fff7', '#b2dfef', '#5b80a6', '#302248'];

export function vesper(d: Ink, p: Extract<BossPose, { kind: 'vesper' }>): void {
  const { state, t } = p;
  const glow = p.phase === 2 ? '#ba7aff' : '#36dfff';
  const stroke = vesperWingStroke(p);
  const sweep = stroke === undefined ? 0 : stroke - 0.2;
  const anchored = state === 'breath_fire' || stroke !== undefined;
  const rest = state === 'landed_recover',
    rush = state === 'swoop_rush' || state === 'wing_rush';
  const breath = state.startsWith('breath') || stroke !== undefined,
    roar = breath || state === 'phase2_roar';
  const rise = state === 'swoop_rise';
  const tailLift = state === 'tail_windup';
  const flap = rest ? 0.8 : rush ? -0.55 : rise || state === 'wing_windup' ? 1 :
    stroke !== undefined ? 2 * stroke - 1 : Math.sin(t * (state === 'wing_buffet' ? 18 : 7.5));
  const y = rest ? -39 : anchored ? -58 : -58 + Math.sin(t * 5) * 3;
  d.at(0, y, 0, () => {
    d.at(6, -20, -0.29 + sweep, () => wing(d, 1.08, flap, glow, frost, true));
    let x = -30,
      dy = 3;
    for (let i = 0; i < 10; i++) {
      const tx = x - 12;
      const ty = tailLift
        ? -i * i * 1.36 + 4 * Math.sin(t * 16)
        : state === 'tail_slam'
          ? i * 4
          : 12 + Math.sin(i * 0.47 - t * 4) * i * 2.4 - i * i * 0.54;
      d.limb(x, dy, tx, ty, 12 - i, 10 - i, frost);
      d.poly([x + 7, dy - 6, x - 8, dy - 22 + i, x - 4, dy - 3], i % 2 ? glow : frost[1], ink, 1.4);
      x = tx;
      dy = ty;
    }
    d.jewel(x - 2, dy, 7, glow);
    if (tailLift) {
      d.glow(x, dy, 30 + 7 * Math.sin(t * 19), glow, 1);
      d.stroke('M-107 -70L-126 -81L-122 -74L-151 -110', '#e9fbff', 2);
    }
    d.at(-15, -19, rest ? -0.5 : 0.02 - sweep, () => wing(d, rest ? 1 : 1.4, flap, glow, frost, true), -1, 1);
    d.oval(-5, 0, 50, 30, d.metal(-28, 58, obsidian));
    d.glow(-5, -5, 48, glow);
    for (let i = -2; i <= 2; i++)
      d.at(i * 14 - 8, 0, i * 0.07, () => {
        d.path('M-5 -22L-9 -35L1 -30L4 -23Q16 1 3 25Q8 -3 -5 -22Z', d.metal(-30, 57, frost));
        d.stroke('M1 -19L5 -8', frost[0]);
      });
    d.jewel(11, -1, 12, glow);
    for (const side of [-1, 1]) {
      const ex = side * (rush ? 42 : 24) - 4,
        ey = rest ? 23 : 35 + 5 * Math.sin(t * 4 + side);
      d.limb(side * 22, 8, ex, ey, 8, 5, frost);
      talons(d, ex, ey + 2, 0.95);
    }
    const hx = rush || rise ? 72 : anchored ? 50 : 56,
      hy = rest ? 1 : anchored ? -23 : breath ? -20 : -29 + Math.cos(t * 4.5) * 4;
    // The body origin already includes y. Pivot the neck in art space.
    d.c.save();
    const { pivotX, pivotY, mouthX, mouthY } = VESPER_BREATH;
    d.c.translate(pivotX, pivotY - y);
    d.c.rotate(p.neckAngle ?? 0);
    d.c.translate(-pivotX, y - pivotY);
    d.limb(21, -5, 30, -29, 16, 14, frost);
    d.limb(30, -29, hx, hy, 13, 11, frost);
    d.at(hx, hy, rise ? 0.62 : breath ? 0.08 : rush ? -0.27 : 0, () => {
      for (let i = 0; i < 3; i++) d.horn(-10, -9 + i * 6, -1.43 - i * 0.36, 1.1 - i * 0.22, frost);
      d.at(1, 8, roar ? 0.6 : 0.11 + 0.08 * Math.sin(t * 5), () => {
        d.path('M-10 -7Q4 2 38 -1L32 8L8 13L-13 6Z', d.metal(-4, 17, frost));
        for (let i = 0; i < 3; i++) d.poly([9 + i * 9, 3, 14 + i * 9, -6, 15 + i * 9, 3], bone[0], ink, 1.1);
      });
      d.path(
        'M-19 -13L-24 -30L-3 -21L10 -26L17 -11L36 -6L42 -13L42 3L32 9L10 6L1 14L-12 7L-23 13L-15 -2Z',
        d.metal(-24, 38, frost),
        ink,
        2.5
      );
      d.poly([-8, -11, 11, -6, 6, 0, -3, -3], glow);
      d.path('M27 -1L36 -3L31 2Z', ink);
      for (let i = 0; i < 3; i++)
        d.poly([11 + i * 9, 6, 15 + i * 9, i === 2 ? 19 : 13, 18 + i * 9, 6], bone[0], ink, 1.1);
      d.glow(2, -6, 14, glow);
      if (roar && !anchored) d.glow(24, 15, 32, glow, 0.94);
      if (state === 'breath_windup') {
        // Condensing sparks are confined to the open jaws.
        d.at(38, 16, t * 5, () => {
          for (let i = 0; i < 6; i++) {
            const r = 8 + 19 * ((i * 0.42 + t * 3) % 1);
            d.at(0, 0, i * Math.PI / 3, () => d.poly([3, 0, r, -1, r - 3, 2], frost[0], null));
          }
        });
        d.glow(38, 16, 23, glow, 0.94);
        d.oval(38, 16, 6, 6, frost[0], null);
      }
    });
    if (anchored) d.glow(mouthX / VESPER_SCALE, -mouthY / VESPER_SCALE - y, 32, glow, 0.94);
    d.c.restore();
    if (state === 'storm_call' || state === 'wing_buffet') {
      d.stroke('M-94 -47L-47 -63L-56 -41L-23 -57L-27 -26L8 -9L40 -31L39 -73L69 -59L93 -101', glow, 2);
    }
  });
}

const scarlet = ['#ffd8ad', '#e02828', '#831122', '#2b0612'];

export function crimsonDragon(d: Ink, p: BossPose): void {
  const { state, t } = p;
  const phase2 = p.phase >= 2;
  const glow = phase2 ? '#ff6a1f' : '#ff3b22';
  const rest = state === 'landed_recover';
  const rush = state === 'swoop_rush';
  const breath = state.startsWith('breath');
  const roar = breath || state === 'phase2_roar' || state === 'meteor_roar';
  const rise = state === 'swoop_rise';
  const tailLift = state === 'tail_windup';
  const flap = rest
    ? 0.72
    : rush
      ? -0.58
      : rise || state === 'wing_windup'
        ? 1.05
        : state === 'wing_flap'
          ? -1.05
          : Math.sin(t * (state === 'wing_buffet' || phase2 ? 12 : 6.8));
  const y = rest ? -42 : -62 + Math.sin(t * 4.6) * 3.5;

  d.at(0, y, 0, () => {
    d.glow(-6, -12, phase2 ? 112 : 84, glow, phase2 ? 0.52 : 0.34);
    d.at(8, -22, -0.25, () => wing(d, 1.24, flap, glow, scarlet, true));

    // Sweeping plated tail
    let x = -34;
    let dy = 6;
    for (let i = 0; i < 10; i++) {
      const tx = x - 13;
      const ty = tailLift
        ? -i * i * 1.32 + 4 * Math.sin(t * 16)
        : state === 'tail_slam'
          ? i * 4.2
          : 12 + Math.sin(i * 0.45 - t * 4.4) * i * 2.2 - i * i * 0.48;
      d.limb(x, dy, tx, ty, 13 - i, 10 - i, scarlet);
      d.poly([x + 6, dy - 6, x - 9, dy - 22 + i, x - 3, dy - 2], i % 2 ? '#ffbd52' : scarlet[1], ink, 1.4);
      x = tx;
      dy = ty;
    }
    d.poly([x - 16, dy - 10, x + 2, dy, x - 14, dy + 10], '#ffcf6b', ink, 1.6);

    // Near wing
    d.at(-16, -21, rest ? -0.45 : 0.05, () => wing(d, rest ? 1.12 : 1.54, flap, glow, scarlet, true), -1, 1);

    // Muscular dragon torso + golden belly plates + molten heart gem
    d.oval(-4, 2, 56, 34, d.metal(-30, 62, scarlet), ink, 2.8);
    for (let i = -2; i <= 2; i++) {
      d.at(i * 14 - 4, 15, i * 0.05, () => {
        d.path('M-11 -6Q0 9 11 -6L8 7Q0 16 -8 7Z', d.metal(-6, 20, gold), ink, 1.4);
      });
    }
    d.jewel(14, 0, phase2 ? 14 : 11, glow);
    d.glow(14, 0, phase2 ? 32 : 20, '#ffae38', phase2 ? 0.85 : 0.52);

    // Claws
    for (const side of [-1, 1]) {
      const ex = side * (rush ? 46 : 26) - 2;
      const ey = rest ? 25 : 37 + 5 * Math.sin(t * 4.2 + side);
      d.limb(side * 22, 10, ex, ey, 10, 6, scarlet);
      talons(d, ex, ey + 2, 1.08);
    }

    // Articulated neck & horned scarlet dragon skull
    const hx = rush || rise ? 78 : 62;
    const hy = rest ? -2 : breath ? -21 : -32 + Math.cos(t * 4.5) * 4;
    d.limb(22, -6, 34, -31, 18, 15, scarlet);
    d.limb(34, -31, hx, hy, 15, 12, scarlet);
    d.at(hx, hy, rise ? 0.52 : breath ? 0.06 : rush ? -0.24 : 0, () => {
      for (let i = 0; i < 3; i++) d.horn(-10, -10 + i * 5.5, -1.4 - i * 0.34, 1.25 - i * 0.22, gold);
      d.at(2, 9, roar ? 0.62 : 0.1 + 0.07 * Math.sin(t * 5), () => {
        d.path('M-11 -7Q6 3 41 -1L35 9L9 14L-14 6Z', d.metal(-4, 18, scarlet), ink, 1.6);
        for (let i = 0; i < 3; i++) d.poly([10 + i * 9, 3, 15 + i * 9, -6, 16 + i * 9, 3], '#fff2d0', ink, 1.1);
      });
      d.path(
        'M-21 -14L-27 -32L-4 -22L12 -28L20 -12L40 -7L46 -14L46 4L35 10L12 7L2 15L-13 8L-25 14L-16 -2Z',
        d.metal(-26, 40, scarlet),
        ink,
        2.5
      );
      d.poly([-8, -11, 12, -6, 7, 0, -4, -3], '#ffe459');
      d.glow(4, -6, 15, glow, 0.8);
      for (let i = 0; i < 3; i++) {
        d.poly([12 + i * 9, 6, 16 + i * 9, i === 2 ? 20 : 14, 19 + i * 9, 6], '#fff2d0', ink, 1.1);
      }
      if (roar) d.glow(28, 16, 36, '#ff6d1f', 0.94);
      if (state === 'breath_windup') {
        d.glow(42, 16, 28 + 6 * Math.sin(t * 18), '#ffae38', 0.95);
        d.oval(42, 16, 8, 8, '#fff7cf', null);
      }
    });
  });
}
