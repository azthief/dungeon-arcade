import Phaser from 'phaser';
import { STAGE1_CONFIG } from '../../data/stage1';
import { VESPER_SCALE } from '../../data/vesper';
import { ASHVAEL_COUNTER } from '../../systems/BossTactics';
import { resolvePublicAssetUrl } from '../../assets/AssetManifest';
import { Ink } from './Ink';
import { ironHand } from './Illustrations';
import { bossFrame, layouts, type IllustratedKind } from './BossFrames';
import { beam, tell, laneWidth, rayLength, wingGale } from './Spells';
import { casting, furnaceHand } from './Casting';
import { paintBoss } from './Paint';
import { fist } from './Forge';
import { usesBossSprite, type BossPose, type FistPose } from './Pose';

const sheetKey = (kind: string) => 'encounter_' + kind;

// A stage owns its large sheets while active or sleeping. A nested secret
// chamber reuses its parent's texture instead of loading a second copy.
export function preloadBossArt(scene: Phaser.Scene, kind: IllustratedKind) {
  const key = sheetKey(kind);
  if (scene.textures.exists(key)) return;
  const grid = layouts[kind];
  scene.load.spritesheet(key, resolvePublicAssetUrl('assets/monsters/' + kind + '.webp'), {
    frameWidth: grid.width,
    frameHeight: grid.height,
  });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
  });
}

function sheetFor(scene: Phaser.Scene, kind: BossPose['kind']) {
  if (!(kind in layouts) || !scene.textures.exists(sheetKey(kind))) return;
  const sheet = scene.textures.get(sheetKey(kind));
  sheet.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const image = sheet.getSourceImage() as HTMLImageElement;
  const { width, height, columns } = layouts[kind as IllustratedKind];
  if (image.width === width * columns && image.height === height * (kind === 'ignis' ? 2 : 3)) return image;
}

type Anchor = { x: number; groundY: number; z: number; facing: number };

// Only the current boss owns a texture. Movement is interpolated at game speed,
// while the hand-drawn animation updates at 30 fps or on a pose change.
class Layer {
  readonly image: Phaser.GameObjects.Image;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly d: Ink;
  private frame = '';

  constructor(scene: Phaser.Scene, width: number, height: number, base: number, density = 2) {
    const key = 'boss-art-' + Phaser.Utils.String.UUID();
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
      return new Layer(scene, 526, 211, 184);
    case 'archdemon':
      return new Layer(scene, 468, 342, 312);
    case 'corona':
      return new Layer(scene, 370, 294, 268);
    case 'vesper':
      return new Layer(scene, 440, 306, 266);
    case 'crimson_dragon':
      return new Layer(scene, 468, 326, 276);
    case 'ignis':
      return new Layer(scene, 334, 414, 348);
    case 'ossian':
      return new Layer(scene, 322, 238, 198);
    case 'arachne':
      return new Layer(scene, 356, 244, 210);
    default:
      return new Layer(scene, 360, 262, 230);
  }
}

export class BossArtwork {
  private kind?: BossPose['kind'];
  private sheet?: HTMLImageElement;
  private lastEcho = -1;
  private body?: Layer;
  private ray?: Layer;
  private mark?: Layer;
  private gale?: Layer;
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
      if (p.kind === 'vesper') this.body.image.setScale(this.body.image.scale * VESPER_SCALE);
      else if (p.kind === 'crimson_dragon') this.body.image.setScale(this.body.image.scale * 1.18);
      this.ground = this.scene.add.graphics().setDepth(310);
      if (p.kind === 'ignis') {
        this.chains = this.scene.add.graphics().setDepth(354);
        this.fists = p.hands.map(() => new Layer(this.scene, 128, 120, 70));
      }
    }
    if (!p || !this.body || !this.ground) return;
    // A streamed atlas can finish after the encounter's first frame.
    this.sheet ??= sheetFor(this.scene, p.kind);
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
    const ground = this.ground.clear().setPosition(x, actor.groundY).setDepth(310).setAlpha(alpha);
    this.syncSpells(p, actor.facing);
    if (hidden) return;
    if (p.state === 'guard') {
      // Show the protected side even when the guard and windup use the same cel.
      const fx = ground.setDepth(actor.groundY + 16);
      const dx = actor.facing * 49;
      const cy = -actor.z - 74;
      const pulse = 0.75 + Math.sin(p.t * 20) * 0.17;
      fx.fillStyle(0x47c7ff, 0.22).fillEllipse(dx, cy, 34, 111);
      fx.lineStyle(6, 0x2883c5, 0.46).strokeEllipse(dx, cy, 34, 111);
      fx.lineStyle(2, 0xb8f8ff, pulse).strokeEllipse(dx, cy, 34, 111);
      fx.lineStyle(1, 0xe2fcff, 0.85).strokeEllipse(dx, cy, 25, 88);
      fx.fillStyle(0xd8fbff, pulse).fillTriangle(dx, cy - 22, dx + 7, cy, dx - 7, cy)
        .fillTriangle(dx, cy + 22, dx + 7, cy, dx - 7, cy);
    } else if (p.state === 'counter_windup') {
      const { reach, halfWidth } = ASHVAEL_COUNTER;
      const left = actor.facing > 0 ? 0 : -reach;
      ground.fillStyle(0xed481c, 0.27).fillRect(left, -halfWidth, reach, 2 * halfWidth);
      ground.lineStyle(2, 0xffcd56, 0.85).strokeRect(left, -halfWidth, reach, 2 * halfWidth);
      for (const ratio of [0.36, 0.63, 0.9]) {
        const tip = ratio * reach * actor.facing;
        ground.lineStyle(3, 0xffde8d, 0.8).lineBetween(tip - 12 * actor.facing, -10, tip, 0)
          .lineBetween(tip - 12 * actor.facing, 10, tip, 0);
      }
    }
    if (p.kind === 'arachne' && p.phase > 1 && p.state.startsWith('dive_')) {
      ground.lineStyle(3, 0xaa1734, 0.85).lineBetween(0, -actor.groundY, 0, -actor.z - 70);
      ground.lineStyle(1, 0xffd2ae, 0.78).lineBetween(1, -actor.groundY, 1, -actor.z - 70);
    } else if (p.kind === 'ignis') {
      this.chains!.clear().setPosition(x, y).setAlpha(alpha);
      p.hands.forEach((h, i) => this.drawHand(p, h, i, x, y, alpha));
    }
    const fast = p.state === 'chain_dash_rush' || p.state === 'dash_slash' || p.state === 'teleport_ambush';
    if (fast && this.sheet && !usesBossSprite(p) && (p.kind === 'arachne' || p.kind === 'archdemon')) {
      if (p.t - this.lastEcho >= 0.05) {
        this.lastEcho = p.t;
        const grid = layouts[p.kind];
        const echo = this.scene.add
          .image(x, y, sheetKey(p.kind), bossFrame(p))
          .setOrigin(0.5, grid.feet / grid.height)
          .setScale(0.5)
          .setFlipX(actor.facing < 0)
          .setTint(0xff3660)
          .setAlpha(0.4 * alpha)
          .setDepth(depth - 1);
        this.scene.tweens.add({
          targets: echo,
          alpha: 0,
          duration: 185,
          ease: 'Quad.easeOut',
          onComplete: () => echo.destroy(),
        });
      }
    }
    // Flat cels only need uploading again when their pose changes. Keep
    // flickering fire, spells and the moving tongue on the effects clock.
    const animated =
      !this.sheet ||
      giant ||
      p.phase > 1 ||
      p.kind === 'lich' ||
      p.kind === 'ossian' ||
      !['stalk', 'hover_stalk', 'recover', 'intro', 'stone_guard', 'landed_recover'].includes(p.state);
    const frame = [animated ? Math.floor(p.t * 30) : bossFrame(p), p.phase, p.state, p.flash, giant && p.open].join(
      '/'
    );
    this.body.draw(frame, p.flash && !giant, (d) => {
      if (p.kind !== 'arachne' || p.phase > 1) paintBoss(d, p, this.sheet);
      casting(d, p);
    });
  }

  // Dynamic textures are allocated on the first cast, then reused even when
  // the origin, angle and reach change every tick. Keep the aim on the
  // simulation's exact endpoints, independent of the illustrated pose.
  private syncSpells(p: BossPose, facing: number) {
    const { ray, mark, kind } = p;
    const time = Math.floor(p.t * 30);
    if (ray) {
      const layer = this.ray ??= new Layer(this.scene, rayLength + 124, 144, 72, 1);
      const dx = ray.tx - ray.x;
      const dy = ray.ty - ray.y;
      layer.image.setVisible(true)
        .setDepth(kind === 'ossian' ? 4920 : kind === 'vesper' ? 4930 : 4950)
        .setAlpha(ray.fade ?? 1)
        .setPosition(ray.x + dx / 2, ray.y + dy / 2)
        .setRotation(Math.atan2(dy, dx))
        .setScale(Math.hypot(dx, dy) / rayLength, 1);
      layer.draw([time, p.phase, ray.charge !== undefined].join('/'), false, d => beam(d, p, ray));
    } else this.ray?.image.setVisible(false);
    if (p.kind === 'vesper' && p.gale) {
      const gust = p.gale;
      const { screenWidth, screenHeight } = STAGE1_CONFIG;
      const layer = this.gale ??= new Layer(this.scene, screenWidth, screenHeight, 0, 1);
      layer.image.setVisible(true).setDepth(4200).setPosition(gust.centerX, 0).setFlipX(facing < 0);
      layer.draw(String(Math.floor(gust.elapsedMs * 0.03)), false, d => wingGale(d, gust));
    } else this.gale?.image.setVisible(false);
    if (mark) {
      const layer = this.mark ??= new Layer(this.scene, 456, 200, 100, 1);
      const lane = 'width' in mark;
      const gaze = mark.shape === 'gaze';
      const ash = kind === 'archdemon' || kind === 'corona';
      layer.image.setVisible(true)
        .setDepth(ash ? mark.y - (mark.shape === 'scorch' ? 1 : 2) : 310)
        .setPosition(mark.x + (lane ? mark.width / 2 : 0), mark.y)
        .setFlipX(lane && facing < 0)
        .setScale(lane ? mark.width / laneWidth : gaze ? 960 / laneWidth : 1, 1);
      layer.draw([time, mark.shape, p.state].join('/'), false, d => tell(d, p, mark));
    } else this.mark?.image.setVisible(false);
  }

  // Natural shadows follow the hands. The tell is on the moving knuckles.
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
    const heat = Math.floor(20 * h.windup);
    const tick = h.state === 'hover' || h.state === 'broken' ? 0 : Math.floor(p.t * 24);
    hand.draw([h.state, h.hp, h.flash, p.phase, heat, tick].join('/'), h.flash, (d) => {
      if (this.sheet) ironHand(d, this.sheet, h, p.phase === 2);
      else fist(d, h, p.phase === 2);
      furnaceHand(d, h, p.t);
    });
  }

  destroy(): void {
    this.gale?.image.destroy();
    this.gale = undefined;
    this.ray?.image.destroy();
    this.mark?.image.destroy();
    this.ray = undefined;
    this.mark = undefined;
    this.body?.image.destroy();
    this.ground?.destroy();
    this.chains?.destroy();
    this.fists.forEach((hand) => hand.image.destroy());
    this.fists = [];
    this.body = undefined;
    this.ground = undefined;
    this.chains = undefined;
    this.kind = undefined;
    this.sheet = undefined;
    this.lastEcho = -1;
  }
}
