import Phaser from 'phaser';
import { Ink } from './Ink';
import { paintBoss } from './Paint';
import { fist } from './Forge';
import { usesBossSprite, type BossPose, type FistPose } from './Pose';

type Anchor = { x: number; groundY: number; z: number; facing: number };

// Only the current boss owns a texture. Movement is interpolated at game speed,
// while the hand-drawn animation updates at 30 fps or on a pose change.
class Layer {
  readonly image: Phaser.GameObjects.Image;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly d: Ink;
  private frame = '';

  constructor(scene: Phaser.Scene, width: number, height: number, base: number) {
    const key = 'boss-art-' + Phaser.Utils.String.UUID();
    const density = 2;
    const textures = scene.textures;
    this.texture = textures.createCanvas(key, width * density, height * density)!;
    const ctx = this.texture.getContext();
    ctx.setTransform(density, 0, 0, density, (width * density) / 2, base * density);
    ctx.lineJoin = ctx.lineCap = 'round';
    this.d = new Ink(ctx);
    this.image = scene.add
      .image(0, 0, key)
      .setOrigin(0.5, base / height)
      .setScale(1 / density);
    this.image.once('destroy', () => {
      if (textures.exists(key)) textures.remove(key);
    });
  }

  draw(frame: string, flash: boolean, render: (d: Ink) => void): void {
    if (this.frame === frame) return;
    this.frame = frame;
    const ctx = this.d.c;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    render(this.d);
    if (flash) {
      ctx.save();
      ctx.resetTransform();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,248,210,0.64)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
    this.texture.refresh();
  }
}

function bodyLayer(scene: Phaser.Scene, kind: BossPose['kind']): Layer {
  switch (kind) {
    case 'minotaur':
      return new Layer(scene, 408, 272, 218);
    case 'mimic':
      return new Layer(scene, 512, 164, 144);
    case 'archdemon':
      return new Layer(scene, 468, 342, 312);
    case 'corona':
      return new Layer(scene, 370, 294, 268);
    case 'vesper':
      return new Layer(scene, 440, 306, 266);
    case 'ignis':
      return new Layer(scene, 290, 412, 348);
    case 'ossian':
      return new Layer(scene, 246, 204, 174);
    case 'arachne':
      return new Layer(scene, 276, 190, 154);
    default:
      return new Layer(scene, 340, 244, 218);
  }
}

export class BossArtwork {
  private kind?: BossPose['kind'];
  private body?: Layer;
  private fists: Layer[] = [];
  private ground?: Phaser.GameObjects.Graphics;
  private chains?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {}

  sync(actor: Anchor, p?: BossPose, opacity = 1): void {
    if (p?.kind !== this.kind) {
      this.destroy();
      if (!p) return;
      this.kind = p.kind;
      this.body = bodyLayer(this.scene, p.kind);
      this.ground = this.scene.add.graphics().setDepth(310);
      if (p.kind === 'ignis') {
        this.chains = this.scene.add.graphics().setDepth(354);
        this.fists = p.hands.map(() => new Layer(this.scene, 112, 96, 54));
      }
    }
    if (!p || !this.body || !this.ground) return;
    const x = Math.round(actor.x);
    const y = Math.round(actor.groundY - actor.z);
    const giant = p.kind === 'ignis';
    const hidden = p.state === 'abyss_blink_fade' || p.state === 'teleport_vanish';
    const alpha = hidden ? 0 : p.state === 'teleport_fade' ? 0.25 : opacity;
    const depth = giant ? 355 : actor.groundY + (usesBossSprite(p) ? -2 : 14);
    this.body.image
      .setPosition(x, y)
      .setDepth(depth)
      .setFlipX(!giant && actor.facing < 0)
      .setAlpha(alpha);
    const ground = this.ground.clear().setPosition(x, actor.groundY).setAlpha(alpha);
    if (hidden) return;
    if ('tongue' in p && p.phase === 2) {
      ground.lineStyle(2.5, 0xff426e, 0.55 + 0.26 * Math.sin(p.t * 7)).strokeEllipse(0, 0, 122, 42);
    } else if (p.kind === 'arachne' && p.state.startsWith('dive_')) {
      ground.lineStyle(3, 0xaa1734, 0.85).lineBetween(0, -actor.groundY, 0, -actor.z - 70);
      ground.lineStyle(1, 0xffd2ae, 0.78).lineBetween(1, -actor.groundY, 1, -actor.z - 70);
    } else if (p.kind === 'ignis') {
      this.chains!.clear().setPosition(x, y).setAlpha(alpha);
      p.hands.forEach((h, i) => this.drawHand(p, h, i, x, y, alpha));
    }
    const frame = [Math.floor(p.t * 30), p.phase, p.state, p.flash, giant && p.open].join('/');
    this.body.draw(frame, p.flash && !giant, (d) => paintBoss(d, p));
  }

  // Keep warning marks on the floor, behind fighters, with both moving
  // hands on the foreground layer at their independent collision positions.
  private drawHand(
    p: Extract<BossPose, { kind: 'ignis' }>,
    h: FistPose,
    i: number,
    x: number,
    y: number,
    alpha: number
  ): void {
    const g = this.ground!;
    const cy = h.y - h.height - 26;
    if (h.state === 'windup') {
      const scale = 1.25 - h.windup * 0.25;
      g.fillStyle(0xff4218, 0.22 + 0.34 * h.windup).fillEllipse(h.targetX, h.targetY, 128, 62);
      g.lineStyle(3, 0xffd066, 0.92).strokeEllipse(h.targetX, h.targetY, 128 * scale, 62 * scale);
    } else if (h.state === 'sweep_windup') {
      const width = -140 - p.leftEdge;
      g.fillStyle(0xff4818, 0.22 + 0.08 * Math.sin(p.t * 9)).fillRect(p.leftEdge, h.targetY - 26, width, 52);
      g.lineStyle(2.5, 0xffd066, 0.9).strokeRect(p.leftEdge, h.targetY - 26, width, 52);
    }
    g.fillStyle(0x09041a, 0.48).fillEllipse(h.x, h.y + 3, 85, 23);
    if (h.state !== 'broken') {
      const startY = i ? -120 : -165;
      const dx = h.x + 105,
        dy = cy - startY;
      const links = Math.max(3, Math.ceil(Math.hypot(dx, dy) / 13));
      const chain = this.chains!;
      for (let j = 0; j <= links; j++) {
        const k = j / links;
        const lx = -75 + dx * k;
        const ly = startY + dy * k + 21 * Math.sin(k * Math.PI);
        const w = j % 2 === 0 ? 16 : 12;
        const height = j % 2 === 0 ? 9 : 15;
        chain.lineStyle(6, 0x190e1b, 0.9).strokeEllipse(lx, ly, w, height, 12);
        chain.lineStyle(3, 0x98716a).strokeEllipse(lx, ly, w, height, 12);
        chain.lineStyle(1.5, 0xffb86d).lineBetween(lx - 3, ly - height / 2, lx + 3, ly - height / 2);
      }
    }
    const hand = this.fists[i];
    hand.image
      .setDepth(490)
      .setPosition(Math.round(x + h.x), Math.round(y + cy))
      .setAlpha(alpha);
    hand.draw([h.state, h.hp, h.flash, p.phase].join('/'), h.flash, (d) => fist(d, h, p.phase === 2));
  }

  destroy(): void {
    this.body?.image.destroy();
    this.ground?.destroy();
    this.chains?.destroy();
    this.fists.forEach((hand) => hand.image.destroy());
    this.fists = [];
    this.body = undefined;
    this.ground = undefined;
    this.chains = undefined;
    this.kind = undefined;
  }
}
