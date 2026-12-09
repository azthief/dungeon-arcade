import Phaser from 'phaser';
import { ClassId } from '../types/game';
import { resolveFighterSprite } from '../assets/AssetManifest';

export function getPortraitKey(classId: ClassId): string {
  return `portrait_${classId}`;
}

export function getPortraitAssetUrl(classId: ClassId): string {
  const rawBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}assets/portraits/${classId}.png`;
}

export function hasPortraitTexture(scene: Phaser.Scene, classId: ClassId): boolean {
  const key = getPortraitKey(classId);
  if (!scene.textures.exists(key)) return false;
  const tex = scene.textures.get(key);
  if (!tex || tex.key === '__MISSING') return false;
  const src = tex.source?.[0];
  return Boolean(src && src.width > 1 && src.height > 1);
}

export interface GothicPortraitOptions {
  x: number;
  y: number;
  size: number;
  classId: ClassId;
  accentColor: number;
  outerColor?: number;
  innerColor?: number;
  glowAlpha?: number;
  cornerSize?: number;
  tint?: number;
  alpha?: number;
}

export interface GothicPortraitHandle {
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Rectangle;
  outerFrame: Phaser.GameObjects.Rectangle;
  innerFrame: Phaser.GameObjects.Rectangle;
  corners: Phaser.GameObjects.Rectangle[];
  portrait: Phaser.GameObjects.Image | null;
  fallbackSprite: Phaser.GameObjects.Sprite | null;
  hasPortrait: boolean;
  setActiveStyle: (active: boolean) => void;
}

/**
 * Creates a JRPG portrait framed in a Gothic gold/silver double border with corner ornaments.
 * Automatically falls back to the procedural hero sprite if the portrait image failed to load.
 */
export function createGothicPortraitFrame(
  scene: Phaser.Scene,
  opts: GothicPortraitOptions
): GothicPortraitHandle {
  const {
    x,
    y,
    size,
    classId,
    accentColor,
    outerColor = 0xdcb358,
    innerColor = 0xfff0c2,
    glowAlpha = 0.2,
    cornerSize = Math.max(4, Math.round(size * 0.065)),
    tint,
    alpha = 1,
  } = opts;

  const container = scene.add.container(x, y);
  const outerSize = size + 6;
  const glowSize = size + 14;

  const glow = scene.add.rectangle(0, 0, glowSize, glowSize, accentColor, glowAlpha);
  const outerFrame = scene.add
    .rectangle(0, 0, outerSize, outerSize, 0x0e0712, 0.96)
    .setStrokeStyle(2, outerColor, 0.96);

  const hasPortrait = hasPortraitTexture(scene, classId);
  let portrait: Phaser.GameObjects.Image | null = null;
  let fallbackSprite: Phaser.GameObjects.Sprite | null = null;

  const children: Phaser.GameObjects.GameObject[] = [glow, outerFrame];

  if (hasPortrait) {
    portrait = scene.add.image(0, 0, getPortraitKey(classId)).setDisplaySize(size, size).setAlpha(alpha);
    if (tint !== undefined) {
      portrait.setTint(tint);
    }
    children.push(portrait);
  } else {
    const resolvedHero = resolveFighterSprite(scene, `hero_${classId}`);
    const spriteScale = resolvedHero.isSingleFrame
      ? ((size * 0.88) / Math.max(1, resolvedHero.displayHeight)) * resolvedHero.scale
      : Math.max(0.45, (size / 76) * 0.92) * resolvedHero.scale;
    fallbackSprite = scene.add
      .sprite(0, Math.round(size * (resolvedHero.isSingleFrame ? 0.44 : 0.34)), resolvedHero.textureKey, 0)
      .setOrigin(resolvedHero.originX, resolvedHero.originY)
      .setScale(spriteScale)
      .setAlpha(alpha);
    if (tint !== undefined) {
      fallbackSprite.setTint(tint);
    }
    if (!resolvedHero.isSingleFrame && scene.anims.exists(`${resolvedHero.textureKey}_idle`)) {
      fallbackSprite.play(`${resolvedHero.textureKey}_idle`);
    }
    children.push(fallbackSprite);
  }

  const innerFrame = scene.add
    .rectangle(0, 0, size, size, 0x000000, 0)
    .setStrokeStyle(1, innerColor, 0.85);
  children.push(innerFrame);

  const half = outerSize / 2;
  const corners: Phaser.GameObjects.Rectangle[] = [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ].map(([cx, cy]) =>
    scene.add
      .rectangle(cx, cy, cornerSize, cornerSize, outerColor, 1)
      .setAngle(45)
      .setStrokeStyle(1, 0x24101c, 0.95)
  );
  children.push(...corners);

  container.add(children);

  const setActiveStyle = (active: boolean): void => {
    glow.setFillStyle(accentColor, active ? 0.36 : 0.04);
    outerFrame.setStrokeStyle(active ? 2.5 : 1.5, active ? 0xf5cf6b : 0x7a7188, active ? 1 : 0.85);
    innerFrame.setStrokeStyle(active ? 1.5 : 1, active ? accentColor : 0x453852, active ? 0.95 : 0.7);
    corners.forEach((c) => c.setFillStyle(active ? 0xffe082 : 0x8b8199, 1));

    if (portrait) {
      if (active) {
        portrait.clearTint();
        portrait.setAlpha(1);
        portrait.setDisplaySize(size + 2, size + 2);
      } else {
        portrait.setTint(0x7d758c);
        portrait.setAlpha(0.86);
        portrait.setDisplaySize(size, size);
      }
    } else if (fallbackSprite) {
      if (active) {
        fallbackSprite.clearTint();
        fallbackSprite.setAlpha(1);
      } else {
        fallbackSprite.setTint(0x888099);
        fallbackSprite.setAlpha(0.75);
      }
    }
  };

  return {
    container,
    glow,
    outerFrame,
    innerFrame,
    corners,
    portrait,
    fallbackSprite,
    hasPortrait,
    setActiveStyle,
  };
}
