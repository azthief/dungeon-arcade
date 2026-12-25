import type { Ink } from '../boss/Ink';
import { boltPath } from './Bolt';
import type { ProjectileKind, ProjectileSkin } from '../../entities/Projectile';

const tau = 2 * Math.PI;
type Colors = [string, string, string];
export type Design = ProjectileKind | ProjectileSkin | 'venom_web';

export const elemental = new Set<Design>([
  'storm_bolt', 'magma_orb', 'hound_orb', 'cultist_orb', 'soul_orb', 'lich_skull', 'ossian_skull', 'cultist_soul',
  'blood_wave', 'carmilla_wave', 'eclipse_slash', 'ashvael_slash', 'magma_web', 'venom_web', 'carmilla_web', 'carmilla_snare',
  'lava_wave', 'ignis_wave', 'ignis_orb', 'boss_shockwave', 'oil_flask', 'holy_flask', 'holy_orb',
]);

// Use the same moving current for the broad glow, the ribbons and the
// incandescent filaments. Everything here is baked, never run per projectile.
function current(d: Ink, a: number, length: number, spread: number, [edge, mid, hot]: Colors, fire: boolean, baseY = 0) {
  const c = d.c;
  d.at(-29, baseY, 0, () => d.glow(0, 0, 1, edge, 0.56), 73, spread * 1.85);
  d.at(-16, baseY, 0, () => d.glow(0, 0, 1, mid, 0.54), 58, spread * 0.9);
  const plasma = d.grad(-length, 0, length, 0, [edge + '00', edge + '55', mid + 'bd', hot]);
  const white = d.grad(-length, 0, length, 0, [mid + '00', mid + '51', hot + 'ab', '#fffff9']);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? -1 : 1;
    const wave = a + i * 2.4;
    const dx = length * (0.78 + 0.16 * Math.cos(wave) + 0.06 * Math.sin(i * 12));
    const width = spread * side * (0.88 - i / 15);
    const ribbon = new Path2D();
    const lower: number[] = [];
    for (let j = 0; j <= 24; j++) {
      const u = j / 24;
      const x = 5 - u * dx;
      const phase = wave - 10 * u;
      const fold = 0.32 * Math.sin(phase) + 0.17 * Math.cos(phase * 2 + i);
      const lift = fire ? u * u * 18 : 0;
      const y = baseY + width * (Math.sin(Math.min(u * 10, Math.PI / 2)) * (1 - u * 0.62) + fold) - lift;
      const w = (i < 5 ? spread * 0.34 : 1.2) * (0.6 + fold) * Math.sin(Math.PI * Math.sqrt(u));
      ribbon.lineTo(x, y - w);
      lower.push(x, y + w);
    }
    for (let k = lower.length - 2; k >= 0; k -= 2) ribbon.lineTo(lower[k], lower[k + 1]);
    c.fillStyle = i === 6 || i === 10 ? white : plasma;
    c.fill(ribbon);
  }
}

function sparks(d: Ink, u: number, height: number, [edge, mid, hot]: Colors, fire: boolean, low = false) {
  const count = low ? 26 : 22;
  for (let i = 0; i < count; i++) {
    const p = (u + i * 0.618034) % 1;
    const k = Math.sin(i * 32.8);
    const x = (low ? 10 : 4) - (low ? 96 : 83 + 22 * k) * p;
    const y = low
      ? 9 - Math.sin(p * Math.PI) * (24 + 16 * Math.abs(k))
      : Math.cos(17.7 * i) * height * (0.35 + p * 0.58) - (fire ? p * 16 : 0);
    const size = (0.78 + 0.38 * k) * Math.sin(p * Math.PI);
    d.at(x, y, low ? -0.25 : -y / 110, () => {
      d.glow(0, 0, 4.5, i % 2 ? edge : mid, 0.72);
      d.oval(0, 0, 1.9 + Math.cos(7 * i), 0.9, i % 3 ? hot : mid, null);
    }, size);
  }
}

export function elementalWake(d: Ink, kind: Design, u: number, colors: Colors, trail?: HTMLImageElement) {
  const a = u * tau;
  const [edge, mid, hot] = colors;
  const fire = kind === 'magma_orb' || kind === 'hound_orb' || kind === 'ignis_orb' || kind === 'oil_flask' || kind === 'lava_wave';
  const storm = kind === 'storm_bolt';
  const soul = kind === 'soul_orb' || kind === 'lich_skull' || kind === 'ossian_skull' || kind === 'cultist_soul';
  const web = kind === 'magma_web' || kind === 'venom_web';
  const slash = kind === 'eclipse_slash' || kind === 'ashvael_slash' || kind === 'blood_wave' || kind === 'carmilla_wave';
  const low = kind === 'lava_wave' || kind === 'boss_shockwave';
  const flask = kind === 'oil_flask' || kind === 'holy_flask';
  const holy = kind === 'holy_orb' || kind === 'holy_flask';

  if (kind === 'cultist_orb' && trail) {
    // The painted fork meets the rim of the eye. Hot threads break away
    // from the two tips and cool as they travel down the wake.
    d.at(-27, 0, 0, () => d.glow(0, 0, 1, mid, 0.75), 86, 28);
    d.c.drawImage(trail, -123, -37, 126, 74);
    d.c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const p = (u + i * 0.618) % 1;
      const side = i % 2 ? 1 : -1;
      const y = 15 - 11 * p + 6 * Math.sin(p * 9 + i);
      d.at(-4 - p * 92, side * y, -side * 0.26 * Math.cos(p * 9 + i), () => {
        d.c.globalAlpha *= Math.sin(p * Math.PI) * 0.84;
        d.glow(0, 0, 9, mid);
        d.path('M7 0 Q0 5 -8 0 T-26 -1 Q-19 -6 -9 -3 T7 0Z',
          d.grad(-26, 0, 33, 0, [edge + '00', mid, hot]), null);
      }, 0.65 + p * 0.7, side * (0.4 + p * 0.6));
    }
    d.glow(0, 0, 37, mid, 0.86);
    sparks(d, u, 34, colors, false);
    return;
  }
  if (slash) {
    // A thinning crescent rolls off each cutting edge.
    const crescent = d.grad(-102, 0, 114, 0, [edge + '00', edge + '8c', mid + 'cc', hot]);
    for (let i = 0; i < 9; i++) {
      const p = (u + i * 0.618034) % 1;
      const y = 26 + Math.sin(a + i * 2.4) * 8;
      d.at(-p * 58, 0, 0, () => {
        d.c.globalAlpha *= 0.88 * Math.sin(p * Math.PI);
        d.path('M-52 40Q-8 39 19 0Q-2 33 -21 38Z', crescent, null);
      }, 1, (i % 2 ? 1 : -1) * y / 32);
    }
    d.at(-21, 0, 0, () => d.glow(0, 0, 1, mid, 0.82), 60, 24);
  } else if (low) {
    // Ground-skimming magma surf / seismic shock wake hugging the lane floor.
    current(d, a, 108, 10, colors, kind === 'lava_wave', 7);
    const crest = d.grad(-98, 0, 104, 0, [edge + '00', edge + '88', mid + 'd4', hot]);
    for (let i = 0; i < 6; i++) {
      const p = (u + i * 0.618034) % 1;
      const lift = Math.sin(p * Math.PI) * 16;
      d.at(-p * 74, 8 - lift * 0.5, -0.22, () => {
        d.c.globalAlpha *= Math.sin(p * Math.PI) * 0.85;
        d.path('M-26 6Q-6 -12 10 0Q-4 -4 -26 6Z', crest, null);
      }, 0.8 + p * 0.5, 0.7 + (1 - p) * 0.4);
    }
  } else if (web) {
    // Sticky dripping molten/acid silk trails peeling off the web cluster.
    current(d, a, 76, 10, colors, false);
    const strand = d.grad(-82, 0, 86, 0, [edge + '00', mid + 'd8', hot]);
    for (let i = 0; i < 5; i++) {
      const phase = a + i * 1.3;
      const side = (i - 2) * 5.2;
      const sy = side + Math.sin(phase) * 4;
      const midY = side * 1.35 + Math.cos(phase * 1.5) * 6;
      d.stroke(`M4 ${side * 0.6}Q-26 ${midY} -68 ${sy}`, strand, i % 2 ? 2.1 : 1.3);
      const dropU = (u + i * 0.37) % 1;
      const dx = -8 - dropU * 62;
      const dy = side * (0.7 + dropU * 0.7) + dropU * dropU * 14;
      d.oval(dx, dy, 2.6 * (1 - dropU * 0.5), 1.8 * (1 - dropU * 0.5), hot, edge, 0.7);
    }
  } else {
    current(d, a, storm ? 119 : flask ? 78 : 104, flask ? 10 : storm ? 12 : 15, colors, fire);
  }

  d.glow(1, low ? 6 : 0, flask ? 28 : 39, edge, flask ? 0.54 : 0.48);
  d.glow(1, low ? 6 : 0, (flask ? 18 : 26) + 4 * Math.sin(a), mid, 0.64);

  if (storm) {
    stormArc(d, u);
  } else if (holy) {
    // Orbiting sacred filigree arcs + bright star motes for Holy Orb & Holy Flask.
    for (let i = 0; i < 3; i++) {
      d.at(-8, 0, tau * (u / 2 + i / 3), () => {
        d.path('M-20 2Q-22 -12 -4 -18Q-17 -12 -20 2', mid, null);
        d.glow(-12, -14, 6, hot, 0.7);
      });
    }
  } else if (!slash && !web && !low) {
    // Wisps peel away from the rim. Flames curl upwards as they cool.
    for (let i = 0; i < 9; i++) {
      const t = (u + i * 0.618034) % 1;
      const side = i % 2 ? 1 : -1;
      const r = (flask ? 8 : 12) + t * (soul ? 9 : 7);
      d.at(8 - (flask ? 46 : 58) * t, side * r - (fire ? 10 * t : 0), -side * 0.26, () => {
        d.c.globalAlpha *= Math.sin(t * Math.PI);
        d.glow(0, 0, 9, mid, 0.55);
        d.path('M8 4Q0 -3 -9 0Q-15 3 -24 -6C-11 -1 -7 -8 8 4',
          d.grad(-24, 0, 32, 0, [edge + '00', mid, hot]), null);
      }, 0.8 + t, side * (0.5 + t));
    }
  }
  sparks(d, u, slash ? 42 : fire ? 28 : flask ? 22 : 32, colors, fire, low);
}

function stormArc(d: Ink, u: number) {
  const c = d.c;
  const a = u * tau;
  for (let i = 0; i < 3; i++) {
    const k = i - 1;
    const path = new Path2D();
    const branch = new Path2D();
    // Hold a channel for two frames while the surrounding gas rolls back.
    const seed = (i * 4 + Math.floor(u * 4) + 8) * 97531;
    const channel = boltPath([12, 0], [-115, k * 6], seed);
    for (const [j, [x, dy]] of channel.entries()) {
      const y = dy * 0.75 + k * 13 * Math.sin(Math.PI * j / (channel.length - 1));
      path.lineTo(x, y);
      if (k && j % 5 === i && j > 3 && x > -94) {
        const b = k * (9 + 4 * Math.sin(a + j));
        branch.moveTo(x, y);
        for (const pt of boltPath([x, y], [x - 26, y + b], seed + j * 31)) branch.lineTo(...pt);
      }
    }
    const energy = k ? 0.7 : 1.2;
    c.lineWidth = 5 * energy;
    c.strokeStyle = d.grad(-105, 0, 111, 0, ['#594bff00', '#194dff65', '#45acff91']);
    c.stroke(path);
    c.lineWidth = 1.4 * energy;
    c.strokeStyle = d.grad(-118, 0, 97, 0, ['#395dff00', '#54bdffdf', '#f2ffff']);
    c.stroke(path);
    c.lineWidth = 0.74;
    c.stroke(branch);
  }
}
