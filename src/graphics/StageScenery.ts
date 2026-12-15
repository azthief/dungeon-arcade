import Phaser from 'phaser';
import type { StageDefinition } from '../data/stages';
import type { StageId } from '../types/game';
import { FLOOR_HEIGHT, FLOOR_WIDTH, paintStageFloor } from './StageFloor';

type Brush = CanvasRenderingContext2D;
type Lamp = [x: number, y: number, color: number, radius: number];

const amber = 0xffad54;
const spirit = 0x51eaff;
const ember = 0xff691e;
const storm = 0xaba7ff;

// Anchors are in the same source coordinates as the shipped stage paintings.
const lamps: Record<StageId, Lamp[]> = {
  stage1: [
    [170, 323, amber, 78],
    [529, 374, amber, 50],
    [749, 374, amber, 56],
    [963, 374, amber, 50],
    [1110, 323, amber, 78],
  ],
  stage2a: [
    [229, 376, spirit, 90],
    [559, 376, spirit, 78],
    [741, 435, amber, 56],
    [1052, 376, spirit, 90],
    [1052, 254, spirit, 66],
  ],
  stage2b: [
    [77, 293, amber, 55],
    [117, 403, ember, 110],
    [920, 415, amber, 50],
    [1164, 406, ember, 110],
    [1223, 293, amber, 55],
  ],
  stage3: [
    [226, 446, ember, 110],
    [385, 423, ember, 80],
    [613, 339, ember, 66],
    [938, 331, ember, 96],
    [1044, 414, ember, 114],
  ],
  stage4: [
    [426, 111, storm, 162],
    [803, 91, storm, 192],
    [508, 265, storm, 144],
    [745, 253, storm, 100],
  ],
  stage5: [
    [77, 432, ember, 76],
    [1198, 430, ember, 76],
  ],
};

function reflection(c: Brush) {
  // White broken highlights are tinted at the light source. The glass and
  // pools stay visible between slabs without obscuring the combat markers.
  const g = c.createLinearGradient(0, 0, 0, 140);
  g.addColorStop(0, '#ffffff00');
  g.addColorStop(0.25, '#ffffff33');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(43, 0);
  c.lineTo(87, 0);
  c.lineTo(121, 140);
  c.lineTo(5, 140);
  c.fill();
  for (let i = 0; i < 136; i++) {
    const k = i / 136;
    const width = (10 + 22 * k) * (1 + 0.42 * Math.cos(i * 0.8));
    const x = 64 + Math.sin(i * 2.32) * (10 + 20 * k);
    c.fillStyle = 'white';
    c.globalAlpha = (1 - k) * (i % 5 === 0 ? 0.9 : 0.36);
    c.fillRect(x - width / 2, 2 + i, width, i % 11 === 0 ? 2.5 : 0.65);
  }
  c.globalAlpha = 1;
}

function shaft(c: Brush) {
  // Tapering strips break up the light at the stained glass mullions.
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#ffffff00');
  g.addColorStop(0.32, '#ffffffa0');
  g.addColorStop(0.77, '#ffffff42');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  for (let i = 0; i < 16; i++) {
    c.globalAlpha = (1 - Math.abs(i - 8) / 9) * (i % 5 === 0 ? 0.15 : 0.56);
    c.beginPath();
    c.moveTo(158 + i * 4, 0);
    c.lineTo(162 + i * 4, 0);
    c.lineTo(26 + i * 11, 256);
    c.lineTo(15 + i * 11, 256);
    c.fill();
  }
  c.globalAlpha = 1;
}

function ripple(c: Brush) {
  c.strokeStyle = '#d5f0ff';
  c.lineWidth = 1.3;
  c.beginPath();
  c.ellipse(18, 5, 16, 4, 0, 0.3, Math.PI * 1.7);
  c.stroke();
}

/**
 * Only the shipped wall art has a known paving crop and light positions.
 * Retain the game's original procedural fallback for custom or missing art.
 */
export function mountStageScenery(
  scene: Phaser.Scene,
  def: StageDefinition,
  floor: Phaser.GameObjects.TileSprite | undefined,
  wall?: Phaser.GameObjects.Image
): void {
  if (!floor || !wall) return;
  const src = wall.texture.getSourceImage();
  if (src instanceof Phaser.GameObjects.RenderTexture || src.width !== 1280 || src.height !== 720) return;

  const textures = scene.textures;
  const keys: string[] = [];
  const paint = (name: string, width: number, height: number, draw: (c: Brush) => void) => {
    const key = 'scenery-' + def.id + '-' + name;
    const canvas = textures.createCanvas(key, width, height)!;
    draw(canvas.getContext());
    canvas.refresh();
    keys.push(key);
    return key;
  };
  floor.once('destroy', () => {
    for (const key of keys) if (textures.exists(key)) textures.remove(key);
  });
  floor.setTexture(paint('ground', FLOOR_WIDTH, FLOOR_HEIGHT, (c) => paintStageFloor(c, def.id, src)));

  // The wall slides a short distance over a full level. Matching that exact
  // ratio also handles the guest camera, stage restarts and paused rooms.
  const width = scene.scale.width;
  const scrollFactor = (2 * wall.x - width) / Math.max(1, def.worldWidth - width);
  const wallX = (x: number) => wall.x - wall.displayWidth / 2 + x * wall.scaleX;
  const wallY = (y: number) => wall.y + y * wall.scaleY;

  function light(
    texture: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    alpha: number,
    period: number,
    factor = scrollFactor
  ) {
    const image = scene.add
      .image(x, y, texture)
      .setDisplaySize(w, h)
      .setDepth(-14)
      .setScrollFactor(factor, 0)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(alpha * 0.5);
    scene.tweens.add({ targets: image, alpha, duration: period, ease: 'Sine.easeInOut', repeat: -1, yoyo: true });
  }

  const glow = 'fx_soft_glow';
  const id = def.id;
  const wet = id === 'stage2a' || id === 'stage2b' || id === 'stage4';
  const reflected = wet ? paint('reflection', 128, 140, reflection) : null;
  lamps[id].forEach(([x, y, color, r], i) => {
    const stormy = id === 'stage4';
    const period = stormy ? 1900 + i * 90 : 320 + i * 78;
    light(glow, wallX(x), wallY(y), r * 1.8, r * 1.8, color, stormy ? 0.14 : 0.23, period);
    if (!stormy) light(glow, wallX(x), wallY(y), r * 0.42, r * 0.8, color, 0.27, period);
    if (reflected && (stormy ? i >= 2 : y >= 360)) {
      light(reflected, wallX(x), floor.y + 80, r * 1.07, 146, color, 0.28, period * 1.6);
      light(glow, wallX(x), floor.y + 45, r * 2.25, 103, color, 0.09, period * 1.6);
    }
  });

  if (id === 'stage1') {
    const ray = paint('shaft', 256, 256, shaft);
    for (const [x, color] of [
      [321, 0x9acfff],
      [624, 0x77caff],
      [847, 0xffad7b],
      [1054, 0x97dfff],
    ]) {
      light(ray, wallX(x) - 48, wallY(338) + 36, 208, 267, color, 0.17, 2400 + x);
      light(glow, wallX(x) - 91, floor.y + 63, 220, 93, color, 0.11, 2400 + x);
    }
  } else if (id === 'stage3') {
    // The iron grates, unlike the background pour spouts, are world-locked.
    for (let start = 0; start < def.worldWidth; start += FLOOR_WIDTH / 2) {
      for (const x of [start + 192, start + 832]) {
        if (x < def.worldWidth) light(glow, x, floor.y + 136, 295, 54, ember, 0.17, 790 + (x % 430), 1);
      }
    }
  } else if (id === 'stage4') {
    const drop = paint('splash', 36, 10, ripple);
    scene.add
      .particles(0, 0, drop, {
        x: { min: 0, max: width },
        y: { min: floor.y + 18, max: floor.y + 163 },
        speed: 0,
        alpha: { start: 0.7, end: 0 },
        scale: { start: 0.15, end: 0.98 },
        lifespan: 520,
        frequency: 80,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setScrollFactor(0)
      .setDepth(-12);
  } else if (id === 'stage5') {
    light(glow, wallX(642), wallY(184), 425, 290, 0xff3028, 0.11, 2750);
    light(glow, wallX(642), floor.y + 84, 458, 123, 0xda214e, 0.16, 2750);
  }
}
