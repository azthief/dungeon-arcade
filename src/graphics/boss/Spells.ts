import { Ink } from './Ink';
import { STAGE1_CONFIG } from '../../data/stage1';
import { VESPER_BREATH, VESPER_GALE } from '../../data/vesper';
import type { BossPose, BossMark, BossRay } from './Pose';

const tau = Math.PI * 2;
const silver = '#ffffed';

// Draw in relative space. No local randomness: the same pose can be replayed
// from any point in the attack without simulating a particle history.
export function flare(d: Ink, x: number, y: number, size: number, color: string, angle = 0) {
  d.at(x, y, angle, () => {
    d.glow(0, 0, 16, color, 0.88);
    d.path('M-17 0Q-2 -1 0 -10Q2 -1 17 0Q2 1 0 10Q-2 1 -17 0', silver, null);
  }, size / 17);
}

// A segmented filigree wheel. Deliberately leave the center clear so it can
// surround the monster's actual eye, casting hand or exposed heart.
export function wheel(d: Ink, t: number, r: number, color: string, count = 6) {
  const a = tau / count;
  const c = d.c;
  d.oval(0, 0, r * 0.81, r * 0.81, null, color + 'b0', 1.3);
  for (let i = 0; i < count; i++) {
    d.at(0, 0, i * a + t, () => {
      c.beginPath();
      c.arc(0, 0, r, -a * 0.37, a * 0.37);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r - 1, -a * 0.19, a * 0.31);
      c.strokeStyle = silver;
      c.lineWidth = 0.9;
      c.stroke();
      d.at(r, 0, 0, () => {
        d.poly([-6, 0, 0, -3, 7, 0, 0, 3], '#351737', color, 1.3);
        d.poly([-2, 0, 0, -1.4, 4, 0, 0, 1.4], silver, null);
      });
      d.at(r * Math.cos(a / 2), r * Math.sin(a / 2), a / 2, () => {
        d.stroke('M-5 0 L3 0 M-1 -2 L-3 0 L-1 2', color, 1.35);
      });
    });
  }
}

export function crackle(d: Ink, t: number, length: number, width: number, color: string, strength = 1) {
  const c = d.c;
  const n = Math.max(9, Math.ceil(length / 17));
  // Repeatable integer noise avoids comb-like patterns when sampled at
  // regularly spaced points. Keep each discharge stable for two frames.
  const seed = Math.floor(t * 15) * 982451653;
  function noise(i: number): number {
    let x = Math.imul(i ^ seed, 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return (x ^ (x >>> 16)) / 0x80000000;
  }
  const path = new Path2D();
  const forks = new Path2D();
  path.moveTo(0, 0);
  const k = length / n;
  for (let i = 1; i < n; i++) {
    const x = k * (i + noise(i + 85) * 0.86);
    const y = width * (noise(i) * 0.69 + noise(i >> 2) * 0.32);
    path.lineTo(x, y);
    if (i < n - 3 && i > 1 && noise(i + 117) > 0.54) {
      const dx = k * (1.37 + noise(i + 190) * 1.72);
      const dy = width * Math.sign(y) * (1.32 + noise(i + 204) * 0.64);
      const kink = k * (0.27 + noise(i + 11) * 0.51);
      forks.moveTo(x, y);
      forks.lineTo(x + dx * 0.46, y + dy * 0.58);
      forks.lineTo(x + dx * 0.48 + kink, y + dy * 0.37);
      forks.lineTo(x + dx, y + dy);
    }
  }
  path.lineTo(length, 0);
  c.save();
  c.globalAlpha *= 0.35;
  c.lineWidth = strength * 9;
  c.strokeStyle = color;
  c.stroke(path);
  c.restore();
  c.strokeStyle = color;
  c.lineWidth = strength * 4.7;
  c.stroke(path);
  c.lineWidth = strength * 2.15;
  c.stroke(forks);
  c.strokeStyle = '#feffff';
  c.lineWidth = strength * 2.5;
  c.stroke(path);
  c.lineWidth = strength;
  c.stroke(forks);
}

export const rayLength = 700;

export function beam(d: Ink, p: BossPose, ray: BossRay) {
  const { t, kind } = p;
  const c = d.c;
  const eye = kind === 'ossian';
  const sky = kind === 'vesper';
  const gale = sky && p.state === 'wing_flap';
  const hot = eye ? '#66ffff' : sky ? '#66efff' : '#ffad4c';
  const flame = eye ? (p.phase === 2 ? '#ab40ff' : '#0a92ff') : sky ? '#3657ff' : '#f10846';
  const rim = eye || sky ? flame : '#990abd';
  const w = rayLength;
  const charge = ray.charge;
  d.at(-w / 2, 0, 0, () => {
    if (charge !== undefined) {
      c.globalAlpha *= 0.48 + charge * 0.52;
      const r = 14 + charge * 15;
      c.fillStyle = d.grad(0, -6, 0, 12, [flame + '00', flame + 'aa', flame + '00']);
      c.fillRect(0, -6, w, 12);
      c.fillStyle = eye ? '#99ffff' : '#ff90a0';
      c.fillRect(0, -1.25, w, 2.5);
      d.at(0, 0, 0, () => wheel(d, t * 3, r, hot), eye ? 1.1 : 0.54, 1);
      for (let i = 0; i < 7; i++) {
        const u = (i / 7 + t * 0.65) % 1;
        d.at((1 - u) * w, 0, 0, () => {
          c.globalAlpha *= Math.sin(u * Math.PI);
          d.poly([-38, 0, 5, -1.9, 30, 0, 5, 1.9], silver, null);
          flare(d, 0, 0, 6, hot);
        });
      }
      flare(d, 0, 0, r * 0.92, hot, t * 1.3);
      return;
    }
    const band = eye ? 11 : gale ? 17 : sky ? 23 : 30;
    const r = band * 1.9;
    c.fillStyle = d.grad(0, -r, 0, 2 * r, sky ? ['#184cff00', '#6aeaffcb', '#184cff00'] : [
      rim + '00', rim + '56', flame + 'b8', hot, silver, hot, flame + 'b8', rim + '56', rim + '00',
    ]);
    c.fillRect(0, -r, w, 2 * r);
    if (gale) {
      // Leave the wind and the hero visible under the sustained breath.
      crackle(d, t + 0.37, w, 21, '#81bcff', 0.66);
      crackle(d, t, w, 11, hot, 1.35);
    } else if (sky) {
      crackle(d, t + 0.37, w, 27, '#81bcff', 0.8);
      crackle(d, t, w, 16, hot, 1.75);
    } else {
      // Helical caustics for the eye. The emperor's ray tears the outer
      // edges into burning crescents while keeping a bright, continuous core.
      for (const side of [-1, 1]) {
        const ribbon = new Path2D();
        for (let x = 0; x <= w; x += 5) {
          const a = x * 0.035 - t * 17;
          const y = side * band * (eye ? Math.sin(a) * 1.35 : 0.86 + 0.26 * Math.sin(a) + 0.12 * Math.cos(a * 4));
          ribbon.lineTo(x, y);
        }
        c.strokeStyle = eye ? hot : '#ff452c';
        c.lineWidth = eye ? 3 : 5;
        c.stroke(ribbon);
        c.strokeStyle = eye ? '#cfffff' : '#ffdc62';
        c.lineWidth = eye ? 1 : 1.8;
        c.stroke(ribbon);
        if (!eye) {
          for (let i = 0; i < 7; i++) {
            const k = (t * 1.23 + i * 0.41 + side * 0.12 + 1) % 1;
            d.at(k * (w - 69), 16 * side, 0, () => {
              c.globalAlpha *= Math.sin(Math.PI * k);
              d.path('M0 0 Q32 22 79 25 L60 18 L100 13 Q45 16 0 0',
                d.grad(0, 0, 90, 0, [hot, flame, rim + '00']), null);
            }, 1, side);
          }
        }
      }
      c.fillStyle = '#fffbea';
      c.fillRect(0, eye ? -2 : -7, w, eye ? 4 : 14);
    }
    for (let i = 0; i < 25; i++) {
      const u = (i * 0.619 + t * (1 + i % 3 * 0.25)) % 1;
      const y = (i % 2 ? -1 : 1) * (0.6 * band + (i % 7) * 3 + 13 * Math.sin(u * Math.PI));
      d.at(u * w, y, 0, () => {
        c.globalAlpha *= Math.sin(u * Math.PI);
        d.poly([-28, 0, 1, -1.2, 11, 0, 1, 1.2], i % 3 ? hot : silver, null);
      });
    }
    d.at(0, 0, 0, () => {
      d.glow(0, 0, sky ? 36 : 58, flame, sky ? 0.5 : 0.9);
      if (!sky) wheel(d, -t * 4, eye ? 25 : 41, hot, 8);
      flare(d, 0, 0, (sky ? 16 : 39) + Math.sin(t * 29) * 5, hot, 1.5);
    }, eye || sky ? 1 : 0.58, 1);
    d.glow(w, 0, 41, hot, 0.9);
    d.oval(w, 0, 22, 9, hot + 'b8', null);
    flare(d, w, 0, 22, hot, -t * 6);
  });
}

export const laneWidth = 420;

// The incoming sheet is drawn left to right and mirrored once at the arena
// centre. All layers follow the same simulation clock, including on guests.
export function wingGale(d: Ink, gust: NonNullable<Extract<BossPose, { kind: 'vesper' }>['gale']>) {
  const { elapsedMs: ms, durationMs } = gust;
  const w = STAGE1_CONFIG.screenWidth;
  const c = d.c;
  const beat = ms / VESPER_GALE.beatMs;
  d.at(-w / 2, 0, 0, () => {
    c.globalAlpha *= Math.min(1, ms / 100, (durationMs - ms) / 220);
    // Long, tapered crests peel off the wings in staggered groups. The upper
    // and lower currents spread apart as they move down the bridge.
    for (let i = 0; i < 12; i++) {
      const age = beat - (i % 3) - (i % 4) * 0.11;
      if (age < 0) continue;
      const u = (age % 3) / 3;
      const x = 110 + u * (w + 228);
      const y = 298 + ((i % 4) - 1.5) * (60 + 52 * u) + 22 * Math.sin(beat * 2.5 + i * 5);
      const side = i % 2 ? 1 : -1;
      d.at(x, y, side * (0.04 + 0.05 * Math.sin(i + beat)), () => {
        c.globalAlpha *= Math.min(1, u * 6, (1 - u) * 6);
        const plume = d.grad(-300, 0, 314, 0, ['#75daff00', '#7be9ff29', '#b6faff95', '#e6ffffed']);
        d.path('M-300 5 C-183 41 -94 -48 0 0 C-88 -34 -162 53 -300 5', plume, null);
        d.stroke('M-245 16 C-156 27 -75 -34 0 0', plume, 1.8);
        d.stroke('M-212 27 Q-149 24 -98 4', '#a3f1ff69', 1.1);
        if (i % 5 === 1) {
          d.stroke('M-158 7 C-61 -6 -43 -61 -10 -39 C16 -17 -25 3 -27 -20 Q-26 -30 -18 -26',
            plume, 2.1);
        }
      }, 0.78 + (i % 3) * 0.17, side * (0.75 + u * 0.5));
    }

    // Faster filaments and airborne flecks keep the flow readable between beats.
    for (let i = 0; i < 64; i++) {
      const travel = (ms * (0.94 + (i % 5) * 0.12) + i * 397) % (w + 180);
      if (travel > 130 + ms * 1.6) continue;
      const y = 127 + (i * 137 % 366) + Math.sin(i + beat * 4) * 12;
      const len = i % 3 ? 22 + i % 7 * 19 : 6 + i % 5;
      const width = i % 3 ? 1.3 : 2.2;
      d.at(travel, y, 0.08 * Math.cos(beat * 4 + i), () => {
        c.globalAlpha *= Math.min(1, travel / 210) * (0.35 + 0.35 * Math.sin(i * 4 + beat) ** 2);
        d.poly([-len, 0, -6, -width, 2, 0, -6, width],
          d.grad(-len, 0, len, 0, ['#8fd8ff00', '#a2ecff91', '#f1ffff']), null);
      });
    }
  });
}

// Spark trails mark the initial aim only, before the moving ray appears.
function vesperLane(d: Ink, p: BossPose, u: number) {
  const h = VESPER_BREATH.halfWidth;
  const w = laneWidth / 2;
  d.c.globalAlpha *= 0.45 + 0.55 * u;
  for (const side of [-1, 1]) {
    d.at(-w, side * h - 8, 0, () => {
      const mist = d.grad(0, 0, 2 * w, 0, ['#4db4ff00', '#b9fbffcc', '#b9fbffcc', '#4db4ff00']);
      d.stroke('M0 0 Q120 -10 210 0 T420 0', mist, 2);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8 + p.t * 0.45) % 1;
        const x = (1 - a) * 2 * w;
        const y = Math.sin(i * 3 + a * 17) * 5 - a * 7;
        d.oval(x, y, 5, 1.6, '#e9ffff', null);
      }
    });
  }
}

export function tell(d: Ink, p: BossPose, m: BossMark) {
  const { shape, progress: u } = m;
  const { t } = p;
  const c = d.c;
  const pulse = Math.sin(t * 24) * 0.14 + 0.86;
  const gold = '#ffda68';
  d.at(0, 0, 0, () => {
    c.globalAlpha *= pulse;
    if (shape === 'lane' && p.kind === 'vesper') return vesperLane(d, p, u);
    if (shape === 'gaze') {
      c.globalAlpha *= 0.68 + 0.32 * u;
      c.fillStyle = d.grad(0, -85, 0, 170, ['#d007ff9a', '#730eff48', '#d38bff65', '#730eff48', '#d007ff9a']);
      c.fillRect(-laneWidth / 2, -85, laneWidth, 170);
      for (const side of [-1, 1]) {
        const y = side * (84 - 81 * u);
        d.stroke(`M-210 ${y} H210`, gold, 1.8);
      }
      for (const x of [-140, 0, 140]) {
        d.at(x, 0, 0, () => {
          d.path('M-43 0 Q0 -44 43 0 Q0 44 -43 0', '#381361a6', gold, 1.6);
          d.oval(0, 0, 15, 15, '#cf44ff', gold);
          d.oval(0, 0, 2 + u * 4, 12, '#170522', null);
          flare(d, 7, -7, 8, '#fff9d0');
        }, 0.5, 1);
      }
      return;
    }
    if (shape === 'lane' || shape === 'scorch') {
      const w = laneWidth;
      const warn = shape === 'lane';
      const h = warn ? 26 : 24;
      c.globalAlpha *= warn ? 0.57 + 0.43 * u : 0.82 * u;
      c.fillStyle = d.grad(0, -h, 0, 2 * h, ['#ff3a36b8', '#e900426b', '#ffbb7855', '#e900426b', '#ff3a36b8']);
      c.fillRect(-w / 2, -h, w, 2 * h);
      if (warn) {
        c.strokeStyle = gold;
        c.lineWidth = 2;
        c.strokeRect(-w / 2, -h, w, 2 * h);
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10 + t * 0.42) % 1;
        d.at((a - 0.5) * w, 0, 0, () => {
          c.globalAlpha *= Math.sin(a * Math.PI);
          d.stroke('M-10 -19 L0 -12 L-10 -5 M-10 5 L0 12 L-10 19', '#ffdb8f', 1.7);
        });
      }
      return;
    }
    const gaze = p.kind === 'ossian';
    const voidStep = p.kind === 'chimera';
    const nova = shape === 'nova';
    const k = 1.2 - 0.25 * u;
    const rx = nova ? 185 * (1.15 - 0.15 * u) : gaze ? 55 * (1.2 - 0.2 * u) : voidStep ? 54 : 76 * k;
    const ry = nova ? 76 * (1.15 - 0.15 * u) : gaze ? 23 : voidStep ? 22 : 32 * k;
    const color = nova ? gold : gaze ? '#7ef4ff' : '#ff4275';
    const inner = nova ? '#ff0038' : gaze ? '#0baeff' : '#a122ff';
    const base = nova ? 185 : gaze || voidStep ? 51 : 68;
    const fill = c.createRadialGradient(0, 0, 0, 0, 0, base);
    fill.addColorStop(0, inner + '22');
    fill.addColorStop(0.77, inner + '78');
    fill.addColorStop(1, inner + 'b8');
    d.at(0, 0, 0, () => {
      c.globalAlpha *= 0.5 + 0.5 * u;
      d.oval(0, 0, base, base, fill, null);
    }, 1, 0.411);
    d.oval(0, 0, rx, ry, null, color, 3);
    d.at(0, 0, 0, () => {
      wheel(d, t * 0.83, rx * 0.89, color, nova ? 20 : 7);
      if (nova) {
        for (let i = 0; i < 6; i++) {
          d.at(0, 0, i * tau / 6 - 0.5 * t, () => {
            d.stroke('M-26 -87 L0 -121 L26 -87 L0 -102 Z', '#ffab45', 2);
          });
        }
      }
    }, 1, ry / rx);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + t;
      const lift = (i * 0.39 + t * 1.5) % 1;
      d.at(Math.cos(a) * rx, Math.sin(a) * ry - lift * (nova ? 9 : 49), 0, () => {
        c.globalAlpha *= Math.sin(lift * Math.PI);
        flare(d, 0, 0, 6.7, color, 1.48);
      });
    }
  });
}
