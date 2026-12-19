import type Phaser from 'phaser';

export type CaptureKind = 'ghoul' | 'mimic';

/** Shared by the local fighter and the co-op puppet. The bite meter sits at
 * foot level so it stays visible below the captor and the floating damage. */
export function drawRestraint(
  g: Phaser.GameObjects.Graphics, x: number, groundY: number,
  kind: CaptureKind | undefined, captureMs = 0, webTimerMs = 0
): void {
  if (kind) {
    const total = kind === 'mimic' ? 3000 : 1000;
    const width = 54;
    const y = groundY + 10;
    g.fillStyle(0x1e0717, 0.95).fillRoundedRect(x - 30, y, 60, 9, 3);
    g.fillStyle(0xff5870).fillRect(x - 27, y + 2, width * captureMs / total, 5);
    g.fillStyle(0xffedcf);
    for (const side of [-1, 1]) {
      const fang = x + side * 19;
      g.fillTriangle(fang - 3, y - 3, fang + 3, y - 3, fang, y + 3);
    }
  } else if (webTimerMs > 0) {
    const alpha = Math.min(1, webTimerMs / 450);
    const y = groundY - 12;
    // A tilted web catches the fighter's legs and fades just before release.
    g.lineStyle(3, 0x8a2b13, 0.8 * alpha).strokeEllipse(x, y, 56, 25);
    g.lineStyle(1.5, 0xffde89, alpha);
    g.strokeEllipse(x, y, 56, 25).strokeEllipse(x, y, 32, 14);
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos(i * Math.PI / 4) * 32;
      const dy = Math.sin(i * Math.PI / 4) * 16;
      g.lineBetween(x - dx, y - dy, x + dx, y + dy);
    }
  }
}
