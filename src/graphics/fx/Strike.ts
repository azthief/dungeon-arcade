import type Phaser from 'phaser';
import { drawLeader } from './Bolt';
import type { TelegraphStrikeStyle } from '../../entities/BossBase';

export const strikes = {
  cursed_bolt: { fill: 0x26e0ff, line: 0x9b6bff, inner: 0xd8fcff, outer: 0x2ec4ff, art: 'thunder' },
  gale_lightning: { fill: 0x6352ff, line: 0xc589ff, inner: 0xf7f4ff, outer: 0x865bff, art: 'thunder' },
  blood_drain: { fill: 0xc90e3a, line: 0xffd066, inner: 0xffb3c6, outer: 0xb80d38, art: 'blood' },
  molten_drop: { fill: 0xff4a14, line: 0xffd052, inner: 0xfff2a8, outer: 0xff5a18, art: 'magma' },
  fire_blast: { fill: 0xff3910, line: 0xffae3b, inner: 0xfff7ae, outer: 0xff5812, art: 'whirlwind' },
  falling_rock: { fill: 0xb68b5a, line: 0xffe4a8, inner: 0xfff3d4, outer: 0x997656, art: 'meteor' },
  eclipse_meteor: { fill: 0x8c14c8, line: 0xffd466, inner: 0xffe6f0, outer: 0xff1e56, art: 'meteor' },
  crimson_lightning: { fill: 0xff1e42, line: 0xff5e78, inner: 0xffd1d9, outer: 0xff1c42, art: 'thunder' },
} as const satisfies Record<
  TelegraphStrikeStyle,
  { fill: number; line: number; inner: number; outer: number; art: string }
>;

type Strike = { x: number; groundY: number; radiusX: number; radiusY: number; style: TelegraphStrikeStyle };

// Pairs of burning fuses meet at the centre at detonation. Keep all four
// edges visible, even when a player stands directly over the chest.
function drawChestFuse(g: Phaser.GameObjects.Graphics, { x, groundY: y, radiusX: rx, radiusY: ry }: Strike, p: number) {
  const { fill, line, inner } = strikes.fire_blast;
  const left = x - rx, top = y - ry, w = 2 * rx, h = 2 * ry;
  g.fillStyle(0x630408, 0.28).fillRoundedRect(left, top, w, h, 8);
  g.fillStyle(fill, 0.12 + 0.32 * p ** 3).fillRoundedRect(left, top, w, h, 8);
  g.lineStyle(5, fill, 0.42).strokeRoundedRect(left, top, w, h, 8);
  g.lineStyle(1.5, line, 1).strokeRoundedRect(left, top, w, h, 8);
  for (const side of [-1, 1]) {
    const bx = x + side * rx;
    for (let i = -2; i <= 2; i++) {
      const by = y + i * ry * 0.34, size = i === 0 ? 11 : 4;
      g.fillStyle(0x731c08, 0.92).fillTriangle(bx, by - size, bx, by + size, bx - side * size * 2, by);
      g.fillStyle(line, 0.98).fillTriangle(bx, by - size * 0.7, bx, by + size * 0.7, bx - side * size * 1.6, by);
      g.fillStyle(inner, 1).fillTriangle(bx, by - size * 0.32, bx, by + size * 0.32, bx - side * size * 0.84, by);
    }
    const edge = x + side * (rx - 8);
    const tip = x + side * (rx - 8) * (1 - p);
    for (const row of [-1, 1]) {
      const fy = y + row * (ry - 6);
      g.lineStyle(3, 0x380808, 0.85).lineBetween(edge, fy, x, fy);
      g.lineStyle(1, line, 0.85).lineBetween(tip, fy, x, fy);
      g.fillStyle(fill, 0.52).fillCircle(tip, fy, 6);
      g.fillStyle(inner, 1).fillCircle(tip, fy, 2.8);
      for (let i = 0; i < 6; i++) {
        const t = (p * 3 + i * 0.618) % 1;
        const sx = tip + side * (12 + 16 * Math.sin(i * 9)) * t;
        const sy = fy - (17 + 9 * Math.cos(i * 7)) * t + t * t * 11;
        g.fillStyle(i % 2 ? line : inner, 1 - t).fillTriangle(sx - 1.4, sy, sx + 1.4, sy, sx + side * 3, sy - 5);
      }
    }
  }
}

// Keep the warning footprint still. Six pairs of runes close on the same
// centre using the remaining simulation time, on both clients.
export function drawStrikeWarning(g: Phaser.GameObjects.Graphics, target: Strike, progress: number) {
  const { x, groundY: y, radiusX: rx, style } = target;
  const ry = target.radiusY * 0.675;
  const { fill, line, inner } = strikes[style];
  const p = Math.max(0, Math.min(1, progress));
  g.clear();
  if (style === 'fire_blast') return drawChestFuse(g, target, p);
  // During Vesper's gale keep the floor clear, even while breathing.
  if (style === 'gale_lightning') return drawLeader(g, x, y, p, fill, inner);
  if (strikes[style].art === 'thunder' && p > 0.45) {
    drawLeader(g, x, y, (p - 0.45) / 0.55, fill, inner);
  }
  if (style === 'falling_rock') {
    // Cracked dust pebbles drifting down from the ceiling before the boulder drops.
    for (let k = 0; k < 4; k++) {
      const u = (p * 1.9 + k * 0.27) % 1;
      const px = x + Math.sin(k * 2.9 + x) * rx * 0.6;
      const py = y - (1 - u) * 165;
      g.lineStyle(1.4, line, 0.45 * u).lineBetween(px, py - 14, px, py);
      g.fillStyle(k % 2 ? 0xc8b59e : 0x7c6e72, 0.85 * u).fillCircle(px, py, 2.5 + (k % 2));
    }
  }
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
