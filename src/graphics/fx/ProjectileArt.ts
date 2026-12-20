import Phaser from 'phaser';
import type { ProjectileKind } from '../../entities/Projectile';
import { Ink, gold, ink, steel } from '../boss/Ink';

// The opaque head stays on the gameplay coordinate. Its translucent wake pivots
// separately, so a spinning flask or an angled shot never sweeps the trail around.
type Design = ProjectileKind | 'venom_web';
const soulColors: [string, string, string] = ['#004db0', '#1cf5e5', '#eeffff'];
const palette: Record<Design, [string, string, string]> = {
  dagger: ['#3162a8', '#8fc8ef', '#fff6c1'],
  silver_bolt: ['#2746cf', '#26caff', '#f2ffff'],
  holy_flask: ['#245aca', '#45ecff', '#fff4b4'],
  oil_flask: ['#b22a0c', '#ff8b1c', '#fff4a8'],
  war_hammer: ['#8c4c18', '#ffcf54', '#fff9d6'],
  trap_arrow: ['#7d1b2e', '#ff4c5e', '#ffe0a8'],
  holy_orb: ['#7425ce', '#d080ff', '#ffec87'],
  cultist_orb: ['#600642', '#ff1452', '#ffbb66'],
  boss_shockwave: ['#ad310c', '#ff9418', '#fff5b0'],
  cultist_soul: soulColors,
  soul_orb: soulColors,
  blood_wave: ['#800028', '#ff1045', '#ffdab1'],
  magma_web: ['#b22e0f', '#ff8b16', '#fff5b9'],
  venom_web: ['#237638', '#78ff13', '#f0ff89'],
  lava_wave: ['#a8120c', '#ff5500', '#ffdd42'],
  magma_orb: ['#b51122', '#ff590d', '#ffe93b'],
  storm_bolt: ['#3137ef', '#2ccbff', '#ffffff'],
  eclipse_slash: ['#8c0c97', '#ff1969', '#f8aaff'],
};
const turn = Math.PI * 2;

function star(d: Ink, x: number, y: number, size: number, color: string) {
  d.at(
    x,
    y,
    0,
    () => {
      d.glow(0, 0, 1.3, color, 0.67);
      d.path('M-1 0Q-.1 -.1 0 -1.5Q.1 -.1 1 0Q.1 .1 0 1.5Q-.1 .1 -1 0', '#ffffed', null);
    },
    size
  );
}

function glass(d: Ink, r: number, colors: string[]) {
  const gradient = d.c.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r);
  colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
  d.oval(0, 0, r, r, gradient, ink, 1.3);
}

function silver(d: Ink, bolt: boolean) {
  if (!bolt) {
    d.path('M-9 -3L3 -4L20 0L4 4H-10Z', d.grad(0, -4, 0, 8, steel));
    d.path('M-8 -2L3 -3L19 0L-8 0Z', '#ecfdff', null);
    d.stroke('M-5 1H8', '#506499', 1);
    d.path('M-20 -2H-8V2H-20Z', d.metal(-2, 4, gold), ink, 1.3);
    d.path('M-9 -3L-12 -7L-7 -5L-6 4L-11 7L-9 2Z', d.metal(-6, 12, gold), ink, 1.2);
    d.jewel(-9, 0, 2.7, '#ff365a');
    star(d, 3, -3, 3, '#c7feff');
    return;
  }
  d.glow(8, 0, 16, '#2fdaff', 0.78);
  d.path('M-8 0L-15 -5L-23 -5L-19 0L-23 5L-15 5Z', d.metal(-5, 10, ['#eaffff', '#69c9ff', '#753c98']), '#121836', 1.5);
  d.stroke('M-20 0H16', '#1f225b', 4);
  d.stroke('M-20 0H16', '#d6faff', 2);
  d.path('M-1 -7L11 -4L23 0L11 4L-1 7L4 0Z', d.metal(-6, 12, ['#ffffff', '#13c4fe', '#235cc9']), '#132a72', 1.3);
  d.path('M1 -5L20 0L7 1Z', '#dcfdff', null);
  d.stroke('M-2 0H24', '#ffffff', 1.5);
  d.jewel(5, 0, 3.2, '#3bc4ff');
  star(d, 13, 0, 5, '#44cfff');
}

function flask(d: Ink) {
  d.glow(0, 0, 16, '#00c7ff');
  d.path(
    'M-4 -10V-14H4V-10L3 -7L8 -2L7 5L3 9H-3L-7 5L-8 -2L-3 -7Z',
    d.grad(-7, -5, 14, 10, ['#fdffff', '#7adfff', '#034ccd', '#002765', '#189ffc'])
  );
  d.path('M-7 0Q-4 2 0 0T7 0L4 7H-3Z', d.grad(0, 0, 0, 8, ['#efffff', '#0befff', '#0978ed']), null);
  d.path('M-5 -11H5V-7H-5ZM-6 6L0 8L6 6L4 10H-4Z', d.metal(-11, 9, gold), ink, 1.2);
  d.stroke('M0 -4V5M-3 -1H3', '#945021', 3.2);
  d.stroke('M0 -4V5M-3 -1H3', '#fff2a0', 1.8);
  star(d, -5, -3, 3.2, '#71eaff');
}

function oilJug(d: Ink) {
  d.glow(0, -10, 17, '#ff7b14');
  d.path(
    'M-4 -9V-12H4V-9L3 -6L9 -1L8 6L4 10H-4L-8 6L-9 -1L-3 -6Z',
    d.grad(-8, -5, 16, 11, ['#ffe7ad', '#e67824', '#7a2510', '#2b0d14', '#b84214'])
  );
  d.path('M-7 1Q-3 3 0 1T7 1L4 8H-4Z', d.grad(0, 0, 0, 8, ['#fff4a6', '#ff8214', '#b31f0a']), null);
  d.path('M-5 -10H5V-7H-5Z', d.metal(-10, 4, gold), ink, 1.2);
  d.path('M-2 -11Q0 -18 4 -12Q1 -10 -2 -11Z', '#ffdf6b', '#bf2e0a', 1);
  star(d, 0, -14, 4.2, '#ffae2b');
}

function hammerHead(d: Ink) {
  d.glow(0, 0, 20, '#ffb938', 0.72);
  d.path('M-3 -9H3V15H-3Z', d.metal(-9, 24, ['#c78446', '#7b4120', '#381915']), ink, 1.3);
  d.path('M-15 -14H15L13 -2H-13Z', d.grad(-15, 0, 30, 0, ['#343a54', '#c9daee', '#ffffff', '#6d7e9e', '#262b42']), ink, 1.6);
  d.path('M-15 -14L-18 -8L-15 -2H-10V-14ZM15 -14L18 -8L15 -2H10V-14Z', d.metal(-14, 12, gold), ink, 1.3);
  d.path('M-4 -15H4V-1H-4Z', d.metal(-15, 14, gold), ink, 1.2);
  d.jewel(0, -8, 3, '#ff6d1f');
  star(d, 10, -11, 3.6, '#fff4b8');
}

function trapDart(d: Ink) {
  d.glow(4, 0, 12, '#ff324e', 0.65);
  d.stroke('M-18 0H14', '#301018', 3.4);
  d.stroke('M-18 0H14', '#e0c094', 1.6);
  d.path('M4 -5L20 0L4 5L8 0Z', d.metal(-5, 10, ['#fff0d8', '#ff425c', '#6e0d24']), ink, 1.2);
  d.path('M-19 -5L-11 -2L-15 0L-11 2L-19 5L-16 0Z', '#ff596e', ink, 1);
}

function relic(d: Ink) {
  d.glow(0, 0, 24, '#bd56ff');
  glass(d, 13, ['#ffffff', '#ffec7b', '#9650df', '#582584', '#ffce5a']);
  for (let i = 0; i < 8; i++) {
    d.at(0, 0, (i * turn) / 8, () => {
      if (i % 2) {
        d.path('M-2 -11L0 -17L2 -11L0 -8Z', '#fff098', '#763666', 1.1);
      } else {
        d.path('M-1 0L-3 -9L-5 -11L-2 -12L0 -20L2 -12L5 -11L3 -9L1 0Z', d.metal(-20, 17, gold), '#54216b', 1.1);
        d.stroke('M0 -2V-16', '#fffde6', 1.7);
      }
    });
  }
  d.oval(0, 0, 8, 8, null, '#fff1b6', 1.1);
  d.glow(0, 0, 13, '#ff9f23', 0.86);
  star(d, 0, 0, 10, '#ffec9a');
}

function eye(d: Ink) {
  d.glow(0, 0, 20, '#ff1a4d');
  glass(d, 10, ['#fff0ac', '#ff214a', '#560d3c', '#ff6080']);
  d.pair(() => {
    d.path('M6 8Q10 0 7 -6L12 -13L11 -6L16 -8L11 1Z', d.metal(-9, 15, ['#ffac65', '#bb1840', '#330d25']), ink, 1.2);
  });
  d.path('M-10 -1Q1 -10 10 -1Q0 10 -10 -1Z', d.grad(0, -5, 0, 9, ['#fd502e', '#fff89b', '#ff3309']), '#340b25', 2);
  d.path('M0 -6Q5 -1 0 6Q-5 -1 0 -6Z', '#29081c', null);
  d.oval(1, -2, 1.5, 1.5, '#fffcfb', null);
  d.stroke('M-6 8L0 13L6 8', '#f63d56', 1.8);
}

function skull(d: Ink) {
  d.glow(0, 0, 23, '#02f8eb');
  d.path(
    'M-8 9Q-19 0 -11 -10L-12 -16L-5 -12L1 -20L2 -13Q13 -16 13 -3L18 -7Q17 5 8 8L0 14Z',
    d.metal(-16, 30, ['#2effe4', '#159bc8', '#054686', '#080f41']),
    '#51fffd',
    1.1
  );
  d.path(
    'M-6 5L-11 3L-10 -2C-14 -16 12 -17 11 -4L10 3L6 5L4 12L-4 11Z',
    d.metal(-12, 24, ['#ffffff', '#c9fff6', '#5ad1d6', '#5e86bb']),
    '#063956',
    1.5
  );
  d.pair(() => {
    d.path('M2 0L9 -4Q8 4 4 3L2 2Z', '#072354', null);
    d.stroke('M4 1L7 -1', '#39ddff', 1.5);
    d.stroke('M2 11L2 7', '#093566', 1.4);
  });
  d.path('M0 1L-2 5L2 5Z', '#0d405e', null);
  star(d, 5, -7, 2.6, '#9dffdf');
}

function web(d: Ink, venom: boolean) {
  const [rim, mid, hot] = palette[venom ? 'venom_web' : 'magma_web'];
  d.glow(0, 0, 21, mid, 0.75);
  for (let i = 0; i < 8; i++)
    d.at(0, 0, (i * turn) / 8, () => {
      const weave = 'M0 -18V-6M0 -16Q3 -11 11.3 -11.3M0 -11Q3 -7 7.8 -7.8';
      d.stroke(weave, ink, 2.7);
      d.stroke(weave, hot, 1.15);
      d.oval(0, -16, 1.6, 1.6, mid, hot, 0.6);
    });
  glass(d, 7, [hot, mid, rim]);
  d.path('M-2 -6L1 -1L5 -3L3 3L-3 5L-5 0Z', hot, null);
  d.glow(-2, 0, 6, mid);
}

function meteor(d: Ink) {
  d.glow(0, 0, 24, '#ff4f09', 0.8);
  glass(d, 15, ['#ffffe6', '#ffc60e', '#ff720e', '#e62d13', '#ffb424']);
  const crust = [
    'M-13 -4L-9 -11L-4 -12L-8 -5L-9 0Z',
    'M-5 -5L1 -13L9 -10L6 -4L0 -2Z',
    'M9 -7L13 -4L14 4L9 8L6 1Z',
    'M-13 2L-7 3L-4 11L-12 7Z',
    'M-4 3L2 2L7 9L1 13L-2 10Z',
  ];
  for (const shard of crust)
    d.path(shard, d.metal(-15, 27, ['#d75f40', '#611f2a', '#250f27', '#130e1c']), '#841d14', 0.9);
  d.stroke('M-1 -13L-6 -4L-4 1L4 0L7 6M-4 1L-8 4L-5 10', '#fff787', 1.35);
  star(d, -5, -1, 5, '#ffc31a');
}

function lightning(d: Ink) {
  d.glow(0, 0, 26, '#155dff');
  d.glow(4, 0, 13, '#56ffff');
  const fork = 'M-22 6L-4 -7L-7 -2L6 -4L3 -9L23 0L1 6L3 2L-12 5L-8 1Z';
  d.path(fork, '#27baff', '#1834b2', 4.2);
  d.stroke('M-16 2L-7 -3L-9 2L9 -1L6 -5L22 0L4 3', '#eaffff', 2.3);
  d.stroke('M-6 -5L-13 -11L-8 -10L-15 -17M6 3L11 10L6 9L10 16', '#b0ffff', 1.7);
  star(d, 5, -1, 6, '#72faff');
}

function blade(d: Ink, eclipse: boolean) {
  const glow = eclipse ? '#a23cff' : '#ff1243';
  d.glow(0, 0, 30, glow);
  if (eclipse) {
    d.path(
      'M-22 -38Q17 -26 22 -1Q17 24 -22 38Q10 0 -22 -38Z',
      d.grad(-16, 0, 35, 0, ['#47005c22', '#9e25fc', '#301237', '#ef1b7a']),
      '#bf69ff',
      1.3
    );
    d.stroke('M-12 -29L2 -21L-1 -17L14 -8M-12 29L2 21L-1 17L14 8', '#ffa5ff', 1.3);
    glass(d, 10, ['#410338', '#190731', '#16081e', '#ff4564', '#fff493']);
    star(d, 8, -5, 6, '#ff5087');
  }
  d.path(
    'M-13 -32Q11 -24 20 0Q10 25 -14 32Q-5 24 -3 13L-10 17Q5 4 0 -8L-5 -18L1 -16Z',
    d.grad(-9, 0, 28, 0, ['#ff3c6a29', '#bb002e', '#ff1847', '#ff8570']),
    '#6d0c32',
    1.4
  );
  d.path(
    'M-12 -32Q11 -23 21 0Q10 24 -13 32C5 18 11 11 13 0Q8 -20 -12 -32Z',
    d.grad(0, -32, 0, 64, [glow, '#ff826d', '#fff6ee', '#fb7082', glow]),
    null
  );
  d.stroke('M-5 -28Q12 -17 19 0Q13 18 -5 28', '#ffe5de', 1.55);
  d.stroke('M4 -10Q9 0 3 14', eclipse ? '#ef93ff' : '#ffaf72', 1.5);
  star(d, 17, 0, eclipse ? 6 : 4, '#ff4556');
}

function ground(d: Ink, lava: boolean) {
  const [edge, mid, hot] = palette[lava ? 'lava_wave' : 'boss_shockwave'];
  d.at(0, 6, 0, () => d.glow(0, 0, 29, mid, 0.87), 1.25, 0.32);
  if (lava) {
    d.path(
      'M-32 9Q-17 6 -17 -9L-12 -3C-10 -25 10 -34 22 -21Q7 -21 11 -10L14 -14Q28 -13 30 8Z',
      d.metal(-23, 34, ['#fff6a5', '#ff961a', '#bf170d', '#860d14', '#ff7612']),
      '#aa2817',
      1.6
    );
    d.path(
      'M-25 9Q-9 5 -11 -3L-6 1Q-3 -20 9 -21Q-1 -14 3 -6L7 -11Q9 1 18 -7Q15 1 26 8Z',
      d.metal(-21, 31, [hot, mid, '#ffffa4']),
      null
    );
    d.stroke('M-10 -10Q0 -33 20 -22Q5 -24 9 -9M16 -13Q24 -10 27 0', '#ffe155', 2.2);
    d.path('M-11 8L-1 -4L1 2L8 -1L5 5L17 7Z', '#fff5a8', null);
  } else {
    for (const [x, y, scale] of [
      [-21, 11, 0.64],
      [-9, 11, 1.05],
      [6, 11, 0.86],
      [20, 11, 0.56],
    ]) {
      d.at(
        x,
        y,
        0,
        () => {
          d.path(
            'M-13 -2L-9 -16L1 -32L7 -21L12 -3Z',
            d.metal(-32, 31, ['#ffbc5f', '#9c4232', '#421c2f', '#251328']),
            ink,
            1.3
          );
          d.path('M-11 -5L-7 -16L1 -31L-1 -15Z', '#ffb94f', null);
          d.stroke('M6 -19L-1 -12L2 -10L-4 -1', '#ff5c1c', 2.6);
          d.stroke('M6 -19L-1 -12L2 -10L-4 -1', hot, 1);
        },
        scale
      );
    }
    d.path('M-30 5C-8 -36 21 -34 31 8C17 -19 2 -28 -30 5Z', hot, edge, 1.2);
    d.stroke('M-24 -3Q8 -39 28 1', '#fffdd9', 1.3);
  }
  d.path('M-34 10L-15 6L-9 8L3 5L-2 8L20 6L32 10L1 13Z', mid, edge, 1.3);
  d.stroke('M-25 10L-4 8L3 10L28 9', hot, 1.7);
}

function head(d: Ink, kind: Design) {
  switch (kind) {
    case 'dagger':
      return silver(d, false);
    case 'silver_bolt':
      return silver(d, true);
    case 'holy_flask':
      return flask(d);
    case 'oil_flask':
      return oilJug(d);
    case 'war_hammer':
      return hammerHead(d);
    case 'trap_arrow':
      return trapDart(d);
    case 'holy_orb':
      return relic(d);
    case 'cultist_orb':
      return eye(d);
    case 'cultist_soul':
    case 'soul_orb':
      return skull(d);
    case 'magma_orb':
      return meteor(d);
    case 'magma_web':
    case 'venom_web':
      return web(d, kind === 'venom_web');
    case 'storm_bolt':
      return lightning(d);
    case 'blood_wave':
    case 'eclipse_slash':
      return blade(d, kind === 'eclipse_slash');
    case 'boss_shockwave':
    case 'lava_wave':
      return ground(d, kind === 'lava_wave');
  }
}

function wake(d: Ink, kind: Design, phase: number) {
  const [rim, mid, hot] = palette[kind];
  if (kind === 'cultist_orb' || kind === 'cultist_soul') {
    // Keep both trails on axis. Animate the glints along the shot, not across its lane.
    const streak = d.grad(-70, 0, 70, 0, [rim + '00', mid + '98', hot]);
    d.at(-16, 0, 0, () => d.glow(0, 0, 16, mid, 0.65), 2.6, 0.8);
    d.path('M-70 0L-5 -8V8Z', streak, null);
    d.stroke('M-70 0H-4M-47 -7H-8M-47 7H-8', streak, 1.5);
    for (let i = -1; i <= 1; i++) {
      const u = (phase + (i + 1) / 3) % 1;
      star(d, -11 - u * 47, i * 7, 3 * Math.sin(u * Math.PI), hot);
    }
    return;
  }
  const low = kind === 'boss_shockwave' || kind === 'lava_wave';
  const slash = kind === 'eclipse_slash' || kind === 'blood_wave';
  const narrow = kind === 'dagger' || kind === 'silver_bolt' || kind === 'trap_arrow';
  const tiny = kind === 'holy_flask' || kind === 'oil_flask' || kind === 'dagger';
  const lightning = kind === 'storm_bolt';
  const wave = Math.sin(phase * turn);
  const end = tiny ? -42 : narrow || lightning ? -75 : -66;
  const spread = low ? 6 : narrow ? 3 : tiny ? 5 : slash ? 21 : 11;
  const y = low ? 6 : 0;
  // A soft fringe behind a hard-edged comet. The broad bands expand towards the head.
  d.at(-12, y, 0, () => d.glow(0, 0, 22, mid, 0.55), 1.9, spread / 14);
  for (const side of [-1, 1]) {
    if (low && side === 1) continue;
    const drift = side * (spread * 0.7 + wave * spread * 0.31);
    const h = side * spread;
    d.at(0, y, 0, () => {
      const stream = d.grad(end, 0, -end, 0, [rim + '00', rim + '55', mid + 'ca', hot + 'ee']);
      d.path(`M${end} ${drift}Q-36 ${-drift} -4 ${h}L10 0L-8 ${-h * 0.42}Q-42 ${drift} ${end} ${drift}`, stream, null);
      if (lightning) {
        const a = phase * turn * 3 + side;
        const fork = `M-5 ${h / 2}L-25 ${Math.cos(a) * 6}L-21 ${h}L-44 ${h + Math.sin(a) * 6}L-41 ${h / 2}L-70 ${wave * 8}`;
        d.stroke(fork, d.grad(-70, 0, 70, 0, [rim + '00', rim, mid]), 3.2);
        d.stroke(fork, d.grad(-70, 0, 70, 0, [mid + '00', hot, hot]), 1.1);
      } else if (!tiny) {
        const line = slash
          ? `M-52 ${h * 1.28}Q-12 ${h + drift} 3 ${h * 0.45}`
          : `M${end + 6} ${drift * 1.3}C-32 ${-h * 0.4} -24 ${drift * 2} 4 ${h * 0.52}`;
        d.stroke(line, d.grad(end, 0, -end, 0, [mid + '00', mid + 'af', hot]), 1.4);
      }
    });
  }
  if (kind === 'holy_orb' || kind === 'magma_orb' || kind === 'soul_orb') {
    for (let i = 0; i < 3; i++) {
      d.at(0, 0, turn * (phase / 3 + i / 3), () => {
        d.path('M-21 2Q-23 -13 -4 -19Q-18 -13 -21 2', mid, null);
        star(d, -12, -15, kind === 'holy_orb' ? 3.4 : 2, hot);
      });
    }
  }
  // Repeatable airborne sparks and angular debris. No per-particle game objects.
  const count = tiny ? 6 : low ? 17 : 11;
  for (let i = 0; i < count; i++) {
    const p = (phase + i * 0.618034) % 1;
    const q = Math.sin(43 * i + 1);
    const x = (low ? 18 : -6) + p * end * (0.8 + 0.17 * q);
    const sy = low ? 6 - Math.sin(p * Math.PI) * (28 + q * 14) : y + q * (spread + 5) * (0.4 + p);
    d.at(x, sy, 0, () => {
      d.c.globalAlpha = 0.83 * Math.sin(Math.PI * p);
      if (kind === 'boss_shockwave' && i % 2 === 0) {
        d.at(
          0,
          0,
          p * turn + q,
          () => d.path('M-3 -2L0 -3L3 0L1 3L-3 2Z', d.metal(-3, 6, [hot, mid, '#562133']), ink, 0.7),
          1 + q * 0.35
        );
      } else if ((i % 4 === 0 || kind === 'holy_flask') && !low) {
        star(d, 0, 0, 2.6 + q, hot);
      } else {
        d.oval(0, 0, low ? 1.4 : 2.9 + q, low ? 1.4 : 0.95, i % 2 ? hot : mid, null);
      }
    });
  }
}

// Bake once per kind. The immutable atlas avoids CanvasTexture's full-size
// ImageData readback, and all live instances use the same nine frames.
export function projectileAtlas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (d: Ink, frame: number) => void
): string {
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = width * 6;
  canvas.height = height * 6;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.lineJoin = c.lineCap = 'round';
  const d = new Ink(c);
  for (let frame = 0; frame < 9; frame++) {
    d.at(width * (frame % 3), height * Math.floor(frame / 3), 0, () => {
      c.beginPath();
      c.rect(1, 1, width - 2, height - 2);
      c.clip();
      draw(d, frame);
    });
  }
  const sheet = scene.textures.create(key, canvas)!;
  sheet.add('__BASE', 0, 0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 9; i++)
    sheet.add(i, 0, (i % 3) * width * 2, Math.floor(i / 3) * height * 2, width * 2, height * 2);
  sheet.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

const width = 120,
  pivot = 80;
function texture(scene: Phaser.Scene, design: Design): string {
  const tall =
    design === 'eclipse_slash' || design === 'blood_wave' || design === 'boss_shockwave' || design === 'lava_wave';
  const height = tall ? 96 : 64;
  return projectileAtlas(scene, 'fx_missile_' + design, width, height, (d, frame) => {
    d.c.translate(frame === 0 ? width / 2 : pivot, height / 2);
    if (frame === 0) head(d, design);
    else wake(d, design, (frame - 1) / 8);
  });
}

export class ProjectileArt {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  private readonly trail: Phaser.GameObjects.Image;
  private phase: number;
  private poisoned = false;
  private lastX: number;
  private lastY: number;

  constructor(
    scene: Phaser.Scene,
    readonly kind: ProjectileKind,
    x: number,
    groundY: number,
    z: number
  ) {
    const key = texture(scene, kind);
    this.lastX = x;
    this.lastY = groundY - z;
    this.phase = Math.abs(x * 0.03 + z * 0.15) % 8;
    this.shadow = scene.add.image(x, groundY, 'fx_shadow').setScale(0.45).setAlpha(0.5);
    this.trail = scene.add.image(x, this.lastY, key, 1).setOrigin(pivot / width, 0.5);
    this.sprite = scene.add.sprite(x, this.lastY, key, 0).setScale(0.5);
  }

  sync(dtSec: number, x: number, groundY: number, z: number, vx: number, fromPlayer: boolean, poison = false): void {
    const y = groundY - z;
    const dir = vx < 0 ? -1 : 1;
    const px = Math.round(x),
      py = Math.round(y);
    if (this.kind === 'magma_web' && this.poisoned !== poison) {
      this.poisoned = poison;
      const key = texture(this.sprite.scene, poison ? 'venom_web' : 'magma_web');
      this.sprite.setTexture(key, 0).clearTint();
      this.trail.setTexture(key, 1);
    }
    if (!fromPlayer && (this.kind === 'dagger' || this.kind === 'silver_bolt')) {
      this.sprite.setTint(0x9cf8ff);
      this.trail.setTint(0x86efff);
    }
    this.phase = (this.phase + dtSec * (this.kind === 'storm_bolt' ? 32 : 21)) % 8;
    const dx = Math.abs(x - this.lastX);
    if (dx > 0.1) this.trail.setRotation(dir * Math.atan2(y - this.lastY, dx));
    else if (dtSec === 0) this.trail.setRotation(this.sprite.rotation);
    this.lastX = x;
    this.lastY = y;
    this.shadow.setPosition(px, Math.round(groundY + 2));
    this.sprite.setPosition(px, py).setFlipX(dir < 0);
    this.trail.setPosition(px, py).setScale(dir * 0.5, 0.5);
    const frame = Math.floor(this.phase) + 1;
    if (Number(this.trail.frame.name) !== frame) this.trail.setFrame(frame);
    if (this.sprite.depth !== groundY + 12) {
      this.shadow.setDepth(groundY - 1);
      this.sprite.setDepth(groundY + 12);
      this.trail.setDepth(groundY + 11.9);
    }
  }

  destroy(): void {
    this.trail.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
