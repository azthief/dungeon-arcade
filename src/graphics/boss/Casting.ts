import type { BossPose, FistPose } from './Pose';
import { Ink } from './Ink';
import { flare, wheel } from './Spells';
import { bossFrame } from './BossFrames';
import { boltPath } from '../fx/Bolt';
import { IGNIS_VENT } from '../../systems/BossTactics';

const tau = 2 * Math.PI;

function sparks(d: Ink, t: number, r: number, color: string, inward = false) {
  for (let i = 0; i < 10; i++) {
    const u = (i * 0.619 + t * 1.85) % 1;
    const l = r * (0.24 + (inward ? 1 - u : u) * 0.76);
    d.at(0, 0, i * 2.4 + u * 0.61, () => {
      d.c.globalAlpha *= Math.sin(u * Math.PI);
      d.glow(l, 0, 6, color);
      d.poly([l - 8, -1, l, -1.6, l + 3, 1, l, 1.3], i % 2 ? color : '#fff5cb', null);
    });
  }
}

function charge(d: Ink, t: number, x: number, y: number, color: string, radius: number) {
  d.at(x, y, 0, () => {
    const r = radius + 2 * Math.sin(t * 22);
    d.glow(0, 0, r * 1.6, color, 0.6);
    sparks(d, t, Math.min(52, r + 15), color, true);
    d.at(0, 0, 0, () => wheel(d, -t * 3.2, r, color), 0.84, 1);
    flare(d, 0, 0, 0.7 * r, color, t);
  });
}

function slipstream(d: Ink, t: number, color: string, width = 130) {
  // Broken ribbons curl around the outer edge of a charging body.
  for (let i = 0; i < 10; i++) {
    const u = (t * 2.83 + 0.377 * i) % 1;
    const x = 49 - (width - 32) * u;
    const y = -77 + 41 * Math.cos(i * 2.4);
    d.at(x, y, 0, () => {
      d.c.globalAlpha *= Math.sin(u * Math.PI);
      d.path('M-74 8Q-16 2 0 -3 L19 -1 Q-18 -1 -74 8',
        d.grad(-74, 0, 87, 0, [color + '00', color, '#fff0c9']), null);
      flare(d, 0, -1, 5.6, color);
    });
  }
}

function gust(d: Ink, t: number, color: string, size = 1) {
  for (let i = 0; i < 4; i++) {
    const u = (t * 2.34 + i * 0.25) % 1;
    d.at(15 + u * 45, -97 + i * 21, -0.13, () => {
      d.c.globalAlpha *= Math.sin(u * Math.PI);
      d.path('M-97 -31 C124 -65 183 59 -109 43 C132 39 124 -52 -97 -31',
        d.grad(-90, 0, 178, 0, [color + '00', color, '#ffffe2']), null);
      d.stroke('M14 -26 Q131 4 37 34', color + 'aa', 1.1);
    }, size, size * (0.59 + u * 0.51));
  }
}

function storm(d: Ink, t: number, x: number, y: number, r: number, color: string) {
  d.at(x, y, 0, () => {
    const c = d.c;
    const radius = r * (0.28 + 0.024 * Math.sin(21 * t));
    const halo = color.startsWith('#ff') ? '#f12413' : '#3e46ff';
    d.glow(0, 0, r, halo, 0.54);
    c.globalCompositeOperation = 'lighter';
    // Short-lived forks converge in staggered waves on a rotating ball of charge.
    for (let i = 0; i < 9; i++) {
      const cycle = 4.6 * t + i * 0.618;
      const seed = Math.floor(cycle) * 17531 + i * 73;
      const u = cycle % 1;
      const length = r * (1.03 - u * 0.48);
      d.at(0, 0, 2.4 * i + t * 1.6 + 0.51 * Math.sin(seed), () => {
        c.globalAlpha *= Math.sin(u * Math.PI);
        const path = new Path2D();
        const pts = boltPath([0, 0], [length, 0], seed);
        for (const pt of pts) {
          pt[1] *= 1.7;
          path.lineTo(...pt);
        }
        const branch = pts[Math.floor(pts.length / 2)];
        path.moveTo(...branch);
        for (const pt of boltPath(branch, [length * 0.82, (i % 2 ? 1 : -1) * length * 0.29], seed + 53)) {
          path.lineTo(...pt);
        }
        c.lineWidth = 3.2;
        c.strokeStyle = d.grad(0, 0, length, 0, [halo, color + '6e', color + '00']);
        c.stroke(path);
        c.lineWidth = 0.8;
        c.strokeStyle = d.grad(0, 0, length, 0, ['#ffffff', '#edffff', color + '00']);
        c.stroke(path);
      });
    }
    for (let i = 0; i < 23; i++) {
      const u = (i * 0.61 + t * 1.53) % 1;
      d.at(0, 0, i * 2.4 + u * u * 2.9, () => {
        const a = r * (1 - 0.93 * u);
        c.globalAlpha *= Math.sin(u * Math.PI);
        d.oval(a, 0, 1.6 + 3 * u, 0.8, i % 3 ? color : '#ffffff', null);
      });
    }
    d.glow(0, 0, radius * 2.1, color);
    d.glow(0, 0, radius * 1.12, '#efffff', 0.99);
    for (let i = 0; i < 3; i++) {
      d.at(0, 0, i * 2.1 + t * (i % 2 ? 4.6 : -3.9), () => {
        d.path('M-1.44 0C-1.5 -1.09 0 -1.44 1.28 -0.33C0 -1.23 -1.1 -0.96 -1.44 0',
          d.grad(-1.5, 0, 3, 0, [color + '00', '#ffffff', color + '00']), null);
      }, radius * (1.1 + i * 0.28), radius);
    }
    d.at(0, 0, 0, () => d.glow(0, 0, 1, '#ffffff', 0.83), radius * 2.8, 1.55);
  });
}

// Carmilla keeps her human animation sheet through the first round. In
// arachne form the strands stretch between her raised forelegs.
function crimson(d: Ink, p: BossPose) {
  const { t, state } = p;
  const spider = p.phase > 1;
  const rose = '#ff3568';
  if (state === 'siphon_cast' || state === 'phase2_roar') {
    d.at(spider ? 49 : 42, spider ? -77 : -65, 0, () => {
      const r = 51;
      d.glow(0, 0, r, rose);
      for (let i = 0; i < 8; i++) {
        d.at(0, 0, i * tau / 8 + Math.sin(t * 3) * 0.18, () => {
          d.stroke('M9 0L58 0 M42 0 Q27 11 30 30 M28 0 Q18 8 20 20 M17 0 Q11 5 12 12', '#ff7da3b4', 1.6);
          const f = 1 - ((i / 8 + t * 1.89) % 1);
          flare(d, f * 42, 0, 6.4, rose);
        }, r / 42);
      }
      d.path('M0 -20C-3 -7 -14 0 -10 9C-6 19 8 17 11 7C13 0 3 -9 0 -20',
        d.grad(-7, 0, 17, 0, [rose, '#520c32', rose]), '#ffdbbf', 1.5);
      flare(d, -5, 1, 8, rose, -1);
    }, spider ? 1 : 0.79);
  } else if (state === 'dash_slash') {
    slipstream(d, t, rose);
  } else if (state === 'dash_windup') {
    charge(d, t, spider ? 64 : 49, -56, rose, 20);
  } else if (state === 'dive_drop' || state === 'dive_leap') {
    for (let i = 0; i < 7; i++) {
      const u = (t * 2.74 + i * 0.38) % 1;
      const x = Math.sin(i * 2.4) * 60;
      d.at(x, -37 - u * 113, 0.13 * Math.sin(i), () => {
        d.c.globalAlpha *= Math.sin(u * Math.PI);
        d.path('M0 12L-2 -26L0 -58L2 -27', d.grad(0, -56, 0, 68, [rose + '00', rose, '#ffd5a5']), null);
        flare(d, 0, -17, 8, rose, 1.53);
      });
    }
  }
}

export function furnaceHand(d: Ink, h: FistPose, t: number) {
  const grounded = h.state === 'embedded';
  const charging = h.state === 'windup' || h.state === 'sweep_windup';
  const moving = h.state === 'slamming' || h.state === 'sweeping';
  if (!grounded && !charging && !moving) return;
  const color = grounded ? '#ffe766' : '#ff7423';
  const sweep = h.state.startsWith('sweep');
  if (moving || charging) {
    for (let i = 0; i < 5; i++) {
      const x = sweep ? -21 : -25 + 11 * i;
      const y = sweep ? i * 8 - 15 : 20 - Math.abs(x) * 0.33;
      d.at(x, y, sweep ? 1.38 : -0.18, () => {
        d.flame(0, 0, moving ? 1.35 : 0.26 + 0.47 * h.windup, t + i * 1.07, color);
      });
    }
  }
  d.at(-6, 0, 0, () => {
    sparks(d, t, 39, color, charging);
    if (grounded) {
      for (let i = 0; i < 3; i++) {
        flare(d, i * 18 - 17, 12, 7 + 3 * Math.sin(19 * t + i), color, 1.04);
      }
    }
  });
}

// Accent active attack poses; don't project any new strike footprints.
export function casting(d: Ink, p: BossPose) {
  const { state, t } = p;
  switch (p.kind) {
    case 'arachne':
      return crimson(d, p);
    case 'malakor':
      if (state === 'lightning_cast') storm(d, t, 36, -124, 71, '#ff5c3d');
      else if (state === 'charge_dash') slipstream(d, t, '#ff972c');
      break;
    case 'minotaur':
      if (state === 'bull_charge') slipstream(d, t, '#ff9218');
      if (state === 'axe_whirlwind') gust(d, t, '#ff9623', 1.24);
      if (state === 'earth_cleave_windup') charge(d, t, -43, -166, '#ffa230', 26);
      if (state === 'bull_charge_windup') d.at(59, -80, 0, () => sparks(d, t, 48, '#ff9312', true));
      break;
    case 'mimic':
      if (state === 'swallow') {
        const pulse = 0.5 - 0.5 * Math.cos(t * 4 * Math.PI);
        d.glow(2, -47, 52 + 12 * pulse, '#ff184d', 0.4 + pulse * 0.5);
        d.pair(() => d.at(56 + pulse * 6, -44, 0, () => {
          d.stroke('M-4 -16 Q10 1 -3 14 M4 -12 Q14 1 5 9', '#ffa68a', 2.2);
        }));
      }
      if (state === 'coin_spit') {
        for (let i = 0; i < 6; i++) {
          const a = i * tau / 6 + t * 9;
          d.at(47 + 26 * Math.cos(a), -57 + 19 * Math.sin(a), a, () => {
            d.oval(0, 0, 5, 7, '#e18918', '#fff5a3');
            d.stroke('M0 -4L0 4', '#fff5a3');
            flare(d, -3, -3, 6, '#ffc008');
          });
        }
      }
      if (state === 'tongue_windup') d.at(43, -57, 0, () => sparks(d, t, 33, '#ff5b89', true));
      break;
    case 'gargoyle': {
      const color = p.azure ? '#3cceff' : '#ff3357';
      if (state === 'blood_cross') {
        charge(d, t, 44, -84, color, 31);
        d.at(44, -84, 0, () => {
          for (let i = 0; i < 4; i++) d.at(0, 0, i * tau / 4, () => {
            d.poly([2, 0, 34, -3, 55, 0, 34, 3], color, null);
            d.stroke('M6 0L51 0', '#fffbed', 1.4);
          });
        });
      } else if (state === 'sky_dive') slipstream(d, t, color);
      break;
    }
    case 'cerberus':
      if (state === 'magma_eruption') {
        for (let i = 0; i < 7; i++) d.flame(17 * i - 52, -10, 0.63 + Math.cos(i * 3 + t * 12) * 0.32, t, '#ff6518');
      }
      break;
    case 'griffin':
      if (p.enthralled) {
        d.at(0, -155 + 5 * Math.sin(t * 3), 0, () => {
          d.glow(0, 0, 39, '#c362ff');
          d.path('M-21 0Q0 -21 21 0Q0 21 -21 0', '#170728', '#f2ceff');
          d.oval(0, 0, 8, 8, '#7cffe8', '#9a6cff');
          d.oval(0, 0, 2.4, 6, '#16102b', null);
        });
      }
      if (state === 'thunder_call') storm(d, t, 48, -105, 87, '#51cfff');
      if (state === 'storm_swoop') slipstream(d, t, '#6ee4ff');
      if (state === 'gale_flap') gust(d, t, '#68ceff');
      break;
    case 'chimera':
      if (state === 'serpent_venom') d.at(94, -124, 0, () => {
        sparks(d, t, 33, '#76ff40');
        for (let i = 0; i < 6; i++) {
          const f = (i * 0.35 + t * 2) % 1;
          d.at(12 + 28 * Math.sin(i), f * 59, 0, () => {
            d.c.globalAlpha *= Math.sin(f * Math.PI);
            d.oval(0, 0, 2.3, 4, '#82ff38', '#ceffa3', 1);
          });
        }
      });
      if (state === 'lion_roar_windup') charge(d, t, 80, -112, '#ff7543', 22);
      if (state === 'abyss_blink_strike') slipstream(d, t, '#ac43ff');
      break;
    case 'ossian':
      if (state.startsWith('petrify')) charge(d, t, 24, -55, '#ffac39', 28);
      if (state.endsWith('_cast')) {
        d.at(7, -70, 0, () => {
          const color = p.phase > 1 ? '#a354ff' : '#4cfcff';
          sparks(d, t, 76, color, true);
          for (let j = 0; j < 5; j++) {
            const a = j * tau / 5 + t * 2.38;
            flare(d, 69 * Math.cos(a), 60 * Math.sin(a), 13, color, a);
          }
        });
      }
      break;
    case 'vesper':
      if (p.eye) {
        const color = p.phase === 2 ? '#bd83ff' : '#58ddff';
        const frame = bossFrame(p);
        if (frame === 3) {
          // The raised chest gathers the storm before the roar.
          storm(d, t, 50, -98, 8 + 32 * (p.eye.elapsedMs / p.eye.warningMs), color);
        } else if (frame === 7) {
          const seed = Math.floor(p.eye.elapsedMs / 92);
          d.glow(4, -92, 39, color, 0.77);
          for (const side of [-1, 1]) {
            const path = boltPath([5, -94], [side * 95, -137 + side * 32], seed * 889 + side);
            const arc = 'M' + path.join('L');
            d.stroke(arc, color + '7a', 5);
            d.stroke(arc, '#effbff', 1.2);
          }
          flare(d, 4, -92, 12 + 5 * Math.sin(t * 14), color);
        }
      }
      if (state === 'storm_call') storm(d, t, 60, -172, 82, '#669aff');
      if (state === 'wing_windup') d.at(20, -78, 0, () => sparks(d, t, 62, '#86faff', true));
      if (state === 'wing_charge') storm(d, t, 72, -64, 12 + (p.windup ?? 0) * 33, '#43dfff');
      else if (state === 'breath_windup' && p.windup !== undefined) storm(d, t, 84, -168, 21 + p.windup * 37, '#43dfff');
      if (state === 'swoop_rush' || state === 'wing_rush') slipstream(d, t, '#5be6ff', 188);
      break;
    case 'crimson_dragon':
      if (state === 'meteor_roar') storm(d, t, 64, -172, 92, '#ff6e24');
      if (p.windup !== undefined) storm(d, t, 88, -166, 24 + p.windup * 40, '#ff8e33');
      if (state === 'swoop_rush') slipstream(d, t, '#ff7733', 195);
      if (state === 'wing_buffet' || state === 'wing_flap') gust(d, t, '#ff9c59', 1.38);
      break;
    case 'ignis':
      if (p.windup !== undefined && !p.orbFan) {
        const heat = p.windup;
        d.at(IGNIS_VENT.x, IGNIS_VENT.y, 0, () => {
          d.glow(0, 0, 43, '#ff5115', 0.86);
          sparks(d, t, 54, '#ffa71b', true);
          flare(d, 0, 0, 9 + heat * 27, '#ff9320', t);
        });
      }
      if (p.open) d.at(-42, -70, 0, () => {
        sparks(d, t, 57, '#ffbe40');
        wheel(d, t * 1.46, 43, '#ffb72a', 9);
      });
      break;
    case 'archdemon':
    case 'corona':
      if (p.ray) {
        // A pair of streams from the crown and chest focus on the forward seal.
        const x = p.kind === 'archdemon' ? 21 : 0;
        const y = p.kind === 'archdemon' ? -164 : -103;
        const hot = p.ray.charge === undefined;
        d.at(x, y, 0, () => {
          d.c.globalAlpha *= p.ray?.fade ?? 1;
          const dx = 72 - x;
          const dy = -63 - y;
          for (const s of [-1, 1]) {
            const bow = 18 * s * Math.sin(t * 16) + 23;
            const curve = `M0 0 C${dx} ${s * bow} ${dx + s * bow} ${dy - 12} ${dx} ${dy}`;
            d.stroke(curve, '#ff1347bd', hot ? 8 : 4);
            d.stroke(curve, '#ffd467', hot ? 2.5 : 1.5);
          }
          flare(d, 0, 0, hot ? 26 : 17, '#ff3a0c', t * 2);
          flare(d, dx, dy, hot ? 35 : 21, '#ff4067', -t * 2.5);
        });
      } else if (state === 'summon_cast') {
        charge(d, t, 0, -140, '#ff4371', 45);
      } else if (state === 'meteor_cast') {
        for (let i = 0; i < 5; i++) {
          const a = i * 0.78 + 0.15 * Math.sin(t * 5);
          d.flame(Math.cos(a) * 92, -115 - 62 * Math.sin(a), 0.95 + 0.2 * Math.cos(i + t * 12), t, '#ff4067');
        }
      } else if (state === 'chain_dash_rush') slipstream(d, t, '#ff3d47');
      break;
  }
}
