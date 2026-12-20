import Phaser from 'phaser';
import { spellImage } from './SpellArt';
import { projectileAtlas } from './ProjectileArt';

export const sanctuary = { radiusX: 126, radiusY: 58, duration: 3500, fade: 600 };
export const holyFire = { radiusX: 68, radiusY: 30, duration: 3500, fade: 700 };
export const oilFire = { radiusX: 86, radiusY: 38, duration: 4200, fade: 750 };
export type ZoneKind = 'holy' | 'oil' | 'sanctuary';

// Small whorls of consecrated water and fire follow the near edge of the pool.
// Each tongue has a different cadence and traces a full loop in nine frames.
function firelight(scene: Phaser.Scene): string {
  return projectileAtlas(scene, 'fx_holy_surf', 144, 72, (d, frame) => {
    const t = (frame * Math.PI * 2) / 9;
    d.c.translate(72, 43);
    d.at(0, 6, 0, () => d.glow(0, 0, 22, '#ffd054', 0.8), 2.9, 0.65);
    for (let i = -5; i <= 5; i++) {
      const x = i * 10 + Math.cos(t + i) * 2,
        y = 14 - i * i * 0.45 + Math.sin(2 * t + i) * 1.8;
      const flow = Math.sin(t + i * 6.8) * 4;
      const size = 0.54 + 0.2 * Math.cos(t * 2 + i * 1.5) + 0.22 * Math.sin(i * 2 + t);
      d.at(
        x,
        y,
        0,
        () => {
          d.glow(0, -4, 16, '#ff7d09', 0.55);
          d.path(
            `M-12 0Q-5 -3 -10 -17L-5 -11C-8 -19 ${7 + flow} -25 ${flow} -42C${15 + flow} -27 -8 -26 7 -12L11 -19Q17 -4 10 -1Z`,
            d.grad(0, -42, 0, 42, ['#ffa51011', '#ff7b0899', '#ff7100', '#ffe661']),
            null
          );
          d.path(
            `M-9 0Q-4 -4 -7 -10L-3 -8Q${-6 + flow} -17 3 -24Q0 -15 5 -10L6 -12Q11 -6 7 -1Z`,
            d.grad(0, -24, 0, 24, ['#ffffbe00', '#fff39f', '#fdfde2']),
            null
          );
        },
        0.92,
        size
      );
      d.at(x, y, 0, () => d.glow(0, 0, 9, '#fff29a', 0.62), 1.5, 0.48);
      d.at(x, y, 0, () => d.stroke('M-7 0Q-2 2 8 -1', '#fffdc6', 0.8));
    }
    for (let i = 0; i < 5; i++) {
      const r = 1 + 0.03 * Math.sin(t + (i * Math.PI * 2) / 5);
      const a = (i * Math.PI * 2) / 5 + t / 5;
      d.at(0, 0, 0, () => {
        d.c.beginPath();
        d.c.ellipse(0, 0, 62 * r, 25 * r, 0, a, a + 0.38);
        d.c.strokeStyle = '#a0e6ffad';
        d.c.lineWidth = 1;
        d.c.stroke();
      });
    }
  });
}

type BurningBody = { sprite: Phaser.GameObjects.Sprite; x: number; groundY: number; z: number };
const burnArt = new WeakMap<Phaser.GameObjects.Sprite, {
  container: Phaser.GameObjects.Container;
  edge: Phaser.GameObjects.Image;
}>();

// Both the local fighter and the interpolated guest puppet carry their own flames.
export function syncBurnArt(body: BurningBody, burning = false, large = false): void {
  const { x, groundY, z, sprite } = body;
  let art = burnArt.get(sprite);
  if (!burning) {
    if (art?.container.visible) art.container.setVisible(false);
    return;
  }
  const scene = sprite.scene;
  if (!art) {
    const glow = spellImage(scene, 'light', 0, -12, 74, 70).setTint(0xff5617).setAlpha(0.82);
    const blaze = spellImage(scene, 'flames', 0, 3, 53, 51).setOrigin(0.5, 0.95).setAlpha(0.84);
    const edge = scene.add.image(0, 0, firelight(scene), 0).setDisplaySize(67, 44).setOrigin(0.5, 0.84);
    const container = scene.add.container(x, groundY - z, [glow, blaze, edge]).setName('status:burn');
    art = { container, edge };
    burnArt.set(sprite, art);
    sprite.once('destroy', () => container.destroy());
  }
  const t = scene.time.now * 0.001;
  const scale = large ? 1.65 : 1;
  art.container.setPosition(x, groundY - z - 4).setDepth(groundY + 23).setVisible(true);
  art.container.setScale(scale, scale * (1 + 0.12 * Math.sin(t * 19)));
  art.edge.setFrame(Math.floor(t * 20) % 9);
}

// Shared by local and network players. Both advance from the authoritative
// remaining life, including when an effect first arrives midway through its cast.
export class ProjectileZone {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly edge: Phaser.GameObjects.Image;
  private readonly art: Phaser.GameObjects.Image;
  private readonly foreground?: Phaser.GameObjects.Image;
  private readonly sparks: Phaser.GameObjects.Image[];
  private remaining = 0;
  private readonly kind: ZoneKind;
  private readonly shape: typeof sanctuary;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly groundY: number,
    zone: boolean | ZoneKind
  ) {
    this.kind = typeof zone === 'boolean' ? (zone ? 'sanctuary' : 'holy') : zone;
    const ward = this.kind === 'sanctuary';
    const oil = this.kind === 'oil';
    this.shape = ward ? sanctuary : oil ? oilFire : holyFire;
    const { radiusX: rx, radiusY: ry } = this.shape;
    const depth = groundY - (ward ? 3 : 2);
    this.glow = spellImage(scene, 'light', x, groundY, rx * 2.85, ry * 2.95)
      .setDepth(depth - 0.4)
      .setTint(ward ? 0x9749f9 : oil ? 0xff4512 : 0x16befd);
    this.edge = spellImage(scene, 'wave', x, groundY, rx * 2.22, ry * 2.22)
      .setDepth(depth - 0.3)
      .setTint(ward ? 0xffdd83 : oil ? 0xff9426 : 0x86eeff);
    this.art = ward
      ? spellImage(scene, 'seal', x, groundY, rx * 2.34, ry * 2.34)
      : spellImage(scene, 'flames', x, groundY + 3, rx * 2, oil ? 92 : 76).setOrigin(0.5, 0.96);
    if (oil) this.art.setTint(0xffb554);
    this.art.setDepth(depth - 0.2);
    if (!ward) {
      this.foreground = scene.add
        .image(x, groundY, firelight(scene), 0)
        .setOrigin(0.5, 43 / 72)
        .setScale(oil ? 0.64 : 0.5)
        .setDepth(depth - 0.1);
      if (oil) this.foreground.setTint(0xff9236);
    }
    this.sparks = Array.from({ length: ward ? 12 : oil ? 11 : 9 }, (_, i) =>
      spellImage(scene, 'star', x, groundY, 1, 1)
        .setDepth(depth)
        .setTint(i % 3 ? (oil ? 0xff9438 : 0xffeba4) : ward ? 0xe6a6ff : oil ? 0xffe478 : 0xa4fdff)
    );
    this.sync(this.shape.duration);
  }

  advance(dtMs: number): void {
    if (this.remaining > 0) this.sync(Math.max(0, this.remaining - dtMs));
  }

  sync(lifeMs: number): void {
    this.remaining = lifeMs;
    const ward = this.kind === 'sanctuary';
    const { radiusX: rx, radiusY: ry, duration, fade } = this.shape;
    const t = (duration - lifeMs) * 0.001;
    const opacity = Math.min(1, lifeMs / fade);
    const pulse = 0.5 + 0.5 * Math.sin(t * (ward ? 7 : 17));
    const y = this.groundY;
    this.glow.setAlpha((0.52 + 0.21 * pulse) * opacity);
    this.edge.setAlpha((0.4 + 0.18 * pulse) * opacity);
    if (ward) {
      this.art.setAlpha((0.85 + 0.13 * pulse) * opacity);
    } else {
      this.art.setAlpha((0.81 + 0.18 * pulse) * opacity);
      this.foreground?.setFrame(Math.floor(t * 20) % 9).setAlpha(opacity);
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const p = (t * (ward ? 0.9 : 1.45) + i * 0.618034) % 1;
      const a = i * 2.4 + t * 0.48;
      const h = Math.sin(p * Math.PI);
      const x = this.x + (ward ? Math.cos(a) * rx * 0.86 : (i / 4 - 1) * rx * 0.8 + Math.sin(t * 5 + i) * 4);
      const gy = y + Math.sin(a) * ry * (ward ? 0.86 : 0.5);
      const size = (ward ? 15 : 10) * (0.4 + h * 0.66);
      this.sparks[i]
        .setPosition(x, gy - p * (ward ? 32 : 54))
        .setDisplaySize(size, size * 1.35)
        .setAlpha(h * opacity);
    }
  }

  destroy(): void {
    this.glow.destroy();
    this.edge.destroy();
    this.art.destroy();
    this.foreground?.destroy();
    this.sparks.forEach((spark) => spark.destroy());
  }
}
