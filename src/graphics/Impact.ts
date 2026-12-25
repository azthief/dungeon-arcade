import Phaser from 'phaser';
import { spellImage } from './fx/SpellArt';
import { animateSpell, shockwave } from './fx/SpellEffects';

export const impactProfiles = {
  block:  { stop: 24, radius: 30, shake: 0.002, duration: 58 },
  light:  { stop: 30, radius: 39, shake: 0.003, duration: 65 },
  combo:  { stop: 46, radius: 52, shake: 0.004, duration: 82 },
  heavy:  { stop: 82, radius: 74, shake: 0.007, duration: 118 },
  finish: { stop: 98, radius: 88, shake: 0.009, duration: 155 },
};

export type ImpactKind = keyof typeof impactProfiles;
export interface Impact {
  kind: ImpactKind;
  x: number;
  y: number;
  dir: 1 | -1;
  angle: number;
  color: number;
}

const add = Phaser.BlendModes?.ADD ?? 1;
const out = (v: number) => 1 - (1 - v) ** 3;

function hash(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Kinetic directional melee hit impact: additive flash bloom, razor slash cross-cut,
// asymmetric dark-rimmed spark burst, and velocity-stretched directional shards.
export function showImpact(scene: Phaser.Scene, hit: Impact): void {
  const { radius, shake, duration } = impactProfiles[hit.kind];
  const big = hit.kind === 'heavy' || hit.kind === 'finish';
  const medium = big || hit.kind === 'combo';
  const hue = hit.kind === 'finish' ? 0xff7b23 : hit.color === 0xfff0b3 ? 0xffb02e : hit.color;
  const seed = Math.round(hit.x * 7 + hit.y * 13 + hit.angle * 3);
  const rotRad = ((hit.angle * hit.dir) * Math.PI) / 180 + (hash(0, seed) - 0.5) * 0.24;

  // 1. Hot additive contact bloom + directional razor cross-flash
  const bloom = spellImage(scene, 'light', hit.x, hit.y, radius * 2.1, radius * 1.65)
    .setDepth(5097)
    .setTint(hue)
    .setRotation(rotRad)
    .setBlendMode(add);
  const cut = spellImage(scene, 'star', hit.x, hit.y, radius * 2.5, radius * 0.44)
    .setDepth(5100)
    .setTint(hit.kind === 'block' ? 0xb8f4ff : 0xfff8dc)
    .setRotation(rotRad)
    .setBlendMode(add);

  // 2. Dark-rimmed kinetic starburst (varied per hit, stretched along cut direction)
  const burst = scene.add.graphics().setPosition(hit.x, hit.y).setDepth(5099).setRotation(rotRad);
  const rayCount = big ? 9 : 7;
  const rays = Array.from({ length: rayCount }, (_, i) => {
    const baseA = (i / rayCount) * Math.PI * 2 + (hash(i + 3, seed) - 0.5) * 0.36;
    const along = Math.abs(Math.cos(baseA));
    const len = radius * (0.38 + 0.68 * along + 0.28 * hash(i + 17, seed));
    const w = radius * (0.08 + 0.07 * hash(i + 29, seed));
    return { a: baseA, len, w };
  });
  const drawRay = (a: number, len: number, hw: number, color: number, alpha: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    burst.fillStyle(color, alpha);
    burst.fillTriangle(-s * hw, c * hw, c * len, s * len, s * hw, -c * hw);
  };
  for (const [scale, wMult, col, a] of [
    [1.08, 1.32, 0x3b1018, 0.85],
    [1.0, 1.0, hue, 0.96],
    [0.72, 0.56, 0xfffdf5, 1],
  ] as const) {
    for (const r of rays) drawRay(r.a, r.len * scale, r.w * wMult, col, a);
  }
  // Sharp diagonal slash seam cutting through the hit core
  burst.fillStyle(0xffffff, 0.98).fillEllipse(0, 0, radius * 1.45, Math.max(3, radius * 0.11));
  burst.fillStyle(0xffffff, 1).fillCircle(0, 0, radius * 0.14);

  // 3. Velocity-stretched spark needles flying through the cut vector
  const shards = scene.add.graphics().setPosition(hit.x, hit.y).setDepth(5098).setBlendMode(add);
  const count = big ? 13 : medium ? 9 : 6;
  const bits = Array.from({ length: count }, (_, i) => {
    const spread = (i / Math.max(1, count - 1) - 0.5) * 2.45 + (hash(i + 41, seed) - 0.5) * 0.35;
    const a = (hit.dir < 0 ? Math.PI : 0) + rotRad * 0.5 + spread;
    const dist = radius * (0.72 + 0.85 * hash(i + 59, seed));
    return {
      dx: Math.cos(a) * dist,
      dy: Math.sin(a) * dist,
      w: (big ? 2.4 : 1.8) + hash(i + 73, seed) * 1.4,
      hot: i % 3 === 0,
    };
  });

  if (medium) {
    shockwave(scene, hit.x, hit.y, radius * (big ? 1.18 : 0.9), radius * (big ? 1.18 : 0.9), hue, duration + 135);
  }

  animateSpell(scene, duration + 150, [bloom, cut, burst, shards], (p) => {
    const fast = Math.min(1, p * 1.65);
    const e = out(p);
    const burstFade = Math.max(0, 1 - fast ** 1.25);
    bloom.setAlpha(0.75 * burstFade).setScale(0.85 + 0.55 * fast);
    cut.setAlpha(burstFade ** 1.4).setDisplaySize(radius * (2.1 + 1.4 * fast), Math.max(2, radius * 0.42 * burstFade));
    burst.setScale(hit.dir * (0.72 + 0.52 * out(fast)), 0.72 + 0.52 * out(fast)).setAlpha(burstFade);

    shards.clear();
    const sf = (1 - p) ** 1.3;
    for (const b of bits) {
      const u0 = Math.max(0, p - 0.24 * (1 - p * 0.4));
      const x1 = b.dx * e;
      const y1 = b.dy * e + 16 * p * p;
      const x0 = b.dx * out(u0);
      const y0 = b.dy * out(u0) + 16 * u0 * u0;
      shards.lineStyle(b.w * 2.1 * sf, hue, 0.48 * sf).lineBetween(x0, y0, x1, y1);
      shards.lineStyle(b.w * sf, b.hot ? 0xffffff : 0xfff6d8, 0.96 * sf).lineBetween(
        x0 + (x1 - x0) * 0.35,
        y0 + (y1 - y0) * 0.35,
        x1,
        y1
      );
    }
  });

  const intensity = Phaser.Math?.Vector2 ? new Phaser.Math.Vector2(shake, shake * 0.65) : shake;
  scene.cameras?.main?.shake(duration, intensity, false);
}
