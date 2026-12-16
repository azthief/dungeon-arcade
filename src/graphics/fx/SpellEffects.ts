import Phaser from 'phaser';
import { spellImage, type SpellArt } from './SpellArt';
import type { ClassId } from '../../types/game';
import { strikes } from './Strike';
import type { TelegraphStrikeStyle } from '../../entities/BossBase';

export type Cast = {
  t: 'cast';
  action: 'special' | 'mega' | 'scroll';
  classId: ClassId;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
};

const theme = {
  paladin: { seal: 'seal', light: 0xffb424, tip: 0xfff9b3 },
  mercenary: { seal: 'inferno', light: 0xff2a0b, tip: 0xffae3d },
  witchhunter: { seal: 'storm', light: 0x207bff, tip: 0x9effff },
  cleric: { seal: 'lily', light: 0xaf4fff, tip: 0xffdbff },
} as const;

const add = Phaser.BlendModes.ADD;
const out = (v: number) => 1 - (1 - v) ** 3;

// Scene-owned tweens follow pauses, scene shutdown and slow motion without
// scheduling timers per spark. Draw frame zero before the first render.
export function animateSpell(
  scene: Phaser.Scene,
  ms: number,
  layers: Phaser.GameObjects.GameObject[],
  render: (p: number) => void
) {
  render(0);
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: ms,
    onUpdate: (tween) => render(tween.getValue() ?? 1),
    onComplete: () => layers.forEach((layer) => layer.destroy()),
  });
}

export function flare(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  size: number,
  duration: number,
  depth = 5090
) {
  const halo = spellImage(scene, 'light', x, y, size, size * 0.7)
    .setDepth(depth)
    .setTint(color)
    .setBlendMode(add);
  const star = spellImage(scene, 'star', x, y, size * 1.5, size * 0.38)
    .setDepth(depth + 1)
    .setBlendMode(add);
  animateSpell(scene, duration, [star, halo], (p) => {
    halo.setAlpha((1 - p) ** 2 * 0.92);
    star.setAlpha((1 - p) ** 3).setDisplaySize(size * (1 + p), size * 0.48 * (1 - p));
  });
}

// Both aerial and ground shock fronts use a thin band of refracted light.
// A second, broken wave falls behind the hot edge as the blast clears.
export function shockwave(
  scene: Phaser.Scene,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  duration: number
) {
  const ground = ry !== rx;
  const depth = ground ? y + 4 : 5090;
  const rim = spellImage(scene, 'wave', x, y, 1, 1).setBlendMode(add).setTint(color).setDepth(depth);
  const inner = spellImage(scene, 'wave', x, y, 1, 1).setBlendMode(add).setDepth(depth).setFlipX(true);
  animateSpell(scene, duration, [rim, inner], (p) => {
    const r = (0.12 + 0.88 * out(p)) * 2.2;
    rim.setDisplaySize(rx * r, ry * r).setAlpha((1 - p) ** 1.35);
    inner.setDisplaySize(rx * r * (0.96 - p * 0.36), ry * r * (0.96 - p * 0.36)).setAlpha(0.7 * (1 - p) ** 2);
    if (!ground) {
      rim.setRotation(p * 0.92);
      inner.setRotation(-p * 1.65);
    }
  });
}

// A small deterministic fountain of tapered fragments; no gameplay RNG.
function scatter(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  tint: number,
  ms: number,
  n: number,
  depth: number
) {
  const sparks = scene.add.graphics().setPosition(x, y).setDepth(depth).setBlendMode(add);
  const bits = Array.from({ length: n }, (_, i) => {
    const a = i * 2.4;
    return {
      dx: Math.sin(a) * width * (0.6 + 0.4 * Math.sin(i * 37)),
      dy: height * (0.7 + 0.29 * Math.cos(a)),
      dt: (i % 6) / 24,
    };
  });
  animateSpell(scene, ms, [sparks], (p) => {
    sparks.clear();
    bits.forEach(({ dx, dy, dt }, i) => {
      const u = (p - dt) / (1 - dt);
      if (u < 0) return;
      const bx = dx * out(u),
        by = -dy * (u * 2 - u * u * 1.22);
      const s = (2.1 + Math.sin(i)) * (1 - u);
      sparks.fillStyle(i % 3 ? tint : 0xfffae3, 1 - u * u);
      sparks.fillTriangle(bx - s, by, bx + s, by, bx - dx * 0.09 * (1 - u), by + 5 * s);
    });
  });
}

export function pillar(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  inner: number,
  outer: number,
  ms: number,
  style?: TelegraphStrikeStyle,
  vent?: number
) {
  const cleric = outer === 0xd89eff;
  const art = style ? strikes[style].art : outer === 0xe63529 ? 'magma' : 'judgement';
  const rising = art === 'blood' || art === 'magma';
  const tier = Math.abs(vent ?? 0);
  // The scroll erupts from its centre. Leave an opening above the caster.
  const h = vent === undefined ? Math.min(y + 12, width * (ms >= 500 ? 5.6 : 4.65)) : [108, 238, 326][tier];
  const w = vent === undefined ? width * (rising || art === 'meteor' ? 2.05 : 1.65) : [138, 101, 121][tier];
  const ray = spellImage(scene, art, x, y + 9, w, h)
    .setOrigin(0.5, 1)
    .setDepth(y + 22);
  if (style === 'crimson_lightning') ray.setTint(0xff5464);
  if (cleric) ray.setTint(0xf2afff);
  const shaft = spellImage(scene, 'light', x, y - h * 0.39, w * 1.8, h * 1.3)
    .setTint(outer)
    .setDepth(y - 2)
    .setBlendMode(add);
  const hot = spellImage(scene, art, x, y + 9, w, h)
    .setOrigin(0.5, 1)
    .setBlendMode(add)
    .setTint(inner)
    .setDepth(y + 23);
  const ground = spellImage(scene, 'light', x, y, w * 2.1, 48)
    .setBlendMode(add)
    .setTint(outer)
    .setDepth(y + 3);
  if (vent !== undefined) {
    for (const layer of [ray, hot]) {
      layer
        .setDepth(y - 1)
        .setFlipX(vent < 0)
        .setRotation(vent * 0.058);
    }
  }
  animateSpell(scene, ms, [ray, hot, ground, shaft], (progress) => {
    const delay = tier * 0.123;
    const p = Math.max(0, (progress - delay) / (1 - delay));
    const k = 1 - p;
    const brightness = Math.min(1, k * 1.65);
    const reveal = out(Math.min(1, (vent === undefined ? 0.18 : 0) + p * (vent === undefined ? 4.5 : 2.85)));
    const cropH = Math.max(1, Math.round(ray.frame.height * reveal));
    const top = rising ? ray.frame.height - cropH : 0;
    ray.setCrop(0, top, ray.frame.width, cropH).setAlpha(brightness);
    hot.setCrop(0, top, ray.frame.width, cropH).setAlpha((0.22 + 0.14 * Math.sin(25 * p)) * k);
    shaft.setDisplaySize(w * (0.75 + k), h * 1.25).setAlpha(k * 0.67 * reveal);
    ground.setAlpha(brightness * 0.96);
  });
  flare(scene, x, y - 5, inner, w, ms * 0.68, y + 25);
  scatter(scene, x, y, w * 0.55, h * 0.68, outer, ms, 10, y + 24);
}

export function showCast(scene: Phaser.Scene, event: Cast) {
  const { classId, x, y, z, action, facing } = event;
  const { seal, light, tip } = theme[classId];
  const scroll = action === 'scroll';
  const special = action === 'special';
  const duration = special ? 490 : scroll ? 960 : 780;
  const cy = y - z;
  const sy = cy - 54;
  const disk = spellImage(scene, seal, x, sy, 1, 1).setDepth(y - 3);
  const glow = spellImage(scene, 'light', x, sy, 244, 240)
    .setDepth(y - 4)
    .setBlendMode(add)
    .setTint(light);
  const layers: Phaser.GameObjects.GameObject[] = [glow, disk];
  // A bright outline behind the caster leaves silhouettes and damage text clear.
  const crest = special ? null : spellImage(scene, classId, x, sy, 1, 1).setDepth(y + 2);
  if (crest) layers.push(crest);
  const width = scroll ? 352 : 314;
  const size = special ? 137 : scroll ? 225 : 186;
  animateSpell(scene, duration, layers, (p) => {
    const rise = out(Math.min(1, p * 3.8));
    const fade = 1 - Math.max(0, (p - 0.52) / 0.48) ** 1.4;
    const diameter = size * (0.54 + rise * 0.46 + 0.14 * p);
    disk
      .setRotation(facing * (p - 0.25) * 1.3)
      .setDisplaySize(diameter, diameter)
      .setAlpha(fade * (special ? 0.62 : 0.35));
    glow.setAlpha((0.64 - 0.35 * p) * fade).setY(sy - rise * 25);
    if (crest) {
      const span = width * (0.64 + 0.36 * rise + 0.1 * p);
      crest
        .setDisplaySize(span, span * 0.66)
        .setY(sy - 47 - rise * 56 - 15 * p)
        .setAlpha(fade * (0.57 + 0.43 * rise));
    }
  });
  flare(scene, x + facing * (special ? 30 : 0), sy, tip, special ? 85 : 182, duration * 0.55, y + 26);
  scatter(scene, x, cy, special ? 78 : 174, special ? 144 : 240, tip, duration, special ? 12 : 26, y + 27);
  if (!special) {
    shockwave(scene, x, y, scroll ? 205 : 185, scroll ? 86 : 82, light, 510);
    shockwave(scene, x, sy, 175, 175, tip, 460);
    if (classId === 'witchhunter') electricBurst(scene, x, sy, 226);
    if (classId === 'mercenary') {
      if (scroll) {
        for (let vent = -2; vent <= 2; vent++)
          pillar(scene, x + 110 * vent, y, 68, 0xffb347, 0xe63529, 660, undefined, vent);
      } else spinFire(scene, x, y, 260);
    }
  }
}

export function electricBurst(scene: Phaser.Scene, x: number, y: number, size: number) {
  const spark = spellImage(scene, 'bolt', x, y, 1, 1).setDepth(5092).setBlendMode(add);
  animateSpell(scene, 260, [spark], (p) => {
    const r = size * (0.35 + 0.65 * out(p));
    spark
      .setDisplaySize(r, r)
      .setFlipX(Math.floor(p * 5) % 2 === 0)
      .setAlpha(1 - p);
  });
}

export function spinFire(scene: Phaser.Scene, x: number, groundY: number, width: number) {
  const arc = spellImage(scene, 'whirlwind', x, groundY - 44, width, 110).setDepth(groundY + 22);
  animateSpell(scene, 405, [arc], (p) => {
    const w = width * (0.4 + 0.8 * out(p));
    arc
      .setDisplaySize(w, w * 0.38)
      .setRotation(-0.13 + p * 0.22)
      .setAlpha((1 - p) * 0.9);
  });
}

export function bladeLight(
  scene: Phaser.Scene,
  x: number,
  y: number,
  depth: number,
  dir: number,
  red: boolean,
  up: boolean,
  size: number,
  color: number
) {
  const key: SpellArt = red ? 'rend' : 'slash';
  const cut = spellImage(scene, key, x, y, size, size * 0.83)
    .setDepth(depth)
    .setFlip(dir > 0, !up);
  if (!red) cut.setBlendMode(add).setTint(color);
  animateSpell(scene, 222, [cut], (p) => {
    cut
      .setAlpha(1 - p ** 1.3)
      .setRotation(dir * (up ? -1 : 1) * (0.45 - p * 0.88))
      .setPosition(x + dir * 16 * p, y + (up ? -20 : 13) * p);
  });
}
