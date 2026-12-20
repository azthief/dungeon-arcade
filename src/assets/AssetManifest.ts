import Phaser from 'phaser';
import { CLASS_LIST } from '../data/classes';
import type { ClassId, StageId, WeaponId } from '../types/game';
import { WEAPON_MAP, weaponFrame } from '../data/weapons';
import type { BgmTrack } from '../audio/SoundEngine';

export type BackgroundSlotId = StageId | 'ending_dawn' | 'stillcut_ashvael_demon';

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
  thumbnail?: string;
  parallaxFactor?: number;
  overlayAlpha?: number;
  floorOverlayAlpha?: number;
  cropTopRatio?: number;
  cropBottomRatio?: number;
  horizonY?: number;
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
  mode?: 'spritesheet' | 'single';
  frameWidth?: number;
  frameHeight?: number;
  targetHeight?: number;
  /** Standing height in game pixels before the optional scale multiplier, excluding atlas padding. */
  visualHeight?: number;
  defaultFacing?: 1 | -1;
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
  streamPath?: string;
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
    endings?: Partial<Record<ClassId, VideoAssetEntry>>;
  };
}

export interface ResolvedFighterSprite {
  textureKey: string;
  isExternal: boolean;
  isSingleFrame: boolean;
  scale: number;
  originX: number;
  originY: number;
  defaultFacing: 1 | -1;
  displayHeight: number;
}

export interface ResolvedPropSprite {
  textureKey: string;
  frame?: number;
  isExternal: boolean;
  scale: number;
  originX: number;
  originY: number;
  displayHeight: number;
}

export type SecretDoorVisualState = 'active' | 'open' | 'sealed';

export interface ResolvedSecretDoorSprite extends ResolvedPropSprite {
  frameIndex: number;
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
  run: { frames: [2, 3, 4, 5], frameRate: 12, repeat: -1 },
  attack: { frames: [6, 7], frameRate: 14, repeat: 0 },
  attack1: { frames: [6, 7], frameRate: 14, repeat: 0 },
  attack2: { frames: [8, 9], frameRate: 14, repeat: 0 },
  attack3: { frames: [10, 11], frameRate: 12, repeat: 0 },
  jump: { frames: [12], frameRate: 1, repeat: 0 },
  guard: { frames: [13], frameRate: 1, repeat: 0 },
  hurt: { frames: [14], frameRate: 1, repeat: 0 },
  down: { frames: [14], frameRate: 1, repeat: 0 },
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
  const release = (import.meta as { env?: { VITE_ASSET_VERSION?: string } }).env?.VITE_ASSET_VERSION;
  const url = `${base}${cleanRel}`;
  return release && cleanRel.startsWith('assets/') ? `${url}${url.includes('?') ? '&' : '?'}v=${release}` : url;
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

interface ResolvedIcon {
  key: string;
  frame?: number;
  isExternal: boolean;
}

export function resolveIconTexture(
  scene: Phaser.Scene,
  proceduralOrSlotKey: string
): ResolvedIcon {
  const slotId = PROCEDURAL_ICON_TO_SLOT[proceduralOrSlotKey];
  if (slotId) {
    if (slotId in WEAPON_MAP && isTextureUsable(scene, 'armory')) {
      const hero: ClassId | undefined = scene.data.get('armoryHero');
      if (hero) return { key: 'armory', frame: weaponFrame(slotId as WeaponId, hero), isExternal: true };
    }
    const extKey = getExternalIconKey(slotId);
    if (isTextureUsable(scene, extKey)) {
      return { key: extKey, isExternal: true };
    }
  }
  // Allow shop/HUD icon lookups for pickup_gold / pickup_meat to reuse loaded external pickup PNGs
  if (loadedSpriteOverrides.has(proceduralOrSlotKey)) {
    const extSpriteKey = getExternalSpriteKey(proceduralOrSlotKey);
    if (isTextureUsable(scene, extSpriteKey)) {
      return { key: extSpriteKey, isExternal: true };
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
): ResolvedIcon & { scale: number } {
  const resolved = resolveIconTexture(scene, proceduralOrSlotKey);
  if (!resolved.isExternal) {
    return { key: resolved.key, scale: proceduralScale, isExternal: false };
  }
  const tex = scene.textures.get(resolved.key);
  const src = tex.get(resolved.frame);
  const maxDim = Math.max(1, src?.width ?? 128, src?.height ?? 128);
  return {
    ...resolved,
    scale: targetPx / maxDim,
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
  const { key, frame, scale, isExternal } = getIconRenderScale(scene, proceduralOrSlotKey, targetPx, proceduralScale);
  if (image.texture.key !== key || (frame !== undefined && Number(image.frame.name) !== frame)) {
    image.setTexture(key, frame);
  }
  image.setScale(scale);
  return isExternal;
}

// ==================== SPRITES & SPRITESHEETS ====================

export function isSingleFrameSpriteEntry(entry: SpriteAssetEntry): boolean {
  return entry.mode === 'single' || !entry.frameWidth || !entry.frameHeight;
}

export function getExternalSpriteKey(entityKey: string): string {
  return `ext_sprite_${entityKey}`;
}

export function hasExternalSprite(scene: Phaser.Scene, entityKey: string): boolean {
  return loadedSpriteOverrides.has(entityKey) && isTextureUsable(scene, getExternalSpriteKey(entityKey));
}

export function getExternalSpriteEntry(entityKey: string): SpriteAssetEntry | undefined {
  return loadedSpriteOverrides.get(entityKey);
}

export function getExternalSpritePublicUrl(entityKey: string): string | null {
  const entry = loadedSpriteOverrides.get(entityKey) ?? getAssetManifest().sprites?.[entityKey];
  if (!entry?.enabled || !entry.path?.trim()) return null;
  return resolvePublicAssetUrl(entry.path);
}

export interface SpritePreviewInfo {
  url: string;
  isSpritesheet: boolean;
  frameWidth: number;
  frameHeight: number;
}

export function getExternalSpritePreviewInfo(entityKey: string): SpritePreviewInfo | null {
  const entry = loadedSpriteOverrides.get(entityKey) ?? getAssetManifest().sprites?.[entityKey];
  if (!entry?.enabled || !entry.path?.trim()) return null;
  const single = isSingleFrameSpriteEntry(entry);
  return {
    url: resolvePublicAssetUrl(entry.path),
    isSpritesheet: !single,
    frameWidth: entry.frameWidth ?? 128,
    frameHeight: entry.frameHeight ?? 128,
  };
}

/**
 * Resolves the texture key, scale, origin, defaultFacing, and single-frame flag for a
 * player, enemy, or boss sprite. Supports both multi-frame spritesheets and single high-res
 * transparent PNGs with automatic targetHeight scaling and bottom-foot origin(0.5, 1.0).
 */
export function resolveFighterSprite(scene: Phaser.Scene, baseTextureKey: string): ResolvedFighterSprite {
  const entry = loadedSpriteOverrides.get(baseTextureKey);
  const extKey = getExternalSpriteKey(baseTextureKey);
  if (entry && isTextureUsable(scene, extKey)) {
    const single = isSingleFrameSpriteEntry(entry);
    const tex = scene.textures.get(extKey);
    const srcH = single
      ? Math.max(1, tex?.source?.[0]?.height ?? 128)
      : Math.max(1, entry.frameHeight ?? tex?.source?.[0]?.height ?? 112);
    const scaleMult = entry.scale ?? 1.0;
    const scale =
      entry.targetHeight && entry.targetHeight > 0 ? (entry.targetHeight / srcH) * scaleMult : scaleMult;
    const displayHeight = Math.round(
      entry.visualHeight && entry.visualHeight > 0 ? entry.visualHeight * scaleMult : srcH * scale,
    );
    const defaultFacing: 1 | -1 =
      entry.defaultFacing ?? (single && baseTextureKey.startsWith('enemy_') ? -1 : 1);

    return {
      textureKey: extKey,
      isExternal: true,
      isSingleFrame: single,
      scale,
      originX: entry.originX ?? (single ? 0.5 : 0.46),
      originY: entry.originY ?? (single ? 1.0 : 0.92),
      defaultFacing,
      displayHeight,
    };
  }
  if (baseTextureKey === 'enemy_giant_skeleton') {
    // Preserve the giant's silhouette if the dedicated atlas fails to load.
    const skeleton = resolveFighterSprite(scene, 'enemy_skeleton');
    return { ...skeleton, scale: skeleton.scale * 138 / skeleton.displayHeight, displayHeight: 138 };
  }
  const isBoss =
    baseTextureKey === 'enemy_malakor' ||
    baseTextureKey === 'enemy_lich' ||
    baseTextureKey === 'enemy_ossian' ||
    baseTextureKey === 'enemy_carmilla' ||
    baseTextureKey === 'enemy_ignis' ||
    baseTextureKey === 'enemy_vesper' ||
    baseTextureKey === 'enemy_ashvael';
  return {
    textureKey: baseTextureKey,
    isExternal: false,
    isSingleFrame: false,
    scale: 1.0,
    originX: 0.46,
    originY: 0.92,
    defaultFacing: 1,
    displayHeight: isBoss ? 148 : 78,
  };
}

/**
 * Resolves an external PNG override for field props (treasure chests) or pickups
 * with automatic targetHeight scaling and bottom-center ground alignment.
 */
export function resolvePropSprite(
  scene: Phaser.Scene,
  externalSlotKey: string,
  fallbackTextureKey: string,
  overrideTargetHeight?: number,
  fallbackOriginY = 0.92
): ResolvedPropSprite {
  const entry = loadedSpriteOverrides.get(externalSlotKey);
  const extKey = getExternalSpriteKey(externalSlotKey);
  if (entry && isTextureUsable(scene, extKey)) {
    const tex = scene.textures.get(extKey);
    const srcH = Math.max(1, tex?.source?.[0]?.height ?? 128);
    const targetH = overrideTargetHeight ?? entry.targetHeight ?? 46;
    const scale = (targetH / srcH) * (entry.scale ?? 1.0);
    return {
      textureKey: extKey,
      isExternal: true,
      scale,
      originX: entry.originX ?? 0.5,
      originY: entry.originY ?? 1.0,
      displayHeight: Math.round(srcH * scale),
    };
  }
  return {
    textureKey: fallbackTextureKey,
    isExternal: false,
    scale: 1.0,
    originX: 0.5,
    originY: fallbackOriginY,
    displayHeight: overrideTargetHeight ?? 46,
  };
}

/**
 * Resolves the secret door visual (external `secret_door` / `secret_door_open` PNG overrides
 * when enabled in manifest.json, otherwise falling back to the high-detail procedural
 * `prop_secret_door` 3-frame gothic arch door).
 * - 'active': enterable closed gothic door with glowing runes & portal seam light (frame 0)
 * - 'open':   approached / unlocked portal door with bright light spill (frame 2, or external secret_door_open)
 * - 'sealed': cleared / locked dim stone door (frame 1, or external secret_door)
 */
export function resolveSecretDoorSprite(
  scene: Phaser.Scene,
  state: SecretDoorVisualState,
  targetHeight = 138
): ResolvedSecretDoorSprite {
  const tryOrder = state === 'open' ? ['secret_door_open', 'secret_door'] : ['secret_door'];
  for (const slotKey of tryOrder) {
    const entry = loadedSpriteOverrides.get(slotKey);
    const extKey = getExternalSpriteKey(slotKey);
    if (entry && isTextureUsable(scene, extKey)) {
      const tex = scene.textures.get(extKey);
      const srcH = Math.max(1, tex?.source?.[0]?.height ?? 256);
      const desiredH = entry.targetHeight && entry.targetHeight > 0 ? entry.targetHeight : targetHeight;
      const scale = (desiredH / srcH) * (entry.scale ?? 1.0);
      return {
        textureKey: extKey,
        isExternal: true,
        scale,
        originX: entry.originX ?? 0.5,
        originY: entry.originY ?? 1.0,
        displayHeight: Math.round(srcH * scale),
        frameIndex: 0,
      };
    }
  }

  const fallbackFrame = state === 'sealed' ? 1 : state === 'open' ? 2 : 0;
  return {
    textureKey: 'prop_secret_door',
    isExternal: false,
    scale: 1.0,
    originX: 0.5,
    originY: 1.0,
    displayHeight: targetHeight,
    frameIndex: fallbackFrame,
  };
}

/**
 * Resolves a field pickup sprite, checking dedicated external pickup PNGs first,
 * then reusing external tool/weapon icon PNGs when available, and falling back to
 * built-in procedural textures cleanly.
 */
export function resolvePickupVisual(
  scene: Phaser.Scene,
  pickupType: string,
  fallbackTextureKey: string,
  fallbackScale = 1.0
): ResolvedPropSprite {
  const spriteSlotByType: Record<string, { slot: string; targetH: number }> = {
    gold: { slot: 'pickup_gold', targetH: 34 },
    meat: { slot: 'pickup_meat', targetH: 38 },
  };
  const direct = spriteSlotByType[pickupType];
  if (direct) {
    const resolved = resolvePropSprite(scene, direct.slot, fallbackTextureKey, undefined, 0.88);
    if (resolved.isExternal) return resolved;
  }

  // Tool & weapon drops can reuse high-res external icon PNGs cleanly
  const iconFallbackMap: Record<string, { slot: IconSlotId; targetH: number }> = {
    scroll: { slot: 'magic_scroll', targetH: 34 },
    dagger_pack: { slot: 'dagger', targetH: 34 },
    holy_water_pack: { slot: 'holy_water', targetH: 34 },
  };
  const mappedIcon = iconFallbackMap[pickupType];
  if (mappedIcon && hasExternalIcon(scene, mappedIcon.slot)) {
    const extKey = getExternalIconKey(mappedIcon.slot);
    const tex = scene.textures.get(extKey);
    const srcH = Math.max(1, tex?.source?.[0]?.height ?? 128);
    const scale = mappedIcon.targetH / srcH;
    return {
      textureKey: extKey,
      isExternal: true,
      scale,
      originX: 0.5,
      originY: 0.96,
      displayHeight: mappedIcon.targetH,
    };
  }

  // Weapon drops (fallbackTextureKey is e.g. 'icon_weapon_storm')
  const weaponResolved = resolveIconTexture(scene, fallbackTextureKey);
  if (weaponResolved.isExternal) {
    const tex = scene.textures.get(weaponResolved.key);
    const srcH = Math.max(1, tex.get(weaponResolved.frame).height);
    const targetH = 40;
    return {
      textureKey: weaponResolved.key,
      frame: weaponResolved.frame,
      isExternal: true,
      scale: targetH / srcH,
      originX: 0.5,
      originY: 0.96,
      displayHeight: targetH,
    };
  }

  return {
    textureKey: fallbackTextureKey,
    isExternal: false,
    scale: fallbackScale,
    originX: 0.5,
    originY: 0.88,
    displayHeight: 34,
  };
}

// ==================== BOOT SCENE QUEUE & FINALIZATION ====================

/**
 * Queues missing portraits, sprites and backgrounds for the current party and stage.
 * Disabled entries or entries with empty paths are skipped (no network requests).
 */
export function queueManifestPhaserLoads(
  scene: Phaser.Scene, manifest: AssetManifestData, heroes: ReadonlySet<ClassId>, stageId: StageId,
  enemies: ReadonlySet<string>, laterEncounters = false
): void {
  // 1. Portraits (backward-compatible: defaults to assets/portraits/<id>.png unless explicitly enabled: false)
  for (const cls of CLASS_LIST) {
    const entry = manifest.portraits?.[cls.id];
    const key = `portrait_${cls.id}`;
    if (!heroes.has(cls.id) || scene.textures.exists(key)) continue;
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
      const finale = stageId === 'stage5' && (slotId === 'ending_dawn' || slotId === 'stillcut_ashvael_demon');
      if (scene.textures.exists(key) || (laterEncounters ? !finale : slotId !== stageId)) continue;
      scene.load.image(key, resolvePublicAssetUrl(entry.path));
    }
  }

  // 3. Icons
  if (manifest.icons && !laterEncounters) {
    for (const [slotId, entry] of Object.entries(manifest.icons)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const key = getExternalIconKey(slotId as IconSlotId);
      if (scene.textures.exists(key)) continue;
      scene.load.image(key, resolvePublicAssetUrl(entry.path));
    }
  }

  // 4. External Character / Enemy / Boss / Pickup Sprites (supports single-frame PNGs & spritesheets)
  if (manifest.sprites) {
    for (const [entityKey, entry] of Object.entries(manifest.sprites)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const extKey = getExternalSpriteKey(entityKey);
      if (scene.textures.exists(extKey) || (laterEncounters && !entityKey.startsWith('enemy_'))) continue;
      if (entityKey.startsWith('hero_') && !heroes.has(entityKey.slice(5) as ClassId)) continue;
      if (entityKey.startsWith('enemy_') && !enemies.has(entityKey.slice(6))) continue;
      const url = resolvePublicAssetUrl(entry.path);
      if (isSingleFrameSpriteEntry(entry)) {
        scene.load.image(extKey, url);
      } else {
        const fw = Math.max(1, Math.round(entry.frameWidth || 112));
        const fh = Math.max(1, Math.round(entry.frameHeight || 112));
        scene.load.spritesheet(extKey, url, {
          frameWidth: fw,
          frameHeight: fh,
        });
      }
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

  // 4. External Sprites -> filter + optional spritesheet animation registration
  if (manifest.sprites) {
    for (const [entityKey, entry] of Object.entries(manifest.sprites)) {
      if (!entry?.enabled || !entry.path?.trim()) continue;
      const extKey = getExternalSpriteKey(entityKey);
      if (!isTextureUsable(scene, extKey)) continue;

      const tex = scene.textures.get(extKey);
      const single = isSingleFrameSpriteEntry(entry);

      const useLinear = entry.filter === 'LINEAR' || (entry.filter === undefined && single);
      tex.setFilter(useLinear ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);

      loadedSpriteOverrides.set(entityKey, entry);

      if (single) {
        // Single-frame high-res PNG sprites use dynamic procedural motion in Fighter/GuestWorldRenderer
        continue;
      }

      // Total numeric frames (Phaser includes __BASE in frameTotal, so subtract 1)
      const usableFrameCount = Math.max(1, tex.frameTotal - 1);
      if (usableFrameCount < 1) continue;

      const mergedAnims: Record<string, SpriteAnimConfig> = {
        ...DEFAULT_FIGHTER_ANIMATIONS,
        ...(entry.animations ?? {}),
      };

      // Ensure aliases like 'attack' -> 'attack1' and 'run' -> 'walk' point to actual custom frames if omitted
      if (entry.animations) {
        if (!entry.animations.attack && entry.animations.attack1) {
          mergedAnims.attack = entry.animations.attack1;
        }
        if (!entry.animations.attack1 && entry.animations.attack) {
          mergedAnims.attack1 = entry.animations.attack;
        }
        if (!entry.animations.attack2 && entry.animations.attack) {
          mergedAnims.attack2 = entry.animations.attack;
        }
        if (!entry.animations.attack3 && entry.animations.attack) {
          mergedAnims.attack3 = entry.animations.attack;
        }
        if (!entry.animations.run && entry.animations.walk) {
          mergedAnims.run = { ...entry.animations.walk, frameRate: Math.round((entry.animations.walk.frameRate ?? 9) * 1.35) };
        }
        if (!entry.animations.down && entry.animations.hurt) {
          mergedAnims.down = entry.animations.hurt;
        }
      }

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
