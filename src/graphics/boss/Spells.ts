import { Ink } from './Ink';
import { STAGE1_CONFIG } from '../../data/stage1';
import { VESPER_BREATH, VESPER_GALE } from '../../data/vesper';
import type { BossPose, BossMark, BossRay, GalePose } from './Pose';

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

export const rayLength = 700;

export function beam(d: Ink, p: BossPose, ray: BossRay) {
  const { t, kind } = p;
  const c = d.c;
  const eye = kind === 'ossian';
  const hot = eye ? '#66ffff' : '#ffad4c';
  const flame = eye ? (p.phase === 2 ? '#ab40ff' : '#0a92ff') : '#f10846';
  const rim = eye ? flame : '#990abd';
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
    const band = eye ? 11 : 30;
    const r = band * 1.9;
    c.fillStyle = d.grad(0, -r, 0, 2 * r, [
      rim + '00', rim + '56', flame + 'b8', hot, silver, hot, flame + 'b8', rim + '56', rim + '00',
    ]);
    c.fillRect(0, -r, w, 2 * r);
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
    for (let i = 0; i < 25; i++) {
      const u = (i * 0.619 + t * (1 + i % 3 * 0.25)) % 1;
      const y = (i % 2 ? -1 : 1) * (0.6 * band + (i % 7) * 3 + 13 * Math.sin(u * Math.PI));
      d.at(u * w, y, 0, () => {
        c.globalAlpha *= Math.sin(u * Math.PI);
        d.poly([-28, 0, 1, -1.2, 11, 0, 1, 1.2], i % 3 ? hot : silver, null);
      });
    }
    d.at(0, 0, 0, () => {
      d.glow(0, 0, 58, flame, 0.9);
      wheel(d, -t * 4, eye ? 25 : 41, hot, 8);
      flare(d, 0, 0, 39 + Math.sin(t * 29) * 5, hot, 1.5);
    }, eye ? 1 : 0.58, 1);
    d.glow(w, 0, 41, hot, 0.9);
    d.oval(w, 0, 22, 9, hot + 'b8', null);
    flare(d, w, 0, 22, hot, -t * 6);
  });
}

export const laneWidth = 420;

// The incoming sheet is drawn left to right and mirrored once at the arena
// centre. All layers follow the same simulation clock, including on guests.
export function wingGale(d: Ink, gust: GalePose) {
  const { elapsedMs: ms, durationMs, fire } = gust;
  const w = STAGE1_CONFIG.screenWidth;
  const c = d.c;
  const beat = ms / (fire ? 180 : VESPER_GALE.beatMs);
  const spray = fire ? '#ff621c' : '#75c7ff';
  const plumeStops = fire
    ? ['#ff3c0800', '#ff521032', '#ff8b227a', '#ffe385c4', '#fff5b000']
    : ['#70a5ff00', '#7ecbff26', '#93e4ff69', '#d8fdffb9', '#ccfaff00'];
  const streakStops = fire
    ? ['#ff5c1800', '#ffa7389c', '#fff7cc']
    : ['#8fd8ff00', '#a2ecff91', '#f1ffff'];
  d.at(-w / 2, 0, 0, () => {
    c.globalAlpha *= Math.min(1, ms / (fire ? 70 : 100), (durationMs - ms) / (fire ? 130 : 220));
    // Long, tapered crests peel off the wings in staggered groups. The upper
    // and lower currents spread apart as they move down the bridge.
    for (let i = 0; i < 12; i++) {
      const age = beat - (i % 3) * (fire ? 0.45 : 1) - (i % 4) * 0.11;
      if (age < 0) continue;
      const cycle = fire ? 1.55 : 3;
      const u = (age % cycle) / cycle;
      const x = 110 + u * (w + 228);
      const y = 298 + ((i % 4) - 1.5) * (60 + 52 * u) + 22 * Math.sin(beat * 2.5 + i * 5);
      const side = i % 2 ? 1 : -1;
      d.at(x, y, side * (0.04 + 0.05 * Math.sin(i + beat)), () => {
        c.globalAlpha *= Math.min(1, u * 6, (1 - u) * 6);
        // A moving bank of spray behind each leading filament.
        d.at(-112, -6, -0.02, () => d.glow(0, 0, 1, spray, fire ? 0.22 : 0.15), 169, 27);
        const plume = d.grad(-312, 0, 340, 0, plumeStops);
        d.path('M-312 5 C-183 39 -94 -44 12 0 C-94 -38 -167 46 -312 5', plume, null);
        d.stroke('M-270 17 C-156 27 -75 -34 24 5', plume, 1.25);
        d.stroke('M-252 29 Q-109 20 -45 -29', plume, 0.8);
        d.stroke('M-155 -6 Q-56 -28 11 -2', plume, 0.75);
      }, 0.78 + (i % 3) * 0.22, side * (0.62 + 0.44 * Math.sin(i + u * 4.9)));
    }

    // Faster filaments and airborne flecks keep the flow readable between beats.
    for (let i = 0; i < 64; i++) {
      const travel = (ms * (fire ? 1.38 : 0.94 + (i % 5) * 0.12) + i * 397) % (w + 180);
      if (travel > 130 + ms * 1.9) continue;
      const y = 127 + (i * 137 % 366) + Math.sin(i + beat * 4) * 12;
      const len = i % 3 ? 22 + i % 7 * 19 : 6 + i % 5;
      const width = i % 3 ? 1.3 : 2.4;
      d.at(travel, y, 0.08 * Math.cos(beat * 4 + i), () => {
        c.globalAlpha *= Math.min(1, travel / 190) * (0.35 + 0.35 * Math.sin(i * 4 + beat) ** 2);
        d.poly([-len, 0, -6, -width, 2, 0, -6, width],
          d.grad(-len, 0, len, 0, streakStops), null);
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

function dragonLane(d: Ink, p: BossPose, u: number) {
  const w = laneWidth / 2;
  const h = 34;
  const c = d.c;
  c.globalAlpha *= 0.45 + 0.55 * u;
  // Soft tapered heat corridor without harsh rectangular box borders.
  const floor = d.grad(-w, 0, laneWidth, 0, ['#ff3a0800', '#ff4a1244', '#ff7b1c5a', '#ff4a1230', '#ff3a0800']);
  c.fillStyle = floor;
  c.beginPath();
  c.ellipse(0, 0, w, h, 0, 0, tau);
  c.fill();
  for (const side of [-1, 1]) {
    const wave = Math.sin(p.t * 14 + side) * 4;
    const edge = d.grad(-w, 0, laneWidth, 0, ['#ff480800', '#ff9d3b99', '#ffe488cc', '#ff641470', '#ff480800']);
    d.stroke(`M${-w} ${side * (h - 6)} Q-80 ${side * h + wave} 0 ${side * (h - 4)} T${w} ${side * (h - 8)}`, edge, 2.2);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12 + p.t * 0.65) % 1;
    const x = -w + a * laneWidth;
    const y = Math.sin(i * 4.1 + a * 15) * (h * 0.56);
    d.at(x, y, 0, () => {
      c.globalAlpha *= Math.sin(a * Math.PI);
      d.glow(0, 0, 8, '#ff6814', 0.55);
      d.poly([-12, 0, 2, -2, 8, 0, 2, 2], i % 2 ? '#ffe994' : '#ff8c2c', null);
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
    if (shape === 'lane' && p.kind === 'crimson_dragon') return dragonLane(d, p, u);
    if (shape === 'gaze') {
      c.globalAlpha *= 0.62 + 0.38 * u;
      // Soft ambient abyssal veil that fades cleanly toward edges instead of a hard box.
      const veil = d.grad(0, -85, 0, 170, ['#730eff00', '#8f12ff55', '#d04cff38', '#8f12ff55', '#730eff00']);
      c.fillStyle = veil;
      c.fillRect(-laneWidth / 2, -85, laneWidth, 170);
      const beamLine = d.grad(-laneWidth / 2, 0, laneWidth, 0, ['#ffd66b00', '#ffda68cc', '#fff6c7', '#ffda68cc', '#ffd66b00']);
      for (const side of [-1, 1]) {
        const y = side * (82 - 78 * u);
        d.stroke(`M-210 ${y} H210`, beamLine, 2.2);
        d.stroke(`M-210 ${y} H210`, '#d77bff88', 5);
      }
      // Compensate the 960 / laneWidth horizontal stretch so the spectral eyes stay circular.
      const unstretchX = laneWidth / 960;
      for (const x of [-135, 0, 135]) {
        d.at(x, 0, 0, () => {
          d.glow(0, 0, 44, '#b83cff', 0.45 + 0.35 * u);
          d.path('M-40 0 Q0 -38 40 0 Q0 38 -40 0', '#2a0d4ca6', gold, 1.8);
          d.oval(0, 0, 16, 16, '#c744ff', gold, 1.4);
          d.oval(0, 0, 2.2 + u * 5.2, 13, '#13041e', null);
          flare(d, 7, -7, 10 + 4 * u, '#fff9d0');
        }, unstretchX * 0.92, 0.92);
      }
      return;
    }
    if (shape === 'lane' || shape === 'scorch') {
      const w = laneWidth;
      const warn = shape === 'lane';
      const h = warn ? 28 : 25;
      c.globalAlpha *= warn ? 0.56 + 0.44 * u : 0.85 * u;
      // Organic tapered floor rift corridor with glowing soft edges (no boxy strokeRect).
      const body = d.grad(-w / 2, 0, w, 0, [
        '#b80c3600',
        warn ? '#d912468a' : '#ff3a148c',
        warn ? '#ff2454a0' : '#ff681c9e',
        warn ? '#d9124672' : '#ff3a1468',
        '#b80c3600',
      ]);
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(0, 0, w * 0.5, h, 0, 0, tau);
      c.fill();
      // Hot inner center seam
      const seam = d.grad(-w / 2, 0, w, 0, ['#ffbc6800', '#ffae5470', '#fff0b2a8', '#ffae5470', '#ffbc6800']);
      c.fillStyle = seam;
      c.beginPath();
      c.ellipse(0, 0, w * 0.46, warn ? 7 + 5 * u : 10 * u, 0, 0, tau);
      c.fill();
      if (warn) {
        const edgeGrad = d.grad(-w / 2, 0, w, 0, ['#ffd66800', '#ff6454cc', '#ffeb99f0', '#ff6454cc', '#ffd66800']);
        for (const side of [-1, 1]) {
          const ey = side * (h * (1 - 0.14 * u));
          d.stroke(`M${-w * 0.48} ${ey} Q0 ${ey + side * 4} ${w * 0.48} ${ey}`, edgeGrad, 2);
        }
        for (let i = 0; i < 9; i++) {
          const a = (i / 9 + t * 0.58) % 1;
          d.at((a - 0.5) * w * 0.9, 0, 0, () => {
            c.globalAlpha *= Math.sin(a * Math.PI);
            d.stroke('M-11 -16 L2 -9 L-11 -2 M-11 2 L2 9 L-11 16', '#ffe49e', 1.9);
            d.poly([-6, 0, 4, -2.2, 11, 0, 4, 2.2], '#fff7d4', null);
          });
        }
      } else {
        // Smoldering scorched fissures & rising embers left in the beam's wake.
        const crack = d.grad(-w / 2, 0, w, 0, ['#ff5a1800', '#ff8b2c', '#fff4a6', '#ff8b2c', '#ff5a1800']);
        d.stroke(`M${-w * 0.44} 2 L${-w * 0.25} -6 L${-w * 0.08} 5 L${w * 0.12} -5 L${w * 0.28} 4 L${w * 0.44} -2`, crack, 2.4);
        for (let i = 0; i < 10; i++) {
          const lift = (i * 0.37 + t * 1.8) % 1;
          const ex = ((i - 4.5) / 5) * w * 0.42;
          const ey = Math.sin(i * 3.2) * 10 - lift * 22;
          d.at(ex, ey, 0, () => {
            c.globalAlpha *= Math.sin(lift * Math.PI);
            d.oval(0, 0, 2.2, 2.2, '#ffe694', null);
          });
        }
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
