import type Phaser from 'phaser';
import { CULTIST_ORB, GIANT_SLAM, HOUND_ORB, MAGMA_WEB, SERPENT_BREATH } from '../../systems/EnemyTactics';
import { Ink } from '../boss/Ink';
import { flare, wheel } from '../boss/Spells';
import { eyeTexture, sealTexture, paintEyeCharge } from './CultistEye';
import { paintWebCharge, webTexture } from './MagmaWeb';
import { houndArt, houndJaw, paintHoundCharge } from './HoundOrb';
import { createSerpentBreath, paintSerpentCharge, syncSerpentBreath, syncSerpentLeap } from './SerpentBreath';

export type EnemySpellPose = { frame: number } & (
  | { kind: 'blink' | 'phase' | 'landing'; x: number; y: number }
  | { kind: 'serpent_leap'; dx: number; dy: number }
  | { kind: 'fire' | 'serpent_charge' | 'serpent_breath' }
  | { kind: 'shield' | 'orb' | 'cultist_eye' | 'curse' | 'web' | 'screech' | 'spores' | 'bite' }
);
type Kind = Exclude<EnemySpellPose['kind'], 'serpent_breath' | 'serpent_leap'>;
type Actor = { x: number; groundY: number; z: number; facing: number };

const cells = 12;
const size = 96;
const tau = Math.PI * 2;

export function spellFrame(progress: number) {
  return Math.round(Math.max(0, Math.min(1, progress)) * (cells - 1));
}

function charge(d: Ink, kind: 'fire' | 'web' | 'orb' | 'curse', u: number) {
  const fire = kind === 'fire';
  const web = kind === 'web';
  const color = fire || web ? '#ff6112' : kind === 'curse' ? '#ff1743' : '#ae31ff';
  const hot = fire || web ? '#ffdc6a' : kind === 'curse' ? '#ff8352' : '#ea99ff';
  const a = u * tau;
  d.glow(0, 0, 46, color, 0.24 + 0.37 * u);
  // Light is drawn into the hand. At full charge the glow concentrates at
  // the release point instead of lingering as a ring around the projectile.
  for (let i = 0; i < 18; i++) {
    const t = (u + i * 0.618034) % 1;
    const r = 36 - 34 * t;
    d.at(0, 0, i * 2.4 + a * 0.4 + t * t * 1.6, () => {
      d.c.globalAlpha *= Math.sin(Math.PI * t);
      d.at(r, 0, 0, () => {
        d.glow(0, 0, 6, color, 0.74);
        d.path('M-2 0Q0 -5 4 -13Q1 -2 0 2Z', d.grad(0, -13, 0, 15, [color + '00', color, hot]), null);
        d.oval(0, 0, 1.2, 1.2, '#fff9ea', null);
      }, i % 3 ? 0.64 : 1);
    });
  }
  if (web) {
    for (let j = 0; j < 8; j++) {
      d.at(0, 0, j * tau / 8 + a / 8, () => {
        d.stroke('M0 0L25 0M20 0Q11 4 14 14 M11 0Q6 2 8 8', '#ffcc65', 1.1);
      });
    }
  } else if (fire) {
    for (let j = 0; j < 5; j++) {
      d.at(0, 0, -0.96 + j * 0.48, () => d.flame(0, 2, j % 2 ? 0.67 : 0.88, a / 7 + j, color));
    }
  } else {
    d.oval(0, 0, 16, 16, '#120c25cb', color, 1.3);
    for (let i = 0; i < 3; i++) {
      d.at(0, 0, -a * 0.69 + i * tau / 3, () => {
        d.path('M-1 -23Q18 -21 20 8Q20 -17 -1 -23Z', d.grad(0, -23, 20, 31, [color + '00', hot, '#fff6ee']), null);
        d.glow(17, -6, 6, color);
      });
    }
    if (kind === 'curse') {
      const sigil = 'M-13 -8 H13 L0 15 Z M-6 2Q-7 -6 0 -11Q7 -6 6 2';
      d.stroke(sigil, '#fe1b3e', 3.4);
      d.stroke(sigil, '#fff4cf', 1.1);
    } else {
      d.path('M-13 0Q0 -14 13 0Q0 14 -13 0Z', d.metal(-7, 14, ['#9511ff', '#ffcbff', '#dc1e76']), hot, 1);
      d.path('M0 -8Q6 0 0 8Q-6 0 0 -8Z', '#2e054f', null);
    }
  }
  const power = u ** 4;
  d.glow(0, 0, 12 + 16 * power, color, 0.35 + 0.64 * power);
  if (web || fire) flare(d, 0, 0, 10 + 4 * u, hot, a);
  d.at(0, 0, 0, () => d.glow(0, 0, 1, hot, power), 44, 5);
  d.at(0, 0, 0, () => flare(d, 0, 0, 9 + 34 * power, hot), 1, 0.19);
}

function paint(d: Ink, kind: Exclude<Kind, 'cultist_eye'>, u: number) {
  if (kind === 'serpent_charge') return paintSerpentCharge(d, u * cells / (cells - 1));
  const a = u * tau;
  if (kind === 'landing') {
    const r = 44;
    d.oval(0, 0, r, r, '#fa472950', '#411527', 3);
    d.oval(0, 0, r, r, null, '#ffae57', 1.6);
    d.oval(0, 0, r * u, r * u, '#ff762a4d', '#ffe399', 1.6);
    for (let i = 0; i < 8; i++) {
      d.at(0, 0, i * tau / 8, () => d.path('M-3 -43L0 -35L3 -43Z', '#ffe2a1', '#bf4029', 0.9));
    }
    return;
  }
  if (kind === 'spores') {
    d.glow(0, 0, 45, '#a0ef45', 0.45);
    d.oval(0, 0, 45, 45, '#80ff4622', '#dbff8c', 1.2);
    for (let i = 0; i < 18; i++) {
      const angle = 2.4 * i + u;
      const r = 10 + ((i * 13 + u * 25) % 32);
      d.oval(r * Math.cos(angle), r * Math.sin(angle), 1.7, 3.4, '#f3ffa3', '#72b431', 1);
    }
    return;
  }
  if (kind === 'bite') {
    d.glow(0, 0, 32, '#ec2842');
    for (const side of [-1, 1]) {
      d.at(0, (16 - u * u * 10) * side, 0, () => {
        d.path('M-22 -4Q0 13 22 -4Q3 18 -22 -4Z', '#f23a42', null);
        for (const x of [-14, -5, 5, 14]) {
          d.at(x, 4 - Math.abs(x) / 4, -x * 0.016, () => {
            d.path('M-4 1Q-1 -3 1 -13Q4 -4 3 2Z', d.metal(-13, 15, ['#fffad7', '#fff7c5', '#fb3846']), '#68001e', 1);
            d.glow(1, -10, 6, '#ff6259');
          }, 1, Math.abs(x) > 8 ? 1 : 0.6);
        }
      }, 1, side);
    }
    return;
  }
  if (kind === 'shield') {
    // A polished sliver in front of the knight, with light traveling up it.
    const shimmer = (Math.sin(a) + 1) / 2;
    d.glow(0, 0, 29, '#43caff', 0.22 + 0.22 * shimmer);
    d.oval(0, 0, 7, 24, d.grad(-7, 0, 14, 0, ['#48c5ffbb', '#8dcfff33', '#ffffff94']), '#94f6ff', 1.7);
    d.stroke('M-2 22Q12 4 3 -18', '#edfdff', 1);
    d.jewel(1, 0, 4.5, '#3dccff');
    flare(d, Math.sin(a) * 6.5, Math.cos(a) * 23, 6 + shimmer * 4, '#57d7ff');
    return;
  }
  if (kind === 'phase' || kind === 'blink') {
    const ghost = kind === 'phase';
    const r = ghost ? 32 : 28;
    const color = ghost ? '#c77dff' : '#ff5a8c';
    d.oval(0, 0, r, ghost ? 12 : 11, color + '26', color, 2);
    d.at(0, 0, 0, () => wheel(d, a / 6, r - 6, color), 1, 0.4);
    for (let i = 0; i < 7; i++) {
      const v = (u + i / 7) % 1;
      const x = Math.sin(3.5 * i) * (r - 4);
      const y = 6 * Math.cos(3.5 * i) - v * 31;
      d.at(x, y, 0, () => {
        d.c.globalAlpha *= Math.sin(v * Math.PI);
        d.stroke('M0 7L0 -3', color, 1.3);
        flare(d, 0, 0, 4.8, color, 1.57);
      });
    }
    return;
  }
  if (kind === 'screech') {
    for (let i = 0; i < 3; i++) {
      const r = 43 - i * 7;
      d.oval(0, 0, r, r, null, i ? '#ff467bb8' : '#ff2f67', 3.6 - i);
      d.oval(0, 0, r - 0.8, r - 0.8, null, '#fff4dd', 1.3 - i * 0.2);
      d.at(0, 0, a + i * 1.2, () => flare(d, 0, 36, 8, '#ff4086'));
    }
    return;
  }

  charge(d, kind, Math.min(1, u * cells / (cells - 1)));
}

// Each design is painted once per game, shared even by simultaneous casts.
// The host only sends the pose while visible, never particle positions.
function sheet(scene: Phaser.Scene, kind: Kind) {
  const key = 'enemy_spell_' + kind;
  if (scene.textures.exists(key)) return key;
  const scale = kind === 'cultist_eye' || kind === 'web' || kind === 'fire' || kind === 'serpent_charge' ? 2 : 1;
  const orb = kind === 'fire' && scene.textures.exists(houndArt.orb)
    ? scene.textures.get(houndArt.orb).getSourceImage() as HTMLImageElement : undefined;
  const web = kind === 'web' && scene.textures.exists(webTexture)
    ? scene.textures.get(webTexture).getSourceImage() as HTMLImageElement : undefined;
  const cell = size * scale;
  const atlas = scene.textures.createCanvas(key, cell * 4, cell * 3)!;
  const c = atlas.getContext();
  c.lineJoin = c.lineCap = 'round';
  const d = new Ink(c);
  for (let i = 0; i < cells; i++) {
    const x = (i % 4) * cell;
    const y = Math.floor(i / 4) * cell;
    d.at(x + cell / 2, y + cell / 2, 0, () => {
      if (kind === 'cultist_eye') paintEyeCharge(scene, d, i / (cells - 1));
      else if (orb) paintHoundCharge(d, orb, i / (cells - 1));
      else if (web) paintWebCharge(d, web, i / (cells - 1));
      else paint(d, kind, i / cells);
    }, scale);
    atlas.add(String(i), 0, x, y, cell, cell);
  }
  atlas.refresh();
  return key;
}

export class EnemyMagic {
  private image?: Phaser.GameObjects.Image;
  private breath?: Phaser.GameObjects.Image;
  private embers?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {}

  sync(actor: Actor, pose?: EnemySpellPose) {
    if (pose?.kind === 'serpent_leap') {
      this.image?.setVisible(false);
      this.breath?.setVisible(false);
      const trail = this.embers ??= this.scene.add.graphics().setBlendMode('ADD');
      syncSerpentLeap(trail, actor, pose);
      return;
    }
    this.embers?.setVisible(false);
    if (pose?.kind === 'serpent_breath') {
      this.image?.setVisible(false);
      syncSerpentBreath(this.breath ??= createSerpentBreath(this.scene), actor, pose.frame);
      return;
    }
    this.breath?.setVisible(false);
    if (!pose) {
      this.image?.setVisible(false);
      return;
    }
    const { frame } = pose;
    const kind = pose.kind === 'cultist_eye' &&
      (!this.scene.textures.exists(eyeTexture) || !this.scene.textures.exists(sealTexture)) ? 'orb' : pose.kind;
    const u = frame / (cells - 1);
    const key = sheet(this.scene, kind);
    const fx = this.image ??= this.scene.add.image(0, 0, key);
    fx.setTexture(key, String(frame)).setVisible(true).setAlpha(1).setScale(1).setFlipX(false);
    if ('x' in pose) {
      fx.setPosition(pose.x, pose.y).setDepth(308);
      if (kind === 'landing') fx.setScale(GIANT_SLAM.rx / 44, GIANT_SLAM.ry / 44);
      return;
    }
    const { x, groundY, z, facing } = actor;
    if (kind === 'fire') {
      fx.setPosition(x + facing * (houndJaw + 7 * u), groundY - z - HOUND_ORB.height)
        .setDepth(groundY + 11).setScale(0.5).setFlipX(facing < 0);
      return;
    }
    if (kind === 'serpent_charge') {
      fx.setPosition(x + facing * SERPENT_BREATH.forward, groundY - z - SERPENT_BREATH.height)
        .setDepth(groundY + 11).setScale(0.5).setFlipX(facing < 0);
      return;
    }
    if (kind === 'web') {
      const reach = Math.sin(Math.PI * u);
      fx.setPosition(x + facing * (MAGMA_WEB.forward + 9 * reach), groundY - z - MAGMA_WEB.height - 7 * (1 - u))
        .setDepth(groundY + 11).setScale(0.5).setFlipX(facing < 0);
      return;
    }
    if (kind === 'cultist_eye') {
      // Follow the raised hand as it channels into the firing lane.
      const reach = Math.sin(Math.PI * u);
      const lift = Math.min(1, (1 - u) * 2.5);
      fx.setPosition(x + facing * (CULTIST_ORB.forward + 20 * reach), groundY - z - CULTIST_ORB.height - 17 * lift)
        .setDepth(groundY + 11).setScale(0.5).setFlipX(facing < 0);
      return;
    }
    if (kind === 'spores') {
      fx.setPosition(x, groundY).setDepth(groundY - 1).setScale(96 / 45, 48 / 45).setAlpha(0.55 + u * 0.45);
      return;
    }
    if (kind === 'screech') {
      fx.setPosition(x, groundY - z - 20).setDepth(groundY + 11)
        .setScale((50 + 125 * u) / 86, (22 + 54 * u) / 86).setAlpha(1 - u);
      return;
    }
    const caster = kind === 'curse' || kind === 'orb';
    const dx = kind === 'shield' ? 24 : caster ? CULTIST_ORB.forward : 35;
    const dy = kind === 'shield' ? 38 : caster ? CULTIST_ORB.height : 34;
    fx.setPosition(x + facing * dx, groundY - z - dy).setDepth(groundY + 11);
    if (kind !== 'shield') fx.setScale(0.63 + u * 0.43).setAlpha(0.65 + u * 0.35);
  }

  destroy() {
    this.image?.destroy();
    this.breath?.destroy();
    this.embers?.destroy();
  }
}
