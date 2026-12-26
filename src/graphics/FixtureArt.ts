import Phaser from 'phaser';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import type { StageGimmickType, HazardType } from '../types/game';

// Rectangles in the 1254px paintings. Leave transparent bleed for linear
// sampling. The WebP sheets are prefiltered near their in-game sizes.
const frames = {
  keeper: ['secrets', 120, 0, 504, 621],
  wall: ['secrets', 641, 0, 1234, 615],
  spirit: ['secrets', 60, 623, 560, 1254],
  seal: ['secrets', 704, 623, 1176, 1246],
  arch: ['cathedral', 3, 0, 625, 590],
  bell: ['cathedral', 665, 0, 1218, 618],
  brazier: ['cathedral', 682, 656, 1203, 1225],
  altar: ['mechanisms', 15, 6, 405, 409],
  ruby: ['mechanisms', 520, 5, 734, 411],
  rod: ['mechanisms', 898, 4, 1168, 413],
  pipe: ['mechanisms', 7, 441, 409, 810],
  wheel: ['mechanisms', 437, 424, 816, 803],
  winch: ['mechanisms', 853, 418, 1218, 814],
  chandelier: ['mechanisms', 18, 817, 399, 1246],
  crucible: ['mechanisms', 418, 858, 833, 1209],
  flame: ['mechanisms', 867, 814, 1208, 1247],
  spikes: ['dungeon', 31, 25, 401, 389],
  grate: ['dungeon', 418, 0, 835, 413],
  lava: ['dungeon', 839, 1, 1246, 410],
  curse: ['dungeon', 18, 415, 412, 810],
  lightning: ['dungeon', 421, 417, 826, 809],
  rift: ['dungeon', 833, 416, 1239, 810],
  urn: ['dungeon', 15, 819, 413, 1235],
  shards: ['dungeon', 419, 1016, 818, 1228],
  orb: ['dungeon', 852, 849, 1214, 1211],
} as const;
type Art = keyof typeof frames;
const sheet = (id: string) => 'fixtures-' + id;

export function loadFixtureArt(scene: Phaser.Scene, secrets = false) {
  for (const id of new Set(Object.values(frames).map((frame) => frame[0]))) {
    if (id === 'secrets' && !secrets) continue;
    if (!scene.textures.exists(sheet(id)))
      scene.load.image(sheet(id), resolvePublicAssetUrl('assets/fixtures/' + id + '.webp'));
  }
}

export function registerFixtureArt(scene: Phaser.Scene) {
  for (const [name, [id, x, y, right, bottom]] of Object.entries(frames)) {
    if (!scene.textures.exists(sheet(id))) continue;
    const page = scene.textures.get(sheet(id));
    const px = (source: number) => Math.round((source * page.source[0].width) / 1254);
    if (!page.has(name)) page.add(name, 0, px(x), px(y), px(right) - px(x), px(bottom) - px(y));
    page.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

export function fixtureSprite(scene: Phaser.Scene, name: Art, x: number, y: number, w: number, h: number) {
  const key = sheet(frames[name][0]);
  if (!scene.textures.exists(key)) return;
  return scene.add.image(x, y, key, name).setDisplaySize(w, h);
}

export function setUrn(sprite: Phaser.GameObjects.Sprite, broken: boolean) {
  const name = broken ? 'shards' : 'urn';
  const key = sheet(frames[name][0]);
  if (!sprite.scene.textures.exists(key)) return false;
  sprite
    .setTexture(key, name)
    .setOrigin(0.5, 0.94)
    .setDisplaySize(broken ? 52 : 46, broken ? 22 : 51);
  return true;
}

export const plates: Partial<Record<HazardType, Art>> = {
  spike_trap: 'spikes',
  curse_circle: 'curse',
  flame_vent: 'grate',
  lava_geyser: 'lava',
  abyss_rift: 'rift',
  lightning_strike: 'lightning',
};

// Moving parts have independent pivots and can be struck while in motion.
type Fixture = {
  base: [Art, number, number];
  part: [Art, number, number];
  pivot: number;
  origin?: number;
};
const fittings: Record<StageGimmickType, Fixture> = {
  cathedral_bell: { base: ['arch', 114, 111], part: ['bell', 49, 56], pivot: 66, origin: 0.096 },
  soul_brazier: { base: ['brazier', 70, 72], part: ['flame', 57, 67], pivot: 59, origin: 0.95 },
  steam_valve: { base: ['pipe', 90, 81], part: ['wheel', 51, 51], pivot: 49 },
  chandelier_drop: { base: ['winch', 71, 80], part: ['wheel', 37, 37], pivot: 51 },
  lightning_rod: { base: ['rod', 70, 104], part: ['orb', 28, 28], pivot: 93 },
  blood_altar: { base: ['altar', 91, 96], part: ['ruby', 26, 48], pivot: 69 },
};

export function paintedFixture(scene: Phaser.Scene, type: StageGimmickType, x: number, y: number) {
  const {
    base: [frame, w, h],
    part: [piece, pw, ph],
    pivot,
    origin,
  } = fittings[type];
  if (!scene.textures.exists(sheet(frames[frame][0])) || !scene.textures.exists(sheet(frames[piece][0]))) return;
  const base = fixtureSprite(scene, frame, x, y + 3, w, h)!
    .setOrigin(0.5, 1)
    .setDepth(y - 1);
  const part = fixtureSprite(scene, piece, x, y - pivot, pw, ph)!
    .setOrigin(0.5, origin ?? 0.5)
    .setDepth(y + 2);
  return { base, part };
}
