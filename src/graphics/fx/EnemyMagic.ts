import type Phaser from 'phaser';
import { CULTIST_ORB, GIANT_SLAM } from '../../systems/EnemyTactics';
import { Ink } from '../boss/Ink';
import { flare, wheel } from '../boss/Spells';

export type EnemySpellPose = { frame: number } & (
  | { kind: 'blink' | 'phase' | 'landing'; x: number; y: number }
  | { kind: 'fire'; raised: boolean }
  | { kind: 'shield' | 'orb' | 'curse' | 'web' | 'screech' | 'spores' | 'bite' }
);
type Kind = EnemySpellPose['kind'];
type Actor = { x: number; groundY: number; z: number; facing: number };

const cells = 12;
const size = 96;
const tau = Math.PI * 2;

export function spellFrame(progress: number) {
  return Math.round(Math.max(0, Math.min(1, progress)) * (cells - 1));
}

function paint(d: Ink, kind: Kind, u: number) {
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
    d.glow(0, 0, 28, '#ec2842');
    for (const side of [-1, 1]) {
      d.at(0, (18 - u * 12) * side, 0, () => {
        d.path('M-15 3L-10 -10L-6 1L0 -6L6 1L10 -10L15 3Q0 7 -15 3Z', '#fff1cc', '#9e1036');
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

  const hot = kind === 'fire' || kind === 'web';
  const color = hot ? '#ff7624' : kind === 'curse' ? '#ff2c6d' : '#c45fff';
  const spark = hot ? '#ffce38' : '#ff94ff';
  d.glow(0, 0, 34, color, 0.75);
  if (kind === 'web') {
    for (let j = 0; j < 8; j++) {
      d.at(0, 0, j * tau / 8 + a / 8, () => {
        d.stroke('M0 0L25 0M20 0Q11 4 14 14 M11 0Q6 2 8 8', '#ffb639', 1.4);
      });
    }
  } else if (kind === 'fire') {
    for (let j = 0; j < 3; j++)
      d.at(0, 0, -0.85 + j * 0.55, () => d.flame(0, 2, 0.74, a / 7 + j, color));
  } else {
    wheel(d, -a * 0.5, 17, spark);
    if (kind === 'curse') d.stroke('M-11 -7 L11 -7 L0 13 Z', '#ffd8c2');
  }
  for (let i = 0; i < 8; i++) {
    const k = (u + i / 8) % 1;
    d.at(0, 0, i * 2.4 + a, () => {
      d.c.globalAlpha *= Math.sin(k * Math.PI);
      const x = 5 + 30 * (1 - k);
      d.at(x, 0, 0, () => d.path('M-2 0Q1 -4 9 7Q2 2 -2 2', spark, null));
      flare(d, x, 0, 4, spark);
    });
  }
  d.oval(0, 0, 7, 7, color, '#fff6bd', 1.4);
  flare(d, 0, 0, 13 + 1.7 * Math.sin(2 * a), spark, a);
}

// Each design is painted once per game, shared even by simultaneous casts.
// The host only sends the pose while visible, never particle positions.
function sheet(scene: Phaser.Scene, kind: Kind) {
  const key = 'enemy_spell_' + kind;
  if (scene.textures.exists(key)) return key;
  const atlas = scene.textures.createCanvas(key, size * 4, size * 3)!;
  const c = atlas.getContext();
  c.lineJoin = c.lineCap = 'round';
  const d = new Ink(c);
  for (let i = 0; i < cells; i++) {
    const x = (i % 4) * size;
    const y = Math.floor(i / 4) * size;
    d.at(x + size / 2, y + size / 2, 0, () => paint(d, kind, i / cells));
    atlas.add(String(i), 0, x, y, size, size);
  }
  atlas.refresh();
  return key;
}

export class EnemyMagic {
  private image?: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene) {}

  sync(actor: Actor, pose?: EnemySpellPose) {
    if (!pose) {
      this.image?.setVisible(false);
      return;
    }
    const { kind, frame } = pose;
    const u = frame / (cells - 1);
    const key = sheet(this.scene, kind);
    const fx = this.image ??= this.scene.add.image(0, 0, key);
    fx.setTexture(key, String(frame)).setVisible(true).setAlpha(1).setScale(1);
    if ('x' in pose) {
      fx.setPosition(pose.x, pose.y).setDepth(308);
      if (kind === 'landing') fx.setScale(GIANT_SLAM.rx / 44, GIANT_SLAM.ry / 44);
      return;
    }
    const { x, groundY, z, facing } = actor;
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
    const raised = kind === 'fire' && pose.raised;
    const dx = raised ? 26 : kind === 'shield' ? 24 : caster ? CULTIST_ORB.forward : 35;
    const dy = raised ? 65 : kind === 'shield' ? 38 : caster ? CULTIST_ORB.height : 34;
    fx.setPosition(x + facing * dx, groundY - z - dy).setDepth(groundY + 11);
    if (kind !== 'shield') fx.setScale(0.63 + u * 0.43).setAlpha(0.65 + u * 0.35);
  }

  destroy() {
    this.image?.destroy();
  }
}
