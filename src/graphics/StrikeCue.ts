import type Phaser from 'phaser';

/** The two notches close as a melee attack approaches. Shape and color both
 * change inside the final guard window, so the cue works without sound. */
export function drawStrikeCue(g: Phaser.GameObjects.Graphics, x: number, barY: number, ms: number): void {
  const y = barY - 15;
  const now = ms <= 145;
  const color = now ? 0xffec82 : 0xff785c;
  const d = 9 + Math.round(13 * Math.min(1, Math.max(0, (ms - 145) / 360)));
  for (const dir of [-1, 1]) {
    const edge = x + dir * d;
    g.fillStyle(color).fillTriangle(edge, y, edge + dir * 6, y-4, edge + dir * 6, y+4);
  }
  g.fillStyle(now ? 0x743310 : 0x461020).fillCircle(x, y, 9);
  g.lineStyle(now ? 2 : 1, color).strokeCircle(x, y, 9);
  g.fillStyle(0xfff8d2).fillRect(x-1.5, y-6, 3, 7).fillCircle(x, y+4, 1.5);
}
