import type Phaser from 'phaser';
import type { TelegraphStrikeStyle } from '../../entities/BossBase';

export const strikes = {
  cursed_bolt: { fill: 0x26e0ff, line: 0x9b6bff, inner: 0xd8fcff, outer: 0x2ec4ff, art: 'thunder' },
  blood_drain: { fill: 0xc90e3a, line: 0xffd066, inner: 0xffb3c6, outer: 0xb80d38, art: 'blood' },
  molten_drop: { fill: 0xff4a14, line: 0xffd052, inner: 0xfff2a8, outer: 0xff5a18, art: 'magma' },
  eclipse_meteor: { fill: 0x8c14c8, line: 0xffd466, inner: 0xffe6f0, outer: 0xff1e56, art: 'meteor' },
  crimson_lightning: { fill: 0xff1e42, line: 0xff5e78, inner: 0xffd1d9, outer: 0xff1c42, art: 'thunder' },
} as const satisfies Record<
  TelegraphStrikeStyle,
  { fill: number; line: number; inner: number; outer: number; art: string }
>;

type Strike = { x: number; groundY: number; radiusX: number; radiusY: number; style: TelegraphStrikeStyle };

// Keep the warning footprint still. Six pairs of runes close on the same
// centre using the remaining simulation time, on both clients.
export function drawStrikeWarning(g: Phaser.GameObjects.Graphics, target: Strike, progress: number) {
  const { x, groundY: y, radiusX: rx, style } = target;
  const ry = target.radiusY * 0.675;
  const { fill, line, inner } = strikes[style];
  const p = Math.max(0, Math.min(1, progress));
  g.clear();
  g.fillStyle(fill, 0.16 + 0.26 * p).fillEllipse(x, y, 2 * rx, 2 * ry);
  g.lineStyle(5, fill, 0.45).strokeEllipse(x, y, 2 * rx, 2 * ry);
  g.lineStyle(1.7, line, 0.98).strokeEllipse(x, y, 2 * rx, 2 * ry);
  const r = 1 - 0.83 * p;
  g.lineStyle(1.4, inner, 0.55 + 0.4 * p).strokeEllipse(x, y, rx * 2 * r, ry * 2 * r);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + p * 1.7;
    const u = Math.cos(a),
      v = Math.sin(a),
      mx = x + rx * u,
      my = y + ry * v;
    const n = i % 2 ? 3 : 6;
    g.fillStyle(i % 2 ? line : inner, 0.96).fillTriangle(
      mx - v * n,
      my + u * n * 0.6,
      mx + v * n,
      my - u * n * 0.6,
      mx - u * n * 1.7,
      my - v * n
    );
    if (i % 2 === 0) {
      const h = 7 + Math.sin(a * 3 + p * 12) * 3 + p * 9;
      g.lineStyle(1.5, fill, 0.75).lineBetween(mx, my, mx, my - h);
      g.fillStyle(inner, 0.95).fillCircle(mx, my - h, 1.45);
    }
  }
}
