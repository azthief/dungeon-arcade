import type Phaser from 'phaser';
import { soundEngine } from '../../audio/SoundEngine';
import { GARGOYLE, type GargoyleCue } from '../../systems/GargoyleAmbush';
import { BossArtwork, Layer } from './BossArtwork';
import type { Ink } from './Ink';

const { perchX, perchY, breakMs, diveMs, impactMs, radiusX, radiusY } = GARGOYLE;

// The reliquary's right statue is painted into the wall. Leave its plinth
// in place under an empty arch after takeoff. The arena needs its own ledge.
function niche(d: Ink, arena: boolean) {
  if (arena) {
    d.path('M-30 5H30L25 40H-25Z', d.grad(-30, 0, 60, 0,
      ['#181426', '#413448', '#292133', '#161421', '#311d26']), '#100f19', 1.3);
    for (let i = 0; i < 3; i++) {
      d.stroke(`M-25 ${i * 10 + 14}h51m-17 0v-10`, '#130f1c', 1.5);
    }
    d.path('M-36 0H36L31 8H-31Z', d.grad(0, 0, 0, 8,
      ['#a57955', '#261b26', '#52302d', '#161324']), '#100f19', 1.5);
    return;
  }
  const arch = 'M-59 1V-68 Q-58 -93 0 -120 Q58 -93 59 -68V1';
  d.path(arch, d.grad(0, -104, 0, 108, ['#100e1b', '#20131b', '#302334', '#171323']), '#140e19', 5);
  d.stroke(arch, d.grad(-59, 0, 118, 0, ['#ae6750', '#492d31', '#281d2d', '#644238']), 2);
  d.pair(() => {
    d.path('M61 1H29Q44 -8 44 -31V-64Q44 -80 0 -113Q59 -88 59 -62Z',
      d.metal(-98, 112, ['#5e4245', '#211726', '#462c32', '#151020']), '#130e18', 1.3);
    d.stroke('M49 0V-67Q49 -82 0 -114', '#7e4b40', 1.2);
    d.stroke('M53 0V-66Q53 -83 0 -115', '#160e18', 3);
    d.stroke('M41 -5V-62Q40 -79 0 -106', '#654036', 1);
    d.stroke('M38 -1V-61Q37 -74 0 -102', '#110e17', 3);
    d.stroke('M0 -98Q32 -72 18 -64Q3 -60 15 -75Q9 -76 0 -68', '#432932', 2);
    d.stroke('M3 -90V-18L12 -34Q9 -50 21 -58Q33 -47 26 -30L20 -16',
      d.grad(0, -86, 0, 74, ['#67413c', '#231624', '#3d2b37']), 1.6);
    d.path('M59 -4L56 -8H34L20 -3L25 9L36 13L50 4Z', d.grad(0, -6, 0, 14,
      ['#211725', '#332131', '#1a1423']), '#241822', 1);
    d.stroke('M22 2L35 -4L56 -5M35 -3L35 5L40 6', '#66413c', 1);
    d.path('M0 0L11 -7L18 -3L22 -6L29 0Z', '#2f212d', '#72473d', 1);
  });
  d.glow(-33, -37, 34, '#95361a', 0.21);
  d.glow(0, 0, 27, '#cd7841', 0.18);
}

function fissures(d: Ink, u: number) {
  d.glow(-46, -41, 11 + u * 30, '#1faaff', 0.95);
  d.oval(-46, -41, 3, 1.6, '#f4ffff', '#47dbff', 1);
  d.c.globalAlpha = u;
  for (const crack of [
    'M-41 -42L-27 -36L-22 -42L-8 -26L-13 -20L-4 -2',
    'M-22 -42L-7 -56L-5 -52L11 -74L24 -79',
    'M-9 -26L1 -32L9 -24L19 -24L24 -8',
  ]) {
    d.stroke(crack, '#118deb', 3);
    d.stroke(crack, '#efffff', 1.1);
  }
  d.glow(-6, -35, 68, '#7defff', u * u);
  d.c.globalAlpha = 1;
}

function stoneBurst(d: Ink, u: number) {
  d.glow(0, -42, 88, '#5ddfff', (1 - u) ** 2);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const r = 14 + (47 + (i % 6) * 7) * Math.sqrt(u);
    d.c.globalAlpha = 1 - u;
    d.at(Math.cos(a) * r, -37 + Math.sin(a) * r * 0.66 + 80 * u * u, a + u * 7, () => {
      d.poly([-4, 5, -5, 0, 0, -7, 3, 1], '#4c4059', '#1c1628', 1);
      d.poly([-5, 0, 0, -7, -2, 0, -4, 5], '#a5edff', null);
    }, 0.32 + (i % 4) * 0.23);
  }
  d.c.globalAlpha = 1;
}

export class GargoyleEntrance {
  private readonly wall: Layer;
  private readonly actor: BossArtwork;
  private readonly warning: Phaser.GameObjects.Graphics;
  private elapsed = -1;
  constructor(scene: Phaser.Scene, private readonly reliquary: boolean) {
    this.wall = new Layer(scene, 216, 264, 136);
    this.wall.image.setPosition(perchX, perchY).setDepth(8);
    this.actor = new BossArtwork(scene);
    this.warning = scene.add.graphics().setDepth(310);
    if (!reliquary) {
      this.wall.draw('arena', false, d => niche(d, true));
      this.drawActor(perchX, perchY, -1, 'stone_guard', 0.61);
    }
  }

  private drawActor(x: number, y: number, facing: number, state: string, scale: number) {
    this.actor.sync({ x, groundY: y, z: 0, facing }, {
      kind: 'gargoyle', azure: true, t: this.elapsed / 1000, state, phase: 1,
      moving: true, tongue: 0, flash: false,
    }, 1, scale);
  }

  sync(cue?: GargoyleCue) {
    if (this.elapsed >= impactMs) return;
    if (!cue) {
      this.elapsed = impactMs;
      this.actor.destroy();
      this.warning.destroy();
      this.wall.draw('empty', false, d => niche(d, !this.reliquary));
      return;
    }
    const { x, y, elapsedMs: ms } = cue;
    if (this.elapsed < 0) soundEngine.playTrapTelegraph();
    if (this.elapsed < breakMs && ms >= breakMs) soundEngine.playWing();
    if (this.elapsed < diveMs && ms >= diveMs) soundEngine.playDash();
    this.elapsed = ms;
    const progress = ms / impactMs;
    const g = this.warning.clear().setPosition(x, y);
    g.fillStyle(0x2276da, 0.14 + progress * 0.28).fillEllipse(0, 0, radiusX * 2, radiusY * 2);
    g.lineStyle(4, 0x2887fc, 0.6).strokeEllipse(0, 0, radiusX * 2, radiusY * 2);
    g.lineStyle(1.5, 0xc2ffff, 0.9).strokeEllipse(0, 0, radiusX * 2, radiusY * 2);
    g.lineStyle(2, 0x75eaff).strokeEllipse(0, 0, radiusX * 2 * (1 - progress), radiusY * 2 * (1 - progress));
    for (const side of [-1, 1]) {
      const edge = (radiusX + 10 - 6 * progress) * side;
      g.fillStyle(0xe0ffff).fillTriangle(edge, 0, edge + side * 10, -6, edge + side * 10, 6);
    }
    if (ms < breakMs) {
      if (this.reliquary) this.wall.draw(String(Math.floor(ms / 33)), false, d => fissures(d, ms / breakMs));
      else this.drawActor(perchX, perchY, -1, 'stone_break', 0.61);
      return;
    }
    const flap = Math.min(1, (ms - breakMs) / (diveMs - breakMs));
    const dive = Math.max(0, (ms - diveMs) / (impactMs - diveMs));
    this.wall.draw(String(Math.floor(ms / 33)), false, d => {
      niche(d, !this.reliquary);
      stoneBurst(d, (ms - breakMs) / (impactMs - breakMs));
    });
    const travel = 0.6 * flap + 0.4 * dive;
    this.drawActor(
      perchX + (x - perchX) * travel,
      perchY + 58 * flap - 7 * Math.sin(flap * Math.PI) + (y - perchY - 58) * dive ** 2,
      x > perchX ? 1 : -1, dive > 0 ? 'sky_dive' : 'takeoff', 0.54 + 0.46 * travel,
    );
  }
}
