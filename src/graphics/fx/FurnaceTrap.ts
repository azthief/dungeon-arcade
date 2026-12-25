import Phaser from 'phaser';
import { drawChain, hangingFixture } from '../StageFixtures';
import { spellImage } from './SpellArt';

type HeatSource = 'flame_vent' | 'lava_geyser' | 'molten_slag';

export const ventFrames = { frameWidth: 288, frameHeight: 288 };
const add = Phaser.BlendModes.ADD;
const out = (p: number) => 1 - (1 - p) ** 3;

// All motion comes from the trap clock. No delayed tweens can outlive a
// suppressed trap or replay when a guest joins in the middle of a blast.
export class FurnaceTrap {
  private readonly rim: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly jets: Phaser.GameObjects.Image[];
  private readonly bucket?: Phaser.GameObjects.Image;
  private readonly sheet: boolean;

  constructor(scene: Phaser.Scene, private readonly type: HeatSource,
    private readonly x: number, private readonly y: number, private readonly rx: number, private readonly ry: number) {
    const key = type === 'flame_vent' ? 'vent_fire' : 'vent_magma';
    this.sheet = scene.textures.exists(key);
    this.rim = spellImage(scene, 'inferno', x, y, 1, 1).setBlendMode(add).setDepth(306);
    this.glow = spellImage(scene, 'light', x, y, 1, 1).setBlendMode(add).setDepth(y + 16).setTint(0xff4b09);
    if (type === 'molten_slag') this.bucket = hangingFixture(scene, true, x, y - 210, y + 18);
    this.jets = [-1, 1, 0].map(side => {
      const jet = this.sheet ? scene.add.image(x, y, key, 0) : spellImage(scene, 'magma', x, y, 1, 1);
      return jet.setOrigin(0.5, 0.975).setFlipX(side < 0).setDepth(y + (side ? 17 : 19));
    });
    this.hide();
  }

  hide() {
    this.glow.setVisible(false);
    this.rim.setVisible(false);
    this.bucket?.setVisible(false);
    for (const jet of this.jets) jet.setVisible(false);
  }

  private jet(i: number, t: number, x: number, y: number, w: number, h: number, angle: number, alpha: number) {
    const jet = this.jets[i];
    if (this.sheet) jet.setFrame(Math.floor(t * 6) % 6);
    jet.setVisible(true).setPosition(x, y).setRotation(angle).setDisplaySize(w, h).setAlpha(alpha);
  }

  private floor(g: Phaser.GameObjects.Graphics, heat: number, active: boolean) {
    const { x, y, ry } = this;
    const rx = this.rx - 4;
    const intensity = active ? 1 : 0.25 + heat * 0.75;
    this.rim.setVisible(true).setDisplaySize(rx * 2.42, ry * 2.44).setAlpha(0.38 + intensity * 0.54);
    // Match the four limits of the rectangular player hit check. The corners
    // close in as the fuel ignites, independently of the glowing iron grate.
    const gap = active ? 0 : (1 - heat) * 12;
    g.fillStyle(0xe32809, intensity * 0.21).fillRoundedRect(x - rx, y - ry, rx * 2, ry * 2, 6);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const cx = x + sx * (rx + gap), cy = y + sy * (ry + gap * 0.48);
      g.lineStyle(3.7, 0xca1f09, 0.85).beginPath().moveTo(cx - sx * 16, cy).lineTo(cx - sx * 4, cy)
        .lineTo(cx, cy - sy * 4).lineTo(cx, cy - sy * 10).strokePath();
      g.lineStyle(1.5, 0xffef92, 0.7 + intensity * 0.3).beginPath().moveTo(cx - sx * 16, cy)
        .lineTo(cx - sx * 4, cy).lineTo(cx, cy - sy * 4).lineTo(cx, cy - sy * 10).strokePath();
    }
  }

  warn(g: Phaser.GameObjects.Graphics, fx: Phaser.GameObjects.Graphics, p: number) {
    const { x, y, rx, bucket } = this;
    const fire = this.type === 'flame_vent';
    this.floor(g, p, false);
    this.glow.setVisible(true).setPosition(x, y - 3).setDisplaySize(rx * 3.1, 50 + p * 22)
      .setAlpha(0.12 + 0.58 * p + 0.09 * Math.sin(25 * p));
    if (bucket) {
      const sway = Math.sin(14 * p) * 5;
      const top = y - 210 + p * 32;
      drawChain(fx, x, 0, x + sway, top - 35);
      bucket.setVisible(true).setAlpha(1).setRotation(sway * 0.015 + p * 0.28).setPosition(x + sway, top);
      for (let i = 0; i < 3; i++) {
        const u = (p * 1.95 + i * 0.37) % 1;
        const dx = x + sway + 8 + i * 4, dy = top + 10 + u * u * (y - top - 10);
        fx.lineStyle(3.6, 0xff4b0d, p).lineBetween(dx, dy, dx - 1, dy - 4 - u * 16);
        fx.fillStyle(0xfff396, p).fillCircle(dx, dy, 2.4);
      }
    }
    for (const [i, side] of [-1, 1, 0].entries()) {
      const pulse = (1 + Math.sin(p * 24 + i * 5)) / 2;
      this.jet(i, p * 2.5 + i / 3, x + side * rx * 0.47, y + 4, rx * 0.78,
        (fire ? 11 : 7) + p * (fire ? 26 : 17) * pulse, side * 0.12, p * 0.87);
    }
    for (let i = 0; i < 14; i++) {
      const u = (p * 1.65 + i * 0.618) % 1;
      const dx = x + Math.sin(i * 11 + u * 0.8) * rx * 0.68;
      const dy = y - (fire ? 57 * u : 22 * Math.sin(u * Math.PI)) * p;
      fx.fillStyle(0xff460d, p * (1 - u)).fillCircle(dx, dy, fire ? 2 : 3.2);
      fx.fillStyle(0xffee99, p * (1 - u)).fillCircle(dx, dy - 0.6, fire ? 1 : 1.8);
    }
  }

  erupt(g: Phaser.GameObjects.Graphics, fx: Phaser.GameObjects.Graphics, p: number) {
    const { x, y, rx, ry, bucket } = this;
    const fire = this.type === 'flame_vent';
    const fade = Math.min(1, (1 - p) * 4);
    this.floor(g, fade, true);
    const t = bucket ? Math.max(0, (p - 0.22) / 0.78) : p;
    const shock = out(Math.min(1, t * 2.8));
    const pressure = (0.26 + 0.74 * out(Math.min(1, t * 6))) * (0.2 + fade * 0.8);
    this.glow.setVisible(true).setPosition(x, y - (bucket ? 7 : 30 * pressure))
      .setDisplaySize(rx * (3.1 + 1.6 * (1 - shock)), (bucket ? 118 : fire ? 182 : 252) * pressure)
      .setAlpha(0.68 + 0.24 * (1 - shock));
    if (bucket) {
      const fall = Math.min(1, p / 0.22);
      const py = y - 178 + fall * fall * 165;
      bucket.setVisible(true).setPosition(x, py).setRotation(0.28 + fall * 0.82 + shock * 0.45)
        .setAlpha(1 - out(Math.min(1, t * 1.6)));
      if (fall < 1) {
        drawChain(fx, x, 0, x, py - 36);
        // The spill hits before the iron crucible, when damage first becomes active.
        this.jet(2, fall, x + 7, y, 52, y - py + 13, 0.075, 1);
        this.jets[0].setVisible(false);
        this.jets[1].setVisible(false);
        return;
      }
    }
    const height = bucket ? 83 * (1 - t * 0.88) : fire ? 96 : 142;
    for (const [i, side] of [-1, 1, 0].entries()) {
      const pulse = 1 + 0.075 * Math.sin(t * 29 + i * 2);
      const arc = side * (bucket ? 0.48 + shock * 0.76 : fire ? 0.27 : 0.4);
      this.jet(i, t * (fire ? 2.3 : 1.6) + i / 3, x + side * rx * 0.39, y + (side ? 3 : 7),
        rx * (side ? 1.13 : fire ? 1.82 : 2.1), height * (side && !bucket ? 0.58 : 1) * pressure * pulse,
        arc, 0.25 + 0.75 * fade);
    }
    g.lineStyle(2.4, 0xffdf76, 1 - shock).strokeEllipse(x, y, rx * (1 + 1.9 * shock), ry * (1 + 1.9 * shock));
    // Light embers rise with the air. Heavy slag follows a ballistic arc,
    // with the streak aligned to the instantaneous velocity on either side of the apex.
    for (let i = 0; i < 26; i++) {
      const u = bucket ? Math.min(1, t * (1 + (i % 4) * 0.16)) : (t * 1.7 + i * 0.618) % 1;
      const dir = i % 2 ? -1 : 1;
      const amp = (fire ? 78 : bucket ? 39 : 96) + (i * 37 % 51);
      const dx = dir * (19 + i * 13 % 50);
      const px = x + dx * (fire ? 0.43 + u * 0.41 : u);
      const py = y - amp * (fire ? u : 4 * u * (1 - u)) * pressure;
      const dy = -amp * (fire ? 1 : 4 - 8 * u) * pressure;
      const a = (1 - u) * fade;
      fx.lineStyle(fire ? 1.4 : 2.4, 0xff6515, a).lineBetween(px, py, px - dx * 0.04, py - dy * 0.04);
      fx.fillStyle(0xfff1ac, Math.min(1, a * 2)).fillCircle(px, py, fire ? 1.2 : 2);
      if (!fire && i % 3 === 0) {
        fx.fillStyle(0x300f19, a).lineStyle(1, 0xff8830, a).fillTriangle(px - 4, py, px, py - 5, px + 3, py + 2)
          .strokeTriangle(px - 4, py, px, py - 5, px + 3, py + 2);
      }
    }
  }

  destroy() {
    this.rim.destroy();
    this.glow.destroy();
    this.bucket?.destroy();
    for (const jet of this.jets) jet.destroy();
  }
}
