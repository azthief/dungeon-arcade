import Phaser from 'phaser';
import type { ProjectileKind } from '../../entities/Projectile';
import type { EnemySlashStyle } from '../../entities/Enemy';
import type { ClassId, WeaponId } from '../../types/game';
import { getWeapon } from '../../data/weapons';
import { getClassSkill } from '../../data/skills';
import { spellImage } from './SpellArt';
import { animateSpell, bladeLight, flare, shockwave } from './SpellEffects';
import { boltPath } from './Bolt';
import { sealSize, sealTexture } from './CultistEye';
import { burstTexture, webTexture } from './MagmaWeb';
import { houndArt, houndJaw } from './HoundOrb';
import { trapArt } from './TrapArrow';
import { TRAP_ARROW } from '../../systems/TrapAndThief';
import { HOUND_ORB, MAGMA_WEB } from '../../systems/EnemyTactics';

const add = Phaser.BlendModes?.ADD ?? 1;
const out = (v: number) => 1 - (1 - v) ** 3;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const degToRad = (deg: number) => (deg * Math.PI) / 180;

function hash(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export type EyeLaunch = { t: 'eye_launch'; x: number; gy: number; z: number; facing: 1 | -1 };

// The seal stays at the hand as the eye leaves it. Everything is behind
// the missile, including the first frame of the flash at point-blank range.
export function showEyeLaunch(scene: Phaser.Scene, { x, gy, z, facing }: EyeLaunch) {
  const y = gy - z;
  const depth = gy + 11;
  const seal = scene.textures.exists(sealTexture)
    ? scene.add.image(x, y, sealTexture).setFlipX(facing < 0)
    : spellImage(scene, 'wave', x, y, sealSize, sealSize).setTint(0xff401b);
  seal.setDepth(depth);
  const glow = spellImage(scene, 'light', x, y, 138, 112).setTint(0xff1331).setDepth(depth).setBlendMode(add);
  const flash = spellImage(scene, 'star', x, y, 1, 1).setDepth(depth).setBlendMode(add);
  const embers = scene.add.graphics().setPosition(x, y).setDepth(depth).setBlendMode(add);
  const rays = Array.from({ length: 16 }, (_, i) => {
    const angle = (i % 2 ? -1 : 1) * (0.12 + hash(i, 5) * 1.23);
    const reach = 54 + hash(i, 1) * 46;
    return { dx: facing * Math.cos(angle) * reach, dy: Math.sin(angle) * reach * 0.84 };
  });
  animateSpell(scene, 320, [seal, glow, flash, embers], (p) => {
    const e = out(p);
    const fade = 1 - p;
    const size = sealSize + 45 * e;
    seal.setDisplaySize(size, size).setRotation(facing * 0.65 * e).setAlpha(fade ** 2);
    glow.setAlpha(fade ** 3);
    flash.setDisplaySize(132 + 90 * e, 39 * fade).setAlpha(fade ** 4).setX(x + facing * 17 * e);
    embers.clear();
    const head = 0.28 + 0.72 * e;
    const tail = head - 0.26 * fade;
    const lift = p * p * 10;
    for (const { dx, dy } of rays) {
      embers.lineStyle(3 * fade, 0xff491b, fade)
        .lineBetween(dx * tail, dy * tail - lift, dx * head, dy * head - lift);
      embers.fillStyle(0xffea91, fade).fillCircle(dx * head, dy * head - lift, 1.9 * fade);
    }
  });
}

export type HoundLaunch = { t: 'hound_launch'; x: number; gy: number; facing: 1 | -1 };

export function showHoundLaunch(scene: Phaser.Scene, { x, gy, facing }: HoundLaunch) {
  const jaw = x + facing * (houndJaw - HOUND_ORB.forward);
  const y = gy - HOUND_ORB.height;
  const depth = gy + 11;
  const light = spellImage(scene, 'light', jaw, y, 138, 96).setTint(0xff630c).setDepth(depth).setBlendMode(add);
  const jet = scene.textures.exists(houndArt.burst)
    ? scene.add.image(jaw, y, houndArt.burst).setOrigin(0.1, 0.52)
    : spellImage(scene, 'star', jaw, y, 1, 1).setOrigin(0.1, 0.5).setTint(0xffb331);
  jet.setDepth(depth);
  const sparks = scene.add.graphics().setPosition(jaw, y).setDepth(depth).setBlendMode(add);
  const drops = Array.from({ length: 16 }, (_, i) => ({
    dx: facing * (26 + hash(i, x) * 83),
    dy: (i % 3 ? -1 : 1) * (16 + hash(i, gy) * 56),
    size: 1.1 + hash(i, 9) * 1.6,
  }));
  animateSpell(scene, 360, [light, jet, sparks], (p) => {
    // A brief jet at release gives way to the slower arc of the droplets.
    const t = Math.min(1, p * 1.65);
    light.setAlpha((1 - t) ** 2);
    jet.setDisplaySize(facing * (52 + 72 * out(t)), 34 + 51 * out(t)).setAlpha(1 - t ** 1.3);
    sparks.clear();
    const tail = Math.max(0, p - 0.09);
    for (const { dx, dy, size } of drops) {
      const u = dx * p;
      const v = dy * p + 52 * p * p;
      if (v >= HOUND_ORB.height) continue;
      sparks.lineStyle(size, 0xff560a, 1 - p).lineBetween(dx * tail, dy * tail + 52 * tail * tail, u, v);
      sparks.fillStyle(0xffed8e, 1 - p).fillCircle(u, v, size * (1 - p));
    }
  });
}

export type TrapVolley = { t: 'trap_volley'; x: number; gy: number };

// One snap of the mechanism drives both outlets. Keep the smoke behind
// the bolts, with a brief bright flash and slower, falling metal sparks.
export function showTrapVolley(scene: Phaser.Scene, { x, gy }: TrapVolley) {
  const y = gy - TRAP_ARROW.height;
  const depth = gy + 11;
  const jets = [-1, 1].map(dir => {
    const outlet = x + dir * TRAP_ARROW.offset;
    const jet = scene.textures.exists(trapArt.burst)
      ? scene.add.image(outlet, y, trapArt.burst).setOrigin(0.15, 0.52)
      : spellImage(scene, 'star', outlet, y, 1, 1).setOrigin(0.15, 0.5);
    jet.setDepth(depth);
    const flash = spellImage(scene, 'star', outlet, y, 1, 1).setTint(0xffdb9c).setDepth(depth).setBlendMode(add);
    return { dir, jet, flash };
  });
  const sparks = scene.add.graphics().setPosition(x, y).setDepth(depth).setBlendMode(add);
  const chips = Array.from({ length: 26 }, (_, i) => ({
    dir: i % 2 ? 1 : -1,
    dx: 38 + 95 * hash(i, x),
    dy: -64 + 86 * hash(i, gy),
    color: i % 3 ? 0xffac48 : 0xf0fcff,
  }));
  animateSpell(scene, 340, [sparks, ...jets.flatMap(({ jet, flash }) => [jet, flash])], p => {
    const spread = out(p);
    const glare = Math.max(0, 1 - p * 2.7);
    for (const { dir, jet, flash } of jets) {
      jet.setDisplaySize(dir * (71 + 86 * spread), 40 + 54 * spread)
        .setY(y - 9 * p * p).setAlpha(1 - p);
      flash.setDisplaySize(48 + 62 * spread, 36 * glare).setAlpha(glare ** 2);
    }
    sparks.clear();
    const tail = Math.max(0, p - 0.12 * (1 - p));
    for (const { dir, dx, dy, color } of chips) {
      const sx = dir * (TRAP_ARROW.offset + dx * p);
      const sy = dy * p + 48 * p * p;
      if (sy >= TRAP_ARROW.height) continue;
      sparks.lineStyle(1.6, color, 1 - p)
        .lineBetween(dir * (TRAP_ARROW.offset + dx * tail), dy * tail + 48 * tail * tail, sx, sy);
      sparks.fillStyle(0xfff5cf, 1 - p).fillCircle(sx, sy, 1.4 * (1 - p));
    }
  });
}

export type WebLaunch = { t: 'web_launch'; x: number; gy: number; facing: 1 | -1; spread: number };

// One spray at the fangs for both nets. The molten droplets are faster
// than the silk initially, then fall back under gravity.
export function showWebLaunch(scene: Phaser.Scene, { x, gy, facing, spread }: WebLaunch) {
  const y = gy - MAGMA_WEB.height;
  const depth = gy + 9;
  const light = spellImage(scene, 'light', x, y, 104, 84).setDepth(depth).setTint(0xff6b0c).setBlendMode(add);
  const spray = scene.textures.exists(burstTexture)
    ? scene.add.image(x, y, burstTexture).setOrigin(0.145, 0.5)
    : spellImage(scene, 'star', x, y, 1, 1).setOrigin(0.15, 0.5);
  spray.setDepth(depth).setRotation(-facing * 0.88);
  const drops = scene.add.graphics().setPosition(x, y).setDepth(depth + 1).setBlendMode(add);
  const beads = Array.from({ length: 17 }, (_, i) => {
    const a = -0.81 + (hash(i, x) - 0.5) * (1.1 + spread / 70);
    const v = 50 + 76 * hash(i, gy);
    return { dx: facing * v * Math.cos(a), dy: v * Math.sin(a), radius: 1.2 + 1.5 * hash(i, 4) };
  });
  animateSpell(scene, 350, [light, spray, drops], (p) => {
    const e = out(p);
    light.setAlpha((1 - p) ** 4);
    spray.setDisplaySize(facing * (44 + 90 * e), (18 + 0.6 * spread) * (0.65 + e))
      .setAlpha((1 - p) ** 2);
    drops.clear();
    const t = Math.max(0, p - 0.08);
    for (const { dx, dy, radius } of beads) {
      const u = dx * p;
      const v = dy * p + 72 * p * p;
      drops.lineStyle(radius, 0xff7711, 1 - p).lineBetween(dx * t, dy * t + 72 * t * t, u, v);
      drops.fillStyle(0xffef9d, 1 - p).fillCircle(u, v, radius * (1 - p));
    }
  });
}

// Preserve the cord and weights from frame zero of the HiDPI flight atlas.
function webImprint(scene: Phaser.Scene, x: number, y: number) {
  if (scene.textures.exists('fx_missile_magma_web')) {
    return scene.add.image(x, y, 'fx_missile_magma_web', 0).setScale(0.5);
  }
  const image = scene.textures.exists(webTexture)
    ? scene.add.image(x, y, webTexture)
    : spellImage(scene, 'wave', x, y, 1, 1).setTint(0xffab32);
  return image.setDisplaySize(MAGMA_WEB.diameter, MAGMA_WEB.diameter);
}

// A missed net hits the floor once. This short-lived imprint is cosmetic.
export function showWebLanding(scene: Phaser.Scene, x: number, gy: number, burning = false) {
  const silk = webImprint(scene, x, gy).setDepth(burning ? gy + 12 : gy - 1);
  const scale = silk.scaleX;
  const glow = spellImage(scene, 'light', x, gy, 134, 52).setDepth(gy - 2).setBlendMode(add).setTint(0xff540e);
  const flecks = scene.add.graphics().setPosition(x, gy).setDepth(gy + 1).setBlendMode(add);
  animateSpell(scene, 460, [silk, glow, flecks], (p) => {
    if (burning) {
      // Contract the cords to a glowing knot and carry the loose ends upward.
      const radius = scale * (1 - p * p);
      silk.setTint(p < 0.25 ? 0xffefab : 0xff6c20).setY(gy - 12 - p * 30)
        .setScale(radius, radius * (0.38 + p * 0.6)).setAlpha(1 - p);
      glow.setAlpha((1 - p) ** 2);
      flecks.clear().setDepth(gy + 14);
      for (let i = 0; i < 18; i++) {
        const fx = (i % 2 ? 1 : -1) * (12 + hash(i, x) * 38) + 7 * Math.sin(i + p * 8);
        const fy = -12 - p * (36 + 50 * hash(i, gy));
        flecks.lineStyle(2 - p, i % 2 ? 0xff8e19 : 0xffed88, 1 - p)
          .lineBetween(fx, fy, fx - 4 * Math.sin(i + p * 8), fy + 18 * (1 - p));
      }
      return;
    }
    const size = scale * (1 + 0.18 * Math.sin(Math.min(1, p * 2) * Math.PI));
    silk.setScale(size, size * 0.38).setAlpha(1 - p * p);
    glow.setAlpha((1 - p) ** 2);
    flecks.clear();
    const hop = Math.max(0, 1 - (p * 3 - 1) ** 2);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 19 + out(p) * (22 + 20 * hash(i, x));
      flecks.fillStyle(i % 2 ? 0xff7024 : 0xffefad, 1 - p)
        .fillCircle(r * Math.cos(a), r * 0.34 * Math.sin(a) - hop * (5 + 18 * hash(i, gy)), 1.8 - p);
    }
  });
}

// High-speed directional glowing sparks replacing the legacy 6×6 fx_spark pixel cross.
export function showHitSparks(scene: Phaser.Scene, x: number, y: number, color = 0xffe08a, count = 8): void {
  const n = Math.max(3, Math.min(26, count));
  const seed = Math.round(x * 7 + y * 13 + color * 0.001);
  const gfx = scene.add.graphics().setPosition(x, y).setDepth(5102).setBlendMode(add);
  const bloom = spellImage(scene, 'light', x, y, 36 + n * 2.4, 36 + n * 2.4)
    .setDepth(5101)
    .setTint(color)
    .setBlendMode(add);
  const particles = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.65;
    const dist = 28 + hash(i + 19, seed) * (42 + n * 1.6);
    return {
      dx: Math.cos(a) * dist,
      dy: Math.sin(a) * dist,
      grav: 18 + hash(i + 37, seed) * 34,
      w: 1.6 + hash(i + 53, seed) * 1.8,
      tail: 0.16 + hash(i + 71, seed) * 0.16,
      hot: i % 3 === 0,
    };
  });
  animateSpell(scene, 250 + Math.min(110, n * 6), [gfx, bloom], (p) => {
    const fade = (1 - p) ** 1.25;
    const grow = out(p);
    bloom.setAlpha(0.62 * (1 - p) ** 2.2).setScale(0.7 + 0.5 * grow);
    gfx.clear();
    for (const s of particles) {
      const u0 = Math.max(0, p - s.tail * (1 - p * 0.45));
      const x1 = s.dx * grow;
      const y1 = s.dy * grow + s.grav * p * p;
      const x0 = s.dx * out(u0);
      const y0 = s.dy * out(u0) + s.grav * u0 * u0;
      gfx.lineStyle(s.w * 2.2 * fade, color, 0.46 * fade).lineBetween(x0, y0, x1, y1);
      gfx.lineStyle(s.w * fade, s.hot ? 0xffffff : 0xfff6d6, 0.96 * fade).lineBetween(
        x0 + (x1 - x0) * 0.35,
        y0 + (y1 - y0) * 0.35,
        x1,
        y1
      );
      if (s.hot && p < 0.72) {
        gfx.fillStyle(0xffffff, fade).fillCircle(x1, y1, s.w * 0.75 * fade);
      }
    }
  });
}

// Soft layered dust wisps for slides and backhops instead of flat solid circles.
export function showDustWisps(
  scene: Phaser.Scene,
  x: number,
  groundY: number,
  dir: 1 | -1,
  count = 5,
  sparks = true
): void {
  const seed = Math.round(x * 5 + groundY * 11);
  const gfx = scene.add.graphics().setPosition(x, groundY).setDepth(groundY + 7);
  const sparkGfx = sparks ? scene.add.graphics().setPosition(x, groundY).setDepth(groundY + 14).setBlendMode(add) : null;
  const puffs = Array.from({ length: count }, (_, i) => ({
    x0: (hash(i, seed) - 0.5) * 14,
    y0: -3 - hash(i + 11, seed) * 6,
    dx: -dir * (24 + hash(i + 23, seed) * 30),
    dy: -(10 + hash(i + 37, seed) * 18),
    rx: 6 + hash(i + 49, seed) * 6,
    ry: 4 + hash(i + 61, seed) * 3.5,
  }));
  const layers: Phaser.GameObjects.GameObject[] = sparkGfx ? [gfx, sparkGfx] : [gfx];
  animateSpell(scene, 280, layers, (p) => {
    const e = out(p);
    const fade = (1 - p) ** 1.4;
    gfx.clear();
    for (const f of puffs) {
      const px = f.x0 + f.dx * e;
      const py = f.y0 + f.dy * e;
      const s = 0.75 + 1.25 * e;
      gfx.fillStyle(0xdfd1c2, 0.36 * fade).fillEllipse(px, py, f.rx * 2 * s, f.ry * 2 * s);
      gfx.fillStyle(0xf5ece2, 0.24 * fade).fillEllipse(px + dir * 2, py - 1.5, f.rx * 1.25 * s, f.ry * 1.2 * s);
    }
    if (sparkGfx) {
      sparkGfx.clear();
      for (let i = 0; i < 4; i++) {
        const sx = dir * 8 - dir * (22 + i * 9) * e;
        const sy = -3 - (10 + (i % 2) * 8) * Math.sin(p * Math.PI);
        sparkGfx.lineStyle(2.2, 0xffbe55, 0.65 * fade).lineBetween(sx, sy, sx + dir * 8 * fade, sy + 2);
        sparkGfx.lineStyle(1, 0xfff6cf, fade).lineBetween(sx, sy, sx + dir * 5 * fade, sy + 1);
      }
    }
  });
}

// Tailored elemental impact bursts for projectiles hitting targets or walls.
export function showProjectileImpact(
  scene: Phaser.Scene,
  kind: ProjectileKind,
  x: number,
  y: number,
  poison = false
): void {
  const seed = Math.round(x * 3 + y * 9);
  if (kind === 'storm_bolt' || kind === 'silver_bolt') {
    const storm = kind === 'storm_bolt';
    const outer = storm ? 0x269eff : 0x38d8ff;
    flare(scene, x, y, 0xe8ffff, storm ? 96 : 64, 210, 5106);
    if (storm) shockwave(scene, x, y, 64, 64, outer, 260);
    const arcGfx = scene.add.graphics().setPosition(x, y).setDepth(5105).setBlendMode(add);
    const branches = storm ? 6 : 3;
    const rays = Array.from({ length: branches }, (_, i) => {
      const a = (i / branches) * Math.PI * 2 + hash(i, seed) * 0.5;
      const len = (storm ? 48 : 30) + hash(i + 17, seed) * (storm ? 32 : 16);
      return boltPath([0, 0], [Math.cos(a) * len, Math.sin(a) * len], seed + i * 79);
    });
    animateSpell(scene, 240, [arcGfx], (p) => {
      const fade = (1 - p) ** 1.3;
      arcGfx.clear();
      for (const pts of rays) {
        const trace = () => {
          arcGfx.beginPath().moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) arcGfx.lineTo(pts[k][0], pts[k][1]);
          arcGfx.strokePath();
        };
        arcGfx.lineStyle(4.2, outer, 0.45 * fade);
        trace();
        arcGfx.lineStyle(1.4, 0xf2ffff, 0.96 * fade);
        trace();
      }
    });
    showHitSparks(scene, x, y, outer, storm ? 10 : 6);
    return;
  }

  if (kind === 'magma_orb' || kind === 'lava_wave' || kind === 'boss_shockwave') {
    const color = kind === 'boss_shockwave' ? 0xff8c22 : 0xff4c12;
    flare(scene, x, y, 0xffe87a, 112, 240, 5106);
    shockwave(scene, x, y, 76, 76, color, 290);
    const gfx = scene.add.graphics().setPosition(x, y).setDepth(5104).setBlendMode(add);
    const plumes = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + hash(i, seed) * 0.35;
      return { a, dist: 34 + hash(i + 19, seed) * 36, r: 9 + hash(i + 37, seed) * 8 };
    });
    animateSpell(scene, 310, [gfx], (p) => {
      const e = out(p);
      const fade = (1 - p) ** 1.35;
      gfx.clear();
      for (const pl of plumes) {
        const px = Math.cos(pl.a) * pl.dist * e;
        const py = Math.sin(pl.a) * pl.dist * e - 12 * p;
        const r = pl.r * (1.2 - 0.55 * p);
        gfx.fillStyle(color, 0.55 * fade).fillCircle(px, py, r);
        gfx.fillStyle(0xffe885, 0.8 * fade).fillCircle(px * 0.72, py * 0.72, r * 0.52);
      }
    });
    showHitSparks(scene, x, y, 0xff9a36, 11);
    return;
  }

  if (kind === 'magma_web' && !poison) {
    const net = webImprint(scene, x, y).setDepth(5105);
    const scale = net.scaleX;
    animateSpell(scene, 320, [net], p => {
      const tension = 1 + 0.25 * Math.sin(Math.PI * 2 * p) - 0.22 * p;
      net.setScale(scale * tension, scale * (1 - 0.42 * p)).setAlpha(1 - p ** 2);
    });
    showHitSparks(scene, x, y, 0xff8515, 10);
    return;
  }

  if (kind === 'magma_web') {
    const color = 0x6eff42;
    const hot = 0xeaff9e;
    flare(scene, x, y, hot, 82, 220, 5106);
    const gfx = scene.add.graphics().setPosition(x, y).setDepth(5105);
    const strands = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + hash(i, seed) * 0.4;
      return { a, len: 28 + hash(i + 29, seed) * 32 };
    });
    animateSpell(scene, 320, [gfx], (p) => {
      const e = out(p);
      const fade = (1 - p) ** 1.3;
      gfx.clear();
      gfx.lineStyle(2.8, color, 0.78 * fade).strokeEllipse(0, 0, 52 * e, 36 * e);
      gfx.lineStyle(1.3, hot, 0.9 * fade).strokeEllipse(0, 0, 30 * e, 21 * e);
      for (const st of strands) {
        const ex = Math.cos(st.a) * st.len * e;
        const ey = Math.sin(st.a) * st.len * e;
        gfx.lineStyle(2.2, color, 0.8 * fade).lineBetween(0, 0, ex, ey);
        gfx.fillStyle(hot, 0.92 * fade).fillCircle(ex, ey, 3.2 * (1 - p * 0.4));
      }
    });
    showHitSparks(scene, x, y, color, 8);
    return;
  }

  if (kind === 'blood_wave' || kind === 'eclipse_slash') {
    const eclipse = kind === 'eclipse_slash';
    const color = eclipse ? 0xd91c6e : 0xe61442;
    const accent = eclipse ? 0xc56bff : 0xff94a8;
    flare(scene, x, y, accent, 104, 230, 5106);
    shockwave(scene, x, y, 72, 72, color, 260);
    const gfx = scene.add.graphics().setPosition(x, y).setDepth(5105).setBlendMode(add);
    animateSpell(scene, 260, [gfx], (p) => {
      const e = out(p);
      const fade = (1 - p) ** 1.3;
      gfx.clear();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35 + p * 0.4;
        const d0 = 10 + 26 * e;
        const d1 = 28 + 48 * e;
        const c = Math.cos(a), s = Math.sin(a);
        const w = 5 * (1 - p);
        gfx.fillStyle(i % 2 ? color : accent, 0.85 * fade).fillTriangle(
          c * d0 - s * w, s * d0 + c * w,
          c * d0 + s * w, s * d0 - c * w,
          c * d1, s * d1
        );
      }
    });
    showHitSparks(scene, x, y, color, 10);
    return;
  }

  if (kind === 'cursed_coin') {
    flare(scene, x, y, 0xffe878, 86, 220, 5106);
    shockwave(scene, x, y, 54, 54, 0xffba22, 240);
    showHitSparks(scene, x, y, 0xffe066, 9);
    showHitSparks(scene, x, y, 0x58ffe0, 4);
    return;
  }

  if (kind === 'soul_orb' || kind === 'cultist_soul' || kind === 'cultist_orb' || kind === 'holy_orb') {
    const color = kind === 'cultist_orb' ? 0xff2864 : kind === 'holy_orb' ? 0xd080ff : 0x24f0e8;
    flare(scene, x, y, 0xf2ffff, 92, 230, 5106);
    shockwave(scene, x, y, 64, 64, color, 280);
    showHitSparks(scene, x, y, color, 9);
    return;
  }

  // Physical thrown projectiles (dagger, trap_arrow)
  const color = kind === 'trap_arrow' ? 0xff5a6e : 0xa8ecff;
  flare(scene, x, y, color, 58, 190, 5106);
  showHitSparks(scene, x, y, color, 7);
}

function drawTaperedCrescentLocal(
  gfx: Phaser.GameObjects.Graphics,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  maxThickness: number,
  fillColor: number,
  alpha: number,
  segments = 18
): void {
  const outerPts: Array<{ x: number; y: number }> = [];
  const innerPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = lerp(startRad, endRad, t);
    const taper = Math.sin(t * Math.PI);
    const thick = maxThickness * Math.pow(taper, 0.72);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    outerPts.push({ x: cos * rx, y: sin * ry });
    innerPts.push({
      x: cos * Math.max(4, rx - thick),
      y: sin * Math.max(4, ry - thick * 0.85),
    });
  }
  gfx.fillStyle(fillColor, alpha);
  gfx.beginPath();
  gfx.moveTo(outerPts[0].x, outerPts[0].y);
  for (let i = 1; i < outerPts.length; i++) gfx.lineTo(outerPts[i].x, outerPts[i].y);
  for (let i = innerPts.length - 1; i >= 0; i--) gfx.lineTo(innerPts[i].x, innerPts[i].y);
  gfx.closePath();
  gfx.fillPath();
}

// Upgraded player weapon slash with real pivot swing-rotation, outward expansion,
// additive layered glow, speed filaments, and irregular Bolt.ts storm arcs.
export function showWeaponSlash(
  scene: Phaser.Scene,
  x: number,
  groundY: number,
  z: number,
  facing: 1 | -1,
  weaponId: WeaponId,
  style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher',
  classId: ClassId
): void {
  const w = getWeapon(weaponId, classId);
  const cx = x + facing * (style === 'stun' ? 44 : style === 'thrust' ? 52 : 34);
  const cy = groundY - z - 38;
  const originX = x + facing * 12;
  const originY = cy;

  const stunSk = style === 'stun' ? getClassSkill(classId, 'stun_strike') : null;
  const launchSk = style === 'launcher' ? getClassSkill(classId, 'rising_launcher') : null;

  const weaponOuter =
    weaponId === 'iron_default'
      ? 0xcadcf2
      : weaponId === 'crimson_flame'
        ? 0xff5a1f
        : weaponId === 'silver_storm'
          ? 0x3ae8ff
          : weaponId === 'dawn_legend'
            ? 0xffcf4a
            : 0xff1e5c;
  const weaponGlow =
    weaponId === 'iron_default'
      ? 0x7a9cc8
      : weaponId === 'crimson_flame'
        ? 0xff9b28
        : weaponId === 'silver_storm'
          ? 0x7ef2ff
          : weaponId === 'dawn_legend'
            ? 0xffef9e
            : 0xb84dff;
  const weaponCore =
    weaponId === 'iron_default'
      ? 0xffffff
      : weaponId === 'crimson_flame'
        ? 0xfff0a3
        : weaponId === 'silver_storm'
          ? 0xf2feff
          : 0xfff7dd;

  const outerColor = stunSk ? stunSk.primaryColor : launchSk ? launchSk.primaryColor : weaponOuter;
  const haloColor = stunSk ? stunSk.secondaryColor : launchSk ? launchSk.secondaryColor : weaponGlow;
  const coreColor = weaponCore;

  const isBig = style === 'heavy' || style === 'stun' || style === 'launcher';
  const red = classId === 'mercenary' || weaponId === 'eclipse_relic' || weaponId === 'cursed_blade';
  if (isBig) {
    bladeLight(scene, cx + facing * 39, cy - 12, groundY + 29, facing, red, style === 'launcher', 156, outerColor);
  } else if (style !== 'thrust') {
    // Crisp subtle painted sweep accent even on regular combo swings.
    bladeLight(scene, cx + facing * 26, cy - 8, groundY + 27, facing, red, style === 'combo2', 112, outerColor);
  }

  const gfx = scene.add.graphics().setPosition(originX, originY).setDepth(groundY + 28).setBlendMode(add);
  const rimGfx = scene.add.graphics().setPosition(originX, originY).setDepth(groundY + 27);

  if (style === 'thrust') {
    const len = classId === 'witchhunter' ? 104 : 88;
    const tipX = facing * len;
    // Dark outline backing so the lance stays razor-sharp over bright backgrounds
    rimGfx.fillStyle(0x160918, 0.55);
    rimGfx.beginPath().moveTo(-facing * 6, -15).lineTo(tipX + facing * 12, 0).lineTo(-facing * 6, 15).closePath().fillPath();

    // Layered luminous shock lance + dual piercing sonic rings + speed streaks
    gfx.fillStyle(haloColor, 0.36);
    gfx.beginPath().moveTo(-facing * 8, -22).lineTo(tipX + facing * 14, 0).lineTo(-facing * 8, 22).closePath().fillPath();
    gfx.fillStyle(outerColor, 0.88);
    gfx.beginPath().moveTo(0, -13).lineTo(tipX + facing * 4, 0).lineTo(0, 13).closePath().fillPath();
    gfx.fillStyle(coreColor, 0.98);
    gfx.beginPath().moveTo(facing * 8, -4.5).lineTo(tipX, 0).lineTo(facing * 8, 4.5).closePath().fillPath();

    // Tapered sonic shock cones piercing around the thrust shaft
    for (const [f, w, h, a] of [[0.42, 15, 48, 0.72], [0.68, 11, 34, 0.9]] as const) {
      gfx.lineStyle(3.2, outerColor, a).strokeEllipse(facing * len * f, 0, w, h);
      gfx.lineStyle(1.3, coreColor, 0.96).strokeEllipse(facing * len * (f + 0.03), 0, w * 0.75, h * 0.78);
    }
    flare(scene, originX + tipX * 0.85, originY, coreColor, 76, 170, groundY + 30);

    animateSpell(scene, 185, [gfx, rimGfx], (p) => {
      const e = out(p);
      const fade = (1 - p) ** 1.3;
      for (const layer of [gfx, rimGfx]) {
        layer.setPosition(originX + facing * 24 * e, originY)
          .setScale(0.74 + 0.44 * e, 1.08 - 0.34 * p)
          .setAlpha(fade);
      }
    });
  } else {
    let rx = 58;
    let ry = 46;
    let thick = 15;
    let startDeg = -58;
    let endDeg = 46;
    let shiftY = 0;
    let swingDir = 1;

    if (style === 'launcher') {
      rx = classId === 'mercenary' ? 76 : 66;
      ry = classId === 'mercenary' ? 74 : 66;
      thick = classId === 'mercenary' ? 21 : 18;
      startDeg = 68;
      endDeg = -104;
      shiftY = 6;
      swingDir = -1;
    } else if (style === 'stun') {
      rx = classId === 'witchhunter' ? 78 : 70;
      ry = 62;
      thick = 22;
      startDeg = -96;
      endDeg = 54;
    } else if (style === 'heavy') {
      rx = classId === 'mercenary' ? 78 : 68;
      ry = 60;
      thick = 20;
      startDeg = -92;
      endDeg = 52;
    } else if (style === 'combo2') {
      rx = 60;
      ry = 52;
      thick = 16;
      startDeg = 58;
      endDeg = -58;
      shiftY = 2;
      swingDir = -1;
    } else {
      rx = 60;
      ry = 46;
      thick = 16;
      startDeg = -58;
      endDeg = 46;
    }

    const toRad = (deg: number) =>
      facing > 0 ? degToRad(deg) : Math.PI - degToRad(deg);
    const a0 = toRad(startDeg);
    const a1 = toRad(endDeg);

    // Subtle dark-ink contrast crescent beneath the additive glow
    drawTaperedCrescentLocal(rimGfx, rx + 3, ry + 3, a0, a1, thick + 5, 0x160814, 0.44);
    // 1. Wide soft elemental bloom crescent
    drawTaperedCrescentLocal(gfx, rx + 9, ry + 7, a0, a1, thick + 13, haloColor, 0.36);
    // 2. Saturated weapon-element crescent blade
    drawTaperedCrescentLocal(gfx, rx + 2, ry + 2, a0, a1, thick, outerColor, 0.9);
    // 3. Incandescent razor leading edge
    drawTaperedCrescentLocal(gfx, rx + 3, ry + 2, a0, a1, Math.max(4.5, thick * 0.44), coreColor, 0.98);
    // 4. Inner high-speed slipstream filament trailing behind the blade
    drawTaperedCrescentLocal(gfx, rx - thick * 0.72, ry - thick * 0.58, a0 * 0.85 + a1 * 0.15, a1, 3.2, haloColor, 0.65, 14);

    // Storm weapon irregular branching lightning arcs along the slash trajectory (using Bolt.ts!)
    if (w.lightningEffect) {
      const seed = Math.round(x * 11 + groundY * 7);
      const midA = lerp(a0, a1, 0.52);
      const pStart: [number, number] = [Math.cos(a0) * (rx - 2), Math.sin(a0) * (ry - 2)];
      const pMid: [number, number] = [Math.cos(midA) * (rx + 2), Math.sin(midA) * (ry + 2)];
      const pEnd: [number, number] = [Math.cos(a1) * (rx - 2), Math.sin(a1) * (ry - 2)];
      for (const seg of [boltPath(pStart, pMid, seed), boltPath(pMid, pEnd, seed + 53)]) {
        const trace = () => {
          gfx.beginPath().moveTo(seg[0][0], seg[0][1]);
          for (let k = 1; k < seg.length; k++) gfx.lineTo(seg[k][0], seg[k][1]);
          gfx.strokePath();
        };
        gfx.lineStyle(5, 0x38d8ff, 0.48);
        trace();
        gfx.lineStyle(1.6, 0xf2ffff, 0.98);
        trace();
      }
    }

    const dur = isBig ? 230 : 170;
    const sweepRot = facing * swingDir * 0.24;
    animateSpell(scene, dur, [gfx, rimGfx], (p) => {
      const e = out(p);
      const fade = (1 - p) ** 1.35;
      const sc = 0.78 + 0.34 * e;
      const rot = -sweepRot * 0.45 + sweepRot * e;
      const px = originX + facing * 12 * e;
      const py = originY + shiftY + (style === 'launcher' ? -14 * e : 0);
      gfx.setPosition(px, py).setScale(sc).setRotation(rot).setAlpha(fade);
      rimGfx.setPosition(px, py).setScale(sc).setRotation(rot).setAlpha(fade * 0.75);
    });
  }

  if (w.burnDamage > 0) {
    showHitSparks(scene, cx, cy, 0xff7b2e, 6);
  } else if (w.lightningEffect) {
    showHitSparks(scene, cx, cy, 0x7ef2ff, 6);
  } else if (w.critChance > 0) {
    showHitSparks(scene, cx, cy, 0xd84dff, 7);
  } else if (isBig) {
    showHitSparks(scene, cx, cy, outerColor, 5);
  }
}

// Upgraded enemy melee slashes: kinetic rotated arcs, painted sweeps, triple claw
// rakes, and actual snapping glowing fang jaws for 'bite'!
export function showEnemySlash(
  scene: Phaser.Scene,
  x: number,
  groundY: number,
  z: number,
  facing: 1 | -1,
  style: EnemySlashStyle,
  color = 0xff3b52,
  scale = 1.0
): void {
  const originX = x + facing * Math.round(14 * scale);
  const originY = groundY - z - Math.round(36 * scale);

  if (style === 'heavy') {
    bladeLight(scene, originX + facing * 46 * scale, originY - 8, groundY + 27, facing, true, false, 140 * scale, color);
  }

  if (style === 'bite') {
    // Luminous snapping fang jaws closing swiftly onto the target point!
    const fx = x + facing * Math.round(46 * scale);
    const upper = scene.add.graphics().setPosition(fx, originY).setDepth(groundY + 27).setBlendMode(add);
    const lower = scene.add.graphics().setPosition(fx, originY).setDepth(groundY + 27).setBlendMode(add);
    const drawJaw = (g: Phaser.GameObjects.Graphics, dir: -1 | 1) => {
      // dir = -1: upper jaw (curves down at edges, fangs point DOWN +y)
      // dir =  1: lower jaw (curves up at edges, fangs point UP -y)
      const s = scale;
      const archY = (nx: number) => dir * (18 - nx * nx * 11) * s;
      // Dark contrast gum silhouette
      g.lineStyle(9 * s, 0x1a060e, 0.72);
      g.beginPath();
      for (let i = 0; i <= 14; i++) {
        const nx = (i / 14) * 2 - 1;
        const px = nx * 27 * s;
        const py = archY(nx);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
      // Glowing outer jaw rim + bright inner highlight
      g.lineStyle(5.5 * s, color, 0.85);
      g.beginPath();
      for (let i = 0; i <= 14; i++) {
        const nx = (i / 14) * 2 - 1;
        const px = nx * 26 * s;
        const py = archY(nx);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
      g.lineStyle(2 * s, 0xfff2c6, 0.96);
      g.beginPath();
      for (let i = 0; i <= 14; i++) {
        const nx = (i / 14) * 2 - 1;
        const px = nx * 24 * s;
        const py = archY(nx) - dir * 1.2 * s;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();

      // Curved predatory fangs (prominent outer canines + smaller inner teeth)
      for (const [nx, len, hw] of [[-0.64, 21, 5.2], [-0.24, 12, 3.6], [0.24, 12, 3.6], [0.64, 21, 5.2]] as const) {
        const bx = nx * 26 * s;
        const by = archY(nx);
        const tipX = bx - nx * 4 * s;
        const tipY = by - dir * len * s;
        g.fillStyle(0x1e0710, 0.78).fillTriangle(bx - (hw + 1.4) * s, by, bx + (hw + 1.4) * s, by, tipX, tipY - dir * 2.5 * s);
        g.fillStyle(color, 0.92).fillTriangle(bx - hw * s, by, bx + hw * s, by, tipX, tipY - dir * 1.5 * s);
        g.fillStyle(0xfffbe8, 0.98).fillTriangle(bx - hw * 0.52 * s, by, bx + hw * 0.52 * s, by, tipX, tipY);
      }
    };
    drawJaw(upper, -1);
    drawJaw(lower, 1);
    flare(scene, fx, originY, color, 68 * scale, 185, groundY + 28);
    animateSpell(scene, 230, [upper, lower], (p) => {
      const snap = Math.min(1, p * 2.6);
      const gap = (1 - snap * snap) * 15 * scale;
      const fade = (1 - p) ** 1.3;
      upper.setY(originY - gap).setAlpha(fade).setScale(0.94 + 0.16 * snap);
      lower.setY(originY + gap).setAlpha(fade).setScale(0.94 + 0.16 * snap);
    });
    return;
  }

  const gfx = scene.add.graphics().setPosition(originX, originY).setDepth(groundY + 26).setBlendMode(add);
  const rimGfx = scene.add.graphics().setPosition(originX, originY).setDepth(groundY + 25);

  if (style === 'claw') {
    const a0 = facing > 0 ? degToRad(-50) : Math.PI - degToRad(-50);
    const a1 = facing > 0 ? degToRad(42) : Math.PI - degToRad(42);
    for (let i = -1; i <= 1; i++) {
      const yOff = i * 11 * scale;
      const xOff = facing * Math.abs(i) * -4 * scale;
      const subG = scene.add.graphics().setPosition(originX + xOff, originY + yOff).setDepth(groundY + 26).setBlendMode(add);
      drawTaperedCrescentLocal(subG, 54 * scale, 40 * scale, a0, a1, 11 * scale, color, 0.42, 14);
      drawTaperedCrescentLocal(subG, 52 * scale, 38 * scale, a0, a1, 6.8 * scale, color, 0.92, 14);
      drawTaperedCrescentLocal(subG, 53 * scale, 38 * scale, a0, a1, 2.8 * scale, 0xfff0f4, 0.98, 14);
      animateSpell(scene, 190, [subG], (p) => {
        const e = out(p);
        subG.setPosition(originX + xOff + facing * 12 * e, originY + yOff + 6 * e)
          .setScale(0.8 + 0.3 * e)
          .setRotation(facing * (-0.12 + 0.28 * e))
          .setAlpha((1 - p) ** 1.3);
      });
    }
    gfx.destroy();
    rimGfx.destroy();
    return;
  }

  const isHeavy = style === 'heavy';
  const rx = (isHeavy ? 70 : 52) * scale;
  const ry = (isHeavy ? 58 : 42) * scale;
  const thick = (isHeavy ? 18 : 13) * scale;
  const a0 = facing > 0 ? degToRad(isHeavy ? -88 : -56) : Math.PI - degToRad(isHeavy ? -88 : -56);
  const a1 = facing > 0 ? degToRad(50) : Math.PI - degToRad(50);

  drawTaperedCrescentLocal(rimGfx, rx + 3, ry + 3, a0, a1, thick + 5, 0x160610, 0.48, 16);
  drawTaperedCrescentLocal(gfx, rx + 8, ry + 6, a0, a1, thick + 10, color, 0.38, 16);
  drawTaperedCrescentLocal(gfx, rx, ry, a0, a1, thick, color, 0.92, 16);
  drawTaperedCrescentLocal(gfx, rx + 2, ry + 1, a0, a1, Math.max(3.5, thick * 0.42), 0xfff0f5, 0.98, 16);

  animateSpell(scene, isHeavy ? 235 : 180, [gfx, rimGfx], (p) => {
    const e = out(p);
    const fade = (1 - p) ** 1.35;
    const sc = 0.78 + 0.32 * e;
    const rot = facing * (-0.12 + 0.26 * e);
    const px = originX + facing * (isHeavy ? 16 : 11) * e;
    gfx.setPosition(px, originY).setScale(sc).setRotation(rot).setAlpha(fade);
    rimGfx.setPosition(px, originY).setScale(sc).setRotation(rot).setAlpha(fade * 0.72);
  });
}

// Mage Frost Nova: faceted ice crystal spires erupting in a ring + frost floor + shattering snow shards!
export function showFrostNova(scene: Phaser.Scene, x: number, groundY: number, rx = 172, ry = 88): void {
  const seed = Math.round(x * 3 + groundY * 7);
  const floor = scene.add.graphics().setPosition(x, groundY).setDepth(groundY + 1);
  const crystals = scene.add.graphics().setPosition(x, groundY).setDepth(groundY + 24);
  const mist = scene.add.graphics().setPosition(x, groundY).setDepth(groundY + 25).setBlendMode(add);
  shockwave(scene, x, groundY, rx, ry, 0x62e2ff, 460);
  shockwave(scene, x, groundY - 34, rx * 0.85, rx * 0.85, 0xd4fcff, 340);
  flare(scene, x, groundY - 34, 0x9cf4ff, 185, 290, groundY + 27);

  const spires = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.22;
    const dist = 0.54 + 0.42 * hash(i + 17, seed);
    return {
      x: Math.cos(a) * rx * dist,
      y: Math.sin(a) * ry * dist,
      h: 36 + hash(i + 31, seed) * 34,
      w: 8 + hash(i + 47, seed) * 6,
      lean: Math.cos(a) * 14,
    };
  });
  const shards = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + hash(i + 61, seed) * 0.3;
    return {
      dx: Math.cos(a) * rx * (0.7 + 0.45 * hash(i + 73, seed)),
      dy: Math.sin(a) * ry * (0.7 + 0.45 * hash(i + 89, seed)),
      lift: 34 + hash(i + 101, seed) * 58,
      s: 3 + hash(i + 113, seed) * 4,
    };
  });

  animateSpell(scene, 560, [floor, crystals, mist], (p) => {
    const rise = out(Math.min(1, p * 3.8));
    const fade = 1 - Math.max(0, (p - 0.38) / 0.62) ** 1.35;
    floor.clear();
    floor.fillStyle(0x1f8fe0, 0.26 * fade).fillEllipse(0, 0, rx * 1.95 * rise, ry * 1.95 * rise);
    floor.lineStyle(2.4, 0x9cf4ff, 0.72 * fade).strokeEllipse(0, 0, rx * 1.85 * rise, ry * 1.85 * rise);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      floor.lineStyle(1.8, 0xd8fcff, 0.62 * fade).lineBetween(0, 0, Math.cos(a) * rx * 0.82 * rise, Math.sin(a) * ry * 0.82 * rise);
    }

    crystals.clear();
    for (const sp of spires) {
      const h = sp.h * rise * (1 - Math.max(0, (p - 0.55) / 0.45) * 0.35);
      const w = sp.w;
      const tipX = sp.x + sp.lean * rise;
      const tipY = sp.y - h;
      // Faceted 2-tone ice prism (dark shadow + glacial blue + bright specular edge)
      crystals.fillStyle(0x165aa8, 0.88 * fade).fillTriangle(sp.x - w, sp.y, sp.x + w, sp.y, tipX, tipY);
      crystals.fillStyle(0x7beeff, 0.92 * fade).fillTriangle(sp.x - w * 0.85, sp.y, sp.x + w * 0.1, sp.y, tipX, tipY);
      crystals.fillStyle(0xeefdff, 0.95 * fade).fillTriangle(sp.x - w * 0.42, sp.y, sp.x, sp.y, tipX, tipY);
      crystals.lineStyle(1.3, 0xffffff, 0.85 * fade).lineBetween(sp.x - w * 0.85, sp.y, tipX, tipY);
    }

    mist.clear();
    const mf = (1 - p) ** 1.2;
    for (const sh of shards) {
      const e = out(p);
      const px = sh.dx * e;
      const py = sh.dy * e - sh.lift * Math.sin(p * Math.PI);
      const s = sh.s * (1 - p * 0.45);
      mist.fillStyle(0x88f2ff, 0.75 * mf).fillTriangle(px - s, py, px + s, py, px, py - s * 1.8);
      mist.fillStyle(0xffffff, 0.95 * mf).fillCircle(px, py, s * 0.42);
    }
  });
}

// Carmilla Blood-Drain Siphon: undulating ruby streams & orbs curving from victim into Carmilla.
export function showBloodDrainStream(scene: Phaser.Scene, x: number, y: number, tx: number, ty: number): void {
  const gfx = scene.add.graphics().setDepth(5096).setBlendMode(add);
  const darkGfx = scene.add.graphics().setDepth(5095);
  const midX = (x + tx) * 0.5;
  const archY = Math.min(y, ty) - 72;
  let arrivalFlared = false;

  animateSpell(scene, 520, [darkGfx, gfx], (p) => {
    darkGfx.clear();
    gfx.clear();
    const head = Math.min(1, p * 1.45);
    const tail = Math.max(0, (p - 0.28) / 0.72);
    const fade = 1 - Math.max(0, (p - 0.65) / 0.35);

    const pointAt = (u: number, strand: number): [number, number] => {
      const inv = 1 - u;
      const bx = inv * inv * x + 2 * inv * u * midX + u * u * tx;
      const by = inv * inv * y + 2 * inv * u * (archY + strand * 18) + u * u * ty;
      const wave = Math.sin(u * Math.PI * 3 - p * 14 + strand * 2.1) * 9 * Math.sin(u * Math.PI);
      return [bx, by + wave];
    };

    for (const strand of [-1, 0, 1]) {
      const steps = 16;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i++) {
        const u = tail + (head - tail) * (i / steps);
        pts.push(pointAt(u, strand));
      }
      if (pts.length < 2) continue;
      const trace = (g: Phaser.GameObjects.Graphics) => {
        g.beginPath().moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.strokePath();
      };
      darkGfx.lineStyle(strand === 0 ? 7 : 4.5, 0x4a041a, 0.72 * fade);
      trace(darkGfx);
      gfx.lineStyle(strand === 0 ? 5.5 : 3.2, 0xe61442, 0.85 * fade);
      trace(gfx);
      gfx.lineStyle(strand === 0 ? 2 : 1.2, 0xffc4d4, 0.96 * fade);
      trace(gfx);

      // Pulsing blood orbs riding each ribbon
      const [ox, oy] = pts[pts.length - 1];
      gfx.fillStyle(0xff2e63, 0.78 * fade).fillCircle(ox, oy, strand === 0 ? 7.5 : 5);
      gfx.fillStyle(0xffe0ec, 0.96 * fade).fillCircle(ox, oy, strand === 0 ? 3.2 : 2.2);
    }

    if (!arrivalFlared && head >= 0.96) {
      arrivalFlared = true;
      flare(scene, tx, ty, 0xff2a60, 118, 250, 5098);
      shockwave(scene, tx, ty, 68, 68, 0xff2a60, 280);
    }
  });
}

// Real descending Meteor impact replacing the static pillar wipe for eclipse_meteor & Mage Meteor.
export function showMeteorImpact(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  inner: number,
  outer: number,
  ms = 660
): void {
  const seed = Math.round(x * 3 + y * 5);
  const trail = scene.add.graphics().setDepth(y + 26).setBlendMode(add);
  const fissures = scene.add.graphics().setPosition(x, y).setDepth(y + 2);
  const cometSize = Math.max(76, width * 1.15);
  const startX = x - 135;
  const startY = y - 340;

  // Painted blazing meteoroid head + soft additive atmospheric entry halo
  const headHalo = spellImage(scene, 'light', startX, startY, cometSize * 1.45, cometSize * 1.45)
    .setDepth(y + 25)
    .setTint(outer)
    .setBlendMode(add);
  const head = spellImage(scene, 'meteor', startX, startY, cometSize * 1.05, cometSize * 1.55)
    .setOrigin(0.5, 0.72)
    .setRotation(-0.36)
    .setDepth(y + 27);
  const headCore = spellImage(scene, 'meteor', startX, startY, cometSize * 0.9, cometSize * 1.35)
    .setOrigin(0.5, 0.72)
    .setRotation(-0.36)
    .setBlendMode(add)
    .setTint(inner)
    .setDepth(y + 28);
  let impacted = false;

  animateSpell(scene, Math.max(540, ms), [trail, fissures, headHalo, head, headCore], (p) => {
    trail.clear();
    fissures.clear();
    const hitP = 0.30;

    if (p < hitP) {
      const u = p / hitP;
      const ease = u * u;
      const mx = lerp(startX, x, ease);
      const my = lerp(startY, y - 14, ease);
      const r = cometSize * 0.28;
      const scaleIn = 0.65 + 0.45 * u;

      headHalo.setPosition(mx, my).setDisplaySize(cometSize * 1.5 * scaleIn, cometSize * 1.5 * scaleIn).setAlpha(0.72);
      head.setPosition(mx, my).setDisplaySize(cometSize * 1.05 * scaleIn, cometSize * 1.55 * scaleIn).setAlpha(1);
      headCore.setPosition(mx, my).setDisplaySize(cometSize * 0.88 * scaleIn, cometSize * 1.32 * scaleIn).setAlpha(0.58);

      // Blazing diagonal atmospheric entry plasma tail + trailing embers
      const tailX = lerp(startX, x, Math.max(0, ease - 0.62));
      const tailY = lerp(startY, y - 14, Math.max(0, ease - 0.62));
      const midTX = mx * 0.45 + tailX * 0.55;
      const midTY = my * 0.45 + tailY * 0.55;
      trail.fillStyle(outer, 0.34).fillTriangle(mx - r * 1.25, my + r * 0.42, mx + r * 1.15, my - r * 0.48, tailX, tailY);
      trail.fillStyle(0xff6a1f, 0.56).fillTriangle(mx - r * 0.7, my + r * 0.24, mx + r * 0.66, my - r * 0.28, midTX, midTY);
      trail.fillStyle(inner, 0.72).fillTriangle(mx - r * 0.32, my + r * 0.12, mx + r * 0.32, my - r * 0.14, mx * 0.7 + tailX * 0.3, my * 0.7 + tailY * 0.3);

      for (let i = 0; i < 6; i++) {
        const back = 0.15 + (i / 6) * 0.75;
        const spread = (hash(i + 41, seed) - 0.5) * r * 1.8;
        const ex = lerp(mx, tailX, back) + spread;
        const ey = lerp(my, tailY, back) + spread * 0.35;
        trail.lineStyle(2.2, i % 2 ? outer : inner, (1 - back) * 0.9);
        trail.lineBetween(ex, ey, ex - 10, ey - 24);
      }
      return;
    }

    if (!impacted) {
      impacted = true;
      headHalo.setAlpha(0);
      head.setAlpha(0);
      headCore.setAlpha(0);
      const blastW = Math.max(92, width * 1.45);
      shockwave(scene, x, y, blastW * 1.15, blastW * 0.45, outer, 420);
      shockwave(scene, x, y - 20, blastW * 0.82, blastW * 0.82, inner, 310);
      flare(scene, x, y - 16, inner, width * 1.35, 220, y + 29);
      showHitSparks(scene, x, y - 18, outer, 15);

      // Erupting fiery/eclipse crater plume scaling smoothly upward from the ground (no hard crop seam!)
      const fullW = width * 2.05;
      const fullH = Math.min(y + 12, width * 3.9);
      const plume = spellImage(scene, 'meteor', x, y + 10, fullW, fullH)
        .setOrigin(0.5, 1)
        .setDepth(y + 24);
      const hot = spellImage(scene, 'meteor', x, y + 10, fullW, fullH)
        .setOrigin(0.5, 1)
        .setBlendMode(add)
        .setTint(inner)
        .setDepth(y + 25);
      animateSpell(scene, Math.round(ms * 0.72), [plume, hot], (u) => {
        const rise = out(Math.min(1, u * 3.6));
        const fade = 1 - u ** 1.35;
        const wNow = fullW * (0.72 + 0.32 * rise);
        const hNow = fullH * (0.22 + 0.82 * rise);
        plume.setDisplaySize(wNow, hNow).setAlpha(fade);
        hot.setDisplaySize(wNow * 0.92, hNow * 0.96).setAlpha(0.42 * fade);
      });
    }

    // Scorched volcanic crater basin + tight jagged molten fissures
    const afterP = (p - hitP) / (1 - hitP);
    const spread = out(Math.min(1, afterP * 3.8));
    const fade = 1 - Math.max(0, (afterP - 0.3) / 0.7) ** 1.35;
    const craterRx = width * 0.96 * spread;
    const craterRy = width * 0.36 * spread;
    fissures.fillStyle(0x140610, 0.72 * fade).fillEllipse(0, 0, craterRx * 2, craterRy * 2);
    fissures.lineStyle(3.2, outer, 0.82 * fade).strokeEllipse(0, 0, craterRx * 1.72, craterRy * 1.72);
    fissures.lineStyle(1.4, inner, Math.max(0, 1 - afterP * 1.35) * fade).strokeEllipse(0, 0, craterRx * 1.25, craterRy * 1.25);

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.32;
      const len = (0.68 + 0.28 * hash(i + 13, seed)) * spread;
      const rx = width * 0.92 * len;
      const ry = width * 0.35 * len;
      const k1 = (hash(i + 23, seed) - 0.5) * 0.34;
      const k2 = (hash(i + 37, seed) - 0.5) * 0.36;
      const p0x = Math.cos(a) * rx * 0.32;
      const p0y = Math.sin(a) * ry * 0.32;
      const p1x = Math.cos(a + k1) * rx * 0.62;
      const p1y = Math.sin(a + k1) * ry * 0.62;
      const p2x = Math.cos(a + k2) * rx;
      const p2y = Math.sin(a + k2) * ry;
      fissures.lineStyle(4.2, 0x160712, 0.75 * fade).lineBetween(p0x, p0y, p1x, p1y).lineBetween(p1x, p1y, p2x, p2y);
      fissures.lineStyle(2.1, outer, 0.9 * fade).lineBetween(p0x, p0y, p1x, p1y);
      fissures.lineStyle(1.2, outer, 0.72 * fade).lineBetween(p1x, p1y, p2x, p2y);
      fissures.lineStyle(1.0, inner, Math.max(0, 1 - afterP * 1.5)).lineBetween(p0x, p0y, p1x, p1y);
    }
  });
}
