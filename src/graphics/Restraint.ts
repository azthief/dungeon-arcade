import type Phaser from 'phaser';
import { CARMILLA_SNARE } from '../systems/BossTactics';

export type CaptureKind = 'ghoul' | 'mimic' | 'carmilla';

/** Shared by the local fighter and the co-op puppet. The bite meter sits at
 * foot level so it stays visible below the captor and the floating damage. */
export function drawRestraint(
  g: Phaser.GameObjects.Graphics, x: number, groundY: number,
  kind: CaptureKind | undefined, captureMs = 0, webTimerMs = 0, carmillaStunned = false, webAttackSlowed = true
): void {
  if (kind === 'carmilla') {
    // The bar fills during the pull. Each bright segment represents one bite left.
    const { biteMs, pullMs, tickMs } = CARMILLA_SNARE;
    const count = biteMs / tickMs;
    const width = 66 / count;
    const pulling = captureMs > biteMs;
    const ticks = pulling ? count * (1 - (captureMs - biteMs) / pullMs) : captureMs / tickMs;
    const y = groundY + 11;
    g.fillStyle(0x1e0717, 0.94).fillRoundedRect(x - 36, y - 3, 72, 12, 4);
    g.lineStyle(1, 0xeea467, 0.95).strokeRoundedRect(x - 36, y - 3, 72, 12, 4);
    for (let i = 0; i < count; i++) {
      const cell = x - 33 + i * width;
      const fill = Math.min(1, Math.max(0, ticks - i)) * (width - 1);
      g.fillStyle(0x611628).fillRect(cell, y, width - 1, 6);
      g.fillStyle(pulling ? 0xf2da9c : 0xff2256).fillRect(cell, y, fill, 6);
      g.fillStyle(0xffebbc, 0.85).fillRect(cell, y, fill, 1.5);
    }
  } else if (kind) {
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
  } else if (carmillaStunned) {
    // A halo of gold stars distinguishes the bite stun from petrification.
    const y = groundY - 115;
    g.lineStyle(3, 0x481227, 0.85).strokeEllipse(x, y, 47, 12);
    g.lineStyle(1, 0xffc741, 0.95).strokeEllipse(x, y, 47, 12);
    for (let i = 0; i < 3; i++) {
      const a = g.scene.time.now * 0.006 + i * Math.PI * 2 / 3;
      const sx = x + Math.cos(a) * 23.5, sy = y + Math.sin(a) * 6;
      g.fillStyle(0xff9624, 0.25).fillCircle(sx, sy, 9);
      g.fillStyle(0xffdb49);
      for (const side of [-1, 1]) {
        g.fillTriangle(sx - 2, sy, sx + 2, sy, sx, sy + side * 8);
        g.fillTriangle(sx, sy - 2, sx, sy + 2, sx + side * 7, sy);
      }
      g.fillStyle(0xfffcef).fillCircle(sx, sy, 2);
    }
  } else if (webTimerMs > 0) {
    const alpha = Math.min(1, webTimerMs / 450);
    const y = groundY - 12;
    // A tilted web catches the fighter's legs and fades just before release.
    g.lineStyle(3, webAttackSlowed ? 0x8a2b13 : 0x185126, 0.8 * alpha).strokeEllipse(x, y, 56, 25);
    g.lineStyle(1.5, webAttackSlowed ? 0xffde89 : 0xc6ff75, alpha);
    g.strokeEllipse(x, y, 56, 25).strokeEllipse(x, y, 32, 14);
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos(i * Math.PI / 4) * 32;
      const dy = Math.sin(i * Math.PI / 4) * 16;
      g.lineBetween(x - dx, y - dy, x + dx, y + dy);
    }
  }
}
