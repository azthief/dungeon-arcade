import Phaser from 'phaser';
import { spellImage } from './SpellArt';
import { lichArt, lichSealSize } from './LichSkull';
import { ossianArt, ossianRift } from './OssianSkull';
import { carmillaArt, carmillaSealSize } from './CarmillaWave';
import { ignisArt } from './IgnisWave';
import { ignisOrbArt } from './IgnisOrb';
import { ashvaelArt } from './AshvaelSlash';
import { ASHVAEL_SLASH, CARMILLA_WAVE, IGNIS_ORB, OSSIAN_SKULLS } from '../../systems/BossTactics';
import { animateSpell, flare, shockwave } from './SpellEffects';
import { fixtureSprite } from '../FixtureArt';

export type BossBurstKind =
  | 'eclipse_nova'
  | 'ashvael_slash'
  | 'teleport_burst'
  | 'fist_slam'
  | 'ignis_wave'
  | 'ignis_orb'
  | 'tail_slam'
  | 'blood_dive'
  | 'carmilla_wave'
  | 'stone_shatter'
  | 'ossuary_wall'
  | 'roar_wave'
  | 'earth_slam'
  | 'lich_volley'
  | 'ossian_barrage'
  | 'ossian_warp'
  | 'flame_jet';

export interface BossBurstEffect {
  t: 'boss_fx';
  kind: BossBurstKind;
  x: number;
  y: number;
  z?: number;
  facing?: 1 | -1;
  vent?: { x: number; y: number };
  orbFan?: 3 | 5;
  slash?: 'wave' | 'heavy';
  color?: number;
  accent?: number;
  scale?: number;
}

const add = Phaser.BlendModes.ADD;
const out = (v: number) => 1 - (1 - v) ** 3;

// Deterministic hash so host and guest replay identical debris trajectories.
function hash(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// One cut at the blade's release point, regardless of how many lanes split off.
function eclipseCut(scene: Phaser.Scene, ev: BossBurstEffect, seed: number) {
  const { x, y, z = ASHVAEL_SLASH.wave.height, facing = 1 } = ev;
  const heavy = ev.slash === 'heavy', cy = y - z;
  const edge = scene.textures.exists(ashvaelArt.slash)
    ? scene.add.image(x, cy, ashvaelArt.slash)
    : spellImage(scene, 'wave', x, cy, 1, 1).setTint(0xff4823);
  edge.setFlipX(facing < 0).setBlendMode(add).setDepth(y + 19);
  const flash = spellImage(scene, 'star', x, cy, 1, 1).setBlendMode(add).setDepth(y + 21)
    .setTint(0xffac4a).setRotation(facing * (heavy ? 0.07 : -0.64));
  const sparks = scene.add.graphics().setPosition(x, cy).setDepth(y + 22).setScale(facing, 1);
  if (heavy) shockwave(scene, x, y, 108, 23, 0xff5529, 380);
  flare(scene, x, cy, 0xff4816, heavy ? 89 : 72, 128, y + 20);
  const splinters = Array.from({ length: 22 }, (_, i) => {
    const a = (hash(i, seed) - 0.5) * (heavy ? 3.7 : 4.5);
    const r = 46 + 109 * hash(i + 33, seed);
    return { dx: Math.cos(a) * r, dy: heavy ? -Math.abs(Math.sin(a)) * r * 0.66 : Math.sin(a) * r,
      width: 1.1 + 2.3 * hash(i + 78, seed) };
  });
  animateSpell(scene, heavy ? 450 : 390, [edge, flash, sparks], p => {
    const burst = out(Math.min(1, p * 1.9)), f = 1 - p;
    // Leave a short, fading blade of light on the arc swept by the charging sun.
    const h = (heavy ? 104 : 172) + 62 * burst;
    edge.setPosition(x + facing * (heavy ? 10 : 29) + facing * burst * 19, cy - h * (heavy ? 0.22 : 0.41))
      .setDisplaySize(h * 0.62, h).setRotation(facing * (0.08 - burst * 0.29)).setAlpha(f ** 3 * 0.91);
    flash.setDisplaySize(172 + 135 * burst, 31 * f ** 2).setAlpha(f ** 5 * 0.82);
    sparks.clear();
    for (const [i, s] of splinters.entries()) {
      const t = out(p);
      const dx = s.dx * t, dy = s.dy * t + (heavy ? 21 + 46 * p * p : 26 * p * p);
      const w = s.width * f;
      sparks.fillStyle(i % 3 ? 0xff481e : 0x240c29, f).fillTriangle(
        dx - w, dy - w, dx + w, dy + w, dx + s.dx * 0.22 * f, dy + s.dy * 0.22 * f);
      sparks.fillStyle(0xffec91, f).fillCircle(dx, dy, w * 0.61);
    }
  });
}

// On landing one projected rose opens under both blades. A normal cast
// keeps the upright seal at the point where the sword releases its wave.
function bloodCrescents(scene: Phaser.Scene, ev: BossBurstEffect, seed: number) {
  const { x, y, z = CARMILLA_WAVE.height, facing = 1 } = ev;
  const landing = ev.kind === 'blood_dive';
  const depth = y + (landing ? 3 : 15);
  const cy = y - z;
  const seal = scene.textures.exists(carmillaArt.seal)
    ? scene.add.image(x, landing ? y : cy, carmillaArt.seal).setFlipX(facing < 0)
    : spellImage(scene, 'wave', x, landing ? y : cy, 1, 1).setTint(0xff1746);
  seal.setDepth(depth);
  const spray = scene.add.graphics().setPosition(x, cy).setDepth(y + 19);
  const sides = landing ? [1, -1] : [facing];
  const offset = landing ? CARMILLA_WAVE.landing.forward : 0;
  for (const dir of sides) {
    flare(scene, x + dir * offset, cy, 0xff123e, landing ? 54 : 105, 175, y + 16);
  }
  const petals = Array.from({ length: landing ? 9 : 16 }, (_, i) => ({
    dx: 22 + hash(i, seed) * 88, dy: 22 - hash(i + 33, seed) * 112,
    size: 2.5 + hash(i + 56, seed) * 4, gold: i % 4 === 0,
  }));
  animateSpell(scene, 400, [seal, spray], p => {
    const fade = 1 - p;
    const r = carmillaSealSize * (1 + (landing ? 1.35 : 0.48) * out(p));
    seal.setDisplaySize(r, r * (landing ? 0.38 : 1)).setAlpha(fade ** 1.6);
    spray.clear();
    // Draw the last part of the downward cut, tapering at its trailing tip.
    if (!landing && p < 0.42) {
      const t = p / 0.42;
      let px = 0, py = 0;
      for (let i = 1; i <= 10; i++) {
        const s = i * (1 - t) / 10;
        const nx = facing * s * (94 - 54 * s);
        const ny = -s * (26 + 38 * s);
        const width = 6 * Math.sin(Math.PI * (i - 0.5) / 10);
        spray.lineStyle(width, 0xf81341, 0.83 * (1 - t)).lineBetween(px, py, nx, ny);
        spray.lineStyle(width * 0.32, 0xffdfb4, 1 - t).lineBetween(px, py, nx, ny);
        px = nx;
        py = ny;
      }
    }
    for (const dir of sides) {
      for (const { dx, dy, size, gold } of petals) {
        const px = dir * (offset + dx * p);
        const py = dy * p + 46 * p * p;
        const w = dir * size * fade, h = size * fade * 0.49;
        spray.fillStyle(gold ? 0xffbc52 : 0xa1032b, fade)
          .fillTriangle(px - 2 * w, py - dy * 0.08 * fade, px, py - h, px + w, py + h);
        spray.fillStyle(gold ? 0xfff3be : 0xff2854, fade).fillEllipse(px, py, 3 * h, 2 * h);
        spray.fillStyle(0xffdeb1, fade).fillCircle(px, py - 0.5 * h, 0.45 * h);
      }
    }
  });
}

// One blast per salvo. The pointed end of the painted jet sits on the
// muzzle, with the leading edge and sparks travelling away from it.
function furnaceSalvo(scene: Phaser.Scene, ev: BossBurstEffect, seed: number) {
  const { x, y, z = IGNIS_ORB.height, facing = -1, orbFan = 3 } = ev;
  const cy = y - z;
  const { speed, vy } = IGNIS_ORB[orbFan];
  const jet = scene.textures.exists(ignisOrbArt.burst)
    ? scene.add.image(x, cy, ignisOrbArt.burst).setOrigin(0.99, 0.535).setFlipX(facing > 0)
    : spellImage(scene, 'light', x, cy, 1, 1).setTint(0xff700d);
  jet.setDepth(490.5);
  const spray = scene.add.graphics().setPosition(x, cy).setDepth(491);
  const light = spellImage(scene, 'light', x, y, 1, 1).setDepth(y + 1).setTint(0xff5106).setBlendMode(add);
  const glow = spellImage(scene, 'light', x, cy, 1, 1).setDepth(490.4).setTint(0xff4907).setBlendMode(add);
  flare(scene, x, cy, 0xff900e, 86, 154, 493);
  const drops = Array.from({ length: 14 + orbFan * 2 }, (_, i) => ({
    dx: 32 + hash(i, seed) * 145,
    lift: 8 + hash(i + 30, seed) * 73,
    radius: 1.1 + hash(i + 60, seed) * 2.4,
    life: 0.44 + hash(i + 90, seed) * 0.56,
  }));
  animateSpell(scene, 540, [jet, spray, light, glow], p => {
    const t = Math.min(1, p * 1.9);
    const expansion = out(t);
    const length = orbFan === 5 ? 162 : 140;
    const width = 36 + (length - 36) * expansion;
    const height = (orbFan === 5 ? 110 : 84) * (0.4 + 0.6 * out(Math.min(1, 4 * t)));
    jet.setDisplaySize(width, height).setAlpha(1 - t ** 3);
    glow.setX(x + facing * width * 0.41).setDisplaySize(1.8 * width, height * 1.65).setAlpha(1 - t);
    light.setDisplaySize(88 + 130 * expansion, 46 - 24 * p).setAlpha(0.9 * (1 - p) ** 2);
    spray.clear();
    // Carry white-hot sparks along the actual fan directions.
    if (t < 1) {
      for (const drift of vy) {
        const slope = drift / speed;
        const b = length * expansion * (0.78 + hash(drift, seed) * 0.22);
        const a = b * (0.78 + 0.22 * t);
        spray.fillStyle(0xffb531, 1 - t)
          .fillTriangle(facing * a, a * slope, facing * b, b * slope + 2, facing * b, b * slope - 2);
        spray.fillStyle(0xfffee1, 1 - t).fillCircle(facing * b, b * slope, 1.8);
      }
    }
    for (const drop of drops) {
      const u = p / drop.life;
      if (u >= 1) continue;
      const px = facing * drop.dx * u;
      const py = z * u - 4 * drop.lift * u * (1 - u);
      const r = drop.radius * (1 - u ** 3);
      const dy = (z - 4 * drop.lift * (1 - 2 * u)) * 0.06;
      spray.lineStyle(1.4 * r, 0xff4c00, 0.74).lineBetween(px - facing * drop.dx * 0.06, py - dy, px, py);
      spray.fillStyle(0xff6905).fillCircle(px, py, r);
      spray.fillStyle(0xfff69f).fillCircle(px, py - r * 0.25, 0.62 * r);
    }
  });
}

// Split the stream from the charging vent into two lanes. A fist already
// has its own ground impact, so it adds just the directional splash.
function lavaEruption(scene: Phaser.Scene, ev: BossBurstEffect, seed: number) {
  const { x, y, z = 10, facing = -1, vent } = ev;
  const pool = spellImage(scene, 'light', x, y, 1, 1).setTint(0xff5509).setBlendMode(add).setDepth(y + 3);
  const spray = scene.add.graphics().setPosition(x, y).setDepth(490.5);
  const burst = scene.textures.exists(ignisArt.burst)
    ? scene.add.image(x, y, ignisArt.burst).setFlipX(facing < 0)
    : spellImage(scene, 'light', x, y, 1, 1).setTint(0xff630d);
  burst.setOrigin(0.5, 0.96).setDepth(490.25);

  const drops = Array.from({ length: 14 }, (_, i) => ({
    dx: (hash(i, seed) - 0.3) * 134,
    height: 18 + 66 * hash(i + 14, seed),
    radius: 1.3 + hash(i + 28, seed) * 2.3,
    life: 0.56 + 0.44 * hash(i + 42, seed),
  }));
  animateSpell(scene, 520, [pool, spray, burst], p => {
    const t = Math.min(1, p / 0.8);
    const expansion = out(t);
    const height = (0.45 + 0.55 * out(Math.min(1, t * 4))) * (1 - t * t);
    burst.setDisplaySize(42 + 92 * expansion, (vent ? 78 : 93) * height)
      .setX(x + facing * (vent ? 8 : 24) * expansion).setAlpha(1 - t ** 1.45);
    pool.setDisplaySize(65 + 117 * expansion, 48 - 20 * expansion).setAlpha((1 - p) ** 2);
    spray.clear();
    if (vent && t < 0.7) {
      const fade = 1 - t / 0.7;
      const dx = vent.x - x, dy = vent.y - y;
      // Stagger the beads of molten metal along a ballistic arc. The near
      // stream spills almost straight down, the far one kicks out to the side.
      for (let j = 0; j < 26; j++) {
        const u = (j / 26 + 2 * t) % 1;
        const arc = 4 * u * (1 - u);
        const px = dx * (1 - u) + facing * arc * (dy > -40 ? 13 : -4) + 1.5 * Math.sin(j * 4);
        const py = dy * (1 - u) - 9 * arc;
        const r = (4.8 + 1.4 * Math.sin(j * 0.7)) * Math.sqrt(fade);
        spray.fillStyle(0xdf2800, fade).fillCircle(px, py, r);
        spray.fillStyle(0xff830e, fade).fillCircle(px, py, r * 0.75);
        spray.fillStyle(0xfff6a2, fade).fillCircle(px + 0.8, py, r * 0.38);
      }
    }
    for (const drop of drops) {
      const u = p / drop.life;
      if (u >= 1) continue;
      const px = facing * drop.dx * u;
      const py = -z * (1 - u) - drop.height * 4 * u * (1 - u);
      const r = drop.radius * (1 - u * u);
      spray.fillStyle(0xb81c04, 0.95).fillCircle(px, py, r * 1.25);
      spray.fillStyle(0xff8c05).fillCircle(px, py, r);
      spray.fillStyle(0xfff5bb).fillCircle(px, py - r * 0.4, r * 0.53);
    }
  });
}

// Draw branching radial floor cracks that glow hot then cool and fade.
function drawFissures(
  g: Phaser.GameObjects.Graphics,
  arms: number,
  radiusX: number,
  radiusY: number,
  seed: number,
  p: number,
  rimColor: number,
  coreColor: number,
  molten: boolean
) {
  const spread = out(Math.min(1, p * 4.5));
  const fade = 1 - Math.max(0, (p - 0.35) / 0.65) ** 1.4;
  for (let i = 0; i < arms; i++) {
    const a = (i * Math.PI * 2) / arms + (hash(i, seed) - 0.5) * 0.42;
    const len = (0.68 + 0.34 * hash(i + 17, seed)) * spread;
    const pts: Array<[number, number]> = [[0, 0]];
    for (let seg = 1; seg <= 3; seg++) {
      const f = (seg / 3) * len;
      const jitter = (hash(i * 7 + seg, seed) - 0.5) * 0.28;
      const ang = a + jitter;
      pts.push([Math.cos(ang) * radiusX * f, Math.sin(ang) * radiusY * f]);
    }
    const trace = () => {
      g.beginPath().moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.strokePath();
    };
    g.lineStyle(5.2, 0x160910, 0.78 * fade);
    trace();
    g.lineStyle(2.6, rimColor, (molten ? 0.92 : 0.62) * fade);
    trace();
    if (molten) {
      g.lineStyle(1.1, coreColor, Math.max(0, 1 - p * 1.45));
      trace();
    }
  }
}

// Faceted tumbling rock / stone shards under gravity.
function scatterRocks(
  scene: Phaser.Scene,
  x: number,
  y: number,
  count: number,
  spreadX: number,
  height: number,
  ms: number,
  palette: [number, number, number],
  seed: number,
  depth: number
) {
  const gfx = scene.add.graphics().setPosition(x, y).setDepth(depth);
  const rocks = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      vx: side * (0.25 + 0.85 * hash(i, seed)) * spreadX,
      vy: (0.45 + 0.65 * hash(i + 31, seed)) * height,
      dy0: (hash(i + 53, seed) - 0.5) * 20,
      size: 4.5 + hash(i + 71, seed) * 6.5,
      spin: (hash(i + 97, seed) - 0.5) * 14,
      tone: palette[i % palette.length],
    };
  });
  animateSpell(scene, ms, [gfx], (p) => {
    gfx.clear();
    const fade = 1 - Math.max(0, (p - 0.58) / 0.42) ** 1.3;
    for (const r of rocks) {
      const px = r.vx * out(p);
      // Bounce lightly once on the ground plane
      const rawY = r.dy0 - r.vy * (p * 2.2 - p * p * 2.55);
      const py = rawY > r.dy0 ? r.dy0 - Math.abs(rawY - r.dy0) * 0.25 : rawY;
      const rot = r.spin * p;
      const s = r.size * (1 - p * 0.25);
      const c = Math.cos(rot), sn = Math.sin(rot);
      const pt = (lx: number, ly: number): [number, number] => [px + lx * c - ly * sn, py + lx * sn + ly * c];
      const [x1, y1] = pt(-s, -s * 0.45);
      const [x2, y2] = pt(s * 0.25, -s * 0.85);
      const [x3, y3] = pt(s, s * 0.2);
      const [x4, y4] = pt(-s * 0.35, s * 0.72);
      gfx.fillStyle(0x160c14, 0.85 * fade);
      gfx.beginPath().moveTo(x1, y1 + 1.5).lineTo(x2, y2 + 1.5).lineTo(x3, y3 + 1.5).lineTo(x4, y4 + 1.5).closePath().fillPath();
      gfx.fillStyle(r.tone, 0.96 * fade);
      gfx.beginPath().moveTo(x1, y1).lineTo(x2, y2).lineTo(x3, y3).lineTo(x4, y4).closePath().fillPath();
      gfx.lineStyle(1, 0xfff1cf, 0.45 * fade).lineBetween(x1, y1, x2, y2);
    }
  });
}

function dustPuffs(
  scene: Phaser.Scene,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: number,
  ms: number,
  count: number,
  seed: number
) {
  const gfx = scene.add.graphics().setPosition(x, y).setDepth(y + 14);
  const puffs = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + hash(i, seed) * 0.4;
    return {
      dx: Math.cos(a) * radiusX * (0.55 + 0.45 * hash(i + 13, seed)),
      dy: Math.sin(a) * radiusY * (0.55 + 0.45 * hash(i + 29, seed)),
      lift: 14 + hash(i + 47, seed) * 24,
      r0: 10 + hash(i + 61, seed) * 10,
    };
  });
  animateSpell(scene, ms, [gfx], (p) => {
    gfx.clear();
    const expand = out(p);
    const fade = (1 - p) ** 1.45;
    for (const f of puffs) {
      const rx = f.r0 * (0.7 + 1.35 * expand);
      gfx.fillStyle(color, 0.34 * fade).fillEllipse(f.dx * expand, f.dy * expand - f.lift * expand, rx * 2, rx * 1.15);
    }
  });
}

export function showRockfallImpact(scene: Phaser.Scene, x: number, y: number, width: number, ms = 540): void {
  const seed = Math.round(x * 3 + y * 7);
  const boulder = scene.add.graphics().setPosition(x, y).setDepth(y + 26);
  const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
  let shattered = false;

  animateSpell(scene, ms, [boulder, fissures], (p) => {
    boulder.clear();
    fissures.clear();
    const hitP = 0.26;
    if (p < hitP) {
      const u = p / hitP;
      const dropY = -245 * (1 - u * u);
      const r = Math.max(18, width * 0.42);
      // Motion speed lines above the plunging rock
      boulder.lineStyle(3, 0xfff0cc, 0.45 * u);
      boulder.lineBetween(-r * 0.7, dropY - 12, -r * 0.7, dropY - 62);
      boulder.lineBetween(r * 0.65, dropY - 8, r * 0.65, dropY - 54);
      boulder.lineStyle(2, 0xcab8a4, 0.35 * u).lineBetween(0, dropY - 18, 0, dropY - 85);

      // Faceted falling ceiling masonry boulder
      const poly = [
        [-r * 0.95, dropY - r * 0.25],
        [-r * 0.42, dropY - r * 0.96],
        [r * 0.48, dropY - r * 0.85],
        [r * 1.02, dropY - r * 0.12],
        [r * 0.64, dropY + r * 0.78],
        [-r * 0.35, dropY + r * 0.88],
        [-r * 0.88, dropY + r * 0.4],
      ];
      boulder.fillStyle(0x52464f, 1).beginPath().moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) boulder.lineTo(poly[i][0], poly[i][1]);
      boulder.closePath().fillPath();
      // Lit upper facet
      boulder.fillStyle(0x9b8982, 0.95).fillTriangle(poly[0][0], poly[0][1], poly[1][0], poly[1][1], poly[2][0], poly[2][1]);
      boulder.fillStyle(0x7c6c6e, 0.95).fillTriangle(poly[0][0], poly[0][1], poly[2][0], poly[2][1], poly[3][0], poly[3][1]);
      boulder.lineStyle(2, 0x1a111a, 0.95).beginPath().moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) boulder.lineTo(poly[i][0], poly[i][1]);
      boulder.closePath().strokePath();
      boulder.lineStyle(1.4, 0xe8d9c8, 0.65).lineBetween(poly[1][0], poly[1][1], poly[2][0], poly[2][1]);
      return;
    }

    if (!shattered) {
      shattered = true;
      shockwave(scene, x, y, width * 1.45, width * 0.56, 0xd8b98b, 340);
      flare(scene, x, y - 6, 0xffe4aa, width * 1.35, 220, y + 27);
      scatterRocks(scene, x, y, 13, width * 1.35, 92, 460, [0x9c8b84, 0x6b5d64, 0xcab69b], seed, y + 25);
      dustPuffs(scene, x, y, width * 1.15, width * 0.45, 0xbca690, 420, 9, seed + 3);
    }
    drawFissures(fissures, 7, width * 1.12, width * 0.46, seed, (p - hitP) / (1 - hitP), 0x8f745c, 0xffe6b2, false);
  });
}

export function showBossImpact(scene: Phaser.Scene, ev: BossBurstEffect): void {
  const { kind, x, y, z = 0, facing = 1, scale = 1 } = ev;
  const seed = Math.round(x * 3 + y * 5);

  if (kind === 'ashvael_slash') return eclipseCut(scene, ev, seed);
  if (kind === 'carmilla_wave') return bloodCrescents(scene, ev, seed);
  if (kind === 'ignis_wave') return lavaEruption(scene, ev, seed);
  if (kind === 'ignis_orb') return furnaceSalvo(scene, ev, seed);

  if (kind === 'ossuary_wall') {
    const wall = fixtureSprite(scene, 'wall', x, y, 88, 138)?.setDepth(y + 9)
      .setOrigin(0.5, 1).setTint(0x90d8ff);
    if (wall) {
      const height = wall.scaleY;
      wall.scaleY = 0.08;
      animateSpell(scene, 1180, [wall], p => {
        wall.scaleY = height * out(Math.min(1, p * 11));
        wall.setAlpha(Math.min(1, (1 - p) * 4));
      });
    }
    shockwave(scene, x, y, 142, 39, 0x8bf6ff, 430);
    return showRockfallImpact(scene, x, y, 104);
  }

  if (kind === 'ossian_barrage' || kind === 'ossian_warp') {
    const warp = kind === 'ossian_warp';
    const { width, height } = warp ? ossianRift.warp : ossianRift.barrage;
    const cy = y - z, depth = y + 15, color = ev.color ?? 0x40eeff;
    if (warp) shockwave(scene, x, y, 106, 34, color, 360);
    // A single network event opens both sides of the teleport at the same instant.
    for (const dir of warp ? [1, -1] : [facing]) {
      const ox = warp ? x + dir * OSSIAN_SKULLS.warp.forward : x;
      const portal = scene.textures.exists(ossianArt.rift)
        ? scene.add.image(ox, cy, ossianArt.rift).setFlipX(dir < 0)
        : spellImage(scene, 'wave', ox, cy, 1, 1).setTint(color);
      portal.setDepth(depth);
      const glow = spellImage(scene, 'light', ox, cy, width * 2, height).setTint(color).setBlendMode(add).setDepth(depth);
      const sparks = scene.add.graphics().setPosition(ox, cy).setDepth(depth).setBlendMode(add);
      flare(scene, ox, cy, color, width * 2.1, 215, depth);
      const splinters = Array.from({ length: warp ? 10 : 17 }, (_, i) => ({
        dx: (0.5 + 1.6 * hash(i, seed)) * width * dir,
        dy: (hash(i + 23, seed) - 0.5) * height * 0.94,
        tint: i % 4 === 0 ? 0xffc452 : i % 2 ? color : 0xb8faff,
      }));
      animateSpell(scene, 385, [portal, glow, sparks], p => {
        const fade = 1 - p, e = out(p);
        // Snap open, then collapse into a thin vertical seam behind the moving skulls.
        const w = width * (1 + 0.4 * Math.sin(Math.PI * e)) * (1 - p * p);
        portal.setDisplaySize(w, height * (1 + 0.33 * e)).setAlpha(1 - p ** 1.6);
        glow.setAlpha(fade ** 2);
        sparks.clear();
        for (const { dx, dy, tint } of splinters) {
          const sx = dx * e, sy = dy * (0.22 + 0.78 * e);
          const reach = dx * fade * 0.27;
          sparks.fillStyle(tint, fade).fillTriangle(
            sx, sy, sx - reach, sy - fade * 1.8 - dy * fade * 0.15, sx - reach, sy + fade * 1.8 - dy * fade * 0.15
          );
        }
      });
    }
    return;
  }

  if (kind === 'lich_volley') {
    // One opening for the whole fan. Let the skulls pass in front of the fading seal.
    const cy = y - z, depth = y + 15;
    const color = ev.color ?? 0x39ffce;
    const seal = scene.textures.exists(lichArt.seal)
      ? scene.add.image(x, cy, lichArt.seal).setFlipX(facing < 0)
      : spellImage(scene, 'wave', x, cy, 1, 1).setTint(color);
    seal.setDepth(depth);
    const halo = spellImage(scene, 'light', x, cy, 1, 1).setTint(color).setBlendMode(add).setDepth(depth);
    const flash = spellImage(scene, 'star', x, cy, 1, 1).setBlendMode(add).setDepth(depth);
    const motes = scene.add.graphics().setPosition(x, cy).setDepth(depth).setBlendMode(add);
    const sparks = Array.from({ length: 22 }, (_, i) => {
      const a = (hash(i, seed) - 0.5) * 2.2;
      const r = (40 + 80 * hash(i + 27, seed)) * scale;
      return { dx: facing * Math.cos(a) * r, dy: Math.sin(a) * r * 0.66, tint: i % 3 ? color : 0xbffff3 };
    });
    animateSpell(scene, 420, [seal, halo, flash, motes], (p) => {
      const e = out(p), fade = 1 - p;
      const size = lichSealSize * scale * (1 + 0.45 * e);
      seal.setDisplaySize(size, size).setAlpha(fade ** 1.6);
      halo.setDisplaySize(size * 1.5, size * 1.25).setAlpha(fade ** 3);
      flash.setDisplaySize(size * 1.7, size * 0.65).setAlpha(fade ** 6);
      motes.clear();
      for (const { dx, dy, tint } of sparks) {
        const px = dx * e, py = dy * e - 24 * p * p;
        motes.lineStyle(1.5, tint, fade * 0.85)
          .lineBetween(px - dx * 0.23 * fade, py - dy * 0.23 * fade, px, py);
        motes.fillStyle(tint, fade).fillCircle(px, py, 1.7 * fade);
      }
    });
    return;
  }

  if (kind === 'eclipse_nova') {
    const color = ev.color ?? 0xff2458;
    const accent = ev.accent ?? 0xffc85c;
    const cy = y - z - ASHVAEL_SLASH.nova.height;
    const sun = (scene.textures.exists(ashvaelArt.eclipse)
      ? scene.add.image(x, cy, ashvaelArt.eclipse)
      : spellImage(scene, 'eclipse', x, cy, 40, 40)).setDepth(y + 28);
    const sigil = spellImage(scene, 'inferno', x, y, 60, 26).setDepth(y + 3).setBlendMode(add).setTint(color);
    const bloom = spellImage(scene, 'light', x, cy, 380, 320).setDepth(y + 27).setBlendMode(add).setTint(color);
    const shards = scene.add.graphics().setPosition(x, cy).setDepth(y + 29).setBlendMode(add);
    const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
    shockwave(scene, x, y, 225 * scale, 92 * scale, color, 560);
    shockwave(scene, x, cy, 205 * scale, 205 * scale, accent, 460);
    flare(scene, x, cy, accent, 107 * scale, 152, y + 30);

    const rays = Array.from({ length: 20 }, (_, i) => ({
      a: (i / 20) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.16,
      dist: (125 + 95 * hash(i + 19, seed)) * scale,
      w: 3.5 + 3.5 * hash(i + 41, seed),
    }));
    animateSpell(scene, 640, [sun, sigil, bloom, shards, fissures], (p) => {
      const burst = out(Math.min(1, p * 2.8));
      const fade = 1 - Math.max(0, (p - 0.28) / 0.72) ** 1.35;
      const sunSpan = 102 + 128 * burst * scale;
      sun.setDisplaySize(sunSpan, sunSpan).setAlpha(Math.max(0, 1 - p * 2.25));
      sigil.setDisplaySize((150 + 270 * burst) * scale, (62 + 112 * burst) * scale).setRotation(-p * 1.6).setAlpha(fade * 0.85);
      bloom.setAlpha((1 - p) ** 2 * 0.58).setDisplaySize(330 * (0.7 + 0.6 * burst), 270 * (0.7 + 0.6 * burst));
      shards.clear();
      for (const r of rays) {
        const d0 = r.dist * (0.14 + 0.62 * out(p));
        const d1 = r.dist * (0.34 + 0.88 * out(p));
        const c = Math.cos(r.a), s = Math.sin(r.a);
        const w = r.w * (1 - p);
        shards.fillStyle(color, 0.82 * (1 - p)).fillTriangle(
          c * d0 - s * w, s * d0 + c * w,
          c * d0 + s * w, s * d0 - c * w,
          c * d1, s * d1
        );
        shards.fillStyle(0xfff4d4, 0.95 * (1 - p) ** 1.4).fillTriangle(
          c * d0 - s * w * 0.4, s * d0 + c * w * 0.4,
          c * d0 + s * w * 0.4, s * d0 - c * w * 0.4,
          c * (d0 + (d1 - d0) * 0.82), s * (d0 + (d1 - d0) * 0.82)
        );
      }
      fissures.clear();
      drawFissures(fissures, 9, 175 * scale, 72 * scale, seed, p, color, accent, true);
    });
    return;
  }

  if (kind === 'teleport_burst') {
    const color = ev.color ?? 0xb84dff;
    const accent = ev.accent ?? 0xff3b78;
    const cy = y - z - 56;
    const rift = scene.add.graphics().setPosition(x, cy).setDepth(y + 24).setBlendMode(add);
    const sigil = spellImage(scene, 'storm', x, y, 1, 1).setDepth(y + 2).setTint(color).setBlendMode(add);
    flare(scene, x, cy, accent, 128 * scale, 260, y + 26);
    shockwave(scene, x, y, 96 * scale, 38 * scale, color, 340);
    const motes = Array.from({ length: 12 }, (_, i) => ({
      dx: (hash(i, seed) - 0.5) * 68 * scale,
      y0: (hash(i + 23, seed) - 0.5) * 110 * scale,
      lift: 34 + hash(i + 47, seed) * 48,
    }));
    animateSpell(scene, 360, [rift, sigil], (p) => {
      const open = Math.sin(Math.min(1, p * 1.45) * Math.PI);
      const fade = (1 - p) ** 1.3;
      const w = (10 + 38 * open) * scale;
      const h = (84 + 66 * out(p)) * scale;
      rift.clear();
      rift.fillStyle(color, 0.55 * fade).fillEllipse(0, 0, w * 1.9, h * 1.15);
      rift.fillStyle(accent, 0.72 * fade).fillEllipse(0, 0, w, h);
      rift.fillStyle(0xfff5ff, 0.92 * fade).fillEllipse(0, 0, Math.max(3, w * 0.28), h * 0.86);
      for (const m of motes) {
        rift.fillStyle(0xf8dcff, fade).fillCircle(m.dx * (1 + 0.5 * p), m.y0 - m.lift * p, 2.5 * (1 - p));
      }
      const sr = (72 + 54 * out(p)) * scale;
      sigil.setDisplaySize(sr * 2, sr * 0.78).setRotation(p * 2.1).setAlpha(fade * 0.78);
    });
    return;
  }

  if (kind === 'fist_slam') {
    const color = ev.color ?? 0xff5a18;
    const accent = ev.accent ?? 0xffe478;
    const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
    const slag = scene.add.graphics().setPosition(x, y).setDepth(y + 26).setBlendMode(add);
    shockwave(scene, x, y, 152 * scale, 60 * scale, color, 440);
    shockwave(scene, x, y - 8, 108 * scale, 44 * scale, accent, 300);
    flare(scene, x, y - 10, accent, 185 * scale, 320, y + 28);
    dustPuffs(scene, x, y, 118 * scale, 46 * scale, 0x8a6d62, 460, 10, seed);
    scatterRocks(scene, x, y, 10, 130 * scale, 96 * scale, 520, [0x6e595a, 0xa84624, 0xff8c2b], seed + 5, y + 24);

    const drops = Array.from({ length: 16 }, (_, i) => ({
      dx: (i % 2 ? 1 : -1) * (24 + hash(i, seed) * 112) * scale,
      dy: (48 + hash(i + 19, seed) * 84) * scale,
      r: 2.6 + hash(i + 37, seed) * 2.6,
    }));
    animateSpell(scene, 780, [fissures, slag], (p) => {
      fissures.clear();
      drawFissures(fissures, 8, 128 * scale, 52 * scale, seed, p, color, accent, true);
      slag.clear();
      const sp = Math.min(1, p * 1.65);
      if (sp < 1) {
        const fade = 1 - sp;
        for (const d of drops) {
          const px = d.dx * out(sp);
          const py = -d.dy * (sp * 2.1 - sp * sp * 2.25);
          slag.fillStyle(color, 0.72 * fade).fillCircle(px, py, d.r * 1.7 * fade);
          slag.fillStyle(accent, fade).fillCircle(px, py, d.r * fade);
        }
      }
    });
    return;
  }

  if (kind === 'tail_slam') {
    const color = ev.color ?? 0x38d8ff;
    const accent = ev.accent ?? 0xe8ffff;
    const sweep = spellImage(scene, color === 0xff4b1f ? 'rend' : 'slash', x + facing * 14, y - 30, 210 * scale, 125 * scale)
      .setDepth(y + 26)
      .setFlip(facing > 0, true);
    if (color !== 0xff4b1f) sweep.setBlendMode(add).setTint(color);
    const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
    shockwave(scene, x, y, 168 * scale, 66 * scale, color, 420);
    flare(scene, x + facing * 20, y - 14, accent, 175 * scale, 290, y + 28);
    dustPuffs(scene, x, y, 130 * scale, 48 * scale, 0x9aa6ba, 420, 9, seed);
    scatterRocks(scene, x, y, 11, 145 * scale, 88 * scale, 470, [0x7e7888, 0xb8b2be, color], seed + 9, y + 25);
    animateSpell(scene, 480, [sweep, fissures], (p) => {
      sweep.setAlpha(Math.max(0, 1 - p * 1.9))
        .setRotation(facing * (-0.38 + p * 0.92))
        .setPosition(x + facing * (14 + 34 * p), y - 30 + 18 * p);
      fissures.clear();
      drawFissures(fissures, 7, 132 * scale, 52 * scale, seed, p, color, accent, true);
    });
    return;
  }

  if (kind === 'blood_dive') {
    if (z > 0) bloodCrescents(scene, ev, seed);
    const color = ev.color ?? 0xd90f3f;
    const accent = ev.accent ?? 0xff94ae;
    const pool = scene.add.graphics().setPosition(x, y).setDepth(y + 1);
    const dropsGfx = scene.add.graphics().setPosition(x, y).setDepth(y + 26);
    shockwave(scene, x, y, 156 * scale, 62 * scale, color, 460);
    flare(scene, x, y - 14, accent, z > 0 ? 88 : 162 * scale, 300, y + 27);
    const droplets = Array.from({ length: 18 }, (_, i) => ({
      dx: (i % 2 ? 1 : -1) * (18 + hash(i, seed) * 124) * scale,
      dy: (44 + hash(i + 23, seed) * 96) * scale,
      r: 3 + hash(i + 41, seed) * 3.8,
      alt: i % 3 === 0,
    }));
    animateSpell(scene, 560, [pool, dropsGfx], (p) => {
      const spread = out(Math.min(1, p * 2.6));
      const poolFade = 1 - Math.max(0, (p - 0.32) / 0.68) ** 1.3;
      pool.clear();
      pool.fillStyle(0x3a0518, 0.56 * poolFade).fillEllipse(0, 0, 210 * spread * scale, 82 * spread * scale);
      pool.fillStyle(color, 0.46 * poolFade).fillEllipse(0, 0, 168 * spread * scale, 64 * spread * scale);
      pool.lineStyle(2.4, accent, 0.72 * poolFade).strokeEllipse(0, 0, 194 * spread * scale, 76 * spread * scale);
      dropsGfx.clear();
      const fade = (1 - p) ** 1.15;
      for (const d of droplets) {
        const px = d.dx * out(p);
        const py = -d.dy * (p * 2.15 - p * p * 2.35);
        const vx = d.dx * (1 - p) * 0.08;
        const vy = -d.dy * (2.15 - 4.7 * p) * 0.04;
        const hue = d.alt ? accent : color;
        dropsGfx.fillStyle(hue, 0.92 * fade).fillCircle(px, py, d.r * (1 - 0.4 * p));
        dropsGfx.lineStyle(d.r * 0.9 * (1 - 0.4 * p), hue, 0.72 * fade).lineBetween(px, py, px - vx, py - vy);
      }
    });
    return;
  }

  if (kind === 'stone_shatter') {
    const color = ev.color ?? 0xff3b68;
    const accent = ev.accent ?? 0xfff0b8;
    shockwave(scene, x, y, 136 * scale, 54 * scale, color, 400);
    shockwave(scene, x, y - 48, 122 * scale, 122 * scale, accent, 320);
    flare(scene, x, y - 48, accent, 165 * scale, 280, y + 28);
    dustPuffs(scene, x, y, 110 * scale, 42 * scale, 0x9fa0ae, 440, 9, seed);
    scatterRocks(scene, x, y - 34, 16, 148 * scale, 112 * scale, 560, [0x9ea0b0, 0x676578, 0xd4d2de], seed, y + 26);
    return;
  }

  if (kind === 'roar_wave') {
    const color = ev.color ?? 0xff4785;
    const accent = ev.accent ?? 0xffd888;
    const cy = y - z - 48;
    const rings = [0, 1, 2].map((i) =>
      spellImage(scene, 'wave', x, cy, 1, 1)
        .setDepth(y + 25 + i)
        .setBlendMode(add)
        .setTint(i === 1 ? accent : color)
    );
    const lines = scene.add.graphics().setPosition(x, cy).setDepth(y + 28).setBlendMode(add);
    shockwave(scene, x, y, 178 * scale, 70 * scale, color, 440);
    flare(scene, x, cy, accent, 170 * scale, 280, y + 29);
    dustPuffs(scene, x, y, 138 * scale, 52 * scale, 0xb896a8, 420, 8, seed);
    const streaks = Array.from({ length: 14 }, (_, i) => ({
      a: (i / 14) * Math.PI * 2 + hash(i, seed) * 0.2,
      len: (105 + 75 * hash(i + 29, seed)) * scale,
    }));
    animateSpell(scene, 500, [...rings, lines], (p) => {
      rings.forEach((ring, i) => {
        const u = Math.max(0, Math.min(1, (p - i * 0.14) / (1 - i * 0.14)));
        const r = (42 + 245 * out(u)) * scale;
        ring.setDisplaySize(r, r * 0.86).setRotation((i % 2 ? 1 : -1) * u * 1.1).setAlpha(u > 0 ? (1 - u) ** 1.4 : 0);
      });
      lines.clear();
      const fade = (1 - p) ** 1.3;
      for (const s of streaks) {
        const d0 = s.len * (0.2 + 0.55 * out(p));
        const d1 = s.len * (0.45 + 0.85 * out(p));
        const c = Math.cos(s.a), sn = Math.sin(s.a);
        lines.lineStyle(3.2, color, 0.58 * fade).lineBetween(c * d0, sn * d0 * 0.72, c * d1, sn * d1 * 0.72);
        lines.lineStyle(1.3, 0xfff7dc, 0.92 * fade).lineBetween(c * d0, sn * d0 * 0.72, c * d1, sn * d1 * 0.72);
      }
    });
    return;
  }

  if (kind === 'earth_slam') {
    const color = ev.color ?? 0xff9a36;
    const accent = ev.accent ?? 0xffe494;
    const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
    shockwave(scene, x, y, 144 * scale, 56 * scale, color, 390);
    flare(scene, x, y - 8, accent, 152 * scale, 260, y + 26);
    dustPuffs(scene, x, y, 122 * scale, 46 * scale, 0xb8a08a, 440, 9, seed);
    scatterRocks(scene, x, y, 12, 134 * scale, 88 * scale, 500, [0x9c887a, 0x695954, 0xd4bc9e], seed, y + 25);
    animateSpell(scene, 620, [fissures], (p) => {
      fissures.clear();
      drawFissures(fissures, 7, 120 * scale, 48 * scale, seed, p, color, accent, false);
    });
    return;
  }

  if (kind === 'flame_jet') {
    const color = ev.color ?? 0xff5a18;
    const accent = ev.accent ?? 0xffe678;
    const cy = y - z;
    const jet = scene.add.graphics().setPosition(x, cy).setDepth(y + 26).setBlendMode(add);
    flare(scene, x + facing * 12, cy, accent, 96 * scale, 210, y + 27);
    const tongues = Array.from({ length: 7 }, (_, i) => ({
      spread: ((i - 3) / 3) * 24 * scale,
      reach: (92 + hash(i, seed) * 62) * scale,
      width: (9 + hash(i + 17, seed) * 10) * scale,
    }));
    animateSpell(scene, 300, [jet], (p) => {
      const surge = out(Math.min(1, p * 2.8));
      const fade = (1 - p) ** 1.3;
      jet.clear();
      for (const tg of tongues) {
        const len = tg.reach * surge;
        const tipX = facing * len;
        const tipY = tg.spread * surge - 8 * p;
        const w = tg.width * (1 - p * 0.45);
        jet.fillStyle(color, 0.56 * fade).fillTriangle(0, -w * 0.35, 0, w * 0.35, tipX, tipY - w * 0.7);
        jet.fillStyle(color, 0.56 * fade).fillTriangle(0, -w * 0.35, 0, w * 0.35, tipX, tipY + w * 0.7);
        jet.fillStyle(accent, 0.85 * fade).fillTriangle(0, -w * 0.18, 0, w * 0.18, tipX * 0.76, tipY * 0.76);
      }
      jet.fillStyle(0xfffbe0, 0.9 * fade).fillEllipse(facing * 26 * surge, 0, 56 * surge, 18 * (1 - p * 0.5));
    });
  }
}
