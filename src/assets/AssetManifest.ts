import Phaser from 'phaser';
import { CLASS_LIST } from '../data/classes';
import { ClassId, StageId } from '../types/game';
import type { BgmTrack } from '../audio/SoundEngine';

export type BackgroundSlotId = StageId | 'ending_dawn';

export type IconSlotId =
  | 'iron_default'
  | 'crimson_flame'
  | 'silver_storm'
  | 'eclipse_relic'
  | 'dagger'
  | 'holy_water'
  | 'potion'
  | 'magic_scroll';

export type SfxId =
  | 'swing'
  | 'hit'
  | 'hit_heavy'
  | 'guard'
  | 'parry'
  | 'jump'
  | 'dash'
  | 'slide'
  | 'backhop'
  | 'magic'
  | 'mega_crash'
  | 'lightning'
  | 'holy_water'
  | 'heal'
  | 'pickup'
  | 'menu_tick'
  | 'menu_open'
  | 'boss_slam'
  | 'boss_roar'
  | 'go_chime'
  | 'coin_buy'
  | 'trap_telegraph'
  | 'trap_trigger'
  | 'teleport'
  | 'door_enter'
  | 'stun_strike'
  | 'rising_launcher'
  | 'weapon_equip'
  | 'treasure_fanfare';

export interface PortraitAssetEntry {
  enabled: boolean;
  path: string;
}

export interface BackgroundAssetEntry {
  enabled: boolean;
  path: string;
  parallaxFactor?: number;
  overlayAlpha?: number;
  floorOverlayAlpha?: number;
}

export interface IconAssetEntry {
  enabled: boolean;
  path: string;
}

export interface SpriteAnimConfig {
  frames: number[];
  frameRate?: number;
  repeat?: number;
}

export interface SpriteAssetEntry {
  enabled: boolean;
  path: string;
  frameWidth: number;
  frameHeight: number;
  filter?: 'NEAREST' | 'LINEAR';
  scale?: number;
  originX?: number;
  originY?: number;
  animations?: Record<string, SpriteAnimConfig>;
}

export interface AudioBgmEntry {
  enabled: boolean;
  path: string;
  volume?: number;
  loop?: boolean;
}

export interface AudioSfxEntry {
  enabled: boolean;
  path: string;
  volume?: number;
}

export interface AudioManifestSection {
  bgm?: Partial<Record<Exclude<BgmTrack, 'none'>, AudioBgmEntry>>;
  sfx?: Partial<Record<SfxId, AudioSfxEntry>>;
}

export interface VideoAssetEntry {
  enabled: boolean;
  path: string;
  fallbackPath?: string;
  volume?: number;
  poster?: string;
}

export interface AssetManifestData {
  $schema?: string;
  version: number;
  description?: string;
  portraits?: Partial<Record<ClassId, PortraitAssetEntry>>;
  backgrounds?: Partial<Record<BackgroundSlotId, BackgroundAssetEntry>>;
  icons?: Partial<Record<IconSlotId, IconAssetEntry>>;
  sprites?: Record<string, SpriteAssetEntry>;
  audio?: AudioManifestSection;
  videos?: {
    opening?: VideoAssetEntry;
  };
}

export interface ResolvedFighterSprite {
  textureKey: string;
  isExternal: boolean;
  scale: number;
  originX: number;
  originY: number;
}

export const PROCEDURAL_ICON_TO_SLOT: Record<string, IconSlotId> = {
  icon_weapon_iron: 'iron_default',
  icon_weapon_flame: 'crimson_flame',
  icon_weapon_storm: 'silver_storm',
  icon_weapon_eclipse: 'eclipse_relic',
  icon_dagger: 'dagger',
  icon_holy_water: 'holy_water',
  icon_potion: 'potion',
  icon_scroll: 'magic_scroll',
  // Also allow direct IconSlotId lookup
  iron_default: 'iron_default',
  crimson_flame: 'crimson_flame',
  silver_storm: 'silver_storm',
  eclipse_relic: 'eclipse_relic',
  dagger: 'dagger',
  holy_water: 'holy_water',
  potion: 'potion',
  magic_scroll: 'magic_scroll',
};

const DEFAULT_FIGHTER_ANIMATIONS: Record<string, SpriteAnimConfig> = {
  idle: { frames: [0, 1], frameRate: 4, repeat: -1 },
  walk: { frames: [2, 3, 4, 5], frameRate: 9, repeat: -1 },
  attack1: { frames: [6, 7], frameRate: 14, repeat: 0 },
  attack2: { frames: [8, 9], frameRate: 14, repeat: 0 },
  attack3: { frames: [10, 11], frameRate: 12, repeat: 0 },
  jump: { frames: [12], frameRate: 1, repeat: 0 },
  guard: { frames: [13], frameRate: 1, repeat: 0 },
  hurt: { frames: [14], frameRate: 1, repeat: 0 },
  magic: { frames: [15], frameRate: 1, repeat: 0 },
  slide: { frames: [16], frameRate: 1, repeat: 0 },
  backhop: { frames: [17], frameRate: 1, repeat: 0 },
};

const EMPTY_MANIFEST: AssetManifestData = { version: 1 };

let cachedManifest: AssetManifestData | null = null;
let manifestLoadPromise: Promise<AssetManifestData> | null = null;
const loadedSpriteOverrides = new Map<string, SpriteAssetEntry>();

export function resolvePublicAssetUrl(relPath: string): string {
  const trimmed = relPath.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const rawBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanRel = trimmed.replace(/^\/+/, '');
  return `${base}${cleanRel}`;
}

export function getManifestJsonUrl(): string {
  return resolvePublicAssetUrl('assets/manifest.json');
}

export function setAssetManifestCache(data: AssetManifestData | null | undefined): AssetManifestData {
  if (data && typeof data === 'object') {
    cachedManifest = data;
  } else if (!cachedManifest) {
    cachedManifest = EMPTY_MANIFEST;
  }
  return cachedManifest;
}

export function hasCachedManifest(): boolean {
  return cachedManifest !== null;
}

export function getAssetManifest(): AssetManifestData {
  return cachedManifest ?? EMPTY_MANIFEST;
}

/**
 * Loads public/assets/manifest.json once and caches the result.
 * Never throws; silently returns an empty manifest on network or parse errors.
 */
export function loadAssetManifest(): Promise<AssetManifestData> {
  if (cachedManifest) {
    return Promise.resolve(cachedManifest);
  }
  if (manifestLoadPromise) {
    return manifestLoadPromise;
  }

  manifestLoadPromise = fetch(getManifestJsonUrl(), { cache: 'no-cache' })
    .then(async (res) => {
      if (!res.ok) return EMPTY_MANIFEST;
      const json = (await res.json()) as AssetManifestData;
      return setAssetManifestCache(json);
    })
    .catch(() => setAssetManifestCache(EMPTY_MANIFEST));

  return manifestLoadPromise;
}

export function isTextureUsable(scene: Phaser.Scene, key: string): boolean {
  if (!scene.textures.exists(key)) return false;
  const tex = scene.textures.get(key);
  if (!tex || tex.key === '__MISSING') return false;
  const src = tex.source?.[0];
  return Boolean(src && src.width > 1 && src.height > 1);
}

// ==================== BACKGROUNDS ====================

export function getExternalBackgroundKey(slotId: BackgroundSlotId): string {
  return `ext_bg_${slotId}`;
}

export function hasExternalBackground(scene: Phaser.Scene, slotId: BackgroundSlotId): boolean {
  return isTextureUsable(scene, getExternalBackgroundKey(slotId));
}

export function getBackgroundConfig(slotId: BackgroundSlotId): BackgroundAssetEntry | undefined {
  return getAssetManifest().backgrounds?.[slotId];
}

// ==================== ICONS ====================

export function getExternalIconKey(slotId: IconSlotId): string {
  return `ext_icon_${slotId}`;
}

export function hasExternalIcon(scene: Phaser.Scene, slotId: IconSlotId): boolean {
  return isTextureUsable(scene, getExternalIconKey(slotId));
}

export function resolveIconTexture(
  scene: Phaser.Scene,
  proceduralOrSlotKey: string
): { key: string; isExternal: boolean } {
  const slotId = PROCEDURAL_ICON_TO_SLOT[proceduralOrSlotKey];
  if (slotId) {
    const extKey = getExternalIconKey(slotId);
    if (isTextureUsable(scene, extKey)) {
      return { key: extKey, isExternal: true };
    }
  }
  return { key: proceduralOrSlotKey, isExternal: false };
}

/**
 * Computes the uniform scale needed so either an external high-res icon (e.g. 128x128)
 * or a procedural pixel icon displays cleanly at `targetPx` (or `proceduralScale` fallback).
 */
export function getIconRenderScale(
  scene: Phaser.Scene,
  proceduralOrSlotKey: string,
  targetPx: number,
  proceduralScale = 1.0
): { key: string; scale: number; isExternal: boolean } {
  const resolved = resolveIconTexture(scene, proceduralOrSlotKey);
  if (!resolved.isExternal) {
    return { key: resolved.key, scale: proceduralScale, isExternal: false };
  }
  const tex = scene.textures.get(resolved.key);
  const src = tex?.source?.[0];
  const maxDim = Math.max(1, src?.width ?? 128, src?.height ?? 128);
  return {
    key: resolved.key,
    scale: targetPx / maxDim,
    isExternal: true,
  };
}

/**
 * Applies the resolved (external or fallback procedural) icon texture & proper scale to a Phaser Image.
 */
export function applyIconToImage(
  scene: Phaser.Scene,
  image: Phaser.GameObjects.Image,
  proceduralOrSlotKey: string,
  targetPx: number,
  proceduralScale = 1.0
): boolean {
  const { key, scale, isExternal } = getIconRenderScale(scene, proceduralOrSlotKey, targetPx, proceduralScale);
  if (image.texture.key !== key) {
    image.setTexture(key);
  }
  image.setScale(scale);
  return isExternal;
}

// ==================== SPRITESHEETS ====================

export function getExternalSpriteKey(entityKey: string): string {
  return `ext_sprite_${entityKey}`;
}

export function hasExternalSprite(scene: Phaser.Scene, entityKey: string): boolean {
  return loadedSpriteOverrides.has(entityKey) && isTextureUsable(scene, getExternalSpriteKey(entityKey));
}

/**
 * Resolves the texture key, scale, and origin for a player, enemy, or boss sprite.
 * Automatically falls back to the procedural SpriteGenerator key when no external sheet is active.
 */
export function resolveFighterSprite(scene: Phaser.Scene, baseTextureKey: string): ResolvedFighterSprite {
  const entry = loadedSpriteOverrides.get(baseTextureKey);
  const extKey = getExternalSpriteKey(baseTextureKey);
  if (entry && isTextureUsable(scene, extKey)) {
    return {
      textureKey: extKey,
      isExternal: true,
      scale: entry.scale ?? 1.0,
      originX: entry.originX ?? 0.46,
      originY: entry.originY ?? 0.92,
    };
  }
  return {
    textureKey: baseTextureKey,
    isExternal: false,
    scale: 1.0,
    originX: 0.46,
    originY: 0.92,
  };
}

// ==================== BOOT SCENE QUEUE & FINALIZATION ====================

/**
 * Queues all manifest-enabled portraits, backgrounds, icons, and spritesheets into Phaser's Loader.
 * Disabled entries or entries with empty paths are skipped (no network requests).
 */
export function queueManifestPhaserLoads(scene: Phaser.Scene, manifest: AssetManifestData): void {
  // 1. Portraits (backward-compatible: defaults to assets/portraits/<id>.png unless explicitly enabled: false)
  for (const cls of CLASS_LIST) {
    const entry = manifest.portraits?.[cls.id];
    const key = `portrait_${cls.id}`;
    if (entry) {
      if (entry.enabled && entry.path?.trim()) {
        scene.load.image(key, resolvePublicAssetUrl(entry.path));
      }
    } else {
      scene.load.image(key, resolvePublicAssetUrl(`assets/portraits/${cls.id}.png`));
    }
  }

  // 2. Backgrounds
  if (manifest.backgrounds) {
    for (const [slotId, entry] of Object.entries(manifest.backgrounds)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const key = getExternalBackgroundKey(slotId as BackgroundSlotId);
      scene.load.image(key, resolvePublicAssetUrl(entry.path));
    }
  }

  // 3. Icons
  if (manifest.icons) {
    for (const [slotId, entry] of Object.entries(manifest.icons)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const key = getExternalIconKey(slotId as IconSlotId);
      scene.load.image(key, resolvePublicAssetUrl(entry.path));
    }
  }

  // 4. External Character / Enemy / Boss Spritesheets
  if (manifest.sprites) {
    for (const [entityKey, entry] of Object.entries(manifest.sprites)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const fw = Math.max(1, Math.round(entry.frameWidth || 112));
      const fh = Math.max(1, Math.round(entry.frameHeight || 112));
      scene.load.spritesheet(getExternalSpriteKey(entityKey), resolvePublicAssetUrl(entry.path), {
        frameWidth: fw,
        frameHeight: fh,
      });
    }
  }
}

/**
 * Applies smooth LINEAR filtering to high-res portraits, backgrounds, and icons,
 * and registers custom animations for any loaded external spritesheets.
 */
export function finalizeManifestTextures(scene: Phaser.Scene, manifest: AssetManifestData): void {
  loadedSpriteOverrides.clear();

  // 1. Portraits -> LINEAR
  for (const cls of CLASS_LIST) {
    const key = `portrait_${cls.id}`;
    if (isTextureUsable(scene, key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // 2. Backgrounds -> LINEAR
  if (manifest.backgrounds) {
    for (const slotId of Object.keys(manifest.backgrounds) as BackgroundSlotId[]) {
      const key = getExternalBackgroundKey(slotId);
      if (isTextureUsable(scene, key)) {
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }
  }

  // 3. Icons -> LINEAR
  if (manifest.icons) {
    for (const slotId of Object.keys(manifest.icons) as IconSlotId[]) {
      const key = getExternalIconKey(slotId);
      if (isTextureUsable(scene, key)) {
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }
  }

  // 4. External Spritesheets -> filter + animation registration
  if (manifest.sprites) {
    for (const [entityKey, entry] of Object.entries(manifest.sprites)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const extKey = getExternalSpriteKey(entityKey);
      if (!isTextureUsable(scene, extKey)) continue;

      const tex = scene.textures.get(extKey);
      // Total numeric frames (Phaser includes __BASE in frameTotal, so subtract 1)
      const usableFrameCount = Math.max(1, tex.frameTotal - 1);
      if (usableFrameCount < 1) continue;

      tex.setFilter(
        entry.filter === 'LINEAR' ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST
      );

      loadedSpriteOverrides.set(entityKey, entry);

      const mergedAnims: Record<string, SpriteAnimConfig> = {
        ...DEFAULT_FIGHTER_ANIMATIONS,
        ...(entry.animations ?? {}),
      };

      for (const [animSuffix, cfg] of Object.entries(mergedAnims)) {
        const animKey = `${extKey}_${animSuffix}`;
        if (scene.anims.exists(animKey)) continue;
        const clampedFrames = (cfg.frames?.length ? cfg.frames : [0]).map((f) =>
          Phaser.Math.Clamp(Math.floor(f), 0, usableFrameCount - 1)
        );
        scene.anims.create({
          key: animKey,
          frames: clampedFrames.map((frame) => ({ key: extKey, frame })),
          frameRate: cfg.frameRate ?? 8,
          repeat: cfg.repeat ?? 0,
        });
      }
    }
  }
}
