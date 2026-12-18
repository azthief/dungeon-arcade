import Phaser from 'phaser';
import { resolvePublicAssetUrl } from '../../assets/AssetManifest';
import { frames, type SpellFrame } from './SpellFrames';

export type SpellArt = SpellFrame | 'light' | 'star' | 'wave';
const textureKey = (name: string) => 'magic_' + name;
const sheets = [...new Set(Object.values(frames).map((rect) => rect[0]))];

// SpellFrames is measured in the original artwork. Production uses smaller
// sheets, while spellImage controls the final on-screen size independently.
const sheetSizes = {
  sigils: [1254, 1254],
  crests: [1536, 1024],
  pillars: [1536, 1024],
  sweeps: [1024, 1536],
} as const;

export function loadSpellArt(scene: Phaser.Scene): void {
  for (const page of sheets) {
    if (!scene.textures.exists(textureKey(page))) {
      scene.load.image(textureKey(page), resolvePublicAssetUrl('assets/spells/' + page + '.webp'));
    }
  }
}

export function registerSpellArt(scene: Phaser.Scene): void {
  const textures = scene.textures;
  for (const [name, [page, x, y, w, h]] of Object.entries(frames)) {
    if (!textures.exists(textureKey(page))) continue;
    const sheet = textures.get(textureKey(page));
    if (!sheet.has(name)) {
      const [width, height] = sheetSizes[page];
      const sx = sheet.source[0].width / width;
      const sy = sheet.source[0].height / height;
      // Round the shared edges, so adjacent frames cannot overlap.
      const left = Math.round(x * sx);
      const top = Math.round(y * sy);
      sheet.add(name, 0, left, top, Math.round((x + w) * sx) - left, Math.round((y + h) * sy) - top);
    }
    sheet.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  // These neutral masks take the spell colour at render time. Reuse them for
  // every caster and every frame, including co-op and secret rooms.
  for (const key of ['light', 'star', 'wave'] as const) {
    if (textures.exists(textureKey(key))) continue;
    const r = key === 'wave' ? 192 : 64;
    const texture = textures.createCanvas(textureKey(key), r * 2, r * 2)!;
    const c = texture.getContext();
    c.translate(r, r);
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, r);
    if (key === 'wave') {
      for (const [stop, opacity] of [
        [0, 0],
        [0.64, 0.01],
        [0.78, 0.1],
        [0.88, 0.4],
        [0.902, 0.94],
        [0.925, 0.19],
        [1, 0],
      ]) {
        gradient.addColorStop(stop, 'rgba(255,255,255,' + opacity + ')');
      }
      c.fillStyle = gradient;
      c.fillRect(-r, -r, r * 2, r * 2);
      // Uneven, tapered high-speed arcs on the shock front.
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4,
          radius = r * (0.74 + (0.19 * (i % 4)) / 3),
          span = 0.18 + (0.5 * (i % 5)) / 4;
        c.beginPath();
        c.arc(0, 0, radius, a, a + span);
        c.quadraticCurveTo(
          Math.cos(a + span * 0.55) * radius * 1.09,
          Math.sin(a + span * 0.55) * radius * 1.09,
          Math.cos(a) * radius,
          Math.sin(a) * radius
        );
        c.fillStyle = 'rgba(255,255,255,.68)';
        c.fill();
      }
    } else {
      gradient.addColorStop(0, 'white');
      gradient.addColorStop(0.18, 'rgba(255,255,255,.65)');
      gradient.addColorStop(0.52, 'rgba(255,255,255,.16)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gradient;
      c.fillRect(-r, -r, r * 2, r * 2);
      if (key === 'star') {
        c.fillStyle = 'white';
        c.beginPath();
        c.moveTo(0, -r);
        for (let i = 0; i < 4; i++) {
          c.quadraticCurveTo(4, -4, r, 0);
          c.rotate(Math.PI / 2);
        }
        c.fill();
      }
    }
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    texture.refresh();
  }
}

export function spellImage(
  scene: Phaser.Scene,
  key: SpellArt,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const frame = key in frames ? frames[key as SpellFrame] : undefined;
  const page = textureKey(frame ? frame[0] : key);
  const exists = scene.textures.exists(page);
  // If a download failed, retain a visible flash at the impact point.
  return scene.add
    .image(x, y, exists ? page : textureKey('star'), exists && frame ? key : undefined)
    .setName('spell:' + key)
    .setDisplaySize(width, height);
}
