import { Ink, ink, gold, bone, obsidian } from './Ink';
import { crown, eclipse, talons, wing } from './Anatomy';
import type { BossPose } from './Pose';

const abyss = ['#e9a8cb', '#784174', '#351539', '#180d25'];
const ember = ['#fff6b5', '#ed6749', '#ae113a', '#410e2e'];

export function malakor(d: Ink, p: BossPose): void {
  const { t, state } = p;
  const windup = state.endsWith('_windup') || state === 'phase2_roar';
  const dash = state === 'charge_dash';
  const color = windup ? '#ffab21' : '#ff3722';
  d.at(-5, -90, dash ? -1.15 : -0.16, () => {
    d.glow(0, -12, 81, color, 0.6);
    for (let i = -3; i <= 3; i++) {
      const height = 1.2 + 0.34 * Math.cos(t * 8 + i) + (windup ? 0.6 : 0);
      const x = i * 11;
      d.at(x, 13 + Math.abs(i) * 4, i * 0.2, () => d.flame(0, 0, height, t + i, color));
    }
  });
  for (let i = 0; i < 14; i++) {
    const k = (t * 0.95 + i * 0.17) % 1;
    const x = (34 + Math.cos(t * 3 + i) * 23) * (i % 2 ? 1 : -1);
    d.at(x - k * (dash ? 85 : 10), -36 - k * 146, -0.3, () => {
      d.c.globalAlpha *= Math.sin(k * Math.PI);
      d.glow(0, 0, 7, color);
      d.poly([-1, 3, 0, -5, 2, 1], '#ffcf6e', null);
    });
  }
}

export function ashvael(d: Ink, p: BossPose): void {
  const { state, t } = p;
  const awakened = p.kind === 'archdemon';
  const cast = state.includes('cast') || state.includes('nova') || state.includes('beam') || state === 'wave3_windup';
  const coil = state === 'combo_windup' || state === 'chain_dash_windup';
  const dash = state === 'chain_dash_rush';
  const attack = state.startsWith('combo_hit') || dash || state === 'teleport_ambush';
  const color = p.phase === 3 ? '#ff2859' : '#c157ff';
  const breath = Math.sin(t * 4) * 3;
  const y = (awakened ? -129 : -119) + breath + (coil ? 11 : 0);
  d.glow(0, y, 100, color, p.phase === 3 ? 0.52 : 0.34);
  eclipse(d, 0, y - (awakened ? 44 : 28), awakened ? 61 : 41, t, color);
  d.at(0, y, 0, () =>
    d.pair(() => {
      d.at(0, 3, coil ? -0.24 : dash ? 0.45 : 0.02, () =>
        wing(d, awakened ? 1.46 : 1.21, Math.sin(t * 4.7) * 0.74, color, abyss, true)
      );
    })
  );
  d.at(
    -4,
    -50,
    0.2 * Math.sin(t * 3),
    () => {
      d.path(
        'M0 -10C-97 7 -72 71 -126 -8L-144 -2L-132 -29L-113 -15L-122 -12C-84 37 -79 -28 0 -22Z',
        d.metal(-23, 57, abyss)
      );
      d.stroke('M-123 -7Q-106 25 -79 2Q-50 -15 -28 -12', color);
    },
    awakened ? 1 : 0.82
  );
  if (!awakened) return;
  d.at(0, -68, 0, () =>
    d.pair((side) => {
      d.path('M0 -51Q51 -35 60 7L81 52L53 36L60 61L27 40L17 62L0 10Z', d.metal(-52, 111, ember));
      const x = side === 1 ? 32 : 43;
      d.limb(8, -5, x, 22, 16, 13, abyss);
      d.limb(x, 21, x - 4, 55, 13, 9, obsidian);
      d.at(x, 28, 0, () => {
        d.path('M-13 -7L-2 -19L18 -11L9 9L7 28L-3 33L-11 28Z', d.metal(-17, 52, abyss));
        d.poly([-13, -8, 0, 1, 17, -11, 6, 7, 0, 13], d.metal(-9, 23, gold));
      });
      talons(d, x - 3, 62, 1.32);
    })
  );
  d.at(coil ? -12 : dash ? 18 : 0, y, coil ? -0.12 : dash ? 0.23 : 0, () => {
    d.path(
      'M-39 -8L-22 -23L0 -15L21 -24L43 -6L23 41L17 65L0 81L-22 62L-27 27Z',
      d.metal(-19, 99, obsidian),
      ink,
      3
    );
    d.pair((side) => {
      const raised = cast || state === 'phase_roar' || (coil && side === 1);
      const reach = attack && side === 1;
      const ex = reach ? 77 : 56,
        ey = raised ? -9 : reach ? 12 : 37;
      const x = reach ? 117 : raised ? 91 : 68 + Math.cos(t * 4 + side) * 4;
      const wristY = raised ? -37 : reach ? 9 : 69;
      d.limb(35, 0, ex, ey, 17, 13, abyss);
      d.limb(ex, ey, x, wristY, 17, 13, obsidian);
      d.at(x, wristY, raised ? -2.56 : reach ? -1.48 : -0.17, () => {
        d.path('M-20 -31L-7 -21L17 -41L17 -6L9 6L-14 6Z', d.metal(-35, 43, abyss));
        d.path('M-17 -20L-2 -11L17 -24L13 -13L-2 -5L-16 -11Z', d.metal(-21, 16, gold));
        d.jewel(-1, -13, 6, color);
        d.oval(0, 7, 15, 12, d.metal(-4, 22, abyss));
        for (let j = -1; j <= 2; j++)
          d.at(j * 7 - 3, 12, -j * 0.26 + 0.16, () => {
            d.path('M-5 0Q-3 14 4 22Q-14 14 -11 1Z', d.metal(0, 22, bone), ink, 1.6);
          });
        if (raised || reach) d.glow(0, 16, 39, color);
        if (raised && coil) d.glow(0, 23, 24 + 6 * Math.sin(t * 20), '#ffb637', 0.92);
      });
      d.at(38, -2, 0, () => {
        d.flame(2, -6, 1.32, t + side, color);
        d.path('M-22 -1L-10 -18L9 -13L29 -30L21 -5L35 -10L17 16L2 20L-16 9Z', d.metal(-22, 44, abyss));
        d.path('M-17 7L4 14L24 5L6 22L-13 14Z', d.metal(6, 14, gold));
        d.jewel(7, -3, 7, color);
      });
      for (let i = 0; i < 4; i++)
        d.at(
          1,
          22 + i * 12,
          0,
          () => {
            d.path('M0 5L23 -8L19 6L3 13L-1 10Z', d.metal(-6, 21, abyss));
            d.stroke('M4 7L16 0', color, 1.5);
          },
          1 - i * 0.085,
          1
        );
      d.path('M2 3L27 -15L39 -2L29 19L9 24Z', d.metal(-16, 41, abyss));
      d.stroke('M4 6L28 -9L36 -5M9 24L28 18', '#ffba76', 2);
      d.poly([0, 55, 27, 41, 22, 60, 0, 75], d.metal(47, 29, gold));
    });
    d.jewel(0, 62, 10, '#e62a53');
    d.jewel(0, 14, 14, color);
    d.glow(0, 14, 24 + 4 * Math.sin(t * 7), color, 0.6);
    d.at(3, -36 + breath * 0.45, attack ? 0.15 : 0, () => {
      d.pair(() => {
        d.horn(13, 0, 0.58, 1.13, ember);
        d.horn(11, -8, -0.02, 1.32, bone);
      });
      d.path('M-21 -15L-4 -22L19 -17L23 -2L12 15L6 27L-4 25L-12 13L-20 9Z', d.metal(-21, 49, bone));
      d.pair(() => {
        d.poly([0, 3, 18, -5, 12, 8, 4, 11], ink);
        d.poly([2, 5, 14, 0, 9, 7], color, null);
        d.glow(8, 4, 9, color);
        d.poly([3, 16, 9, 12, 8, 21], bone[0], ink, 1);
      });
      d.poly([-21, -3, -28, -23, 0, -14, 25, -23, 20, -6, 0, 4], d.metal(-20, 25, abyss));
      crown(d, 0, -9, 1.3, color);
    });
  });
}
