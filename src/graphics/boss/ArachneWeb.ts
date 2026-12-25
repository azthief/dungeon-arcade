import { CARMILLA_SNARE } from '../../systems/BossTactics';
import { CARMILLA_WEB, paintCarmillaWeb } from '../fx/CarmillaWeb';
import { biteBeat } from './BossFrames';
import { bone, type Ink } from './Ink';
import type { BossPose } from './Pose';
import { flare, rayLength } from './Spells';

type Arachne = Extract<BossPose, { kind: 'arachne' }>;
const ruby = '#ff174c';
const gold = '#ffd787';
const silk = '#fff7de';
const lime = '#acff44';
const tau = Math.PI * 2;

// Both the casting cel and the opening frame of the shot meet here. The crimson
// melee spell below the jaws has a separate origin and is never used for a grab.
export function gatherSilk(d: Ink, p: Arachne, z: number) {
  const snare = p.webTarget?.snare;
  const dive = p.state.startsWith('dive_');
  if (!p.webTarget || !(dive || p.state === 'snare_windup' || p.state.startsWith('wave_'))) return;
  if (dive && z <= 0) return;
  const u = dive ? (p.state === 'dive_drop' ? 1 : Math.min(1, z / 175)) : p.windup ?? 0;
  if (u <= 0) return;
  const hot = snare ? gold : lime, color = snare ? ruby : '#a443ff';
  const r = 4 + 22 * u;
  d.at(CARMILLA_SNARE.forward, -CARMILLA_SNARE.height, 0, () => {
    d.glow(0, 0, 12 + 1.45 * r, color, 0.6);
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8;
      const b = 1 - ((i * 0.375 + 2.2 * p.t) % 1);
      const reach = (1.4 - u * 0.6) * (32 + 9 * Math.sin(i * 5.2));
      const bow = (i % 2 ? -1 : 1) * (10 + 4 * Math.sin(p.t * 12));
      d.at(0, 0, a, () => {
        d.stroke(`M0 0Q${reach * 0.5} ${bow} ${reach} 0`, d.grad(0, 0, reach, 0, [silk, hot, color + '00']), 1.25);
        flare(d, b * reach, 2 * (1 - b) * b * bow, 7 * Math.sin(b * Math.PI), hot);
      });
    }
    // Keep the charge legible where the crimson wave's light crosses the mouth.
    d.oval(0, 0, r * 0.94, r * 0.78, snare ? '#450523d4' : '#230c3ce2', hot, 1.1);
    d.at(0, 0, 0, () => {
      paintCarmillaWeb(d, snare ? 'carmilla_snare' : 'carmilla_web');
    }, r / CARMILLA_WEB.radiusX, r * 0.84 / CARMILLA_WEB.radiusX);
    flare(d, 0, 0, 3 + 9 * u ** 5, hot);
  });
}

// The outline is always the exact hit footprint. Moving light travels along
// the strands inside that boundary, so it doesn't suggest a growing hitbox.
export function silkWarning(d: Ink, t: number, snare: boolean) {
  const { radiusX: rx, radiusY: ry } = CARMILLA_WEB;
  const color = snare ? ruby : '#a636ff', edge = snare ? gold : lime;
  const pulse = (1 + Math.sin(t * 13)) * 0.5;
  d.oval(0, 0, rx, ry, snare ? '#7f003447' : '#49147955', '#160a1cb0', 7);
  d.oval(0, 0, rx, ry, null, color, 4);
  d.oval(0, 0, rx - 1, ry - 1, null, edge, 1.6);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = i * tau / n, next = (i + 1) * tau / n;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    const nx = Math.cos(next) * rx, ny = Math.sin(next) * ry;
    const spoke = d.grad(0, 0, x, y, [color + '12', edge + '43', edge + 'a5']);
    d.stroke(`M0 0L${x} ${y}`, spoke, 1.25);
    for (const f of [0.5, 0.78, 0.975]) {
      const slack = f * 0.418;
      d.stroke(`M${x * f} ${y * f}Q${(x + nx) * slack} ${(y + ny) * slack} ${nx * f} ${ny * f}`, spoke, 1);
    }
    const slide = (i * 0.5 + t * 1.6) % 1;
    const f = snare ? 1 - slide : slide;
    flare(d, f * x, f * y, 7 * Math.sin(slide * Math.PI), edge, a);
    d.glow(x, y, 8 + pulse, color, 0.86);
    d.at(x, y, Math.atan2(y, x), () => {
      if (snare) d.poly([-15, 0, -1, -4, 5, 0, -1, 4], edge, '#ac104a', 1.25);
      else d.oval(-2, 0, 4, 3, edge, '#6524bc', 1.5);
    });
  }
  d.glow(0, 0, 36 + pulse * 9, color, 0.75);
  d.at(0, 0, 0, () => {
    if (snare) d.path('M-11 -10H11L-9 10H9Z', ruby, gold, 1.7);
    else d.path('M0 -14C3 -5 10 0 9 5C7 15 -8 14 -9 5Q-10 0 0 -14', lime, '#fafbd3', 1.4);
  });
}

// Local x runs from the jaws to the caught hero. Counter the ray layer's
// length scaling so dew and silk retain their size as the distance closes.
export function reelSilk(d: Ink, length: number, u: number) {
  if (length < 1) return;
  d.at(-rayLength / 2, 0, 0, () => {
    const slack = Math.min(46, length * 0.16) * (1 - u);
    for (let i = -1; i <= 1; i++) {
      const bend = slack + i * (9 + 20 * (1 - u));
      const path = `M0 0Q${length * 0.5} ${bend} ${length} ${16 * i}`;
      d.stroke(path, '#57052db3', 5);
      d.stroke(path, i === 0 ? ruby : '#fff4dc', i === 0 ? 3 : 1.2);
      if (i === 0) d.stroke(path, gold, 1.1);
      for (let j = 0; j < 4; j++) {
        const k = 1 - ((u * 1.6 + (j + 1 + i * 0.25) / 4) % 1);
        const y = 2 * (1 - k) * k * bend + k * k * 16 * i;
        flare(d, k * length, y, (i === 0 ? 9 : 4) * Math.sin(k * Math.PI), ruby);
      }
    }
  }, rayLength / length, 1);
}

function cocoon(d: Ink, tight: number, pulse: number) {
  const width = 1.32 - tight * 0.32 - pulse * 0.08;
  d.at(0, 9, 0, () => {
    d.oval(0, 0, 26, 36, '#ff5d7933', '#ffe0b5a3', 1.6);
    for (let i = -3; i <= 3; i++) {
      const y = i * 9;
      const radius = 28 - 1.23 * i * i;
      for (const side of [-1, 1]) {
        const strand = `M${-radius} ${y - side * 9}Q0 ${y + 8} ${radius} ${y + side * 9}`;
        d.stroke(strand, '#81123895', 3.7);
        d.stroke(strand, i % 2 ? '#fff5d8e0' : '#ffad91cc', 1.25);
      }
    }
    d.jewel(0, 6, 5, ruby);
    d.glow(0, 6, 14 + pulse * 10, ruby, 0.45);
  }, width, 1);
}

function mandibles(d: Ink, close: number, impact: number) {
  // Extend the chitinous hinges over the prey only during a snap. The open
  // pose already has exposed fangs painted into the boss atlas.
  if (close <= 0) return;
  d.at(-9, -14, -0.21, () => {
    d.c.globalAlpha *= Math.min(1, close * 2.5);
    d.path('M-34 -16Q-23 -24 2 -14L14 -16L19 -8Q9 -3 -6 -9L-15 0L-29 -10Z',
      d.grad(-28, -16, 46, 14, ['#510e28', '#b30a35', '#310e26', '#890934']), '#e7a84d', 1.2);
    d.stroke('M-22 -17L-13 -11L-8 -13L3 -10L13 -13', '#ff7574', 1);
    d.pair(() => {
      d.at(13, -7, close * 0.7 - 0.35, () => {
        d.path('M-6 0Q0 -6 6 1C11 12 7 20 -5 29Q1 13 -6 0', d.metal(0, 28, bone), '#440d1b', 1.5);
        d.stroke('M-4 1Q1 6 -1 19', '#fffde2', 1.5);
        d.path('M-7 -3Q1 -10 7 -3L6 3Q1 7 -6 3Z', '#941532', gold, 1.1);
      });
      if (impact > 0) {
        d.at(4, 12, 0.2, () => {
          d.c.globalAlpha *= impact;
          d.glow(0, 0, 34, ruby, 0.83);
          d.path('M-16 -28Q14 -7 18 38Q6 -3 -16 -28', '#ff2754', '#ffdba2', 1.1);
          flare(d, 0, 0, 17, ruby, 0.9);
        });
      }
    });
  });
}

// Body and fx are both driven by the six half-second bites, even after a
// late join. The blood runs towards the hourglass on the spider's abdomen.
export function paintCaptive(d: Ink, p: Arachne, bossX: number, bossY: number) {
  if (p.state === 'web_pull') return cocoon(d, p.windup ?? 0, 0);
  const beats = biteBeat(p);
  const delta = beats - Math.max(1, Math.round(beats));
  const close = Math.max(0, 1 - Math.abs(delta) * 3.1);
  const impact = Math.max(0, 1 - Math.abs(delta) * 5.6);
  cocoon(d, 1, close);
  mandibles(d, close, impact);
  const x = bossX - 49, y = bossY - 7;
  d.glow(x, y, 22 + impact * 35, ruby, 0.42 + 0.57 * impact);
  const glow = d.grad(-7, 0, x, 0, ['#ffa88e00', ruby, '#ffb351', '#f5244c44']);
  for (const side of [-1, 1]) {
    const bow = side * 26 - 18;
    const path = `M-7 0Q${x * 0.5} ${bow} ${x} ${y}`;
    d.stroke(path, '#75032099', 4);
    d.stroke(path, glow, 1.4);
    for (let i = 0; i < 3; i++) {
      const u = (beats + i / 3 + 0.08 * side + 1) % 1;
      const k = Math.sin(u * Math.PI);
      const px = -7 * (1 - u) ** 2 + x * u;
      const py = 2 * (1 - u) * u * bow + y * u * u;
      d.glow(px, py, 11 * k, ruby, 0.93);
      d.oval(px, py, 4 * k, 2.4 * k, '#ff294d', '#ffe3ae', 0.8);
    }
  }
  // Small green healing glints rise on the boss, never over the victim.
  if (beats < 0.83) return;
  for (const side of [-1, 1]) {
    const k = (beats + 0.17) % 1;
    d.at(x + side * (14 + 12 * k), y - 14 - 45 * k, 0, () => {
      d.c.globalAlpha *= 1 - k;
      d.glow(0, 0, 13, '#6affab', 0.9);
      d.stroke('M-4 0H4M0 -4V4', '#d7ffe4', 2.6);
    });
  }
}
