import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { soundEngine } from '../audio/SoundEngine';
import type { EclipseAction } from '../systems/EclipseGauge';
import type { ClassId } from '../types/game';
import { spellImage } from './fx/SpellArt';
import { animateSpell, electricBurst, flare, shockwave } from './fx/SpellEffects';

export interface EclipseEffect {
  t: 'eclipse';
  action: EclipseAction;
  classId: ClassId;
  flipX: boolean;
  fromX: number;
  x: number;
  y: number;
}

export function showEclipse(scene: Phaser.Scene, event: EclipseEffect): void {
  const { action, x, y, fromX } = event;
  if (action === 'step') {
    soundEngine.playDash();
    const dir = Math.sign(x - fromX);
    const span = Math.abs(x - fromX) + 24;
    const streak = spellImage(scene, 'star', (fromX + x) / 2, y - 49, span * 1.7, 46)
      .setTint(0x42cfff)
      .setDepth(y + 19)
      .setBlendMode(Phaser.BlendModes.ADD);
    const trail = spellImage(scene, 'storm', fromX, y - 51, 49, 125)
      .setDepth(y + 5)
      .setAngle(dir * 12);
    electricBurst(scene, fromX, y - 51, 102);
    flare(scene, x, y - 50, 0x56eeff, 92, 265);
    animateSpell(scene, 310, [streak, trail], (p) => {
      trail.setAlpha((1 - p) ** 1.3).setX(fromX + dir * p * 18);
      streak.setAlpha(1 - p).setDisplaySize(span * 1.7, (1 - p) * 46);
    });
    return;
  }

  soundEngine.playMagic();
  const cy = y - 105;
  const ring = spellImage(scene, 'inferno', x, cy, 200, 200).setDepth(y - 4);
  const sun = spellImage(scene, 'eclipse', x, cy, 170, 170).setDepth(y - 3);
  const halo = spellImage(scene, 'light', x, cy, 295, 295)
    .setTint(0xff3109)
    .setDepth(y - 6)
    .setBlendMode(Phaser.BlendModes.ADD);
  animateSpell(scene, 960, [ring, sun, halo], (p) => {
    const k = 1 - (1 - p) ** 6;
    const alpha = Math.min(1, (1 - p) * 2.45);
    const py = cy - 49 * k;
    const width = 64 + 156 * k;
    halo.setY(py).setAlpha(alpha * 0.88);
    ring
      .setY(py)
      .setRotation(1.5 * p)
      .setDisplaySize(width * 1.13, width * 1.13)
      .setAlpha(alpha * 0.91);
    sun.setY(py).setDisplaySize(width, width).setAlpha(alpha);
  });
  flare(scene, x, y - 62, 0xff6b24, 187, 380);
  shockwave(scene, x, y, 141, 42, 0xff6014, 530);
}

type Position = { x: number; groundY: number; z: number };

// Continuous effects use the visual position, including interpolation on
// guests. Keep at most one set of layers per player, independent of FPS.
export class HeroAuras {
  private layers = new Map<
    number,
    { mark: Phaser.GameObjects.Image; fire: Phaser.GameObjects.Image; orbit: Phaser.GameObjects.Graphics }
  >();
  constructor(private readonly scene: Phaser.Scene) {}
  begin() {
    for (const fx of this.layers.values()) {
      fx.mark.setVisible(false);
      fx.fire.setVisible(false);
      fx.orbit.setVisible(false);
    }
  }
  draw(slot: number, pos: Position, releaseMs: number, spinning: boolean, awakened?: ClassId) {
    if (!spinning && !releaseMs && !awakened) return;
    let fx = this.layers.get(slot);
    if (!fx) {
      fx = {
        mark: spellImage(this.scene, 'inferno', 0, 0, 110, 42).setVisible(false),
        fire: spellImage(this.scene, 'whirlwind', 0, 0, 256, 106).setVisible(false),
        orbit: this.scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD),
      };
      this.layers.set(slot, fx);
    }
    const { x, groundY: y, z } = pos;
    const t = this.scene.time.now / 1000;
    const g = fx.orbit
      .setVisible(true)
      .setPosition(x, y)
      .setDepth(y + 19)
      .clear();
    if (awakened) {
      const accent = CLASS_MAP[awakened].accentColor;
      // A wreath of rising fragments keeps the last hit readable during movement.
      for (let i = 0; i < 14; i++) {
        const age = (t * 0.92 + i / 14) % 1;
        const side = i % 2 ? 1 : -1;
        const dx = side * (23 + Math.cos(3 * t + i * 7) * 14 + age * 14);
        const dy = -z - age * 114;
        const fade = Math.sin(age * Math.PI);
        g.lineStyle(2, accent, fade * 0.6).lineBetween(dx, dy, dx - side * 4, dy + 16 * fade);
        g.fillStyle(accent, fade).fillTriangle(dx, dy - 7, dx - 2, dy + 2, dx + 2, dy + 2);
      }
    }
    if (releaseMs > 0) {
      const fade = Math.min(1, releaseMs / 450);
      fx.mark
        .setVisible(true)
        .setPosition(x, y)
        .setDepth(y - 2)
        .setAlpha(fade);
      for (let n = 0; n < 9; n++) {
        const a = t * 2 + (n * 2 * Math.PI) / 9;
        const px = Math.cos(a) * 44;
        const py = Math.sin(a) * 13;
        const h = 12 + 26 * (1 + Math.sin(t * 5 + n * 3.2));
        g.lineStyle(1, 0xff5927, 0.6 * fade).lineBetween(px, py, px, py - h);
        g.fillStyle(0xffca7a, fade).fillCircle(px, py - h, 1.7);
      }
    }
    if (!spinning) return;
    const cy = -z - 43,
      spin = t * 17;
    fx.fire
      .setVisible(true)
      .setPosition(x, y + cy + 5 * Math.sin(spin))
      .setDepth(y + 14)
      .setAlpha(0.84)
      .setRotation(0.074 * Math.cos(spin))
      .setDisplaySize(265 + 14 * Math.sin(spin), 105 + 16 * Math.cos(spin));
    // Tapered ribbons move along an inclined orbit. The rear half fades
    // into the shoulder flames as the advancing edge passes the weapon.
    for (let i = 0; i < 3; i++) {
      const phase = spin + (i * 2 * Math.PI) / 3;
      for (let j = 1; j <= 14; j++) {
        const a = phase - j * 0.124;
        const s = (1 - j / 15) * (0.64 + 0.36 * Math.sin(a));
        g.lineStyle(1 + s * 6, i === 0 ? 0xff5821 : 0xffb52c, s);
        g.lineBetween(
          Math.cos(a) * 119,
          cy + Math.sin(a) * 39,
          Math.cos(a + 0.13) * 119,
          cy + Math.sin(a + 0.13) * 39
        );
      }
      const px = Math.cos(phase) * 119,
        py = cy + Math.sin(phase) * 39;
      g.fillStyle(0xffeb9a, 0.96).fillCircle(px, py, 3);
    }
  }
}
