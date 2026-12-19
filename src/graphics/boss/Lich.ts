import { crown } from './Anatomy';
import { Ink, bone, gold, ink } from './Ink';
import type { BossPose } from './Pose';

const velvet = ['#b4a3ff', '#674896', '#31184e', '#170d25'];
const brass = ['#fff3bc', '#ce9f60', '#80504a', '#45233d'];

function skull(d: Ink, color: string, chanting: number): void {
  d.path('M-19 -4Q-17 -23 2 -22Q23 -22 19 0L21 8L14 12L11 18H-7L-13 10L-18 8Z', d.metal(-21, 36, bone));
  d.at(2, 14 + chanting, 0, () => {
    d.path('M-14 -3L-9 1H10L13 -4L12 6L4 10L-8 8Z', d.metal(0, 9, bone));
    d.stroke('M-5 1V5M0 1V6M5 1V5', bone[3], 1);
  });
  d.path('M-15 -6L0 -1Q-1 10 -12 6Z M7 -1L18 -6L16 5Q10 9 7 -1 M4 4L1 11H7Z', ink);
  d.path('M-18 -10L1 -4L4 0L-13 -4Z M7 -4L19 -10L18 -6L7 -1Z', d.metal(-10, 10, bone), bone[3], 1.1);
  d.stroke('M-16 2L-13 9L-5 10L-7 13M18 3L16 8L11 9L13 13', bone[0], 1.3);
  for (const x of [-6, 13]) {
    d.glow(x, 2, 10, color, 0.95);
    d.oval(x, 2, 3.1, 1.8, '#ffffdf', color, 1.5);
  }
  d.stroke('M-6 13V17 M-1 12V17 M4 13V17 M9 12V17 M-11 -14L-6 -11L-9 -6', bone[3], 1.15);
}

export function lichAura(d: Ink, p: BossPose) {
  const { t, state, windup = 0 } = p;
  const raising = state === 'raise_dead';
  const color = raising ? '#76ffb6' : state === 'grave_curse' ? '#ff62b1' : p.phase === 2 ? '#ca6cff' : '#40fbd5';
  const lift = state === 'phase2_roar' ? 1 : windup;
  const bob = Math.sin(t * 3.2);

  d.glow(-3, -83, 110, color, 0.32 + 0.25 * lift);
  for (let i = 0; i < 14; i++) {
    const rise = (0.48 * t + 0.391 * i) % 1;
    const x = (i % 2 ? 1 : -1) * (58 + 15 * Math.sin(2 * t + 7 * i));
    d.at(x, -13 - 149 * rise, 0, () => {
      d.c.globalAlpha *= Math.sin(rise * Math.PI);
      d.glow(0, 0, 7, color);
      d.oval(0, 0, 0.8, 1.8, '#ffffe0', null);
    });
  }
  d.at(0, -8, 0, () => {
    d.oval(0, 0, 55, 9, '#180e32aa', color, 1);
    for (let i = 0; i < 9; i++) {
      const angle = t * 1.5 + i * Math.PI * 2 / 9;
      d.flame(Math.cos(angle) * 50, Math.sin(angle) * 8, 0.45 + lift * 0.4, t + i, color);
    }
  });
  return { raising, color, lift, bob };
}

export function lich(d: Ink, p: BossPose): void {
  const { t } = p;
  const { raising, color, lift, bob } = lichAura(d, p);
  d.at(0, -5 + bob * 3 - lift * 7, 0, () => {
    const robe = d.metal(-135, 116, velvet);
    d.at(-2, -127, -t * 0.6, () => {
      d.oval(0, 0, 49, 49, '#1b133a99', color, 1.4);
      d.oval(0, 0, 45, 45, null, brass[1], 1.2);
      for (let i = 0; i < 12; i++) d.at(0, 0, i * Math.PI / 6, () => {
        d.poly([-3, -47, 0, -54, 3, -47, 0, -42], brass[0], brass[2], 0.9);
      });
    });
    // A torn mantle trails beneath the floating rib cage.
    d.path('M-32 -115L-57 -145Q-28 -136 0 -115L47 -137L33 -108Q35 -54 58 -13L43 -22L45 -6L28 -15L16 -2L-1 -11L-18 -1L-23 -18L-51 -5L-43 -26L-72 -13Q-43 -51 -32 -115Z', robe, ink, 3);
    d.pair(() => {
      d.at(0, -93, 0.045 * bob, () => {
        d.path('M9 0L27 10Q31 58 49 80L32 73L25 87L21 72L12 76Z', d.metal(20, 69, velvet), brass[1], 1.6);
        d.path('M14 4L25 12Q29 50 43 74Q25 59 14 4Z', '#180c30aa', null);
        d.stroke('M12 4Q16 42 24 71L25 79L30 69L40 74M27 17Q26 34 38 59', velvet[0], 1.2);
        for (let i = 0; i < 5; i++) d.at(20 + i * 2, 20 + i * 8, -0.24, () => {
          d.poly([-2, 0, 0, -3, 2, 0, 0, 3], i % 2 ? color : brass[0], brass[3], 0.65);
        });
        d.stroke('M15 15Q22 51 29 67L33 62L38 69', brass[0], 1.3);
      });
      d.path('M13 -117L51 -126L56 -106L37 -93L14 -98Z', d.metal(-124, 28, brass));
      d.path('M20 -108L50 -120L63 -115L48 -112L57 -107L38 -99L18 -102Z', d.metal(-116, 14, brass), ink, 1.3);
      d.horn(37, -117, 0.13, 0.75);
      d.jewel(41, -108, 7, color);
    });
    d.path('M-23 -102Q0 -113 23 -102L14 -57H-14Z', ink);
    d.pair(() => {
      for (let i = 0; i < 4; i++) {
        d.at(0, -98 + i * 8, 0, () => d.path('M2 0Q19 -7 24 3L16 0Q13 4 2 5Z', d.metal(-2, 8, bone), ink, 1.3));
      }
    });
    d.jewel(2, -89, 10, color);
    d.path('M-18 -62H18L3 -13Z', d.metal(-60, 44, velvet), brass[1]);
    d.stroke('M-11 -55L2 -23L11 -55L1 -46Z M1 -46V-32', brass[0], 1.2);
    d.pair(() => {
      d.stroke('M2 -59Q17 -42 26 -79M2 -59Q19 -33 31 -70', brass[2], 2.4);
      d.stroke('M2 -60Q17 -43 26 -80M2 -60Q19 -34 31 -71', brass[0], 1);
      d.jewel(19, -48, 3.5, color);
    });
    d.jewel(1, -59, 7, color);
    d.at(4, -133, 0.06 * bob, () => {
      d.path('M-29 25L-24 -18Q0 -53 24 -18L28 26L15 12H-13Z', d.metal(-33, 45, velvet), brass[1]);
      skull(d, color, lift * (3 + 2 * Math.sin(t * 14)));
      crown(d, 2, -13, 1.22, color);
    });

    // The staff rises first. The free hand opens towards the targeted lane.
    d.at(-39, -97, lift * 0.54, () => {
      d.limb(0, 0, -30, 30, 10, 6, velvet);
      d.at(-30, 28, -0.08 - lift * 0.4, () => {
        d.limb(0, 61, 0, -72, 3.2, 4.2, gold);
        for (let i = -4; i <= 4; i++) {
          d.at(0, i * 12 - 5, -0.25, () => d.oval(0, 0, 4.7, 2.1, brass[1], brass[3], 1.3));
        }
        d.pair(() => d.horn(2, -70, -0.22, 0.8, brass));
        d.flame(0, -80, 0.68 + lift * 0.28, t, color);
        d.jewel(0, -80, 10, color);
        for (let i = -1; i <= 1; i++) d.limb(-6, i * 5, 5, i * 5 + 1, 2.7, 2.5, bone);
      });
    });
    d.at(36, -99, 0.52 - lift * 1.02, () => {
      d.path('M-8 -8L23 -5L27 -11L32 12L15 45L16 20L4 26Z', d.metal(-9, 40, velvet), brass[1]);
      d.stroke('M2 -2L9 18L21 8L19 29L27 11L24 -4L16 1L7 1', brass[0], 1.2);
      d.jewel(15, 6, 4, color);
      d.limb(25, 3, 46, -4, 5, 4, bone);
      for (let i = 0; i < 4; i++) {
        const x = 45 + i * 4;
        d.limb(44, -3, x, -1, 2.5, 2, bone);
        d.limb(x, -1, x + 5, -9 + i, 2, 1, bone);
      }
      if (lift > 0) {
        d.glow(55, -24, 35 * lift, color);
        d.at(55, -23, 0, () => {
          if (raising) skull(d, color, 3);
          else d.oval(0, 0, 18, 18, d.metal(-18, 36, ['#ffffff', color, '#1d123b']), '#ffffe2');
        }, 0.2 + lift * 0.55);
      }
    });
  });
}
