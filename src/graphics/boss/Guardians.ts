import { Ink, bone, gold, obsidian, steel, ink } from './Ink';
import type { MidBossPose } from './Pose';
import { talons, wing } from './Anatomy';

const hide = ['#f3a265', '#aa5032', '#6c2922', '#331728'];

function greataxe(d: Ink, t: number, hot: boolean): void {
  d.path('M-4 38L-3 -68L4 -68L4 38Z', d.grad(-4, 0, 8, 0, ['#321723', '#cf8744', '#4d281a']));
  for (let y = -48; y < 38; y += 7) d.stroke(`M-3 ${y}l6 3`, '#261729', 2);
  d.jewel(0, 36, 6, '#ffa837');
  d.at(0, -62, 0, () => {
    d.pair((side) => {
      d.at(
        0,
        0,
        0,
        () => {
          d.path('M0 -7Q19 -4 25 -26Q45 -5 27 24Q22 5 0 7Z', d.metal(-24, 55, steel));
          d.path('M21 -14Q35 -5 23 14L12 6L7 -3Z', d.metal(-15, 33, obsidian), ink, 1.3);
          d.stroke('M27 -20Q41 -2 28 19', hot ? '#ffbe54' : '#fffadf', 2);
          d.stroke('M9 -1L19 -5L22 0L19 5L9 3', '#ffb342', 1.3);
        },
        side < 0 ? 0.68 : 1,
        side < 0 ? 0.7 : 1
      );
    });
    d.jewel(0, 0, 10, '#ff5329');
    if (hot) d.flame(0, -10, 0.86, t, '#fe4224');
  });
}

export function minotaur(d: Ink, p: MidBossPose): void {
  const { state, t } = p;
  const spin = state === 'axe_whirlwind',
    charge = state.startsWith('bull_charge');
  const lift = state === 'earth_cleave_windup',
    slam = state === 'earth_cleave';
  const step = p.moving ? Math.sin(t * (charge ? 16 : 9)) : 0;
  for (const s of [-1, 1]) {
    const x = s * 15,
      foot = x + s * 7 + step * s * 13,
      knee = x + 9 + step * s * 6;
    const h = -6 - Math.max(0, s * Math.cos(t * 9)) * Math.abs(step) * 11;
    d.limb(x, -47, knee, -29, 14, 11, hide);
    d.limb(knee, -29, foot, h, 9, 6, hide);
    d.at(knee, -29, -0.12, () => {
      d.poly([-10, -4, -3, -10, 10, -5, 8, 5, 0, 12, -9, 5], d.metal(-9, 20));
      d.stroke('M-9 0L0 6L8 0', '#ec9f40', 2);
    });
    d.at(foot, h, 0, () => {
      d.path('M-7 -6L7 -6L16 4L15 7L-10 7Z', d.metal(-6, 14, obsidian));
      d.stroke('M-8 2L14 1M9 1L8 6', '#bb9273');
    });
  }
  const swing = Math.cos(t * 16),
    ax = spin ? swing * 69 : lift ? 6 : charge ? 32 : slam ? 82 : 49;
  const ay = spin ? -67 + Math.sin(t * 16) * 20 : lift ? -106 : charge ? -49 : slam ? -34 : -66;
  const axe = () =>
    d.at(ax, ay, spin ? swing * 1.44 : lift ? -0.8 : charge ? 1.37 : slam ? 1.99 : 0.29, () =>
      greataxe(d, t, p.phase > 1 || lift)
    );
  if (spin && swing < 0) axe();
  d.at(charge ? 13 : 0, -48 + Math.sin(t * 5) * 2 + Math.abs(step) * 3, charge ? 0.39 : lift ? -0.22 : 0, () => {
    d.path('M-19 6L-36 -30Q-40 -57 -15 -61Q20 -71 37 -44L21 2Z', d.metal(-64, 67, hide), ink, 2.7);
    d.stroke('M-23 -28Q-9 -20 6 -25L9 -12M9 -24Q20 -20 26 -28', '#562028', 3);
    d.path('M-22 -3L-33 14L-16 12L-15 22L0 15L8 24L24 17L19 -6Z', d.metal(-5, 30, ['#e44337', '#761630', '#2c1024']));
    d.path('M-25 -10Q0 -4 24 -9L23 1Q0 8 -25 0Z', d.metal(-11, 12, gold));
    d.jewel(3, -4, 9, '#f33a28');
    // Layered mane and the heavy forward-tilted bull skull.
    d.at(7, -53 + Math.sin(t * 5) * 1.5, charge ? 0.35 : -0.08, () => {
      d.path(
        'M-21 15L-41 23L-33 10L-48 7L-33 -1L-45 -10L-25 -12L-33 -26L-9 -21L-10 -32L15 -15Z',
        d.metal(-30, 48, ['#ed7540', '#75251f', '#2b1220'])
      );
      d.horn(14, -14, 0.42, 0.88);
      d.path('M-19 -12L-13 -23L7 -22L21 -12L18 -2L28 8L17 19L-5 14L-19 -2Z', d.metal(-25, 43, hide), ink, 2.4);
      d.horn(-11, -12, -1.67, 1.2);
      d.path('M-17 -8L-30 -11L-16 1L-7 0Z', '#ad5131');
      d.path('M-13 -17L7 -23L23 -12L13 -6L-3 -8Z', d.metal(-24, 20));
      d.stroke('M-7 -16L9 -13L18 -15', '#f3bb63', 2);
      d.path('M-2 -7L13 -3L19 -8L16 0L6 1Z', '#ff5a15');
      d.glow(11, -3, 12, '#ff5317');
      d.oval(11, -3, 3, 1.4, '#fffbbd', null);
      d.oval(16, 10, 15, 9, d.metal(2, 16, ['#e69770', '#885043', '#3c1c23']));
      for (const x of [12, 24]) d.oval(x, 8, 2.6, 2.2, ink, null);
      d.oval(19, 16, 6.4, 7, null, '#4b2018', 4);
      d.oval(19, 16, 6.4, 7, null, '#ffca55', 2.3);
    });
    d.limb(-28, -35, -41, -4, 15, 11, hide);
    d.limb(-41, -4, -24, 15, 12, 10, steel);
    d.oval(-22, 15, 12, 10, d.metal(5, 19, hide));
    d.at(-29, -36, -0.25, () => {
      d.horn(-9, -6, -1.63, 0.57);
      d.path('M-20 5Q-18 -19 4 -18L18 -8L17 6L0 15Z', d.metal(-19, 38));
      d.stroke('M-18 3L0 10L16 1', '#ffc554', 3);
      d.jewel(0, -3, 7, '#ff5034');
    });
  });
  if (!spin || swing >= 0) {
    d.limb(22, -83, ax - 13, ay + 11, 13, 11, hide);
    d.limb(ax - 13, ay + 11, ax, ay, 12, 10, steel);
    axe();
    d.oval(ax, ay, 10, 9, d.metal(ay - 9, 18, hide));
    for (let j = -1; j <= 1; j++) d.stroke(`M${ax - 5} ${ay + j * 4}l11 -1`, '#441f27');
  }
}

export function mimic(d: Ink, p: MidBossPose): void {
  const { t, state } = p;
  const chomp =
    state === 'tongue_windup'
      ? 0
      : state === 'coin_spit' || state === 'tongue_lash'
        ? 26
        : 10 + 7 * Math.sin(t * 6.5);
  const oak = ['#d98745', '#844129', '#602630', '#240f20'];
  const eye = p.phase === 2 ? '#ff5544' : '#4affe0';
  const lip = -54 - chomp;
  for (const s of [-1, 1]) {
    d.at(s * 37, -9, 0, () => {
      d.oval(0, 0, 13, 9, d.metal(-8, 13, gold));
      talons(d, -7, 5, 0.7, gold);
    });
  }
  d.path(
    `M-45 -33L-38 ${lip - 18}Q3 ${lip - 28} 47 ${lip - 9}L46 -32Z`,
    d.metal(lip - 7, 34, ['#28051a', '#56072a', '#d73068'])
  );
  for (let j = 0; j < 4; j++) {
    const x = -49 + j * 8;
    d.stroke(`M${x} ${lip}Q${x - 3} -50 ${x + 6} -37`, '#f05087', 2.4);
  }
  d.path('M-53 -43L49 -43L48 -8L-36 -5L-53 -15Z', d.metal(-42, 39, oak), ink, 3);
  d.path('M-52 -43L-33 -39L-35 -6L-52 -15Z', '#441926');
  d.stroke('M-32 -29L47 -30M-32 -18L47 -20', '#301123', 2);
  d.stroke('M-28 -27L44 -28M-32 -16L45 -18', '#b6623f');
  const bands = (y: number, height: number) => {
    for (const x of [-37, -18, 30, 48]) {
      d.at(x, y, 0, () => {
        d.poly([-5, 0, 4, 0, 4, height, -5, height], d.grad(-5, 0, 9, 0, gold), ink, 1.5);
        for (const v of [5, height - 5]) d.oval(0, v, 1.7, 1.7, '#ffdf91', ink, 1);
      });
    }
  };
  bands(-41, 33);
  d.path('M-54 -44H52V-38H-54Z M-39 -11H52V-6H-39Z', d.metal(-44, 40, gold), ink, 1.6);
  d.jewel(7, -27, 11, eye);
  d.at(0, lip, -0.08 - chomp * 0.004, () => {
    d.path('M-51 1L-54 -11Q-52 -32 -29 -33H32Q52 -33 53 -11V1Z', d.metal(-33, 36, oak), ink, 3);
    d.stroke('M-44 -18H50M-44 -9H50', '#351120', 2.5);
    d.stroke('M-34 -28H38', '#efb054', 2);
    bands(-31, 31);
    d.path('M-54 -6H55V1H-54Z', d.metal(-6, 7, gold));
    for (const x of [-24, 7, 37]) {
      d.oval(x, -15, 11, 10, ink, '#df9a46', 2.5);
      d.oval(x, -15, 8, 7, d.metal(-22, 16, ['#ffffff', eye, '#185886']), null);
      d.oval(x + 2, -15, 2, 6, ink, null);
      d.glow(x, -15, 13, eye, 0.36);
    }
    for (let i = 0; i < 9; i++) {
      const x = -37 + i * 10.5;
      d.poly([x - 5, 1, x + 5, 0, x + 2, i % 3 === 0 ? 19 : 12], d.metal(0, 15, bone), ink, 1.3);
    }
  });
  for (let x = -34; x < 47; x += 10) d.poly([x - 5, -44, x + 2, -56, x + 5, -44], d.metal(-56, 14, bone), ink, 1.3);
  const reach = p.tongue > 10 ? p.tongue : 59 + Math.sin(t * 8) * 8;
  const y = p.tongue > 10 ? -48 : -28 + Math.cos(t * 6) * 7;
  const tongue = `M1 -47C${reach * 0.47} -85 ${reach * 0.66} ${y + 17} ${reach} ${y}`;
  d.stroke(tongue, ink, 13);
  d.stroke(tongue, '#ca1653', 10);
  d.stroke(tongue, '#ff80a5', 3);
  d.oval(reach, y, 7, 6, '#f44578', ink, 1.5);
}

export function gargoyle(d: Ink, p: MidBossPose): void {
  const cracking = p.state === 'stone_break';
  const guard = p.state === 'stone_guard' || cracking,
    dive = p.state === 'sky_dive';
  const t = guard ? 0 : p.t,
    beat = guard ? 0.64 : Math.sin(t * 8);
  const stone = guard ? steel : p.azure ? ['#c8f7ff','#588cbb','#314775','#121f3e']
    : ['#edbfcf', '#9b627f', '#503355', '#24152e'];
  const glow = cracking ? '#fff2b0' : p.azure ? '#43eaff' : '#ff395d';
  const y = -59 + Math.sin(t * 6) * 3;

  d.pair((s) => {
    d.at(13, y - 14, 0, () => wing(d, guard ? 0.68 : 0.94, beat, glow, stone, true));
    const knee = 33 + 4 * Math.sin(t * 5 + s);
    d.limb(9, y + 24, knee, -32, 14, 9, stone);
    d.limb(knee, -32, 22, -7, 8, 5, stone);
    talons(d, 18, -5, 1.1, stone);
  });
  d.at(0, y, dive ? 0.24 : 0, () => {
    d.path('M-34 -25L-16 -35L26 -31L34 -15L15 13L10 33L-13 34L-17 12Z', d.metal(-35, 68, stone));
    d.pair(() => {
      for (let i = 0; i < 3; i++)
        d.at(3, i * 10, 0, () => {
          d.poly([0, 1, 19, -8, 13, 3, 0, 8], d.metal(-8, 16, stone), ink, 1.3);
        });
      d.horn(22, -27, -0.1, 0.6, stone);
    });
    d.jewel(1, -8, 11, glow);
    if (p.azure) {
      d.poly([-15,-24,0,-32,15,-24,0,-27], '#bcf7ff', ink, 1);
      d.horn(-6,-45,-0.45,0.94,stone);
    }
    d.at(8, -37, guard ? 0.16 : 0, () => {
      d.pair(() => {
        d.horn(11, -10, -0.28, 0.79, stone);
        d.poly([9, -6, 34, -14, 22, 3, 9, 7], d.metal(-15, 23, stone));
      });
      d.path('M-17 -9L0 -21L17 -13L18 6L7 22L-7 12L-18 0Z', d.metal(-19, 36, stone));
      d.path('M-10 -5L6 1L17 -7L16 2L5 5L-6 1Z', glow);
      d.stroke('M-10 -13L-3 -8L-4 -1M-9 1L-5 5L-10 8', glow, 1.4);
      d.glow(6, 2, 15, glow);
      d.path('M-2 7L16 5L10 15L3 12Z', ink);
      talons(d, 2, 9, 0.55);
    });
    d.pair((s) => {
      const wrist = guard ? -6 : dive ? 39 : 46;
      const wy = guard ? -15 : dive ? 44 : 20 + s * Math.sin(t * 5) * 5;
      d.limb(25, -20, 43, 1, 12, 8, stone);
      d.at(28, -20, 0, () => {
        d.path('M-13 -6L-5 -17L3 -14L13 -22L12 -11L21 -12L15 4L4 15L-8 12Z', d.metal(-19, 33, stone));
        d.stroke('M-8 -6L-3 -11L7 -8L12 -13', stone[0], 2);
        d.stroke('M-5 1L1 -3L8 -1L5 1L9 5', glow, 1.5);
        d.poly([-7, 8, 9, 4, 3, 11], stone[2], ink, 1.2);
      });
      d.limb(43, 1, wrist, wy, 10, 8, stone);
      d.at(wrist, wy, guard ? 2.68 : 1.4, () => {
        d.oval(0, 0, 12, 10, d.metal(-12, 24, stone));
        d.stroke('M-7 -8L1 -3L-4 0L6 6', glow, 1.6);
        talons(d, 3, -3, 1.15, steel);
      });
    });
  });
  if (cracking) {
    d.glow(0, y-7, 42 + Math.sin(p.t * 41) * 9, p.azure ? '#16f0ff' : '#ff4055');
    d.stroke('M-5 -115L-2 -108L-9 -98L-4 -92M-6 -71L-17 -83L-25 -80L-41 -93M2 -58L19 -45L14 -36L24 -28',glow,2);
    d.pair(() => {
      const dx = Math.sin(p.t * 24)*5;
      d.poly([45+dx,-56,53+dx,-67,54+dx,-58],stone[0],ink,1);
      d.poly([39-dx,-36,43-dx,-27,34-dx,-29],glow,ink,1);
    });
  }
}
