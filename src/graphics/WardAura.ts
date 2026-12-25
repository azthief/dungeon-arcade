import type Phaser from 'phaser';

// Persistent Mage Arcane Ward Dome drawn around protected heroes (solo + co-op guest puppets).
export function drawWardDome(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  groundY: number,
  z: number,
  time: number,
  fade = 1
): void {
  const f = Math.max(0, Math.min(1, fade));
  if (f <= 0.01) return;
  const pulse = 0.78 + 0.22 * Math.sin(time * 9.5);
  const cx = x;
  const cy = groundY - z - 44;
  const rx = 40 + pulse * 2.5;
  const ry = 50 + pulse * 2.5;

  // Ground arcane anchor circle
  gfx.fillStyle(0x4ef6ff, 0.14 * f * pulse).fillEllipse(x, groundY, 74, 24);
  gfx.lineStyle(2, 0x9cfaff, 0.65 * f).strokeEllipse(x, groundY, 72, 23);

  // Translucent barrier shell
  gfx.fillStyle(0x28d6f5, 0.14 * f * pulse).fillEllipse(cx, cy, rx * 2, ry * 2);
  gfx.lineStyle(5.5, 0x38d8ff, 0.34 * f * pulse).strokeEllipse(cx, cy, rx * 2 + 4, ry * 2 + 4);
  gfx.lineStyle(2.4, 0x9cfcff, 0.88 * f).strokeEllipse(cx, cy, rx * 2, ry * 2);
  gfx.lineStyle(1.2, 0xf2ffff, 0.82 * f).strokeEllipse(cx, cy - 1, rx * 1.88, ry * 1.88);

  // Rotating faceted hexagonal lattice rings across the barrier surface
  const rot = time * 1.3;
  gfx.lineStyle(1.2, 0xc4feff, 0.44 * f);
  for (let i = 0; i < 6; i++) {
    const a0 = rot + (i * Math.PI) / 3;
    const a1 = a0 + Math.PI / 3;
    const x0 = cx + Math.cos(a0) * rx * 0.76;
    const y0 = cy + Math.sin(a0) * ry * 0.72;
    const x1 = cx + Math.cos(a1) * rx * 0.76;
    const y1 = cy + Math.sin(a1) * ry * 0.72;
    gfx.lineBetween(x0, y0, x1, y1);
  }

  // Twin tilted orbital rune arcs
  for (let band = 0; band < 2; band++) {
    const tilt = band === 0 ? 0.38 : -0.38;
    const phase = time * (band === 0 ? 2.4 : -2.1) + band * 1.6;
    const col = band === 0 ? 0xffe99a : 0x7df6ff;
    gfx.lineStyle(1.8, col, 0.72 * f);
    gfx.beginPath();
    for (let s = 0; s <= 18; s++) {
      const a = phase + (s / 18) * Math.PI * 1.35;
      const lx = Math.cos(a) * (rx + 4);
      const ly = Math.sin(a) * 14;
      const px = cx + lx * Math.cos(tilt) - ly * Math.sin(tilt);
      const py = cy + lx * Math.sin(tilt) + ly * Math.cos(tilt);
      if (s === 0) gfx.moveTo(px, py);
      else gfx.lineTo(px, py);
    }
    gfx.strokePath();
  }

  // Shimmering arcane diamond motes circling the ward
  for (let i = 0; i < 4; i++) {
    const a = time * 3.1 + (i * Math.PI) / 2;
    const mx = cx + Math.cos(a) * (rx + 2);
    const my = cy + Math.sin(a * 1.4) * (ry * 0.62);
    const s = 3.2 * (0.7 + 0.3 * Math.sin(time * 8 + i));
    gfx.fillStyle(i % 2 === 0 ? 0xffffff : 0xffe89c, 0.9 * f);
    gfx.fillTriangle(mx, my - s, mx + s * 0.7, my, mx, my + s);
    gfx.fillTriangle(mx, my - s, mx - s * 0.7, my, mx, my + s);
  }
}
