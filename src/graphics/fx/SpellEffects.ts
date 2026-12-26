import Phaser from 'phaser';
import { spellImage, type SpellArt } from './SpellArt';
import type { ClassId } from '../../types/game';
import { strikes } from './Strike';
import { createSkyStrike } from './Discharge';
import { boltPath } from './Bolt';
import { showRockfallImpact } from './BossImpacts';
import { showMeteorImpact } from './CombatFx';
import type { TelegraphStrikeStyle } from '../../entities/BossBase';
import { CHEST_TRAPS } from '../../systems/TrapAndThief';

export type Cast = {
  t: 'cast';
  action: 'special' | 'mega' | 'scroll' | 'forge';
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
  mage: { seal: 'storm', light: 0x14b5ec, tip: 0xffde8b },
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

// The upper ring and the lower point share an axis, like the great astrolabe
// on Leonis's staff. Both ends appear on impact, then the beam contracts.
function astralPillar(scene: Phaser.Scene, x: number, y: number, width: number, color: number, ms: number) {
  const top = y - Math.min(265, width * 3.18);
  const height = y - top;
  const shaft = spellImage(scene, 'light', x, (top + y) / 2, width, height * 1.8)
    .setDepth(y - 1).setTint(color).setBlendMode(add);
  const core = spellImage(scene, 'star', x, (top + y) / 2, 1, 1)
    .setDepth(y + 18).setTint(0xaffffe).setBlendMode(add);
  const crown = spellImage(scene, 'storm', x, top, width, width)
    .setDepth(y + 19).setBlendMode(add);
  const star = spellImage(scene, 'star', x, top, width, width)
    .setTint(0xffd66b).setDepth(y + 20).setBlendMode(add);
  const arcs = scene.add.graphics().setPosition(x, top).setDepth(y + 21).setBlendMode(add);
  animateSpell(scene, ms, [shaft, core, crown, star, arcs], (p) => {
    const fade = (1 - p) ** 1.35;
    const span = width * (0.5 + out(Math.min(1, 4 * p)));
    const breadth = (1 - p) * width;
    shaft.setAlpha(fade).setDisplaySize(2.2 * breadth, height * 1.8);
    core.setAlpha(fade).setDisplaySize(0.97 * breadth, 2.5 * height);
    crown.setDisplaySize(span, span).setRotation(p * 1.7).setAlpha(fade * 0.79);
    star.setDisplaySize(span * 1.3, span * 1.3).setAlpha(fade).setRotation(-p);
    arcs.clear();
    for (const side of [-1, 1]) {
      arcs.lineStyle(1.6, color, fade).beginPath().moveTo(0, 0);
      for (let i = 1; i <= 40; i++) {
        const u = i / 40;
        const radius = Math.sin(Math.PI * u) * breadth * 0.33;
        arcs.lineTo(side * Math.sin((u + p) * Math.PI * 4) * radius, height * u);
      }
      arcs.strokePath();
    }
  });
  flare(scene, x, y - 8, color, width * 2, ms * 0.8, y + 24);
  scatter(scene, x, y, width, height * 0.67, 0xffe388, ms, 13, y + 25);
}

// A short blast rolling out of the chest. The front jet dies down first
// so a struck hero remains legible against the flames behind them.
function chestBlast(scene: Phaser.Scene, x: number, y: number, ms: number) {
  const { radiusX: rx, radiusY: ry } = CHEST_TRAPS.fire_blast;
  const { inner, outer, art } = strikes.fire_blast;
  const light = spellImage(scene, 'light', x, y - 18, rx * 3.1, ry * 2.8)
    .setDepth(y - 3).setBlendMode(add).setTint(outer);
  const crown = spellImage(scene, 'magma', x, y + 6, 1, 1).setOrigin(0.5, 1).setDepth(y - 1);
  const rolls = [-1, 1].map(dir => spellImage(scene, 'magma', x, y, 1, 1)
    .setOrigin(0.5, 0.95).setDepth(y + 14).setFlipX(dir < 0));
  const rim = spellImage(scene, art, x, y, 1, 1).setDepth(y + 16);
  const debris = scene.add.graphics().setPosition(x, y).setDepth(y + 24);
  shockwave(scene, x, y, rx, ry, outer, ms);
  flare(scene, x, y - 14, inner, rx, ms * 0.46, y + 18);
  animateSpell(scene, ms * 1.5, [light, crown, ...rolls, rim, debris], p => {
    const burst = out(Math.min(1, p * 3.4));
    const rise = out(Math.min(1, p * 2.2));
    light.setAlpha((1 - p) ** 2);
    crown.setDisplaySize(rx * (0.4 + burst * 0.73), 31 + rise * 148)
      .setPosition(x, y + 7 - p * p * 72).setAlpha(Math.min(1, (1 - p) ** 2 * 1.8));
    rim.setDisplaySize(rx * (0.5 + 1.7 * burst), ry * (0.42 + 1.41 * burst))
      .setRotation(0.08 - 0.24 * p).setAlpha((1 - p) ** 1.4);
    rolls.forEach((roll, i) => {
      const side = i ? 1 : -1;
      roll.setPosition(x + side * rx * (0.2 * burst + 0.16 * p), y + 9 - p * p * 44)
        .setRotation(side * (0.92 - 0.51 * p))
        .setDisplaySize(rx * (0.25 + 0.54 * burst), (32 + rise * (90 + i * 8)) * (1 - 0.4 * p))
        .setAlpha(Math.max(0, 1 - p ** 2 * 1.95));
    });
    debris.clear();
    for (let i = 0; i < 34; i++) {
      const dir = i % 2 ? 1 : -1;
      const dx = dir * (34 + 90 * Math.abs(Math.sin(i * 7.24)));
      const speed = 165 + 273 * Math.abs(Math.cos(i * 5.01));
      const px = dx * (1.65 * p - 0.65 * p * p);
      const py = -10 - speed * p + 344 * p * p;
      if (py > 10) continue;
      const w = i % 4 ? 1.2 : 3.5;
      debris.fillStyle(i % 4 ? 0xff8218 : 0x521f19, 1 - p ** 3)
        .fillTriangle(px - w, py, px + w, py, px - dx * 0.085, py + (speed - 688 * p) * 0.045);
      debris.fillStyle(i % 4 ? inner : 0xff952b, 1 - p ** 2).fillCircle(px, py, w * 0.79);
    }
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
  if (outer === 0x38d4fa || outer === 0x47cafa) return astralPillar(scene, x, y, width, outer, ms);
  if (style === 'falling_rock') return showRockfallImpact(scene, x, y, width, Math.max(480, ms));
  if (style === 'fire_blast') return chestBlast(scene, x, y, ms);
  const cleric = outer === 0xd89eff;
  const art = style ? strikes[style].art : outer === 0xe63529 ? 'magma' : 'judgement';
  if (art === 'meteor') return showMeteorImpact(scene, x, y, width, inner, outer, ms);
  if (art === 'thunder') {
    const strike = createSkyStrike(scene, x, y, width, inner, outer);
    return animateSpell(scene, ms, strike.layers, strike.render);
  }
  const rising = art === 'blood' || art === 'magma';
  const tier = Math.abs(vent ?? 0);
  // The scroll erupts from its centre. Leave an opening above the caster.
  const h = vent === undefined ? Math.min(y + 12, width * (ms >= 500 ? 5.6 : 4.65)) : [108, 238, 326][tier];
  const w = vent === undefined ? width * (rising ? 2.05 : 1.65) : [138, 101, 121][tier];
  const ray = spellImage(scene, art, x, y + 9, w, h)
    .setOrigin(0.5, 1)
    .setDepth(y + 22);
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
  const ribbons = scene.add.graphics().setPosition(x, y).setDepth(y + 24).setBlendMode(add);
  if (vent !== undefined) {
    for (const layer of [ray, hot]) {
      layer
        .setDepth(y - 1)
        .setFlipX(vent < 0)
        .setRotation(vent * 0.058);
    }
  }
  animateSpell(scene, ms, [ray, hot, ground, shaft, ribbons], (progress) => {
    const delay = tier * 0.123;
    const p = Math.max(0, (progress - delay) / (1 - delay));
    const k = 1 - p;
    const brightness = Math.min(1, k * 1.65);
    const reveal = out(Math.min(1, (vent === undefined ? 0.18 : 0) + p * (vent === undefined ? 4.5 : 2.85)));
    const cropH = Math.max(1, Math.round(ray.frame.height * reveal));
    const top = rising ? ray.frame.height - cropH : 0;
    const widthPunch = 1 + 0.18 * Math.exp(-p * 9) - 0.24 * p;
    ray.setCrop(0, top, ray.frame.width, cropH).setDisplaySize(w * widthPunch, h).setAlpha(brightness);
    hot.setCrop(0, top, ray.frame.width, cropH).setDisplaySize(w * widthPunch, h).setAlpha((0.28 + 0.16 * Math.sin(26 * p)) * k);
    shaft.setDisplaySize(w * (0.75 + k), h * 1.25).setAlpha(k * 0.67 * reveal);
    ground.setAlpha(brightness * 0.96);

    // Living spiral energy ribbons climbing or plunging along the pillar column.
    ribbons.clear();
    if (p > 0.01 && k > 0.02) {
      const colH = h * reveal * 0.9;
      for (const side of [-1, 1]) {
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const phase = (rising ? u * 7 - p * 12 : u * 7 + p * 12) + (side > 0 ? 0 : Math.PI);
          const rad = w * 0.36 * (1 - u * 0.45) * widthPunch;
          pts.push([Math.sin(phase) * rad, -u * colH]);
        }
        ribbons.lineStyle(3.2, outer, 0.55 * brightness).beginPath().moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ribbons.lineTo(pts[i][0], pts[i][1]);
        ribbons.strokePath();
        ribbons.lineStyle(1.3, inner, 0.9 * brightness).beginPath().moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ribbons.lineTo(pts[i][0], pts[i][1]);
        ribbons.strokePath();
      }
    }
  });
  shockwave(scene, x, y, w * 0.72, w * 0.28, outer, ms * 0.78);
  flare(scene, x, y - 5, inner, w, ms * 0.68, y + 25);
  scatter(scene, x, y, w * 0.55, h * 0.68, outer, ms, 12, y + 24);
}

function showForgeEffect(scene: Phaser.Scene, { classId, x, y, z }: Cast) {
  if (classId === 'witchhunter') {
    const fire = spellImage(scene, 'flames', x, y + 5, 1, 1).setDepth(y + 9).setOrigin(0.5, 1);
    animateSpell(scene, 300, [fire], p => {
      const spread = out(p);
      fire.setDisplaySize(38 + 138 * spread, 40 + 70 * Math.sin(p * Math.PI))
        .setY(y + 5 - 28 * p * p).setAlpha(1 - p * p);
    });
  } else if (classId === 'cleric') {
    const wings = spellImage(scene, 'cleric', x, y - z - 50, 1, 1).setDepth(y - 2);
    animateSpell(scene, 480, [wings], p => {
      const spread = out(p);
      wings.setDisplaySize(68 + 126 * spread, 84 + 36 * spread)
        .setY(y - z - 48 - 23 * spread).setAlpha(0.94 * (1 - p ** 3));
    });
  } else if (classId === 'mage') {
    const orbit = spellImage(scene, 'wave', x, y - z - 48, 1, 1).setDepth(y - 2).setTint(0x70f2e7).setBlendMode(add);
    const stars = [0, 1, 2].map(() => spellImage(scene, 'star', x, y, 48, 48).setTint(0x83fff2).setBlendMode(add));
    animateSpell(scene, 480, [orbit, ...stars], p => {
      const r = 65 * (1 - p ** 2);
      orbit.setDisplaySize(2.2 * r, 1.15 * r).setAlpha((1 - p) * 0.8);
      stars.forEach((star, i) => {
        const a = (i / 3 - p * 0.85) * Math.PI * 2;
        star.setPosition(x + r * Math.cos(a), y - 48 - z + r * 0.52 * Math.sin(a))
          .setDepth(y + (Math.sin(a) > 0 ? 3 : -3)).setAlpha(1 - p ** 3).setRotation(a);
      });
    });
  }
}

export function showCast(scene: Phaser.Scene, event: Cast) {
  if (event.action === 'forge') return showForgeEffect(scene, event);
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
  const crest = special || classId === 'mage' ? null : spellImage(scene, classId, x, sy, 1, 1).setDepth(y + 2);
  if (classId === 'mage') {
    const orbits = [-1, 1].map((side) =>
      spellImage(scene, 'wave', x, sy, 1, 1).setDepth(y - 1).setRotation(side * 0.61)
        .setTint(side > 0 ? light : tip).setBlendMode(add)
    );
    const stars = Array.from({ length: 5 }, () =>
      spellImage(scene, 'star', x, sy, 1, 1).setTint(tip).setBlendMode(add)
    );
    animateSpell(scene, duration, [...orbits, ...stars], (p) => {
      const alpha = Math.sin(p * Math.PI);
      const radius = (special ? 80 : 133) * out(p * 2.6);
      orbits.forEach((arc) => arc.setDisplaySize(radius * 2.3, radius * 0.84).setAlpha(alpha * 0.8));
      stars.forEach((star, i) => {
        const a = Math.PI * (i * 0.4 + p * 1.37);
        const size = 33 + 11 * Math.sin(a);
        star.setPosition(x + radius * Math.cos(a), sy + radius * 0.58 * Math.sin(a))
          .setDepth(y + (Math.sin(a) > 0 ? 2 : -2)).setAlpha(alpha)
          .setDisplaySize(size, size).setRotation(a);
      });
    });
  }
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

export function electricBurst(scene: Phaser.Scene, x: number, y: number, size: number, color = 0x38d4ff) {
  const radius = size * 0.52;
  const seedBase = Math.round(x * 7 + y * 13);
  const bloom = spellImage(scene, 'light', x, y, size * 0.95, size * 0.95)
    .setDepth(5091)
    .setTint(color)
    .setBlendMode(add);
  const core = spellImage(scene, 'star', x, y, size * 0.65, size * 0.65)
    .setDepth(5093)
    .setTint(0xf0ffff)
    .setBlendMode(add);
  const arcs = scene.add.graphics().setPosition(x, y).setDepth(5092).setBlendMode(add);
  const branches = size > 120 ? 7 : 5;

  animateSpell(scene, 280, [bloom, core, arcs], (p) => {
    const fade = (1 - p) ** 1.25;
    const expand = 0.42 + 0.68 * out(p);
    bloom.setAlpha(0.75 * fade).setDisplaySize(size * expand, size * expand);
    core.setAlpha((1 - p) ** 2.1).setDisplaySize(size * 0.72 * (1 - p * 0.4), size * 0.72 * (1 - p * 0.4)).setRotation(p * 1.4);

    arcs.clear();
    // Re-seed forked channels twice during the burst so the electricity feels alive.
    const step = Math.floor(p * 3);
    for (let i = 0; i < branches; i++) {
      const angle = (i / branches) * Math.PI * 2 + step * 0.45 + Math.sin(seedBase + i * 19) * 0.25;
      const reach = radius * expand * (0.76 + 0.32 * Math.sin(seedBase + i * 7 + step * 3) ** 2);
      const pts = boltPath([0, 0], [Math.cos(angle) * reach, Math.sin(angle) * reach], seedBase + i * 97 + step * 313);
      const trace = (list: Array<[number, number]>) => {
        arcs.beginPath().moveTo(list[0][0], list[0][1]);
        for (let k = 1; k < list.length; k++) arcs.lineTo(list[k][0], list[k][1]);
        arcs.strokePath();
      };
      arcs.lineStyle(size > 120 ? 5.2 : 3.6, color, 0.48 * fade);
      trace(pts);
      arcs.lineStyle(1.4, 0xf2ffff, 0.96 * fade);
      trace(pts);
      // Secondary fork off the midpoint on larger discharges
      if (pts.length >= 4 && i % 2 === 0) {
        const mid = pts[Math.floor(pts.length * 0.5)];
        const forkAngle = angle + (i % 4 === 0 ? 0.58 : -0.58);
        const fork = boltPath(mid, [mid[0] + Math.cos(forkAngle) * reach * 0.45, mid[1] + Math.sin(forkAngle) * reach * 0.45], seedBase + i * 53 + step * 19);
        arcs.lineStyle(1, 0xd8fbff, 0.78 * fade);
        trace(fork);
      }
    }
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
