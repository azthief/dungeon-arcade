import { Ink, gold, steel, ink } from './Ink';
import type { BossPose, FistPose } from './Pose';

const iron = ['#f6d7a9', '#937672', '#523940', '#251728'];
const hot = ['#fffbb0', '#fe8b26', '#cd2411', '#530f21'];
const fire = '#ff5416';

// The crest travels left. Light the full damage lane immediately, then send
// incandescent edges and cinders down it as pressure builds in the furnace.
export function lavaLane(d: Ink, t: number, heat: number, width: number, lane: number): void {
  const c = d.c;
  const half = 26;
  c.globalAlpha *= 0.62 + heat * 0.34 + 0.04 * Math.sin(t * 24);
  c.fillStyle = d.grad(0, -half, 0, 2 * half, [
    '#fd390633', '#8b140c66', '#ff4e1f99', '#8b140c66', '#fd390633',
  ]);
  c.fillRect(-width, -half, width, 2 * half);
  const edge = d.grad(0, 0, 128, 0, ['#fff596', '#f74309']);
  for (const side of [-1, 1]) {
    const y = side * half;
    const boundary = `M0 ${y}H-${width}`;
    d.stroke(boundary, '#520c13be', 3.5);
    d.stroke(boundary, '#ff8b27ae', 1.4);
    for (let i = 0; i < 8; i++) {
      const u = (heat * 0.4 + i / 8 + (side < 0 ? 0.06 : 0)) % 1;
      d.at(-width * u, y, 0, () => {
        c.globalAlpha *= Math.min(1, u * 10);
        d.poly([0, 0, 28, -1.5, 105, 0, 23, 1], edge, null);
        d.glow(10, 0, 7, '#ff6600');
      });
    }
  }
  // Keep the arrows above the boss meter at y=465. The borders still show the full hit area.
  const arrowY = Math.min(0, 452 - lane);
  for (let i = 0; i < 7; i++) {
    const u = (heat * 0.19 + i / 7) % 1;
    d.at(-width * u, arrowY, 0, () => {
      c.globalAlpha *= Math.min(1, u * 12);
      d.at(13, 0, 0, () => d.glow(0, 0, 1, '#ff5809', 0.88), 57, 21);
      d.path('M-15 0L13 -12L5 -3L84 0L5 3L13 12Z',
        d.grad(-15, 0, 99, 0, ['#fff1a4', '#ff7400dc', '#ff320000']), null);
      d.stroke('M7 -9L-14 0L7 9', '#ffeda9', 1.5);
    });
  }
  for (let i = 0; i < 24; i++) {
    const u = (t * 1.5 + i * 0.618) % 1;
    const x = -i * (width / 24) - u * 52;
    const y = 17 * Math.sin(71 * i) - 14 * u;
    const r = Math.sin(u * Math.PI);
    d.glow(x, y, 5, '#ff5400', r);
    d.oval(x, y, 3 * r, r, '#ffeb92', null);
  }
}

function rivet(d: Ink, x: number, y: number, r = 3): void {
  d.oval(x, y, r, r, d.grad(x, y - r, 0, r * 2, gold), ink, 1.2);
}

function gear(d: Ink, r: number, angle: number, colors: string[]): void {
  d.at(0, 0, angle, () => {
    for (let i = 0; i < 12; i++)
      d.at(0, 0, (i * Math.PI) / 6, () => {
        d.poly([-7, -r + 3, -6, -r - 5, 6, -r - 5, 8, -r + 3], d.metal(-r - 5, 9, colors));
      });
    d.oval(0, 0, r, r, d.metal(-r, 2 * r, colors), ink, 3);
    d.oval(0, 0, r - 9, r - 9, ink, colors[2], 1);
    for (let i = 0; i < 8; i++) d.at(0, 0, (i * Math.PI) / 4, () => rivet(d, 0, 5 - r, 2.6));
  });
}

export function ignis(d: Ink, p: Extract<BossPose, { kind: 'ignis' }>): void {
  const { t, open } = p;
  const surge = p.phase === 2;
  for (let i = 0; i < 3; i++)
    d.at(-11 + i * 32, -263 + (i % 2) * 17, 0, () => {
      d.flame(0, 8, surge ? 1.62 : 1.18, t + i, fire);
      d.path('M-13 123L-11 -2L11 -2L14 123Z', d.grad(-11, 0, 22, 0, iron));
      for (let i = 0; i < 4; i++)
        d.at(0, 24 * i, 0, () => {
          d.path('M-16 -3H16V5H-16Z', d.metal(-3, 10, gold));
          d.stroke('M-5 9H4', fire, 3);
        });
    });
  d.path('M-78 -186L-62 -223H64L83 -197V58H-75L-94 43V-134Z', d.grad(-95, 0, 165, 10, iron), ink, 4);
  for (let i = 0; i < 7; i++)
    d.at(-100, -136 + i * 28, 0, () => {
      d.path('M0 0L38 -17L135 -20L153 -11V12L97 20L10 24Z', d.metal(-17, 41, iron));
      d.stroke('M10 1L38 -13L96 -16', '#deb589', 1.7);
      rivet(d, 11, 14);
      rivet(d, 118, 4);
      d.stroke('M37 5L103 1', ink, 11);
      d.stroke('M38 6L102 2', open || surge ? fire : '#a54926', 4);
    });
  for (let i = 0; i < 2; i++)
    d.at(-78, -166 + 46 * i, 0, () => {
      gear(d, 19, t * (i ? 0.8 : -0.8), iron);
      d.oval(0, 0, 8, 8, d.metal(-9, 16, gold));
      d.glow(0, 0, 16, fire, 0.5);
    });
  d.at(21, -182, 0, () => {
    d.path('M-13 -21L9 -25L28 -8L23 18L7 27L-14 20Z', d.metal(-25, 55, iron));
    for (let i = 0; i < 3; i++)
      d.at(0, 9 * i - 11, 0, () => {
        d.path('M-5 0L18 -4L14 3L-5 6Z', d.metal(-5, 11, hot));
      });
  });
  d.at(-38, -219 + 2 * Math.sin(t * 3), 0, () => {
    d.pair(() => {
      d.horn(28, -6, 0.44, 1.35, gold);
      d.path('M15 -25L39 -27L52 -13L46 10L32 20L13 11Z', d.metal(-25, 42, iron));
      rivet(d, 42, -7, 4);
    });
    d.path('M-41 -8L-31 -32L0 -43L35 -30L42 -9L31 28L16 44H-18L-36 26Z', d.metal(-39, 86, iron), ink, 3);
    d.path('M-34 -6L-6 -22L31 -9L29 19L0 31L-32 15Z', ink);
    d.pair(() => {
      d.poly([4, 6, 31, -4, 24, 6, 8, 13], '#ff8e13', null);
      d.glow(15, 5, 22, fire);
      d.stroke('M9 8L25 2', '#fff7a2', 2.6);
      d.path('M0 -24L35 -29L44 -10L6 3Z', d.metal(-26, 30, iron));
      d.stroke('M4 -5L39 -14', '#ffc267', 2);
      rivet(d, 25, -20);
    });
    d.path('M0 -44L11 -28L5 10L-3 19L-10 9L-13 -28Z', d.metal(-44, 61, gold));
    d.path('M-31 13L-3 20L29 12L24 35L0 48L-25 36Z', d.metal(13, 35, iron));
    for (let x = -18; x <= 18; x += 9) {
      d.limb(x, 23, x, 38 - Math.abs(x) * 0.4, 3, 2, hot);
    }
  });
  d.at(-44, -92, 0, () => {
    gear(d, 62, -t * 0.15, iron);
    gear(d, 49, t * (open ? 1.4 : 0.32), open ? hot : steel);
    if (open) {
      d.oval(0, 0, 38, 38, d.metal(-38, 66, hot), '#fff198', 2);
      d.at(0, 0, t * 1.8, () => {
        for (let i = 0; i < 6; i++)
          d.at(0, 0, (i * Math.PI) / 3, () => d.path('M0 -36L13 -32Q16 -13 -8 -7Q8 -21 0 -36Z', '#fff69c', null));
      });
      d.glow(0, 0, 82, fire, 0.95);
      d.oval(0, 0, 18 + 3 * Math.cos(t * 8), 18 + 3 * Math.cos(t * 8), '#fffbd1', '#feac29');
      d.oval(0, 0, 68 + 5 * Math.cos(t * 7), 68 + 5 * Math.cos(t * 7), null, '#ffea77', 2);
    } else {
      d.oval(0, 0, 40, 40, d.metal(-40, 80, steel));
      for (let i = 0; i < 4; i++)
        d.at(0, 0, (i * Math.PI) / 2, () => {
          d.path('M-28 -28Q-11 -46 16 -37L-2 0L-30 -9Z', d.metal(-40, 41, steel));
          rivet(d, -10, -29);
        });
      d.path('M-41 -9H41V9H-41Z', d.metal(-9, 18, iron));
      d.stroke('M-30 0H30', fire, 3);
      d.path('M-8 -6V-12Q0 -25 8 -12V-6', null, ink, 5);
      d.path('M-12 -7H12V13H-12Z', d.metal(-7, 21, gold));
      d.oval(0, 1, 3, 5, ink, null);
    }
    if (p.flash) d.glow(0, 0, 76, '#fffada', 1);
  });
}

export function fist(d: Ink, h: FistPose, surge: boolean): void {
  const broken = h.state === 'broken',
    weak = h.state === 'embedded';
  const charging = h.state === 'windup' || h.state === 'sweep_windup';
  const trim = broken ? steel : weak ? gold : surge || charging ? hot : iron;
  d.at(0, 0, 0, () => {
    if (broken) d.c.globalAlpha = 0.64;
    d.path('M-35 -21L-20 -30H27L46 -20L43 12L30 23H-27L-42 12Z', d.metal(-31, 56, iron), weak ? '#ffe062' : ink, 3);
    d.path('M19 -30L35 -28L42 -20L39 17L27 26L17 23Z', d.metal(-29, 54, trim));
    for (let i = 0; i < 4; i++)
      d.at(-35 + i * 14, i === 1 ? 3 : 0, 0, () => {
        d.path('M-7 -13L0 -17L7 -12V21L2 26L-7 22Z', d.metal(-17, 43, h.flash ? steel : iron));
        d.path('M-7 1L0 -4L7 0L6 10L0 14L-7 10Z', d.metal(-4, 19, trim));
        rivet(d, 0, 5);
      });
    d.path('M-29 -24L-16 -35L13 -30L24 -15L16 0L1 -5L-5 -16L-24 -12Z', d.metal(-34, 33, trim));
    d.stroke('M-20 -23L-8 -27L6 -24L16 -14', broken ? ink : weak ? '#fff897' : fire, 3);
    if (broken) d.stroke('M-24 -20L-8 -5L-19 1L-7 18L1 1L12 8L20 -10', ink, 3);
    if (charging) {
      // Heat travels across the striking edge, then the seams turn white.
      const sweep = h.state === 'sweep_windup';
      const heat = h.windup;
      d.glow(sweep ? -34 : -7, sweep ? 0 : 18, 26 + 14 * heat, fire, 0.46 + 0.48 * heat);
      const seam = sweep ? 'M-36 -15L-42 -12V22L-37 26' : 'M-40 22L-35 26L-28 22L-21 28L-14 24L-7 26L0 22L7 26L14 22';
      d.stroke(seam, heat > 0.77 ? '#fffde5' : '#ffba31', 1.5 + 2.4 * heat);
    }
    if (h.flash || weak) d.glow(0, 0, 52, h.flash ? '#ffffff' : '#ffe328', 0.8);
  });
  if (!broken) {
    d.path('M-32 -47H32V-40H-32Z', ink);
    d.poly([-31, -46, 62 * h.hp - 31, -46, 62 * h.hp - 31, -41, -31, -41], weak ? '#fff377' : '#ff7036', null);
  }
}
