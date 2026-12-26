import Phaser from 'phaser';
import { STAGE1_CONFIG } from '../data/stage1';
import type { StageId } from '../types/game';
import { getExternalBackgroundKey, hasExternalBackground, resolvePublicAssetUrl } from '../assets/AssetManifest';
import { Ink, ink } from './boss/Ink';
import { spellImage } from './fx/SpellArt';

interface VaultArt {
  window: [number, number, number, number];
  glow: string;
  glass: string;
  trim: string;
  crest: string;
}

// Each guardian's heraldry is repeated in the rose window and its reflection
// in the inlaid stone. Crops use the original 1280 × 720 stage paintings.
const vaults: Record<StageId, VaultArt> = {
  stage1: {
    window: [741, 69, 525, 484],
    glow: '#ffb844',
    glass: '#99203a',
    trim: '#edc47e',
    crest:
      'M-8 -10 Q-22 -10 -22 -23 Q-31 -5 -15 0 L-13 9 L-6 21 H6 L13 9 L15 0 Q31 -5 22 -23 Q22 -10 8 -10 Z M-11 -3 L-3 1 L-5 5 Z M11 -3 L3 1 L5 5 Z M-5 12 H5 V16 H-5 Z',
  },
  stage2a: {
    window: [641, 0, 480, 555],
    glow: '#59f8ff',
    glass: '#29508a',
    trim: '#9bddd4',
    crest: 'M-28 0 Q0 -30 28 0 Q0 30 -28 0 Z M-8 0 A8 10 0 1 0 8 0 A8 10 0 1 0 -8 0 Z M-2 0 L0 -8 L2 0 L0 8 Z',
  },
  stage2b: {
    window: [711, 0, 558, 554],
    glow: '#ff6079',
    glass: '#851543',
    trim: '#f2a28d',
    crest:
      'M0 -5 L5 -15 L7 -7 Q18 -22 29 -13 Q15 -11 20 5 Q10 1 10 11 Q3 6 0 21 Q-3 6 -10 11 Q-10 1 -20 5 Q-15 -11 -29 -13 Q-18 -22 -7 -7 L-5 -15 Z',
  },
  stage3: {
    window: [750, 0, 530, 533],
    glow: '#ff8a31',
    glass: '#982709',
    trim: '#edad63',
    crest:
      'M0 22 Q-25 19 -12 -12 Q-11 -3 -7 -2 Q4 -12 0 -25 Q18 -15 11 -2 L18 -9 Q24 17 0 22 Z M0 19 Q10 14 1 -5 Q2 2 -4 6 Q-11 15 0 19Z',
  },
  stage4: {
    window: [500, 0, 518, 540],
    glow: '#90bfff',
    glass: '#5351a2',
    trim: '#b1cce4',
    crest: 'M7 -24 H-6 L-20 5 H-4 L-10 25 L20 -8 H4 Z',
  },
  stage4b: {
    window: [360, 0, 560, 528],
    glow: '#79ffe1',
    glass: '#54297e',
    trim: '#d9b3ec',
    crest: 'M-31 0 Q0 -34 31 0 Q0 34 -31 0Z M-12 0 A12 12 0 1 0 12 0 A12 12 0 1 0 -12 0Z M0 -10 L4 0 L0 10 L-4 0Z',
  },
  stage5: {
    window: [756, 20, 516, 558],
    glow: '#ff5654',
    glass: '#831633',
    trim: '#dc856e',
    crest:
      'M-22 0 A22 22 0 1 0 22 0 A22 22 0 1 0 -22 0 Z M-15 -1 A17 17 0 1 0 19 -1 A17 17 0 1 0 -15 -1 Z M-6 1 L3 -4 L12 1 L3 7 Z',
  },
};

const bronze = ['#392031', '#ab6b3b', '#ffcc7e', '#643832', '#291d2c'];
const tau = Math.PI * 2;

function medallion(d: Ink, art: VaultArt) {
  const { glow, trim, glass } = art;
  d.oval(0, 0, 89, 89, '#100c1b', d.metal(-88, 176, bronze), 5);
  d.oval(0, 0, 83, 83, d.metal(-80, 158, [glass, '#140e23', glass]), trim, 1.4);
  for (let i = 0; i < 16; i++) {
    d.at(0, 0, (tau * i) / 16, () => {
      d.path('M0 -35 Q-23 -58 0 -75 Q23 -58 0 -35Z', d.metal(-78, 45, [glow, glass, '#271936']), ink, 2.6);
      d.path('M0 -68 L5 -57 L0 -43 L-5 -57Z', i % 2 ? trim : glow, '#241933', 1.6);
      d.stroke('M-5 -57H5 M0 -46V-66', glass, 1);
      d.path('M0 -75L5 -79L0 -82L-5 -79Z', trim, null);
      if (i % 2 === 0) d.jewel(0, -86, 5, glow);
    });
  }
  d.oval(0, 0, 37, 37, ink, trim, 1.5);
  d.oval(0, 0, 32, 32, d.metal(-35, 70, [glass, '#100e20', glass]), trim, 1);
  const glyph = new Path2D(art.crest);
  d.c.fillStyle = d.metal(-26, 52, ['#fff0b9', trim, glow]);
  d.c.fill(glyph, 'evenodd');
  d.glow(0, 0, 105, glow, 0.13);
}

function lamp(d: Ink, art: VaultArt) {
  for (let y = -179; y < -33; y += 10) {
    d.oval(0, y, 2.6, 6, null, ink, 3.4);
    d.oval(0, y, 2.6, 6, null, '#83604a', 1);
  }
  d.pair(() => {
    d.path('M0 -34L14 -20H0Z', d.metal(-32, 13, bronze), ink, 1.5);
    d.stroke('M11 -20L14 11L0 22', ink, 4);
    d.stroke('M11 -20L14 11L0 22', '#a3754a', 1.4);
  });
  d.path('M-14 9H14L7 22L0 35L-7 22Z', d.grad(-12, 0, 24, 0, bronze));
  d.jewel(0, 17, 4, art.glow);
  d.glow(0, 0, 57, art.glow, 0.35);
  d.path('M0 -18 Q15 0 3 8 H-3 Q-11 3 -7 -7 L-5 -4Z', d.metal(-20, 26, [art.glow, '#fffde6']), null);
  d.oval(0, 9, 16, 2.4, '#ba8457', ink, 1);
  d.stroke('M-9 -20L-4 9 M9 -20L4 9', '#34202e', 2);
}

function sanctuary(d: Ink, art: VaultArt, wall: CanvasImageSource, crypt: CanvasImageSource) {
  const c = d.c;
  const { glow, trim } = art;
  c.fillStyle = ink;
  c.fillRect(0, 0, 960, 540);
  c.drawImage(crypt, 429, 0, 420, 552, 300, 0, 360, 319);
  d.at(480, 0, 0, () =>
    d.pair(() => {
      c.drawImage(wall, ...art.window, 155, 0, 325, 318);
      c.fillStyle = d.grad(152, 0, 328, 0, ['#060617d4', '#08061349', '#12081951', '#090617da']);
      c.fillRect(152, 0, 328, 318);
    })
  );
  c.fillStyle = d.grad(0, 0, 0, 318, ['#070413bd', '#1008213f', '#1008223b', '#070511ab']);
  c.fillRect(0, 0, 960, 318);

  for (const x of [172, 480, 788]) {
    d.at(x, 0, 0, () => {
      const arch = 'M-154 308 V196 Q-153 90 0 45 Q153 90 154 196 V308';
      d.stroke(arch, '#090614ce', 45);
      d.stroke(arch, d.grad(-160, 0, 320, 0, ['#4d4246', '#1f1929', '#4e4557', '#221d2d', '#554544']), 32);
      d.stroke(arch, '#120e1e', 23);
      d.stroke(arch, '#766054', 17);
      d.stroke(arch, '#27202d', 15);
      d.stroke(arch, trim + 'a5', 2);
      d.pair(() => {
        for (let i = 1; i < 8; i++) {
          const t = i / 8;
          d.at(306 * t - 152 * t * t, 45 + 90 * t + 61 * t * t, Math.atan2(90 + 122 * t, 306 - 304 * t), () => {
            d.stroke('M0 -17V17', ink, 2);
            d.stroke('M1 -17V17', '#675046', 0.8);
          });
        }
      });
    });
  }
  for (const x of [18, 326, 634, 942]) {
    d.at(x, 0, 0, () => {
      c.save();
      c.clip(new Path2D('M-29 127H29L18 151V274L30 306V318H-30V306L-18 274V151Z'));
      c.drawImage(crypt, 584, 199, 112, 352, -33, 127, 66, 191);
      c.restore();
      for (const y of [146, 277, 294]) {
        const w = y === 294 ? 26 : 20;
        d.poly([-w, y - 3, w, y - 3, w, y + 3, -w, y + 3], d.grad(-w, 0, 2 * w, 0, bronze), ink, 1.2);
      }
      d.jewel(0, 144, 6, glow);
    });
  }
  d.at(480, 192, 0, () => medallion(d, art));
  for (let i = 0; i < 4; i++) {
    const y = 277 + i * 10,
      x = 386 - i * 11;
    d.poly(
      [x, y, 960 - x, y, 972 - x, y + 10, x - 12, y + 10],
      d.grad(0, y, 0, 10, ['#605261', '#362838', '#100e1d', '#070610']),
      ink,
      1
    );
    c.fillStyle = trim + '66';
    c.fillRect(x, y + 1, 960 - 2 * x, 1);
  }
  for (const x of [270, 690]) d.at(x, 199, 0, () => lamp(d, art));
}

// A darkened, flattened copy of the glasswork is a permanent inlay. Reserve
// the bright floor effects and red warning outlines for actual attack tells.
function paving(d: Ink, id: StageId, art: VaultArt, source: CanvasImageSource) {
  const c = d.c;
  const iron = id === 'stage3' || id === 'stage4' || id === 'stage4b';
  c.drawImage(source, 38, iron ? 534 : 563, 1204, iron ? 130 : 146, 0, 318, 960, 177);
  c.fillStyle = d.grad(0, 318, 0, 177, ['#060415d9', '#11091f70', '#11091f70', '#0b0619ad']);
  c.fillRect(0, 318, 960, 177);
  d.at(
    480,
    402,
    0,
    () => {
      c.globalAlpha = 0.39;
      d.oval(0, 0, 113, 113, '#100d1a99', ink, 6);
      d.oval(0, 0, 113, 113, null, art.trim, 1.5);
      d.oval(0, 0, 107, 107, null, art.trim, 1.4);
      for (let i = 0; i < 32; i++) {
        d.at(0, 0, (tau * i) / 32, () => {
          d.path(i % 4 ? 'M-3 -99 L0 -104 L3 -99 L0 -94Z' : 'M-6 -99 L0 -124 L6 -99 L0 -89Z', art.trim, ink, 1.5);
        });
      }
      medallion(d, art);
    },
    1.45,
    0.54
  );
  d.at(480, 402, 0, () =>
    d.pair(() => {
      d.stroke('M172 0H480 M176 -4L195 -12 H480 M176 4L195 12 H480', '#100819a0', 4);
      d.stroke('M172 0H480 M176 -4L195 -12 H480 M176 4L195 12 H480', art.trim + '4a', 1.3);
      for (let x = 188; x < 480; x += 43) d.poly([x - 12, 0, x, -5, x + 12, 0, x, 5], art.trim + '72', ink, 1);
    })
  );
  for (const x of [270, 690]) {
    d.at(x, 328, 0, () => d.glow(0, 0, 84, art.glow, 0.19), 1, 0.54);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = art.glow + (i % 6 ? '14' : '31');
      c.fillRect(x - 13 + 20 * Math.sin(i * 2.6), 321 + i, 12 + 10 * Math.cos(i), 0.65);
    }
  }
  c.fillStyle = d.grad(0, 494, 0, 18, ['#544051', '#170c20', '#080615']);
  c.fillRect(0, 494, 960, 46);
  c.fillStyle = art.trim + '65';
  c.fillRect(0, 494, 960, 1);
}

// Wall/floor cut and light anchors measured on each painting. The exit must
// fit inside the empty left arch, including when the room is replayed in co-op.
interface VaultPainting {
  key: string;
  horizon: number;
  wallTop?: number;
  exitX: number;
  lights: [number, number][];
  lamps?: 'braziers' | 'amethyst';
}

const paintings: Partial<Record<StageId, VaultPainting>> = {
  stage1: {
    key: 'minotaur-vault', horizon: 0.63, exitX: 66,
    lights: [[188, 177], [522, 174], [848, 177]],
  },
  stage2b: {
    key: 'blood-moon-reliquary', horizon: 560 / 941, exitX: 74, lamps: 'braziers',
    lights: [[230, 154], [541, 161], [859, 154]],
  },
  stage4: {
    key: 'tempest-spire-armory', horizon: 562 / 941, wallTop: 62, exitX: 72,
    lights: [[190, 194], [426, 174], [810, 194]], lamps: 'braziers',
  },
  stage4b: {
    key: 'observatory-of-the-eye', horizon: 560 / 941, wallTop: 62, exitX: 74,
    lights: [[223, 149], [552, 170], [800, 149]], lamps: 'amethyst',
  },
};

export function vaultExitX(id: StageId): number {
  return paintings[id]?.exitX ?? 128;
}

export function preloadSecretVault(scene: Phaser.Scene, id: StageId): void {
  const key = paintings[id]?.key;
  if (key && !scene.textures.exists(key)) {
    scene.load.image(key, resolvePublicAssetUrl(`assets/backgrounds/${key}.webp`));
  }
}

export function mountSecretVault(scene: Phaser.Scene, id: StageId): Phaser.GameObjects.Sprite[] {
  const vault = paintings[id];
  if (vault && scene.textures.exists(vault.key)) {
    const { width, height } = scene.scale;
    const lane = STAGE1_CONFIG.walkMinY;
    // Keep the griffin reliefs and the astrolabe below the party HUD.
    const top = vault.wallTop ?? 0;
    const wall = scene.add.image(0, top, vault.key).setOrigin(0).setDepth(-40);
    const floor = scene.add.image(0, height, vault.key).setOrigin(0, 1).setDepth(-40);
    const horizon = Math.round(wall.height * vault.horizon);
    wall.setDisplaySize(width, (lane - top) * wall.height / horizon).setCrop(0, 0, wall.width, horizon);
    floor.setDisplaySize(width, (height - lane) * floor.height / (floor.height - horizon))
      .setCrop(0, horizon, floor.width, floor.height - horizon);
    if (top > 0) {
      const shade = scene.game.config.backgroundColor.color;
      scene.add.graphics().setDepth(-39)
        .fillGradientStyle(shade, shade, shade, shade, 1, 1, 0, 0)
        .fillRect(0, top, width, 46);
    }
    if (id === 'stage4') armoryStorm(scene);
    if (id === 'stage4b') observatoryGlint(scene);
    return vaultLights(scene, vaults[id], vault.lights, vault.lamps);
  }
  function painting(stage: StageId) {
    if (!hasExternalBackground(scene, stage)) return;
    const source = scene.textures.get(getExternalBackgroundKey(stage)).getSourceImage();
    if (!(source instanceof Phaser.GameObjects.RenderTexture) && source.width === 1280 && source.height === 720)
      return source;
  }
  const wall = painting(id);
  const crypt = painting('stage2a');
  if (!wall || !crypt) {
    scene.add.image(480, 270, 'bg_secret_room').setDepth(-40);
    return [
      [245, 210],
      [480, 196],
      [715, 210],
      [865, 215],
    ].map(([x, y]) => scene.add.sprite(x, y, 'fx_torch').play('torch_burn').setDepth(6));
  }

  const art = vaults[id];
  const key = 'secret-vault-' + id;
  const texture = scene.textures.createCanvas(key, 960, 540)!;
  const c = texture.getContext();
  c.lineJoin = c.lineCap = 'round';
  c.imageSmoothingQuality = 'high';
  const d = new Ink(c);
  sanctuary(d, art, wall, crypt);
  paving(d, id, art, wall);
  texture.refresh();
  scene.add
    .image(480, 270, key)
    .setDepth(-40)
    .once('destroy', () => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
    });

  return vaultLights(scene, art, [[270, 199], [480, 192], [690, 199]]);
}

function armoryStorm(scene: Phaser.Scene) {
  // Rain crosses the open arch and fades behind the balustrade.
  scene.add.particles(0, 0, 'fx_rain', {
    x: { min: 406, max: 665 }, y: { min: 110, max: 136 },
    speedX: -158, speedY: 336, rotate: 25, lifespan: 420, frequency: 14,
    alpha: { start: 0.5, end: 0 }, blendMode: Phaser.BlendModes.ADD,
  }).setDepth(-37);

  const sky = scene.add.image(434, 171, 'fx_soft_glow').setDisplaySize(285, 176);
  const reflection = scene.add.image(422, 343, 'fx_soft_glow').setDisplaySize(163, 58);
  for (const light of [sky, reflection]) {
    light.setDepth(-38).setTint(0x91bfff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  }
  scene.tweens.add({
    targets: [sky, reflection], alpha: 0.32, duration: 120, ease: 'Sine.easeOut',
    yoyo: true, delay: 950, repeat: -1, repeatDelay: 5600,
  });
}

function observatoryGlint(scene: Phaser.Scene) {
  // Follow the front half of the tilted brass ring, below the pupil.
  const star = spellImage(scene, 'star', 0, 0, 24, 24)
    .setTint(0xffdf98).setAlpha(0).setDepth(-37).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.addCounter({
    from: 0, to: Math.PI, duration: 4100, repeat: -1, repeatDelay: 900,
    onUpdate: tween => {
      const angle = tween.getValue() ?? 0;
      const x = Math.cos(angle), y = Math.sin(angle);
      star.setPosition(546 - 114 * x, 173 + 33 * x + 28 * y)
        .setRotation(angle).setAlpha(0.85 * y);
    },
  });
}

function vaultLights(scene: Phaser.Scene, art: VaultArt, positions: [number, number][], lamps?: VaultPainting['lamps']) {
  const color = parseInt(art.glow.slice(1), 16);
  return positions.map(([x, y], i) => {
    const glass = i === 1;
    const fire = lamps === 'braziers' && !glass;
    if (fire) {
      scene.add.particles(x, y, 'fx_ember', {
        x: { min: -12, max: 12 }, speedX: { min: -15, max: 15 }, speedY: { min: -58, max: -22 },
        lifespan: 980, frequency: 135, scale: { start: 0.68, end: 0.12 }, alpha: { start: 0.95, end: 0 },
        blendMode: Phaser.BlendModes.ADD,
      }).setDepth(-37);
    }
    const size = glass ? (lamps ? 166 : 250) : 116;
    const sideColor = lamps === 'amethyst' ? 0xbf6cff : fire ? 0xff8e36 : color;
    const halo = scene.add
      .image(x, y, 'fx_soft_glow')
      .setDisplaySize(size, size)
      .setAlpha(0.11)
      .setTint(glass ? color : sideColor)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-38);
    scene.tweens.add({
      targets: halo,
      alpha: glass ? 0.31 : 0.51,
      duration: glass ? 2250 : 327 + i * 74,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    // PostFX uses these coordinates on both solo and guest cameras.
    return scene.add.sprite(x, y, 'fx_soft_glow').setVisible(false);
  });
}
