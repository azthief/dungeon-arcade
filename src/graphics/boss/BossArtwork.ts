import Phaser from 'phaser';
import { STAGE1_CONFIG } from '../../data/stage1';
import { VESPER_GALE, VESPER_SCALE } from '../../data/vesper';
import { soundEngine } from '../../audio/SoundEngine';
import { ASHVAEL_COUNTER, IGNIS_ORB, IGNIS_SCALE, IGNIS_SLAM, IGNIS_WAVE } from '../../systems/BossTactics';
import { resolvePublicAssetUrl } from '../../assets/AssetManifest';
import { Ink } from './Ink';
import { ironHand } from './Illustrations';
import { bossFrame, layouts, type IllustratedKind } from './BossFrames';
import { beam, tell, laneWidth, rayLength, wingGale } from './Spells';
import { createStormBreath } from './StormBreath';
import { createBossBeamShader, hasWebGLPipelines, type BossBeamShaderKind } from './BossBeams';
import { boltPath } from '../fx/Bolt';
import { paintLichCharge } from '../fx/LichSkull';
import { paintOssianCharge } from '../fx/OssianSkull';
import { paintCarmillaCharge } from '../fx/CarmillaWave';
import { paintIgnisCharge } from '../fx/IgnisOrb';
import { paintSlashCharge } from '../fx/AshvaelSlash';
import { stormFloor, stormSky } from './StormEye';
import { gatherSilk, paintCaptive, reelSilk, silkWarning } from './ArachneWeb';
import { casting, furnaceHand } from './Casting';
import { paintBoss } from './Paint';
import { fist, lavaLane } from './Forge';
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
export class Layer {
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
      return new Layer(scene, 322, 258, 198);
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
  private breath?: Phaser.GameObjects.Image;
  private beamShader?: Phaser.GameObjects.Image;
  private beamShaderKind?: BossBeamShaderKind;
  private beamFloorGlow?: Phaser.GameObjects.Graphics;
  private beamFloorHalo?: Phaser.GameObjects.Image;
  private mark?: Layer;
  private orbCharge?: Layer;
  private slashCharge?: Layer;
  private gale?: Layer;
  private eyeFloor?: Layer;
  private eyeSky?: Layer;
  private stormActive?: boolean;
  private fists: Layer[] = [];
  private ground?: Phaser.GameObjects.Graphics;
  private chains?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {}

  sync(actor: Anchor, p?: BossPose, opacity = 1, perspective = 1): void {
    if (p?.kind !== this.kind) {
      this.destroy();
      if (!p) return;
      this.kind = p.kind;
      this.body = bodyLayer(this.scene, p.kind);
      if (p.kind === 'vesper') this.body.image.setScale(this.body.image.scale * VESPER_SCALE);
      else if (p.kind === 'crimson_dragon') this.body.image.setScale(this.body.image.scale * 1.18);
      this.ground = this.scene.add.graphics().setDepth(310);
      if (p.kind === 'ignis') {
        // Keep the painted cels at native atlas density, including the charge and HP bars.
        this.body.image.setScale(this.body.image.scale * IGNIS_SCALE);
        this.chains = this.scene.add.graphics().setDepth(354).setScale(IGNIS_SCALE);
        this.fists = p.hands.map(() => {
          const hand = new Layer(this.scene, 128, 120, 70);
          hand.image.setScale(hand.image.scale * IGNIS_SCALE);
          return hand;
        });
      }
    }
    if (!p || !this.body || !this.ground) return;
    if (p.kind === 'gargoyle') this.body.image.setScale(0.5 * perspective);
    // A streamed atlas can finish after the encounter's first frame.
    this.sheet ??= sheetFor(this.scene, p.kind);
    const x = Math.round(actor.x);
    const y = Math.round(actor.groundY - actor.z);
    const giant = p.kind === 'ignis';
    const hidden = p.state === 'abyss_blink_fade' || p.state === 'teleport_vanish';
    const alpha = hidden ? 0 : p.state === 'teleport_fade' ? 0.25 : opacity;
    const chargingWave = p.kind === 'arachne' && p.state.startsWith('wave_') && p.windup !== undefined;
    const prey = p.kind === 'arachne' && p.prey;
    // The captured hero must stay in front of the spider's forelegs, even at the lane edge.
    const depth = giant ? 355 : p.kind === 'vesper' && p.eye ? 316
      : prey ? Math.min(prey.y + 8, actor.groundY + 14)
      : actor.groundY + (usesBossSprite(p) && !chargingWave ? -2 : 14);
    this.body.image
      .setPosition(x, y)
      .setDepth(depth)
      .setFlipX(!giant && actor.facing < 0)
      .setAlpha(alpha);
    const ground = this.ground.clear().setPosition(x, actor.groundY).setDepth(310).setAlpha(alpha);
    this.syncSpells(p, actor);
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
      const dir = actor.facing;
      const pulse = 0.72 + 0.28 * Math.sin(p.t * 28);
      // Tapered crimson-gold blade-counter killzone instead of a flat orange rectangle.
      ground.fillStyle(0xff2a48, 0.22 * pulse).fillEllipse(dir * reach * 0.5, 0, reach * 1.04, halfWidth * 2.05);
      ground.fillStyle(0xff9b38, 0.24 * pulse).fillEllipse(dir * reach * 0.48, 0, reach * 0.88, halfWidth * 1.15);
      ground.lineStyle(4, 0xff2c52, 0.48 * pulse).strokeEllipse(dir * reach * 0.5, 0, reach * 1.02, halfWidth * 1.92);
      ground.lineStyle(1.8, 0xffe488, 0.94 * pulse).strokeEllipse(dir * reach * 0.5, 0, reach * 1.02, halfWidth * 1.92);
      for (const ratio of [0.28, 0.55, 0.82]) {
        const shift = ((p.t * 2.4 + ratio) % 1) * reach * dir;
        const fade = Math.sin(((p.t * 2.4 + ratio) % 1) * Math.PI);
        ground.lineStyle(3.2, 0xff6238, 0.55 * fade)
          .lineBetween(shift - 18 * dir, -14, shift, 0)
          .lineBetween(shift - 18 * dir, 14, shift, 0);
        ground.lineStyle(1.6, 0xfff3b5, 0.92 * fade)
          .lineBetween(shift - 15 * dir, -11, shift, 0)
          .lineBetween(shift - 15 * dir, 11, shift, 0);
      }
    }
    if (p.kind === 'arachne' && p.phase > 1 && p.state.startsWith('dive_')) {
      ground.lineStyle(3, 0xaa1734, 0.85).lineBetween(0, -actor.groundY, 0, -actor.z - 70);
      ground.lineStyle(1, 0xffd2ae, 0.78).lineBetween(1, -actor.groundY, 1, -actor.z - 70);
    } else if (p.kind === 'ignis') {
      ground.fillStyle(0x100614, 0.5).fillEllipse(0, 10 * IGNIS_SCALE, 276 * IGNIS_SCALE, 28 * IGNIS_SCALE);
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
    // Release can move a charge to the burst layer within the same pose.
    const chargingRift = p.kind === 'ossian' && p.windup !== undefined;
    const frame = [
      animated ? Math.floor(p.t * 30) : bossFrame(p), p.phase, p.state, p.flash, giant && p.open, chargingRift || chargingWave,
    ].join('/');
    this.body.draw(frame, p.flash && !giant, (d) => {
      if (p.kind !== 'arachne' || p.phase > 1) paintBoss(d, p, this.sheet);
      casting(d, p);
      if (p.kind === 'lich' && p.state === 'soul_volley') paintLichCharge(this.scene, d, p, !!this.sheet);
      if (chargingRift) paintOssianCharge(this.scene, d, p, actor.z, !!this.sheet);
      if (chargingWave) paintCarmillaCharge(this.scene, d, p);
      if (p.kind === 'arachne' && p.phase === 2) gatherSilk(d, p, actor.z);
    });
  }

  // Dynamic textures are allocated on the first cast, then reused even when
  // the origin, angle and reach change every tick. Keep the aim on the
  // simulation's exact endpoints, independent of the illustrated pose.
  private syncSpells(p: BossPose, actor: Anchor) {
    const { facing } = actor;
    const { ray, mark, kind } = p;
    const prey = p.kind === 'arachne' ? p.prey : undefined;
    const target = p.kind === 'arachne' ? p.webTarget : undefined;
    const time = Math.floor(p.t * 30);
    const webgl = hasWebGLPipelines(this.scene);

    if (p.kind === 'vesper' && ray && webgl) {
      const jet = this.breath ??= createStormBreath(this.scene).once('destroy', () => soundEngine.stopBreath());
      const elapsed = p.breathMs ?? p.gale?.elapsedMs ?? 0;
      soundEngine.syncBreath(elapsed, p.gale ? Math.floor(elapsed / VESPER_GALE.beatMs) : undefined);
      const dx = ray.tx - ray.x, dy = ray.ty - ray.y;
      jet.setVisible(true)
        .setPosition(ray.x + dx / 2, ray.y + dy / 2)
        .setRotation(Math.atan2(dy, dx))
        .setDisplaySize(Math.hypot(dx, dy) * 1.2, 176)
        .setPipelineData('time', elapsed / 1000)
        .setPipelineData('phase', p.phase === 2 ? 1 : 0)
        .setPipelineData('gale', p.gale ? 1 : 0);
      this.syncBeamFloorContact(ray.tx, ray.ty + 16, p.t, p.phase === 2 ? 0x9b66ff : 0x38d8ff, 0xe8ffff, 1, 'storm');
    } else if (this.breath?.visible) {
      this.breath.setVisible(false);
      soundEngine.stopBreath();
    }

    const shaderKind: BossBeamShaderKind | undefined =
      ray && webgl && kind !== 'vesper'
        ? kind === 'crimson_dragon'
          ? 'dragon-flame-breath'
          : kind === 'ossian'
            ? 'ossian-eye-beam'
            : kind === 'archdemon' || kind === 'corona'
              ? 'eclipse-abyss-beam'
              : undefined
        : undefined;

    if (ray && shaderKind) {
      if (this.beamShaderKind !== shaderKind) {
        this.beamShader?.destroy();
        this.beamShader = createBossBeamShader(this.scene, shaderKind);
        this.beamShaderKind = shaderKind;
      }
      const dx = ray.tx - ray.x;
      const dy = ray.ty - ray.y;
      const len = Math.max(24, Math.hypot(dx, dy));
      const pad = shaderKind === 'dragon-flame-breath' ? 1.24 : shaderKind === 'eclipse-abyss-beam' ? 1.18 : 1.16;
      const height = shaderKind === 'dragon-flame-breath' ? 212 : shaderKind === 'eclipse-abyss-beam' ? 196 : 136;
      const depth = kind === 'ossian' ? 4920 : kind === 'crimson_dragon' ? 4935 : 4950;
      const elapsedSec = p.kind === 'crimson_dragon' && p.breathMs !== undefined ? p.breathMs / 1000 : p.t;
      const styleVal =
        kind === 'archdemon' ? 2 : kind === 'corona' ? (p.phase >= 3 ? 1 : 0) : p.phase >= 2 ? 1 : 0;
      const fade = ray.fade ?? 1;
      const charge = ray.charge ?? -1;
      this.beamShader!
        .setVisible(true)
        .setDepth(depth)
        .setAlpha(1)
        .setPosition(ray.x + dx / 2, ray.y + dy / 2)
        .setRotation(Math.atan2(dy, dx))
        .setDisplaySize(len * pad, height)
        .setPipelineData('time', elapsedSec)
        .setPipelineData('style', styleVal)
        .setPipelineData('fade', fade)
        .setPipelineData('charge', charge);
      this.ray?.image.setVisible(false);

      if (charge < 0) {
        if (kind === 'crimson_dragon') {
          this.syncBeamFloorContact(ray.tx, ray.ty + 14, p.t, p.phase >= 2 ? 0xff4c18 : 0xff6b1a, 0xfff0a3, fade, 'fire');
        } else if (kind === 'ossian') {
          this.syncBeamFloorContact(ray.tx, ray.ty, p.t, p.phase >= 2 ? 0xaa58ff : 0x2deeff, 0xe8ffff, fade, 'eye');
        } else if (kind !== 'vesper') {
          this.hideBeamFloorContact();
        }
      } else {
        this.hideBeamFloorContact();
      }
    } else {
      this.beamShader?.setVisible(false);
      if (!(p.kind === 'vesper' && ray && webgl)) {
        this.hideBeamFloorContact();
      }
      if (ray && kind !== 'vesper') {
        const layer = this.ray ??= new Layer(this.scene, rayLength + 124, 144, 72, 1);
        const dx = ray.tx - ray.x;
        const dy = ray.ty - ray.y;
        layer.image.setVisible(true)
          .setDepth(kind === 'ossian' ? 4920 : 4950)
          .setAlpha(ray.fade ?? 1)
          .setPosition(ray.x + dx / 2, ray.y + dy / 2)
          .setRotation(Math.atan2(dy, dx))
          .setScale(Math.hypot(dx, dy) / rayLength, 1);
        layer.draw([time, p.phase, ray.charge !== undefined].join('/'), false, d => beam(d, p, ray));
      } else if (prey && p.state === 'web_pull') {
        const layer = this.ray ??= new Layer(this.scene, rayLength + 124, 144, 72, 1);
        const x = actor.x + facing * 44, y = actor.groundY - actor.z - 56;
        const dx = prey.x - x, dy = prey.y - 48 - y;
        const length = Math.hypot(dx, dy);
        layer.image.setVisible(true).setDepth(Math.max(prey.y, actor.groundY) + 18)
          .setPosition(x + dx / 2, y + dy / 2).setRotation(Math.atan2(dy, dx)).setScale(length / rayLength, 1);
        layer.draw('silk/' + time, false, d => reelSilk(d, length, p.windup ?? 0));
      } else this.ray?.image.setVisible(false);
    }

    const gust = (p.kind === 'vesper' || p.kind === 'crimson_dragon') ? p.gale : undefined;
    if (gust) {
      const { screenWidth, screenHeight } = STAGE1_CONFIG;
      const layer = this.gale ??= new Layer(this.scene, screenWidth, screenHeight, 0, 1);
      layer.image.setVisible(true).setDepth(4200).setPosition(gust.centerX, 0).setFlipX(facing < 0);
      layer.draw([gust.fire ? 'f' : 's', Math.floor(gust.elapsedMs * 0.03)].join('/'), false, d => wingGale(d, gust));
    } else this.gale?.image.setVisible(false);
    if (p.kind === 'vesper' && p.eye) {
      const { eye, phase } = p;
      const { screenWidth, walkMaxY } = STAGE1_CONFIG;
      const floor = this.eyeFloor ??= new Layer(this.scene, screenWidth, walkMaxY + 16, 0, 1);
      const sky = this.eyeSky ??= new Layer(this.scene, screenWidth, 368, -106, 1);
      // Drive both clients from the cast clock, including a guest joining mid-storm.
      const active = eye.elapsedMs >= eye.warningMs;
      if (!active && this.stormActive === undefined) soundEngine.playTrapTelegraph();
      if (active && !this.stormActive) soundEngine.playLightning();
      this.stormActive = active;
      floor.image.setVisible(true).setDepth(315).setPosition(eye.centerX, 0);
      sky.image.setVisible(true).setDepth(4200).setPosition(eye.centerX, 0);
      const key = [phase, active, Math.floor(eye.elapsedMs * 0.03), eye.fromX].join('/');
      floor.draw(key, false, d => stormFloor(this.scene, d, eye, phase));
      sky.draw(key, false, d => stormSky(this.scene, d, eye));
    } else {
      this.eyeFloor?.image.setVisible(false);
      this.eyeSky?.image.setVisible(false);
      this.stormActive = undefined;
    }
    if ((p.kind === 'corona' || p.kind === 'archdemon') && p.slash && p.windup !== undefined) {
      const { slash, windup, phase } = p;
      const layer = this.slashCharge ??= new Layer(this.scene, 352, 304, 250);
      layer.image.setVisible(true).setDepth(actor.groundY + 28).setPosition(actor.x, actor.groundY).setFlipX(facing < 0);
      layer.draw([slash, Math.floor(windup * 60)].join('/'), false, d => paintSlashCharge(this.scene, d, slash, windup, phase));
    } else this.slashCharge?.image.setVisible(false);
    // The near fist can cross the vent. Keep the shot count legible above it.
    if (p.kind === 'ignis' && p.orbFan && p.windup !== undefined) {
      const { orbFan, windup } = p;
      const layer = this.orbCharge ??= new Layer(this.scene, 180, 180, 90);
      layer.image.setVisible(true).setDepth(490.25).setPosition(actor.x - IGNIS_ORB.forward, actor.groundY - IGNIS_ORB.height);
      layer.draw([time, orbFan].join('/'), false, d => paintIgnisCharge(this.scene, d, orbFan, windup));
    } else this.orbCharge?.image.setVisible(false);
    if (p.kind === 'ignis' && p.waveLanes?.length && p.windup !== undefined) {
      // The lanes belong to the simulation in world pixels, independent of the titan's scale.
      const { screenWidth, walkMinY, walkMaxY } = STAGE1_CONFIG;
      const { waveLanes, windup } = p;
      const origin = screenWidth / 2 - 44;
      const layer = this.mark ??= new Layer(this.scene, screenWidth, walkMaxY - walkMinY + 80, 40, 1);
      layer.image.setVisible(true).setDepth(309).setPosition(actor.x - IGNIS_WAVE.forward - origin, walkMinY);
      layer.draw([time, ...waveLanes].join('/'), false, d => {
        for (const lane of waveLanes) {
          d.at(origin, lane - walkMinY, 0, () => lavaLane(d, p.t, windup, screenWidth - 44, lane));
        }
      });
    } else if (prey && p.kind === 'arachne') {
      const layer = this.mark ??= new Layer(this.scene, 456, 200, 100, 1);
      layer.image.setVisible(true).setDepth(Math.max(actor.groundY, prey.y) + 20)
        .setPosition(prey.x, prey.y - 56).setFlipX(facing < 0);
      layer.draw([time, p.state].join('/'), false, d => {
        paintCaptive(d, p, (actor.x - prey.x) * facing, actor.groundY - prey.y);
      });
    } else if (target) {
      const layer = this.mark ??= new Layer(this.scene, 456, 200, 100, 1);
      layer.image.setVisible(true).setDepth(310).setPosition(target.x, target.y).setFlipX(false);
      layer.draw([time, 'web', target.snare].join('/'), false, d => silkWarning(d, p.t, target.snare));
    } else if (mark) {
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

  private hideBeamFloorContact(): void {
    this.beamFloorGlow?.clear().setVisible(false);
    this.beamFloorHalo?.setVisible(false);
  }

  // Organic crackling sparks & soft radial bloom at the beam's far end (no hard rings).
  private syncBeamFloorContact(
    tx: number, y: number, t: number, outer: number, inner: number, fade: number, mode: 'storm' | 'fire' | 'eye'
  ): void {
    const compact = mode === 'eye';
    const pulse = 0.8 + 0.2 * Math.sin(t * 34);
    if (this.scene.textures.exists('fx_soft_glow')) {
      const halo = this.beamFloorHalo ??= this.scene.add.image(tx, y, 'fx_soft_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(4931);
      halo.setVisible(true)
        .setPosition(tx, y)
        .setTint(outer)
        .setDisplaySize((compact ? 92 : 172) * pulse, (compact ? 68 : 74) * pulse)
        .setAlpha(0.62 * fade);
    }
    const g = this.beamFloorGlow ??= this.scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(4932);
    g.setVisible(true).clear().setPosition(tx, y);

    if (mode === 'storm') {
      // Crackling jagged mini-arcs snapping away from the lightning tip.
      const step = Math.floor(t * 18);
      for (let i = 0; i < 4; i++) {
        const ang = (i - 1.5) * 0.72 + Math.sin(step * 2.3 + i * 5) * 0.35 - Math.PI * 0.5;
        const reach = 28 + ((step * 17 + i * 29) % 34);
        const pts = boltPath([0, 0], [Math.cos(ang) * reach, Math.sin(ang) * reach * 0.75], step * 97 + i * 31);
        const trace = () => {
          g.beginPath().moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
          g.strokePath();
        };
        g.lineStyle(4, outer, 0.42 * fade);
        trace();
        g.lineStyle(1.3, inner, 0.92 * fade);
        trace();
      }
    }

    const count = compact ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const u = (t * 3.8 + i * 0.618034) % 1;
      const spread = ((i % 2 ? 1 : -1) * (10 + ((i * 23) % (compact ? 36 : 64)))) * u;
      const rise = (compact ? 36 : 62) * Math.sin(u * Math.PI) * (0.45 + 0.55 * (((i * 7) % 3) / 2));
      const a = (1 - u) * fade;
      if (mode === 'fire') {
        g.fillStyle(outer, 0.55 * a).fillCircle(spread, -rise, 3.6 * (1 - u));
        g.fillStyle(inner, 0.92 * a).fillCircle(spread, -rise, 1.7 * (1 - u));
      } else {
        g.lineStyle(2.4, outer, 0.55 * a).lineBetween(spread * 0.62, -rise * 0.52, spread, -rise);
        g.lineStyle(1.1, inner, 0.94 * a).lineBetween(spread * 0.76, -rise * 0.72, spread, -rise);
      }
    }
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
    const s = IGNIS_SCALE;
    // Hand poses are already in world units. Only offset the art pivot from the knuckles.
    const cy = h.y - h.height - 30 * s;
    g.fillStyle(0x09041a, 0.48).fillEllipse(h.x, h.y + 3 * s, 85 * s, 23 * s);
    if (h.state === 'windup') {
      // Glowing molten target circle contracting under the raised iron fist before slam.
      const w = h.windup;
      const pulse = 0.72 + 0.28 * Math.sin(p.t * 26);
      const width = 2 * IGNIS_SLAM.rx, height = 2 * IGNIS_SLAM.ry;
      g.fillStyle(0xff4214, (0.16 + 0.24 * w) * pulse).fillEllipse(h.x, h.y, width, height);
      g.lineStyle(3 * s, 0xff8c2c, 0.72 * pulse).strokeEllipse(h.x, h.y, width, height);
      const r = 1 - 0.72 * w;
      g.lineStyle(2 * s, 0xffe488, 0.92).strokeEllipse(h.x, h.y, width * r, height * r);
    } else if (h.state === 'sweeping') {
      // Roaring molten ground wake & scraping embers trailing behind the sweeping iron fist.
      const pulse = 0.75 + 0.25 * Math.sin(p.t * 32);
      g.fillStyle(0xff4e14, 0.34 * pulse).fillEllipse(h.x + 48 * s, h.y, 140 * s, 42 * s);
      g.fillStyle(0xffae38, 0.42 * pulse).fillEllipse(h.x + 28 * s, h.y, 82 * s, 24 * s);
      for (let k = 0; k < 6; k++) {
        const u = (p.t * 4.5 + k * 0.618) % 1;
        const sx = h.x + (18 + u * 118) * s;
        const sy = h.y + (Math.sin(k * 3.1) * 14 - Math.sin(u * Math.PI) * 28) * s;
        g.lineStyle(2.4 * s, 0xff6e1c, (1 - u) * 0.85).lineBetween(sx - 10 * s, sy + 2 * s, sx + 4 * s, sy - 3 * s);
        g.fillStyle(0xfff2a6, 1 - u).fillCircle(sx, sy, 2.2 * s * (1 - u));
      }
    }
    if (h.state !== 'broken') {
      // Draw links in body coordinates from each shoulder gear to the moving wrist.
      const startX = -78, startY = i ? -120 : -166;
      const dx = h.x / s + 30 - startX, dy = cy / s - startY;
      const span = Math.hypot(dx, dy);
      const links = Math.max(3, Math.ceil(span / 12));
      const sag = Math.min(21, span * 0.22);
      const chain = this.chains!;
      for (let j = 0; j <= links; j++) {
        const k = j / links;
        const lx = startX + dx * k;
        const ly = startY + dy * k + sag * Math.sin(k * Math.PI);
        const w = j % 2 === 0 ? 16 : 12;
        const height = j % 2 === 0 ? 9 : 15;
        chain.lineStyle(6, 0x190e1b, 0.9).strokeEllipse(lx, ly, w, height, 12);
        chain.lineStyle(3, 0x98716a).strokeEllipse(lx, ly, w, height, 12);
        chain.lineStyle(1.5, 0xffb86d).lineBetween(lx - 3, ly - height / 2, lx + 3, ly - height / 2);
      }
    }
    const hand = this.fists[i];
    hand.image
      // Keep the hero visible at the gate when the fists reappear.
      .setDepth(h.state === 'broken' ? 311 : h.state === 'hover' ? 356 : 490)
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
    this.breath?.destroy();
    this.breath = undefined;
    this.beamShader?.destroy();
    this.beamShader = undefined;
    this.beamShaderKind = undefined;
    this.beamFloorGlow?.destroy();
    this.beamFloorGlow = undefined;
    this.beamFloorHalo?.destroy();
    this.beamFloorHalo = undefined;
    this.eyeFloor?.image.destroy();
    this.eyeFloor = undefined;
    this.eyeSky?.image.destroy();
    this.eyeSky = undefined;
    this.stormActive = undefined;
    this.gale?.image.destroy();
    this.gale = undefined;
    this.orbCharge?.image.destroy();
    this.orbCharge = undefined;
    this.slashCharge?.image.destroy();
    this.slashCharge = undefined;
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
